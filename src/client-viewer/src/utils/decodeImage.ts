/**
 * Safe image decoding for compatible frame fallback (modeled on Deskreen Pro's decodeImage.ts).
 *
 * WebKit's createImageBitmap can produce black or stalled bitmaps for screen JPEG frames,
 * and during Safari fullscreen transitions an off-DOM Image decode can drop its onload/onerror
 * callback. Always decode via HTMLImageElement + object URLs with a bounded timeout and
 * revoke replaced URLs promptly so decodeLoop can never deadlock.
 */

const DEFAULT_IMAGE_DECODE_TIMEOUT_MS = 1500;

export async function decodeImageElement(
	blob: Blob,
	timeoutMs = DEFAULT_IMAGE_DECODE_TIMEOUT_MS,
): Promise<HTMLImageElement> {
	const image = new Image();
	const url = URL.createObjectURL(blob);
	let timer: ReturnType<typeof setTimeout> | null = null;
	try {
		await new Promise<void>((resolve, reject) => {
			timer = setTimeout(() => {
				reject(new Error('Image frame decode timed out'));
			}, timeoutMs);
			image.onload = () => resolve();
			image.onerror = () =>
				reject(new Error(`Unable to decode ${blob.type || 'image'} frame`));
			image.src = url;
		});
		return image;
	} catch (error) {
		URL.revokeObjectURL(url);
		throw error;
	} finally {
		if (timer !== null) {
			clearTimeout(timer);
		}
		image.onload = null;
		image.onerror = null;
	}
}

export function releaseImageElement(image: HTMLImageElement | null): void {
	if (!image) return;
	if (image.src && image.src.startsWith('blob:')) {
		URL.revokeObjectURL(image.src);
	}
}
