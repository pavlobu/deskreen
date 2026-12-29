import { IpcEvents } from '../../../../common/IpcEvents.enum';
import NullUser from './NullUser';

export default function handleSelfDestroy(
	peerConnection: PeerConnection,
): void {
	peerConnection.partner = NullUser;
	window.electron.ipcRenderer.invoke(
		IpcEvents.DisconnectDeviceById,
		peerConnection.partnerDeviceDetails.id,
	);

	// Remove window event listener
	if (peerConnection.beforeunloadHandler) {
		window.removeEventListener(
			'beforeunload',
			peerConnection.beforeunloadHandler,
		);
		peerConnection.beforeunloadHandler = null;
	}

	peerConnection.compatibleFrameSender.dispose();

	// Cleanup peer connection and remove all event listeners
	if (peerConnection.peer !== null) {
		try {
			peerConnection.peer.removeAllListeners();
			peerConnection.peer.destroy();
		} catch (error) {
			console.error('Error destroying peer:', error);
		}
		peerConnection.peer = null;
	}

	// Cleanup media stream
	if (peerConnection.localStream) {
		peerConnection.localStream.getTracks().forEach((track) => {
			track.stop();
		});
		peerConnection.localStream = null;
	}

	// Cleanup socket
	peerConnection.socket.removeAllListeners();
	peerConnection.socket.disconnect();

	window.electron.ipcRenderer.invoke(
		IpcEvents.DestroySharingSessionById,
		peerConnection.sharingSessionID,
	);
	peerConnection.onDeviceConnectedCallback = () => {
		// reset callback after destruction
	};
	peerConnection.isCallStarted = false;

	window.electron.ipcRenderer.invoke(
		IpcEvents.UnmarkRoomIDAsTaken,
		peerConnection.roomID,
	);
}
