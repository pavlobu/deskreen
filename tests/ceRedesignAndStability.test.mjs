import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Allow Node 24 native TS test runner to resolve extensionless relative TS imports
registerHooks({
	resolve(specifier, context, nextResolve) {
		if (
			(specifier.startsWith('./') || specifier.startsWith('../')) &&
			!/\.[a-z0-9]+$/i.test(specifier) &&
			context.parentURL?.startsWith('file:')
		) {
			const parentDir = path.dirname(fileURLToPath(context.parentURL));
			const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
			if (fs.existsSync(tsCandidate)) {
				return {
					shortCircuit: true,
					url: pathToFileURL(tsCandidate).href,
				};
			}
		}
		return nextResolve(specifier, context);
	},
});

import {
	isIPadDevice,
	isIOSDevice,
	isLegacyIOSOrIPadOS,
	needsBaselineH264Compatibility,
	prefersNativeVideoPlayer,
	getInitialVideoCodecMode,
	getFallbackVideoCodecMode,
	getRecommendedMaxVideoBitrateKbps,
	shouldProbeBlackVideoPixels,
} from '../src/client-viewer/src/utils/videoDeviceCompatibility.ts';
import {
	transformVideoCodecSdp,
	setSdpMediaBitrate,
} from '../src/shared/webrtc/videoCodecAdaptation.ts';
import {
	COMPAT_FRAME_CHANNEL_LABEL,
	CompatibleFrameAssembler,
	encodeCompatibleFrameChunks,
} from '../src/shared/webrtc/compatibleFrameProtocol.ts';
const { default: WebRTCPeer } = await import(
	'../src/shared/webrtc/WebRTCPeer.ts'
);
import {
	BlackScreenEscalationTracker,
	CODEC_FALLBACK_DELAY_MS,
	COMPAT_IMAGE_FALLBACK_DELAY_MS,
	LEGACY_IOS_CODEC_FALLBACK_DELAY_MS,
	LEGACY_IOS_COMPAT_IMAGE_DELAY_MS,
	STALL_ESCALATE_DELAY_MS,
	STALL_KEYFRAME_DELAY_MS,
} from '../src/client-viewer/src/utils/videoFrameWatchdog.ts';
import { installLegacyPolyfills } from '../src/client-viewer/src/utils/legacyPolyfills.ts';
import setViewerSdpMediaBitrate from '../src/client-viewer/src/features/PeerConnection/setSdpMediaBitrate.ts';
import setHostSdpMediaBitrate from '../src/renderer/src/features/PeerConnection/setSdpMediaBitrate.ts';
import {
	attachVideoSource,
	detachVideoSource,
} from '../src/client-viewer/src/utils/attachVideoSource.ts';
import {
	extractAppNameFromWindowTitle,
	groupWindowsByApp,
} from '../src/renderer/src/utils/windowAppGrouping.ts';
import { scaleTextCss } from '../src/renderer/scaleTextPlugin.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const SAMPLE_SDP = [
	'v=0',
	'o=- 12345 2 IN IP4 127.0.0.1',
	's=-',
	't=0 0',
	'm=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 100 101 102 103',
	'c=IN IP4 0.0.0.0',
	'a=rtpmap:96 VP9/90000',
	'a=rtpmap:97 rtx/90000',
	'a=fmtp:97 apt=96',
	'a=rtpmap:98 H264/90000',
	'a=fmtp:98 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=64001f',
	'a=rtpmap:99 rtx/90000',
	'a=fmtp:99 apt=98',
	'a=rtpmap:100 H264/90000',
	'a=fmtp:100 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
	'a=rtpmap:101 rtx/90000',
	'a=fmtp:101 apt=100',
	'a=rtpmap:102 VP8/90000',
	'a=rtpmap:103 rtx/90000',
	'a=fmtp:103 apt=102',
	'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
	'c=IN IP4 0.0.0.0',
	'',
].join('\r\n');

