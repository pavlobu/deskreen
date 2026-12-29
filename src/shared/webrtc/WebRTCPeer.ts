/**
 * Native RTCPeerConnection wrapper modeled on Deskreen Pro's shared/webrtc/WebRTCPeer.ts.
 *
 * Replaces simple-peer completely on both the Electron Host helper renderer and the
 * Client Viewer browser:
 * - Serializes incoming signaling messages so Offer + Answer + ICE candidates never race
 * - Supports remoteOfferTransform BEFORE setRemoteDescription (critical for Safari/iPadOS)
 * - Supports transceiver.setCodecPreferences + safe SDP fallback if a browser rejects an SDP rewrite
 * - Supports live videoCodecMode switching ('auto' | 'vp8-compat' | 'h264-baseline' | 'vp8' | 'vp9')
 *   and renegotiation, plus sender maxFramerate / maxBitrate encoding limits
 * - Provides a dedicated binary DataChannel ('deskreen-compat-frames') for zero-renegotiation
 *   compatible JPEG frame fallback on devices whose <video> decoder fails
 */

import { COMPAT_FRAME_CHANNEL_LABEL } from './compatibleFrameProtocol';
import {
	applyPreferredVideoCodec,
	type WebRtcVideoCodecMode,
} from './videoCodecAdaptation';

export type WebRTCPeerOptions = {
	initiator: boolean;
	config?: RTCConfiguration;
	videoCodecMode?: WebRtcVideoCodecMode;
	createCompatFrameChannel?: boolean;
	sdpTransform?: (sdp: string, type: 'offer' | 'answer') => string;
	remoteOfferTransform?: (sdp: string) => string;
};

type OfferSignal = {
	type: 'offer';
	sdp: string;
};

type AnswerSignal = {
	type: 'answer';
	sdp: string;
};

type CandidateSignal = {
	type: 'candidate';
	candidate: RTCIceCandidateInit;
};

export type SignalMessage = OfferSignal | AnswerSignal | CandidateSignal;

type WebRTCPeerEventMap = {
	signal: (signal: string) => void;
	stream: (stream: MediaStream) => void;
	rawchannel: (channel: RTCDataChannel) => void;
	data: (data: string) => void;
	connectionstatechange: (state: RTCPeerConnectionState) => void;
	error: (error: Error) => void;
	close: () => void;
};

type ExtendedRtpEncodingParameters = RTCRtpEncodingParameters & {
	priority?: string;
	networkPriority?: string;
};

export default class WebRTCPeer {
	private readonly options: WebRTCPeerOptions;

	private readonly peerConnection: RTCPeerConnection;

	private dataChannel: RTCDataChannel | null = null;

	private compatFrameChannel: RTCDataChannel | null = null;

	private remoteStream: MediaStream | null = null;

	private readonly eventHandlers: Map<
		keyof WebRTCPeerEventMap,
		Set<(...fnArgs: unknown[]) => void>
	> = new Map();

	private readonly messageQueue: string[] = [];

	private readonly pendingCandidates: RTCIceCandidateInit[] = [];

	private signalQueue: Promise<void> = Promise.resolve();

	private isNegotiating = false;

	private pendingRenegotiation = false;

	private isDestroyed = false;

	private hasEmittedClose = false;

	private maxFramerate: number | null = null;

	private videoSending = true;

	private videoCodecMode: WebRtcVideoCodecMode;

	constructor(options: WebRTCPeerOptions) {
		this.options = options;
		this.videoCodecMode = options.videoCodecMode ?? 'auto';
		this.peerConnection = new RTCPeerConnection(options.config);
		this.setupPeerConnection();
	}

	on<K extends keyof WebRTCPeerEventMap>(
		event: K,
		handler: WebRTCPeerEventMap[K],
	): void {
		const handlers =
			this.eventHandlers.get(event) ??
			new Set<(...fnArgs: unknown[]) => void>();
		handlers.add(handler as (...fnArgs: unknown[]) => void);
		this.eventHandlers.set(event, handlers);
	}

