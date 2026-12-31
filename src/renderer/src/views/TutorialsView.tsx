import type React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlanBadge, PlanButton } from '@renderer/components/Plans/PlanButton';
import {
	byId,
	getClosingScene,
	GROUPS,
	ORDER,
	type RealPage,
	type TutorialDef,
	TUTORIALS,
} from '@renderer/tutorials/content';
import Player from '@renderer/tutorials/Player';
import { StageView } from '@renderer/tutorials/StageView';
import TutorialSteps from '@renderer/tutorials/TutorialSteps';
import {
	type TutorialTexts,
	useTutorialTexts,
} from '@renderer/tutorials/words';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { getPlanName, PLAN_ICONS, type Plan } from '@renderer/ui/plans';
import {
	markTutorialDone,
	setFirstStepsHidden,
	useDoneTutorials,
	useFirstSteps,
} from '@renderer/ui/sharingHistory';

export interface TutorialRequest {
	id: string;
}

interface TutorialsViewProps {
	request: TutorialRequest | null;
	onOpenTrustedDevices: () => void;
	onOpenCursorHighlight: () => void;
	onOpenVideoSettings: () => void;
	onStartTour: () => void;
	onOpenPlans: () => void;
	onStuck: () => void;
}

interface GuidesProps {
	/** the tutorials of the chosen plan, or all */
	tutorials: readonly TutorialDef[];
	texts: TutorialTexts;
	done: readonly string[];
	onPlay: (id: string) => void;
}

const FILTERS = (['community', 'pro', 'teams'] as const).map((plan) => ({
	plan,
	tutorials: TUTORIALS.filter((tutorial) => tutorial.plan === plan),
}));

const WORDS: { icon: IconName; term: string; text: string; plan?: Plan }[] = [
	{
		icon: 'app-window',
		term: 'shell-presentation-source',
		text: 'onboarding-word-source',
	},
	{
		icon: 'shield-check',
		term: 'onboarding-trusted-device',
		text: 'onboarding-word-trusted',
		plan: 'pro',
	},
	{
		icon: 'device-desktop-plus',
		term: 'ce-nav-virtual-displays',
		text: 'onboarding-word-virtual',
		plan: 'pro',
	},
	{
		icon: 'users',
		term: 'logs-source-viewer',
		text: 'onboarding-word-viewer',
		plan: 'teams',
	},
];

/** what stands above the tutorials of a bigger plan */
const PlanHead: React.FC<{ plan: 'pro' | 'teams'; title: string }> = ({
	plan,
	title,
}) => {
	const { t } = useTranslation();
	return (
		<header className="ob-plan-head">
			<span className="edition-tile" data-plan={plan} aria-hidden="true">
				<Icon name={PLAN_ICONS[plan]} size={20} />
			</span>
			<div>
				<h3>
					<span>{title}</span>
					<PlanBadge plan={plan} />
				</h3>
				<p>{t(`ce-tut-${plan}-lead`)}</p>
			</div>
			<PlanButton plan={plan} />
		</header>
	);
};

const VisualGuides: React.FC<GuidesProps> = ({
	tutorials,
	texts,
	done,
	onPlay,
}) => {
	const { t } = useTranslation();
	return (
		<div className="ob-vg-list">
			{tutorials.map((tutorial) => (
				<section
					className="ob-vg-card"
					key={tutorial.id}
					data-plan={tutorial.plan}
				>
					<header className="ob-vg-head">
						<span className="ob-tile" aria-hidden="true">
							<Icon name={tutorial.icon} size={20} />
						</span>
						<div className="ob-vg-head-text">
							<h3>
								<span>{t(`tutorial-${tutorial.id}-name`)}</span>
								{tutorial.plan !== 'community' && (
									<PlanBadge plan={tutorial.plan} />
								)}
							</h3>
							<p>{texts.translate(tutorial.line)}</p>
						</div>
						<div className="ob-vg-head-acts">
							{done.includes(tutorial.id) && (
								<span className="dk-pill dk-pill--ok">
									<Icon name="check" size={14} />
									{t('shell-done')}
								</span>
							)}
							<button
								type="button"
								className={`dk-button dk-button--sm dk-button--${tutorial.plan === 'community' ? 'primary' : 'secondary'}`}
								onClick={() => onPlay(tutorial.id)}
							>
								<Icon name="player-play" size={15} />
								{t('onboarding-mode-practice')}
							</button>
							{tutorial.plan !== 'community' && (
								<PlanButton plan={tutorial.plan} isSmall />
							)}
						</div>
					</header>
					<TutorialSteps tutorial={tutorial} texts={texts} />
				</section>
			))}
		</div>
	);
};