test('videoDeviceCompatibility selects vp8-compat for iPad iOS 17 / CriOS, h264-baseline for constrained clients, and high-bitrate auto for modern desktops', () => {
	const ipad17DesktopUA = {
		userAgent:
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
		platform: 'MacIntel',
		maxTouchPoints: 5,
	};
	assert.equal(isIPadDevice(ipad17DesktopUA), true);
	assert.equal(isIOSDevice(ipad17DesktopUA), true);
	assert.equal(isLegacyIOSOrIPadOS(ipad17DesktopUA), true);
	assert.equal(getInitialVideoCodecMode(ipad17DesktopUA), 'vp8-compat');
	assert.equal(getFallbackVideoCodecMode('vp8-compat'), 'h264-baseline');
	assert.equal(prefersNativeVideoPlayer(ipad17DesktopUA), true);
	assert.equal(shouldProbeBlackVideoPixels(ipad17DesktopUA), true);
	assert.equal(getRecommendedMaxVideoBitrateKbps(ipad17DesktopUA), 6000);

	const ipadChromeUA = {
		userAgent:
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
		platform: 'MacIntel',
		maxTouchPoints: 5,
	};
	assert.equal(isIPadDevice(ipadChromeUA), true);
	assert.equal(isLegacyIOSOrIPadOS(ipadChromeUA), true);
	assert.equal(getInitialVideoCodecMode(ipadChromeUA), 'vp8-compat');

	const oldAndroidTablet = {
		userAgent:
			'Mozilla/5.0 (Linux; Android 10; SM-T510) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.45 Safari/537.36',
		platform: 'Linux armv8l',
		maxTouchPoints: 5,
	};
	assert.equal(isLegacyIOSOrIPadOS(oldAndroidTablet), false);
	assert.equal(needsBaselineH264Compatibility(oldAndroidTablet), true);
	assert.equal(getInitialVideoCodecMode(oldAndroidTablet), 'h264-baseline');
	assert.equal(getFallbackVideoCodecMode('h264-baseline'), 'vp8-compat');
	assert.equal(prefersNativeVideoPlayer(oldAndroidTablet), true);
	assert.equal(getRecommendedMaxVideoBitrateKbps(oldAndroidTablet), 8000);

	const smartTv = {
		userAgent:
			'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
		platform: 'Linux',
		maxTouchPoints: 0,
	};
	assert.equal(needsBaselineH264Compatibility(smartTv), true);
	assert.equal(getInitialVideoCodecMode(smartTv), 'h264-baseline');
	assert.equal(getRecommendedMaxVideoBitrateKbps(smartTv), 8000);

	const modernDesktopChrome = {
		userAgent:
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
		platform: 'Win32',
		maxTouchPoints: 0,
	};
	assert.equal(isIPadDevice(modernDesktopChrome), false);
	assert.equal(isLegacyIOSOrIPadOS(modernDesktopChrome), false);
	assert.equal(needsBaselineH264Compatibility(modernDesktopChrome), false);
	assert.equal(getInitialVideoCodecMode(modernDesktopChrome), 'auto');
	assert.equal(prefersNativeVideoPlayer(modernDesktopChrome), false);
	assert.equal(getRecommendedMaxVideoBitrateKbps(modernDesktopChrome), 16000);
});

test('transformVideoCodecSdp supports vp8-compat, h264-baseline, and auto without deleting a=rtpmap/a=fmtp lines', () => {
	const vp8Result = transformVideoCodecSdp(SAMPLE_SDP, 'vp8-compat');
	assert.ok(vp8Result.includes('\r\n'), 'Must preserve CRLF line endings');
	const vp8Pts = vp8Result
		.split('\r\n')
		.find((line) => line.startsWith('m=video '))
		?.split(' ')
		.slice(3);
	// VP8 (102 + RTX 103) first, then Baseline H.264 (100 + RTX 101)
	assert.deepEqual(vp8Pts?.slice(0, 4), ['102', '103', '100', '101']);
	assert.ok(vp8Result.includes('a=rtpmap:98 H264/90000'));

	const h264Result = transformVideoCodecSdp(SAMPLE_SDP, 'h264-baseline');
	const h264Pts = h264Result
		.split('\r\n')
		.find((line) => line.startsWith('m=video '))
		?.split(' ')
		.slice(3);
	// Baseline H.264 (100 + RTX 101) first, then VP8 (102 + RTX 103), High H.264 (98/99) omitted from m=video
	assert.deepEqual(h264Pts?.slice(0, 4), ['100', '101', '102', '103']);
	assert.ok(!h264Pts?.includes('98'));
	assert.ok(!h264Pts?.includes('99'));
	// Crucial Safari/WebKit RFC safety: attribute lines stay intact so setLocalDescription never rejects
	assert.ok(h264Result.includes('a=rtpmap:98 H264/90000'));
	assert.ok(h264Result.includes('a=fmtp:99 apt=98'));
});

test('setSdpMediaBitrate safely inserts/replaces b=AS while preserving CRLF in shared, host, and viewer helpers', () => {
	for (const fn of [
		setSdpMediaBitrate,
		setViewerSdpMediaBitrate,
		setHostSdpMediaBitrate,
	]) {
		const once = fn(SAMPLE_SDP, 'video', 6000);
		assert.ok(once.includes('c=IN IP4 0.0.0.0\r\nb=AS:6000\r\n'));
		const replaced = fn(once, 'video', 16000);
		assert.ok(replaced.includes('c=IN IP4 0.0.0.0\r\nb=AS:16000\r\n'));
		assert.ok(!replaced.includes('b=AS:6000'));
		assert.equal(fn(SAMPLE_SDP, 'audio', 128), SAMPLE_SDP);
	}
});

test('CompatibleFrameAssembler round-trips chunked JPEG frames and recovers cleanly on interrupted frames', () => {
	const payload = new Uint8Array(40000);
	for (let i = 0; i < payload.length; i += 1) {
		payload[i] = (i * 31) & 0xff;
	}

	const chunks = encodeCompatibleFrameChunks(payload, 7, 1280, 720, 12000);
	assert.equal(chunks.length, 4);

	const assembler = new CompatibleFrameAssembler();
	assert.equal(assembler.push(chunks[0]), null);
	assert.equal(assembler.push(chunks[1]), null);
	assert.equal(assembler.push(chunks[2]), null);
	const assembled = assembler.push(chunks[3]);
	assert.ok(assembled);
	assert.equal(assembled.frameId, 7);
	assert.equal(assembled.width, 1280);
	assert.equal(assembled.height, 720);
	assert.deepEqual(assembled.bytes, payload);

	// Interrupted frame followed immediately by a newer frame at offset 0 must recover cleanly
	const interrupted = encodeCompatibleFrameChunks(payload, 8, 1280, 720, 12000);
	const freshPayload = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
	const fresh = encodeCompatibleFrameChunks(freshPayload, 9, 640, 360, 12000);
	assert.equal(assembler.push(interrupted[0]), null);
	const recovered = assembler.push(fresh[0]);
	assert.ok(recovered);
	assert.equal(recovered.frameId, 9);
	assert.deepEqual(recovered.bytes, freshPayload);
});

