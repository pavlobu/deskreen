/**
 * Cross-device video compatibility & decoder profile helpers.
 *
 * Modeled on Deskreen Pro's ipadVideoCompatibility.ts and generalized across all
 * viewing devices (iPads & iPhones on iOS 12–18+, iPad Chrome/CriOS, older Safari/WebKit,
 * Android tablets/phones, Kindle Silk, Smart TVs, embedded WebViews, and desktops).
 */

import type { WebRtcVideoCodecMode } from '../../../shared/webrtc/videoCodecAdaptation';

export interface BrowserEnvironment {
	userAgent?: string;
	platform?: string;
	maxTouchPoints?: number;
}

const getEnv = (env?: BrowserEnvironment): Required<BrowserEnvironment> => {
	if (env) {
		return {
			userAgent: env.userAgent ?? '',
			platform: env.platform ?? '',
			maxTouchPoints: env.maxTouchPoints ?? 0,
		};
	}
	if (typeof navigator === 'undefined') {
		return { userAgent: '', platform: '', maxTouchPoints: 0 };
	}
	return {
		userAgent: navigator.userAgent || '',
		platform: navigator.platform || '',
		maxTouchPoints: navigator.maxTouchPoints || 0,
	};
};

export function isIPadDevice(env?: BrowserEnvironment): boolean {
	const { userAgent, platform, maxTouchPoints } = getEnv(env);
	if (/\biPad\b/i.test(userAgent) || platform === 'iPad') return true;
	// Chrome on iPadOS desktop UA reports Macintosh + CriOS/
	if (/\bMacintosh\b/i.test(userAgent) && /\bCriOS\//i.test(userAgent)) {
		return true;
	}
	// iPadOS 13+ desktop-class Safari reports MacIntel + multi-touch
	if (platform === 'MacIntel' && maxTouchPoints > 1) return true;
	if (/\bMacintosh\b/i.test(userAgent) && maxTouchPoints > 1) return true;
	return false;
}

export function isIOSDevice(env?: BrowserEnvironment): boolean {
	const { userAgent } = getEnv(env);
	return /\b(?:iPhone|iPod|iPad)\b/i.test(userAgent) || isIPadDevice(env);
}

export function getIOSMajorVersion(env?: BrowserEnvironment): number | null {
	const { userAgent } = getEnv(env);
	const osMatch = userAgent.match(/\b(?:CPU (?:iPhone )?OS |OS )(\d+)[._]/i);
	if (osMatch) {
		return Number.parseInt(osMatch[1], 10);
	}
	// iPadOS Safari requesting desktop site exposes Safari Version/XX.Y
	if (isIPadDevice(env)) {
		const versionMatch = userAgent.match(/\bVersion\/(\d+)[._]/i);
		if (versionMatch) {
			return Number.parseInt(versionMatch[1], 10);
		}
		// Third-party iOS WebKit browsers (CriOS, FxiOS, EdgiOS) on iPadOS desktop UA
		if (/\b(?:CriOS|FxiOS|EdgiOS)\/\d+/i.test(userAgent)) {
			return 17;
		}
	}
	return null;
}

export function getSafariMajorVersion(env?: BrowserEnvironment): number | null {
	const { userAgent } = getEnv(env);
	if (
		!/Safari\//i.test(userAgent) ||
		/Chrome\/|Chromium\/|Edg\/|OPR\//i.test(userAgent)
	) {
		return null;
	}
	const match = userAgent.match(/Version\/(\d+)[._]/i);
	return match ? Number.parseInt(match[1], 10) : null;
}

/**
 * Matches Deskreen Pro's needsCompatibleIPadVideo(): iOS/iPadOS <= 17,
 * Chrome/WebKit wrappers on iPadOS desktop UA, or iOS devices with an
 * undetectable OS major version where WebKit's H.264 WebRTC VideoToolbox
 * decoder frequently produces black frames from Chromium hosts.
 */
export function isLegacyIOSOrIPadOS(env?: BrowserEnvironment): boolean {
	const { userAgent } = getEnv(env);
	if (!isIOSDevice(env)) return false;
	if (/\bMacintosh\b/i.test(userAgent) && /\bCriOS\//i.test(userAgent)) {
		return true;
	}
	const iosMajor = getIOSMajorVersion(env);
	return iosMajor === null || iosMajor <= 17;
}

