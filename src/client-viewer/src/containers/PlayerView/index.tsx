import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OldDeviceNote from '../../components/OldDeviceNote';
import PlayerControlPanel from '../../components/PlayerControlPanel';
import VideoJSPlayer from '../../components/VideoJSPlayer';
import {
	COMPARISON_CANVAS_ID,
	PLAYER_WRAPPER_ID,
} from '../../constants/appConstants';
import type PeerConnection from '../../features/PeerConnection';
import type { PlaybackSource } from '../../features/PeerConnection';
import type { VideoQualityType } from '../../features/VideoAutoQualityOptimizer/VideoQualityEnum';
import Icon from '../../ui/Icon';
import { showViewerToast } from '../../ui/toastStore';
import {
	attachVideoSource,
	detachVideoSource,
} from '../../utils/attachVideoSource';
import {
	subscribeToPlayerFullscreenChange,
	togglePlayerFullscreen,
} from '../../utils/playerFullscreen';
import { useScreenWakeLock } from '../../utils/useScreenWakeLock';
import {
	isLegacyIOSOrIPadOS,
	shouldProbeBlackVideoPixels,
} from '../../utils/videoDeviceCompatibility';
import { observeVideoForBlackScreen } from '../../utils/videoFrameWatchdog';

interface PlayerViewProps {
	isWithControls: boolean;
	setIsWithControls: (useNative: boolean) => void;
	handlePlayPause: () => void;
	isPlaying: boolean;
	setPlaying: (playing: boolean) => void;
	setVideoQuality: (quality: VideoQualityType) => void;
	videoQuality: VideoQualityType;
	screenSharingSourceType: ScreenSharingSourceType;
	streamUrl: PlaybackSource | null;
	myDeviceDetails: DeviceDetails;
	peer?: PeerConnection;
}

type IOSVideoElement = HTMLVideoElement & {
	webkitEnterFullscreen?: () => void;
	webkitExitFullscreen?: () => void;
	webkitSupportsFullscreen?: boolean;
	webkitDisplayingFullscreen?: boolean;
};

const BAR_AUTOHIDE_MS = 4500;
const POST_RECOVER_VERIFY_MS = 1800;