	removeListener<K extends keyof WebRTCPeerEventMap>(
		event: K,
		handler: WebRTCPeerEventMap[K],
	): void {
		const handlers = this.eventHandlers.get(event);
		if (!handlers) return;
		handlers.delete(handler as (...fnArgs: unknown[]) => void);
		if (handlers.size === 0) {
			this.eventHandlers.delete(event);
		}
	}

	removeAllListeners(): void {
		this.eventHandlers.forEach((handlers) => {
			handlers.clear();
		});
		this.eventHandlers.clear();
	}

	getVideoCodecMode(): WebRtcVideoCodecMode {
		return this.videoCodecMode;
	}

	getCompatFrameChannel(): RTCDataChannel | null {
		return this.compatFrameChannel;
	}

	async getStats(): Promise<RTCStatsReport | null> {
		if (this.isDestroyed) return null;
		try {
			return await this.peerConnection.getStats();
		} catch {
			return null;
		}
	}

	addStream(stream: MediaStream): void {
		if (this.isDestroyed) return;
		stream.getTracks().forEach((track) => {
			if (track.kind === 'video' && 'contentHint' in track) {
				try {
					track.contentHint = 'detail';
				} catch {
					// ignore if browser treats contentHint as read-only
				}
			}
			const sender = this.peerConnection.addTrack(track, stream);
			if (track.kind === 'video') {
				const transceiver = this.peerConnection
					.getTransceivers()
					.find((t) => t.sender === sender);
				if (transceiver) {
					applyPreferredVideoCodec(transceiver, this.videoCodecMode);
				}
				this.configureLowLatencyEncoding(sender);
			}
		});
	}

	setMaxFramerate(maxFramerate: number | null): void {
		this.maxFramerate = maxFramerate;
		this.peerConnection.getSenders().forEach((sender) => {
			if (sender.track?.kind !== 'video') return;
			this.configureLowLatencyEncoding(sender);
		});
	}

	// Keep the capture track live for JPEG encoding and source changes.
	setVideoSending(enabled: boolean): void {
		if (this.isDestroyed || this.videoSending === enabled) return;
		this.videoSending = enabled;
		for (const sender of this.peerConnection.getSenders()) {
			if (sender.track?.kind === 'video')
				this.configureLowLatencyEncoding(sender);
		}
	}

	setVideoCodecMode(mode: WebRtcVideoCodecMode): void {
		this.videoCodecMode = mode;
		this.peerConnection.getTransceivers().forEach((transceiver) => {
			if (
				transceiver.sender.track?.kind === 'video' ||
				transceiver.receiver.track?.kind === 'video'
			) {
				applyPreferredVideoCodec(transceiver, mode);
			}
		});
		this.peerConnection.getSenders().forEach((sender) => {
			if (sender.track?.kind === 'video') {
				this.configureLowLatencyEncoding(sender);
			}
		});
	}

	async renegotiate(): Promise<void> {
		if (this.isDestroyed || !this.options.initiator) return;
		if (this.peerConnection.signalingState !== 'stable' || this.isNegotiating) {
			this.pendingRenegotiation = true;
			return;
		}
		await this.handleNegotiationNeeded();
	}

	boostVideoTrack(): void {
		if (this.isDestroyed) return;
		this.peerConnection.getSenders().forEach((sender) => {
			if (sender.track?.kind === 'video') {
				this.configureLowLatencyEncoding(sender);
			}
		});
	}

	async replaceTrack(
		oldTrack: MediaStreamTrack,
		newTrack: MediaStreamTrack,
		stream: MediaStream,
	): Promise<void> {
		if (this.isDestroyed) return;
		const sender = this.peerConnection
			.getSenders()
			.find((value) => value.track?.id === oldTrack.id);
		if (!sender) {
			this.emitError(new Error('sender not found for replaceTrack'));
			return;
		}
		try {
			await sender.replaceTrack(newTrack);
			stream.removeTrack(oldTrack);
			stream.addTrack(newTrack);

			if (newTrack.kind === 'video') {
				this.configureLowLatencyEncoding(sender);
			}
		} catch (error) {
			this.emitError(error instanceof Error ? error : new Error(String(error)));
		}
	}

