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
			(specifier.startsWith('./') ||
				specifier.startsWith('../') ||
				specifier === '..') &&
			!/\.[a-z0-9]+$/i.test(specifier) &&
			context.parentURL?.startsWith('file:')
		) {
			const parentDir = path.dirname(fileURLToPath(context.parentURL));
			for (const suffix of ['.ts', '/index.ts']) {
				const tsCandidate = path.resolve(parentDir, specifier + suffix);
				if (!fs.existsSync(tsCandidate)) continue;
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
const { getViewerDeviceKind } = await import(
	'../src/client-viewer/src/ui/deviceKind.ts'
);
const { lobbyPage } = await import(
	'../src/client-viewer/src/containers/ConnectionPrompts/lobbyPage.ts'
);
const { ErrorMessage } = await import(
	'../src/client-viewer/src/components/ErrorDialog/ErrorMessageEnum.ts'
);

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

test('videoDeviceCompatibility prefers baseline H.264 on iPadOS 17 / CriOS and auto on modern desktops', () => {
	const ipad17DesktopUA = {
		userAgent:
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
		platform: 'MacIntel',
		maxTouchPoints: 5,
	};
	assert.equal(isIPadDevice(ipad17DesktopUA), true);
	assert.equal(isIOSDevice(ipad17DesktopUA), true);
	assert.equal(isLegacyIOSOrIPadOS(ipad17DesktopUA), true);
	assert.equal(getInitialVideoCodecMode(ipad17DesktopUA), 'h264-baseline');
	assert.equal(getFallbackVideoCodecMode('vp8-compat'), 'h264-baseline');
	assert.equal(prefersNativeVideoPlayer(ipad17DesktopUA), true);
	assert.equal(shouldProbeBlackVideoPixels(ipad17DesktopUA), true);
	assert.equal(getRecommendedMaxVideoBitrateKbps(ipad17DesktopUA), 8000);

	const ipadChromeUA = {
		userAgent:
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
		platform: 'MacIntel',
		maxTouchPoints: 5,
	};
	assert.equal(isIPadDevice(ipadChromeUA), true);
	assert.equal(isLegacyIOSOrIPadOS(ipadChromeUA), true);
	assert.equal(getInitialVideoCodecMode(ipadChromeUA), 'h264-baseline');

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

test('A pending native frame stays stalled across gaps in the inbound bitrate', () => {
	const tracker = new BlackScreenEscalationTracker();
	const sample = (now, receivingBytes, frameAdvanced = false) =>
		tracker.check({
			now,
			active: true,
			visibleFrameReady: true,
			frameAdvanced,
			receivingBytes,
		});
	assert.equal(sample(0, true, true), 'none');
	assert.equal(sample(10_000, false), 'none'); // static desktop
	assert.equal(sample(11_000, true), 'none');
	assert.equal(sample(13_500, false), 'keyframe');
	assert.equal(sample(16_000, false), 'codec-fallback');
	assert.equal(sample(16_200, true, true), 'none');
	assert.equal(sample(45_000, false), 'none');
});

function installBrowserGlobals(t, values) {
	for (const [name, value] of Object.entries(values)) {
		const original = Object.getOwnPropertyDescriptor(globalThis, name);
		Object.defineProperty(globalThis, name, { value, configurable: true });
		t.after(() => {
			if (original) Object.defineProperty(globalThis, name, original);
			else delete globalThis[name];
		});
	}
}

const drain = () => new Promise((resolve) => setImmediate(resolve));
const noop = () => undefined;

test('iPadOS 17 recovers from an open but stalled channel after 15s and keeps socket playback across pause and fullscreen', async (t) => {
	const { default: Viewer } = await import(
		'../src/client-viewer/src/features/PeerConnection/index.ts'
	);
	const { default: Receiver } = await import(
		'../src/client-viewer/src/features/PeerConnection/CompatibleFrameReceiver.ts'
	);
	const messages = [],
		acks = [],
		surfaces = [];
	const channel = Object.assign(new EventTarget(), { readyState: 'open' });
	installBrowserGlobals(t, {
		navigator: {
			userAgent: 'Macintosh Version/17.6 Safari/605.1',
			platform: 'MacIntel',
			maxTouchPoints: 5,
		},
		window: { innerWidth: 1024, innerHeight: 768, devicePixelRatio: 2 },
		document: {
			hidden: false,
			createElement: () => ({
				replaceChildren(img) {
					this.image = img;
				},
				remove: noop,
			}),
		},
		Image: class {
			set src(url) {
				this.url = url;
				queueMicrotask(() => this.onload?.());
			}
			get src() {
				return this.url;
			}
		},
	});
	t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'] });
	const viewer = Object.assign(Object.create(Viewer.prototype), {
		socket: {
			connected: true,
			emit: (type, { frameId }) => acks.push([type, frameId]),
		},
		peer: { signal: noop, destroy: noop, removeAllListeners: noop },
		user: { username: 'ipad' },
		partner: { username: 'host' },
		sendEncryptedMessage: (message) => messages.push(message),
		videoAutoQualityOptimizer: { stop: noop },
		UIHandler: { setIsErrorDialogOpen: noop },
		setUrlCallback: (surface) => surfaces.push(surface),
		startupTimer: null,
	});
	t.after(() => viewer.stopStream());
	viewer.handleHostSignal('offer');
	viewer.handleCompatFrameChannel(channel);
	assert.equal(
		messages.length,
		0,
		'a working native video track takes priority',
	);
	viewer.requestCompatibleImageFallback();
	assert.ok(viewer.compatibleFrameReceiver instanceof Receiver);
	assert.equal(messages[0].type, 'START_COMPATIBLE_FRAMES');
	assert.equal(messages[0].payload.preferSocket, false);
	assert.equal(messages[0].payload.fps, 30);
	assert.equal(messages[0].payload.maxWidth, 1920);
	assert.ok(messages[0].payload.jpegQuality >= 0.85);
	const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
	const deliver = (id) =>
		channel.dispatchEvent(
			new MessageEvent('message', {
				data: encodeCompatibleFrameChunks(bytes, id, 1280, 720)[0],
			}),
		);
	for (let i = 1; i <= 15; i++) {
		t.mock.timers.tick(1000);
		deliver(i);
		await drain();
	}
	assert.equal(surfaces.length, 1);
	const firstImage = surfaces[0].image;
	t.mock.timers.tick(2500);
	assert.equal(messages.at(-1).type, 'REFRESH_COMPATIBLE_FRAMES');
	t.mock.timers.tick(2500);
	assert.equal(messages.at(-1).type, 'START_COMPATIBLE_FRAMES');
	assert.equal(messages.at(-1).payload.preferSocket, true);
	viewer.handleSocketCompatFrame({ frameId: 20, data: bytes.buffer });
	await drain();
	assert.notEqual(surfaces[0].image, firstImage);
	const current = surfaces[0].image;
	deliver(16);
	await drain();
	assert.equal(
		surfaces[0].image,
		current,
		'stale data channel must be detached',
	);
	viewer.setCompatibleImagePaused(true);
	const before = messages.length;
	viewer.handleSocketCompatFrame({ frameId: 21, data: bytes.buffer });
	await drain();
	t.mock.timers.tick(15_000);
	assert.equal(messages.length, before);
	assert.equal(surfaces[0].image, current);
	viewer.setCompatibleImagePaused(false);
	viewer.recoverPlayback();
	assert.notEqual(surfaces[0].image, current);
	assert.equal(messages.at(-1).payload.preferSocket, true);
	assert.deepEqual(acks, [
		['COMPAT_FRAME_ACK', 20],
		['COMPAT_FRAME_ACK', 21],
	]);
	document.hidden = true;
	t.mock.timers.tick(15_000);
	assert.equal(messages.length, before + 2);
	viewer.stopStream();
	viewer.handleSocketCompatFrame({ frameId: 22, data: bytes.buffer });
	t.mock.timers.tick(15_000);
	assert.equal(messages.at(-1).type, 'STOP_COMPATIBLE_FRAMES');
	assert.equal(surfaces.at(-1), null);
});

test('Desktop and window capture preserve the selected source and a failed window never retries as screen', async (t) => {
	const { default: capture } = await import(
		'../src/renderer/src/features/PeerConnection/getDesktopSourceStreamBySourceID.ts'
	);
	const calls = [];
	installBrowserGlobals(t, {
		navigator: {
			mediaDevices: {
				getUserMedia: async ({ video }) => {
					calls.push(video.mandatory);
					if (video.mandatory.chromeMediaSourceId === 'window:9:0')
						throw new Error('window closed');
					return video.mandatory;
				},
			},
		},
	});
	const options = [0.5, 1, 15, 30, { maxWidth: 1920, maxHeight: 1080 }];
	const screen = await capture('screen:0:0', 2560, 1440, ...options);
	const window = await capture('window:8:0', undefined, undefined, ...options);
	for (const request of [screen, window]) {
		assert.equal(request.chromeMediaSource, 'desktop');
		assert.equal(request.maxWidth, 1920);
		assert.equal(request.maxHeight, 1080);
		assert.equal(request.maxFrameRate, 30);
	}
	assert.equal(screen.chromeMediaSourceId, 'screen:0:0');
	assert.equal(window.chromeMediaSourceId, 'window:8:0');
	assert.equal(window.minWidth, undefined);
	await assert.rejects(
		capture('window:9:0', undefined, undefined, ...options),
		/window closed/,
	);
	assert.equal(calls.length, 3);
});

test('Socket AVC uses bounded encoding, initializes on window resize and sends a fresh keyframe on recovery', async (t) => {
	const { default: Encoder } = await import(
		'../src/renderer/src/features/PeerConnection/SocketH264Encoder.ts'
	);
	const keyFrames = [],
		fragments = [],
		encoders = [];
	let released = 0,
		failed = false;
	installBrowserGlobals(t, {
		VideoFrame: class {
			constructor(_, init) {
				this.timestamp = init.timestamp;
			}
			close() {
				released++;
			}
		},
		VideoEncoder: class {
			encodeQueueSize = 0;
			constructor({ output }) {
				this.output = output;
				encoders.push(this);
			}
			configure(config) {
				this.config = config;
				this.first = true;
			}
			encode(frame, { keyFrame }) {
				keyFrames.push(keyFrame);
				this.output(
					{
						timestamp: frame.timestamp,
						type: keyFrame ? 'key' : 'delta',
						byteLength: 5,
						copyTo: (dst) => dst.set([0, 0, 0, 1, keyFrame ? 0x65 : 0x41]),
					},
					this.first
						? { decoderConfig: { description: Uint8Array.of(1, 66, 224, 40) } }
						: {},
				);
				this.first = false;
			}
			close() {
				this.state = 'closed';
			}
		},
	});
	const encoder = new Encoder(
		(data) => fragments.push(Buffer.from(data)),
		() => {
			failed = true;
		},
	);
	const canvas = { width: 1920, height: 1080 };
	encoder.encode(canvas);
	assert.equal(encoders[0].config.avc.format, 'avc');
	assert.equal(encoders[0].config.framerate, 30);
	assert.equal(encoders[0].config.bitrate, 8_000_000);
	encoder.encode(canvas);
	encoders[0].encodeQueueSize = 2;
	encoder.requestKey();
	encoder.encode(canvas);
	assert.equal(fragments.length, 2);
	encoders[0].encodeQueueSize = 0;
	encoder.encode(canvas);
	encoder.encode({ width: 960, height: 540 });
	assert.equal(encoders[0].state, 'closed');
	encoder.close();
	encoders[1].output({});
	assert.equal(failed, false);
	assert.equal(released, 4);
	assert.deepEqual(keyFrames, [true, false, true, true]);
	const boxes = fragments.map((bytes) => {
		const names = [];
		for (let offset = 0; offset < bytes.length; ) {
			const size = bytes.readUInt32BE(offset);
			assert.ok(size >= 8 && offset + size <= bytes.length);
			names.push(bytes.toString('ascii', offset + 4, offset + 8));
			offset += size;
		}
		return names.join(' ');
	});
	assert.deepEqual(boxes, [
		'ftyp moov moof mdat',
		'moof mdat',
		'moof mdat',
		'ftyp moov moof mdat',
	]);
});

test('ManagedMediaSource appends in order, resumes near live and falls back once on a decoder error', async (t) => {
	const { default: Receiver } = await import(
		'../src/client-viewer/src/features/PeerConnection/CompatibleFrameReceiver.ts'
	);
	const { canPlaySocketVideo } = await import(
		'../src/client-viewer/src/features/PeerConnection/SocketVideoPlayer.ts'
	);
	const acks = [],
		writes = [];
	let source,
		failures = 0,
		revoked = false;
	const video = {
		buffered: { length: 1, end: () => 6 },
		currentTime: 0,
		play() {
			this.paused = false;
			return Promise.resolve();
		},
		pause() {
			this.paused = true;
		},
		setAttribute: noop,
		removeAttribute: noop,
		remove: noop,
		load: noop,
	};
	const buffer = {
		buffered: { length: 0 },
		appendBuffer(bytes) {
			this.updating = true;
			writes.push(bytes[0]);
		},
		finish() {
			this.updating = false;
			this.onupdateend();
		},
	};
	installBrowserGlobals(t, {
		MediaSource: undefined,
		ManagedMediaSource: class extends EventTarget {
			static isTypeSupported(mime) {
				return mime.includes('avc1.42E028');
			}
			addSourceBuffer() {
				return buffer;
			}
		},
		URL: {
			createObjectURL(value) {
				source = value;
				return 'blob:movie';
			},
			revokeObjectURL() {
				revoked = true;
			},
		},
		document: {
			createElement: (tag) =>
				tag === 'video' ? video : { replaceChildren: noop, remove: noop },
		},
	});
	assert.equal(canPlaySocketVideo(), true);
	const receiver = new Receiver({
		onSurfaceReady: noop,
		onSocketFrameAck: (id) => acks.push(id),
		onVideoFailed: () => {
			failures++;
		},
	});
	t.after(() => receiver.dispose());
	const send = (frameId) =>
		receiver.receiveSocketFrame({
			frameId,
			format: 'h264',
			data: Uint8Array.of(frameId).buffer,
		});
	send(1);
	send(2);
	assert.deepEqual(writes, []);
	source.dispatchEvent(new Event('sourceopen'));
	assert.deepEqual(writes, [1]);
	assert.deepEqual(acks, []);
	receiver.setPaused(true);
	buffer.finish();
	assert.deepEqual(writes, [1, 2]);
	assert.deepEqual(acks, [1]);
	buffer.finish();
	assert.equal(video.paused, true);
	receiver.setPaused(false);
	assert.equal(video.currentTime, 5.9);
	assert.equal(video.paused, false);
	assert.deepEqual(acks, [1, 2]);
	video.onerror();
	send(3);
	assert.equal(failures, 1);
	assert.equal(revoked, true);
	assert.deepEqual(writes, [1, 2]);
});

test('JPEG sender pipelines slow ACKs and keeps the selected resolution under pressure and after lost ACKs', async (t) => {
	const { default: Sender } = await import(
		'../src/renderer/src/features/PeerConnection/CompatibleFrameSender.ts'
	);
	const sent = [];
	const video = {
		style: {},
		readyState: 2,
		videoWidth: 1280,
		videoHeight: 720,
		play: async () => undefined,
		pause: noop,
		remove: noop,
	};
	installBrowserGlobals(t, {
		document: {
			createElement: (tag) =>
				tag === 'video'
					? video
					: {
							getContext: () => ({ drawImage: noop }),
							toBlob: (cb) => cb(new Blob([new Uint8Array(100)])),
						},
		},
	});
	t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'] });
	const sender = new Sender();
	t.after(() => sender.dispose());
	sender.attachSocket({
		connected: true,
		emit: (event, payload) => sent.push(payload),
	});
	const stream = { getVideoTracks: () => [{ id: 'capture' }] };
	sender.start(stream, { fps: 60, maxWidth: 1280, preferSocket: true });
	await drain();
	const tick = async () => {
		t.mock.timers.tick(33);
		await drain();
	};
	for (let i = 0; i < 10; i++) await tick();
	assert.deepEqual(
		sent.map((f) => f.frameId),
		[1, 2, 3, 4],
	);
	sender.ackSocketFrame(3);
	await tick();
	sender.ackSocketFrame(3);
	await tick();
	assert.equal(sent.length, 5);
	for (let i = 0; i < 30; i++) await tick();
	assert.ok(sent.length > 5 && sent.length <= 9);
	assert.ok(sent.every((frame) => frame.width === 1280));
	for (const frame of sent) sender.ackSocketFrame(frame.frameId);
	for (let i = 0; i < 420; i++) {
		await tick();
		sender.ackSocketFrame(sent.at(-1).frameId);
	}
	assert.equal(sent.at(-1).width, 1280);
	sender.stop();
	const count = sent.length;
	sender.refresh(stream);
	await tick();
	assert.equal(sent.length, count);
});

test('A slow image decoder drops queued frames, releases their slots and displays the newest frame', async (t) => {
	const { default: Receiver } = await import(
		'../src/client-viewer/src/features/PeerConnection/CompatibleFrameReceiver.ts'
	);
	const images = [],
		acks = [];
	let displayed;
	installBrowserGlobals(t, {
		document: {
			createElement: () => ({
				replaceChildren(img) {
					displayed = img;
				},
				remove: noop,
			}),
		},
		Image: class {
			constructor() {
				images.push(this);
			}
		},
	});
	const receiver = new Receiver({
		onSurfaceReady: noop,
		onSocketFrameAck: (id) => acks.push(id),
	});
	t.after(() => receiver.dispose());
	const first = new Blob([new Uint8Array([1])]);
	first.arrayBuffer = () =>
		assert.fail('whole JPEG Blobs should not be read back');
	receiver.receiveSocketFrame({ frameId: 1, data: first });
	for (const frameId of [2, 3, 4]) {
		receiver.receiveSocketFrame({ frameId, data: new Uint8Array([frameId]) });
	}
	assert.equal(images.length, 1);
	assert.deepEqual(acks, [2, 3]);
	images[0].onload();
	await drain();
	assert.equal(images.length, 2);
	assert.equal(displayed, images[0]);
	images[1].onload();
	await drain();
	assert.equal(displayed, images[1]);
	assert.deepEqual(acks, [2, 3, 1, 4]);
});

test('Legacy WebKit reads Blob chunks with FileReader when arrayBuffer is absent', async (t) => {
	class OldBlob {}
	installBrowserGlobals(t, {
		Blob: OldBlob,
		FileReader: class {
			readAsArrayBuffer(blob) {
				assert.ok(blob instanceof OldBlob);
				this.result = new Uint8Array([3, 4]).buffer;
				this.onload();
			}
		},
	});
	installLegacyPolyfills();
	assert.deepEqual(
		new Uint8Array(await new OldBlob().arrayBuffer()),
		new Uint8Array([3, 4]),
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
		path.join(
			repoRoot,
			'src/client-viewer/src/features/PeerConnection/index.ts',
		),
		'utf8',
	);
	assert.ok(viewerPeerSrc.includes("'START_COMPATIBLE_FRAMES'"));
	assert.ok(viewerPeerSrc.includes('COMPAT_FRAME_ACK'));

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
	assert.ok(
		hostMsgSrc.includes("message.type === 'REFRESH_COMPATIBLE_FRAMES'"),
	);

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
		path.join(
			repoRoot,
			'src/client-viewer/src/containers/PlayerView/index.tsx',
		),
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
		let captureStopped = false;
		const hostTrack = {
			kind: 'video',
			id: 'v1',
			contentHint: '',
			stop() {
				captureStopped = true;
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
		hostPeer.setVideoSending(false);
		assert.equal(appliedEncodings.active, false);
		hostPeer.setVideoSending(true);
		assert.equal(appliedEncodings.active, true);
		hostPeer.destroy();
		assert.equal(
			captureStopped,
			false,
			'Socket fallback still owns the live capture after ICE closes',
		);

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
				candidate: {
					candidate: 'candidate:1 1 UDP 1 192.168.1.5 5000 typ host',
				},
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
		assert.equal(
			offeredPts?.[0],
			'102',
			'VP8 must be prioritized on remote offer',
		);
		assert.equal(emittedSignals.length, 1);
		assert.equal(emittedSignals[0].type, 'answer');
		assert.equal(
			addedCandidates.length,
			1,
			'Queued ICE candidate must flush after offer',
		);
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
			assert.fail(
				'attachVideoSource must not race a duplicate video.play() call',
			);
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
		'en',
		'da',
		'de',
		'es',
		'fi',
		'fr',
		'it',
		'ja',
		'ko',
		'nl',
		'ru',
		'sv',
		'ua',
		'zh_CN',
		'zh_TW',
	];

	const hostEn = JSON.parse(
		fs.readFileSync(
			path.join(repoRoot, 'src/common/locales/en/translation.json'),
			'utf8',
		),
	);
	const viewerEn = JSON.parse(
		fs.readFileSync(
			path.join(
				repoRoot,
				'src/client-viewer/public/locales/en/translation.json',
			),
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
		fs.readFileSync(
			path.join(repoRoot, 'src/client-viewer/package.json'),
			'utf8',
		),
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
		path.join(
			repoRoot,
			'src/renderer/peerConnectionHelperRendererWindowIndex.html',
		),
		'utf8',
	);
	assert.equal(helperHtml.includes('simplepeer.min.js'), false);

	const helperService = fs.readFileSync(
		path.join(
			repoRoot,
			'src/features/PeerConnectionHelperRendererService/index.ts',
		),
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
	assert.ok(
		allowIdx > 0 && denyIdx > allowIdx,
		'Deny button must appear after Allow button',
	);
	assert.ok(
		consentSrc.includes('vw-deny-link'),
		'Deny button must use smaller link-button style class',
	);
});

test('windowAppGrouping extracts app names, coalesces shared OS app icons, and counts filter chips', () => {
	assert.equal(
		extractAppNameFromWindowTitle(
			'HomePage.tsx - deskreen - Visual Studio Code',
		),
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
		{
			id: 'w1',
			name: 'GitHub - Google Chrome',
			thumbnail: '',
			appIcon: chromeIcon,
		},
		{
			id: 'w2',
			name: 'YouTube - Google Chrome',
			thumbnail: '',
			appIcon: chromeIcon,
		},
		{
			id: 'w3',
			name: 'index.ts - Visual Studio Code',
			thumbnail: '',
			appIcon: codeIcon,
		},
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

test('Full-window dialogs share one keyboard-accessible device and notification header', () => {
	const read = (file) =>
		fs.readFileSync(path.join(repoRoot, 'src/renderer/src', file), 'utf8');
	const home = read('containers/HomePage.tsx');
	const dialog = read('ui/AppDialog.tsx');
	for (const file of [
		'components/StepsOfStepper/ScanQRStep.tsx',
		'components/FirstStartDialog.tsx',
		'components/HelpSupportDialog.tsx',
		'components/NoWifiDialog.tsx',
		'components/AllowConnectionForDeviceAlert.tsx',
		'components/ScreenRecordingPermissionModal.tsx',
		'views/ConnectedDevicesView.tsx',
		'views/SettingsView.tsx',
	]) {
		assert.match(read(file), /<AppDialog\b/, file);
	}
	assert.match(dialog, /dialog\.showModal\(\)/);
	assert.match(dialog, /dialog\.close\(\)/);
	assert.match(home, /createPortal\(headerActions, dialog\)/);
	const controls = home.slice(home.indexOf('const headerActions ='), home.indexOf('const app ='));
	assert.match(controls, /<button[^>]+id="top-panel-connected-devices-list-button"/);
	assert.match(controls, /<button[^>]+aria-controls=\{isBellOpen/);
	assert.doesNotMatch(controls, /tabIndex=\{-1\}/);
	assert.match(read('styles/edition.css'), /\.ce-dialog-backdrop > \.dk-header__actions/);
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

test('getViewerDeviceKind detects real phone, tablet, and laptop devices independently of viewport width', (t) => {
	installBrowserGlobals(t, {
		window: { innerWidth: 400, innerHeight: 700 },
	});

	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
			platform: 'iPhone',
			maxTouchPoints: 5,
		}),
		'phone',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
			platform: 'Linux armv8l',
			maxTouchPoints: 5,
		}),
		'phone',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1',
			platform: 'iPad',
			maxTouchPoints: 5,
		}),
		'tablet',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
			platform: 'MacIntel',
			maxTouchPoints: 5,
		}),
		'tablet',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
			platform: 'MacIntel',
			maxTouchPoints: 5,
		}),
		'tablet',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
			platform: 'Linux armv8l',
			maxTouchPoints: 5,
		}),
		'tablet',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
			platform: 'Win32',
			maxTouchPoints: 0,
		}),
		'laptop',
		'Narrow desktop browser window must still report laptop, not phone',
	);
	assert.equal(
		getViewerDeviceKind({
			userAgent:
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
			platform: 'MacIntel',
			maxTouchPoints: 0,
		}),
		'laptop',
	);
});

