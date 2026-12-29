import type React from 'react';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { IpcEvents } from '../../../common/IpcEvents.enum';

import proDarkArt from '../assets/brand/edition-pro-dark.svg';
import proLightArt from '../assets/brand/edition-pro-light.svg';
import teamsDarkArt from '../assets/brand/edition-teams-dark.svg';
import teamsLightArt from '../assets/brand/edition-teams-light.svg';

interface EditionPreviewViewProps {
	feature: 'presentation' | 'virtual-displays';
	onOpenPlans: () => void;
}

const EditionPreviewView: React.FC<EditionPreviewViewProps> = ({
	feature,
	onOpenPlans,
}) => {
	const { t } = useTranslation();
	const { resolvedTheme } = useContext(SettingsContext);

	const isTeams = feature === 'presentation';
	const plan = isTeams ? 'teams' : 'pro';

	const artSrc = isTeams
		? resolvedTheme === 'light'
			? teamsLightArt
			: teamsDarkArt
		: resolvedTheme === 'light'
			? proLightArt
			: proDarkArt;

	const steps: { icon: IconName; title: string; body: string }[] = isTeams
		? [
				{
					icon: 'qrcode',
					title: t('ce-pres-step-1-title'),
					body: t('ce-pres-step-1-body'),
				},
				{
					icon: 'broadcast',
					title: t('ce-pres-step-2-title'),
					body: t('ce-pres-step-2-body'),
				},
				{
					icon: 'users',
					title: t('ce-pres-step-3-title'),
					body: t('ce-pres-step-3-body'),
				},
			]
		: [
				{
					icon: 'device-desktop-plus',
					title: t('ce-vd-step-1-title'),
					body: t('ce-vd-step-1-body'),
				},
				{
					icon: 'devices',
					title: t('ce-vd-step-2-title'),
					body: t('ce-vd-step-2-body'),
				},
				{
					icon: 'arrows-right-left',
					title: t('ce-vd-step-3-title'),
					body: t('ce-vd-step-3-body'),
				},
			];

	const benefits: string[] = isTeams
		? [
				t('ce-pres-benefit-1'),
				t('ce-pres-benefit-2'),
				t('ce-pres-benefit-3'),
				t('ce-pres-benefit-4'),
			]
		: [
				t('ce-vd-benefit-1'),
				t('ce-vd-benefit-2'),
				t('ce-vd-benefit-3'),
				t('ce-vd-benefit-4'),
			];

	const handleDownload = (): void => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.OpenExternalLink,
			'https://deskreen.com/download',
		);
	};

	return (
		<div className="edition-preview" data-plan={plan}>
			<section className="edition-banner" data-plan={plan}>
				<div className="edition-banner__text">
					<span className="edition-eyebrow">
						<Icon name={isTeams ? 'users' : 'crown'} size={15} />
						<span>{isTeams ? 'Deskreen Teams' : 'Deskreen Pro'}</span>
					</span>
					<h2>
						{isTeams
							? t('ce-pres-preview-title')
							: t('ce-vd-preview-title')}
					</h2>
					<p>
						{isTeams
							? t('ce-pres-preview-lead')
							: t('ce-vd-preview-lead')}
					</p>
					<div className="edition-banner__actions">
						<button
							type="button"
							className="dk-button edition-get"
							data-plan={plan}
							onClick={handleDownload}
						>
							<Icon name={isTeams ? 'users' : 'crown'} size={18} />
							<span>{isTeams ? t('ce-get-teams') : t('ce-get-pro')}</span>
						</button>
						<button
							type="button"
							className="dk-button dk-button--tertiary"
							onClick={onOpenPlans}
						>
							<span>{t('ce-compare-plans')}</span>
						</button>
					</div>
				</div>
				<img
					src={artSrc}
					alt={isTeams ? t('ce-nav-presentation') : t('ce-nav-virtual-displays')}
				/>
			</section>

			<div className="edition-preview__columns">
				<section className="dk-card">
					<h3>{t('ce-how-it-works')}</h3>
					<ol className="edition-steps">
						{steps.map((step) => (
							<li key={step.title}>
								<span className="edition-tile" aria-hidden="true">
									<Icon name={step.icon} size={18} />
								</span>
								<div>
									<b>{step.title}</b>
									<span>{step.body}</span>
								</div>
							</li>
						))}
					</ol>
				</section>

				<section className="dk-card">
					<h3>
						{isTeams ? t('ce-included-in-teams') : t('ce-included-in-pro')}
					</h3>
					<ul className="edition-benefits">
						{benefits.map((item) => (
							<li key={item}>
								<Icon name="check" size={18} />
								<span>{item}</span>
							</li>
						))}
					</ul>
					<p className="edition-note">{t('ce-edition-download-note')}</p>
				</section>
			</div>
		</div>
	);
};

export default EditionPreviewView;
