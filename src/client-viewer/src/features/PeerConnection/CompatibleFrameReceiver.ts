/**
 * Viewer-side compatible direct-image receiver (modeled on Deskreen Pro's RawFrameReceiver
 * directImages mode).
 *
 * Plays H.264 fragments via MediaSource when available. JPEG fallback accepts:
 *   - WebRTC binary DataChannel ('deskreen-compat-frames'), OR
 *   - Socket.IO binary ('COMPAT_FRAME' event with 'COMPAT_FRAME_ACK' backpressure)
 *
 * Both paths share a surface, presentation watchdog and recovery controls.
 * A decoder error switches to JPEG without replacing the mounted surface.
 */

import {
	CompatibleFrameAssembler,
	COMPAT_FRAME_MAX_BYTES,
} from '../../../../shared/webrtc/compatibleFrameProtocol';
import {
	decodeImageElement,
	releaseImageElement,
} from '../../utils/decodeImage';
import SocketVideoPlayer from './SocketVideoPlayer';

export interface SocketCompatFramePayload {
	format?: 'h264' | 'jpeg';
	frameId?: number;
	width?: number;
	height?: number;
	data?: ArrayBuffer | Uint8Array | Blob | { data?: number[] };
}

export interface CompatibleFrameReceiverOptions {
	channel?: RTCDataChannel | null;
	onSurfaceReady: (surface: HTMLDivElement) => void;
	onSocketFrameAck?: (frameId: number) => void;
	onStall?: (restart: boolean) => void;
	onVideoFailed?: () => void;
}

const DECODE_STUCK_TIMEOUT_MS = 2000;
const PROGRESS_TIMEOUT_MS = 2500;

type PendingFrame = {
	frameId: number;
	bytes: Uint8Array<ArrayBuffer> | Blob;
	socket?: boolean;
};

function toArrayBufferBytes(
	data: SocketCompatFramePayload['data'],
): Uint8Array<ArrayBuffer> | null {
	if (!data) return null;
	if (data instanceof ArrayBuffer) {
		return new Uint8Array(data);
	}
	if (data instanceof Uint8Array) {
		const copy = new Uint8Array(new ArrayBuffer(data.byteLength));
		copy.set(data);
		return copy;
	}
	if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
		const copy = new Uint8Array(new ArrayBuffer(data.data.length));
		copy.set(data.data);
		return copy;
	}
	return null;
}

export default class CompatibleFrameReceiver {
	private channel: RTCDataChannel | null = null;

	private readonly assembler = new CompatibleFrameAssembler();

	private readonly onSurfaceReady: (surface: HTMLDivElement) => void;

	private readonly onSocketFrameAck?: (frameId: number) => void;

	private surface: HTMLDivElement | null = null;

	private player: SocketVideoPlayer | null = null;
	private videoFailed = false;
	private readonly onVideoFailed?: () => void;

	private displayedImage: HTMLImageElement | null = null;

	private latestImage: HTMLImageElement | null = null;

	private pendingFrame: PendingFrame | null = null;

	private progressTimer?: ReturnType<typeof setInterval>;

	private lastProgressAt = Date.now();

	private awaitingRefresh = false;

	private blobQueue: Promise<void> = Promise.resolve();

	private decoding = false;

	private decodingStartedAt = 0;

	private decodeGeneration = 0;

	private paused = false;

	private disposed = false;

	private surfacePublished = false;

	constructor(options: CompatibleFrameReceiverOptions) {
		this.onVideoFailed = options.onVideoFailed;
		this.onSurfaceReady = options.onSurfaceReady;
		this.onSocketFrameAck = options.onSocketFrameAck;
		if (options.channel) {
			this.attachChannel(options.channel);
		}
		if (options.onStall) {
			// A stalled channel can still report "open". Only publishing a
			// decoded image counts as progress. Probe static desktops first.
			this.progressTimer = setInterval(() => {
				if (this.paused || document.hidden) {
					this.noteProgress();
					return;
				}
				if (Date.now() - this.lastProgressAt < PROGRESS_TIMEOUT_MS) return;
				const restart = this.awaitingRefresh;
				this.lastProgressAt = Date.now();
				this.awaitingRefresh = !restart;
				options.onStall?.(restart);
			}, 500);
		}
	}

