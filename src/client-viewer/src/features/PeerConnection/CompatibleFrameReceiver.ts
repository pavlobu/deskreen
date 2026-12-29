/**
 * Viewer-side compatible direct-image receiver (modeled on Deskreen Pro's RawFrameReceiver
 * directImages mode).
 *
 * Accepts JPEG frames from EITHER:
 *   - WebRTC binary DataChannel ('deskreen-compat-frames'), OR
 *   - Socket.IO binary ('COMPAT_FRAME' event with 'COMPAT_FRAME_ACK' backpressure)
 *
 * Renders directly into an HTMLDivElement > HTMLImageElement surface via object URLs,
 * completely bypassing <video>, VideoToolbox, MediaSource, WebRTC ICE/UDP issues, and
 * WebKit's createImageBitmap bugs. Includes a stuck-decode watchdog and explicit
 * `recover()` hook so fullscreen transitions and Play/Pause toggles can never freeze it.
 */

import {
	CompatibleFrameAssembler,
	type AssembledCompatibleFrame,
} from '../../../../shared/webrtc/compatibleFrameProtocol';
import { decodeImageElement, releaseImageElement } from '../../utils/decodeImage';

export interface SocketCompatFramePayload {
	frameId?: number;
	width?: number;
	height?: number;
	data?: ArrayBuffer | Uint8Array | Blob | { data?: number[] };
}

export interface CompatibleFrameReceiverOptions {
	channel?: RTCDataChannel | null;
	onSurfaceReady: (surface: HTMLDivElement) => void;
	onSocketFrameAck?: (frameId: number) => void;
}

const DECODE_STUCK_TIMEOUT_MS = 2000;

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
	if (
		typeof data === 'object' &&
		'data' in data &&
		Array.isArray(data.data)
	) {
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

	private displayedImage: HTMLImageElement | null = null;

	private latestImage: HTMLImageElement | null = null;

	private pendingFrame: AssembledCompatibleFrame | null = null;

	private decoding = false;

	private decodingStartedAt = 0;

	private decodeGeneration = 0;

	private paused = false;

	private disposed = false;

	private surfacePublished = false;

	constructor(options: CompatibleFrameReceiverOptions) {
		this.onSurfaceReady = options.onSurfaceReady;
		this.onSocketFrameAck = options.onSocketFrameAck;
		if (options.channel) {
			this.attachChannel(options.channel);
		}
	}

	attachChannel(channel: RTCDataChannel): void {
		if (this.disposed || this.channel === channel) return;
		if (this.channel) {
			this.channel.removeEventListener('message', this.handleMessage);
		}
		this.channel = channel;
		this.channel.binaryType = 'arraybuffer';
		this.channel.addEventListener('message', this.handleMessage);
	}

	receiveSocketFrame(payload: SocketCompatFramePayload): void {
		if (this.disposed || !payload) return;
		const frameId = Number(payload.frameId ?? 0);
		const width = Number(payload.width ?? 0);
		const height = Number(payload.height ?? 0);

		if (payload.data instanceof Blob) {
			void payload.data.arrayBuffer().then((buffer) => {
				if (this.disposed) return;
				this.enqueueCompleteFrame({
					frameId,
					width,
					height,
					bytes: new Uint8Array(buffer),
				});
				this.onSocketFrameAck?.(frameId);
			});
			return;
		}

		const bytes = toArrayBufferBytes(payload.data);
		if (!bytes || bytes.byteLength === 0) return;

		this.enqueueCompleteFrame({
			frameId,
			width,
			height,
			bytes,
		});
		this.onSocketFrameAck?.(frameId);
	}

	setPaused(paused: boolean): void {
		this.paused = paused;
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
			void event.data.arrayBuffer().then((buffer) => {
				if (!this.disposed) {
					this.processChunk(buffer);
				}
			});
		}
	};

	private processChunk(chunk: ArrayBuffer): void {
		const assembled = this.assembler.push(chunk);
		if (!assembled) return;
		this.enqueueCompleteFrame(assembled);
	}

	private enqueueCompleteFrame(frame: AssembledCompatibleFrame): void {
		// Always keep only the newest complete frame so slow devices never accumulate lag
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
				const blob = new Blob([frame.bytes], { type: 'image/jpeg' });
				let image: HTMLImageElement;
				try {
					image = await decodeImageElement(blob);
				} catch {
					continue;
				}
				if (this.disposed || this.decodeGeneration !== generation) {
					releaseImageElement(image);
					return;
				}
				image.alt = '';
				image.draggable = false;
				image.style.position = 'absolute';
				image.style.top = '0';
				image.style.right = '0';
				image.style.bottom = '0';
				image.style.left = '0';
				image.style.width = '100%';
				image.style.height = '100%';
				image.style.objectFit = 'contain';
				image.style.display = 'block';
				if (frame.width > 0) {
					image.dataset.sourceWidth = String(frame.width);
				}
				if (frame.height > 0) {
					image.dataset.sourceHeight = String(frame.height);
				}

				if (this.latestImage && this.latestImage !== this.displayedImage) {
					releaseImageElement(this.latestImage);
				}
				this.latestImage = image;
				this.displayLatestImage();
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
		if (!this.surface) {
			this.surface = document.createElement('div');
			this.surface.className = 'vw-compat-image-surface';
		}

		this.surface.replaceChildren(nextImage);
		this.displayedImage = nextImage;
		releaseImageElement(previousImage);

		if (!this.surfacePublished) {
			this.surfacePublished = true;
			this.onSurfaceReady(this.surface);
		}
	}
}