test('BlackScreenEscalationTracker escalates startup black screens and mid-stream freezes cleanly', () => {
	const tracker = new BlackScreenEscalationTracker();

	// Paused / hidden does not trigger escalation
	assert.equal(
		tracker.check({
			now: 0,
			active: false,
			visibleFrameReady: false,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'none',
	);

	// Active startup with 0 visible frames escalates to codec-fallback, then compatible-images
	assert.equal(
		tracker.check({
			now: 1000,
			active: true,
			visibleFrameReady: false,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'none',
	);
	assert.equal(
		tracker.check({
			now: 1000 + CODEC_FALLBACK_DELAY_MS,
			active: true,
			visibleFrameReady: false,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'codec-fallback',
	);
	assert.equal(
		tracker.check({
			now: 1000 + COMPAT_IMAGE_FALLBACK_DELAY_MS,
			active: true,
			visibleFrameReady: false,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'compatible-images',
	);

	// Healthy startup followed by mid-stream decode freeze
	const freezeTracker = new BlackScreenEscalationTracker();
	assert.equal(
		freezeTracker.check({
			now: 100,
			active: true,
			visibleFrameReady: true,
			receivingBytes: true,
			frameAdvanced: true,
		}),
		'none',
	);
	assert.equal(
		freezeTracker.check({
			now: 1000,
			active: true,
			visibleFrameReady: true,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'none',
	);
	assert.equal(
		freezeTracker.check({
			now: 1000 + STALL_KEYFRAME_DELAY_MS,
			active: true,
			visibleFrameReady: true,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'keyframe',
	);
	assert.equal(
		freezeTracker.check({
			now: 1000 + STALL_ESCALATE_DELAY_MS,
			active: true,
			visibleFrameReady: true,
			receivingBytes: true,
			frameAdvanced: false,
		}),
		'codec-fallback',
	);

	// Legacy iOS/iPadOS fast escalation reaches compatible-images in 3s
	const legacyTracker = new BlackScreenEscalationTracker(
		LEGACY_IOS_CODEC_FALLBACK_DELAY_MS,
		LEGACY_IOS_COMPAT_IMAGE_DELAY_MS,
	);
	assert.equal(
		legacyTracker.check({
			now: 500,
			active: true,
			visibleFrameReady: false,
			receivingBytes: false,
			frameAdvanced: false,
		}),
		'none',
	);
	assert.equal(
		legacyTracker.check({
			now: 500 + LEGACY_IOS_CODEC_FALLBACK_DELAY_MS,
			active: true,
			visibleFrameReady: false,
			receivingBytes: false,
			frameAdvanced: false,
		}),
		'codec-fallback',
	);
	assert.equal(
		legacyTracker.check({
			now: 500 + LEGACY_IOS_COMPAT_IMAGE_DELAY_MS,
			active: true,
			visibleFrameReady: false,
			receivingBytes: false,
			frameAdvanced: false,
		}),
		'compatible-images',
	);
});

test('Server sets no-cache on HTML, 8MB Socket.IO buffer, COMPAT_FRAME relay, and host/viewer support Socket.IO + WebCodecs fallback & legacy polyfills', () => {
	installLegacyPolyfills();
	assert.equal(typeof Object.hasOwn, 'function');
	assert.equal(typeof Array.prototype.at, 'function');
	assert.equal(typeof String.prototype.replaceAll, 'function');
	assert.equal(typeof globalThis.queueMicrotask, 'function');

	const serverSrc = fs.readFileSync(
		path.join(repoRoot, 'src/server/index.ts'),
		'utf8',
	);
	assert.ok(serverSrc.includes('no-cache, no-store, must-revalidate'));
	assert.ok(serverSrc.includes('maxHttpBufferSize: 8 * 1024 * 1024'));

	const darkwireSrc = fs.readFileSync(
		path.join(repoRoot, 'src/server/darkwireSocket.ts'),
		'utf8',
	);
	assert.ok(darkwireSrc.includes("this.socket.on('COMPAT_FRAME'"));
	assert.ok(darkwireSrc.includes("this.socket.on('COMPAT_FRAME_ACK'"));

	const senderSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/renderer/src/features/PeerConnection/CompatibleFrameSender.ts',
		),
		'utf8',
	);
	assert.ok(senderSrc.includes('MediaStreamTrackProcessor'));
	assert.ok(senderSrc.includes('ImageCapture'));
	assert.ok(senderSrc.includes("this.socket.emit('COMPAT_FRAME'"));

	const hostMsgSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/renderer/src/utils/handleRecieveEncryptedMessage.ts',
		),
		'utf8',
	);
	assert.ok(hostMsgSrc.includes("message.type === 'START_COMPATIBLE_FRAMES'"));
	assert.ok(hostMsgSrc.includes("message.type === 'SET_VIDEO_CODEC_MODE'"));

	const viewerPeerSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/features/PeerConnection/index.ts'),
		'utf8',
	);
	assert.ok(viewerPeerSrc.includes("'START_COMPATIBLE_FRAMES'"));
	assert.ok(viewerPeerSrc.includes('COMPAT_FRAME_ACK'));
	assert.ok(viewerPeerSrc.includes('preferSocket: true'));

	const viewerMainSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/main.tsx'),
		'utf8',
	);
	assert.ok(viewerMainSrc.includes("import './utils/legacyPolyfills'"));
	assert.ok(viewerMainSrc.includes('<ErrorBoundary>'));

	const viewerViteSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/vite.config.ts'),
		'utf8',
	);
	assert.ok(viewerViteSrc.includes('modernPolyfills: true'));
	assert.ok(viewerViteSrc.includes('ios_saf >= 12'));

	// Deadlock-free capture & fullscreen/Play-Pause recovery invariants
	assert.ok(senderSrc.includes('ENCODING_STUCK_TIMEOUT_MS'));
	assert.ok(senderSrc.includes('refresh('));
	assert.ok(hostMsgSrc.includes("message.type === 'REFRESH_COMPATIBLE_FRAMES'"));

	const decodeImgSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/utils/decodeImage.ts'),
		'utf8',
	);
	assert.ok(decodeImgSrc.includes('DEFAULT_IMAGE_DECODE_TIMEOUT_MS'));

	const receiverSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/features/PeerConnection/CompatibleFrameReceiver.ts',
		),
		'utf8',
	);
	assert.ok(receiverSrc.includes('DECODE_STUCK_TIMEOUT_MS'));
	assert.ok(receiverSrc.includes('recover(): void'));

	const fsUtilSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/utils/playerFullscreen.ts'),
		'utf8',
	);
	assert.ok(fsUtilSrc.includes('document.body'));

	const playerSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/containers/PlayerView/index.tsx'),
		'utf8',
	);
	assert.ok(playerSrc.includes('unstuckActivePlayback'));
	assert.ok(playerSrc.includes('subscribeToPlayerFullscreenChange'));
	assert.ok(playerSrc.includes('refreshCompatibleFrames'));
});