const Practice: React.FC<GuidesProps> = ({
	tutorials,
	texts: { words, translate },
	done,
	onPlay,
}) => {
	const { t } = useTranslation();
	const next = byId(
		ORDER.find(
			(id) => !done.includes(id) && tutorials.some((item) => item.id === id),
		) ?? '',
	);
	const length = (tutorial: TutorialDef): string =>
		t('onboarding-n-min', { n: tutorial.min });
	return (
		<>
			{next ? (
				<section className="ob-feat" data-plan={next.plan}>
					<div className="ob-feat-l">
						<small className="ob-eye">
							{t(
								done.length > 0
									? 'onboarding-next-for-you'
									: 'onboarding-start-with-this-one',
							)}
						</small>
						<h2>
							<span>{t(`tutorial-${next.id}-name`)}</span>
							{next.plan !== 'community' && <PlanBadge plan={next.plan} />}
						</h2>
						<p className="ob-p">{translate(next.line)}</p>
						<div className="ob-acts">
							<button
								type="button"
								className="dk-button dk-button--primary"
								onClick={() => onPlay(next.id)}
							>
								<Icon name="player-play" size={18} />
								<span>{t('onboarding-start')}</span>
							</button>
							<span className="ob-meta">
								<Icon name="clock" size={15} />
								<span>
									{`${length(next)} · ${t('onboarding-n-steps', { n: next.steps.length })}`}
								</span>
							</span>
						</div>
					</div>
					<div className="ob-feat-r">
						<StageView scene={getClosingScene(next.id)} words={words} isLive />
					</div>
				</section>
			) : (
				<section className="ob-feat all">
					<span className="ob-ring full" aria-hidden="true">
						<Icon name="check" size={24} />
					</span>
					<div>
						<h2>{t('onboarding-you-have-seen-them-all')}</h2>
						<p className="ob-p">
							{t('onboarding-come-back-any-time-they-stay-here')}
						</p>
					</div>
				</section>
			)}
			{GROUPS.map(({ id: group, key }) => {
				const list = tutorials.filter(
					(item) => item.group === group && item.id !== 'hello',
				);
				if (list.length === 0) return null;
				const { plan } = list[0];
				const finished = list.filter(({ id }) => done.includes(id)).length;
				return (
					<section
						key={group}
						className={plan === 'community' ? undefined : 'ob-plan-group'}
						data-plan={plan}
					>
						{plan === 'pro' || plan === 'teams' ? (
							<PlanHead plan={plan} title={t(key)} />
						) : (
							<div className="ob-gh">
								<h3>{t(key)}</h3>
								<small>
									{finished > 0
										? t('onboarding-n-of-total-done', {
												n: finished,
												total: list.length,
											})
										: t('ce-included-in-ce')}
								</small>
							</div>
						)}
						<div className="ob-grid">
							{list.map((tutorial) => {
								const isDone = done.includes(tutorial.id);
								return (
									<button
										key={tutorial.id}
										type="button"
										className={`ob-card${isDone ? ' is-done' : ''}`}
										onClick={() => onPlay(tutorial.id)}
									>
										<div className="ob-thumb">
											<StageView
												scene={getClosingScene(tutorial.id)}
												words={words}
												zoom={0.9}
												isThumb
											/>
											{plan !== 'community' && <PlanBadge plan={plan} />}
										</div>
										<div className="ob-card-b">
											<b>{t(`tutorial-${tutorial.id}-name`)}</b>
											<span>{translate(tutorial.line)}</span>
											<small>
												<Icon name={isDone ? 'check' : 'clock'} size={14} />
												<span>
													{isDone ? t('shell-done') : length(tutorial)}
												</span>
											</small>
										</div>
									</button>
								);
							})}
							{plan === 'teams' && (
								<div className="ob-more-room" data-plan="conference">
									<span
										className="edition-tile"
										data-plan="conference"
										aria-hidden="true"
									>
										<Icon name={PLAN_ICONS.conference} size={20} />
									</span>
									<b>{t('ce-tut-conf-title')}</b>
									<p>{t('ce-tut-conf-text')}</p>
									<PlanButton plan="conference" isSmall />
								</div>
							)}
						</div>
					</section>
				);
			})}
		</>
	);
};

