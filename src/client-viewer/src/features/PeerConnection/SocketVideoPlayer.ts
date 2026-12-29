const MIME = 'video/mp4; codecs="avc1.42E028"';

function mediaSourceType(): typeof MediaSource | undefined {
	const managed = (
		globalThis as typeof globalThis & {
			ManagedMediaSource?: typeof MediaSource;
		}
	).ManagedMediaSource;
	return [globalThis.MediaSource, managed].find((type) =>
		type?.isTypeSupported?.(MIME),
	);
}

export function canPlaySocketVideo(): boolean {
	return Boolean(mediaSourceType());
}

/** Short, ordered AVC fragments. Acknowledge after append so the host can
 * skip input frames before encoding without losing decoder references. */
export default class SocketVideoPlayer {
	readonly video = document.createElement('video');
	private source: MediaSource;
	private url: string;
	private buffer?: SourceBuffer;
	private pending: { id: number; bytes: Uint8Array<ArrayBuffer> }[] = [];
	private appending?: number;
	private paused = false;
	private closed = false;
	private callback?: number;
	private ack: (id: number) => void;
	private fail: () => void;

	constructor(
		ack: (id: number) => void,
		progress: () => void,
		fail: () => void,
	) {
		this.ack = ack;
		this.fail = fail;
		const Source = mediaSourceType();
		if (!Source) throw new Error('No compatible AVC MediaSource');
		this.source = new Source();
		this.url = URL.createObjectURL(this.source);
		const { video } = this;
		video.muted = video.defaultMuted = true;
		video.playsInline = true;
		video.disableRemotePlayback = true;
		video.setAttribute('webkit-playsinline', '');
		video.className = 'vw-stage-video';
		video.onerror = fail;
		this.source.addEventListener('sourceopen', () => {
			if (this.closed || this.buffer) return;
			try {
				this.buffer = this.source.addSourceBuffer(MIME);
				this.buffer.onerror = fail;
				this.buffer.onupdateend = () => {
					if (this.closed) return;
					if (this.appending !== undefined) this.ack(this.appending);
					this.appending = undefined;
					this.followLiveEdge();
					this.pump();
				};
				this.pump();
			} catch {
				fail();
			}
		});
		if (typeof video.requestVideoFrameCallback === 'function') {
			const presented = () => {
				if (this.closed) return;
				progress();
				this.callback = video.requestVideoFrameCallback(presented);
			};
			this.callback = video.requestVideoFrameCallback(presented);
		} else {
			video.ontimeupdate = () => {
				if (!video.paused && video.readyState >= 2 && video.videoWidth)
					progress();
			};
		}
		video.src = this.url;
	}

	push(id: number, bytes: Uint8Array<ArrayBuffer>): void {
		if (this.closed) return;
		if (this.pending.length >= 12) return this.fail();
		this.pending.push({ id, bytes });
		this.pump();
	}

	setPaused(paused: boolean): void {
		this.paused = paused;
		if (paused) this.video.pause();
		else this.followLiveEdge();
	}

	private followLiveEdge(): void {
		const { video } = this;
		if (this.paused || this.closed || !video.buffered.length) return;
		const end = video.buffered.end(video.buffered.length - 1);
		if (end - video.currentTime > 0.45 && !video.seeking) {
			video.currentTime = Math.max(0, end - 0.1);
		}
		if (video.paused)
			void video.play().catch(() => {
				// A later append can resume after a WebKit interruption.
			});
	}

	private pump(): void {
		const buffer = this.buffer;
		if (!buffer || this.closed || buffer.updating || !this.pending.length)
			return;
		try {
			const ranges = buffer.buffered;
			if (
				ranges.length &&
				ranges.end(ranges.length - 1) - ranges.start(0) > 12
			) {
				buffer.remove(0, ranges.end(ranges.length - 1) - 6);
				return;
			}
			const next = this.pending.shift()!;
			this.appending = next.id;
			buffer.appendBuffer(next.bytes);
		} catch {
			this.fail();
		}
	}

	dispose(): void {
		if (this.closed) return;
		this.closed = true;
		this.pending = [];
		if (this.callback !== undefined)
			this.video.cancelVideoFrameCallback?.(this.callback);
		if (this.buffer) this.buffer.onupdateend = this.buffer.onerror = null;
		this.video.ontimeupdate = this.video.onerror = null;
		this.video.pause();
		this.video.removeAttribute('src');
		this.video.load();
		this.video.remove();
		URL.revokeObjectURL(this.url);
	}
}