test('lobbyPage maps waiting-for-connection steps and connection-interrupted states like Deskreen Pro viewer', () => {
	assert.equal(lobbyPage({ problem: null, step: 1, isReached: false }), 'open');
	assert.equal(lobbyPage({ problem: null, step: 1, isReached: true }), 'ask');
	assert.equal(lobbyPage({ problem: null, step: 2, isReached: true }), 'ok');
	assert.equal(lobbyPage({ problem: null, step: 3, isReached: true }), 'pick');

	assert.equal(
		lobbyPage({
			problem: ErrorMessage.DISCONNECTED,
			step: 3,
			isReached: true,
		}),
		'ended',
	);
	assert.equal(
		lobbyPage({
			problem: ErrorMessage.DENY_TO_CONNECT,
			step: 1,
			isReached: true,
		}),
		'denied',
	);
	assert.equal(
		lobbyPage({
			problem: ErrorMessage.NOT_ALLOWED,
			step: 1,
			isReached: false,
		}),
		'denied',
	);
	assert.equal(
		lobbyPage({
			problem: ErrorMessage.WEBRTC_ERROR,
			step: 3,
			isReached: true,
		}),
		'network',
	);
	assert.equal(
		lobbyPage({
			problem: ErrorMessage.UNKNOWN_ERROR,
			step: 1,
			isReached: false,
		}),
		'unknown',
	);
});

