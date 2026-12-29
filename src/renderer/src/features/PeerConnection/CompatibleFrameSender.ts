/**
 * Host-side compatible JPEG frame streamer (pure browser JS APIs in Electron's helper renderer).
 *
 * Stays 100% idle unless a viewing device explicitly requests compatible frames
 * (automatically triggered when WebRTC <video> stays black, fails to decode, or
 * ICE/DataChannel cannot connect on HTTP LAN — such as iPadOS 17 Safari / CriOS
 * and legacy browsers).
 *
 * Deadlock-free capture pipeline (works even in hidden show:false Electron windows):
 *   1. MediaStreamTrackProcessor (WebCodecs VideoFrame) — NEVER combined with
 *      ImageCapture on the same track so grabFrame() can never deadlock it!
 *      Caches the last painted canvas frame so refresh requests can re-emit
 *      immediately even when the desktop is 100% static.
 *   2. ImageCapture.grabFrame() (only when WebCodecs processor is unavailable,
 *      always guarded by a hard timeout).
 *   3. Hidden <video> element fallback.
 *
 * Hard safety invariants:
 *   - Every async step (grabFrame, toBlob) is bounded by a timeout
 *   - Stuck-encoding watchdog resets `encoding` if anything ever stalls > 2000ms
 *   - `refresh()` immediately unsticks Socket.IO backpressure, re-emits the current
 *     frame, and restarts track capture if the reader ended.
 */

import type { Socket } from 'socket.io-client';
import {
	COMPAT_FRAME_MAX_CHUNK_PAYLOAD,
	encodeCompatibleFrameChunks,
} from '../../../../shared/webrtc/compatibleFrameProtocol';

export interface CompatibleFrameStreamOptions {
	maxWidth?: number;
	maxHeight?: number;
	fps?: number;
	jpegQuality?: number;
	preferSocket?: boolean;
}

interface WebCodecsVideoFrame {
	displayWidth?: number;
	displayHeight?: number;
	codedWidth?: number;
	codedHeight?: number;
	close: () => void;
}

interface TrackProcessorInstance {
	readable: ReadableStream<WebCodecsVideoFrame>;
}

interface TrackProcessorConstructor {
	new (init: { track: MediaStreamTrack }): TrackProcessorInstance;
}

interface ImageCaptureInstance {
	grabFrame: () => Promise<ImageBitmap>;
}

interface ImageCaptureConstructor {
	new (track: MediaStreamTrack): ImageCaptureInstance;
}

const DEFAULT_MAX_WIDTH = 1920;
const DEFAULT_MAX_HEIGHT = 1200;
const DEFAULT_FPS = 20;
const DEFAULT_JPEG_QUALITY = 0.85;
const MAX_DATACHANNEL_BUFFERED_BYTES = 512 * 1024;
const SOCKET_ACK_TIMEOUT_MS = 1000;
const ASYNC_OP_TIMEOUT_MS = 1000;
const ENCODING_STUCK_TIMEOUT_MS = 2000;

function snapEven(value: number): number {
	return Math.max(2, Math.floor(value / 2) * 2);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => {
			reject(new Error('Operation timed out'));
		}, timeoutMs);
		promise.then(
			(val) => {
				clearTimeout(timer);
				resolve(val);
			},
			(err) => {
				clearTimeout(timer);
				reject(err);
			},
		);
	});
}

export default class CompatibleFrameSender {
	private channel: RTCDataChannel | null = null;

	private socket: Socket | null = null;

	private stream: MediaStream | null = null;

	private boundTrackId: string | null = null;

	private processorReader: ReadableStreamDefaultReader<WebCodecsVideoFrame> | null =
		null;

	private latestVideoFrame: WebCodecsVideoFrame | null = null;

	private imageCapture: ImageCaptureInstance | null = null;

	private video: HTMLVideoElement | null = null;

	private canvas: HTMLCanvasElement | null = null;

	private context: CanvasRenderingContext2D | null = null;

	private hasPaintedCanvas = false;

	private forceEmitCachedCanvas = false;

	private timer: ReturnType<typeof setInterval> | null = null;

	private active = false;

	private encoding = false;

	private encodingStartedAt = 0;

	private preferSocket = false;

	private socketFrameInFlight = false;

	private socketFrameSentAt = 0;

	private lastAckedFrameId = 0;

	private frameId = 0;

	private maxWidth = DEFAULT_MAX_WIDTH;

	private maxHeight = DEFAULT_MAX_HEIGHT;

	private fps = DEFAULT_FPS;

	private jpegQuality = DEFAULT_JPEG_QUALITY;

	private qualityScale = 1;

	attachSocket(socket: Socket | null): void {
		this.socket = socket;
	}