test('WebRTCPeer replaces simple-peer cleanly with serialized signaling, remoteOfferTransform, SDP fallback, and high-bitrate encoding', async () => {
	const createdChannels = [];
	let appliedEncodings = null;
	let remoteOfferSeen = null;
	let rejectFirstLocalAnswer = true;
	let addedCandidates = [];

	class MockDataChannel {
		constructor(label) {
			this.label = label;
			this.readyState = 'open';
			this.binaryType = 'arraybuffer';
			this.sent = [];
		}
		send(data) {
			this.sent.push(data);
		}
		close() {
			this.readyState = 'closed';
		}
	}

	class MockRTCPeerConnection {
		constructor() {
			this.signalingState = 'stable';
			this.iceConnectionState = 'connected';
			this.connectionState = 'connected';
			this.localDescription = null;
			this.remoteDescription = null;
			this._senders = [];
			this._transceivers = [];
		}
		createDataChannel(label) {
			const ch = new MockDataChannel(label);
			createdChannels.push(label);
			return ch;
		}
		addTrack(track) {
			const sender = {
				track,
				getParameters: () => ({ encodings: [{}] }),
				setParameters: async (params) => {
					appliedEncodings = params.encodings[0];
				},
			};
			this._senders.push(sender);
			this._transceivers.push({
				sender,
				receiver: { track: null },
				setCodecPreferences: () => {
					// noop
				},
			});
			return sender;
		}
		getSenders() {
			return this._senders;
		}
		getTransceivers() {
			return this._transceivers;
		}
		async createOffer() {
			return { type: 'offer', sdp: SAMPLE_SDP };
		}
		async createAnswer() {
			return { type: 'answer', sdp: SAMPLE_SDP };
		}
		async setLocalDescription(desc) {
			if (desc.type === 'answer' && rejectFirstLocalAnswer) {
				rejectFirstLocalAnswer = false;
				throw new Error('Simulated Safari strict SDP check');
			}
			this.localDescription = desc;
			this.signalingState =
				desc.type === 'offer' ? 'have-local-offer' : 'stable';
		}
		async setRemoteDescription(desc) {
			if (desc.type === 'offer') {
				remoteOfferSeen = desc.sdp;
				this.signalingState = 'have-remote-offer';
			} else {
				this.signalingState = 'stable';
			}
			this.remoteDescription = desc;
		}
		async addIceCandidate(candidate) {
			addedCandidates.push(candidate);
		}
		async getStats() {
			return new Map();
		}
		close() {
			this.connectionState = 'closed';
		}
	}

	const origRTC = globalThis.RTCPeerConnection;
	globalThis.RTCPeerConnection = MockRTCPeerConnection;

	try {
		// 1. Host initiator creates control + compat-frame channels and preserves full 16 Mbps LAN bitrate in auto mode
		const hostTrack = {
			kind: 'video',
			id: 'v1',
			contentHint: '',
			stop() {
				// noop
			},
		};
		const hostPeer = new WebRTCPeer({
			initiator: true,
			videoCodecMode: 'auto',
			createCompatFrameChannel: true,
		});
		hostPeer.addStream({ getTracks: () => [hostTrack] });
		assert.ok(createdChannels.includes('deskreen'));
		assert.ok(createdChannels.includes(COMPAT_FRAME_CHANNEL_LABEL));
		assert.equal(hostTrack.contentHint, 'detail');
		assert.equal(appliedEncodings.maxBitrate, 16_000_000);
		assert.equal(appliedEncodings.maxFramerate, 60);

		// Switching to vp8-compat lowers ceiling cleanly to 6 Mbps / 30 fps
		hostPeer.setVideoCodecMode('vp8-compat');
		assert.equal(appliedEncodings.maxBitrate, 6_000_000);
		assert.equal(appliedEncodings.maxFramerate, 30);
		hostPeer.destroy();

		// 2. Viewer receiver buffers early ICE candidates, runs remoteOfferTransform before setRemoteDescription,
		// and safely falls back to raw Answer SDP if a browser rejects transformed SDP
		const emittedSignals = [];
		const viewerPeer = new WebRTCPeer({
			initiator: false,
			videoCodecMode: 'vp8-compat',
			remoteOfferTransform: (sdp) => transformVideoCodecSdp(sdp, 'vp8-compat'),
			sdpTransform: (sdp) => transformVideoCodecSdp(sdp, 'vp8-compat'),
		});
		viewerPeer.on('signal', (sig) => emittedSignals.push(JSON.parse(sig)));

		// Queue an ICE candidate BEFORE the offer arrives
		viewerPeer.signal(
			JSON.stringify({
				type: 'candidate',
				candidate: { candidate: 'candidate:1 1 UDP 1 192.168.1.5 5000 typ host' },
			}),
		);
		viewerPeer.signal(JSON.stringify({ type: 'offer', sdp: SAMPLE_SDP }));

		await new Promise((r) => setTimeout(r, 20));

		assert.ok(remoteOfferSeen, 'Offer should be applied to remote description');
		const offeredPts = remoteOfferSeen
			.split('\r\n')
			.find((line) => line.startsWith('m=video '))
			?.split(' ')
			.slice(3);
		assert.equal(offeredPts?.[0], '102', 'VP8 must be prioritized on remote offer');
		assert.equal(emittedSignals.length, 1);
		assert.equal(emittedSignals[0].type, 'answer');
		assert.equal(addedCandidates.length, 1, 'Queued ICE candidate must flush after offer');
		viewerPeer.destroy();
	} finally {
		globalThis.RTCPeerConnection = origRTC;
	}
});

