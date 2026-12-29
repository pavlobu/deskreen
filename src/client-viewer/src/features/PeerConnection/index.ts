import shortId from 'shortid';
import type { Socket } from 'socket.io-client';
import { UAParser } from 'ua-parser-js';
import type { LocalPeerUser } from '../../../../common/LocalPeerUser';
import type { SendEncryptedMessagePayload } from '../../../../common/SendEncryptedMessagePayload';
import WebRTCPeer from '../../../../shared/webrtc/WebRTCPeer';
import {
	setSdpMediaBitrate,
	transformVideoCodecSdp,
	type WebRtcVideoCodecMode,
} from '../../../../shared/webrtc/videoCodecAdaptation';
import { ErrorMessage } from '../../components/ErrorDialog/ErrorMessageEnum';
import { VIDEO_QUALITY_TO_DECIMAL } from '../../constants/appConstants';
import {
	prepare as prepareMessage,
	type ProcessedPayload,
} from '../../utils/message';
import { connect as connectSocket } from '../../utils/socket';
import {
	getFallbackVideoCodecMode,
	getInitialVideoCodecMode,
	getRecommendedMaxVideoBitrateKbps,
} from '../../utils/videoDeviceCompatibility';
import type VideoAutoQualityOptimizer from '../VideoAutoQualityOptimizer';
import {
	VideoQuality,
	type VideoQualityType,
} from '../VideoAutoQualityOptimizer/VideoQualityEnum';
import CompatibleFrameReceiver, {
	type SocketCompatFramePayload,
} from './CompatibleFrameReceiver';
import PeerConnectionPartnerIsNotDefinedError from './errors/PeerConnectionPartnerIsNotDefinedError';
import PeerConnectionSocketNotDefined from './errors/PeerConnectionSocketNotDefined';
import PeerConnectionUserIsNotDefinedError from './errors/PeerConnectionUserIsNotDefinedError';
import NullUser from './NullUser';
import peerConnectionHandlePeer from './peerConnectionHandlePeer';
import peerConnectionHandleSocket from './peerConnectionHandleSocket';
import peerConnectionReceiveEncryptedMessage from './peerConnectionReceiveEncryptedMessage';
import type PeerConnectionUIHandler from './PeerConnectionUIHandler';
import setAndShowErrorDialogMessage from './setAndShowErrorDialogMessage';
import {
	prepareDataMessageToBoostVideoTrack,
	prepareDataMessageToChangeQuality,
	prepareDataMessageToRefreshCompatibleFrames,
	prepareDataMessageToSetVideoCodecMode,
	prepareDataMessageToStartCompatibleFrames,
	prepareDataMessageToStopCompatibleFrames,
} from './simplePeerDataMessages';
import startSocketConnectedCheckingLoop from './startSocketConnectedCheckingLoop';

export type PlaybackSource = MediaStream | HTMLDivElement;

export interface VideoDecodeStatsSnapshot {
	framesDecoded: number;
	bytesReceived: number;
}

export default class PeerConnection {
	roomId: string;

	socket: Socket | null = null;

	user: LocalPeerUser = NullUser;

	partner: PartnerPeerUser = NullUser;

	peer: WebRTCPeer | null = null;

	videoCodecMode: WebRtcVideoCodecMode = getInitialVideoCodecMode();

	private attemptedCodecModes = new Set<WebRtcVideoCodecMode>();

	private compatFrameChannel: RTCDataChannel | null = null;

	private compatibleFrameReceiver: CompatibleFrameReceiver | null = null;

	private compatibleFramesRequested = false;

	private compatibleImagePaused = false;

	private compatibleSocketEscalationTimer: ReturnType<typeof setTimeout> | null =
		null;

	private sendQueue: Promise<void> = Promise.resolve();

	compressedStream: MediaStream | null = null;

	myDeviceDetails: DeviceDetails = {
		myIP: '',
		myOS: '',
		myDeviceType: '',
		myBrowser: '',
		myRoomId: '',
	};

	setUrlCallback: (url: PlaybackSource | null) => void;

	uaParser: UAParser;