	attachChannel(channel: RTCDataChannel | null): void {
		this.channel = channel;
		if (!channel) return;
		channel.binaryType = 'arraybuffer';
		channel.onclose = () => {
			if (this.channel === channel) {
				this.channel = null;
			}
		};
	}

	ackSocketFrame(frameId?: number): void {
		if (typeof frameId === 'number' && frameId >= this.lastAckedFrameId) {
			this.lastAckedFrameId = frameId;
		}
		this.socketFrameInFlight = false;
	}

	/**
	 * Immediately unsticks any stalled transport/encoder state (e.g. after iPad fullscreen
	 * transitions or Play/Pause toggles), re-emits the current frame, and ensures track
	 * capture is alive.
	 */
	refresh(
		stream: MediaStream | null,
		options?: CompatibleFrameStreamOptions,
	): void {
		this.stream = stream ?? this.stream;
		if (typeof options?.preferSocket === 'boolean') {
			this.preferSocket = options.preferSocket;
		}
		this.socketFrameInFlight = false;
		this.encoding = false;
		this.encodingStartedAt = 0;
		this.forceEmitCachedCanvas = true;

		if (!this.active) {
			this.start(this.stream, options);
			return;
		}

		// If the capture pipeline went down or track changed, rebind cleanly
		const track = this.stream?.getVideoTracks()[0] ?? null;
		const captureMissing =
			!this.processorReader && !this.imageCapture && !this.video;
		if (
			this.stream &&
			(captureMissing || (track && track.id !== this.boundTrackId))
		) {
			this.stopTrackCapture();
			this.startTrackCapture(this.stream);
		}

		void this.captureAndSendFrame();
	}

	setStream(stream: MediaStream | null): void {
		this.stream = stream;
		if (!this.active) return;
		const track = stream?.getVideoTracks()[0] ?? null;
		if (track && track.id === this.boundTrackId) {
			return;
		}
		this.stopTrackCapture();
		if (stream) {
			this.startTrackCapture(stream);
		}
	}

	setQualityScale(scale: number): void {
		if (!Number.isFinite(scale) || scale <= 0) return;
		this.qualityScale = Math.min(1, Math.max(0.25, scale));
		this.forceEmitCachedCanvas = true;
	}

	start(
		stream: MediaStream | null,
		options?: CompatibleFrameStreamOptions,
	): void {
		this.stream = stream ?? this.stream;
		if (options?.maxWidth && Number.isFinite(options.maxWidth)) {
			this.maxWidth = Math.min(1920, Math.max(480, Math.round(options.maxWidth)));
		}
		if (options?.maxHeight && Number.isFinite(options.maxHeight)) {
			this.maxHeight = Math.min(
				1200,
				Math.max(320, Math.round(options.maxHeight)),
			);
		}
		if (options?.fps && Number.isFinite(options.fps)) {
			this.fps = Math.min(30, Math.max(6, Math.round(options.fps)));
		}
		if (options?.jpegQuality && Number.isFinite(options.jpegQuality)) {
			this.jpegQuality = Math.min(0.92, Math.max(0.45, options.jpegQuality));
		}
		if (typeof options?.preferSocket === 'boolean') {
			this.preferSocket = options.preferSocket;
		}

		this.active = true;
		this.socketFrameInFlight = false;
		this.encoding = false;
		this.encodingStartedAt = 0;
		this.forceEmitCachedCanvas = true;
		this.ensureCanvas();

		if (this.stream) {
			const track = this.stream.getVideoTracks()[0] ?? null;
			const captureMissing =
				!this.processorReader && !this.imageCapture && !this.video;
			if (captureMissing || !track || track.id !== this.boundTrackId) {
				this.stopTrackCapture();
				this.startTrackCapture(this.stream);
			}
		}

		if (this.timer !== null) {
			clearInterval(this.timer);
		}
		const intervalMs = Math.max(33, Math.round(1000 / this.fps));
		this.timer = setInterval(() => {
			void this.captureAndSendFrame();
		}, intervalMs);

		void this.captureAndSendFrame();
	}

	stop(): void {
		this.active = false;
		if (this.timer !== null) {
			clearInterval(this.timer);
			this.timer = null;
		}
		this.encoding = false;
		this.encodingStartedAt = 0;
		this.socketFrameInFlight = false;
		this.hasPaintedCanvas = false;
		this.forceEmitCachedCanvas = false;
		this.stopTrackCapture();
		this.canvas = null;
		this.context = null;
	}

	dispose(): void {
		this.stop();
		this.channel = null;
		this.stream = null;
	}

	private ensureCanvas(): void {
		if (!this.canvas) {
			this.canvas = document.createElement('canvas');
			this.context = this.canvas.getContext('2d', { alpha: false });
		}
	}

