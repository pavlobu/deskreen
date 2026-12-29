import { ErrorMessage } from '../../components/ErrorDialog/ErrorMessageEnum';
import { process as processMessage } from '../../utils/message';
import PeerConnectionUserIsNotDefinedError from './errors/PeerConnectionUserIsNotDefinedError';
import NullUser from './NullUser';
import { ScreenSharingSource } from './ScreenSharingSourceEnum';
import setAndShowErrorDialogMessage from './setAndShowErrorDialogMessage';

export default async (
	peerConnection: PeerConnection,
	payload: ReceiveEncryptedMessagePayload,
) => {
	if (peerConnection.user === NullUser) {
		throw new PeerConnectionUserIsNotDefinedError();
	}
	const message = await processMessage(payload);
	if (message.type === 'CALL_USER') {
		if (peerConnection.peer) {
			peerConnection.peer.signal(message.payload.signalData);
		} else {
			// Browser lacks RTCPeerConnection — stream directly via Socket.IO compatible images
			peerConnection.requestCompatibleImageFallback();
		}
	}
	if (message.type === 'DENY_TO_CONNECT') {
		setAndShowErrorDialogMessage(peerConnection, ErrorMessage.DENY_TO_CONNECT);
	}
	if (message.type === 'DISCONNECT_BY_HOST_MACHINE_USER') {
		setAndShowErrorDialogMessage(peerConnection, ErrorMessage.DISCONNECTED);
	}
	if (message.type === 'ALLOWED_TO_CONNECT') {
		peerConnection.UIHandler.hostAllowedToConnectCallback();
	}
	if (message.type === 'APP_LANGUAGE') {
		peerConnection.UIHandler.setAppLanguageCallback(message.payload.value);
	}
	if (
		(message as { type?: string }).type === 'SCREEN_SHARING_SOURCE_TYPE'
	) {
		const value = (
			message as { payload?: { value?: string } }
		).payload?.value;
		if (
			value === ScreenSharingSource.SCREEN ||
			value === ScreenSharingSource.WINDOW
		) {
			peerConnection.screenSharingSourceType = value;
			peerConnection.UIHandler.setScreenSharingSourceTypeCallback(value);
		}
	}
};