test('attachVideoSource configures autoplay attrs without duplicate play() race, recovers on unmute, and detachVideoSource resets slots', () => {
	const listeners = new Map();
	const trackListeners = new Map();
	let recoverCalls = 0;
	let loadCalled = 0;
	let pauseCalled = 0;
	let frameSize = null;
	const attrs = new Map();

	const mockVideo = {
		defaultMuted: false,
		muted: false,
		playsInline: false,
		paused: true,
		videoWidth: 0,
		videoHeight: 0,
		srcObject: null,
		setAttribute(k, v) {
			attrs.set(k, v);
		},
		hasAttribute(k) {
			return attrs.has(k);
		},
		removeAttribute(k) {
			attrs.delete(k);
		},
		addEventListener(type, fn) {
			const set = listeners.get(type) ?? new Set();
			set.add(fn);
			listeners.set(type, set);
		},
		removeEventListener(type, fn) {
			listeners.get(type)?.delete(fn);
		},
		play() {
			assert.fail('attachVideoSource must not race a duplicate video.play() call');
		},
		pause() {
			pauseCalled += 1;
			this.paused = true;
		},
		load() {
			loadCalled += 1;
		},
	};

	const mockTrack = {
		kind: 'video',
		readyState: 'live',
		addEventListener(type, fn) {
			const set = trackListeners.get(type) ?? new Set();
			set.add(fn);
			trackListeners.set(type, set);
		},
		removeEventListener(type, fn) {
			trackListeners.get(type)?.delete(fn);
		},
	};

	const mockStream = {
		getVideoTracks: () => [mockTrack],
		addEventListener() {
			// noop
		},
		removeEventListener() {
			// noop
		},
	};

	const origDoc = globalThis.document;
	globalThis.document = {
		hidden: false,
		addEventListener() {
			// noop
		},
		removeEventListener() {
			// noop
		},
	};

	try {
		const cleanup = attachVideoSource(mockVideo, mockStream, {
			shouldPlay: () => true,
			onRecoverPlayback: () => {
				recoverCalls += 1;
			},
			onHasVideoFrame: (w, h) => {
				frameSize = [w, h];
			},
		});

		assert.equal(mockVideo.defaultMuted, true);
		assert.equal(mockVideo.muted, true);
		assert.equal(mockVideo.playsInline, true);
		assert.equal(attrs.get('webkit-playsinline'), '');
		assert.equal(mockVideo.srcObject, mockStream);
		assert.equal(recoverCalls, 0);

		mockVideo.videoWidth = 1920;
		mockVideo.videoHeight = 1080;
		for (const fn of trackListeners.get('unmute') ?? []) {
			fn();
		}

		assert.equal(recoverCalls, 1);
		assert.deepEqual(frameSize, [1920, 1080]);

		cleanup();
		detachVideoSource(mockVideo);
		assert.equal(mockVideo.srcObject, null);
		assert.ok(pauseCalled >= 1);
		assert.ok(loadCalled >= 1);
	} finally {
		globalThis.document = origDoc;
	}
});

