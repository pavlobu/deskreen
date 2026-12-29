import getDesktopSourceStreamBySourceID from './getDesktopSourceStreamBySourceID';
import DesktopCapturerSourceType from '../../../../common/DesktopCapturerSourceType';

export default async function createDesktopCapturerStream(
	peerConnection: PeerConnection,
	sourceID: string,
): Promise<void> {
	try {
		if (process.env.RUN_MODE === 'test') return;

		const captureOptions = peerConnection.getCaptureOptions();

		if (sourceID.includes(DesktopCapturerSourceType.SCREEN)) {
			const stream = await getDesktopSourceStreamBySourceID(
				sourceID,
				peerConnection.sourceDisplaySize?.width,
				peerConnection.sourceDisplaySize?.height,
				0.5,
				1,
				captureOptions.minFrameRate,
				captureOptions.maxFrameRate,
				captureOptions.cap,
			);
			peerConnection.localStream = stream;
		} else {
			// when source is app window
			const stream = await getDesktopSourceStreamBySourceID(
				sourceID,
				undefined,
				undefined,
				1,
				1,
				captureOptions.minFrameRate,
				captureOptions.maxFrameRate,
				captureOptions.cap,
			);
			peerConnection.localStream = stream;
		}
	} catch (e) {
		console.error(e);
	}
}
