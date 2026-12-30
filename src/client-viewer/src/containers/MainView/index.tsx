import { useCallback, useEffect, useState } from 'react';
import screenfull from 'screenfull';
import {
	ErrorMessage,
	type ErrorMessageType,
} from '../../components/ErrorDialog/ErrorMessageEnum';
import { isCustomVideoPlayerSupported } from '../../components/VideoJSPlayer';
import ConnectionPrompts from '../../containers/ConnectionPrompts';
import PlayerView from '../../containers/PlayerView';
import { DUMMY_MY_DEVICE_DETAILS } from '../../constants/appConstants';
import type PeerConnection from '../../features/PeerConnection';
import type { PlaybackSource } from '../../features/PeerConnection';
import { ScreenSharingSource } from '../../features/PeerConnection/ScreenSharingSourceEnum';
import {
	VideoQuality,
	type VideoQualityType,
} from '../../features/VideoAutoQualityOptimizer/VideoQualityEnum';
import { prefersNativeVideoPlayer } from '../../utils/videoDeviceCompatibility';
import ConnectionIcon from './ConnectionIconEnum';
import handleCreatePeerConnection from './handleCreatePeerConnection';
import handleDisplayingLoadingSharingIconLoop from './handleDisplayingLoadingSharingIconLoop';
import handleNoConnectionTimeout from './handleNoConnectionTimeout';
import handleSetVideoQuality from './handleSetVideoQuality';
import { LoadingSharingIconEnum } from './LoadingSharingIconEnum';
import { useScreenViewingTracker } from './useScreenViewingTracker';

function MainView() {
	const [isErrorDialogOpen, setIsErrorDialogOpen] = useState(false);

	const [promptStep, setPromptStep] = useState(1);
	const [dialogErrorMessage, setDialogErrorMessage] =
		useState<ErrorMessageType>(ErrorMessage.UNKNOWN_ERROR);
	const [, setConnectionIconType] = useState<ConnectionIconType>(
		ConnectionIcon.FEED,
	);
	const [myDeviceDetails, setMyDeviceDetails] = useState<DeviceDetails>(
		DUMMY_MY_DEVICE_DETAILS,
	);

	const [playing, setPlaying] = useState(true);
	const [url, setUrl] = useState<PlaybackSource | null>(null);
	const [screenSharingSourceType, setScreenSharingSourceType] =
		useState<ScreenSharingSourceType>(ScreenSharingSource.SCREEN);
	const [isWithControls, setIsWithControls] = useState(
		() =>
			!screenfull.isEnabled ||
			prefersNativeVideoPlayer() ||
			!isCustomVideoPlayerSupported(),
	);
	const [isShownTextPrompt, setIsShownTextPrompt] = useState(false);
	const [isShownLoadingSharingIcon, setIsShownLoadingSharingIcon] =
		useState(false);
	const [loadingSharingIconType, setLoadingSharingIconType] =
		useState<LoadingSharingIconType>(LoadingSharingIconEnum.DESKTOP);
	const [videoQuality, setVideoQuality] = useState<VideoQualityType>(
		VideoQuality.Q_100_PERCENT,
	);
	const [peer, setPeer] = useState<undefined | PeerConnection>();
	const [connectionRoomId, setConnectionRoomId] = useState<string>('');

	useEffect(() => {
		const { pathname } = window.location;
		const normalizedPath = pathname.startsWith('/')
			? pathname.slice(1)
			: pathname;
		const extractedRoomId = normalizedPath.split('/').filter(Boolean)[0] || '';

		if (extractedRoomId !== '') {
			setConnectionRoomId(extractedRoomId);
			return;
		}

		const fallbackRoomId = Math.random().toString(36).substring(2, 10);
		setConnectionRoomId(fallbackRoomId);
	}, []);

	useEffect(handleSetVideoQuality(videoQuality, peer), [videoQuality, peer]);

	const isHostReached = Boolean(myDeviceDetails.myIP);

	useEffect(handleNoConnectionTimeout(myDeviceDetails, setIsErrorDialogOpen), [
		myDeviceDetails,
	]);

	// A host that answers after the timeout ends the "does not answer" screen.
	useEffect(() => {
		if (isHostReached && dialogErrorMessage === ErrorMessage.UNKNOWN_ERROR) {
			setIsErrorDialogOpen(false);
		}
	}, [isHostReached, dialogErrorMessage]);

	useEffect(
		handleCreatePeerConnection({
			peer,
			connectionRoomId,
			setMyDeviceDetails,
			setConnectionIconType,
			setIsShownTextPrompt,
			setPromptStep,
			setScreenSharingSourceType,
			setDialogErrorMessage,
			setIsErrorDialogOpen,
			setUrl,
			setPeer,
		}),
		[connectionRoomId],
	);

	const handlePlayPause = useCallback(() => {
		setPlaying((prev) => !prev);
	}, []);

	useEffect(
		handleDisplayingLoadingSharingIconLoop({
			promptStep,
			url,
			setIsShownLoadingSharingIcon,
			loadingSharingIconType,
			isShownLoadingSharingIcon,
			setLoadingSharingIconType,
		}),
		[promptStep, url],
	);

	useScreenViewingTracker({
		streamUrl: url,
		isPlaying: playing,
		isErrorDialogOpen,
		dialogErrorMessage,
	});

	const isStreaming = url !== null;
	const problem = isErrorDialogOpen ? dialogErrorMessage : null;
	const isLobby = !isStreaming || problem !== null;

	return (
		<>
			{isLobby ? (
				<ConnectionPrompts
					myDeviceDetails={myDeviceDetails}
					isShownTextPrompt={isShownTextPrompt}
					promptStep={promptStep}
					errorMessage={problem}
					isErrorOpen={problem !== null}
				/>
			) : null}

			{!isLobby ? (
				<PlayerView
					streamUrl={url}
					screenSharingSourceType={screenSharingSourceType}
					setIsWithControls={setIsWithControls}
					isWithControls={isWithControls}
					handlePlayPause={handlePlayPause}
					isPlaying={playing}
					setPlaying={setPlaying}
					setVideoQuality={setVideoQuality}
					videoQuality={videoQuality}
					myDeviceDetails={myDeviceDetails}
					peer={peer}
				/>
			) : null}
		</>
	);
}

export default MainView;
