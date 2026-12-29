import React from 'react';
import type {
	InterfaceSizeStep,
	ResolvedTheme,
	TextSizeStep,
	TextWeight,
	ThemeMode,
} from '@renderer/ui/theme';

export interface SettingsContextInterface {
	currentLanguage: string;
	setCurrentLanguageHook: (newLang: string) => void;
	themeMode: ThemeMode;
	resolvedTheme: ResolvedTheme;
	setThemeMode: (mode: ThemeMode) => void;
	textSize: TextSizeStep;
	setTextSize: (size: TextSizeStep) => void;
	textWeight: TextWeight;
	setTextWeight: (weight: TextWeight) => void;
	interfaceSize: InterfaceSizeStep;
	setInterfaceSize: (size: InterfaceSizeStep) => void;
	resetLook: () => void;
}

export const defaultSettingsContextValue: SettingsContextInterface = {
	currentLanguage: 'en',
	setCurrentLanguageHook: () => {
		// noop default
	},
	themeMode: 'system',
	resolvedTheme: 'dark',
	setThemeMode: () => {
		// noop default
	},
	textSize: 100,
	setTextSize: () => {
		// noop default
	},
	textWeight: 'regular',
	setTextWeight: () => {
		// noop default
	},
	interfaceSize: 100,
	setInterfaceSize: () => {
		// noop default
	},
	resetLook: () => {
		// noop default
	},
};

export const SettingsContext = React.createContext<SettingsContextInterface>(
	defaultSettingsContextValue,
);
