import type { WebRtcVideoCodecMode } from '../../../../shared/webrtc/videoCodecAdaptation';

export function prepareDataMessageToChangeQuality(q: number): string {
	return JSON.stringify({
		type: 'set_video_quality',
		payload: {
			value: q,
		},
	});
}

export function prepareDataMessageToGetSharingSourceType(): string {
	return JSON.stringify({
		type: 'get_sharing_source_type',
		payload: {},
	});
}

export function prepareDataMessageToSetVideoCodecMode(
	mode: WebRtcVideoCodecMode,
): string {
	return JSON.stringify({
		type: 'set_video_codec_mode',
		payload: {
			mode,
		},
	});
}

export function prepareDataMessageToBoostVideoTrack(): string {
	return JSON.stringify({
		type: 'boost_video_track',
		payload: {},
	});
}

export function prepareDataMessageToStartCompatibleFrames(options?: {
	maxWidth?: number;
	maxHeight?: number;
	fps?: number;
	jpegQuality?: number;
	preferSocket?: boolean;
}): string {
	return JSON.stringify({
		type: 'start_compatible_frames',
		payload: {
			maxWidth: options?.maxWidth,
			maxHeight: options?.maxHeight,
			fps: options?.fps,
			jpegQuality: options?.jpegQuality,
			preferSocket: options?.preferSocket,
		},
	});
}

export function prepareDataMessageToStopCompatibleFrames(): string {
	return JSON.stringify({
		type: 'stop_compatible_frames',
		payload: {},
	});
}

export function prepareDataMessageToRefreshCompatibleFrames(
	preferSocket?: boolean,
): string {
	return JSON.stringify({
		type: 'refresh_compatible_frames',
		payload: {
			preferSocket,
		},
	});
}
