import { ErrorMessage } from '../../components/ErrorDialog/ErrorMessageEnum';
import { VideoQuality } from '../VideoAutoQualityOptimizer/VideoQualityEnum';
import PeerConnectionPeerIsNullError from './errors/PeerConnectionPeerIsNullError';
import { ScreenSharingSource } from './ScreenSharingSourceEnum';
import {
	prepareDataMessageToChangeQuality,
	prepareDataMessageToGetSharingSourceType,
} from './simplePeerDataMessages';

export function getSharingShourceType(peerConnection: PeerConnection) {
	try {
		peerConnection.peer?.send(prepareDataMessageToGetSharingSourceType());
	} catch (e) {
		console.log(e);
	}
}

export default (peerConnection: PeerConnection) => {
	if (peerConnection.peer === null) {
		throw new PeerConnectionPeerIsNullError();
	}

	let optimizerBootstrapped = false;

	peerConnection.peer.on('rawchannel', (channel: RTCDataChannel) => {
		peerConnection.handleCompatFrameChannel(channel);
	});

	peerConnection.peer.on('stream', (stream: MediaStream) => {
		if (!peerConnection.handleCompressedStream(stream)) return;

		if (!optimizerBootstrapped) {
			optimizerBootstrapped = true;

			peerConnection.videoAutoQualityOptimizer.setEnabledCheck(
				() =>
					peerConnection.videoQuality === VideoQuality.Q_AUTO &&
					!peerConnection.isUsingCompatibleImages(),
			);

			peerConnection.videoAutoQualityOptimizer.setGoodQualityCallback(() => {
				if (peerConnection.videoQuality === VideoQuality.Q_AUTO) {
					try {
						peerConnection.peer?.send(prepareDataMessageToChangeQuality(1));
					} catch (e) {
						console.log(e);
					}
				}
			});

			peerConnection.videoAutoQualityOptimizer.setHalfQualityCallbak(() => {
				if (peerConnection.videoQuality === VideoQuality.Q_AUTO) {
					try {
						peerConnection.peer?.send(prepareDataMessageToChangeQuality(0.5));
					} catch (e) {
						console.log(e);
					}
				}
			});

			peerConnection.videoAutoQualityOptimizer.startOptimizationLoop();

			setTimeout(getSharingShourceType, 1000, peerConnection);
		}

		peerConnection.isStreamStarted = true;

		// Close any transient error state now that live media has arrived
		try {
			peerConnection.UIHandler.setIsErrorDialogOpen(false);
			peerConnection.UIHandler.errorDialogMessage = ErrorMessage.UNKNOWN_ERROR;
		} catch {
			// ignore
		}
	});

	peerConnection.peer.on('signal', (data: string) => {
		peerConnection.sendEncryptedMessage({
			type: 'CALL_ACCEPTED',
			payload: {
				signalData: data,
			},
		});
	});

	peerConnection.peer.on('data', (data: string) => {
		try {
			const dataJSON = JSON.parse(data) as {
				type?: string;
				payload?: { value?: string };
			};

			if (dataJSON.type === 'screen_sharing_source_type') {
				peerConnection.screenSharingSourceType = dataJSON.payload?.value;
				if (
					peerConnection.screenSharingSourceType ===
						ScreenSharingSource.SCREEN ||
					peerConnection.screenSharingSourceType === ScreenSharingSource.WINDOW
				) {
					peerConnection.UIHandler.setScreenSharingSourceTypeCallback(
						peerConnection.screenSharingSourceType,
					);
				}
			}
		} catch (err) {
			console.warn('Ignoring malformed host data message:', err);
		}
	});
};