test('ConnectionDrawing and ConnectionPrompts match Pro viewer device DOM, MiniScreen choices, and full-page disconnect flow', () => {
	const drawingSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/containers/ConnectionPrompts/ConnectionDrawing.tsx',
		),
		'utf8',
	);
	assert.equal(
		drawingSrc.includes('vw-lk-n vw-lk-host'),
		false,
		'.vw-lk-n and .vw-lk-host must be nested, never merged on one element',
	);
	assert.equal(
		drawingSrc.includes('vw-lk-n vw-lk-me'),
		false,
		'.vw-lk-n and .vw-lk-me must be nested, never merged on one element',
	);
	assert.ok(drawingSrc.includes('<div className="vw-lk-host">'));
	assert.ok(
		drawingSrc.includes('className={`vw-lk-me is-${resolvedDeviceKind}`}'),
	);
	assert.ok(drawingSrc.includes('<div className="vw-lk-scr" />'));
	assert.ok(drawingSrc.includes('<i className="vw-lk-base" />'));
	assert.ok(drawingSrc.includes("t('vw-host-computer')"));
	assert.ok(drawingSrc.includes("t('vw-this-device')"));
	for (const kind of ['slides', 'web', 'desk', 'notes']) {
		assert.ok(
			drawingSrc.includes(`<MiniScreen kind="${kind}" />`),
			`ConnectionDrawing choices screen must render MiniScreen ${kind}`,
		);
	}

	const promptsSrc = fs.readFileSync(
		path.join(
			repoRoot,
			'src/client-viewer/src/containers/ConnectionPrompts/index.tsx',
		),
		'utf8',
	);
	assert.ok(promptsSrc.includes("state: 'is-cut is-off'"));
	assert.ok(promptsSrc.includes("screen: 'off'"));
	assert.ok(promptsSrc.includes("icon: 'power'"));
	assert.ok(promptsSrc.includes("state: 'is-ok is-pick'"));
	assert.ok(promptsSrc.includes('<ConnectionDrawing'));

	const mainViewSrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/containers/MainView/index.tsx'),
		'utf8',
	);
	assert.ok(
		mainViewSrc.includes('const isLobby = !isStreaming || problem !== null;'),
		'MainView must render ConnectionPrompts for both waiting and interrupted/disconnected states',
	);

	const responsiveCss = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/styles/responsive.css'),
		'utf8',
	);
	assert.ok(responsiveCss.includes('.vw-lk-me.is-tablet .vw-lk-scr'));
	assert.ok(responsiveCss.includes('.vw-lk-me.is-laptop .vw-lk-scr'));
});