	screenSharingSourceType: string | undefined = undefined;

	videoQuality: VideoQualityType = VideoQuality.Q_100_PERCENT;

	videoAutoQualityOptimizer: VideoAutoQualityOptimizer;

	isStreamStarted = false;

	UIHandler: PeerConnectionUIHandler;

	beforeunloadHandler: (() => void) | null = null;

	connectionCheckInterval: NodeJS.Timeout | null = null;

	reconnectTimeout: NodeJS.Timeout | null = null;

	getMyIPTimeout: NodeJS.Timeout | null = null;

	setMyDeviceDetailsTimeout: NodeJS.Timeout | null = null;

	constructor(
		roomId: string,
		setUrlCallback: (url: PlaybackSource | null) => void,
		videoAutoQualityOptimizer: VideoAutoQualityOptimizer,
		UIHandler: PeerConnectionUIHandler,
	) {
		this.setUrlCallback = setUrlCallback;
		this.videoAutoQualityOptimizer = videoAutoQualityOptimizer;
		this.UIHandler = UIHandler;
		this.roomId = roomId;
		this.attemptedCodecModes.add(this.videoCodecMode);
		this.socket = connectSocket(this.roomId);
		this.uaParser = new UAParser();
		this.createUserAndInitSocket();
		this.createPeer();

		if (!this.roomId || this.roomId === '') {
			setAndShowErrorDialogMessage(this, ErrorMessage.NOT_ALLOWED);
		}

		this.connectionCheckInterval = startSocketConnectedCheckingLoop(this);
	}

	private safeSendSocketControl(
		type: string,
		payload: Record<string, unknown>,
	): void {
		try {
			if (
				this.socket?.connected &&
				this.user !== NullUser &&
				this.partner !== NullUser &&
				this.partner.username
			) {
				this.sendEncryptedMessage({ type, payload });
			}
		} catch (error) {
			console.warn('Unable to send socket control message:', type, error);
		}
	}

	setVideoQuality(videoQuality: VideoQualityType) {
		this.videoQuality = videoQuality;
		this.videoQualityChangedCallback();
	}

	videoQualityChangedCallback() {
		const qualityDecimal =
			this.videoQuality === VideoQuality.Q_AUTO
				? 1
				: VIDEO_QUALITY_TO_DECIMAL[this.videoQuality];

		if (this.peer?.isConnected()) {
			try {
				this.peer.send(prepareDataMessageToChangeQuality(qualityDecimal));
			} catch (error) {
				console.warn('Unable to send video quality over DataChannel:', error);
			}
		}
		if (this.isUsingCompatibleImages() || !this.peer?.isConnected()) {
			this.safeSendSocketControl('SET_VIDEO_QUALITY', {
				value: qualityDecimal,
			});
		}
	}

	setCompatibleImagePaused(paused: boolean) {
		this.compatibleImagePaused = paused;
		this.compatibleFrameReceiver?.setPaused(paused);
		if (!paused && this.compatibleFramesRequested) {
			this.refreshCompatibleFrames();
		}
	}

	/**
	 * Unsticks compatible image playback after fullscreen transitions, backgrounding,
	 * or Play/Pause toggles by resetting the local decoder and nudging the host sender.
	 */
	refreshCompatibleFrames(): void {
		if (!this.compatibleFramesRequested && !this.isUsingCompatibleImages()) {
			return;
		}
		this.compatibleFrameReceiver?.recover();
		const preferSocket =
			!this.compatFrameChannel ||
			this.compatFrameChannel.readyState !== 'open';
		this.safeSendSocketControl('REFRESH_COMPATIBLE_FRAMES', { preferSocket });
		if (this.peer?.isConnected()) {
			try {
				this.peer.send(
					prepareDataMessageToRefreshCompatibleFrames(preferSocket),
				);
			} catch {
				// Socket.IO already delivered REFRESH_COMPATIBLE_FRAMES
			}
		}
	}

