import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import type { Device } from '../../../common/Device';

interface WelcomeViewProps {
	connectedDevices: Device[];
	onOpenTrustedDevices: () => void;
	onOpenConnectedDevices: () => void;
	onOpenPresentationPreview: () => void;
	onOpenVirtualDisplaysPreview: () => void;
}

const WelcomeView: React.FC<WelcomeViewProps> = ({
	connectedDevices,
	onOpenTrustedDevices,
	onOpenConnectedDevices,
	onOpenPresentationPreview,
	onOpenVirtualDisplaysPreview,
}) => {
	const { t } = useTranslation();
	const activeDevice = connectedDevices[0];

	return (
		<div className="ce-home">
			<p className="ce-home__lead">{t('ce-welcome-lead')}</p>

			{activeDevice ? (
				<div className="dk-card ce-home__status">
					<span className="edition-tile" aria-hidden="true">
						<Icon name="broadcast" size={20} />
					</span>
					<div className="ce-home__status-text">
						<b>{t('one-viewing-client-is-connected-already')}</b>
						<span>
							{`${activeDevice.deviceType || activeDevice.deviceBrowser} · ${activeDevice.deviceIP}`}
						</span>
					</div>
					<button
						type="button"
						className="dk-button dk-button--secondary dk-button--sm"
						onClick={onOpenConnectedDevices}
					>
						<Icon name="devices" size={16} />
						<span>{t('connected-devices')}</span>
					</button>
				</div>
			) : null}

			<div className="ce-home__ways">
				<article className="dk-card ce-home__way">
					<div className="ce-home__way-top">
						<span className="edition-tile" aria-hidden="true">
							<Icon name="shield-check" size={20} />
						</span>
						<span className="ce-home__way-meta">{t('ce-included-in-ce')}</span>
					</div>
					<h2>{t('ce-nav-trusted-devices')}</h2>
					<p>{t('ce-trusted-devices-desc')}</p>
					<button
						type="button"
						className="dk-button dk-button--primary"
						onClick={onOpenTrustedDevices}
					>
						<Icon name="qrcode" size={18} />
						<span>{t('ce-open-trusted-devices')}</span>
					</button>
				</article>

				<article className="dk-card ce-home__way" data-plan="teams">
					<div className="ce-home__way-top">
						<span
							className="edition-tile"
							data-plan="teams"
							aria-hidden="true"
						>
							<Icon name="presentation" size={20} />
						</span>
						<span className="edition-badge" data-plan="teams">
							Teams
						</span>
					</div>
					<h2>{t('ce-nav-presentation')}</h2>
					<p>{t('ce-presentation-card-desc')}</p>
					<button
						type="button"
						className="dk-button dk-button--secondary"
						onClick={onOpenPresentationPreview}
					>
						<span>{t('learn-more')}</span>
						<Icon name="chevron-right" size={16} />
					</button>
				</article>

				<article className="dk-card ce-home__way" data-plan="pro">
					<div className="ce-home__way-top">
						<span className="edition-tile" data-plan="pro" aria-hidden="true">
							<Icon name="device-desktop-plus" size={20} />
						</span>
						<span className="edition-badge" data-plan="pro">
							Pro
						</span>
					</div>
					<h2>{t('ce-nav-virtual-displays')}</h2>
					<p>{t('ce-virtual-displays-card-desc')}</p>
					<button
						type="button"
						className="dk-button dk-button--secondary"
						onClick={onOpenVirtualDisplaysPreview}
					>
						<span>{t('learn-more')}</span>
						<Icon name="chevron-right" size={16} />
					</button>
				</article>
			</div>
		</div>
	);
};

export default WelcomeView;