test('Settings About view does not link to Pavlo Buidenkov LinkedIn profile', () => {
	const settingsSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/views/SettingsView.tsx'),
		'utf8',
	);
	assert.equal(
		settingsSrc.toLowerCase().includes('linkedin.com'),
		false,
		'SettingsView About tab must not include a LinkedIn link',
	);
});

test('Host shell uses fluid percentage sizing, collapses narrow rail elements cleanly, and syncs viewport on fullscreen exit', () => {
	const mainSrc = fs.readFileSync(
		path.join(repoRoot, 'src/main/index.ts'),
		'utf8',
	);
	assert.ok(mainSrc.includes("on('leave-full-screen'"));
	assert.ok(mainSrc.includes("on('unmaximize'"));

	const homeSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/containers/HomePage.tsx'),
		'utf8',
	);
	assert.ok(homeSrc.includes("matchMedia('(max-width: 940px)')"));
	assert.ok(homeSrc.includes('fullscreenchange'));
	assert.ok(homeSrc.includes('new ResizeObserver'));
	assert.ok(homeSrc.includes("data-collapsed={collapsed || isNarrow ? 'true' : 'false'}"));

	const shellCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/shell.css'),
		'utf8',
	);
	assert.equal(
		/\.dk-app\s*\{[^}]*height:\s*100vh/s.test(shellCss),
		false,
		'.dk-app must not lock height to 100vh',
	);
	assert.ok(
		/\.dk-app\s*\{[^}]*height:\s*100%;/s.test(shellCss),
		'.dk-app must use fluid 100% height',
	);

	const buttonCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/button.css'),
		'utf8',
	);
	assert.ok(
		buttonCss.includes(':is([data-collapsed="true"], .dk-app.is-narrow) .dk-upgrade'),
		'Upgrade buttons must collapse cleanly in narrow viewports as well as manual collapse',
	);

	const editionCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/edition.css'),
		'utf8',
	);
	assert.equal(
		/body,\s*#root\s*\{\s*height:\s*100vh/s.test(editionCss),
		false,
		'body and #root must not lock height to 100vh',
	);
	assert.ok(
		editionCss.includes(":is([data-collapsed='true'], .dk-app.is-narrow) .ce-settings-pin"),
		'Settings sidebar pins must collapse cleanly in narrow viewports',
	);
	assert.ok(
		/\.ce-qr-box\s*\{[^}]*clamp\(/s.test(editionCss),
		'QR box must scale fluidly using clamp()',
	);
});