	private noteProgress(): void {
		this.lastProgressAt = Date.now();
		this.awaitingRefresh = false;
	}

	attachChannel(channel: RTCDataChannel): void {
		if (this.disposed || this.channel === channel) return;
		this.detachChannel();
		this.channel = channel;
		this.channel.binaryType = 'arraybuffer';
		this.channel.addEventListener('message', this.handleMessage);
	}

	detachChannel(): void {
		this.channel?.removeEventListener('message', this.handleMessage);
		this.channel = null;
		this.pendingFrame = null;
		this.recover();
	}

	receiveSocketFrame(payload: SocketCompatFramePayload): void {
		if (this.disposed || !payload) return;
		const frameId = Number(payload.frameId ?? 0);
		if (payload.format === 'h264') {
			if (this.videoFailed) return;
			const bytes = toArrayBufferBytes(payload.data);
			if (!bytes?.length || bytes.byteLength > COMPAT_FRAME_MAX_BYTES) {
				this.disableSocketVideo();
				return;
			}
			try {
				if (!this.player) {
					this.player = new SocketVideoPlayer(
						(id) => this.ackSocketFrame(id),
						() => this.noteProgress(),
						() => this.disableSocketVideo(),
					);
					this.player.setPaused(this.paused);
					this.showElement(this.player.video);
				}
				this.player.push(frameId, bytes);
			} catch {
				this.disableSocketVideo();
			}
			return;
		}
		this.player?.dispose();
		this.player = null;
		// A socket message is already a complete JPEG. Keep WebKit Blobs
		// intact so asynchronous FileReader calls can't reorder whole frames.
		const bytes =
			payload.data instanceof Blob
				? payload.data
				: toArrayBufferBytes(payload.data);
		if (!bytes) return;
		const size = bytes instanceof Blob ? bytes.size : bytes.byteLength;
		if (!size || size > COMPAT_FRAME_MAX_BYTES) return;
		this.enqueueCompleteFrame({ frameId, bytes, socket: true });
	}

	private ackSocketFrame(frameId: number): void {
		if (!this.disposed) this.onSocketFrameAck?.(frameId);
	}

	disableSocketVideo(): void {
		if (this.disposed || this.videoFailed) return;
		this.videoFailed = true;
		this.player?.dispose();
		this.player = null;
		this.onVideoFailed?.();
	}

	setPaused(paused: boolean): void {
		this.noteProgress();
		this.paused = paused;
		this.player?.setPaused(paused);
		if (this.player) return;
		if (!paused) {
			this.displayLatestImage();
			if (this.pendingFrame) {
				void this.decodeLoop();
			}
		}
	}

	/**
	 * Immediately unsticks any stalled decode loop (e.g. after iPad Safari fullscreen
	 * animation or Play/Pause recovery) and re-paints the latest frame.
	 */
	recover(): void {
		if (this.disposed) return;
		if (this.player) {
			this.player.setPaused(this.paused);
			return;
		}
		this.blobQueue = Promise.resolve();
		this.decodeGeneration += 1;
		this.decoding = false;
		this.decodingStartedAt = 0;
		this.assembler.reset();
		if (!this.paused) {
			this.displayLatestImage();
			if (this.pendingFrame) {
				void this.decodeLoop();
			}
		}
	}

	hasPublishedSurface(): boolean {
		return this.surfacePublished;
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.player?.dispose();
		this.player = null;
		clearInterval(this.progressTimer);
		this.decodeGeneration += 1;
		if (this.channel) {
			this.channel.removeEventListener('message', this.handleMessage);
			this.channel = null;
		}
		this.assembler.reset();
		this.pendingFrame = null;
		if (this.latestImage && this.latestImage !== this.displayedImage) {
			releaseImageElement(this.latestImage);
		}
		this.latestImage = null;
		releaseImageElement(this.displayedImage);
		this.displayedImage = null;
		this.surface?.replaceChildren();
		this.surface?.remove();
		this.surface = null;
	}

