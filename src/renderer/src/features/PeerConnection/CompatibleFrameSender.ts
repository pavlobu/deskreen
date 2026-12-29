/**
 * Host-side H.264 socket and JPEG fallback streamer in Electron's helper renderer.
 *
 * Stays 100% idle unless a viewing device explicitly requests compatible frames
 * (automatically triggered when WebRTC <video> stays black, fails to decode, or
 * ICE/DataChannel cannot connect on HTTP LAN — such as iPadOS 17 Safari / CriOS
 * and legacy browsers).
 *
 * Capture pipeline for hidden Electron helper windows:
 *   1. MediaStreamTrackProcessor (WebCodecs VideoFrame) — NEVER combined with
 *      ImageCapture on the same track so grabFrame() can never deadlock it!
 *      Caches the last painted canvas frame so refresh requests can re-emit
 *      immediately even when the desktop is 100% static.
 *   2. ImageCapture.grabFrame() (only when WebCodecs processor is unavailable,
 *      always guarded by a hard timeout).
 *   3. Hidden <video> element fallback.
 *
 * The session owns the capture track. Refresh and transport failover can
 * replace a stalled reader without ending the share.
 */

import type { Socket } from 'socket.io-client';
import {
	COMPAT_FRAME_MAX_CHUNK_PAYLOAD,
	encodeCompatibleFrameChunks,
} from '../../../../shared/webrtc/compatibleFrameProtocol';
import SocketH264Encoder from './SocketH264Encoder';

export interface CompatibleFrameStreamOptions {
	maxWidth?: number;
	maxHeight?: number;
	fps?: number;
	jpegQuality?: number;
	preferSocket?: boolean;
	h264?: boolean;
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
const MAX_DATACHANNEL_BUFFERED_BYTES = 128 * 1024;
// Permit overlap between encode, Wi-Fi delivery and browser decode. Cap both
// frames and bytes so a slow viewer never builds up seconds of stale video.
const SOCKET_WINDOW = 4;
const MAX_SOCKET_BUFFERED_BYTES = 512 * 1024;
const READER_IDLE_MS = 2500;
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

	private generation = 0;

	private lastReadAt = 0;

	private preferSocket = false;

	private readonly inFlight = new Map<
		number,
		{ sentAt: number; bytes: number }
	>();

	private h264: SocketH264Encoder | null = null;