test('LanguageSelector uses a custom portal DOM listbox without native select or stale-language revert race', () => {
	const selectorSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/components/LanguageSelector/index.tsx'),
		'utf8',
	);
	assert.equal(
		/<select\b/.test(selectorSrc),
		false,
		'LanguageSelector must not use a native <select> popup that breaks under remote control',
	);
	assert.ok(
		selectorSrc.includes('createPortal(') &&
			/closest\('dialog(\[open\])?'\)\s*\?\?\s*document\.body/.test(selectorSrc),
		'LanguageSelector must portal into the enclosing top-layer <dialog> or document.body so modals cannot clip or cover it',
	);
	assert.ok(
		selectorSrc.includes('role="listbox"') && selectorSrc.includes('role="option"'),
		'LanguageSelector must render an accessible ARIA listbox',
	);
	assert.ok(
		selectorSrc.includes('onMouseDown={(event) => event.preventDefault()}'),
		'LanguageSelector options must preventDefault on mousedown for reliable remote mouse clicks',
	);
	assert.ok(
		selectorSrc.includes('await i18n_client.changeLanguage(newLang)'),
		'LanguageSelector must await async i18n_client.changeLanguage',
	);
	assert.equal(
		selectorSrc.includes('i18n_client.language !== currentLanguage'),
		false,
		'LanguageSelector must not revert currentLanguage via a racing useEffect while changeLanguage is pending',
	);
	assert.ok(
		selectorSrc.includes("addEventListener('resize'") &&
			selectorSrc.includes("addEventListener('fullscreenchange'"),
		'LanguageSelector must reposition its popover on resize and fullscreen transitions',
	);

	const ipcSrc = fs.readFileSync(
		path.join(repoRoot, 'src/main/helpers/ipcMainHandlers.ts'),
		'utf8',
	);
	assert.equal(
		ipcSrc.includes('store.delete(ElectronStoreKeys.AppLanguage)'),
		false,
		'Main process IPC must update AppLanguage idempotently without delete-before-set race',
	);

	const overlayCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/overlay.css'),
		'utf8',
	);
	assert.ok(
		overlayCss.includes('dialog .dk-popover { z-index: var(--z-popover); }'),
		'Popovers inside dialogs must stay above sticky headers/sidebars',
	);

	const editionCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/edition.css'),
		'utf8',
	);
	assert.ok(
		editionCss.includes('.ce-lang-dropdown__list') &&
			editionCss.includes('z-index: calc(var(--z-dialog, 50) + 20)'),
		'CE language dropdown popover must layer above FirstStartDialog backdrop',
	);
});

