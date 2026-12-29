/**
 * RFC-safe WebRTC video codec adaptation modeled on Deskreen Pro's shared WebRTC layer.
 *
 * Key invariant: NEVER delete a=rtpmap / a=fmtp / a=rtcp-fb attribute lines from SDP.
 * Only reorder (or filter non-baseline H.264 in h264-baseline mode) payload types on
 * the m=video line, keeping paired RTX payload types immediately after their primary PT
 * and preserving exact CRLF (\r\n) line endings so Safari / iPadOS WebKit never rejects
 * setLocalDescription / setRemoteDescription.
 */

export type WebRtcVideoCodecMode =
	| 'auto'
	| 'h264-baseline'
	| 'vp9'
	| 'vp8'
	| 'vp8-compat';

type RtpCodec = {
	mimeType: string;
	clockRate: number;
	channels?: number;
	sdpFmtpLine?: string;
};

type CodecEntry = {
	pt: number;
	codec: string;
	fmtp: string;
};

export function isValidVideoCodecMode(
	value: unknown,
): value is WebRtcVideoCodecMode {
	return (
		value === 'auto' ||
		value === 'h264-baseline' ||
		value === 'vp9' ||
		value === 'vp8' ||
		value === 'vp8-compat'
	);
}

function parseVideoCodecs(
	sdpLines: string[],
	mediaLineIndex: number,
): {
	codecs: Map<number, CodecEntry>;
	rtxByApt: Map<number, number[]>;
} {
	const codecs = new Map<number, CodecEntry>();
	const rtxByApt = new Map<number, number[]>();

	for (let i = mediaLineIndex + 1; i < sdpLines.length; i += 1) {
		const line = sdpLines[i].trimEnd();
		if (line.startsWith('m=')) break;
		const rtpMatch = line.match(/^a=rtpmap:(\d+)\s+([^/\s]+)\/\d+/i);
		if (rtpMatch) {
			const pt = Number.parseInt(rtpMatch[1], 10);
			codecs.set(pt, { pt, codec: rtpMatch[2].toLowerCase(), fmtp: '' });
			continue;
		}
		const fmtpMatch = line.match(/^a=fmtp:(\d+)\s+(.+)$/i);
		if (fmtpMatch) {
			const pt = Number.parseInt(fmtpMatch[1], 10);
			const params = fmtpMatch[2].trim();
			const entry = codecs.get(pt);
			if (entry && entry.codec !== 'rtx') {
				entry.fmtp = params.toLowerCase();
			}
			const aptMatch = params.match(/\bapt=(\d+)/i);
			if (aptMatch) {
				const apt = Number.parseInt(aptMatch[1], 10);
				const list = rtxByApt.get(apt) ?? [];
				list.push(pt);
				rtxByApt.set(apt, list);
			}
		}
	}

	return { codecs, rtxByApt };
}

function isBaselineH264(fmtp: string): boolean {
	return /profile-level-id=(?:42e0|4200|42c0)/i.test(fmtp);
}

function isPacketizationMode1(fmtp: string): boolean {
	return /packetization-mode=1/i.test(fmtp);
}

function isVp9Profile0(fmtp: string): boolean {
	return !fmtp || /profile-id=0\b/i.test(fmtp);
}

function scoreCodecForMode(
	entry: CodecEntry,
	mode: WebRtcVideoCodecMode,
	hasBaselineH264: boolean,
): number {
	const { codec, fmtp } = entry;
	if (
		codec === 'rtx' ||
		codec === 'red' ||
		codec === 'ulpfec' ||
		codec.startsWith('flexfec')
	) {
		return 900;
	}

	if (mode === 'h264-baseline') {
		if (codec === 'h264') {
			if (isBaselineH264(fmtp)) return isPacketizationMode1(fmtp) ? 10 : 20;
			return hasBaselineH264 ? -1 : 30;
		}
		if (codec === 'vp8') return 40;
		if (codec === 'vp9') return isVp9Profile0(fmtp) ? 50 : 60;
		if (codec === 'av1') return 70;
		return 100;
	}

	if (mode === 'vp9') {
		if (codec === 'vp9') return isVp9Profile0(fmtp) ? 10 : 20;
		if (codec === 'vp8') return 30;
		if (codec === 'h264') return isBaselineH264(fmtp) ? 40 : 50;
		if (codec === 'av1') return 60;
		return 100;
	}

	if (mode === 'vp8' || mode === 'vp8-compat') {
		if (codec === 'vp8') return 10;
		if (codec === 'h264') {
			if (isBaselineH264(fmtp)) return isPacketizationMode1(fmtp) ? 20 : 25;
			return 30;
		}
		if (codec === 'vp9') return isVp9Profile0(fmtp) ? 40 : 50;
		if (codec === 'av1') return 60;
		return 100;
	}

	// auto mode: prefer widely-accelerated high-efficiency codecs cleanly
	if (codec === 'av1') return 10;
	if (codec === 'vp9') return isVp9Profile0(fmtp) ? 20 : 25;
	if (codec === 'h264') return isBaselineH264(fmtp) ? 30 : 35;
	if (codec === 'vp8') return 40;
	return 100;
}

