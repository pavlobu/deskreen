import DesktopCapturerSourceType from '../../../../common/DesktopCapturerSourceType';
import { isValidVideoCodecMode } from '../../../../shared/webrtc/videoCodecAdaptation';
import getDesktopSourceStreamBySourceID from './getDesktopSourceStreamBySourceID';
import prepareDataMessageToSendScreenSourceType from './prepareDataMessageToSendScreenSourceType';

type IncomingPeerDataMessage = {
	type?: string;
	payload?: {
		value?: number;
		mode?: string;
		maxWidth?: number;
		maxHeight?: number;
		fps?: number;
		jpegQuality?: number;
		h264?: boolean;
		preferSocket?: boolean;
	};
};

function decodePeerMessage(data: unknown): string {
	if (typeof data === 'string') return data;
	if (data instanceof Uint8Array) {
		return new TextDecoder().decode(data);
	}
	return String(data ?? '');
}

export default async function handlePeerOnData(
	peerConnection: PeerConnection,
	data: string | Uint8Array,
): Promise<void> {
	let dataJSON: IncomingPeerDataMessage;
	try {
		dataJSON = JSON.parse(decodePeerMessage(data)) as IncomingPeerDataMessage;
	} catch (error) {
		console.warn('Ignoring malformed peer data message:', error);
		return;
	}
	if (!peerConnection.isCallStarted) return;

	if (dataJSON.type === 'set_video_quality') {
		const rawMultiplier = Number(dataJSON.payload?.value);
		if (!Number.isFinite(rawMultiplier) || rawMultiplier <= 0) return;

		const maxVideoQualityMultiplier = Math.min(
			1,
			Math.max(0.25, rawMultiplier),
		);
		const minVideoQualityMultiplier =
			maxVideoQualityMultiplier === 1 ? 0.5 : maxVideoQualityMultiplier;

		peerConnection.compatibleFrameSender.setQualityScale(
			maxVideoQualityMultiplier,
		);
		if (peerConnection.compatibleFrameSender.isActive()) return;

		if (
			!peerConnection.desktopCapturerSourceID.includes(
				DesktopCapturerSourceType.SCREEN,
			)
		) {
			return;
		}

		try {
			const captureOptions = peerConnection.getCaptureOptions();
			const newStream = await getDesktopSourceStreamBySourceID(
				peerConnection.desktopCapturerSourceID,
				peerConnection.sourceDisplaySize?.width,
				peerConnection.sourceDisplaySize?.height,
				minVideoQualityMultiplier,
				maxVideoQualityMultiplier,
				captureOptions.minFrameRate,
				captureOptions.maxFrameRate,
				captureOptions.cap,
			);
			const newVideoTrack = newStream.getVideoTracks()[0];
			if (!newVideoTrack) {
				newStream.getTracks().forEach((track) => track.stop());
				return;
			}

			const oldStream = peerConnection.localStream;
			const oldTrack = oldStream?.getVideoTracks()[0];

			if (oldTrack && oldStream && peerConnection.peer !== null) {
				await peerConnection.peer.replaceTrack(
					oldTrack,
					newVideoTrack,
					oldStream,
				);
				oldTrack.stop();
				oldStream.getTracks().forEach((track) => {
					if (track.id !== newVideoTrack.id) {
						track.stop();
					}
				});
			}

			peerConnection.localStream = newStream;
			peerConnection.compatibleFrameSender.setStream(newStream);
		} catch (error) {
			console.error('Failed to change video quality track:', error);
		}
		return;
	}

	if (dataJSON.type === 'get_sharing_source_type') {
		const sourceType = peerConnection.desktopCapturerSourceID.includes(
			DesktopCapturerSourceType.SCREEN,
		)
			? DesktopCapturerSourceType.SCREEN
			: DesktopCapturerSourceType.WINDOW;

		try {
			peerConnection.peer?.send(
				prepareDataMessageToSendScreenSourceType(sourceType),
			);
		} catch (error) {
			console.warn('Failed to send sharing source type:', error);
		}
		return;
	}

	if (dataJSON.type === 'set_video_codec_mode') {
		const requestedMode = dataJSON.payload?.mode;
		if (!isValidVideoCodecMode(requestedMode)) return;
		peerConnection.videoCodecMode = requestedMode;
		if (peerConnection.peer) {
			peerConnection.peer.setVideoCodecMode(requestedMode);
			await peerConnection.peer.renegotiate();
		}
		return;
	}

	if (dataJSON.type === 'boost_video_track') {
		peerConnection.peer?.boostVideoTrack();
		return;
	}

	if (dataJSON.type === 'start_compatible_frames') {
		peerConnection.peer?.setVideoSending(false);
		peerConnection.compatibleFrameSender.attachSocket(peerConnection.socket);
		peerConnection.compatibleFrameSender.start(peerConnection.localStream, {
			maxWidth: dataJSON.payload?.maxWidth,
			maxHeight: dataJSON.payload?.maxHeight,
			fps: dataJSON.payload?.fps,
			jpegQuality: dataJSON.payload?.jpegQuality,
			h264: dataJSON.payload?.h264 === true,
			preferSocket: Boolean(dataJSON.payload?.preferSocket),
		});
		return;
	}

	if (dataJSON.type === 'refresh_compatible_frames') {
		if (!peerConnection.compatibleFrameSender.isActive()) return;
		peerConnection.compatibleFrameSender.attachSocket(peerConnection.socket);
		peerConnection.compatibleFrameSender.refresh(peerConnection.localStream, {
			preferSocket: Boolean(dataJSON.payload?.preferSocket),
		});
		return;
	}

	if (dataJSON.type === 'stop_compatible_frames') {
		peerConnection.compatibleFrameSender.stop();
		peerConnection.peer?.setVideoSending(true);
	}
}
