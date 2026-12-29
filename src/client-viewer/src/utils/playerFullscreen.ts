import screenfull from 'screenfull';
import { PLAYER_WRAPPER_ID } from '../constants/appConstants';

type LegacyFullscreenElement = HTMLElement & {
	webkitRequestFullscreen?: () => Promise<void> | void;
	webkitRequestFullScreen?: () => Promise<void> | void;
	mozRequestFullScreen?: () => Promise<void> | void;
	msRequestFullscreen?: () => Promise<void> | void;
};

type LegacyFullscreenDocument = Document & {
	webkitExitFullscreen?: () => Promise<void> | void;
	mozCancelFullScreen?: () => Promise<void> | void;
	msExitFullscreen?: () => Promise<void> | void;
	webkitFullscreenElement?: Element | null;
	mozFullScreenElement?: Element | null;
	msFullscreenElement?: Element | null;
};

type IOSVideoElement = HTMLVideoElement & {
	webkitEnterFullscreen?: () => void;
	webkitExitFullscreen?: () => void;
	webkitSupportsFullscreen?: boolean;
	webkitDisplayingFullscreen?: boolean;
};

type Unsubscribe = () => void;

const fullscreenEventNames = [
	'fullscreenchange',
	'webkitfullscreenchange',
	'MSFullscreenChange',
	'mozfullscreenchange',
];

const VIEWPORT_FS_ATTR = 'data-viewport-fullscreen';
const viewportFsListeners = new Set<() => void>();

const getPlayerContainer = (): HTMLElement | null => {
	return document.getElementById(PLAYER_WRAPPER_ID);
};

const getPlayerVideo = (): IOSVideoElement | null => {
	const container = getPlayerContainer();
	if (!container) return null;
	const maybeVideo = container.querySelector('video');
	if (!(maybeVideo instanceof HTMLVideoElement)) return null;
	return maybeVideo as IOSVideoElement;
};

const isViewportFullscreen = (): boolean => {
	return document.documentElement.getAttribute(VIEWPORT_FS_ATTR) === 'true';
};

const setViewportFullscreen = (enabled: boolean): void => {
	if (enabled) {
		document.documentElement.setAttribute(VIEWPORT_FS_ATTR, 'true');
	} else {
		document.documentElement.removeAttribute(VIEWPORT_FS_ATTR);
	}
	viewportFsListeners.forEach((fn) => fn());
};

const requestStandardFullscreen = (element: HTMLElement | null): boolean => {
	if (!element) return false;
	const target = element as LegacyFullscreenElement;
	const request =
		target.requestFullscreen ||
		target.webkitRequestFullscreen ||
		target.webkitRequestFullScreen ||
		target.mozRequestFullScreen ||
		target.msRequestFullscreen;
	if (typeof request !== 'function') return false;
	try {
		const res = request.call(target);
		if (res && typeof (res as Promise<void>).catch === 'function') {
			(res as Promise<void>).catch(() => {
				setViewportFullscreen(true);
			});
		}
		return true;
	} catch {
		return false;
	}
};

const exitStandardFullscreen = (): boolean => {
	const doc = document as LegacyFullscreenDocument;
	const exit =
		doc.exitFullscreen ||
		doc.webkitExitFullscreen ||
		doc.mozCancelFullScreen ||
		doc.msExitFullscreen;
	if (typeof exit !== 'function') return false;
	try {
		exit.call(doc);
		return true;
	} catch {
		return false;
	}
};

export const isPlayerFullscreen = (): boolean => {
	if (isViewportFullscreen()) return true;
	const doc = document as LegacyFullscreenDocument;
	if (
		doc.fullscreenElement ||
		doc.webkitFullscreenElement ||
		doc.mozFullScreenElement ||
		doc.msFullscreenElement
	) {
		return true;
	}
	const video = getPlayerVideo();
	if (!video) return false;
	if (typeof video.webkitDisplayingFullscreen === 'boolean') {
		return video.webkitDisplayingFullscreen;
	}
	return false;
};

