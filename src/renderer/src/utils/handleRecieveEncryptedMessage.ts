import DesktopCapturerSourceType from '../../../common/DesktopCapturerSourceType';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import {
	isValidVideoCodecMode,
	type WebRtcVideoCodecMode,
} from '../../../shared/webrtc/videoCodecAdaptation';
import handlePeerOnData from '../features/PeerConnection/handlePeerOnData';
import { process as processMessage } from './message';

export type CallAcceptedMessageWithPayload = {
	type: 'CALL_ACCEPTED';
	payload: {
		signalData: string;
	};
};

export type CallUserMessageWithPayload = {
	type: 'CALL_USER';
	payload: {
		signalData: string;
	};
};

export type DeviceDetailsMessageWithPayload = {
	type: 'DEVICE_DETAILS';
	payload: {
		deviceType: string;
		os: string;
		browser: string;
		deviceScreenWidth: number;
		deviceScreenHeight: number;
		preferredCodecMode?: string;
	};
};

export type GetAppLanguageMessageWithPayload = {
	type: 'GET_APP_LANGUAGE';
	payload: Record<string, unknown>;
};

export type AppLanguageMessageWithPayload = {
	type: 'APP_LANGUAGE';
	payload: {
		value: string;
	};
};

export type DenyToConnectMessageWithPayload = {
	type: 'DENY_TO_CONNECT';
	payload: Record<string, unknown>;
};

export type AllowedToConnectMessageWithPayload = {
	type: 'ALLOWED_TO_CONNECT';
	payload: Record<string, unknown>;
};

export type DisconnectByHostMachineUserMessageWithPayload = {
	type: 'DISCONNECT_BY_HOST_MACHINE_USER';
	payload: Record<string, unknown>;
};

export type StartCompatibleFramesMessageWithPayload = {
	type: 'START_COMPATIBLE_FRAMES';
	payload: {
		maxWidth?: number;
		maxHeight?: number;
		fps?: number;
		jpegQuality?: number;
		preferSocket?: boolean;
	};
};

export type StopCompatibleFramesMessageWithPayload = {
	type: 'STOP_COMPATIBLE_FRAMES';
	payload: Record<string, unknown>;
};

export type RefreshCompatibleFramesMessageWithPayload = {
	type: 'REFRESH_COMPATIBLE_FRAMES';
	payload: {
		preferSocket?: boolean;
	};
};

export type SetVideoCodecModeMessageWithPayload = {
	type: 'SET_VIDEO_CODEC_MODE';
	payload: {
		mode?: string;
	};
};

export type BoostVideoTrackMessageWithPayload = {
	type: 'BOOST_VIDEO_TRACK';
	payload: Record<string, unknown>;
};

export type SetVideoQualityMessageWithPayload = {
	type: 'SET_VIDEO_QUALITY';
	payload: {
		value?: number;
	};
};

export type GetSharingSourceTypeMessageWithPayload = {
	type: 'GET_SHARING_SOURCE_TYPE';
	payload: Record<string, unknown>;
};

export type ProcessedMessage =
	| CallAcceptedMessageWithPayload
	| CallUserMessageWithPayload
	| DeviceDetailsMessageWithPayload
	| GetAppLanguageMessageWithPayload
	| AppLanguageMessageWithPayload
	| DenyToConnectMessageWithPayload
	| AllowedToConnectMessageWithPayload
	| DisconnectByHostMachineUserMessageWithPayload
	| StartCompatibleFramesMessageWithPayload
	| StopCompatibleFramesMessageWithPayload
	| RefreshCompatibleFramesMessageWithPayload
	| SetVideoCodecModeMessageWithPayload
	| BoostVideoTrackMessageWithPayload
	| SetVideoQualityMessageWithPayload
	| GetSharingSourceTypeMessageWithPayload;

function inferCodecModeFromDevice(
	os: string,
	browser: string,
	preferredCodecMode?: string,
): WebRtcVideoCodecMode {
	if (isValidVideoCodecMode(preferredCodecMode)) {
		return preferredCodecMode;
	}
	const osLower = (os || '').toLowerCase();
	const browserLower = (browser || '').toLowerCase();
	if (osLower.includes('ios') || osLower.includes('ipados')) {
		const versionMatch = osLower.match(/(\d+)/);
		if (!versionMatch || Number.parseInt(versionMatch[1], 10) <= 17) {
			return 'vp8-compat';
		}
		return 'h264-baseline';
	}
	if (browserLower.includes('safari')) {
		const versionMatch = browserLower.match(/(\d+)/);
		if (versionMatch && Number.parseInt(versionMatch[1], 10) <= 17) {
			return 'h264-baseline';
		}
	}
	return 'auto';
}

