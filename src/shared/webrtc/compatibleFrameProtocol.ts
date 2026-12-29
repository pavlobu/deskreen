/**
 * Binary chunking & reassembly protocol for compatible JPEG image frame streaming
 * over a dedicated WebRTC DataChannel ('deskreen-compat-frames').
 *
 * Used automatically whenever a viewing device's WebRTC <video> decoder fails to
 * decode or paint frames (for example older iPadOS 17 / iOS WebKit, constrained
 * WebViews, Kindle Silk, or Smart TV browsers).
 */

export const COMPAT_FRAME_CHANNEL_LABEL = 'deskreen-compat-frames';
export const COMPAT_FRAME_MAGIC = 0x44434a50; // 'DCJP'
export const COMPAT_FRAME_HEADER_BYTES = 20;
export const COMPAT_FRAME_MAX_CHUNK_PAYLOAD = 16000;
export const COMPAT_FRAME_MAX_BYTES = 8 * 1024 * 1024;
export const COMPAT_FRAME_MAX_DIMENSION = 4096;

export interface AssembledCompatibleFrame {
	frameId: number;
	width: number;
	height: number;
	bytes: Uint8Array<ArrayBuffer>;
}

export function encodeCompatibleFrameChunks(
	frameBytes: Uint8Array,
	frameId: number,
	width: number,
	height: number,
	maxChunkPayload = COMPAT_FRAME_MAX_CHUNK_PAYLOAD,
): ArrayBuffer[] {
	const total = frameBytes.byteLength;
	if (
		total <= 0 ||
		total > COMPAT_FRAME_MAX_BYTES ||
		width <= 0 ||
		height <= 0 ||
		width > COMPAT_FRAME_MAX_DIMENSION ||
		height > COMPAT_FRAME_MAX_DIMENSION
	) {
		return [];
	}

	const chunkLimit = Math.max(512, Math.min(maxChunkPayload, 60000));
	const chunks: ArrayBuffer[] = [];

	for (let offset = 0; offset < total; offset += chunkLimit) {
		const size = Math.min(chunkLimit, total - offset);
		const packet = new ArrayBuffer(COMPAT_FRAME_HEADER_BYTES + size);
		const header = new DataView(packet);
		header.setUint32(0, COMPAT_FRAME_MAGIC);
		header.setUint32(4, frameId >>> 0);
		header.setUint32(8, offset >>> 0);
		header.setUint32(12, total >>> 0);
		header.setUint16(16, width & 0xffff);
		header.setUint16(18, height & 0xffff);
		new Uint8Array(packet, COMPAT_FRAME_HEADER_BYTES).set(
			frameBytes.subarray(offset, offset + size),
		);
		chunks.push(packet);
	}

	return chunks;
}

export class CompatibleFrameAssembler {
	private frame: Uint8Array<ArrayBuffer> | null = null;

	private frameId = 0;

	private offset = 0;

	private width = 0;

	private height = 0;

	reset(): void {
		this.frame = null;
		this.frameId = 0;
		this.offset = 0;
		this.width = 0;
		this.height = 0;
	}

	push(chunk: ArrayBuffer): AssembledCompatibleFrame | null {
		if (chunk.byteLength <= COMPAT_FRAME_HEADER_BYTES) {
			return null;
		}
		const header = new DataView(chunk);
		const magic = header.getUint32(0);
		if (magic !== COMPAT_FRAME_MAGIC) {
			return null;
		}

		const frameId = header.getUint32(4);
		const offset = header.getUint32(8);
		const total = header.getUint32(12);
		const width = header.getUint16(16);
		const height = header.getUint16(18);
		const payloadSize = chunk.byteLength - COMPAT_FRAME_HEADER_BYTES;

		if (
			total === 0 ||
			total > COMPAT_FRAME_MAX_BYTES ||
			width === 0 ||
			height === 0 ||
			width > COMPAT_FRAME_MAX_DIMENSION ||
			height > COMPAT_FRAME_MAX_DIMENSION ||
			offset + payloadSize > total
		) {
			this.reset();
			return null;
		}

		// Start a new frame cleanly whenever offset === 0 arrives
		if (offset === 0) {
			this.frame = new Uint8Array(new ArrayBuffer(total));
			this.frameId = frameId;
			this.width = width;
			this.height = height;
			this.offset = 0;
		}

		if (
			!this.frame ||
			frameId !== this.frameId ||
			offset !== this.offset ||
			total !== this.frame.byteLength ||
			width !== this.width ||
			height !== this.height
		) {
			this.reset();
			return null;
		}

		this.frame.set(new Uint8Array(chunk, COMPAT_FRAME_HEADER_BYTES), offset);
		this.offset += payloadSize;

		if (this.offset < total) {
			return null;
		}

		const completed: AssembledCompatibleFrame = {
			frameId: this.frameId,
			width: this.width,
			height: this.height,
			bytes: this.frame,
		};
		this.reset();
		return completed;
	}
}
