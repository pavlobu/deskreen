import { UAParser } from 'ua-parser-js';
import { isLegacyBrowser } from '../../../shared/legacyBrowser';
import {
	getBrowserFromUAParser,
	getOSFromUAParser,
} from './userAgentParserHelpers';
import {
	type BrowserEnvironment,
	getIOSMajorVersion,
	isIOSDevice,
} from './videoDeviceCompatibility';

/**
 * The host asks the same question about this device in shared/legacyBrowser. An iPad that asks for
 * the desktop page looks like a Mac there, so here the version comes from the engine of its browser.
 */
export function isOldDevice(env?: BrowserEnvironment): boolean {
	if (isIOSDevice(env)) {
		const version = getIOSMajorVersion(env);
		return version !== null && version <= 17;
	}
	const userAgent =
		env?.userAgent ??
		(typeof navigator === 'undefined' ? '' : navigator.userAgent);
	const parser = new UAParser(userAgent);
	return isLegacyBrowser(
		getBrowserFromUAParser(parser),
		getOSFromUAParser(parser),
	);
}