test('CE host and client viewer disable button drag text selection while keeping modal descriptions selectable', () => {
	const hostBaseCss = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/styles/base.css'),
		'utf8',
	);
	const modalTextIdx = hostBaseCss.indexOf('.dk-dialog__text');
	const buttonRuleIdx = hostBaseCss.indexOf(
		'/* UI buttons and interactive controls never select text',
	);
	assert.ok(
		modalTextIdx > 0,
		'CE host base.css must mark modal descriptions selectable',
	);
	assert.ok(
		buttonRuleIdx > modalTextIdx,
		'CE host button non-selection rule must override modal prose rules inside buttons',
	);
	assert.match(
		hostBaseCss,
		/:where\(dialog,\s*\.dk-dialog,\s*\.ce-dialog-panel,\s*\[role="dialog"\],\s*\[role="alertdialog"\]\)[\s\S]*?user-select:\s*text;/,
	);
	assert.match(
		hostBaseCss,
		/:is\([\s\S]*?button,[\s\S]*?\.dk-button,[\s\S]*?\)\s*\*[\s\S]*?user-select:\s*none;/,
	);

	const viewerBaseCss = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/styles/base.css'),
		'utf8',
	);
	const viewerDialogsCss = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/styles/dialogs.css'),
		'utf8',
	);
	assert.match(viewerBaseCss, /button\s*\{[^}]*user-select:\s*none;/);
	assert.match(viewerBaseCss, /\.vw-btn,[\s\S]*?user-select:\s*none;/);
	assert.match(viewerBaseCss, /button \*,[\s\S]*?user-select:\s*none;/);
	assert.match(viewerDialogsCss, /\.vw-p\s*\{[^}]*user-select:\s*text;/);
	assert.match(
		viewerDialogsCss,
		/\.vw-dlg \.vw-why,[\s\S]*?user-select:\s*text;/,
	);
});

