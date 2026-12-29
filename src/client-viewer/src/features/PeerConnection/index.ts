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
	isLegacyIOSOrIPadOS,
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
	prepareDataMessageToSetVideoCodecMode,
} from './simplePeerDataMessages';
import startSocketConnectedCheckingLoop from './startSocketConnectedCheckingLoop';
import { canPlaySocketVideo } from './SocketVideoPlayer';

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

	private preferSocket = false;
	private socketVideoFailed = false;

	get preferCompatibleImages(): boolean {
		return !this.peer;
	}

	private compatibleImagePaused = false;

	private startupTimer: ReturnType<typeof setTimeout> | null = null;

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

		if (this.peer?.isConnected() && !this.compatibleFramesRequested) {
			try {
				this.peer.send(prepareDataMessageToChangeQuality(qualityDecimal));
			} catch (error) {
				console.warn('Unable to send video quality over DataChannel:', error);
			}
		}
		if (this.compatibleFramesRequested || !this.peer?.isConnected()) {
			this.safeSendSocketControl('SET_VIDEO_QUALITY', {
				value: qualityDecimal,
			});
		}
	}

	setCompatibleImagePaused(paused: boolean) {
		if (this.compatibleImagePaused === paused) return;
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
		if (!this.compatibleFramesRequested) return;
		this.compatibleFrameReceiver?.recover();
		this.safeSendSocketControl('REFRESH_COMPATIBLE_FRAMES', {
			preferSocket: this.preferSocket,
		});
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

	private clearStartupTimer(): void {
		if (this.startupTimer !== null) clearTimeout(this.startupTimer);
		this.startupTimer = null;
	}

	handleHostSignal(signal: string): void {
		if (!this.peer) {
			this.requestCompatibleImageFallback();
			return;
		}
		this.peer.signal(signal);
		// Only CALL_USER follows host confirmation. Give LAN ICE a chance to
		// open the binary channel, even on a WebKit data-only connection.
		if (
			this.startupTimer === null &&
			!this.isStreamStarted &&
			!this.compatibleFramesRequested
		) {
			this.startupTimer = setTimeout(
				() => {
					this.startupTimer = null;
					this.requestCompatibleImageFallback();
				},
				isLegacyIOSOrIPadOS() ? 3000 : 6500,
			);
		}
	}

	handleCompressedStream(stream: MediaStream): boolean {
		if (this.compatibleFramesRequested || this.preferCompatibleImages)
			return false;
		this.clearStartupTimer();
		this.compressedStream = stream;
		this.setUrlCallback(stream);
		return true;
	}

	handleCompatFrameChannel(channel: RTCDataChannel): void {
		this.compatFrameChannel = channel;
		const onOpen = () => {
			if (this.compatFrameChannel !== channel || this.preferSocket) return;
			this.compatibleFrameReceiver?.attachChannel(channel);
		};
		if (channel.readyState === 'open') onOpen();
		else channel.addEventListener('open', onOpen, { once: true });
		channel.addEventListener(
			'close',
			() => {
				if (
					this.compatFrameChannel === channel &&
					this.compatibleFramesRequested
				) {
					this.switchToSocketFrames();
				}
			},
			{ once: true },
		);
	}

	handleSocketCompatFrame(payload: SocketCompatFramePayload): void {
		if (!this.compatibleFramesRequested) return;
		this.compatibleFrameReceiver?.receiveSocketFrame(payload);
	}

	requestKeyframeBoost(): void {
		try {
			if (this.peer?.isConnected()) {
				this.peer.send(prepareDataMessageToBoostVideoTrack());
				return;
			}
		} catch {
			// ignore if DataChannel is not open yet
		}
		this.safeSendSocketControl('BOOST_VIDEO_TRACK', {});
	}

	requestCodecFallback(): boolean {
		if (!this.peer || this.compatibleFramesRequested) return false;
		if (isLegacyIOSOrIPadOS() && !this.peer.isConnected()) return false;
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
				return true;
			} catch {
				// Socket.IO control below will still deliver the switch
			}
		}
		this.safeSendSocketControl('SET_VIDEO_CODEC_MODE', { mode: nextMode });
		return true;
	}

	requestCompatibleImageFallback(): boolean {
		if (this.compatibleFramesRequested) return true;
		this.clearStartupTimer();
		this.compatibleFramesRequested = true;
		// An open data channel says nothing about the video decoder. Prefer
		// compressed AVC to full-size JPEGs when WebKit can play MP4 fragments.
		this.preferSocket =
			this.preferSocket ||
			this.compatFrameChannel?.readyState !== 'open' ||
			(isLegacyIOSOrIPadOS() && canPlaySocketVideo());
		this.videoAutoQualityOptimizer.stop();
		this.ensureCompatibleFrameReceiver();
		this.startCompatibleFrames();
		this.safeSendSocketControl('GET_SHARING_SOURCE_TYPE', {});
		return true;
	}

	switchToSocketFrames(): void {
		if (this.preferSocket) return;
		this.preferSocket = true;
		if (!this.compatibleFramesRequested) {
			this.requestCompatibleImageFallback();
			return;
		}
		this.compatibleFrameReceiver?.detachChannel();
		this.startCompatibleFrames();
	}

	private startCompatibleFrames(): void {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const viewportW = Math.max(window.innerWidth || 1024, 640);
		const viewportH = Math.max(window.innerHeight || 768, 480);
		const legacy = isLegacyIOSOrIPadOS() || this.preferCompatibleImages;
		// A share can begin in portrait and then rotate into fullscreen.
		const width = legacy ? Math.max(viewportW, viewportH) : viewportW;
		// Serialize controls on a single connection. A late duplicated START
		// from a stalled data channel could otherwise undo socket failover.
		this.safeSendSocketControl('START_COMPATIBLE_FRAMES', {
			maxWidth: Math.min(1920, Math.round(width * dpr)),
			maxHeight: Math.min(1200, Math.round(viewportH * dpr)),
			fps: 30,
			jpegQuality: 0.86,
			h264:
				legacy &&
				this.preferSocket &&
				!this.socketVideoFailed &&
				canPlaySocketVideo(),
			preferSocket: this.preferSocket,
		});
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
			channel: this.preferSocket ? null : this.compatFrameChannel,
			onStall: (restart) => {
				if (this.compatibleFrameReceiver !== receiver) return;
				if (!restart) this.refreshCompatibleFrames();
				else if (!this.preferSocket) this.switchToSocketFrames();
				else if (!this.socketVideoFailed) receiver.disableSocketVideo();
				else this.startCompatibleFrames();
			},
			onVideoFailed: () => {
				if (this.compatibleFrameReceiver !== receiver) return;
				this.socketVideoFailed = true;
				this.startCompatibleFrames();
			},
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
		}
		this.clearStartupTimer();
		this.preferSocket = false;
		this.socketVideoFailed = false;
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
		this.clearStartupTimer();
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
		this.clearStartupTimer();
		this.preferSocket = false;
		this.socketVideoFailed = false;
		this.compatibleFramesRequested = false;

		if (typeof RTCPeerConnection === 'undefined') {
			console.warn(
				'[ClientViewer] RTCPeerConnection unavailable; using socket playback.',
			);
			return;
		}

		const maxBitrateKbps = getRecommendedMaxVideoBitrateKbps();

		try {
			this.peer = new WebRTCPeer({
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
		} catch (error) {
			console.warn(
				'[ClientViewer] WebRTC unavailable, using compatible images',
				error,
			);
			return;
		}
		this.peer.on('close', () => {
			if (this.socket?.connected && this.partner !== NullUser)
				this.switchToSocketFrames();
		});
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
