import { IpcEvents } from '../../../common/IpcEvents.enum';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type TextWeight = 'regular' | 'medium' | 'bold';

export const TEXT_SIZE_STEPS = [80, 90, 100, 110, 120, 135, 150] as const;
export type TextSizeStep = (typeof TEXT_SIZE_STEPS)[number];

export const INTERFACE_SIZE_STEPS = [80, 90, 100, 110, 125, 150] as const;
export type InterfaceSizeStep = (typeof INTERFACE_SIZE_STEPS)[number];

export const TEXT_WEIGHT_STROKES: Record<TextWeight, string> = {
	regular: '0px',
	medium: '0.018em',
	bold: '0.04em',
};

const THEME_KEY = 'deskreen_ce_theme';
const TEXT_SIZE_KEY = 'deskreen_ce_text_size';
const TEXT_WEIGHT_KEY = 'deskreen_ce_text_weight';
const INTERFACE_SIZE_KEY = 'deskreen_ce_interface_size';
const SYSTEM_SCRIPT_LANGS = new Set([
	'ru',
	'ua',
	'uk',
	'zh_CN',
	'zh_TW',
	'ja',
	'ko',
]);

export function readStoredTheme(): ThemeMode {
	try {
		const raw = localStorage.getItem(THEME_KEY);
		if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
	} catch {
		// ignore storage errors
	}
	return 'system';
}

export function saveTheme(mode: ThemeMode): void {
	try {
		localStorage.setItem(THEME_KEY, mode);
	} catch {
		// ignore
	}
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
	if (mode === 'dark' || mode === 'light') return mode;
	return window.matchMedia('(prefers-color-scheme: light)').matches
		? 'light'
		: 'dark';
}

export function applyThemeToDocument(mode: ThemeMode): ResolvedTheme {
	const resolved = resolveTheme(mode);
	document.documentElement.dataset.theme = resolved;
	return resolved;
}

export function readStoredTextSize(): TextSizeStep {
	try {
		const raw = Number(localStorage.getItem(TEXT_SIZE_KEY));
		if (TEXT_SIZE_STEPS.includes(raw as TextSizeStep)) {
			return raw as TextSizeStep;
		}
	} catch {
		// ignore
	}
	return 100;
}

export function saveTextSize(size: TextSizeStep): void {
	try {
		localStorage.setItem(TEXT_SIZE_KEY, String(size));
	} catch {
		// ignore
	}
}

export function applyTextSizeToDocument(size: TextSizeStep): void {
	const scale = size / 100;
	const titleScale = 1 + (scale - 1) / 2;
	document.documentElement.style.setProperty('--text-scale', String(scale));
	document.documentElement.style.setProperty(
		'--text-scale-title',
		String(titleScale),
	);
	if (size >= 120) {
		document.documentElement.dataset.text = 'large';
	} else {
		delete document.documentElement.dataset.text;
	}
}

export function readStoredTextWeight(): TextWeight {
	try {
		const raw = localStorage.getItem(TEXT_WEIGHT_KEY);
		if (raw === 'regular' || raw === 'medium' || raw === 'bold') return raw;
	} catch {
		// ignore
	}
	return 'regular';
}

export function saveTextWeight(weight: TextWeight): void {
	try {
		localStorage.setItem(TEXT_WEIGHT_KEY, weight);
	} catch {
		// ignore
	}
}

export function applyTextWeightToDocument(weight: TextWeight): void {
	document.documentElement.dataset.weight = weight;
	document.documentElement.style.setProperty(
		'--text-stroke',
		TEXT_WEIGHT_STROKES[weight],
	);
}

export function readStoredInterfaceSize(): InterfaceSizeStep {
	try {
		const raw = Number(localStorage.getItem(INTERFACE_SIZE_KEY));
		if (INTERFACE_SIZE_STEPS.includes(raw as InterfaceSizeStep)) {
			return raw as InterfaceSizeStep;
		}
	} catch {
		// ignore
	}
	return 100;
}

export function saveInterfaceSize(size: InterfaceSizeStep): void {
	try {
		localStorage.setItem(INTERFACE_SIZE_KEY, String(size));
	} catch {
		// ignore
	}
}

export function applyInterfaceSizeToDocument(size: InterfaceSizeStep): void {
	const zoom = size / 100;
	document.documentElement.style.setProperty('--look-zoom', String(zoom));
	if (typeof window !== 'undefined' && window.electron?.ipcRenderer) {
		void window.electron.ipcRenderer.invoke(IpcEvents.SetInterfaceZoom, zoom);
	}
}

export function applyPlatformToDocument(): void {
	const ua = navigator.userAgent.toLowerCase();
	if (ua.includes('mac')) {
		document.documentElement.dataset.platform = 'mac';
	} else if (ua.includes('win')) {
		document.documentElement.dataset.platform = 'windows';
	} else {
		document.documentElement.dataset.platform = 'linux';
	}
}

export function applyLocaleScriptToDocument(lang: string): void {
	const normalized = lang === 'ua' ? 'uk' : lang.replace('_', '-');
	document.documentElement.lang = normalized;
	if (SYSTEM_SCRIPT_LANGS.has(lang)) {
		document.documentElement.dataset.script = 'system';
	} else {
		delete document.documentElement.dataset.script;
	}
}
