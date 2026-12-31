import type React from 'react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FIRST_OF_PLAN } from '@renderer/tutorials/content';
import Icon, { type IconName } from '@renderer/ui/Icon';
import {
	getPlanBenefits,
	getPlanDevicesText,
	getPlanFor,
	getPlanName,
	PLAN_DEVICES,
	PLAN_ICONS,
	PLANS,
	type Plan,
} from '@renderer/ui/plans';
import { PlanButton } from './PlanButton';

const NO_LIMIT = Number.POSITIVE_INFINITY;
const STOPS = [1, 2, 3, 4, 5, 8, 12, 16, 20, 25, NO_LIMIT];
const SCREENS: IconName[] = [
	'device-tablet',
	'device-mobile',
	'device-laptop',
	'device-desktop',
	'device-mobile',
];
const SEATS = 30;

interface PlanExplorerProps {
	/** the plan that is shown first */
	start?: Plan;
	onOpenTutorial: (id: string) => void;
}

/** "How many devices should see your screen?" the slider answers with the edition that fits. */
const PlanExplorer: React.FC<PlanExplorerProps> = ({
	start = 'pro',
	onOpenTutorial,
}) => {
	const { t } = useTranslation();
	const id = useId();
	const [devices, setDevices] = useState(PLAN_DEVICES[start]);
	const plan = getPlanFor(devices);
	const stop = Math.max(0, STOPS.indexOf(devices));
	const shown = devices === NO_LIMIT ? '∞' : String(devices);
	const seen = Math.min(devices, SEATS);

	return (
		<section
			className="dk-card plan-explorer"
			data-plan={plan}
			aria-labelledby={`${id}title`}
		>
			<div className="plan-explorer__head">
				<div>
					<h2 id={`${id}title`}>{t('ce-explore-title')}</h2>
					<p>{t('ce-explore-lead')}</p>
				</div>
				<div
					className="plan-explorer__tabs"
					role="radiogroup"
					aria-label={t('ce-compare-plans')}
				>
					{PLANS.map((item) => (
						<button
							key={item}
							type="button"
							role="radio"
							aria-checked={item === plan}
							data-plan={item}
							onClick={() => setDevices(PLAN_DEVICES[item])}
						>
							<Icon name={PLAN_ICONS[item]} size={16} />
							<span>{getPlanName(item, t)}</span>
						</button>
					))}
				</div>
			</div>

			<div className="plan-explorer__ask">
				<div className="plan-explorer__scene" aria-hidden="true">
					<span className="plan-explorer__host">
						<Icon name="device-desktop" size={34} />
					</span>
					<span className="plan-explorer__beam" />
					<span className="plan-explorer__seats">
						{Array.from({ length: SEATS }, (_, seat) => (
							<i
								key={seat}
								className={seat < seen ? 'is-on' : undefined}
								style={{ transitionDelay: `${(seat % 10) * 18}ms` }}
							>
								<Icon name={SCREENS[seat % SCREENS.length]} size={17} />
							</i>
						))}
					</span>
				</div>

				<div className="plan-explorer__slider">
					<output htmlFor={`${id}range`} translate="no">
						{shown}
					</output>
					<div className="look-slider">
						<span className="look-slider__track">
							<span className="look-slider__ticks" aria-hidden="true">
								{STOPS.map((value) => (
									<i
										key={value}
										data-standard={
											PLANS.some((item) => PLAN_DEVICES[item] === value)
												? ''
												: undefined
										}
									/>
								))}
							</span>
							<input
								id={`${id}range`}
								type="range"
								min={0}
								max={STOPS.length - 1}
								step={1}
								value={stop}
								aria-labelledby={`${id}title`}
								aria-valuetext={`${shown}, ${getPlanName(plan, t)}`}
								style={{
									['--fill' as string]: `${(stop / (STOPS.length - 1)) * 100}%`,
								}}
								onChange={(event) => {
									const next = STOPS[Number(event.target.value)];
									if (next !== undefined) setDevices(next);
								}}
							/>
						</span>
					</div>
				</div>
			</div>

			<div className="plan-explorer__answer">
				{/* the key plays the way in again for every plan */}
				<div className="plan-explorer__plan" key={plan} aria-live="polite">
					<h3>
						<span>{getPlanDevicesText(plan, t)}</span>
					</h3>
					<p>{t(`edition-who-${plan}`)}</p>
					<ul className="edition-benefits" data-plan={plan}>
						{getPlanBenefits(plan, t).map((text) => (
							<li key={text}>
								<Icon name="check" size={18} />
								<span>{text}</span>
							</li>
						))}
					</ul>
				</div>

				<div className="plan-explorer__action">
					{plan === 'community' ? (
						<span className="edition-plan__state">
							{`${t('ce-current-plan')} · ${t('edition-free')}`}
						</span>
					) : (
						<PlanButton plan={plan} />
					)}
					{plan === 'pro' || plan === 'teams' ? (
						<button
							type="button"
							className="dk-button dk-button--secondary"
							onClick={() => onOpenTutorial(FIRST_OF_PLAN[plan])}
						>
							<Icon name="player-play" size={17} />
							<span>{t('ce-tut-try')}</span>
						</button>
					) : null}
				</div>
			</div>
		</section>
	);
};

export default PlanExplorer;