test('15-language locales have complete key parity and zero BlueprintJS or simple-peer deps remain in host or viewer', () => {
	const langs = [
		'en', 'da', 'de', 'es', 'fi', 'fr', 'it', 'ja', 'ko', 'nl', 'ru', 'sv', 'ua', 'zh_CN', 'zh_TW',
	];

	const hostEn = JSON.parse(
		fs.readFileSync(
			path.join(repoRoot, 'src/common/locales/en/translation.json'),
			'utf8',
		),
	);
	const viewerEn = JSON.parse(
		fs.readFileSync(
			path.join(repoRoot, 'src/client-viewer/public/locales/en/translation.json'),
			'utf8',
		),
	);

	const ceHostKeys = Object.keys(hostEn).filter(
		(k) =>
			k.startsWith('ce-') ||
			k.startsWith('edition-') ||
			k.startsWith('subscription-plan-') ||
			k.startsWith('reset-app-data-') ||
			k.startsWith('desktop-look-') ||
			(k.startsWith('desktop-theme-') && k.endsWith('-hint')),
	);
	const vwKeys = Object.keys(viewerEn).filter((k) => k.startsWith('vw-'));
	assert.ok(ceHostKeys.length >= 80, 'Expected new host CE translation keys');
	assert.ok(vwKeys.length >= 10, 'Expected new viewer translation keys');

	for (const lang of langs) {
		const hostLocale = JSON.parse(
			fs.readFileSync(
				path.join(repoRoot, 'src/common/locales', lang, 'translation.json'),
				'utf8',
			),
		);
		for (const key of ceHostKeys) {
			assert.ok(
				typeof hostLocale[key] === 'string' && hostLocale[key].length > 0,
				`Missing host key ${key} in ${lang}`,
			);
		}

		const viewerLocale = JSON.parse(
			fs.readFileSync(
				path.join(
					repoRoot,
					'src/client-viewer/public/locales',
					lang,
					'translation.json',
				),
				'utf8',
			),
		);
		for (const key of vwKeys) {
			assert.ok(
				typeof viewerLocale[key] === 'string' && viewerLocale[key].length > 0,
				`Missing viewer key ${key} in ${lang}`,
			);
		}
	}

	const rootPkg = JSON.parse(
		fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
	);
	const viewerPkg = JSON.parse(
		fs.readFileSync(path.join(repoRoot, 'src/client-viewer/package.json'), 'utf8'),
	);
	for (const removed of [
		'@blueprintjs/core',
		'@blueprintjs/select',
		'@material-ui/core',
		'react-flexbox-grid',
		'react-toast-notifications',
		'react-spinners',
		'react-player',
		'simple-peer',
	]) {
		assert.equal(rootPkg.dependencies?.[removed], undefined);
		assert.equal(viewerPkg.dependencies?.[removed], undefined);
	}
	assert.equal(rootPkg.devDependencies?.['@types/simple-peer'], undefined);

	const helperHtml = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/peerConnectionHelperRendererWindowIndex.html'),
		'utf8',
	);
	assert.equal(helperHtml.includes('simplepeer.min.js'), false);

	const helperService = fs.readFileSync(
		path.join(repoRoot, 'src/features/PeerConnectionHelperRendererService/index.ts'),
		'utf8',
	);
	assert.ok(
		helperService.includes('backgroundThrottling: false'),
		'Helper BrowserWindow must disable backgroundThrottling for uninterrupted production streaming',
	);
});

test('built client viewer CSS contains zero unsupported Safari 12-15 selectors/functions (@container, color-mix, :has)', () => {
	const cssDir = path.join(repoRoot, 'out/client-viewer/assets');
	const cssFile = fs.readdirSync(cssDir).find((f) => f.endsWith('.css'));
	assert.ok(cssFile, 'Expected compiled client-viewer CSS asset');
	const css = fs.readFileSync(path.join(cssDir, cssFile), 'utf8');
	assert.equal(css.includes('@container'), false);
	assert.equal(css.includes('color-mix('), false);
	assert.equal(css.includes(':has('), false);
	assert.ok(
		css.includes('.vw-compat-image-surface'),
		'Built client viewer CSS must style the compatible image fallback surface',
	);
});

test('host PeerConnection uses native WebRTCPeer, serializes signaling, and forwards late trickle ICE once callPeer() has started', () => {
	const handleCreatePeerSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/renderer/src/features/PeerConnection/handleCreatePeer.ts',
		),
		'utf8',
	);
	assert.ok(handleCreatePeerSrc.includes('new WebRTCPeer('));
	assert.equal(handleCreatePeerSrc.includes('SimplePeer'), false);
	assert.ok(
		handleCreatePeerSrc.includes('if (peerConnection.isCallStarted)'),
		'Expected live trickle ICE forwarding when isCallStarted is true',
	);
	const peerIndexSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/features/PeerConnection/index.ts'),
		'utf8',
	);
	assert.ok(
		peerIndexSrc.includes('signalsDataToCallUser.splice(0)'),
		'Expected callPeer() to drain queued signals cleanly',
	);
	assert.ok(
		peerIndexSrc.includes('this.sendQueue'),
		'Host PeerConnection must serialize outgoing encrypted socket messages',
	);
});

test('VideoJSPlayer syncs live rendered video tech element (tech_.el_) and PlayerView mounts universal black-screen watchdog + compatible image surface', () => {
	const videoJsSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/components/VideoJSPlayer/index.tsx',
		),
		'utf8',
	);
	assert.ok(videoJsSrc.includes('player?.tech_?.el_'));
	assert.ok(videoJsSrc.includes('onVideoElementChange'));

	const playerViewSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/containers/PlayerView/index.tsx',
		),
		'utf8',
	);
	assert.ok(playerViewSrc.includes('observeVideoForBlackScreen'));
	assert.ok(playerViewSrc.includes('vw-compat-image-surface'));
	assert.ok(playerViewSrc.includes('requestCodecFallback'));
	assert.ok(playerViewSrc.includes('requestCompatibleImageFallback'));
});