	private startTrackCapture(stream: MediaStream): void {
		const track = stream.getVideoTracks()[0] ?? null;
		if (!track) return;
		this.boundTrackId = track.id;

		const globalObj = globalThis as unknown as {
			MediaStreamTrackProcessor?: TrackProcessorConstructor;
			ImageCapture?: ImageCaptureConstructor;
		};

		// Tier 1: WebCodecs MediaStreamTrackProcessor ONLY (never simultaneously with ImageCapture
		// on the same track, which can deadlock grabFrame() on static desktops in Chromium)
		if (typeof globalObj.MediaStreamTrackProcessor === 'function') {
			try {
				const processor = new globalObj.MediaStreamTrackProcessor({ track });
				const reader = processor.readable.getReader();
				this.processorReader = reader;
				void this.pumpTrackProcessor(reader);
				return;
			} catch (error) {
				console.warn(
					'[CompatibleFrameSender] MediaStreamTrackProcessor unavailable, falling back:',
					error,
				);
			}
		}

		// Tier 2: ImageCapture.grabFrame() (only if WebCodecs processor is unavailable)
		if (typeof globalObj.ImageCapture === 'function') {
			try {
				this.imageCapture = new globalObj.ImageCapture(track);
				return;
			} catch (error) {
				console.warn(
					'[CompatibleFrameSender] ImageCapture unavailable, falling back to video element:',
					error,
				);
			}
		}

		// Tier 3: Hidden <video> element fallback
		this.ensureFallbackVideo(stream);
	}

	private async pumpTrackProcessor(
		reader: ReadableStreamDefaultReader<WebCodecsVideoFrame>,
	): Promise<void> {
		try {
			while (this.active && this.processorReader === reader) {
				const { value, done } = await reader.read();
				if (done || !value) break;
				if (!this.active || this.processorReader !== reader) {
					value.close();
					break;
				}
				this.latestVideoFrame?.close();
				this.latestVideoFrame = value;
			}
		} catch (error) {
			if (this.active && this.processorReader === reader) {
				console.warn('[CompatibleFrameSender] Track processor ended:', error);
			}
		} finally {
			if (this.processorReader === reader) {
				this.processorReader = null;
				if (this.active && this.stream) {
					this.ensureFallbackVideo(this.stream);
				}
			}
		}
	}

	private ensureFallbackVideo(stream: MediaStream): void {
		if (!this.video) {
			const video = document.createElement('video');
			video.muted = true;
			video.defaultMuted = true;
			video.playsInline = true;
			video.autoplay = true;
			video.style.position = 'fixed';
			video.style.left = '-9999px';
			video.style.top = '-9999px';
			video.style.width = '1px';
			video.style.height = '1px';
			video.style.opacity = '0';
			video.style.pointerEvents = 'none';
			document.body?.appendChild(video);
			this.video = video;
		}
		if (this.video.srcObject !== stream) {
			this.video.srcObject = stream;
		}
		void this.video.play().catch(() => {
			// Autoplay inside hidden renderer may resolve asynchronously
		});
	}

	private stopTrackCapture(): void {
		this.boundTrackId = null;
		const reader = this.processorReader;
		this.processorReader = null;
		if (reader) {
			void reader.cancel().catch(() => {
				// ignore cancel error
			});
		}
		this.latestVideoFrame?.close();
		this.latestVideoFrame = null;
		this.imageCapture = null;
		if (this.video) {
			try {
				this.video.pause();
				this.video.srcObject = null;
				this.video.remove();
			} catch {
				// ignore teardown error
			}
			this.video = null;
		}
	}

	private hasReadyTransport(): 'datachannel' | 'socket' | null {
		const dcReady =
			!this.preferSocket &&
			this.channel !== null &&
			this.channel.readyState === 'open';
		if (dcReady) {
			if (this.channel!.bufferedAmount > MAX_DATACHANNEL_BUFFERED_BYTES) {
				return null;
			}
			return 'datachannel';
		}

		if (this.socket?.connected) {
			if (
				this.socketFrameInFlight &&
				Date.now() - this.socketFrameSentAt < SOCKET_ACK_TIMEOUT_MS
			) {
				return null;
			}
			return 'socket';
		}

		return null;
	}

	private computeTargetSize(
		sourceWidth: number,
		sourceHeight: number,
	): { width: number; height: number } {
		const scaledCapWidth = Math.max(320, this.maxWidth * this.qualityScale);
		const scaledCapHeight = Math.max(240, this.maxHeight * this.qualityScale);
		const ratio = Math.min(
			1,
			scaledCapWidth / sourceWidth,
			scaledCapHeight / sourceHeight,
		);
		return {
			width: snapEven(sourceWidth * ratio),
			height: snapEven(sourceHeight * ratio),
		};
	}