	send(data: string): void {
		if (this.isDestroyed) return;
		if (this.dataChannel && this.dataChannel.readyState === 'open') {
			try {
				this.dataChannel.send(data);
			} catch (error) {
				console.warn('WebRTCPeer dataChannel.send failed:', error);
			}
			return;
		}
		this.messageQueue.push(data);
	}

	signal(signal: string | SignalMessage): void {
		if (this.isDestroyed) return;
		const message =
			typeof signal === 'string' ? this.parseSignal(signal) : signal;
		if (!message) return;
		this.signalQueue = this.signalQueue
			.then(() => this.handleSignal(message))
			.catch((error: unknown) => {
				if (!this.isDestroyed) {
					this.emitError(
						error instanceof Error ? error : new Error(String(error)),
					);
				}
			});
	}

	destroy(): void {
		if (this.isDestroyed) return;
		this.isDestroyed = true;
		try {
			this.compatFrameChannel?.close();
		} catch {
			// ignore close error
		}
		this.compatFrameChannel = null;
		try {
			this.dataChannel?.close();
		} catch {
			// ignore close error
		}
		this.dataChannel = null;
		// The sharing session owns localStream. An ICE failure closes just this
		// transport, while the same track can still feed the socket viewer.
		try {
			this.peerConnection.close();
		} catch {
			// ignore peer close error
		}
		this.flushMessageQueue(true);
		this.emitClose();
		this.removeAllListeners();
	}

	isConnected(): boolean {
		if (this.isDestroyed) return false;
		const iceState = this.peerConnection.iceConnectionState;
		const connectionState = this.peerConnection.connectionState;
		return (
			(iceState === 'connected' || iceState === 'completed') &&
			connectionState !== 'failed' &&
			connectionState !== 'closed'
		);
	}

	private setupPeerConnection(): void {
		this.peerConnection.onicecandidate = (event) => {
			if (this.isDestroyed || !event.candidate) return;
			const payload: CandidateSignal = {
				type: 'candidate',
				candidate:
					typeof event.candidate.toJSON === 'function'
						? event.candidate.toJSON()
						: {
								candidate: event.candidate.candidate,
								sdpMid: event.candidate.sdpMid,
								sdpMLineIndex: event.candidate.sdpMLineIndex,
							},
			};
			this.safeEmit('signal', JSON.stringify(payload));
		};

		this.peerConnection.ontrack = (event) => {
			if (this.isDestroyed) return;
			this.handleTrack(event);
		};

		this.peerConnection.onconnectionstatechange = () => {
			if (this.isDestroyed) return;
			const state = this.peerConnection.connectionState;
			this.safeEmit('connectionstatechange', state);
			if (state === 'failed' || state === 'closed') {
				this.destroy();
			}
		};

		this.peerConnection.oniceconnectionstatechange = () => {
			if (this.isDestroyed) return;
			if (this.peerConnection.iceConnectionState === 'failed') {
				this.destroy();
			}
		};

		this.peerConnection.ondatachannel = (event) => {
			if (this.isDestroyed) return;
			if (event.channel.label === COMPAT_FRAME_CHANNEL_LABEL) {
				event.channel.binaryType = 'arraybuffer';
				this.compatFrameChannel = event.channel;
				this.safeEmit('rawchannel', event.channel);
				return;
			}
			this.attachDataChannel(event.channel);
		};

		this.peerConnection.onnegotiationneeded = () => {
			void this.handleNegotiationNeeded();
		};

		this.peerConnection.onsignalingstatechange = () => {
			if (this.isDestroyed) return;
			if (this.peerConnection.signalingState === 'stable') {
				this.isNegotiating = false;
				if (this.pendingRenegotiation && this.options.initiator) {
					this.pendingRenegotiation = false;
					void this.handleNegotiationNeeded();
				}
			}
		};

		this.peerConnection.onicecandidateerror = (event) => {
			// On local LANs with iceServers: [], unused interfaces can emit benign candidate errors;
			// warn instead of aborting an otherwise healthy peer connection.
			const iceError = event as RTCPeerConnectionIceErrorEvent;
			console.warn(
				'[WebRTCPeer] ICE candidate warning:',
				iceError.errorCode,
				iceError.errorText,
			);
		};

		if (this.options.initiator) {
			const channel = this.peerConnection.createDataChannel('deskreen', {
				ordered: true,
			});
			this.attachDataChannel(channel);

			if (this.options.createCompatFrameChannel) {
				const compatChannel = this.peerConnection.createDataChannel(
					COMPAT_FRAME_CHANNEL_LABEL,
					{ ordered: true },
				);
				compatChannel.binaryType = 'arraybuffer';
				this.compatFrameChannel = compatChannel;
			}
		}
	}

