// override console early to catch all logs in renderer
import {
	overrideGlobalConsole,
	startConsoleRateLimiting,
} from '../../common/rateLimitedConsole';
overrideGlobalConsole();
startConsoleRateLimiting();

import {
	applyInterfaceSizeToDocument,
	applyPlatformToDocument,
	applyTextSizeToDocument,
	applyTextWeightToDocument,
	applyThemeToDocument,
	readStoredInterfaceSize,
	readStoredTextSize,
	readStoredTextWeight,
	readStoredTheme,
} from './ui/theme';

applyPlatformToDocument();
applyThemeToDocument(readStoredTheme());
applyTextSizeToDocument(readStoredTextSize());
applyTextWeightToDocument(readStoredTextWeight());
applyInterfaceSizeToDocument(readStoredInterfaceSize());

import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/button.css';
import './styles/controls.css';
import './styles/fields.css';
import './styles/status.css';
import './styles/list.css';
import './styles/overlay.css';
import './styles/sources.css';
import './styles/picker.css';
import './styles/qr.css';
import './styles/shell.css';
import './styles/appearance.css';
import './styles/tutorials.css';
import './styles/edition.css';
import { StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './containers/Root';
import { i18nInitPromise } from './configs/i18next.config.client';
import { finishStartup } from './ui/startup';

const StartupEnd = (): null => {
	useEffect(() => {
		void finishStartup();
	}, []);
	return null;
};

i18nInitPromise.then(() => {
	const rootEl = document.getElementById('root');
	if (!rootEl) return;
	createRoot(rootEl).render(
		<StrictMode>
			<Suspense fallback={null}>
				<Root />
				<StartupEnd />
			</Suspense>
		</StrictMode>,
	);
});

window.onbeforeunload = () => {
	window.electron.ipcRenderer.invoke('main-window-onbeforeunload');
};