	/**
	 * Generic playback recovery entry point invoked on Play resume, fullscreen enter/exit,
	 * and visibility return across both WebRTC <video> and compatible <img> modes.
	 */
	recoverPlayback(): void {
		if (this.isUsingCompatibleImages() || this.compatibleFramesRequested) {
			this.refreshCompatibleFrames();
			return;
		}
		this.requestKeyframeBoost();
	}

	isUsingCompatibleImages(): boolean {
		return this.compatibleFrameReceiver?.hasPublishedSurface() === true;
	}

	handleCompressedStream(stream: MediaStream): boolean {
		this.compressedStream = stream;
		if (this.isUsingCompatibleImages()) {
			return false;
		}
		this.setUrlCallback(stream);
		return true;
	}

	handleCompatFrameChannel(channel: RTCDataChannel): void {
		this.compatFrameChannel = channel;
		if (this.compatibleFrameReceiver) {
			this.compatibleFrameReceiver.attachChannel(channel);
		} else if (this.compatibleFramesRequested) {
			this.ensureCompatibleFrameReceiver();
		}
	}

	handleSocketCompatFrame(payload: SocketCompatFramePayload): void {
		if (!this.compatibleFrameReceiver) {
			this.ensureCompatibleFrameReceiver();
		}
		this.compatibleFrameReceiver?.receiveSocketFrame(payload);
	}

	requestKeyframeBoost(): void {
		try {
			if (this.peer?.isConnected()) {
				this.peer.send(prepareDataMessageToBoostVideoTrack());
			}
		} catch {
			// ignore if DataChannel is not open yet
		}
		this.safeSendSocketControl('BOOST_VIDEO_TRACK', {});
	}

	requestCodecFallback(): boolean {
		if (!this.peer) return false;
		const nextMode = getFallbackVideoCodecMode(this.videoCodecMode);
		if (this.attemptedCodecModes.has(nextMode)) {
			return false;
		}
		this.attemptedCodecModes.add(nextMode);
		this.videoCodecMode = nextMode;
		this.peer.setVideoCodecMode(nextMode);

		if (this.peer.isConnected()) {
			try {
				this.peer.send(prepareDataMessageToSetVideoCodecMode(nextMode));
			} catch {
				// Socket.IO control below will still deliver the switch
			}
		}
		// Always also send via Socket.IO so the request arrives even if DataChannel isn't open
		this.safeSendSocketControl('SET_VIDEO_CODEC_MODE', { mode: nextMode });
		return true;
	}

	requestCompatibleImageFallback(): boolean {
		if (this.compatibleFramesRequested) return true;
		this.compatibleFramesRequested = true;
		this.ensureCompatibleFrameReceiver();

		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const viewportW = Math.max(window.innerWidth || 1024, 640);
		const viewportH = Math.max(window.innerHeight || 768, 480);
		const maxWidth = Math.min(1920, Math.round(viewportW * dpr));
		const maxHeight = Math.min(1200, Math.round(viewportH * dpr));
		const preferSocket =
			!this.compatFrameChannel ||
			this.compatFrameChannel.readyState !== 'open';

		const options = {
			maxWidth,
			maxHeight,
			fps: 20,
			jpegQuality: 0.85,
			preferSocket,
		};

		// Always send via Socket.IO (guaranteed connected even when WebRTC ICE/UDP fails on iPad HTTP LAN!)
		this.safeSendSocketControl('START_COMPATIBLE_FRAMES', options);
		this.safeSendSocketControl('GET_SHARING_SOURCE_TYPE', {});

		// Also send via DataChannel when open
		if (this.peer?.isConnected()) {
			try {
				this.peer.send(prepareDataMessageToStartCompatibleFrames(options));
			} catch {
				// Socket.IO already delivered START_COMPATIBLE_FRAMES
			}
		}

		// If DataChannel was attempted first and no image renders within 1.5s, force Socket.IO delivery
		if (!preferSocket && this.compatibleSocketEscalationTimer === null) {
			this.compatibleSocketEscalationTimer = setTimeout(() => {
				this.compatibleSocketEscalationTimer = null;
				if (this.compatibleFramesRequested && !this.isUsingCompatibleImages()) {
					this.safeSendSocketControl('START_COMPATIBLE_FRAMES', {
						...options,
						preferSocket: true,
					});
				}
			}, 1500);
		}

		return true;
	}

