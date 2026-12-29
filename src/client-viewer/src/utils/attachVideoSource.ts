/**
 * Generic, race-free MediaStream attachment & recovery for HTMLVideoElement.
 *
 * Modeled on Deskreen Pro's attachVideoSource.ts:
 * - Configures muted/defaultMuted/playsInline/webkit-playsinline BEFORE assigning srcObject
 * - Does NOT race a second video.play() inside attach; playback state owns play()/pause()
 * - Notifies onRecoverPlayback when tracks unmute, metadata/data loads, or tab becomes visible
 * - Releases hardware decoder slots cleanly via detachVideoSource()
 */

export interface AttachVideoSourceOptions {
	shouldPlay: () => boolean;
	onRecoverPlayback?: () => void;
	onHasVideoFrame?: (width: number, height: number) => void;
}

export function detachVideoSource(video: HTMLVideoElement | null): void {
	if (!video) return;
	try {
		video.pause();
	} catch {
		// ignore pause errors during teardown
	}
	try {
		if (video.srcObject !== null) {
			video.srcObject = null;
		}
		if (video.hasAttribute('src')) {
			video.removeAttribute('src');
		}
		video.load();
	} catch {
		// ignore media reset errors during teardown
	}
}

export function attachVideoSource(
	video: HTMLVideoElement,
	stream: MediaStream,
	options: AttachVideoSourceOptions,
): () => void {
	let disposed = false;
	let frameReported = false;

	// Configure inline muted autoplay flags BEFORE attaching srcObject
	video.defaultMuted = true;
	video.muted = true;
	video.playsInline = true;
	video.setAttribute('playsinline', '');
	video.setAttribute('webkit-playsinline', '');
	video.setAttribute('muted', '');
	video.removeAttribute('src');

	if (video.srcObject !== stream) {
		video.srcObject = stream;
	}

	const checkAndReportFrame = (): void => {
		if (disposed || frameReported) return;
		if (video.videoWidth > 0 && video.videoHeight > 0) {
			frameReported = true;
			options.onHasVideoFrame?.(video.videoWidth, video.videoHeight);
		}
	};

	const maybeRecover = (): void => {
		if (disposed) return;
		checkAndReportFrame();
		if (options.shouldPlay() && video.paused) {
			options.onRecoverPlayback?.();
		}
	};

	const handleVisibilityChange = (): void => {
		if (disposed || document.hidden) return;
		if (options.shouldPlay() && video.paused) {
			options.onRecoverPlayback?.();
		}
	};

	const trackCleanups: Array<() => void> = [];
	const bindTrack = (track: MediaStreamTrack): void => {
		if (track.kind !== 'video') return;
		const onUnmute = (): void => {
			if (disposed) return;
			maybeRecover();
		};
		track.addEventListener('unmute', onUnmute);
		trackCleanups.push(() => {
			track.removeEventListener('unmute', onUnmute);
		});
	};

	stream.getVideoTracks().forEach(bindTrack);

	const handleAddTrack = (event: MediaStreamTrackEvent): void => {
		if (disposed || !event.track) return;
		bindTrack(event.track);
		maybeRecover();
	};

	if (typeof stream.addEventListener === 'function') {
		stream.addEventListener('addtrack', handleAddTrack);
	}

	video.addEventListener('loadedmetadata', maybeRecover);
	video.addEventListener('loadeddata', maybeRecover);
	video.addEventListener('canplay', maybeRecover);
	video.addEventListener('stalled', maybeRecover);
	video.addEventListener('waiting', maybeRecover);
	video.addEventListener('resize', checkAndReportFrame);
	document.addEventListener('visibilitychange', handleVisibilityChange);

	checkAndReportFrame();

	return () => {
		disposed = true;
		video.removeEventListener('loadedmetadata', maybeRecover);
		video.removeEventListener('loadeddata', maybeRecover);
		video.removeEventListener('canplay', maybeRecover);
		video.removeEventListener('stalled', maybeRecover);
		video.removeEventListener('waiting', maybeRecover);
		video.removeEventListener('resize', checkAndReportFrame);
		document.removeEventListener('visibilitychange', handleVisibilityChange);
		if (typeof stream.removeEventListener === 'function') {
			stream.removeEventListener('addtrack', handleAddTrack);
		}
		trackCleanups.forEach((cleanup) => cleanup());
	};
}
