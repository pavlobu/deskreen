import './utils/legacyPolyfills';
import { initializeGARequestInterceptor } from './utils/gaRequestInterceptor';

// Initialize GA request interceptor immediately to block requests before consent
initializeGARequestInterceptor();

import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './config/i18n';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingScreen from './components/LoadingScreen';
import { AppContextProvider } from './providers/AppContextProvider';

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ErrorBoundary>
			<Suspense fallback={<LoadingScreen />}>
				<AppContextProvider>
					<App />
				</AppContextProvider>
			</Suspense>
		</ErrorBoundary>
	</StrictMode>,
);
