import type React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	byId,
	type GroupId,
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
import { type TutorialTexts, useTutorialTexts } from '@renderer/tutorials/words';
import Icon from '@renderer/ui/Icon';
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
	onStuck: () => void;
}

interface GuidesProps {
	texts: TutorialTexts;
	done: readonly string[];
	onPlay: (id: string) => void;
}

const inGroup = (group: GroupId): TutorialDef[] =>
	TUTORIALS.filter((tutorial) => tutorial.group === group);

const VisualGuides: React.FC<GuidesProps> = ({ texts, done, onPlay }) => {
	const { t } = useTranslation();
	const [group, setGroup] = useState<GroupId | null>(null);
	const chips = [
		{ id: null, name: t('shell-devices-all'), count: TUTORIALS.length },
		...GROUPS.map(({ id, key }) => ({
			id,
			name: t(key),
			count: inGroup(id).length,
		})),
	];
	return (
		<>
			<div
				className="ob-vg-filters"
				role="group"
				aria-label={t('onboarding-filter-guides')}
			>
				{chips.map(({ id, name, count }) => (
					<button
						key={name}
						type="button"
						className="ob-vg-chip"
						aria-pressed={group === id}
						onClick={() => setGroup(id)}
					>
						{`${name} (${count})`}
					</button>
				))}
			</div>
			<div className="ob-vg-list">
				{(group ? inGroup(group) : TUTORIALS).map((tutorial) => (
					<section className="ob-vg-card" key={tutorial.id}>
						<header className="ob-vg-head">
							<span className="ob-tile" aria-hidden="true">
								<Icon name={tutorial.icon} size={20} />
							</span>
							<div className="ob-vg-head-text">
								<h3>{t(`tutorial-${tutorial.id}-name`)}</h3>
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
									className="dk-button dk-button--primary dk-button--sm"
									onClick={() => onPlay(tutorial.id)}
								>
									<Icon name="player-play" size={15} />
									{t('onboarding-mode-practice')}
								</button>
							</div>
						</header>
						<TutorialSteps tutorial={tutorial} texts={texts} />
					</section>
				))}
			</div>
		</>
	);
};

const Practice: React.FC<GuidesProps> = ({
	texts: { words, translate },
	done,
	onPlay,
}) => {
	const { t } = useTranslation();
	const next = byId(ORDER.find((id) => !done.includes(id)) ?? '');
	const length = (tutorial: TutorialDef): string =>
		t('onboarding-n-min', { n: tutorial.min });
	return (
		<>
			{next ? (
				<section className="ob-feat">
					<div className="ob-feat-l">
						<small className="ob-eye">
							{t(
								done.length > 0
									? 'onboarding-next-for-you'
									: 'onboarding-start-with-this-one',
							)}
						</small>
						<h2>{t(`tutorial-${next.id}-name`)}</h2>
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
				const list = inGroup(group).filter(({ id }) => id !== 'hello');
				const finished = list.filter(({ id }) => done.includes(id)).length;
				return (
					<div key={group}>
						<div className="ob-gh">
							<h3>{t(key)}</h3>
							{finished > 0 && (
								<small>
									{t('onboarding-n-of-total-done', {
										n: finished,
										total: list.length,
									})}
								</small>
							)}
						</div>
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
										</div>
										<div className="ob-card-b">
											<b>{t(`tutorial-${tutorial.id}-name`)}</b>
											<span>{translate(tutorial.line)}</span>
											<small>
												<Icon name={isDone ? 'check' : 'clock'} size={14} />
												<span>{isDone ? t('shell-done') : length(tutorial)}</span>
											</small>
										</div>
									</button>
								);
							})}
						</div>
					</div>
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
	onStuck,
}) => {
	const { t } = useTranslation();
	const texts = useTutorialTexts();
	const done = useDoneTutorials();
	const { isHidden } = useFirstSteps();
	const [mode, setMode] = useState<'practice' | 'visual'>('practice');
	const [playing, setPlaying] = useState(request?.id ?? null);
	const tutorial = playing ? byId(playing) : undefined;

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

			{mode === 'visual' ? (
				<VisualGuides texts={texts} done={done} onPlay={setPlaying} />
			) : (
				<Practice texts={texts} done={done} onPlay={setPlaying} />
			)}

			<div className="ob-gh">
				<h3>{t('onboarding-words-you-will-meet')}</h3>
			</div>
			<dl className="ob-words">
				<div>
					<Icon name="app-window" size={20} />
					<dt>{t('shell-presentation-source')}</dt>
					<dd>{t('onboarding-word-source')}</dd>
				</div>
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
				/>
			)}
		</section>
	);
};

export default TutorialsView;
