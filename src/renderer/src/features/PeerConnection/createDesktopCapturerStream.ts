import getDesktopSourceStreamBySourceID from './getDesktopSourceStreamBySourceID';
import DesktopCapturerSourceType from '../../../../common/DesktopCapturerSourceType';

export default async function createDesktopCapturerStream(
	peerConnection: PeerConnection,
	sourceID: string,
): Promise<void> {
	try {
		if (process.env.RUN_MODE === 'test') return;

		const { minFrameRate, maxFrameRate, cap } =
			peerConnection.getCaptureOptions();
		const isScreen = sourceID.startsWith(
			`${DesktopCapturerSourceType.SCREEN}:`,
		);
		const size = isScreen ? peerConnection.sourceDisplaySize : undefined;
		const stream = await getDesktopSourceStreamBySourceID(
			sourceID,
			size?.width,
			size?.height,
			isScreen ? 0.5 : 1,
			1,
			minFrameRate,
			maxFrameRate,
			cap,
		);
		peerConnection.localStream = stream;
		const track = stream.getVideoTracks()[0];
		if (track) {
			const { width, height, frameRate } = track.getSettings();
			console.info(
				`[CE stream] ${isScreen ? 'screen' : 'window'} capture ${width}x${height} target ${frameRate} fps`,
			);
		}
	} catch (e) {
		console.error(e);
	}
}
