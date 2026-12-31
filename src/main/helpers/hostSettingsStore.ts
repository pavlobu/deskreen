import {
	type HostSettings,
	toHostSettings,
} from '../../common/hostSettings';
import { store } from '../../common/deskreen-electron-store';
import { ElectronStoreKeys } from '../../common/ElectronStoreKeys.enum';

type Listener = (settings: HostSettings) => void;

let settings: HostSettings | null = null;
const listeners = new Set<Listener>();

const read = (): unknown => {
	try {
		return JSON.parse(store.get(ElectronStoreKeys.HostSettings) ?? '{}');
	} catch {
		return {};
	}
};

export function getHostSettings(): HostSettings {
	settings ??= toHostSettings(read());
	return settings;
}

export function changeHostSettings(change: unknown): HostSettings {
	const next = toHostSettings({
		...getHostSettings(),
		...(typeof change === 'object' && change ? change : {}),
	});
	settings = next;
	store.set(ElectronStoreKeys.HostSettings, JSON.stringify(next));
	listeners.forEach((listener) => listener(next));
	return next;
}

export function onHostSettingsChange(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
