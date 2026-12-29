export const AVAILABLE_LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'es', name: 'Español' },
	{ code: 'de', name: 'Deutsch' },
	{ code: 'fr', name: 'Français' },
	{ code: 'it', name: 'Italiano' },
	{ code: 'nl', name: 'Nederlands' },
	{ code: 'da', name: 'Dansk' },
	{ code: 'fi', name: 'Suomi' },
	{ code: 'sv', name: 'Svenska' },
	{ code: 'ua', name: 'Українська' },
	{ code: 'ru', name: 'Русский' },
	{ code: 'ko', name: '한국어' },
	{ code: 'ja', name: '日本語' },
	{ code: 'zh_CN', name: '简体中文' },
	{ code: 'zh_TW', name: '繁體中文' },
] as const;

export function applyDeviceTheme(): 'light' | 'dark' {
	const isLight =
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-color-scheme: light)').matches;
	const theme = isLight ? 'light' : 'dark';
	document.documentElement.dataset.theme = theme;
	const meta = document.querySelector<HTMLMetaElement>(
		'meta[name="theme-color"]',
	);
	if (meta) {
		meta.content = theme === 'light' ? '#f5f5f7' : '#0d0e16';
	}
	return theme;
}

export function followDeviceTheme(): () => void {
	applyDeviceTheme();
	if (
		typeof window === 'undefined' ||
		typeof window.matchMedia !== 'function'
	) {
		return () => {
			// noop
		};
	}
	const mq = window.matchMedia('(prefers-color-scheme: light)');
	const handler = (): void => {
		applyDeviceTheme();
	};
	if (typeof mq.addEventListener === 'function') {
		mq.addEventListener('change', handler);
		return () => mq.removeEventListener('change', handler);
	}
	// Older Safari (iOS 12/13) fallback
	if (typeof mq.addListener === 'function') {
		mq.addListener(handler);
		return () => mq.removeListener(handler);
	}
	return () => {
		// noop
	};
}