export const enterPlayerFullscreen = (): boolean => {
	const container = getPlayerContainer();
	const viewport =
		document.body || document.getElementById('root') || container;
	const video = getPlayerVideo();

	// Request fullscreen on document.body (matching Deskreen Pro) so portaled dialogs,
	// toasts, and floating controls remain visible inside fullscreen on iPad & desktop.
	if (viewport && screenfull.isEnabled) {
		try {
			void screenfull.request(viewport).catch(() => {
				setViewportFullscreen(true);
			});
			return true;
		} catch {
			// fallback below
		}
	}
	if (requestStandardFullscreen(viewport)) return true;

	// Only attempt native video fullscreen when a real <video> element exists
	if (video && requestStandardFullscreen(video)) return true;

	if (video && typeof video.webkitEnterFullscreen === 'function') {
		if (
			typeof video.webkitSupportsFullscreen !== 'boolean' ||
			video.webkitSupportsFullscreen
		) {
			try {
				video.webkitEnterFullscreen();
				return true;
			} catch {
				// fallback to viewport fullscreen below
			}
		}
	}

	// Universal fallback for browsers without Fullscreen API (e.g., iOS WebViews, older tablets)
	setViewportFullscreen(true);
	return true;
};

export const exitPlayerFullscreen = (): boolean => {
	if (isViewportFullscreen()) {
		setViewportFullscreen(false);
		if (screenfull.isEnabled && screenfull.isFullscreen) {
			void screenfull.exit();
		}
		return true;
	}
	const video = getPlayerVideo();
	if (
		video?.webkitDisplayingFullscreen &&
		typeof video.webkitExitFullscreen === 'function'
	) {
		video.webkitExitFullscreen();
		return true;
	}
	if (screenfull.isEnabled && screenfull.isFullscreen) {
		void screenfull.exit();
		return true;
	}
	if (exitStandardFullscreen()) return true;
	if (video && typeof video.webkitExitFullscreen === 'function') {
		if (
			typeof video.webkitDisplayingFullscreen === 'boolean' &&
			!video.webkitDisplayingFullscreen
		) {
			return false;
		}
		video.webkitExitFullscreen();
		return true;
	}
	return false;
};

export const togglePlayerFullscreen = (): 'entered' | 'exited' | 'failed' => {
	if (isPlayerFullscreen()) {
		return exitPlayerFullscreen() ? 'exited' : 'failed';
	}
	return enterPlayerFullscreen() ? 'entered' : 'failed';
};

export const subscribeToPlayerFullscreenChange = (
	listener: (isFullscreen: boolean) => void,
): Unsubscribe => {
	const handleChange = () => listener(isPlayerFullscreen());
	const handleVideoBegin = () => listener(true);
	const handleVideoEnd = () => listener(false);

	viewportFsListeners.add(handleChange);

	if (screenfull.isEnabled) {
		screenfull.on('change', handleChange);
	}

	fullscreenEventNames.forEach((eventName) => {
		document.addEventListener(eventName, handleChange);
	});

	let currentVideo: IOSVideoElement | null = null;

	const attachVideoListeners = (video: IOSVideoElement | null) => {
		if (currentVideo === video) return;
		if (currentVideo) {
			currentVideo.removeEventListener(
				'webkitbeginfullscreen',
				handleVideoBegin,
			);
			currentVideo.removeEventListener('webkitendfullscreen', handleVideoEnd);
		}
		currentVideo = video;
		if (currentVideo) {
			currentVideo.addEventListener('webkitbeginfullscreen', handleVideoBegin);
			currentVideo.addEventListener('webkitendfullscreen', handleVideoEnd);
		}
	};

	attachVideoListeners(getPlayerVideo());

	const container = getPlayerContainer();
	let observer: MutationObserver | null = null;

	if (container) {
		observer = new MutationObserver((records) => {
			// JPEG swaps inside the persistent image surface never change
			// the active video. Avoid a DOM query for every displayed frame.
			if (
				records.every(
					({ target }) =>
						target instanceof Element &&
						target.classList.contains('vw-compat-image-surface'),
				)
			)
				return;
			attachVideoListeners(getPlayerVideo());
		});
		observer.observe(container, { childList: true, subtree: true });
	}

	listener(isPlayerFullscreen());

	return () => {
		viewportFsListeners.delete(handleChange);
		if (screenfull.isEnabled) {
			screenfull.off('change', handleChange);
		}
		fullscreenEventNames.forEach((eventName) => {
			document.removeEventListener(eventName, handleChange);
		});
		if (currentVideo) {
			currentVideo.removeEventListener(
				'webkitbeginfullscreen',
				handleVideoBegin,
			);
			currentVideo.removeEventListener('webkitendfullscreen', handleVideoEnd);
		}
		if (observer) {
			observer.disconnect();
		}
	};
};
