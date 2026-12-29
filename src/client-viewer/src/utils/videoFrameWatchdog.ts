/**
 * Universal cross-device black-screen & decode-stall watchdog.
 *
 * Monitors real video presentation (requestVideoFrameCallback, getVideoPlaybackQuality,
 * videoWidth/videoHeight, WebRTC inbound-rtp framesDecoded, and an optional 16x9 pixel
 * liveness probe on legacy WebKit devices where VideoToolbox/IOSurface can report
 * videoWidth > 0 while painting solid black frames).
 *
 * Key invariants:
 * - Startup detection does NOT freeze if video.paused stays true after a failed/aborted play()
 *   call; it automatically nudges onRetryPlay() and escalates cleanly!
 * - Escalation path (generic across every viewing device):
 *     1. After codecFallbackDelayMs with no visible decoded frame -> 'codec-fallback'
 *     2. After compatImageDelayMs if still black -> 'compatible-images'
 *        (activates direct JPEG <img> rendering over Socket.IO / DataChannel)
 */

export type BlackScreenAction =
	| 'none'
	| 'keyframe'
	| 'codec-fallback'
	| 'compatible-images';

export const CODEC_FALLBACK_DELAY_MS = 2500;
export const COMPAT_IMAGE_FALLBACK_DELAY_MS = 5000;
export const LEGACY_IOS_CODEC_FALLBACK_DELAY_MS = 1000;
export const LEGACY_IOS_COMPAT_IMAGE_DELAY_MS = 2000;
export const STALL_KEYFRAME_DELAY_MS = 2500;
export const STALL_ESCALATE_DELAY_MS = 5000;

export class BlackScreenEscalationTracker {
	private startupStalledSince?: number;

	private freezeStalledSince?: number;

	private hasVisibleFrame = false;

	private triedCodecFallback = false;

	private triggeredCompatibleImages = false;

	private requestedStallKeyframe = false;

	private readonly codecFallbackDelayMs: number;

	private readonly compatImageDelayMs: number;

	constructor(
		codecFallbackDelayMs = CODEC_FALLBACK_DELAY_MS,
		compatImageDelayMs = COMPAT_IMAGE_FALLBACK_DELAY_MS,
	) {
		this.codecFallbackDelayMs = codecFallbackDelayMs;
		this.compatImageDelayMs = compatImageDelayMs;
	}

	noteMediaError(): BlackScreenAction {
		if (!this.triedCodecFallback) {
			this.triedCodecFallback = true;
			return 'codec-fallback';
		}
		if (!this.triggeredCompatibleImages) {
			this.triggeredCompatibleImages = true;
			return 'compatible-images';
		}
		return 'none';
	}

	check(params: {
		now: number;
		active: boolean;
		visibleFrameReady: boolean;
		receivingBytes: boolean;
		frameAdvanced: boolean;
	}): BlackScreenAction {
		const { now, active, visibleFrameReady, receivingBytes, frameAdvanced } =
			params;

		if (!active || this.triggeredCompatibleImages) {
			this.startupStalledSince = undefined;
			this.freezeStalledSince = undefined;
			this.requestedStallKeyframe = false;
			return 'none';
		}

		if (visibleFrameReady) {
			this.hasVisibleFrame = true;
			this.startupStalledSince = undefined;
		}

		// Phase 1: Startup black-screen detection (no visibly decoded frame yet)
		if (!this.hasVisibleFrame) {
			this.startupStalledSince ??= now;
			const elapsed = now - this.startupStalledSince;
			if (!this.triedCodecFallback && elapsed >= this.codecFallbackDelayMs) {
				this.triedCodecFallback = true;
				return 'codec-fallback';
			}
			if (this.triedCodecFallback && elapsed >= this.compatImageDelayMs) {
				this.triggeredCompatibleImages = true;
				return 'compatible-images';
			}
			return 'none';
		}

		// Phase 2: Mid-stream decoder freeze detection (bytes keep arriving while frames stop presenting)
		if (frameAdvanced) {
			this.freezeStalledSince = undefined;
			this.requestedStallKeyframe = false;
			return 'none';
		}

		// Once there is pending media, gaps in packet delivery cannot
		// prove that the browser finally presented it.
		if (!receivingBytes && this.freezeStalledSince === undefined) return 'none';
		this.freezeStalledSince ??= now;
		const freezeElapsed = now - this.freezeStalledSince;
		if (
			!this.requestedStallKeyframe &&
			freezeElapsed >= STALL_KEYFRAME_DELAY_MS
		) {
			this.requestedStallKeyframe = true;
			return 'keyframe';
		}
		if (freezeElapsed >= STALL_ESCALATE_DELAY_MS) {
			if (!this.triedCodecFallback) {
				this.triedCodecFallback = true;
				this.freezeStalledSince = now;
				this.requestedStallKeyframe = false;
				return 'codec-fallback';
			}
			this.triggeredCompatibleImages = true;
			return 'compatible-images';
		}

		return 'none';
	}
}

export interface VideoDecodeStats {
	framesDecoded: number;
	bytesReceived: number;
}

export interface ObserveVideoBlackScreenOptions {
	isActive: () => boolean;
	probeBlackPixels: boolean;
	fastFallback?: boolean;
	getDecodeStats?: () => Promise<VideoDecodeStats | null>;
	onRetryPlay?: () => void;
	onAction: (action: Exclude<BlackScreenAction, 'none'>) => void;
}

