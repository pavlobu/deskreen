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

	// Confirmation can arrive while display lookup or capture is still pending.
	// Only session teardown revokes it.
	peerConnection.signalsDataToCallUser = [];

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

	peer.on('connectionstatechange', (state) => {
		if (state !== 'connected') return;
		// Check the negotiated stream on either side of the reported 15 s stall.
		for (const delay of [5000, 20000]) {
			setTimeout(async () => {
				if (
					peerConnection.peer !== peer ||
					peerConnection.compatibleFrameSender.isActive()
				)
					return;
				const report = await peer.getStats();
				report?.forEach((stat) => {
					if (stat.type !== 'outbound-rtp' || stat.kind !== 'video') return;
					const codec = report.get(stat.codecId)?.mimeType ?? 'video';
					console.info(
						`[CE stream] WebRTC ${codec} ${stat.frameWidth}x${stat.frameHeight} ${stat.framesPerSecond ?? 0} fps, limited by ${stat.qualityLimitationReason ?? 'unknown'}`,
					);
				});
			}, delay);
		}
	});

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

	// Socket disconnect / USER_EXIT still tear down the approved session.
	// Losing ICE must not stop the capture that the socket fallback needs.
	const handleTransportLoss = () => {
		if (peerConnection.peer !== peer) return;
		if (!peerConnection.isCallStarted || !peerConnection.socket.connected) {
			peerConnection.selfDestroy();
			return;
		}
		void peerConnection.sendEncryptedMessage({
			type: 'COMPATIBLE_FRAMES_REQUIRED',
			payload: {},
		});
	};
	peer.on('close', handleTransportLoss);

	peer.on('error', (error: Error) => {
		console.error('peerConnection peer error', error);
		handleTransportLoss();
	});

	// Browsers without a usable RTC receiver will request a socket stream.
	if (
		peerConnection.localStream !== null &&
		!peerConnection.preferCompatibleImages
	) {
		peer.addStream(peerConnection.localStream);
	}
}