export function handleDeviceIPMessage(
	deviceIP: string,
	peerConnection: PeerConnection,
	message: ProcessedMessage,
): void {
	if (message.type !== 'DEVICE_DETAILS') return;
	peerConnection.videoCodecMode = inferCodecModeFromDevice(
		message.payload.os,
		message.payload.browser,
		message.payload.preferredCodecMode,
	);
	const device = {
		id: Math.random().toString(),
		deviceIP,
		deviceType: message.payload.deviceType,
		deviceOS: message.payload.os,
		deviceBrowser: message.payload.browser,
		deviceScreenWidth: message.payload.deviceScreenWidth,
		deviceScreenHeight: message.payload.deviceScreenHeight,
		sharingSessionID: peerConnection.sharingSessionID,
		deviceRoomId: peerConnection.roomID,
	};
	peerConnection.partnerDeviceDetails = device;
	peerConnection.onDeviceConnectedCallback(device);
}

export const handleRecieveEncryptedMessage = async (
	peerConnection: PeerConnection,
	payload: ReceiveEncryptedMessagePayload,
): Promise<void> => {
	let message: ProcessedMessage;
	try {
		message = await processMessage(payload);
	} catch (e) {
		console.error('failed to process incoming message', e, payload);
		return;
	}
	if (message.type === 'CALL_ACCEPTED') {
		peerConnection.peer?.signal(message.payload.signalData);
		return;
	}
	if (message.type === 'DEVICE_DETAILS') {
		peerConnection.socket.emit(
			'GET_IP_BY_SOCKET_ID',
			payload.fromSocketID,
			(deviceIP: string) => {
				handleDeviceIPMessage(deviceIP, peerConnection, message);
			},
		);
		return;
	}
	if (message.type === 'GET_APP_LANGUAGE') {
		const appLanguage = await window.electron.ipcRenderer.invoke(
			IpcEvents.GetAppLanguage,
		);
		void peerConnection.sendEncryptedMessage({
			type: 'APP_LANGUAGE',
			payload: {
				value: appLanguage,
			},
		});
		return;
	}
	if (message.type === 'START_COMPATIBLE_FRAMES') {
		peerConnection.compatibleFrameSender.attachSocket(peerConnection.socket);
		peerConnection.compatibleFrameSender.start(peerConnection.localStream, {
			maxWidth: message.payload?.maxWidth,
			maxHeight: message.payload?.maxHeight,
			fps: message.payload?.fps,
			jpegQuality: message.payload?.jpegQuality,
			preferSocket: Boolean(message.payload?.preferSocket),
		});
		return;
	}
	if (message.type === 'STOP_COMPATIBLE_FRAMES') {
		peerConnection.compatibleFrameSender.stop();
		return;
	}
	if (message.type === 'REFRESH_COMPATIBLE_FRAMES') {
		peerConnection.compatibleFrameSender.attachSocket(peerConnection.socket);
		peerConnection.compatibleFrameSender.refresh(peerConnection.localStream, {
			preferSocket: Boolean(message.payload?.preferSocket),
		});
		return;
	}
	if (message.type === 'SET_VIDEO_CODEC_MODE') {
		const requestedMode = message.payload?.mode;
		if (!isValidVideoCodecMode(requestedMode)) return;
		peerConnection.videoCodecMode = requestedMode;
		if (peerConnection.peer) {
			peerConnection.peer.setVideoCodecMode(requestedMode);
			await peerConnection.peer.renegotiate();
		}
		return;
	}
	if (message.type === 'BOOST_VIDEO_TRACK') {
		peerConnection.peer?.boostVideoTrack();
		return;
	}
	if (message.type === 'SET_VIDEO_QUALITY') {
		await handlePeerOnData(
			peerConnection,
			JSON.stringify({
				type: 'set_video_quality',
				payload: { value: message.payload?.value },
			}),
		);
		return;
	}
	if (message.type === 'GET_SHARING_SOURCE_TYPE') {
		const sourceType = peerConnection.desktopCapturerSourceID.includes(
			DesktopCapturerSourceType.SCREEN,
		)
			? DesktopCapturerSourceType.SCREEN
			: DesktopCapturerSourceType.WINDOW;
		void peerConnection.sendEncryptedMessage({
			type: 'SCREEN_SHARING_SOURCE_TYPE',
			payload: { value: sourceType },
		});
	}
};
