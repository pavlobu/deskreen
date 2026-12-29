import { isIPadDevice } from '../utils/videoDeviceCompatibility';

export type ViewerDeviceKind = 'phone' | 'tablet' | 'laptop';

export function getViewerDeviceKind(): ViewerDeviceKind {
	if (typeof navigator === 'undefined') return 'laptop';
	const ua = navigator.userAgent || '';
	if (isIPadDevice()) return 'tablet';
	if (/iPhone|iPod|Windows Phone/i.test(ua)) return 'phone';
	if (/Android/i.test(ua)) {
		return /Mobile/i.test(ua) ? 'phone' : 'tablet';
	}
	if (/Tablet|Silk\/|Kindle/i.test(ua)) return 'tablet';
	if (typeof window !== 'undefined' && window.innerWidth <= 540) {
		return 'phone';
	}
	return 'laptop';
}
