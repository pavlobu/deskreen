import type React from 'react';
import { useEffect, useState } from 'react';
import MainView from './containers/MainView';
import PrivacyConsentDialog from './components/PrivacyConsentDialog';
import LoadingScreen from './components/LoadingScreen';
import Toasts from './ui/Toasts';
import { followDeviceTheme } from './ui/theme';
import {
	getConsentStatus,
	setConsentStatus,
	loadGoogleAnalytics,
	getGaTagIdFromMeta,
	updateAnalyticsConsent,
} from './utils/analytics';

const App: React.FC = () => {
	const isCurrentlyPrerendering = (): boolean => {
		return typeof document !== 'undefined' &&
			typeof document.prerendering === 'boolean'
			? document.prerendering
			: false;
	};

	const [isTrulyVisible, setIsTrulyVisible] = useState(
		!isCurrentlyPrerendering(),
	);
	const [showConsentDialog, setShowConsentDialog] = useState(false);
	const [hasConsent, setHasConsent] = useState(false);

	useEffect(() => {
		return followDeviceTheme();
	}, []);

	useEffect(() => {
		if (
			typeof document !== 'undefined' &&
			typeof document.prerendering === 'boolean'
		) {
			const handlePrerenderChange = (): void => {
				setIsTrulyVisible(!document.prerendering);
			};

			if (document.prerendering) {
				document.addEventListener('prerenderingchange', handlePrerenderChange, {
					once: true,
				});
			}

			return () => {
				document.removeEventListener(
					'prerenderingchange',
					handlePrerenderChange,
				);
			};
		}
		return undefined;
	}, []);

	useEffect(() => {
		if (!isTrulyVisible) return;

		const consentStatus = getConsentStatus();
		const gaTagId = getGaTagIdFromMeta();
		if (gaTagId && gaTagId !== '%VITE_CLIENT_VIEWER_GA_TAG%') {
			loadGoogleAnalytics(gaTagId);

			if (consentStatus === 'accepted') {
				setTimeout(() => {
					updateAnalyticsConsent('accepted');
				}, 500);
			}
		}

		if (consentStatus === 'accepted') {
			setHasConsent(true);
		} else if (consentStatus === 'opted-out') {
			setHasConsent(true);
			updateAnalyticsConsent('opted-out');
		} else {
			setShowConsentDialog(true);
		}
	}, [isTrulyVisible]);

	const handleAccept = (): void => {
		setConsentStatus('accepted');
		setShowConsentDialog(false);
		setHasConsent(true);
		updateAnalyticsConsent('accepted');
	};

	const handleOptOut = (): void => {
		setConsentStatus('opted-out');
		setShowConsentDialog(false);
		setHasConsent(true);
		updateAnalyticsConsent('opted-out');
	};

	if (!isTrulyVisible) {
		return <LoadingScreen />;
	}

	if (!hasConsent) {
		return (
			<>
				<PrivacyConsentDialog
					isOpen={showConsentDialog}
					onAccept={handleAccept}
					onOptOut={handleOptOut}
				/>
				<Toasts />
			</>
		);
	}

	return (
		<>
			<MainView />
			<Toasts />
		</>
	);
};

export default App;