	private frameId = 0;
	private sampleStart = 0;
	private sampleFirstId = 0;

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
		// Delayed or duplicate ACKs release only their own slot.
		if (frameId !== undefined) this.inFlight.delete(frameId);
	}

	isActive(): boolean {
		return this.active;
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
		if (!this.active) return;
		if (stream) this.setStream(stream);
		this.h264?.requestKey();
		if (typeof options?.preferSocket === 'boolean') {
			this.preferSocket = options.preferSocket;
		}
		this.forceEmitCachedCanvas = true;
		// read() can remain pending indefinitely without rejecting or returning
		// done. Keep the cached desktop for a static source while rebinding.
		if (
			this.stream &&
			this.processorReader &&
			Date.now() - this.lastReadAt >= READER_IDLE_MS
		) {
			this.stopTrackCapture();
			this.ensureFallbackVideo(this.stream);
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
		this.hasPaintedCanvas = false;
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
			this.maxWidth = Math.min(
				1920,
				Math.max(480, Math.round(options.maxWidth)),
			);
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
		this.sampleStart = Date.now();
		this.sampleFirstId = this.frameId;
		this.inFlight.clear();
		this.h264?.close();
		this.h264 = null;
		if (
			this.preferSocket &&
			options?.h264 &&
			typeof VideoEncoder === 'function'
		) {
			this.h264 = new SocketH264Encoder(
				(data) => this.sendSocketFrame(data, 'h264'),
				() => {
					this.h264?.close();
					this.h264 = null;
					this.forceEmitCachedCanvas = true;
				},
			);
		}
		console.info(
			'[CE stream] fallback limits',
			this.maxWidth,
			this.maxHeight,
			this.fps,
			this.h264
				? 'socket H.264'
				: this.preferSocket
					? 'socket JPEG'
					: 'RTC JPEG',
		);
		this.generation++;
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
		const intervalMs = Math.floor(1000 / this.fps);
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
		this.inFlight.clear();
		this.h264?.close();
		this.h264 = null;
		this.hasPaintedCanvas = false;
		this.forceEmitCachedCanvas = false;
		this.stopTrackCapture();
		this.canvas = null;
		this.context = null;
	}

	dispose(): void {
		this.stop();
		this.channel = null;
		this.socket = null;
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
				this.lastReadAt = Date.now();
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
				this.lastReadAt = Date.now();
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
		this.boundTrackId = stream.getVideoTracks()[0]?.id ?? null;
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
		this.generation++;
		this.encoding = false;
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
			const now = Date.now();
			let buffered = 0;
			for (const [id, frame] of this.inFlight) {
				if (now - frame.sentAt >= SOCKET_ACK_TIMEOUT_MS)
					this.inFlight.delete(id);
				else buffered += frame.bytes;
			}
			if (
				this.inFlight.size >= SOCKET_WINDOW ||
				buffered >= MAX_SOCKET_BUFFERED_BYTES
			) {
				return null;
			}
			return 'socket';
		}

		return null;
	}

	private sendSocketFrame(data: ArrayBuffer, format: 'h264' | 'jpeg'): void {
		if (!this.active || !this.socket?.connected || !this.canvas) return;
		const frameId = ++this.frameId;
		const elapsed = Date.now() - this.sampleStart;
		if (elapsed >= 10000) {
			const fps = (((frameId - this.sampleFirstId) * 1000) / elapsed).toFixed(
				1,
			);
			console.info(
				`[CE stream] socket ${format} ${this.canvas.width}x${this.canvas.height} ${fps} fps sent`,
			);
			this.sampleFirstId = frameId;
			this.sampleStart = Date.now();
		}
		this.inFlight.set(frameId, { sentAt: Date.now(), bytes: data.byteLength });
		this.socket.emit('COMPAT_FRAME', {
			frameId,
			format,
			width: this.canvas.width,
			height: this.canvas.height,
			data,
		});
	}

	private computeTargetSize(
		sourceWidth: number,
		sourceHeight: number,
	): { width: number; height: number } {
		const scale = this.qualityScale;
		const scaledCapWidth = Math.max(320, this.maxWidth * scale);
		const scaledCapHeight = Math.max(240, this.maxHeight * scale);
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
		const generation = this.generation;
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
					if (
						canvas.width !== target.width ||
						canvas.height !== target.height
					) {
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
					if (this.generation !== generation) return null;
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
				if (this.generation !== generation) return null;
				this.imageCapture = null;
				if (this.stream) this.ensureFallbackVideo(this.stream);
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
		if (
			this.processorReader &&
			!this.latestVideoFrame &&
			!this.forceEmitCachedCanvas
		)
			return;

		// Watchdog: never let a wedged async operation freeze the sender permanently
		if (this.encoding) {
			if (Date.now() - this.encodingStartedAt < ENCODING_STUCK_TIMEOUT_MS) {
				return;
			}
			this.generation++;
			this.encoding = false;
		}

		const transport = this.hasReadyTransport();
		if (!transport) return;

		this.encoding = true;
		const generation = this.generation;
		this.encodingStartedAt = Date.now();
		try {
			const target = await this.drawLatestSourceToCanvas();
			if (!target || this.generation !== generation || !this.canvas) return;

			const activeCanvas = this.canvas;
			if (transport === 'socket' && this.h264) {
				this.h264.encode(activeCanvas);
				return;
			}
			const blob = await withTimeout(
				new Promise<Blob | null>((resolve) => {
					activeCanvas.toBlob(resolve, 'image/jpeg', this.jpegQuality);
				}),
				ASYNC_OP_TIMEOUT_MS,
			);
			if (!blob || this.generation !== generation) return;

			const arrayBuffer = await withTimeout(
				blob.arrayBuffer(),
				ASYNC_OP_TIMEOUT_MS,
			);
			if (this.generation !== generation) return;

			if (
				transport === 'datachannel' &&
				this.channel &&
				this.channel.readyState === 'open'
			) {
				const chunks = encodeCompatibleFrameChunks(
					new Uint8Array(arrayBuffer),
					++this.frameId,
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

			this.sendSocketFrame(arrayBuffer, 'jpeg');
		} catch (error) {
			console.warn('[CompatibleFrameSender] Frame capture error:', error);
		} finally {
			if (this.generation === generation) this.encoding = false;
		}
	}
}
