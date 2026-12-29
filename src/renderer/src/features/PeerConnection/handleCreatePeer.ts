import WebRTCPeer from '../../../../shared/webrtc/WebRTCPeer';
import { transformVideoCodecSdp } from '../../../../shared/webrtc/videoCodecAdaptation';
import createDesktopCapturerStream from './createDesktopCapturerStream';
import handlePeerOnData from './handlePeerOnData';

export default async function handleCreatePeer(
	peerConnection: PeerConnection,
): Promise<void> {
	// Cleanup compatible frame streamer and existing peer before creating a new one
	peerConnection.compatibleFrameSender.dispose();

	if (peerConnection.peer !== null) {
		try {
			peerConnection.peer.removeAllListeners();
			peerConnection.peer.destroy();
		} catch (error) {
			console.error('Error cleaning up existing peer:', error);
		}
		peerConnection.peer = null;
	}

	// Cleanup existing stream before creating a new one
	if (peerConnection.localStream) {
		peerConnection.localStream.getTracks().forEach((track) => {
			track.stop();
		});
		peerConnection.localStream = null;
	}

	// Clear old signals and reset call state when recreating peer
	peerConnection.signalsDataToCallUser = [];
	peerConnection.isCallStarted = false;

	await createDesktopCapturerStream(
		peerConnection,
		peerConnection.desktopCapturerSourceID,
	);

	const peer = new WebRTCPeer({
		initiator: true,
		config: { iceServers: [] },
		videoCodecMode: peerConnection.videoCodecMode,
		createCompatFrameChannel: true,
		sdpTransform: (sdp) =>
			transformVideoCodecSdp(sdp, peerConnection.videoCodecMode),
	});

	peerConnection.peer = peer;
	peerConnection.compatibleFrameSender.attachSocket(peerConnection.socket);
	peerConnection.compatibleFrameSender.attachChannel(
		peer.getCompatFrameChannel(),
	);
	peerConnection.compatibleFrameSender.setStream(peerConnection.localStream);

	peer.on('signal', (data: string) => {
		// Fired when WebRTC creates an offer or gathers an ICE candidate.
		// If callPeer() has already run, send immediately (serialized via sendQueue) so nothing is dropped.
		if (peerConnection.isCallStarted) {
			void peerConnection.sendEncryptedMessage({
				type: 'CALL_USER',
				payload: {
					signalData: data,
				},
			});
		} else {
			peerConnection.signalsDataToCallUser.push(data);
		}
	});

	peer.on('data', (data: string) => {
		void handlePeerOnData(peerConnection, data);
	});

	// Ensure cleanup on peer close/error to prevent dangling helper windows
	peer.on('close', () => {
		if (peerConnection.peer === peer) {
			peerConnection.selfDestroy();
		}
	});

	peer.on('error', (error: Error) => {
		console.error('peerConnection peer error', error);
		if (peerConnection.peer === peer) {
			peerConnection.selfDestroy();
		}
	});

	if (peerConnection.localStream !== null) {
		peer.addStream(peerConnection.localStream);
	}
}