	async getVideoDecodeStats(): Promise<VideoDecodeStatsSnapshot | null> {
		if (!this.peer) return null;
		const report = await this.peer.getStats();
		if (!report) return null;

		let framesDecoded = 0;
		let bytesReceived = 0;
		let found = false;

		report.forEach((stat) => {
			if (stat.type === 'inbound-rtp') {
				const rtp = stat as RTCInboundRtpStreamStats & {
					mediaType?: string;
					kind?: string;
				};
				if (rtp.kind === 'video' || rtp.mediaType === 'video') {
					found = true;
					framesDecoded += Number(rtp.framesDecoded ?? 0);
					bytesReceived += Number(rtp.bytesReceived ?? 0);
				}
			}
		});

		return found ? { framesDecoded, bytesReceived } : null;
	}

	private ensureCompatibleFrameReceiver(): void {
		if (this.compatibleFrameReceiver) return;
		const receiver = new CompatibleFrameReceiver({
			channel: this.compatFrameChannel,
			onSocketFrameAck: (frameId) => {
				if (this.socket?.connected) {
					this.socket.emit('COMPAT_FRAME_ACK', { frameId });
				}
			},
			onSurfaceReady: (surface) => {
				if (this.compatibleFrameReceiver !== receiver) return;
				this.videoAutoQualityOptimizer.stop();
				this.isStreamStarted = true;
				this.setUrlCallback(surface);
				try {
					this.UIHandler.setIsErrorDialogOpen(false);
					this.UIHandler.errorDialogMessage = ErrorMessage.UNKNOWN_ERROR;
				} catch {
					// ignore UI reset errors
				}
			},
		});
		receiver.setPaused(this.compatibleImagePaused);
		this.compatibleFrameReceiver = receiver;
	}

	stopStream() {
		this.videoAutoQualityOptimizer.stop();
		if (this.compatibleFramesRequested) {
			this.safeSendSocketControl('STOP_COMPATIBLE_FRAMES', {});
			try {
				this.peer?.send(prepareDataMessageToStopCompatibleFrames());
			} catch {
				// ignore if channel already closed
			}
		}
		if (this.compatibleSocketEscalationTimer !== null) {
			clearTimeout(this.compatibleSocketEscalationTimer);
			this.compatibleSocketEscalationTimer = null;
		}
		this.compatibleFramesRequested = false;
		this.compatibleFrameReceiver?.dispose();
		this.compatibleFrameReceiver = null;
		this.compatFrameChannel = null;
		this.compressedStream = null;
		this.setUrlCallback(null);
		this.isStreamStarted = false;

		if (this.peer) {
			try {
				this.peer.removeAllListeners();
				this.peer.destroy();
			} catch (error) {
				console.error('Error destroying peer connection:', error);
			}
			this.peer = null;
		}
	}

	destroy() {
		this.videoAutoQualityOptimizer.stop();

		if (this.beforeunloadHandler) {
			window.removeEventListener('beforeunload', this.beforeunloadHandler);
			this.beforeunloadHandler = null;
		}

		if (this.connectionCheckInterval) {
			clearInterval(this.connectionCheckInterval);
			this.connectionCheckInterval = null;
		}

		if (this.reconnectTimeout) {
			clearTimeout(this.reconnectTimeout);
			this.reconnectTimeout = null;
		}
		if (this.getMyIPTimeout) {
			clearTimeout(this.getMyIPTimeout);
			this.getMyIPTimeout = null;
		}
		if (this.setMyDeviceDetailsTimeout) {
			clearTimeout(this.setMyDeviceDetailsTimeout);
			this.setMyDeviceDetailsTimeout = null;
		}

		if (this.isStreamStarted || this.compatibleFrameReceiver) {
			this.stopStream();
		}

		if (this.peer) {
			try {
				this.peer.removeAllListeners();
				this.peer.destroy();
			} catch (error) {
				console.error('Error destroying peer:', error);
			}
			this.peer = null;
		}

		if (this.socket) {
			this.socket.removeAllListeners();
			this.socket.disconnect();
		}
	}

