import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import i18n_client from '@renderer/configs/i18next.config.client';
import {
	applyInterfaceSizeToDocument,
	applyLocaleScriptToDocument,
	applyTextSizeToDocument,
	applyTextWeightToDocument,
	applyThemeToDocument,
	INTERFACE_SIZE_STEPS,
	readStoredInterfaceSize,
	readStoredTextSize,
	readStoredTextWeight,
	readStoredTheme,
	resolveTheme,
	saveInterfaceSize,
	saveTextSize,
	saveTextWeight,
	saveTheme,
	type InterfaceSizeStep,
	type ResolvedTheme,
	type TextSizeStep,
	type TextWeight,
	type ThemeMode,
} from '@renderer/ui/theme';

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({
	children,
}) => {
	const [currentLanguage, setCurrentLanguage] = useState(
		() => i18n_client.language || 'en',
	);
	const [themeMode, setThemeModeState] = useState<ThemeMode>(readStoredTheme);
	const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
		resolveTheme(readStoredTheme()),
	);
	const [textSize, setTextSizeState] =
		useState<TextSizeStep>(readStoredTextSize);
	const [textWeight, setTextWeightState] =
		useState<TextWeight>(readStoredTextWeight);
	const [interfaceSize, setInterfaceSizeState] = useState<InterfaceSizeStep>(
		readStoredInterfaceSize,
	);

	const setCurrentLanguageHook = useCallback((newLang: string): void => {
		setCurrentLanguage(newLang);
		applyLocaleScriptToDocument(newLang);
	}, []);

	const setThemeMode = useCallback((mode: ThemeMode): void => {
		setThemeModeState(mode);
		saveTheme(mode);
		setResolvedTheme(applyThemeToDocument(mode));
	}, []);

	const setTextSize = useCallback((size: TextSizeStep): void => {
		setTextSizeState(size);
		saveTextSize(size);
		applyTextSizeToDocument(size);
	}, []);

	const setTextWeight = useCallback((weight: TextWeight): void => {
		setTextWeightState(weight);
		saveTextWeight(weight);
		applyTextWeightToDocument(weight);
	}, []);

	const setInterfaceSize = useCallback((size: InterfaceSizeStep): void => {
		setInterfaceSizeState(size);
		saveInterfaceSize(size);
		applyInterfaceSizeToDocument(size);
	}, []);

	const resetLook = useCallback((): void => {
		setTextSize(100);
		setTextWeight('regular');
		setInterfaceSize(100);
	}, [setInterfaceSize, setTextSize, setTextWeight]);

	useEffect(() => {
		applyLocaleScriptToDocument(currentLanguage);
	}, [currentLanguage]);

	useEffect(() => {
		const onLangChange = (lng: string): void => {
			setCurrentLanguage(lng);
			applyLocaleScriptToDocument(lng);
		};
		i18n_client.on('languageChanged', onLangChange);
		return () => {
			i18n_client.off('languageChanged', onLangChange);
		};
	}, []);

	useEffect(() => {
		const mq = window.matchMedia('(prefers-color-scheme: light)');
		const onMediaChange = (): void => {
			if (themeMode === 'system') {
				setResolvedTheme(applyThemeToDocument('system'));
			}
		};
		mq.addEventListener('change', onMediaChange);
		return () => mq.removeEventListener('change', onMediaChange);
	}, [themeMode]);

	// Keyboard interface-size zoom: Ctrl/Cmd + / - / 0 across every page and dialog (matching Pro look.js)
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent): void => {
			const mac = document.documentElement.dataset.platform === 'mac';
			if (
				event.isComposing ||
				event.altKey ||
				(mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)
			) {
				return;
			}
			const larger =
				event.key === '+' || event.key === '=' || event.code === 'NumpadAdd';
			const smaller =
				event.key === '-' ||
				event.key === '_' ||
				event.code === 'NumpadSubtract';
			const reset = event.key === '0' || event.code === 'Numpad0';
			if (!larger && !smaller && !reset) return;
			event.preventDefault();
			const baseSize = reset ? 100 : interfaceSize;
			const baseIdx = INTERFACE_SIZE_STEPS.indexOf(baseSize);
			const nextIdx = Math.min(
				Math.max(baseIdx + (larger ? 1 : smaller ? -1 : 0), 0),
				INTERFACE_SIZE_STEPS.length - 1,
			);
			const nextSize = INTERFACE_SIZE_STEPS[nextIdx];
			if (nextSize !== interfaceSize) {
				setInterfaceSize(nextSize);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [interfaceSize, setInterfaceSize]);

	const value = useMemo(
		() => ({
			currentLanguage,
			setCurrentLanguageHook,
			themeMode,
			resolvedTheme,
			setThemeMode,
			textSize,
			setTextSize,
			textWeight,
			setTextWeight,
			interfaceSize,
			setInterfaceSize,
			resetLook,
		}),
		[
			currentLanguage,
			setCurrentLanguageHook,
			themeMode,
			resolvedTheme,
			setThemeMode,
			textSize,
			setTextSize,
			textWeight,
			setTextWeight,
			interfaceSize,
			setInterfaceSize,
			resetLook,
		],
	);

	return (
		<SettingsContext.Provider value={value}>
			{children}
		</SettingsContext.Provider>
	);
};
