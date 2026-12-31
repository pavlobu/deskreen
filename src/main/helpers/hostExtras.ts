import {
	app,
	type BrowserWindow,
	Notification,
	powerMonitor,
	powerSaveBlocker,
	shell,
	systemPreferences,
} from 'electron';
import { dirname } from 'node:path';
import log from 'electron-log';
import type { Device } from '../../common/Device';
import { IpcEvents } from '../../common/IpcEvents.enum';
import i18n from '../configs/i18next.config';
import getNewVersionTag from '../utils/getNewVersionTag';
import {
	canHighlightCursor,
	hideCursorHighlight,
	showCursorHighlight,
} from './cursorHighlightOverlay';
import { getDeskreenGlobal } from './getDeskreenGlobal';
import { handle } from './handleIpc';
import { getNetworkInterfaces } from './getMyLocalIpV4';
import {
	changeHostSettings,
	getHostSettings,
	onHostSettingsChange,
} from './hostSettingsStore';

type NotificationKind = 'isNotifyingAsk' | 'isNotifyingWatch';

const nameOf = (device: Device): string =>
	`${device.deviceType || device.deviceBrowser} (${device.deviceIP})`;

/** Says it outside of the app, and only while nobody looks at the app. */
function notify(
	mainWindow: BrowserWindow,
	kind: NotificationKind,
	title: string,
	body: string,
): void {
	const settings = getHostSettings();
	if (!settings.isNotifying || !settings[kind]) return;
	if (!Notification.isSupported()) return;
	if (mainWindow.isDestroyed() || mainWindow.isFocused()) return;
	const notification = new Notification({ title, body });
	notification.on('click', () => {
		if (mainWindow.isDestroyed()) return;
		if (mainWindow.isMinimized()) mainWindow.restore();
		mainWindow.show();
		mainWindow.focus();
	});
	notification.show();
}

let isQuitConfirmed = false;
let isTrustedDevicesOn = true;

export const isAcceptingDevices = (): boolean => isTrustedDevicesOn;
export const setAcceptingDevices = (isOn: boolean): void => {
	isTrustedDevicesOn = isOn;
};

export function notifyDeviceAsks(
	mainWindow: BrowserWindow | null,
	device: Device,
): void {
	if (!mainWindow) return;
	notify(
		mainWindow,
		'isNotifyingAsk',
		i18n.t('someone-is-trying-to-connect-do-you-allow'),
		nameOf(device),
	);
}

/** Everything around sharing: alerts, sleep, the pointer, the network and the question before quitting. */
export function initHostExtras(mainWindow: BrowserWindow): () => void {
	const { connectedDevicesService, sharingSessionService } =
		getDeskreenGlobal();
	let watching: Device | null = null;
	let blockerId: number | null = null;

	const syncSleep = (): void => {
		const isNeeded = watching !== null && getHostSettings().isKeepingAwake;
		if (isNeeded && blockerId === null) {
			blockerId = powerSaveBlocker.start('prevent-display-sleep');
		} else if (!isNeeded && blockerId !== null) {
			powerSaveBlocker.stop(blockerId);
			blockerId = null;
		}
	};

	const syncHighlight = (): void => {
		const { cursorHighlight } = getHostSettings();
		const sourceId = watching
			? sharingSessionService.sharingSessions.get(watching.sharingSessionID)
					?.desktopCapturerSourceID
			: undefined;
		if (cursorHighlight.isOn && sourceId?.startsWith('screen:')) {
			showCursorHighlight(cursorHighlight);
		} else {
			hideCursorHighlight();
		}
	};

	const sync = (): void => {
		syncSleep();
		syncHighlight();
	};

	const stopDevices = connectedDevicesService.addAvailabilityListener(() => {
		const device = connectedDevicesService.getDevices()[0] ?? null;
		if (device && !watching) {
			notify(
				mainWindow,
				'isNotifyingWatch',
				i18n.t('desktop-viewer-connected', { device: nameOf(device) }),
				i18n.t('sharing-screen'),
			);
		} else if (!device && watching) {
			notify(
				mainWindow,
				'isNotifyingWatch',
				i18n.t('desktop-viewer-disconnected', { device: nameOf(watching) }),
				i18n.t('ce-notify-stopped'),
			);
		}
		watching = device;
		sync();
	});
	const stopSettings = onHostSettingsChange(sync);

	// the computer itself never waits for the question
	const letGo = (): void => {
		isQuitConfirmed = true;
	};
	powerMonitor.on('shutdown', letGo);
	if (process.platform === 'win32') mainWindow.on('session-end', letGo);

	mainWindow.on('close', (event) => {
		if (isQuitConfirmed || watching === null) return;
		if (mainWindow.webContents.isCrashed()) return;
		event.preventDefault();
		if (mainWindow.isMinimized()) mainWindow.restore();
		mainWindow.show();
		mainWindow.webContents.send(IpcEvents.AskBeforeQuit);
	});

	handle(IpcEvents.QuitApp, () => {
		isQuitConfirmed = true;
		app.quit();
	});
	handle(IpcEvents.GetHostSettings, () => getHostSettings());
	handle(IpcEvents.ChangeHostSettings, (_, change: unknown) =>
		changeHostSettings(change),
	);
	handle(IpcEvents.GetHostAbilities, () => ({
		canNotify: Notification.isSupported(),
		canHighlightCursor,
		platform: process.platform,
		screenAccess:
			process.platform === 'darwin'
				? systemPreferences.getMediaAccessStatus('screen')
				: 'granted',
	}));
	handle(IpcEvents.GetNetworkInterfaces, () => getNetworkInterfaces());
	handle(IpcEvents.OpenLogFolder, () =>
		shell.openPath(dirname(log.transports.file.getFile().path)),
	);
	handle(IpcEvents.CheckForUpdates, async () => {
		const tag = await getNewVersionTag();
		if (tag) getDeskreenGlobal().latestAppVersion = tag;
		return tag;
	});

	return () => {
		stopDevices();
		stopSettings();
		powerMonitor.off('shutdown', letGo);
		watching = null;
		syncSleep();
		hideCursorHighlight();
	};
}