	private attachDataChannel(channel: RTCDataChannel): void {
		this.dataChannel = channel;
		channel.onopen = () => {
			this.flushMessageQueue();
		};
		channel.onclose = () => {
			if (!this.isDestroyed && this.dataChannel === channel) {
				this.destroy();
			}
		};
		channel.onerror = (event) => {
			const errorEvent = event as RTCErrorEvent;
			const extracted = errorEvent.error;
			console.warn(
				'[WebRTCPeer] Data channel error:',
				extracted ?? 'data channel error',
			);
		};
		channel.onmessage = (event) => {
			if (typeof event.data === 'string') {
				this.safeEmit('data', event.data);
				return;
			}
			if (event.data instanceof Blob) {
				void event.data.text().then((text) => {
					this.safeEmit('data', text);
				});
				return;
			}
			if (event.data instanceof ArrayBuffer) {
				const decoder = new TextDecoder();
				this.safeEmit('data', decoder.decode(event.data));
				return;
			}
			this.safeEmit('data', String(event.data));
		};
	}

	private async handleNegotiationNeeded(): Promise<void> {
		if (this.isDestroyed || !this.options.initiator) return;
		if (this.isNegotiating) {
			this.pendingRenegotiation = true;
			return;
		}
		if (this.peerConnection.signalingState !== 'stable') {
			this.pendingRenegotiation = true;
			return;
		}
		this.isNegotiating = true;
		try {
			const offer = await this.peerConnection.createOffer();
			if (this.isDestroyed) return;
			const rawSdp = offer.sdp ?? '';
			const transformedSdp = this.transformSdp(rawSdp, 'offer');
			let appliedSdp = transformedSdp;
			try {
				await this.peerConnection.setLocalDescription({
					type: 'offer',
					sdp: transformedSdp,
				});
			} catch (sdpError) {
				console.warn(
					'[WebRTCPeer] setLocalDescription(offer) rejected transformed SDP; retrying raw offer:',
					sdpError,
				);
				appliedSdp = rawSdp;
				await this.peerConnection.setLocalDescription({
					type: 'offer',
					sdp: rawSdp,
				});
			}
			if (this.isDestroyed) return;
			const payload: OfferSignal = {
				type: 'offer',
				sdp: this.peerConnection.localDescription?.sdp ?? appliedSdp,
			};
			this.safeEmit('signal', JSON.stringify(payload));
		} catch (error) {
			this.isNegotiating = false;
			this.emitError(error instanceof Error ? error : new Error(String(error)));
		}
	}

	private handleTrack(event: RTCTrackEvent): void {
		let streamChanged = false;
		if (event.streams && event.streams.length > 0) {
			const [incomingStream] = event.streams;
			if (!this.remoteStream) {
				this.remoteStream = incomingStream;
				streamChanged = true;
			} else if (this.remoteStream !== incomingStream) {
				incomingStream.getTracks().forEach((track) => {
					if (!this.remoteStream) return;
					const alreadyPresent = this.remoteStream
						.getTracks()
						.some((remoteTrack) => remoteTrack.id === track.id);
					if (!alreadyPresent) {
						this.remoteStream.addTrack(track);
						streamChanged = true;
					}
				});
			} else {
				streamChanged = true;
			}
		} else {
			if (!this.remoteStream) {
				this.remoteStream = new MediaStream();
				streamChanged = true;
			}
			const alreadyPresent = this.remoteStream
				.getTracks()
				.some((remoteTrack) => remoteTrack.id === event.track.id);
			if (!alreadyPresent) {
				this.remoteStream.addTrack(event.track);
				streamChanged = true;
			}
		}

		if (this.remoteStream && streamChanged) {
			this.safeEmit('stream', this.remoteStream);
		}
	}