	createPeer() {
		if (this.peer) {
			try {
				this.peer.removeAllListeners();
				this.peer.destroy();
			} catch (error) {
				console.error('Error cleaning up existing peer:', error);
			}
			this.peer = null;
		}

		this.compatibleFrameReceiver?.dispose();
		this.compatibleFrameReceiver = null;
		this.compatFrameChannel = null;
		if (this.compatibleSocketEscalationTimer !== null) {
			clearTimeout(this.compatibleSocketEscalationTimer);
			this.compatibleSocketEscalationTimer = null;
		}
		this.compatibleFramesRequested = false;

		if (typeof RTCPeerConnection === 'undefined') {
			console.warn(
				'[ClientViewer] RTCPeerConnection unavailable; will use compatible Socket.IO image stream.',
			);
			return;
		}

		const maxBitrateKbps = getRecommendedMaxVideoBitrateKbps();

		const peer = new WebRTCPeer({
			initiator: false,
			config: { iceServers: [] },
			videoCodecMode: this.videoCodecMode,
			remoteOfferTransform: (sdp: string) =>
				transformVideoCodecSdp(sdp, this.videoCodecMode),
			sdpTransform: (sdp: string) => {
				const codecAdapted = transformVideoCodecSdp(sdp, this.videoCodecMode);
				return setSdpMediaBitrate(codecAdapted, 'video', maxBitrateKbps);
			},
		});

		this.peer = peer;
		this.peer.on('error', (e: Error) => {
			console.error('error in WebRTCPeer happened!', e);
			// If Socket.IO signaling is still alive, fall back seamlessly to compatible JPEG images
			// instead of killing the viewer with a WebRTC error modal.
			if (this.socket?.connected && this.partner !== NullUser) {
				this.requestCompatibleImageFallback();
				return;
			}
			setAndShowErrorDialogMessage(this, ErrorMessage.WEBRTC_ERROR);
		});
		peerConnectionHandlePeer(this);
	}

	initApp(user: LocalPeerUser, myIP: string) {
		if (!this.socket) {
			throw new PeerConnectionSocketNotDefined();
		}
		this.socket.emit('USER_ENTER', {
			username: user.username,
			ip: myIP,
		});
	}

	createUser() {
		return new Promise<LocalPeerUser>((resolve) => {
			const username = shortId.generate();
			const id = shortId.generate();

			resolve({
				username,
				id,
			});
		});
	}

	sendEncryptedMessage(payload: SendEncryptedMessagePayload) {
		const socket = this.socket;
		if (!socket) {
			throw new PeerConnectionSocketNotDefined();
		}
		if (!this.user || this.user === NullUser) {
			throw new PeerConnectionUserIsNotDefinedError();
		}
		if (!this.partner || this.partner === NullUser) {
			throw new PeerConnectionPartnerIsNotDefinedError();
		}
		if (!this.partner.username) return;

		this.sendQueue = this.sendQueue
			.then(async () => {
				if (!this.socket || !this.partner?.username) return;
				const msg: ProcessedPayload = await prepareMessage(payload, this.user);
				this.socket.emit('MESSAGE', msg.toSend);
			})
			.catch((error: unknown) => {
				console.error('Failed to send viewer socket message:', error);
			});
	}

	receiveEncryptedMessage(payload: ReceiveEncryptedMessagePayload) {
		void peerConnectionReceiveEncryptedMessage(this, payload);
	}

	createUserAndInitSocket() {
		const socket = this.socket;
		if (!socket) {
			throw new PeerConnectionSocketNotDefined();
		}

		socket.removeAllListeners();

		const userCreatedCallback = (createdUser: LocalPeerUser) => {
			this.user = createdUser;

			peerConnectionHandleSocket(this);

			this.beforeunloadHandler = () => {
				socket.emit('USER_DISCONNECT');
			};
			window.addEventListener('beforeunload', this.beforeunloadHandler);
		};

		void this.createUser().then((newUser: LocalPeerUser) =>
			userCreatedCallback(newUser),
		);
	}
}
