import { UAParser } from 'ua-parser-js';
import {
	type BrowserEnvironment,
	isIPadDevice,
} from '../utils/videoDeviceCompatibility';

export type ViewerDeviceKind = 'laptop' | 'tablet' | 'phone';

/**
 * Detect the real connected viewing device kind (`phone`, `tablet`, or `laptop`),
 * matching Deskreen Pro's client viewer.
 * Televisions, consoles and computers share the laptop drawing; never falls back
 * to viewport width so a narrow desktop window still renders as a laptop.
 */
export function getViewerDeviceKind(
	env?: BrowserEnvironment,
): ViewerDeviceKind {
	if (!env && typeof navigator === 'undefined') return 'laptop';
	// An iPad on iPadOS 13+ reports Macintosh in its user agent, and older iPads include Mobile/.
	if (isIPadDevice(env)) return 'tablet';
	const ua = env ? (env.userAgent ?? '') : navigator.userAgent || '';
	const type = new UAParser(ua).getResult().device.type;
	if (type === 'mobile') return 'phone';
	return type === 'tablet' ? 'tablet' : 'laptop';
}

export const DEVICE_ICON = {
	laptop: 'device-laptop',
	tablet: 'device-tablet',
	phone: 'device-mobile',
} as const;
