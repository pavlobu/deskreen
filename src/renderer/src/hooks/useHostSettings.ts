import { useCallback, useEffect, useState } from 'react';
import {
	DEFAULT_HOST_SETTINGS,
	type HostSettings,
	toHostSettings,
} from '../../../common/hostSettings';
import { IpcEvents } from '../../../common/IpcEvents.enum';

export interface HostAbilities {
	canNotify: boolean;
	canHighlightCursor: boolean;
	platform: string;
	screenAccess: string;
}

/** The settings that the main process keeps, shown at once and saved behind the scenes. */
export function useHostSettings(): {
	settings: HostSettings;
	change: (change: Partial<HostSettings>) => void;
	abilities: HostAbilities | null;
} {
	const [settings, setSettings] = useState(DEFAULT_HOST_SETTINGS);
	const [abilities, setAbilities] = useState<HostAbilities | null>(null);

	useEffect(() => {
		let isGone = false;
		const { ipcRenderer } = window.electron;
		Promise.all([
			ipcRenderer.invoke(IpcEvents.GetHostSettings),
			ipcRenderer.invoke(IpcEvents.GetHostAbilities),
		])
			.then(([saved, able]) => {
				if (isGone) return;
				setSettings(toHostSettings(saved));
				setAbilities(able);
			})
			.catch((error) => console.error('Failed to read settings:', error));
		return () => {
			isGone = true;
		};
	}, []);

	const change = useCallback((next: Partial<HostSettings>): void => {
		setSettings((previous) => ({ ...previous, ...next }));
		window.electron.ipcRenderer
			.invoke(IpcEvents.ChangeHostSettings, next)
			.then((saved) => setSettings(toHostSettings(saved)))
			.catch((error) => console.error('Failed to save settings:', error));
	}, []);

	return { settings, change, abilities };
}