	private handleMessage = (event: MessageEvent): void => {
		if (this.disposed) return;
		if (event.data instanceof ArrayBuffer) {
			this.processChunk(event.data);
			return;
		}
		if (event.data instanceof Blob) {
			const blob = event.data;
			const generation = this.decodeGeneration;
			// Some old WebKit versions deliver Blobs despite binaryType.
			// Parallel FileReader callbacks can otherwise reorder the chunks.
			this.blobQueue = this.blobQueue
				.then(async () => {
					if (this.disposed || generation !== this.decodeGeneration) return;
					const buffer = await blob.arrayBuffer();
					if (!this.disposed && generation === this.decodeGeneration)
						this.processChunk(buffer);
				})
				.catch(() => this.assembler.reset());
		}
	};

	private processChunk(chunk: ArrayBuffer): void {
		const assembled = this.assembler.push(chunk);
		if (!assembled) return;
		this.enqueueCompleteFrame(assembled);
	}

	private enqueueCompleteFrame(frame: PendingFrame): void {
		// Always keep only the newest complete frame so slow devices never accumulate lag
		if (this.pendingFrame?.socket)
			this.ackSocketFrame(this.pendingFrame.frameId);
		this.pendingFrame = frame;
		void this.decodeLoop();
	}

	private async decodeLoop(): Promise<void> {
		if (this.disposed) return;
		if (this.decoding) {
			if (Date.now() - this.decodingStartedAt < DECODE_STUCK_TIMEOUT_MS) {
				return;
			}
			// Safety valve: previous decode hung during a browser transition — supersede it
			this.decodeGeneration += 1;
			this.decoding = false;
		}

		const generation = this.decodeGeneration;
		this.decoding = true;
		this.decodingStartedAt = Date.now();
		try {
			while (
				this.pendingFrame &&
				!this.disposed &&
				this.decodeGeneration === generation
			) {
				const frame = this.pendingFrame;
				this.pendingFrame = null;
				this.decodingStartedAt = Date.now();
				const blob =
					frame.bytes instanceof Blob
						? frame.bytes.slice(0, frame.bytes.size, 'image/jpeg')
						: new Blob([frame.bytes], { type: 'image/jpeg' });
				let image: HTMLImageElement;
				try {
					image = await decodeImageElement(blob);
				} catch {
					if (frame.socket) this.ackSocketFrame(frame.frameId);
					continue;
				}
				if (this.disposed || this.decodeGeneration !== generation) {
					releaseImageElement(image);
					if (frame.socket) this.ackSocketFrame(frame.frameId);
					return;
				}
				image.alt = '';
				image.draggable = false;

				if (this.latestImage && this.latestImage !== this.displayedImage) {
					releaseImageElement(this.latestImage);
				}
				this.latestImage = image;
				this.displayLatestImage();
				// Pace socket delivery by decode throughput, not the network alone.
				if (frame.socket) this.ackSocketFrame(frame.frameId);
			}
		} finally {
			if (this.decodeGeneration === generation) {
				this.decoding = false;
			}
		}
	}

	private displayLatestImage(): void {
		if (
			this.disposed ||
			this.paused ||
			!this.latestImage ||
			this.latestImage === this.displayedImage
		) {
			return;
		}

		const nextImage = this.latestImage;
		const previousImage = this.displayedImage;
		this.showElement(nextImage);
		this.noteProgress();
		this.displayedImage = nextImage;
		releaseImageElement(previousImage);
	}

	private showElement(element: HTMLImageElement | HTMLVideoElement): void {
		if (!this.surface) {
			this.surface = document.createElement('div');
			this.surface.className = 'vw-compat-image-surface';
		}

		this.surface.replaceChildren(element);

		if (!this.surfacePublished) {
			this.surfacePublished = true;
			this.onSurfaceReady(this.surface);
		}
	}
}