function probeVideoHasNonBlackPixels(
	video: HTMLVideoElement,
	probeCanvas: HTMLCanvasElement,
	probeContext: CanvasRenderingContext2D,
): boolean {
	try {
		probeContext.clearRect(0, 0, probeCanvas.width, probeCanvas.height);
		probeContext.drawImage(video, 0, 0, probeCanvas.width, probeCanvas.height);
		const { data } = probeContext.getImageData(
			0,
			0,
			probeCanvas.width,
			probeCanvas.height,
		);
		for (let i = 0; i < data.length; i += 4) {
			const alpha = data[i + 3];
			if (alpha > 0 && (data[i] > 4 || data[i + 1] > 4 || data[i + 2] > 4)) {
				return true;
			}
		}
		return false;
	} catch {
		// On iOS/WebKit, drawImage/getImageData errors mean no paintable frame is available yet
		return false;
	}
}

export function observeVideoForBlackScreen(
	video: HTMLVideoElement,
	options: ObserveVideoBlackScreenOptions,
): () => void {
	let disposed = false;
	let frameCallbackId: number | null = null;
	let presentedCallbacks = 0;
	let previousPresentedCallbacks = 0;
	let previousQualityFrames = 0;
	let previousBytesReceived = 0;
	let previousDecodedFrames = 0;
	let confirmedNonBlackPixel = !options.probeBlackPixels;

	const tracker = new BlackScreenEscalationTracker(
		options.fastFallback
			? LEGACY_IOS_CODEC_FALLBACK_DELAY_MS
			: CODEC_FALLBACK_DELAY_MS,
		options.fastFallback
			? LEGACY_IOS_COMPAT_IMAGE_DELAY_MS
			: COMPAT_IMAGE_FALLBACK_DELAY_MS,
	);

	let probeCanvas: HTMLCanvasElement | null = null;
	let probeContext: CanvasRenderingContext2D | null = null;
	if (options.probeBlackPixels && typeof document !== 'undefined') {
		probeCanvas = document.createElement('canvas');
		probeCanvas.width = 16;
		probeCanvas.height = 9;
		probeContext = probeCanvas.getContext('2d', { willReadFrequently: true });
	}

	const hasFrameCallback =
		typeof video.requestVideoFrameCallback === 'function';

	const onVideoFrame = (): void => {
		frameCallbackId = null;
		if (disposed) return;
		if (video.videoWidth > 0 && video.videoHeight > 0) {
			presentedCallbacks += 1;
		}
		if (hasFrameCallback && !disposed) {
			frameCallbackId = video.requestVideoFrameCallback(onVideoFrame);
		}
	};

	if (hasFrameCallback) {
		frameCallbackId = video.requestVideoFrameCallback(onVideoFrame);
	}

	const onError = (): void => {
		if (disposed || !video.error) return;
		const action = tracker.noteMediaError();
		if (action !== 'none') {
			options.onAction(action);
		}
	};

	video.addEventListener('error', onError);

	const interval = setInterval(() => {
		void (async () => {
			if (disposed) return;
			const wantsPlayback =
				options.isActive() && video.isConnected && !document.hidden;

			// If playback is desired yet the browser left <video> paused (e.g. Safari AbortError),
			// nudge play() AND keep startup black-screen escalation running!
			if (wantsPlayback && video.paused) {
				options.onRetryPlay?.();
			}

			const stats = options.getDecodeStats
				? await options.getDecodeStats().catch(() => null)
				: null;
			if (disposed) return;

			const quality =
				typeof video.getVideoPlaybackQuality === 'function'
					? video.getVideoPlaybackQuality()
					: null;
			const qualityFrames = quality
				? Math.max(0, quality.totalVideoFrames - quality.droppedVideoFrames)
				: 0;

			const hasDimensions =
				video.videoWidth > 0 &&
				video.videoHeight > 0 &&
				video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;

			const callbackAdvanced = presentedCallbacks > previousPresentedCallbacks;
			const qualityAdvanced = qualityFrames > previousQualityFrames;
			const statsDecoded = stats !== null && stats.framesDecoded > 0;
			const receivingBytes =
				stats !== null && stats.bytesReceived > previousBytesReceived + 512;

			if (
				!confirmedNonBlackPixel &&
				hasDimensions &&
				probeCanvas &&
				probeContext
			) {
				if (probeVideoHasNonBlackPixels(video, probeCanvas, probeContext)) {
					confirmedNonBlackPixel = true;
					probeCanvas = null;
					probeContext = null;
				}
			}

			const decoderProducedFrame = hasFrameCallback
				? presentedCallbacks > 0 || qualityFrames > 0 || statsDecoded
				: qualityFrames > 0 || statsDecoded || hasDimensions;

			const visibleFrameReady =
				!video.paused &&
				hasDimensions &&
				decoderProducedFrame &&
				confirmedNonBlackPixel;

			const frameAdvanced =
				hasFrameCallback && presentedCallbacks > 0
					? callbackAdvanced
					: qualityAdvanced ||
						(!qualityFrames &&
							(stats?.framesDecoded ?? 0) > previousDecodedFrames);

			previousPresentedCallbacks = presentedCallbacks;
			previousQualityFrames = qualityFrames;
			if (stats) {
				previousDecodedFrames = stats.framesDecoded;
				previousBytesReceived = stats.bytesReceived;
			}

			const action = tracker.check({
				now: performance.now(),
				active: wantsPlayback,
				visibleFrameReady,
				receivingBytes,
				frameAdvanced,
			});
			if (action !== 'none') {
				options.onAction(action);
			}
		})();
	}, 400);

	return () => {
		disposed = true;
		clearInterval(interval);
		video.removeEventListener('error', onError);
		if (
			frameCallbackId !== null &&
			typeof video.cancelVideoFrameCallback === 'function'
		) {
			video.cancelVideoFrameCallback(frameCallbackId);
		}
		probeCanvas = null;
		probeContext = null;
	};
}
