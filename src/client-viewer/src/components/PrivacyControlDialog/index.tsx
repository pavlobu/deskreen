import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	getConsentStatus,
	setConsentStatus,
	updateAnalyticsConsent,
} from '../../utils/analytics';
import Icon from '../../ui/Icon';
import ModalOverlay from '../../ui/ModalOverlay';
import Switch from '../../ui/Switch';
import UsageData from '../../ui/UsageData';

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

	if (!isOpen) return null;

	const handleToggle = (enabled: boolean): void => {
		setIsAnalyticsEnabled(enabled);
		if (enabled) {
			setConsentStatus('accepted');
			updateAnalyticsConsent('accepted');
		} else {
			setConsentStatus('opted-out');
			updateAnalyticsConsent('opted-out');
		}
	};

	return (
		<ModalOverlay
			isOpen={isOpen}
			role="dialog"
			ariaLabelledBy="privacy-control-title"
			onClose={onClose}
		>
			<div className="vw-dlg">
				<div className="vw-dlg-top">
					<span className="vw-ic pri" aria-hidden="true">
						<Icon name="chart-bar" size={24} />
					</span>
					<button
						type="button"
						className="vw-x"
						aria-label={t('vw-close')}
						onClick={onClose}
					>
						<Icon name="x" size={20} />
					</button>
				</div>

				<h2 id="privacy-control-title">{t('Privacy Settings')}</h2>

				<div className="vw-sw box">
					<span>
						<b>{t('vw-usage-data')}</b>
						<small>
							{t(isAnalyticsEnabled ? 'vw-usage-data-on' : 'vw-usage-data-off')}
						</small>
					</span>
					<Switch
						checked={isAnalyticsEnabled}
						ariaLabel={t('vw-usage-data')}
						onChange={handleToggle}
					/>
				</div>

				<UsageData />
			</div>
		</ModalOverlay>
	);
};

export default PrivacyControlDialog;
