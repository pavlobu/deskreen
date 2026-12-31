import { ipcMain } from 'electron';

/** macos opens the window again after it was closed, and every channel takes one handler only */
export const handle: typeof ipcMain.handle = (channel, listener) => {
	ipcMain.removeHandler(channel);
	ipcMain.handle(channel, listener);
};
