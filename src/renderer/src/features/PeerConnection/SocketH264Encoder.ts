import {
	joinMp4,
	makeMp4Fragment,
	makeMp4Initialization,
} from './fragmentedMp4';

// Keep the socket stream independently decodable after ICE loss. Each
// fragment contains one AVC access unit, so no multi-second recorder batches.
export default class SocketH264Encoder {
	private encoder?: VideoEncoder;
	private width = 0;
	private height = 0;
	private sequence = 0;
	private time = 0;
	private lastTimestamp?: number;
	private lastKey = -Infinity;

	private readonly send: (fragment: ArrayBuffer) => void;
	private readonly fail: () => void;

	constructor(send: (fragment: ArrayBuffer) => void, fail: () => void) {
		this.send = send;
		this.fail = fail;
	}

	requestKey(): void {
		this.lastKey = -Infinity;
	}

	close(): void {
		if (this.encoder && this.encoder.state !== 'closed') this.encoder.close();
		this.encoder = undefined;
	}

	encode(canvas: HTMLCanvasElement): void {
		try {
			const { width, height } = canvas;
			if (!this.encoder || width !== this.width || height !== this.height) {
				this.close();
				this.width = width;
				this.height = height;
				this.requestKey();
				const encoder: VideoEncoder = new VideoEncoder({
					output: (chunk, metadata) => {
						if (encoder !== this.encoder) return;
						const sample = new Uint8Array(chunk.byteLength);
						chunk.copyTo(sample);
						const duration =
							this.lastTimestamp === undefined
								? 33333
								: Math.max(
										1000,
										Math.min(150000, chunk.timestamp - this.lastTimestamp),
									);
						this.lastTimestamp = chunk.timestamp;
						const fragment = makeMp4Fragment(
							++this.sequence,
							this.time,
							duration,
							chunk.type === 'key',
							sample,
						);
						this.time += duration;
						const description = metadata?.decoderConfig?.description;
						if (!description) {
							this.send(fragment.buffer);
							return;
						}
						const config = ArrayBuffer.isView(description)
							? new Uint8Array(
									description.buffer,
									description.byteOffset,
									description.byteLength,
								)
							: new Uint8Array(description);
						const init = makeMp4Initialization(width, height, config.slice());
						this.send(joinMp4(init, fragment).buffer);
					},
					error: () => {
						if (encoder === this.encoder) this.fail();
					},
				});
				this.encoder = encoder;
				encoder.configure({
					codec: 'avc1.42E028',
					width,
					height,
					framerate: 30,
					bitrate: 8_000_000,
					latencyMode: 'realtime',
					avc: { format: 'avc' },
				});
			}
			if (this.encoder.encodeQueueSize >= 2) return;
			const timestamp = Math.round(performance.now() * 1000);
			const keyFrame = timestamp - this.lastKey >= 1_000_000;
			const frame = new VideoFrame(canvas, { timestamp });
			try {
				this.encoder.encode(frame, { keyFrame });
				if (keyFrame) this.lastKey = timestamp;
			} finally {
				frame.close();
			}
		} catch {
			this.fail();
		}
	}
}