test('PrivacyConsentDialog places smaller Deny link button below full-width Allow button', () => {
	const consentSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/components/PrivacyConsentDialog/index.tsx',
		),
		'utf8',
	);
	const allowIdx = consentSrc.indexOf('allow-analytics-button');
	const denyIdx = consentSrc.indexOf('disagree-analytics-button');
	assert.ok(allowIdx > 0 && denyIdx > allowIdx, 'Deny button must appear after Allow button');
	assert.ok(
		consentSrc.includes('vw-deny-link'),
		'Deny button must use smaller link-button style class',
	);
});

test('windowAppGrouping extracts app names, coalesces shared OS app icons, and counts filter chips', () => {
	assert.equal(
		extractAppNameFromWindowTitle('HomePage.tsx - deskreen - Visual Studio Code'),
		'Visual Studio Code',
	);
	assert.equal(
		extractAppNameFromWindowTitle('Docs — Mozilla Firefox'),
		'Mozilla Firefox',
	);
	assert.equal(extractAppNameFromWindowTitle('Spotify'), 'Spotify');

	const chromeIcon = 'data:image/png;base64,CHROMEICON';
	const codeIcon = 'data:image/png;base64,CODEICON';
	const { windows, apps } = groupWindowsByApp([
		{ id: 'w1', name: 'GitHub - Google Chrome', thumbnail: '', appIcon: chromeIcon },
		{ id: 'w2', name: 'YouTube - Google Chrome', thumbnail: '', appIcon: chromeIcon },
		{ id: 'w3', name: 'index.ts - Visual Studio Code', thumbnail: '', appIcon: codeIcon },
		{ id: 'w4', name: 'Spotify', thumbnail: '', appIcon: '' },
	]);

	assert.equal(windows.length, 4);
	assert.deepEqual(
		apps.map((a) => [a.appName, a.count]),
		[
			['Google Chrome', 2],
			['Spotify', 1],
			['Visual Studio Code', 1],
		],
	);
});

test('Select Screen panel renders inline inside main area (never under sidebar) with Pro app filter chips', () => {
	const overlaySrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/renderer/src/components/StepsOfStepper/ChooseAppOrScreenOverlay/ChooseAppOrScreenOverlay.tsx',
		),
		'utf8',
	);
	assert.ok(
		overlaySrc.includes('ce-picker-panel'),
		'Picker must render inline via ce-picker-panel',
	);
	assert.equal(
		overlaySrc.includes('ce-dialog-backdrop'),
		false,
		'Picker must not use a fixed backdrop trapped under the sidebar',
	);
	assert.ok(
		overlaySrc.includes('dk-chips'),
		'Window picker must render Pro app filter chips',
	);
	assert.ok(
		overlaySrc.includes('groupWindowsByApp'),
		'Window picker must group windows by app',
	);

	for (const rel of [
		'src/renderer/src/components/StepsOfStepper/ScanQRStep.tsx',
		'src/renderer/src/views/ConnectedDevicesView.tsx',
		'src/renderer/src/components/AllowConnectionForDeviceAlert.tsx',
	]) {
		const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
		assert.ok(
			src.includes('createPortal'),
			`${rel} should portal modal dialogs to document.body`,
		);
	}
});

test('Buttons keep explicit vertical and horizontal padding and Teams upsell step tiles stay centered', () => {
	const buttonCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/button.css'),
		'utf8',
	);
	assert.ok(
		/\.dk-button\s*\{[^}]*min-height:\s*40px;[^}]*padding:\s*10px 18px;/s.test(
			buttonCss,
		),
		'.dk-button must define explicit vertical and horizontal padding around text',
	);
	assert.ok(
		/\.dk-button--sm\s*\{[^}]*padding:\s*7px 14px;/s.test(buttonCss),
		'.dk-button--sm must define explicit vertical and horizontal padding',
	);
	assert.ok(
		/\.dk-button--lg\s*\{[^}]*padding:\s*12px 22px;/s.test(buttonCss),
		'.dk-button--lg must define explicit vertical and horizontal padding',
	);

	const editionCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/edition.css'),
		'utf8',
	);
	assert.equal(
		/\.edition-steps\s+span\s*\{/.test(editionCss),
		false,
		'.edition-steps span must not clobber display:grid on .edition-tile icons',
	);
	assert.ok(
		/\.edition-steps\s+\.edition-tile\s*\{[^}]*display:\s*grid;[^}]*place-items:\s*center;/s.test(
			editionCss,
		),
		'.edition-steps .edition-tile must stay centered via grid place-items: center',
	);
	assert.ok(
		/\.edition-steps\s+div\s*>\s*span\s*\{/.test(editionCss),
		'.edition-steps body text must scope display:block to div > span',
	);
});

