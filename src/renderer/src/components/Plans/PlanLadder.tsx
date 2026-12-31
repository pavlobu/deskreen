import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon, { type IconName } from '@renderer/ui/Icon';
import {
	getEverythingIn,
	getPlanDevicesText,
	getPlanName,
	PLAN_DEVICES,
	PLAN_ICONS,
	PLANS,
} from '@renderer/ui/plans';
import { PlanButton } from './PlanButton';

const PERKS: { icon: IconName; text: string }[] = [
	{ icon: 'pointer', text: 'edition-benefit-control' },
	{ icon: 'device-desktop-plus', text: 'edition-benefit-displays' },
	{ icon: 'lock', text: 'edition-b-password' },
];

/** shown when the one place of the community edition is taken: what every edition has room for */
const PlanLadder: React.FC = () => {
	const { t } = useTranslation();
	return (
		<section className="dk-card plan-ladder" aria-labelledby="plan-ladder-title">
			<div className="plan-ladder__head">
				<h3 id="plan-ladder-title">{t('ce-ladder-title')}</h3>
				<p>{t('ce-ladder-lead')}</p>
			</div>

			<ol className="plan-ladder__steps">
				{PLANS.map((plan) => {
					const devices = PLAN_DEVICES[plan];
					return (
						<li key={plan} data-plan={plan}>
							<header>
								<span
									className="edition-tile"
									data-plan={plan}
									aria-hidden="true"
								>
									<Icon name={PLAN_ICONS[plan]} size={17} />
								</span>
								<b>{getPlanName(plan, t)}</b>
							</header>
							<strong aria-hidden="true" translate="no">
								{Number.isFinite(devices) ? devices : '∞'}
							</strong>
							<span className="plan-ladder__room" aria-hidden="true">
								<i className={plan === 'community' ? 'is-full' : undefined} />
							</span>
							<p>{getPlanDevicesText(plan, t)}</p>
							{plan === 'community' ? null : (
								<p className="ce-plan-includes">
									<Icon name="check" size={16} />
									<span>{getEverythingIn(plan, t)}</span>
								</p>
							)}
							{plan === 'community' ? (
								<span className="edition-plan__state">
									{t('ce-current-plan')}
								</span>
							) : (
								<PlanButton plan={plan} isSmall id={`plan-ladder-${plan}`} />
							)}
						</li>
					);
				})}
			</ol>

			<div className="plan-ladder__perks">
				<b>{t('ce-perks-title')}</b>
				<ul>
					{PERKS.map(({ icon, text }) => (
						<li key={text}>
							<Icon name={icon} size={18} />
							<span>{t(text)}</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
};

export default PlanLadder;