	private parseSignal(signal: string): SignalMessage | null {
		try {
			const parsed = JSON.parse(signal) as Partial<SignalMessage> & {
				candidate?: RTCIceCandidateInit | string;
			};
			if (parsed.type === 'offer' && typeof parsed.sdp === 'string') {
				return { type: 'offer', sdp: parsed.sdp };
			}
			if (parsed.type === 'answer' && typeof parsed.sdp === 'string') {
				return { type: 'answer', sdp: parsed.sdp };
			}
			if (parsed.type === 'candidate' && parsed.candidate) {
				return {
					type: 'candidate',
					candidate:
						typeof parsed.candidate === 'string'
							? { candidate: parsed.candidate }
							: parsed.candidate,
				};
			}
			// Legacy compatibility if a raw candidate object without 'type' arrives
			if (!parsed.type && parsed.candidate) {
				return {
					type: 'candidate',
					candidate:
						typeof parsed.candidate === 'string'
							? { candidate: parsed.candidate }
							: parsed.candidate,
				};
			}
			return null;
		} catch (error) {
			this.emitError(
				error instanceof Error
					? error
					: new Error('failed to parse signal message'),
			);
			return null;
		}
	}

	private async handleSignal(message: SignalMessage): Promise<void> {
		if (this.isDestroyed) return;
		try {
			if (message.type === 'offer') {
				const transformedOffer =
					this.options.remoteOfferTransform?.(message.sdp) ?? message.sdp;
				try {
					await this.peerConnection.setRemoteDescription({
						type: 'offer',
						sdp: transformedOffer,
					});
				} catch (offerError) {
					console.warn(
						'[WebRTCPeer] setRemoteDescription(offer) rejected transformed SDP; retrying raw offer:',
						offerError,
					);
					await this.peerConnection.setRemoteDescription({
						type: 'offer',
						sdp: message.sdp,
					});
				}
				if (this.isDestroyed) return;

				if (
					this.videoCodecMode !== 'auto' &&
					this.peerConnection.getTransceivers
				) {
					this.peerConnection.getTransceivers().forEach((transceiver) => {
						if (transceiver.receiver.track?.kind === 'video') {
							applyPreferredVideoCodec(transceiver, this.videoCodecMode);
						}
					});
				}

				const answer = await this.peerConnection.createAnswer();
				if (this.isDestroyed) return;
				const rawAnswerSdp = answer.sdp ?? '';
				const transformedAnswer = this.transformSdp(rawAnswerSdp, 'answer');
				let appliedAnswerSdp = transformedAnswer;
				try {
					await this.peerConnection.setLocalDescription({
						type: 'answer',
						sdp: transformedAnswer,
					});
				} catch (answerError) {
					console.warn(
						'[WebRTCPeer] setLocalDescription(answer) rejected transformed SDP; retrying raw answer:',
						answerError,
					);
					appliedAnswerSdp = rawAnswerSdp;
					await this.peerConnection.setLocalDescription({
						type: 'answer',
						sdp: rawAnswerSdp,
					});
				}
				if (this.isDestroyed) return;
				const payload: AnswerSignal = {
					type: 'answer',
					sdp: this.peerConnection.localDescription?.sdp ?? appliedAnswerSdp,
				};
				this.safeEmit('signal', JSON.stringify(payload));
				await this.flushPendingCandidates();
				return;
			}

			if (message.type === 'answer') {
				if (this.peerConnection.signalingState !== 'have-local-offer') {
					return;
				}
				await this.peerConnection.setRemoteDescription({
					type: 'answer',
					sdp: message.sdp,
				});
				await this.flushPendingCandidates();
				return;
			}

			if (message.type === 'candidate') {
				if (this.peerConnection.remoteDescription) {
					try {
						await this.peerConnection.addIceCandidate(message.candidate);
					} catch (candidateError) {
						console.warn(
							'[WebRTCPeer] Ignoring non-fatal ICE candidate error:',
							candidateError,
						);
					}
					return;
				}
				this.pendingCandidates.push(message.candidate);
			}
		} catch (error) {
			if (!this.isDestroyed) {
				this.emitError(
					error instanceof Error ? error : new Error(String(error)),
				);
			}
		}
	}

