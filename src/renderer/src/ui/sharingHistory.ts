import type { Device } from '../../../common/Device';
import { createStoredValue } from './createStoredValue';
import type { IconName } from './Icon';

export interface RecentDevice {
	name: string;
	browser: string;
	ip: string;
	at: number;
}

export interface FirstSteps {
	hasSharedScreen: boolean;
	hasSharedWindow: boolean;
	isHidden: boolean;
}

/** only entire screens, a window is gone after its app was closed */
export interface DefaultSource {
	id: string;
	name: string;
}

const MAX_RECENT_DEVICES = 5;

const recentDevices = createStoredValue<RecentDevice[]>(
	'deskreen_ce_recent_devices',
	(raw) =>
		Array.isArray(raw)
			? raw
					.filter(
						(device: Partial<RecentDevice> | null) =>
							typeof device?.name === 'string' && typeof device.at === 'number',
					)
					.map((device: Partial<RecentDevice>) => ({
						name: String(device.name),
						browser: String(device.browser ?? ''),
						ip: String(device.ip ?? ''),
						at: Number(device.at),
					}))
					.slice(0, MAX_RECENT_DEVICES)
			: [],
);

const firstSteps = createStoredValue<FirstSteps>(
	'deskreen_ce_first_steps',
	(raw) => {
		const steps = (raw ?? {}) as Partial<FirstSteps>;
		return {
			hasSharedScreen: steps.hasSharedScreen === true,
			hasSharedWindow: steps.hasSharedWindow === true,
			isHidden: steps.isHidden === true,
		};
	},
);

const defaultSource = createStoredValue<DefaultSource | null>(
	'deskreen_ce_default_source',
	(raw) => {
		const source = raw as Partial<DefaultSource> | null;
		return typeof source?.id === 'string' && source.id.startsWith('screen:')
			? { id: source.id, name: String(source.name ?? '') }
			: null;
	},
);

export const useRecentDevices = recentDevices.use;
export const useFirstSteps = firstSteps.use;
export const useDefaultSource = defaultSource.use;
export const getDefaultSource = defaultSource.get;
export const setDefaultSource = defaultSource.set;

export const setFirstStepsHidden = (isHidden: boolean): void =>
	firstSteps.set((steps) => ({ ...steps, isHidden }));

const doneTutorials = createStoredValue<string[]>(
	'deskreen_ce_done_tutorials',
	(raw) =>
		Array.isArray(raw)
			? raw.filter((id): id is string => typeof id === 'string')
			: [],
);

export const useDoneTutorials = doneTutorials.use;

export const markTutorialDone = (id: string): void =>
	doneTutorials.set((done) => (done.includes(id) ? done : [...done, id]));

export const getDeviceName = (device: Device): string =>
	(device.deviceType || device.deviceBrowser || device.deviceIP).trim();

export function getDeviceIcon(name: string): IconName {
	if (/tablet|ipad|tab\b/i.test(name)) return 'device-tablet';
	if (/phone|mobile|android|pixel|galaxy/i.test(name)) return 'device-mobile';
	if (/tv|desktop|computer/i.test(name)) return 'device-desktop';
	return 'device-laptop';
}

export function rememberSharing(
	device: Device | null,
	sourceId: string | undefined,
): void {
	if (device) {
		const name = getDeviceName(device);
		const browser = device.deviceBrowser.trim();
		recentDevices.set((previous) =>
			[
				{ name, browser, ip: device.deviceIP, at: Date.now() },
				...previous.filter(
					(other) => other.name !== name || other.browser !== browser,
				),
			].slice(0, MAX_RECENT_DEVICES),
		);
	}
	firstSteps.set((steps) => ({
		...steps,
		hasSharedScreen: true,
		hasSharedWindow:
			steps.hasSharedWindow || sourceId?.startsWith('window:') === true,
	}));
}
