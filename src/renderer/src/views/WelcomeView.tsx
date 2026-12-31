import type React from 'react';
import { useTranslation } from 'react-i18next';
import { PlanBadge } from '@renderer/components/Plans/PlanButton';
import {
	FirstVisit,
	GettingStarted,
	RecentDevices,
} from '@renderer/components/HomeCards';
import PlanExplorer from '@renderer/components/Plans/PlanExplorer';
import PlanLadder from '@renderer/components/Plans/PlanLadder';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { useDoneTutorials, useFirstSteps } from '@renderer/ui/sharingHistory';
import type { Device } from '../../../common/Device';

interface WelcomeViewProps {
	connectedDevices: Device[];
	onOpenTrustedDevices: () => void;
	onOpenConnectedDevices: () => void;
	onOpenPresentationPreview: () => void;
	onOpenVirtualDisplaysPreview: () => void;
	onOpenTutorial: (id: string) => void;
	/** the real page with hints that follow the person */
	onStartFirstShare: () => void;
}

const WelcomeView: React.FC<WelcomeViewProps> = ({
	connectedDevices,
	onOpenTrustedDevices,
	onOpenConnectedDevices,
	onOpenPresentationPreview,
	onOpenVirtualDisplaysPreview,
	onOpenTutorial,
	onStartFirstShare,
}) => {
	const { t } = useTranslation();
	const activeDevice = connectedDevices[0];
	const { hasSharedScreen, isHidden } = useFirstSteps();
	const isFirstVisit =
		useDoneTutorials().length === 0 &&
		!hasSharedScreen &&
		!isHidden &&
		!activeDevice;

	const ways: {
		icon: IconName;
		plan?: 'pro' | 'teams';
		title: string;
		text: string;
		onOpen: () => void;
	}[] = [
		{
			icon: 'shield-check',
			title: t('ce-nav-trusted-devices'),
			text: t('ce-trusted-devices-desc'),
			onOpen: onOpenTrustedDevices,
		},
		{
			icon: 'device-desktop-plus',
			plan: 'pro',
			title: t('ce-nav-virtual-displays'),
			text: t('ce-virtual-displays-card-desc'),
			onOpen: onOpenVirtualDisplaysPreview,
		},
		{
			icon: 'presentation',
			plan: 'teams',
			title: t('ce-nav-presentation'),
			text: t('ce-presentation-card-desc'),
			onOpen: onOpenPresentationPreview,
		},
	];

	return (
		<div className="ce-home">
			{isFirstVisit ? (
				<FirstVisit onPlay={onOpenTutorial} />
			) : (
				<section className="dk-card ce-home__hero">
					<div className="ce-home__hero-text">
						<h2>
							{activeDevice
								? t('one-viewing-client-is-connected-already')
								: t('ce-home-title')}
						</h2>
						<p>
							{activeDevice
								? `${activeDevice.deviceType || activeDevice.deviceBrowser} · ${activeDevice.deviceIP}`
								: t('ce-welcome-lead')}
						</p>
						{activeDevice ? (
							<button
								type="button"
								className="dk-button dk-button--primary dk-button--lg"
								onClick={onOpenConnectedDevices}
							>
								<Icon name="devices" size={18} />
								<span>{t('ce-manage-connected-device')}</span>
							</button>
						) : (
							<button
								type="button"
								id="home-share-button"
								className="dk-button dk-button--primary dk-button--lg"
								onClick={onOpenTrustedDevices}
							>
								<Icon name="qrcode" size={18} />
								<span>{t('connect-new-device')}</span>
							</button>
						)}
					</div>
					<div className="ce-home__scene" aria-hidden="true">
						<span className="ce-home__computer">
							<i />
						</span>
						<span className="ce-home__air">
							<i />
							<i />
							<i />
						</span>
						<span className="ce-home__tablet">
							<i />
						</span>
					</div>
				</section>
			)}

			{activeDevice || isFirstVisit ? null : (
				<GettingStarted
					onShowMe={onOpenTutorial}
					onDoItNow={onStartFirstShare}
				/>
			)}

			{activeDevice ? <PlanLadder /> : (
				<PlanExplorer onOpenTutorial={onOpenTutorial} />
			)}

			<div className="ce-home__ways">
				{ways.map(({ icon, plan, title, text, onOpen }) => (
					<button
						key={title}
						type="button"
						className="dk-card ce-home__way"
						data-plan={plan}
						onClick={onOpen}
					>
						<span className="ce-home__way-top">
							<span className="edition-tile" data-plan={plan} aria-hidden="true">
								<Icon name={icon} size={18} />
							</span>
							<b>{title}</b>
							{plan ? (
								<PlanBadge plan={plan} />
							) : (
								<span className="ce-home__way-meta">
									{t('edition-free')}
								</span>
							)}
						</span>
						<span className="ce-home__way-text">{text}</span>
						<span className="ce-home__way-go">
							<span>{plan ? t('learn-more') : t('ce-open')}</span>
							<Icon name="chevron-right" size={16} />
						</span>
					</button>
				))}
			</div>

			<RecentDevices onManage={onOpenConnectedDevices} />
		</div>
	);
};

export default WelcomeView;
