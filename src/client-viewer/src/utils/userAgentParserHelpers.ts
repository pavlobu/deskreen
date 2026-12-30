import type { UAParser } from 'ua-parser-js';
import { isIPadDevice } from './videoDeviceCompatibility';

export function getOSFromUAParser(uaParser: UAParser) {
	const osFromUAParser = uaParser.getResult().os;

	return `${osFromUAParser.name ? osFromUAParser.name : ''} ${
		osFromUAParser.version ? osFromUAParser.version : ''
	}`;
}

export function getDeviceTypeFromUAParser(uaParser: UAParser) {
	const deviceTypeFromUAParser = uaParser.getResult().device;
	if (deviceTypeFromUAParser.type) {
		return deviceTypeFromUAParser.type.toString();
	}
	const ua = uaParser.getUA();
	const useLiveNavigator =
		typeof navigator !== 'undefined' && navigator.userAgent === ua;
	if (isIPadDevice(useLiveNavigator ? undefined : { userAgent: ua })) {
		return 'tablet';
	}
	return 'computer';
}

export function getBrowserFromUAParser(uaParser: UAParser) {
	const browserFromUAParser = uaParser.getResult().browser;

	return `${browserFromUAParser.name ? browserFromUAParser.name : ''} ${
		browserFromUAParser.version ? browserFromUAParser.version : ''
	}`;
}