test('Settings Plans view includes all four tariff cards plus the Custom tariff card in dark and light themes', () => {
	const settingsSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/views/SettingsView.tsx'),
		'utf8',
	);
	for (const requiredId of [
		'id="plan-community"',
		'id="plan-pro"',
		'id="plan-teams"',
		'id="plan-conference"',
		'id="plan-custom"',
		'id="plan-contact"',
	]) {
		assert.ok(
			settingsSrc.includes(requiredId),
			`SettingsView Plans tab must render ${requiredId}`,
		);
	}
	assert.ok(
		settingsSrc.includes('https://deskreen.com/get-in-touch'),
		'Custom tariff card contact CTA must open https://deskreen.com/get-in-touch',
	);
	assert.ok(
		settingsSrc.includes('ce-settings-panel--wide'),
		'SettingsView Plans tab must use the wide container for 4 plan cards + Custom card',
	);

	const editionCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/edition.css'),
		'utf8',
	);
	assert.ok(
		editionCss.includes('.edition-custom {'),
		'edition.css must style .edition-custom for dark theme',
	);
	assert.ok(
		editionCss.includes(":root[data-theme='light'] .edition-custom {"),
		'edition.css must style .edition-custom for light theme (nothing dark in light theme)',
	);
});

test('Settings General includes Reset app settings & restart with confirm modal and clean fresh-start IPC reset', () => {
	const settingsSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/views/SettingsView.tsx'),
		'utf8',
	);
	assert.ok(
		settingsSrc.includes('id="desktop-reset-app-data"'),
		'Settings General must include the Reset app settings & restart button',
	);
	assert.ok(
		settingsSrc.includes('id="confirm-reset-app-data"'),
		'Settings General must render the confirmation modal with confirm button',
	);
	assert.ok(
		settingsSrc.includes('createPortal('),
		'Reset confirm modal must be portaled to document.body',
	);
	assert.ok(
		settingsSrc.includes('localStorage.clear()'),
		'Reset confirm flow must clear renderer localStorage',
	);
	assert.ok(
		settingsSrc.includes('IpcEvents.ResetAppSettingsAndRestart'),
		'Reset confirm flow must invoke ResetAppSettingsAndRestart IPC',
	);

	const ipcSrc = fs.readFileSync(
		path.join(repoRoot, 'src/main/helpers/ipcMainHandlers.ts'),
		'utf8',
	);
	assert.ok(
		ipcSrc.includes('ipcMain.handle(IpcEvents.ResetAppSettingsAndRestart'),
		'Main process must register ResetAppSettingsAndRestart handler',
	);
	assert.ok(
		ipcSrc.includes('clearStorageData('),
		'Reset handler must clear Chromium session storage',
	);
	assert.ok(
		ipcSrc.includes('store.clear()'),
		'Reset handler must clear persistent Electron store so first-start Hello screen shows on relaunch',
	);
	assert.ok(
		ipcSrc.includes('app.releaseSingleInstanceLock()'),
		'Reset handler must release single-instance lock before relaunching',
	);
	assert.ok(
		ipcSrc.includes('app.relaunch()'),
		'Reset handler must relaunch app fresh',
	);
});

test('scaleTextCss rewrites pixel text tokens and sizes to follow --text-scale while keeping uppercase PX fixed', () => {
	const input = [
		':root { --fs-body: 15px; --fs-display: 37px; }',
		'.look-preview__text b { font-size: 15px; }',
		'.look-letter { font-size: 13PX; }',
		'.dk-title { font-size: calc(34px * var(--text-scale-title, 1)); }',
	].join('\n');
	const out = scaleTextCss(input);
	assert.ok(out.includes('--fs-body: calc(15px * var(--text-scale, 1));'));
	assert.ok(
		out.includes('--fs-display: calc(37px * var(--text-scale-title, 1));'),
	);
	assert.ok(out.includes('font-size: calc(15px * var(--text-scale, 1));'));
	assert.ok(
		out.includes('.look-letter { font-size: 13PX; }'),
		'Uppercase PX must stay fixed for sample slider letters',
	);
	assert.equal(scaleTextCss(out), out);
});

test('Built renderer CSS scales text via --text-scale and Appearance tab includes Text size, Text thickness, Interface size, and Zoom IPC', () => {
	const cssDir = path.join(repoRoot, 'out/renderer/assets');
	const cssFile = fs.readdirSync(cssDir).find((f) => f.endsWith('.css'));
	assert.ok(cssFile, 'Expected compiled renderer CSS asset');
	const builtCss = fs.readFileSync(path.join(cssDir, cssFile), 'utf8');
	assert.ok(
		/--fs-body:\s*calc\(15px\s*\*\s*var\(--text-scale,\s*1\)\)/.test(builtCss),
		'Built renderer CSS must scale --fs-body via --text-scale',
	);
	assert.ok(
		/--fs-display:\s*calc\(37px\s*\*\s*var\(--text-scale-title,\s*1\)\)/.test(
			builtCss,
		),
		'Built renderer CSS must scale --fs-display via --text-scale-title',
	);

	const settingsSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/views/SettingsView.tsx'),
		'utf8',
	);
	for (const needle of [
		'id="desktop-text-size"',
		'id="desktop-interface-size"',
		'id="look-reset-button"',
		'look-preview',
		'look-weights',
		'look-note',
	]) {
		assert.ok(
			settingsSrc.includes(needle),
			`Appearance tab must render ${needle}`,
		);
	}

	const ipcSrc = fs.readFileSync(
		path.join(repoRoot, 'src/main/helpers/ipcMainHandlers.ts'),
		'utf8',
	);
	assert.ok(
		ipcSrc.includes('ipcMain.handle(IpcEvents.SetInterfaceZoom'),
		'Main process must handle SetInterfaceZoom IPC',
	);
	assert.ok(
		ipcSrc.includes('setZoomFactor(clamped)'),
		'SetInterfaceZoom must apply clamped Electron webContents.setZoomFactor',
	);
});
