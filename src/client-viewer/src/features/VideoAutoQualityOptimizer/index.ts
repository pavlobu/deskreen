import { COMPARISON_CANVAS_ID } from './../../constants/appConstants';
import pixelmatch from 'pixelmatch';
import { PLAYER_WRAPPER_ID } from '../../constants/appConstants';
import CanvasNotDefinedError from './errors/CanvasNotDefinedError';
import VideoDimensionsAreWrongError from './errors/VideoDimensionsAreWrongError';
import VideoNotDefinedError from './errors/VideoNotDefinedError';
import ImageDataIsUndefinedError from './errors/ImageDataIsUndefinedError';

export const CANVAS_SCALE_MULTIPLIER = 0.125; // 1/8 of original canvas size, to speed up calculations
export const MISMATCH_PERCENT_THRESHOLD = 0.1;

export default class VideoAutoQualityOptimizer {
	video: undefined | HTMLVideoElement;

	canvas: undefined | HTMLCanvasElement;

	prevFrame: undefined | ImageData;

	largeMismatchFramesCount = 0;

	isRequestedHalfQuality = false;

	private intervalId: ReturnType<typeof setInterval> | null = null;

	private prepareTimeoutId: ReturnType<typeof setTimeout> | null = null;

	private enabledCheck: () => boolean = () => true;

	goodQualityCallback = () => {
		// noop until callbacks are provided
	};

	halfQualityCallbak = () => {
		// noop until callbacks are provided
	};

	setEnabledCheck(check: () => boolean) {
		this.enabledCheck = check;
	}

	setGoodQualityCallback(callback: () => void) {
		this.goodQualityCallback = callback;
	}

	setHalfQualityCallbak(callback: () => void) {
		this.halfQualityCallbak = callback;
	}

	stop() {
		if (this.prepareTimeoutId !== null) {
			clearTimeout(this.prepareTimeoutId);
			this.prepareTimeoutId = null;
		}
		if (this.intervalId !== null) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
		this.prevFrame = undefined;
		this.largeMismatchFramesCount = 0;
		this.isRequestedHalfQuality = false;
	}

	startOptimizationLoop() {
		this.stop();
		this.prepareCanvasAndVideo();
		this.intervalId = setInterval(() => {
			// Skip GPU->CPU canvas readback completely unless Auto quality is active
			// and the page + video are actually visible and decoding.
			if (!this.enabledCheck()) {
				this.prevFrame = undefined;
				return;
			}
			if (typeof document !== 'undefined' && document.hidden) {
				return;
			}
			if (!this.video || !this.video.isConnected) {
				this.findAndSetVideoInternalVariable(document);
			}
			if (!this.canvas || !this.canvas.isConnected) {
				this.findAndSetCanvasInternalVariable(document);
			}
			if (
				!this.video ||
				this.video.paused ||
				this.video.ended ||
				this.video.readyState < 2
			) {
				return;
			}
			try {
				this.doFrameComparisonAndQualityOptimization();
			} catch (e) {
				if (process.env.NODE_ENV === 'development') {
					console.error(e);
				}
			}
		}, 1000);
	}

	doFrameComparisonAndQualityOptimization() {
		this.validateBeforeCalculations();
		this.clearCanvas();
		this.scaleCanvas();
		this.drawVideoFrameToCanvas();
		const imageData = this.getImageDataFromCanvas();

		if (!imageData) {
			throw new ImageDataIsUndefinedError();
		}
		if (!this.prevFrame) {
			this.prevFrame = imageData;
			return;
		}

		try {
			const mismatchInPercent =
				this.getPreviousAndCurrentFrameMismatchInPercent(imageData);
			this.handleFramesMismatch(mismatchInPercent);
		} catch {
			// Frame size changes when source window resizes; ignore single-tick mismatch
		}

		this.prevFrame = imageData;
	}

