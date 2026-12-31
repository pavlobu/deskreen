import { BrowserWindow, screen } from 'electron';
import {
	type CursorHighlightSettings,
	getHighlightCss,
} from '../../common/hostSettings';
import isLinuxWaylandSession from '../utils/isLinuxWaylandSession';

const FRAME_MS = 16;
const EDGE = 4;

let overlay: BrowserWindow | null = null;
let timer: NodeJS.Timeout | null = null;
let shownLook = '';

const getPage = (look: CursorHighlightSettings): string =>
	`data:text/html;charset=utf-8,${encodeURIComponent(
		`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}body{display:grid;place-items:center}</style><i style="${getHighlightCss(look)}"></i>`,
	)}`;

/** wayland does not tell an app where the pointer is */
export const canHighlightCursor = !isLinuxWaylandSession;

export function hideCursorHighlight(): void {
	if (timer) clearInterval(timer);
	timer = null;
	shownLook = '';
	if (overlay && !overlay.isDestroyed()) overlay.destroy();
	overlay = null;
}

/**
 * A small window that follows the pointer and lets every click through. It is on the screen itself,
 * so it is part of the picture of a shared screen.
 */
export function showCursorHighlight(look: CursorHighlightSettings): void {
	if (!canHighlightCursor) return;
	const nextLook = JSON.stringify(look);
	if (overlay && nextLook === shownLook) return;
	hideCursorHighlight();
	shownLook = nextLook;

	const side = look.size + EDGE * 2;
	const created = new BrowserWindow({
		width: side,
		height: side,
		show: false,
		frame: false,
		transparent: true,
		hasShadow: false,
		resizable: false,
		movable: false,
		focusable: false,
		skipTaskbar: true,
		fullscreenable: false,
		// a window smaller than the system's minimum, and at the very edge of the screen
		useContentSize: true,
		enableLargerThanScreen: true,
		webPreferences: { sandbox: true, javascript: false },
	});
	overlay = created;
	created.setIgnoreMouseEvents(true);
	created.setAlwaysOnTop(true, 'screen-saver');
	created.setVisibleOnAllWorkspaces(true, {
		visibleOnFullScreen: true,
		skipTransformProcessType: true,
	});

	let lastX = Number.NaN;
	let lastY = Number.NaN;
	const follow = (): void => {
		if (created.isDestroyed()) return;
		const { x, y } = screen.getCursorScreenPoint();
		if (x === lastX && y === lastY) return;
		lastX = x;
		lastY = y;
		created.setBounds({
			x: Math.round(x - side / 2),
			y: Math.round(y - side / 2),
			width: side,
			height: side,
		});
	};

	created.once('ready-to-show', () => {
		if (created.isDestroyed()) return;
		follow();
		created.showInactive();
		timer = setInterval(follow, FRAME_MS);
	});
	void created.loadURL(getPage(look)).catch(() => {
		// the overlay was closed while it was loading
	});
}