	private async drawLatestSourceToCanvas(): Promise<{
		width: number;
		height: number;
	} | null> {
		const canvas = this.canvas;
		const context = this.context;
		if (!canvas || !context) return null;

		// Tier 1: WebCodecs VideoFrame (newest frame pushed by MediaStreamTrackProcessor)
		if (this.latestVideoFrame) {
			const frame = this.latestVideoFrame;
			this.latestVideoFrame = null;
			try {
				const srcW = frame.displayWidth || frame.codedWidth || 0;
				const srcH = frame.displayHeight || frame.codedHeight || 0;
				if (srcW > 0 && srcH > 0) {
					const target = this.computeTargetSize(srcW, srcH);
					if (canvas.width !== target.width || canvas.height !== target.height) {
						canvas.width = target.width;
						canvas.height = target.height;
					}
					context.drawImage(
						frame as unknown as CanvasImageSource,
						0,
						0,
						target.width,
						target.height,
					);
					this.hasPaintedCanvas = true;
					this.forceEmitCachedCanvas = false;
					return target;
				}
			} finally {
				frame.close();
			}
			return null;
		}

		// Tier 2: ImageCapture.grabFrame() with hard timeout (only active when processor isn't used)
		if (this.imageCapture) {
			try {
				const bitmap = await withTimeout(
					this.imageCapture.grabFrame(),
					ASYNC_OP_TIMEOUT_MS,
				);
				try {
					if (bitmap.width > 0 && bitmap.height > 0) {
						const target = this.computeTargetSize(bitmap.width, bitmap.height);
						if (
							canvas.width !== target.width ||
							canvas.height !== target.height
						) {
							canvas.width = target.width;
							canvas.height = target.height;
						}
						context.drawImage(bitmap, 0, 0, target.width, target.height);
						this.hasPaintedCanvas = true;
						this.forceEmitCachedCanvas = false;
						return target;
					}
				} finally {
					bitmap.close();
				}
			} catch {
				// Ignore transient grabFrame timeout; next tick or cached canvas will handle it
			}
		}

		// Tier 3: Hidden <video> element
		if (
			this.video &&
			this.video.readyState >= 2 &&
			this.video.videoWidth > 0 &&
			this.video.videoHeight > 0
		) {
			const target = this.computeTargetSize(
				this.video.videoWidth,
				this.video.videoHeight,
			);
			if (canvas.width !== target.width || canvas.height !== target.height) {
				canvas.width = target.width;
				canvas.height = target.height;
			}
			context.drawImage(this.video, 0, 0, target.width, target.height);
			this.hasPaintedCanvas = true;
			this.forceEmitCachedCanvas = false;
			return target;
		}

		// Refresh request on a static desktop: re-emit the last painted canvas immediately
		if (
			this.forceEmitCachedCanvas &&
			this.hasPaintedCanvas &&
			canvas.width > 0 &&
			canvas.height > 0
		) {
			this.forceEmitCachedCanvas = false;
			return { width: canvas.width, height: canvas.height };
		}

		return null;
	}

	private async captureAndSendFrame(): Promise<void> {
		if (!this.active) return;

		// Watchdog: never let a wedged async operation freeze the sender permanently
		if (this.encoding) {
			if (Date.now() - this.encodingStartedAt < ENCODING_STUCK_TIMEOUT_MS) {
				return;
			}
			this.encoding = false;
		}

		const transport = this.hasReadyTransport();
		if (!transport) return;

		this.encoding = true;
		this.encodingStartedAt = Date.now();
		try {
			const target = await this.drawLatestSourceToCanvas();
			if (!target || !this.active || !this.canvas) return;

			const activeCanvas = this.canvas;
			const blob = await withTimeout(
				new Promise<Blob | null>((resolve) => {
					activeCanvas.toBlob(resolve, 'image/jpeg', this.jpegQuality);
				}),
				ASYNC_OP_TIMEOUT_MS,
			);
			if (!blob || !this.active) return;

			const arrayBuffer = await blob.arrayBuffer();
			if (!this.active) return;

			this.frameId += 1;
			const currentFrameId = this.frameId;

			if (
				transport === 'datachannel' &&
				this.channel &&
				this.channel.readyState === 'open'
			) {
				const chunks = encodeCompatibleFrameChunks(
					new Uint8Array(arrayBuffer),
					currentFrameId,
					target.width,
					target.height,
					COMPAT_FRAME_MAX_CHUNK_PAYLOAD,
				);
				for (const chunk of chunks) {
					if (!this.active || this.channel.readyState !== 'open') return;
					this.channel.send(chunk);
				}
				return;
			}

			if (this.socket?.connected) {
				this.socketFrameInFlight = true;
				this.socketFrameSentAt = Date.now();
				this.socket.emit('COMPAT_FRAME', {
					frameId: currentFrameId,
					width: target.width,
					height: target.height,
					data: arrayBuffer,
				});
			}
		} catch (error) {
			console.warn('[CompatibleFrameSender] Frame capture error:', error);
		} finally {
			this.encoding = false;
		}
	}
}