	private transformSdp(
		sdp: string | null | undefined,
		type: 'offer' | 'answer',
	): string {
		const base = sdp ?? '';
		if (!this.options.sdpTransform) return base;
		try {
			return this.options.sdpTransform(base, type);
		} catch (error) {
			console.warn('[WebRTCPeer] SDP transform error, using raw SDP:', error);
			return base;
		}
	}

	private async flushPendingCandidates(): Promise<void> {
		if (!this.peerConnection.remoteDescription || this.isDestroyed) return;
		while (this.pendingCandidates.length > 0 && !this.isDestroyed) {
			const candidate = this.pendingCandidates.shift();
			if (!candidate) continue;
			try {
				await this.peerConnection.addIceCandidate(candidate);
			} catch (error) {
				console.warn(
					'[WebRTCPeer] Ignoring queued ICE candidate error:',
					error,
				);
			}
		}
	}

	private flushMessageQueue(clearOnly = false): void {
		if (clearOnly) {
			this.messageQueue.length = 0;
			return;
		}
		if (!this.dataChannel || this.dataChannel.readyState !== 'open') return;
		while (this.messageQueue.length > 0) {
			const message = this.messageQueue.shift();
			if (typeof message === 'string') {
				try {
					this.dataChannel.send(message);
				} catch (error) {
					console.warn('[WebRTCPeer] Failed flushing queued message:', error);
					break;
				}
			}
		}
	}

	private safeEmit<K extends keyof WebRTCPeerEventMap>(
		event: K,
		...args: Parameters<WebRTCPeerEventMap[K]>
	): void {
		const handlers = this.eventHandlers.get(event);
		if (!handlers) return;
		handlers.forEach((handler) => {
			try {
				(handler as (...fnArgs: unknown[]) => void)(...(args as unknown[]));
			} catch (err) {
				console.error('[WebRTCPeer] Event handler error:', err);
			}
		});
	}

	private emitError(error: Error): void {
		this.safeEmit('error', error);
	}

	private emitClose(): void {
		if (this.hasEmittedClose) return;
		this.hasEmittedClose = true;
		this.safeEmit('close');
	}

	private configureLowLatencyEncoding(sender: RTCRtpSender, attempt = 0): void {
		if (this.isDestroyed) return;
		try {
			const params = sender.getParameters();
			if (!params || !params.encodings || params.encodings.length === 0) {
				if (attempt < 5) {
					setTimeout(
						() => this.configureLowLatencyEncoding(sender, attempt + 1),
						120,
					);
				}
				return;
			}

			const maxFramerate =
				this.videoCodecMode === 'vp8-compat' ||
				this.videoCodecMode === 'h264-baseline'
					? Math.min(this.maxFramerate ?? 30, 30)
					: (this.maxFramerate ?? 60);
			const maxBitrate =
				this.videoCodecMode === 'vp8-compat'
					? 6_000_000
					: this.videoCodecMode === 'h264-baseline'
						? 8_000_000
						: 16_000_000;

			const highPriorityEncodings: ExtendedRtpEncodingParameters[] =
				params.encodings.map((encoding) => ({
					...encoding,
					active: this.videoSending,
					maxFramerate,
					maxBitrate,
					priority: 'high',
					networkPriority: 'high',
				}));

			const basicEncodings: RTCRtpEncodingParameters[] = params.encodings.map(
				(encoding) => ({
					...encoding,
					active: this.videoSending,
					maxFramerate,
					maxBitrate,
				}),
			);

			const nextParams: RTCRtpSendParameters = {
				...params,
				encodings: highPriorityEncodings,
			};

			void sender.setParameters(nextParams).catch(() => {
				if (this.isDestroyed) return;
				const fallbackParams: RTCRtpSendParameters = {
					...params,
					encodings: basicEncodings,
				};
				void sender.setParameters(fallbackParams).catch(() => {
					// Silently continue with browser defaults if setParameters is unsupported
				});
			});
		} catch {
			// Encoding parameters may not be supported in all environments
		}
	}
}