	findAndSetVideoInternalVariable(doc: Document) {
		this.video =
			(doc.querySelector(
				`#${PLAYER_WRAPPER_ID} video`,
			) as HTMLVideoElement | null) ?? undefined;
	}

	findAndSetCanvasInternalVariable(doc: Document) {
		this.canvas =
			(doc.querySelector(
				`#${COMPARISON_CANVAS_ID}`,
			) as HTMLCanvasElement | null) ?? undefined;
	}

	prepareCanvasAndVideo() {
		this.prepareTimeoutId = setTimeout(() => {
			this.prepareTimeoutId = null;
			this.findAndSetVideoInternalVariable(document);
			this.findAndSetCanvasInternalVariable(document);
		}, 1000);
	}

	clearCanvas() {
		this.canvas
			?.getContext('2d')
			?.clearRect(0, 0, this.canvas.width, this.canvas.height);
	}

	validateVideoWidthAndHeight() {
		if (
			!this.video ||
			this.video.videoWidth === 0 ||
			this.video.videoHeight === 0
		) {
			throw new VideoDimensionsAreWrongError();
		}
	}

	validateBeforeCalculations() {
		this.validateVideoIsDefined();
		this.validateVideoWidthAndHeight();
		this.validateCanvasIsDefined();
	}

	validateVideoIsDefined() {
		if (!this.video) {
			throw new VideoNotDefinedError();
		}
	}

	validateCanvasIsDefined() {
		if (!this.canvas) {
			throw new CanvasNotDefinedError();
		}
	}

	scaleCanvas() {
		if (!this.canvas || !this.video) return;
		this.canvas.width = Math.max(
			1,
			Math.round(this.video.videoWidth * CANVAS_SCALE_MULTIPLIER),
		);
		this.canvas.height = Math.max(
			1,
			Math.round(this.video.videoHeight * CANVAS_SCALE_MULTIPLIER),
		);
	}

	drawVideoFrameToCanvas() {
		if (!this.video || !this.canvas) return;
		this.canvas
			.getContext('2d', { willReadFrequently: true })
			?.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
	}

	getImageDataFromCanvas() {
		if (!this.canvas) return undefined;
		return this.canvas
			.getContext('2d', { willReadFrequently: true })
			?.getImageData(0, 0, this.canvas.width, this.canvas.height);
	}

	getNumberOfMismatchedPixels(imageData: ImageData) {
		if (!this.canvas || !this.canvas.width || !this.prevFrame) return 0;
		return pixelmatch(
			this.prevFrame.data,
			imageData.data,
			undefined,
			this.canvas.width,
			this.canvas.height,
			{ threshold: 0.1 },
		);
	}

	getPreviousAndCurrentFrameMismatchInPercent(imageData: ImageData) {
		if (!this.canvas) return 0;
		return (
			this.getNumberOfMismatchedPixels(imageData) /
			(this.canvas.width * this.canvas.height)
		);
	}

	handleFramesMismatch(mismatchInPercent: number) {
		if (mismatchInPercent < 0.1 && this.largeMismatchFramesCount > 0) {
			this.largeMismatchFramesCount -= 1;
		} else if (mismatchInPercent < 0.1 && this.isRequestedHalfQuality) {
			this.largeMismatchFramesCount = 0;
			this.isRequestedHalfQuality = false;
			this.goodQualityCallback();
		} else if (mismatchInPercent >= 0.1 && !this.isRequestedHalfQuality) {
			if (this.largeMismatchFramesCount < 3) {
				this.largeMismatchFramesCount += 1;
			} else {
				this.halfQualityCallbak();
				this.isRequestedHalfQuality = true;
			}
		}
	}

	isLowMismatchPercent(mismatchInPercent: number) {
		return mismatchInPercent < MISMATCH_PERCENT_THRESHOLD;
	}

	isHighMismatchPercent(mismatchInPercent: number) {
		return mismatchInPercent >= MISMATCH_PERCENT_THRESHOLD;
	}
}