export function transformVideoCodecSdp(
	sdp: string,
	mode: WebRtcVideoCodecMode = 'auto',
): string {
	if (!sdp) return sdp;

	const sdpLines = sdp.split('\n');
	const mediaLineIndex = sdpLines.findIndex((line) =>
		line.startsWith('m=video '),
	);
	if (mediaLineIndex === -1) return sdp;

	const mediaParts = sdpLines[mediaLineIndex].trimEnd().split(' ');
	if (mediaParts.length < 4) return sdp;

	const { codecs, rtxByApt } = parseVideoCodecs(sdpLines, mediaLineIndex);
	const payloadTypes = mediaParts
		.slice(3)
		.map((pt) => Number.parseInt(pt, 10))
		.filter((pt) => !Number.isNaN(pt));

	const hasBaselineH264 = payloadTypes.some((pt) => {
		const entry = codecs.get(pt);
		return entry?.codec === 'h264' && isBaselineH264(entry.fmtp);
	});

	const rtxSet = new Set<number>();
	rtxByApt.forEach((pts) => {
		pts.forEach((pt) => rtxSet.add(pt));
	});

	const scored: Array<{ pt: number; score: number; index: number }> = [];
	const droppedRtx = new Set<number>();

	payloadTypes.forEach((pt, index) => {
		if (rtxSet.has(pt)) return;
		const entry = codecs.get(pt);
		const score = entry
			? scoreCodecForMode(entry, mode, hasBaselineH264)
			: 100;
		if (score < 0) {
			rtxByApt.get(pt)?.forEach((rtxPt) => droppedRtx.add(rtxPt));
			return;
		}
		scored.push({ pt, score, index });
	});

	scored.sort((a, b) => a.score - b.score || a.index - b.index);

	const reordered: number[] = [];
	for (const item of scored) {
		reordered.push(item.pt);
		for (const rtxPt of rtxByApt.get(item.pt) ?? []) {
			if (!droppedRtx.has(rtxPt) && payloadTypes.includes(rtxPt)) {
				reordered.push(rtxPt);
			}
		}
	}
	for (const pt of payloadTypes) {
		if (rtxSet.has(pt) && !droppedRtx.has(pt) && !reordered.includes(pt)) {
			reordered.push(pt);
		}
	}

	if (reordered.length === 0) return sdp;
	const lineEnding = sdpLines[mediaLineIndex].endsWith('\r') ? '\r' : '';
	sdpLines[mediaLineIndex] =
		`${mediaParts[0]} ${mediaParts[1]} ${mediaParts[2]} ${reordered.join(' ')}${lineEnding}`;
	return sdpLines.join('\n');
}

export function applyPreferredVideoCodec(
	transceiver: RTCRtpTransceiver,
	mode: WebRtcVideoCodecMode,
): void {
	try {
		if (typeof transceiver.setCodecPreferences !== 'function') {
			return;
		}

		const senderCaps =
			typeof RTCRtpSender !== 'undefined' &&
			typeof RTCRtpSender.getCapabilities === 'function'
				? RTCRtpSender.getCapabilities('video')
				: null;
		const receiverCaps =
			typeof RTCRtpReceiver !== 'undefined' &&
			typeof RTCRtpReceiver.getCapabilities === 'function'
				? RTCRtpReceiver.getCapabilities('video')
				: null;

		const codecs = ((senderCaps?.codecs?.length
			? senderCaps.codecs
			: receiverCaps?.codecs) ?? []) as RtpCodec[];

		if (!codecs.length) return;

		const hasBaselineH264 = codecs.some(
			(codec) =>
				codec.mimeType.toLowerCase() === 'video/h264' &&
				isBaselineH264((codec.sdpFmtpLine ?? '').toLowerCase()),
		);

		const ranked = codecs
			.map((codec, index) => {
				const mime = codec.mimeType.toLowerCase();
				const shortName = mime.startsWith('video/') ? mime.slice(6) : mime;
				const fmtp = (codec.sdpFmtpLine ?? '').toLowerCase();
				const score = scoreCodecForMode(
					{ pt: index, codec: shortName, fmtp },
					mode,
					hasBaselineH264,
				);
				return { codec, score, index };
			})
			.filter((item) => item.score >= 0)
			.sort((a, b) => a.score - b.score || a.index - b.index)
			.map((item) => item.codec);

		if (ranked.length > 0) {
			transceiver.setCodecPreferences(ranked as RTCRtpCodec[]);
		}
	} catch {
		// Some browsers omit setCodecPreferences or reject filtered lists; SDP transform still applies.
	}
}

export function setSdpMediaBitrate(
	sdp: string,
	mediaType: string,
	bitrateKbps: number,
): string {
	if (!sdp || !Number.isFinite(bitrateKbps) || bitrateKbps <= 0) {
		return sdp;
	}

	const lineEnding = sdp.includes('\r\n') ? '\r\n' : '\n';
	const sdpLines = sdp.split(/\r?\n/);
	const mediaLine = `m=${mediaType} `;
	const bitrateLine = `b=AS:${Math.round(bitrateKbps)}`;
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
}
