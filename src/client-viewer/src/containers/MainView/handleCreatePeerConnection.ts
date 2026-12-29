import PeerConnection from '../../features/PeerConnection';
import PeerConnectionUIHandler from '../../features/PeerConnection/PeerConnectionUIHandler';
import VideoAutoQualityOptimizer from '../../features/VideoAutoQualityOptimizer';
import changeLanguage from './changeLanguage';
import ConnectionIcon from './ConnectionIconEnum';

export default (params: CreatePeerConnectionUseEffectParams) => {
	const {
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
	} = params;

	return () => {
		let createdPeer: PeerConnection | undefined;
		let stepTimeout: ReturnType<typeof setTimeout> | undefined;
		let showPromptTimeout: ReturnType<typeof setTimeout> | undefined;

		if (!peer) {
			if (connectionRoomId === '') {
				return;
			}
			const UIHandler = new PeerConnectionUIHandler(
				setMyDeviceDetails,
				() => {
					setConnectionIconType(ConnectionIcon.FEED_SUBSCRIBED);
					setIsShownTextPrompt(true);
					setPromptStep(2);

					stepTimeout = setTimeout(() => {
						setIsShownTextPrompt(true);
						setPromptStep(3);
					}, 2000);
				},
				setScreenSharingSourceType,
				changeLanguage,
				setDialogErrorMessage,
				setIsErrorDialogOpen,
			);

			createdPeer = new PeerConnection(
				connectionRoomId,
				setUrl,
				new VideoAutoQualityOptimizer(),
				UIHandler,
			);

			setPeer(createdPeer);

			showPromptTimeout = setTimeout(() => {
				setIsShownTextPrompt(true);
			}, 100);
		}

		// Clean up the exact peer instance created by this effect (prevents React 19 StrictMode zombie sockets/peers)
		return () => {
			if (stepTimeout) clearTimeout(stepTimeout);
			if (showPromptTimeout) clearTimeout(showPromptTimeout);
			const peerToDestroy = createdPeer ?? peer;
			if (peerToDestroy) {
				peerToDestroy.destroy();
				setPeer(undefined);
			}
		};
	};
};
