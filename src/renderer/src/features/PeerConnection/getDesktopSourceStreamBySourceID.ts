function snapEven(value: number): number {
	return Math.max(2, Math.floor(value / 2) * 2);
}

export interface CaptureResolutionCap {
	maxWidth?: number;
	maxHeight?: number;
}

function clampDimensions(
	width: number,
	height: number,
	cap?: CaptureResolutionCap,
): { width: number; height: number } {
	let targetWidth = width;
	let targetHeight = height;
	if (cap?.maxWidth && cap?.maxHeight) {
		const ratio = Math.min(
			1,
			cap.maxWidth / targetWidth,
			cap.maxHeight / targetHeight,
		);
		targetWidth *= ratio;
		targetHeight *= ratio;
	}
	return {
		width: snapEven(targetWidth),
		height: snapEven(targetHeight),
	};
}

async function getStreamWithSource(
	chromeMediaSource: 'desktop' | 'screen',
	sourceID: string,
	width: number | null | undefined,
	height: number | null | undefined,
	minSizeMultiplier: number,
	maxSizeMultiplier: number,
	minFrameRate: number,
	maxFrameRate: number,
	cap?: CaptureResolutionCap,
): Promise<MediaStream> {
	if (width && height) {
		const maxDims = clampDimensions(
			width * maxSizeMultiplier,
			height * maxSizeMultiplier,
			cap,
		);
		const minDims = clampDimensions(
			Math.min(width * minSizeMultiplier, maxDims.width),
			Math.min(height * minSizeMultiplier, maxDims.height),
			cap,
		);
		return navigator.mediaDevices.getUserMedia({
			audio: false,
			video: {
				// @ts-ignore: mandatory is supported in chromium but missing in types
				mandatory: {
					chromeMediaSource,
					chromeMediaSourceId: sourceID,
					minWidth: minDims.width,
					maxWidth: maxDims.width,
					minHeight: minDims.height,
					maxHeight: maxDims.height,
					minFrameRate,
					maxFrameRate,
				},
			},
		});
	}

	const mandatory: Record<string, unknown> = {
		chromeMediaSource,
		chromeMediaSourceId: sourceID,
		minFrameRate,
		maxFrameRate,
	};
	if (cap?.maxWidth && cap?.maxHeight) {
		mandatory.maxWidth = snapEven(cap.maxWidth);
		mandatory.maxHeight = snapEven(cap.maxHeight);
	}

	return navigator.mediaDevices.getUserMedia({
		audio: false,
		video: {
			// @ts-ignore: mandatory is supported in chromium but missing in types
			mandatory,
		},
	});
}

export default async (
	sourceID: string,
	width: number | null | undefined = undefined,
	height: number | null | undefined = undefined,
	minSizeMultiplier = 1,
	maxSizeMultiplier = 1,
	minFrameRate = 15,
	maxFrameRate = 60,
	cap?: CaptureResolutionCap,
): Promise<MediaStream> => {
	try {
		return await getStreamWithSource(
			'desktop',
			sourceID,
			width,
			height,
			minSizeMultiplier,
			maxSizeMultiplier,
			minFrameRate,
			maxFrameRate,
			cap,
		);
	} catch (desktopError) {
		// A closed or inaccessible window must never turn into a display share.
		if (!sourceID.startsWith('screen:')) throw desktopError;
		console.warn(
			'failed to capture desktop stream, retrying with screen source',
			desktopError,
		);
		return getStreamWithSource(
			'screen',
			sourceID,
			width,
			height,
			minSizeMultiplier,
			maxSizeMultiplier,
			minFrameRate,
			maxFrameRate,
			cap,
		);
	}
};