const TutorialsView: React.FC<TutorialsViewProps> = ({
	request,
	onOpenTrustedDevices,
	onOpenCursorHighlight,
	onOpenVideoSettings,
	onStartTour,
	onOpenPlans,
	onStuck,
}) => {
	const { t } = useTranslation();
	const texts = useTutorialTexts();
	const done = useDoneTutorials();
	const { isHidden } = useFirstSteps();
	const [mode, setMode] = useState<'practice' | 'visual'>('practice');
	const [playing, setPlaying] = useState(request?.id ?? null);
	const [filter, setFilter] = useState<Plan | null>(null);
	const tutorial = playing ? byId(playing) : undefined;
	const tutorials =
		FILTERS.find(({ plan }) => plan === filter)?.tutorials ?? TUTORIALS;

	const openReal = (page: RealPage): void => {
		setPlaying(null);
		if (page === 'cursor') onOpenCursorHighlight();
		else if (page === 'video') onOpenVideoSettings();
		else onOpenTrustedDevices();
	};

	return (
		<section className="ob-lib" aria-label={t('onboarding-tutorials')}>
			<section className="ob-tour-banner" aria-labelledby="tour-banner-title">
				<span className="ob-tour-banner__icon" aria-hidden="true">
					<Icon name="compass" size={24} />
				</span>
				<div className="ob-tour-banner__text">
					<h2 id="tour-banner-title">{t('onboarding-tour-title')}</h2>
					<p>{t('onboarding-tour-banner-text')}</p>
				</div>
				<button
					type="button"
					className="dk-button dk-button--primary"
					onClick={onStartTour}
				>
					<Icon name="compass" size={18} />
					<span>{t('onboarding-tour-button')}</span>
				</button>
			</section>

			<div className="ob-lib-top">
				<p>{t('onboarding-try-everything-here-first-nothing-you-press')}</p>
				<div className="ob-lib-tools">
					<div
						className="dk-segmented"
						role="radiogroup"
						aria-label={t('onboarding-view-mode')}
					>
						{(['practice', 'visual'] as const).map((option) => (
							<button
								key={option}
								type="button"
								role="radio"
								className="dk-segmented__option"
								aria-checked={mode === option}
								onClick={() => setMode(option)}
							>
								<Icon
									name={option === 'practice' ? 'player-play' : 'layout-grid'}
									size={15}
								/>
								<span>{t(`onboarding-mode-${option}`)}</span>
							</button>
						))}
					</div>
					<div className="ob-welcome-toggle">
						<label
							className="ob-welcome-toggle__label"
							htmlFor="show-tutorials-on-welcome"
						>
							{t('onboarding-show-on-welcome')}
						</label>
						<button
							id="show-tutorials-on-welcome"
							type="button"
							role="switch"
							className="dk-switch dk-switch--sm"
							aria-checked={!isHidden}
							onClick={() => setFirstStepsHidden(!isHidden)}
						>
							<span className="dk-switch__knob" aria-hidden="true" />
						</button>
					</div>
				</div>
			</div>

			<div
				className="ob-vg-filters"
				role="group"
				aria-label={t('onboarding-filter-guides')}
			>
				<button
					type="button"
					className="ob-vg-chip"
					aria-pressed={filter === null}
					onClick={() => setFilter(null)}
				>
					{`${t('shell-devices-all')} (${TUTORIALS.length})`}
				</button>
				{FILTERS.map(({ plan, tutorials: { length } }) => (
					<button
						key={plan}
						type="button"
						className="ob-vg-chip"
						data-plan={plan}
						aria-pressed={filter === plan}
						onClick={() => setFilter(plan)}
					>
						<Icon name={PLAN_ICONS[plan]} size={16} />
						{`${getPlanName(plan, t)} (${length})`}
					</button>
				))}
			</div>

			{mode === 'visual' ? (
				<VisualGuides
					tutorials={tutorials}
					texts={texts}
					done={done}
					onPlay={setPlaying}
				/>
			) : (
				<Practice
					tutorials={tutorials}
					texts={texts}
					done={done}
					onPlay={setPlaying}
				/>
			)}

			<div className="ob-gh">
				<h3>{t('onboarding-words-you-will-meet')}</h3>
			</div>
			<dl className="ob-words">
				{WORDS.map(({ icon, term, text, plan }) => (
					<div key={term}>
						<Icon name={icon} size={20} />
						<dt>
							{t(term)}
							{plan && <PlanBadge plan={plan} />}
						</dt>
						<dd>{t(text)}</dd>
					</div>
				))}
			</dl>

			<div className="ob-foot">
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					onClick={onStuck}
				>
					<Icon name="help-circle" size={17} />
					<span>{t('onboarding-my-device-does-not-connect')}</span>
				</button>
				{done.includes('hello') && (
					<button
						type="button"
						className="dk-button dk-button--secondary dk-button--sm"
						onClick={() => setPlaying('hello')}
					>
						<Icon name="player-play" size={17} />
						<span>{t('tutorial-hello-name')}</span>
					</button>
				)}
			</div>

			{tutorial && (
				<Player
					key={tutorial.id}
					tutorial={tutorial}
					texts={texts}
					done={done}
					onClose={() => setPlaying(null)}
					onDone={markTutorialDone}
					onPlay={setPlaying}
					onReal={openReal}
					onOpenPlans={() => {
						setPlaying(null);
						onOpenPlans();
					}}
				/>
			)}
		</section>
	);
};

export default TutorialsView;