function PlayerView({
	screenSharingSourceType,
	setIsWithControls,
	isWithControls,
	handlePlayPause,
	isPlaying,
	setPlaying,
	setVideoQuality,
	videoQuality,
	streamUrl,
	myDeviceDetails,
	peer,
}: PlayerViewProps) {
	const { t } = useTranslation();

	const nativeVideoRef = useRef<HTMLVideoElement | null>(null);
	const [customVideoEl, setCustomVideoEl] = useState<HTMLVideoElement | null>(
		null,
	);
	const [videoSurface, setVideoSurface] = useState<HTMLDivElement | null>(null);
	const [playbackBlocked, setPlaybackBlocked] = useState(false);
	const [barVisible, setBarVisible] = useState(true);
	const showBar = useCallback(() => setBarVisible(true), []);
	const hideBar = useCallback(() => setBarVisible(false), []);
	const [isAnyPanelOpen, setIsAnyPanelOpen] = useState(false);
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const postRecoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
		null,
	);

	const imageSource = streamUrl instanceof HTMLDivElement ? streamUrl : null;
	const videoSource =
		typeof MediaStream !== 'undefined' && streamUrl instanceof MediaStream
			? streamUrl
			: null;

	const isPlayingRef = useRef(isPlaying);
	isPlayingRef.current = isPlaying;

	const playbackBlockedRef = useRef(playbackBlocked);
	playbackBlockedRef.current = playbackBlocked;

	useScreenWakeLock(Boolean(streamUrl && isPlaying));

	useEffect(() => {
		return () => {
			if (postRecoverTimerRef.current !== null) {
				clearTimeout(postRecoverTimerRef.current);
				postRecoverTimerRef.current = null;
			}
		};
	}, []);

	// Sync attribute so toasts & overlays clear the bottom bar on narrow phones
	useEffect(() => {
		if (barVisible && streamUrl) {
			document.documentElement.setAttribute('data-player-bar', '1');
		} else {
			document.documentElement.removeAttribute('data-player-bar');
		}
		return () => {
			document.documentElement.removeAttribute('data-player-bar');
		};
	}, [barVisible, streamUrl]);

	// Auto-hide the floating bar after inactivity while playing cleanly
	const scheduleBarHide = useCallback(() => {
		if (hideTimerRef.current) {
			clearTimeout(hideTimerRef.current);
			hideTimerRef.current = null;
		}
		if (!streamUrl || !isPlaying || isAnyPanelOpen || playbackBlocked) {
			return;
		}
		hideTimerRef.current = setTimeout(() => {
			setBarVisible(false);
		}, BAR_AUTOHIDE_MS);
	}, [streamUrl, isPlaying, isAnyPanelOpen, playbackBlocked]);

	useEffect(() => {
		if (barVisible) {
			scheduleBarHide();
		} else if (hideTimerRef.current) {
			clearTimeout(hideTimerRef.current);
			hideTimerRef.current = null;
		}
		return () => {
			if (hideTimerRef.current) {
				clearTimeout(hideTimerRef.current);
				hideTimerRef.current = null;
			}
		};
	}, [barVisible, scheduleBarHide]);

	// Mount compatible direct-image fallback surface when active (modeled on Deskreen Pro)
	useEffect(() => {
		if (!imageSource || !videoSurface) return;
		imageSource.className = 'vw-compat-image-surface';
		videoSurface.appendChild(imageSource);
		setPlaybackBlocked(false);
		return () => {
			imageSource.remove();
		};
	}, [imageSource, videoSurface]);

	useEffect(() => {
		if (imageSource) {
			peer?.setCompatibleImagePaused(!isPlaying);
		}
	}, [imageSource, isPlaying, peer]);

	const abortRetryCountRef = useRef(0);
	const abortRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const playNativeVideo = useCallback(() => {
		const videoEl = nativeVideoRef.current;
		if (!videoEl || !videoSource) return;
		if (abortRetryTimerRef.current !== null) {
			clearTimeout(abortRetryTimerRef.current);
			abortRetryTimerRef.current = null;
		}
		videoEl.muted = true;
		void videoEl
			.play()
			.then(() => {
				if (
					nativeVideoRef.current === videoEl &&
					videoEl.srcObject === videoSource
				) {
					abortRetryCountRef.current = 0;
					setPlaybackBlocked(false);
				}
			})
			.catch((err: unknown) => {
				if (
					nativeVideoRef.current !== videoEl ||
					videoEl.srcObject !== videoSource
				) {
					return;
				}
				const name =
					err && typeof err === 'object' && 'name' in err
						? String((err as { name?: unknown }).name)
						: '';
				if (name === 'AbortError') {
					if (isPlayingRef.current && abortRetryCountRef.current < 6) {
						abortRetryCountRef.current += 1;
						abortRetryTimerRef.current = setTimeout(() => {
							abortRetryTimerRef.current = null;
							if (isPlayingRef.current) {
								playNativeVideo();
							}
						}, 180);
					}
					return;
				}
				if (name === 'NotAllowedError') {
					setPlaybackBlocked(true);
				} else {
					console.error('Error playing native video:', err);
				}
			});
	}, [videoSource]);

	useEffect(() => {
		return () => {
			if (abortRetryTimerRef.current !== null) {
				clearTimeout(abortRetryTimerRef.current);
				abortRetryTimerRef.current = null;
			}
		};
	}, []);

	const getActiveVideoElement = useCallback((): IOSVideoElement | null => {
		if (isWithControls && nativeVideoRef.current) {
			return nativeVideoRef.current as IOSVideoElement;
		}
		const container =
			videoSurface || document.getElementById(PLAYER_WRAPPER_ID);
		const candidate =
			customVideoEl ?? container?.querySelector('video') ?? null;
		return candidate instanceof HTMLVideoElement
			? (candidate as IOSVideoElement)
			: null;
	}, [customVideoEl, isWithControls, videoSurface]);

	/**
	 * Actively unsticks playback across both compatible direct-image (<img>) and
	 * WebRTC <video> modes — invoked on Play resume, fullscreen enter/exit, and
	 * tab visibility return.
	 */
	const unstuckActivePlayback = useCallback(
		(forceRebindVideo: boolean): void => {
			if (postRecoverTimerRef.current !== null) {
				clearTimeout(postRecoverTimerRef.current);
				postRecoverTimerRef.current = null;
			}

			// Mode A: Compatible direct-image stream (<img>)
			if (imageSource) {
				if (videoSurface && imageSource.parentNode !== videoSurface) {
					imageSource.className = 'vw-compat-image-surface';
					videoSurface.appendChild(imageSource);
				}
				peer?.refreshCompatibleFrames();
				return;
			}

			// Mode B: WebRTC <video> stream
			if (!videoSource) return;
			peer?.recoverPlayback();

			const activeVideo = getActiveVideoElement();
			if (!activeVideo) return;

			if (forceRebindVideo) {
				try {
					// Rebinding srcObject flushes a wedged Safari/WebKit video pipeline
					activeVideo.srcObject = null;
					activeVideo.srcObject = videoSource;
				} catch {
					// ignore rebind errors
				}
			}

			activeVideo.muted = true;
			activeVideo.playsInline = true;
			const baselineQuality =
				typeof activeVideo.getVideoPlaybackQuality === 'function'
					? activeVideo.getVideoPlaybackQuality().totalVideoFrames
					: -1;
			const baselineTime = activeVideo.currentTime;

			void activeVideo
				.play()
				.then(() => {
					setPlaybackBlocked(false);
				})
				.catch((err: unknown) => {
					const name =
						err && typeof err === 'object' && 'name' in err
							? String((err as { name?: unknown }).name)
							: '';
					if (name === 'NotAllowedError') {
						setPlaybackBlocked(true);
					}
				});

			// Verify frames actually resumed; if still frozen on a wedged WebRTC decoder,
			// escalate cleanly to compatible direct-image frames so the user is never stuck.
			if (peer) {
				postRecoverTimerRef.current = setTimeout(() => {
					postRecoverTimerRef.current = null;
					if (
						!isPlayingRef.current ||
						playbackBlockedRef.current ||
						document.hidden ||
						!activeVideo.isConnected ||
						activeVideo.srcObject !== videoSource
					) {
						return;
					}
					const nextQuality =
						typeof activeVideo.getVideoPlaybackQuality === 'function'
							? activeVideo.getVideoPlaybackQuality().totalVideoFrames
							: -1;
					const advanced =
						(baselineQuality >= 0 && nextQuality > baselineQuality) ||
						activeVideo.currentTime !== baselineTime;
					if (
						!advanced &&
						(activeVideo.paused ||
							activeVideo.videoWidth === 0 ||
							forceRebindVideo)
					) {
						peer.requestCompatibleImageFallback();
					}
				}, POST_RECOVER_VERIFY_MS);
			}
		},
		[getActiveVideoElement, imageSource, peer, videoSource, videoSurface],
	);

	// Attach MediaStream source once per stream/player change (no double play() race)
	useEffect(() => {
		setPlaybackBlocked(false);
		if (!isWithControls) return;
		const videoEl = nativeVideoRef.current;
		if (!videoEl) return;

		if (!videoSource) {
			detachVideoSource(videoEl);
			return;
		}

		const detach = attachVideoSource(videoEl, videoSource, {
			shouldPlay: () => isPlayingRef.current,
			onRecoverPlayback: playNativeVideo,
		});

		return () => {
			detach();
			detachVideoSource(videoEl);
		};
	}, [videoSource, isWithControls, playNativeVideo]);

	// Single authoritative play / pause controller for native <video>
	useEffect(() => {
		if (!isWithControls || !videoSource) return;
		const videoEl = nativeVideoRef.current;
		if (!videoEl) return;
		if (isPlaying) {
			playNativeVideo();
		} else {
			try {
				videoEl.pause();
			} catch {
				// ignore pause errors
			}
			setPlaybackBlocked(false);
		}
	}, [isPlaying, isWithControls, videoSource, playNativeVideo]);

	// Universal cross-device black-screen & decode-stall watchdog (runs on both native <video> and Video.js)
	useEffect(() => {
		if (!videoSource || imageSource || !peer) return;
		const activeVideo = isWithControls
			? nativeVideoRef.current
			: (customVideoEl ?? videoSurface?.querySelector('video') ?? null);
		if (!(activeVideo instanceof HTMLVideoElement)) return;

		return observeVideoForBlackScreen(activeVideo, {
			isActive: () => isPlayingRef.current && !playbackBlockedRef.current,
			probeBlackPixels: shouldProbeBlackVideoPixels(),
			fastFallback: isLegacyIOSOrIPadOS(),
			getDecodeStats: () => peer.getVideoDecodeStats(),
			onRetryPlay: () => {
				if (isWithControls) {
					playNativeVideo();
				} else if (activeVideo.paused && isPlayingRef.current) {
					activeVideo.muted = true;
					void activeVideo.play().catch(() => {
						// Watchdog escalation handles persistent playback failures
					});
				}
			},
			onAction: (action) => {
				if (action === 'keyframe') {
					peer.requestKeyframeBoost();
					return;
				}
				if (action === 'codec-fallback') {
					if (!isWithControls) {
						setIsWithControls(true);
					}
					const switched = peer.requestCodecFallback();
					peer.requestKeyframeBoost();
					if (!switched) {
						peer.requestCompatibleImageFallback();
					}
					return;
				}
				if (action === 'compatible-images') {
					peer.requestCompatibleImageFallback();
				}
			},
		});
	}, [
		videoSource,
		imageSource,
		isWithControls,
		customVideoEl,
		videoSurface,
		peer,
		playNativeVideo,
		setIsWithControls,
	]);

	// Recover playback automatically whenever entering/exiting fullscreen or returning to the tab
	useEffect(() => {
		if (!streamUrl) return;
		let initialized = false;
		let settleTimer: ReturnType<typeof setTimeout> | null = null;

		const scheduleRecovery = (forceRebindVideo: boolean): void => {
			if (!isPlayingRef.current) return;
			unstuckActivePlayback(false);
			if (settleTimer !== null) clearTimeout(settleTimer);
			settleTimer = setTimeout(() => {
				settleTimer = null;
				if (isPlayingRef.current) {
					unstuckActivePlayback(forceRebindVideo);
				}
			}, 260);
		};

		const unsubscribeFs = subscribeToPlayerFullscreenChange((isFs) => {
			if (!initialized) {
				initialized = true;
				return;
			}
			// On exiting fullscreen, force rebind if WebRTC <video> was wedged by Safari
			scheduleRecovery(!isFs);
		});

		const onVisibility = (): void => {
			if (!document.hidden && isPlayingRef.current) {
				scheduleRecovery(false);
			}
		};
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			unsubscribeFs();
			document.removeEventListener('visibilitychange', onVisibility);
			if (settleTimer !== null) clearTimeout(settleTimer);
		};
	}, [streamUrl, unstuckActivePlayback]);

	const handleVideoJsUnavailable = useCallback(() => {
		setIsWithControls(true);
	}, [setIsWithControls]);

	const handlePlayPauseWithNotification = useCallback(() => {
		const nextPlaying = !isPlaying;
		setPlaybackBlocked(false);
		handlePlayPause();

		// Actively unstuck playback directly inside the user gesture whenever Play is clicked
		if (nextPlaying) {
			unstuckActivePlayback(true);
		}

		// a pause has its own words over the picture
		if (nextPlaying) showViewerToast(t('Video stream is playing'), 'ok', 2000);
	}, [handlePlayPause, isPlaying, t, unstuckActivePlayback]);

	const handleTapResumeOverlay = useCallback(() => {
		setPlaybackBlocked(false);
		setPlaying(true);
		unstuckActivePlayback(true);
	}, [setPlaying, unstuckActivePlayback]);

	// Handle iOS/iPadOS native video fullscreen exit where Safari pauses the <video>
	useEffect(() => {
		if (!videoSource) return;

		const handleFullscreenEnd = (): void => {
			setTimeout(() => {
				const video = getActiveVideoElement();
				if (!video) return;
				if (isPlayingRef.current) {
					if (video.paused) {
						video.muted = true;
						void video
							.play()
							.then(() => {
								unstuckActivePlayback(false);
							})
							.catch(() => {
								setPlaying(false);
								showViewerToast(
									t(
										'Video stream paused after exiting fullscreen. Please click Play to continue.',
									),
									'warn',
									4500,
								);
							});
					} else {
						unstuckActivePlayback(false);
					}
				} else if (!video.paused) {
					setPlaying(true);
				}
			}, 180);
		};

		let currentVideo: IOSVideoElement | null = getActiveVideoElement();
		if (currentVideo) {
			currentVideo.addEventListener('webkitendfullscreen', handleFullscreenEnd);
		}

		const container =
			videoSurface || document.getElementById(PLAYER_WRAPPER_ID);
		let observer: MutationObserver | null = null;
		if (container) {
			observer = new MutationObserver(() => {
				const nextVideo = getActiveVideoElement();
				if (nextVideo !== currentVideo) {
					currentVideo?.removeEventListener(
						'webkitendfullscreen',
						handleFullscreenEnd,
					);
					currentVideo = nextVideo;
					currentVideo?.addEventListener(
						'webkitendfullscreen',
						handleFullscreenEnd,
					);
				}
			});
			observer.observe(container, { childList: true, subtree: true });
		}

		return () => {
			currentVideo?.removeEventListener(
				'webkitendfullscreen',
				handleFullscreenEnd,
			);
			observer?.disconnect();
		};
	}, [
		getActiveVideoElement,
		setPlaying,
		t,
		unstuckActivePlayback,
		videoSource,
		videoSurface,
	]);

	if (!streamUrl) {
		return null;
	}

	const showBigPlayOverlay = playbackBlocked || !isPlaying;

	return (
		<div className="vw-stage-root">
			<div
				id="video-container"
				className="vw-stage-surface"
				onClick={() => {
					if (isAnyPanelOpen) return;
					setBarVisible((prev) => !prev);
				}}
				onMouseMove={() => {
					if (barVisible) scheduleBarHide();
				}}
			>
				<div
					id={PLAYER_WRAPPER_ID}
					ref={setVideoSurface}
					className="player-wrapper vw-stage-surface"
				>
					{!imageSource &&
						(isWithControls ? (
							<video
								ref={nativeVideoRef}
								playsInline
								muted
								preload="none"
								className="vw-stage-video"
							/>
						) : (
							<VideoJSPlayer
								stream={videoSource}
								playing={isPlaying}
								containerEl={videoSurface}
								onUnavailable={handleVideoJsUnavailable}
								onPlaybackBlocked={() => setPlaybackBlocked(true)}
								onPlaybackStarted={() => setPlaybackBlocked(false)}
								onVideoElementChange={setCustomVideoEl}
							/>
						))}
				</div>

				<canvas id={COMPARISON_CANVAS_ID} style={{ display: 'none' }} />
			</div>

			{showBigPlayOverlay ? (
				<button
					type="button"
					className="vw-big"
					onClick={handleTapResumeOverlay}
				>
					<span aria-hidden="true">
						<Icon name="play" size={40} />
					</span>
					<b>
						{playbackBlocked ? t('Click to Play Video') : t('vw-paused-user')}
					</b>
					<small>
						{playbackBlocked
							? t('vw-tap-to-start')
							: t('vw-paused-user-line')}
					</small>
				</button>
			) : null}

			<OldDeviceNote isOverPicture />

			<PlayerControlPanel
				onSwitchChangedCallback={(isEnabled) => setIsWithControls(isEnabled)}
				isDefaultPlayerTurnedOn={isWithControls}
				handleClickFullscreen={() => {
					const result = togglePlayerFullscreen();
					if (result === 'failed') {
						console.warn('Unable to toggle fullscreen');
					}
					return result;
				}}
				handleClickPlayPause={handlePlayPauseWithNotification}
				isPlaying={isPlaying}
				setVideoQuality={setVideoQuality}
				selectedVideoQuality={videoQuality}
				screenSharingSourceType={screenSharingSourceType}
				myDeviceDetails={myDeviceDetails}
				barVisible={barVisible}
				onShowBar={showBar}
				onHideBar={hideBar}
				onPanelOpenChange={setIsAnyPanelOpen}
			/>
		</div>
	);
}

export default PlayerView;