export function isConstrainedMobileOrTVBrowser(
	env?: BrowserEnvironment,
): boolean {
	const { userAgent } = getEnv(env);
	if (isIOSDevice(env)) return true;
	if (
		/Android|Silk\/|Kindle|Tizen|Web0S|webOS|SMART-TV|SmartTV|CrKey|Nintendo|PlayStation|Xbox/i.test(
			userAgent,
		)
	) {
		return true;
	}
	const safariMajor = getSafariMajorVersion(env);
	if (safariMajor !== null && safariMajor <= 17) return true;
	return false;
}

/**
 * Devices whose WebRTC hardware/software decoders frequently output black frames
 * when offered AV1, VP9 Profile 2, or H.264 High/Main profiles from Chromium hosts.
 */
export function needsBaselineH264Compatibility(
	env?: BrowserEnvironment,
): boolean {
	const { userAgent } = getEnv(env);
	if (isIOSDevice(env)) {
		const iosMajor = getIOSMajorVersion(env);
		if (iosMajor === null || iosMajor <= 18) return true;
	}
	const safariMajor = getSafariMajorVersion(env);
	if (safariMajor !== null && safariMajor <= 17) {
		return true;
	}
	if (
		/Silk\/|Kindle|Tizen|Web0S|webOS|SMART-TV|SmartTV|; wv\)/i.test(userAgent)
	) {
		return true;
	}
	const androidMatch = userAgent.match(/Android\s+(\d+)/i);
	if (androidMatch && Number.parseInt(androidMatch[1], 10) <= 11) {
		return true;
	}
	return false;
}

/**
 * Choose the safest initial WebRTC video codec profile for each viewing device:
 * - Legacy iOS/iPadOS <= 17 & iPad CriOS: 'vp8-compat' (VP8 software decoder at <=30fps / 2Mbps,
 *   avoiding iOS 17 WebKit VideoToolbox H.264 black-frame bugs)
 * - Other constrained browsers (iOS 18, Safari <= 17, Android <= 11, Smart TVs, WebViews): 'h264-baseline'
 * - Modern desktops & browsers: 'auto'
 */
export function getInitialVideoCodecMode(
	env?: BrowserEnvironment,
): WebRtcVideoCodecMode {
	if (isLegacyIOSOrIPadOS(env)) {
		return 'vp8-compat';
	}
	if (needsBaselineH264Compatibility(env)) {
		return 'h264-baseline';
	}
	return 'auto';
}

export function getFallbackVideoCodecMode(
	currentMode: WebRtcVideoCodecMode,
): WebRtcVideoCodecMode {
	if (currentMode === 'vp8-compat' || currentMode === 'vp8') {
		return 'h264-baseline';
	}
	return 'vp8-compat';
}

/**
 * Prefer native HTML5 <video> directly instead of Video.js on devices where Video.js
 * tech wrapping or touch handling introduces black-frame risk or unnecessary overhead.
 */
export function prefersNativeVideoPlayer(env?: BrowserEnvironment): boolean {
	if (isIOSDevice(env)) return true;
	if (needsBaselineH264Compatibility(env)) return true;
	return false;
}

/**
 * Devices where WebKit/hardware decoders can report videoWidth > 0 while painting
 * solid black pixels (IOSurface/VideoToolbox bug), warranting a brief 16x9 pixel
 * liveness check during startup before escalating to codec/image fallback.
 */
export function shouldProbeBlackVideoPixels(env?: BrowserEnvironment): boolean {
	return isLegacyIOSOrIPadOS(env) || needsBaselineH264Compatibility(env);
}

/**
 * Safe LAN video bitrate ceiling (in kbps for SDP b=AS).
 * Legacy CE passed 500000 kbps (500 Mbps!), which saturates mobile/tablet decoders.
 */
export function getRecommendedMaxVideoBitrateKbps(
	env?: BrowserEnvironment,
): number {
	if (isLegacyIOSOrIPadOS(env)) return 6000;
	if (needsBaselineH264Compatibility(env)) return 8000;
	if (isConstrainedMobileOrTVBrowser(env)) return 10000;
	return 16000;
}