test('CE host AppDialog and CE client viewer ModalOverlay trap Tab inside portals and keep emergency header controls accessible over modals', () => {
	const appDialogSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/ui/AppDialog.tsx'),
		'utf8',
	);
	assert.ok(
		appDialogSrc.includes('dialog.showModal()'),
		'AppDialog uses native showModal top-layer isolation',
	);
	assert.ok(
		appDialogSrc.includes("addEventListener('keydown', onKeyDown, true)") &&
			appDialogSrc.includes("addEventListener('focusin', onFocusIn, true)"),
		'AppDialog traps Tab/Shift+Tab and focusin strictly inside the front modal',
	);
	assert.ok(
		appDialogSrc.includes("items.find((el) => !el.closest('.dk-header__actions'))"),
		'AppDialog focuses modal panel content first (e.g. Hello FirstStartDialog) while keeping portaled emergency header controls in the Tab loop',
	);
	assert.ok(
		appDialogSrc.includes('previousFocus.focus('),
		'AppDialog restores opener focus when closed',
	);

	const homeSrc = fs.readFileSync(
		path.join(repoRoot, 'src/renderer/src/containers/HomePage.tsx'),
		'utf8',
	);
	assert.ok(
		homeSrc.includes('{dialog ? createPortal(headerActions, dialog) : headerActions}'),
		'HomePage portals Connected Devices and Notifications emergency controls into the active modal dialog',
	);
	assert.ok(
		homeSrc.includes('id="top-panel-connected-devices-list-button"') &&
			homeSrc.includes('id="top-panel-notifications-button"'),
		'Emergency header controls have stable focusable buttons',
	);
	assert.ok(
		homeSrc.includes("window.addEventListener('keydown', onKeyDown, true)") &&
			homeSrc.includes('event.stopPropagation();'),
		'Closing the notifications bell popover with Escape stops propagation so the underlying modal stays open',
	);

	const modalOverlaySrc = fs.readFileSync(
		path.join(repoRoot, 'src/client-viewer/src/ui/ModalOverlay.tsx'),
		'utf8',
	);
	assert.ok(
		modalOverlaySrc.includes('createPortal(') &&
			modalOverlaySrc.includes('.inert = true') &&
			modalOverlaySrc.includes("setAttribute('aria-hidden', 'true')") &&
			modalOverlaySrc.includes("addEventListener('keydown', onKeyDown, true)") &&
			modalOverlaySrc.includes("addEventListener('focusin', onFocusIn, true)"),
		'CE client viewer ModalOverlay portals modals, locks background inert, and traps Tab/focusin strictly inside the portal',
	);

	for (const rel of [
		'src/client-viewer/src/components/PrivacyConsentDialog/index.tsx',
		'src/client-viewer/src/components/PrivacyControlDialog/index.tsx',
		'src/client-viewer/src/components/ErrorDialog/index.tsx',
		'src/client-viewer/src/components/PlayerControlPanel/index.tsx',
	]) {
		const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
		assert.ok(
			src.includes('ModalOverlay'),
			`${rel} must wrap its overlay modal(s) in ModalOverlay so Tab never escapes underneath`,
		);
	}
});
