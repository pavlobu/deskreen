import { useCallback, useEffect, useRef, useState } from 'react';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore no types provided by video.js in this setup
import videojs from 'video.js';
import 'video.js/dist/video-js.css';
import './videojs-contain.css';
import {
	attachVideoSource,
	detachVideoSource,
} from '../../utils/attachVideoSource';

interface VideoJSPlayerProps {
	stream: MediaStream | null;
	playing: boolean;
	containerEl: HTMLElement | null;
	onUnavailable?: () => void;
	onPlaybackBlocked?: () => void;
	onPlaybackStarted?: () => void;
	onHasVideoFrame?: () => void;
	onVideoElementChange?: (video: HTMLVideoElement | null) => void;
}

type VideoJsPlayerInstance = {
	play?: () => void | Promise<void>;
	pause?: () => void;
	dispose?: () => void;
	tech_?: {
		el_?: unknown;
	};
};

export function isCustomVideoPlayerSupported(): boolean {
	return (
		typeof document !== 'undefined' &&
		typeof HTMLVideoElement !== 'undefined' &&
		typeof videojs === 'function'
	);
}

function resolveRenderedVideoElement(
	player: VideoJsPlayerInstance | null,
	containerEl: HTMLElement,
	fallbackVideo: HTMLVideoElement,
): HTMLVideoElement {
	// On iPhone, iPad, and older WebKit browsers, video.js can clone or replace the
	// original <video> inside tech_.el_. Always bind MediaStream to the live rendered element.
	const techEl = player?.tech_?.el_;
	if (techEl instanceof HTMLVideoElement) {
		return techEl;
	}
	const domVideo = containerEl.querySelector('video');
	if (domVideo instanceof HTMLVideoElement) {
		return domVideo;
	}
	return fallbackVideo;
}

function VideoJSPlayer(props: VideoJSPlayerProps) {
	const {
		stream,
		playing,
		containerEl,
		onUnavailable,
		onPlaybackBlocked,
		onPlaybackStarted,
		onHasVideoFrame,
		onVideoElementChange,
	} = props;
	const [activeVideoEl, setActiveVideoEl] = useState<HTMLVideoElement | null>(
		null,
	);
	const videoElRef = useRef<HTMLVideoElement | null>(null);
	const playerRef = useRef<VideoJsPlayerInstance | null>(null);
	const playingRef = useRef(playing);
	playingRef.current = playing;

	const onUnavailableRef = useRef(onUnavailable);
	const onPlaybackBlockedRef = useRef(onPlaybackBlocked);
	const onPlaybackStartedRef = useRef(onPlaybackStarted);
	const onHasVideoFrameRef = useRef(onHasVideoFrame);
	const onVideoElementChangeRef = useRef(onVideoElementChange);

	onUnavailableRef.current = onUnavailable;
	onPlaybackBlockedRef.current = onPlaybackBlocked;
	onPlaybackStartedRef.current = onPlaybackStarted;
	onHasVideoFrameRef.current = onHasVideoFrame;
	onVideoElementChangeRef.current = onVideoElementChange;

	const playElement = useCallback(
		(el: HTMLVideoElement, activeStream: MediaStream) => {
			el.muted = true;
			void el
				.play()
				.then(() => {
					if (videoElRef.current === el && el.srcObject === activeStream) {
						onPlaybackStartedRef.current?.();
					}
				})
				.catch((err: unknown) => {
					if (videoElRef.current !== el || el.srcObject !== activeStream) {
						return;
					}
					const name =
						err && typeof err === 'object' && 'name' in err
							? String((err as { name?: unknown }).name)
							: '';
					if (name === 'AbortError') return;
					if (name === 'NotAllowedError') {
						onPlaybackBlockedRef.current?.();
					}
				});
		},
		[],
	);

	useEffect(() => {
		if (!containerEl) return;
		if (!isCustomVideoPlayerSupported()) {
			onUnavailableRef.current?.();
			return;
		}
		if (playerRef.current) return;

		const videoEl = document.createElement('video');
		videoEl.className = 'video-js vjs-default-skin';
		videoEl.defaultMuted = true;
		videoEl.muted = true;
		videoEl.playsInline = true;
		videoEl.setAttribute('playsinline', '');
		videoEl.setAttribute('webkit-playsinline', '');
		videoEl.setAttribute('muted', '');
		videoEl.style.width = '100%';
		videoEl.style.height = '100%';
		videoEl.style.objectFit = 'contain';
		videoEl.style.backgroundColor = 'transparent';

		containerEl.appendChild(videoEl);

		try {
			const player = videojs(videoEl, {
				controls: false,
				autoplay: false,
				preload: 'none',
				liveui: false,
				fluid: false,
				fill: false,
				responsive: false,
				inactivityTimeout: 0,
				html5: {
					nativeControlsForTouch: false,
				},
			}) as VideoJsPlayerInstance;

			playerRef.current = player;

			const renderedEl = resolveRenderedVideoElement(
				player,
				containerEl,
				videoEl,
			);
			renderedEl.defaultMuted = true;
			renderedEl.muted = true;
			renderedEl.playsInline = true;
			renderedEl.setAttribute('playsinline', '');
			renderedEl.setAttribute('webkit-playsinline', '');
			renderedEl.style.width = '100%';
			renderedEl.style.height = '100%';
			renderedEl.style.objectFit = 'contain';
			renderedEl.style.backgroundColor = 'transparent';
			videoElRef.current = renderedEl;
			setActiveVideoEl(renderedEl);
			onVideoElementChangeRef.current?.(renderedEl);
		} catch (error) {
			console.error(
				'VideoJSPlayer initialization failed, switching to native player:',
				error,
			);
			detachVideoSource(videoEl);
			if (videoEl.parentNode) {
				videoEl.parentNode.removeChild(videoEl);
			}
			videoElRef.current = null;
			playerRef.current = null;
			setActiveVideoEl(null);
			onVideoElementChangeRef.current?.(null);
			onUnavailableRef.current?.();
			return;
		}

		return () => {
			setActiveVideoEl(null);
			onVideoElementChangeRef.current?.(null);
			detachVideoSource(videoElRef.current);
			try {
				if (playerRef.current) {
					const instance = playerRef.current;
					instance.dispose?.();
					playerRef.current = null;
				}
			} catch (error) {
				console.warn('Error disposing VideoJSPlayer:', error);
			} finally {
				if (videoElRef.current?.parentNode) {
					videoElRef.current.parentNode.removeChild(videoElRef.current);
				}
				videoElRef.current = null;
			}
		};
	}, [containerEl]);

	// Attach MediaStream source once per stream/element change (no duplicate play() race)
	useEffect(() => {
		if (!activeVideoEl) return;

		if (!(stream instanceof MediaStream)) {
			detachVideoSource(activeVideoEl);
			return;
		}

		const detachListeners = attachVideoSource(activeVideoEl, stream, {
			shouldPlay: () => playingRef.current,
			onRecoverPlayback: () => playElement(activeVideoEl, stream),
			onHasVideoFrame: () => {
				onHasVideoFrameRef.current?.();
			},
		});

		return () => {
			detachListeners();
		};
	}, [activeVideoEl, stream, playElement]);

	// Single authoritative play / pause controller
	useEffect(() => {
		if (!activeVideoEl || !(stream instanceof MediaStream)) return;
		if (playing) {
			playElement(activeVideoEl, stream);
		} else {
			try {
				activeVideoEl.pause();
			} catch {
				// ignore pause errors
			}
		}
	}, [activeVideoEl, playing, stream, playElement]);

	return null;
}

export default VideoJSPlayer;
