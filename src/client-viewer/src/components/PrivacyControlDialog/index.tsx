import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	getConsentStatus,
	setConsentStatus,
	updateAnalyticsConsent,
} from '../../utils/analytics';
import Icon from '../../ui/Icon';
import Switch from '../../ui/Switch';
import { showViewerToast } from '../../ui/toastStore';

interface PrivacyControlDialogProps {
	isOpen: boolean;
	onClose: () => void;
}

const PrivacyControlDialog: React.FC<PrivacyControlDialogProps> = ({
	isOpen,
	onClose,
}) => {
	const { t } = useTranslation();
	const [isAnalyticsEnabled, setIsAnalyticsEnabled] = useState(
		() => getConsentStatus() === 'accepted',
	);

	useEffect(() => {
		if (isOpen) {
			setIsAnalyticsEnabled(getConsentStatus() === 'accepted');
		}
	}, [isOpen]);

	useEffect(() => {
		if (!isOpen) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isOpen, onClose]);

	if (!isOpen) return null;

	const handleToggle = (enabled: boolean): void => {
		setIsAnalyticsEnabled(enabled);
		if (enabled) {
			setConsentStatus('accepted');
			updateAnalyticsConsent('accepted');
			showViewerToast(t('Enable Analytics'), 'ok', 2200);
		} else {
			setConsentStatus('opted-out');
			updateAnalyticsConsent('opted-out');
			showViewerToast(t('Disable Analytics'), 'info', 2200);
		}
	};

	return (
		<div
			className="vw-ov"
			role="dialog"
			aria-modal="true"
			aria-labelledby="privacy-control-title"
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div className="vw-dlg">
				<div className="vw-dlg-top">
					<span className="vw-ic pri" aria-hidden="true">
						<Icon name="shield-check" size={24} />
					</span>
					<button
						type="button"
						className="vw-x"
						aria-label="Close"
						onClick={onClose}
					>
						<Icon name="x" size={20} />
					</button>
				</div>

				<h2 id="privacy-control-title">{t('Privacy Settings')}</h2>

				<p className="vw-p">
					{t(
						'This app uses Google Analytics (a free service by Google) to anonymously track basic usage data. This helps us understand how people use the app so we can improve it for everyone.',
					)}
				</p>

				<div className="vw-sw box">
					<span>
						<b>{t('Analytics Reference')}</b>
						<small>
							{isAnalyticsEnabled
								? t("We'll track anonymized usage to help improve the app.")
								: t('Disable Analytics')}
						</small>
					</span>
					<Switch
						checked={isAnalyticsEnabled}
						ariaLabel={t('Privacy Settings')}
						onChange={handleToggle}
					/>
				</div>

				<div className="vw-data">
					<div className="y">
						<b>
							<Icon name="info-circle" size={16} />
							<span>{t('What we collect:')}</span>
						</b>
						<ul>
							<li>{t('Page views (which screens you visit)')}</li>
							<li>{t('Time spent on pages')}</li>
							<li>{t('Basic device info (browser type, screen size)')}</li>
						</ul>
					</div>
					<div className="n">
						<b>
							<Icon name="shield-check" size={16} />
							<span>{t("What we DON'T collect:")}</span>
						</b>
						<ul>
							<li>{t('Personal info (names, emails, passwords)')}</li>
							<li>{t('Exact location')}</li>
							<li>{t('Any files or content you interact with')}</li>
						</ul>
					</div>
				</div>

				<p className="vw-foot">
					{t('Data goes to: Google Analytics. See')}{' '}
					<a
						href="https://policies.google.com/privacy"
						target="_blank"
						rel="noopener noreferrer"
					>
						{t('their privacy policy')}
					</a>
				</p>
			</div>
		</div>
	);
};

export default PrivacyControlDialog;
