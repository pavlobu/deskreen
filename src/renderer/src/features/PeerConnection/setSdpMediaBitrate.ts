export default (sdp: string, mediaType: string, bitrate: number): string => {
	if (!sdp || !Number.isFinite(bitrate) || bitrate <= 0) {
		return sdp;
	}

	const lineEnding = sdp.includes('\r\n') ? '\r\n' : '\n';
	const sdpLines = sdp.split(/\r?\n/);
	const mediaLine = `m=${mediaType} `;
	const bitrateLine = `b=AS:${Math.round(bitrate)}`;
	const mediaLineIndex = sdpLines.findIndex((line) =>
		line.startsWith(mediaLine),
	);

	if (mediaLineIndex < 0) {
		return sdp;
	}

	let bitrateLineIndex = mediaLineIndex + 1;
	while (
		bitrateLineIndex < sdpLines.length &&
		(sdpLines[bitrateLineIndex].startsWith('i=') ||
			sdpLines[bitrateLineIndex].startsWith('c='))
	) {
		bitrateLineIndex += 1;
	}

	if (
		bitrateLineIndex < sdpLines.length &&
		sdpLines[bitrateLineIndex].startsWith('b=AS:')
	) {
		sdpLines[bitrateLineIndex] = bitrateLine;
	} else {
		sdpLines.splice(bitrateLineIndex, 0, bitrateLine);
	}

	return sdpLines.join(lineEnding);
};
