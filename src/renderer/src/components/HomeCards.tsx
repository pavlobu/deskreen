import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toLocaleTag } from '@renderer/components/NoteList';
import { byId, getClosingScene } from '@renderer/tutorials/content';
import {
	prefersReducedMotion,
	StageView,
} from '@renderer/tutorials/StageView';
import { useTutorialTexts } from '@renderer/tutorials/words';
import Icon from '@renderer/ui/Icon';
import {
	getDeviceIcon,
	setFirstStepsHidden,
	useDoneTutorials,
	useFirstSteps,
	useRecentDevices,
} from '@renderer/ui/sharingHistory';

const MAX_SHOWN = 3;

function formatDay(at: number, language: string): string {
	const start = (time: number): number => new Date(time).setHours(0, 0, 0, 0);
	const days = Math.round((start(Date.now()) - start(at)) / 86_400_000);
	if (days > 6) return new Date(at).toLocaleDateString(language);
	return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
		-days,
		'day',
	);
}

export const RecentDevices: React.FC<{ onManage: () => void }> = ({
	onManage,
}) => {
	const { t, i18n } = useTranslation();
	const devices = useRecentDevices().slice(0, MAX_SHOWN);
	const language = toLocaleTag(i18n.language);
	if (devices.length === 0) return null;
	return (
		<section className="dk-card ce-recent" aria-labelledby="home-recent-title">
			<div className="ce-card-head">
				<h2 id="home-recent-title">{t('home-recent')}</h2>
				<button type="button" className="ce-link" onClick={onManage}>
					{t('home-manage')}
				</button>
			</div>
			<ul>
				{devices.map(({ name, browser, at }) => (
					<li key={`${name}-${browser}`}>
						<span className="ce-setting-icon" aria-hidden="true">
							<Icon name={getDeviceIcon(name)} size={18} />
						</span>
						<span className="ce-recent__text">
							<b translate="no">
								{browser && browser !== name ? `${name} · ${browser}` : name}
							</b>
							<span>{t('home-last', { date: formatDay(at, language) })}</span>
						</span>
						<span className="ce-recent__note">{t('ce-asks-every-time')}</span>
					</li>
				))}
			</ul>
		</section>
	);
};

const GOALS = [
	{
		id: 'first-share',
		icon: 'qrcode',
		title: 'first-visit-first-share',
		text: 'first-visit-first-share-text',
	},
	{
		id: 'tv',
		icon: 'device-desktop',
		title: 'tutorial-tv-name',
		text: 'first-visit-tv-text',
	},
	{
		id: 'one-window',
		icon: 'app-window',
		title: 'tutorial-one-window-name',
		text: 'first-visit-one-window-text',
	},
] as const;
const NEXT_GOAL_MS = 5200;

/** Asks before the tutorials leave the first page. */
const HideQuestion: React.FC<{ onKeep: () => void }> = ({ onKeep }) => {
	const { t } = useTranslation();
	return createPortal(
		<aside
			className="ob-top-popup"
			role="alertdialog"
			aria-labelledby="hide-tutorials-title"
			aria-describedby="hide-tutorials-text"
			onKeyDown={(event) => {
				if (event.key === 'Escape') onKeep();
			}}
		>
			<span className="ob-top-popup__icon" aria-hidden="true">
				<Icon name="school" size={18} />
			</span>
			<div className="ob-top-popup__text">
				<b id="hide-tutorials-title">{t('onboarding-hide-welcome-confirm')}</b>
				<small id="hide-tutorials-text">
					{t('onboarding-hide-welcome-hint')}
				</small>
			</div>
			<div className="ob-top-popup__actions">
				<button
					type="button"
					className="dk-button dk-button--primary dk-button--sm"
					autoFocus
					onClick={() => setFirstStepsHidden(true)}
				>
					{t('onboarding-yes')}
				</button>
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					onClick={onKeep}
				>
					{t('onboarding-no')}
				</button>
			</div>
		</aside>,
		document.querySelector('.dk-main') ?? document.body,
	);
};

const HideButton: React.FC<{ className?: string }> = ({ className = '' }) => {
	const { t } = useTranslation();
	const [isAsking, setIsAsking] = useState(false);
	const label = t('onboarding-close-welcome-tutorials');
	return (
		<>
			<button
				type="button"
				className={`dk-icon-button ${className}`}
				aria-label={label}
				title={label}
				onClick={() => setIsAsking(true)}
			>
				<Icon name="x" size={18} />
			</button>
			{isAsking ? <HideQuestion onKeep={() => setIsAsking(false)} /> : null}
		</>
	);
};

export const FirstVisit: React.FC<{ onPlay: (id: string) => void }> = ({
	onPlay,
}) => {
	const { t } = useTranslation();
	const { words } = useTutorialTexts();
	const [selected, setSelected] = useState(0);
	const [isPaused, setIsPaused] = useState(prefersReducedMotion);
	const goals = useRef<HTMLDivElement>(null);
	const goal = GOALS[selected];

	// the picture shows one goal after the other until somebody takes over
	useEffect(() => {
		if (isPaused) return;
		const timer = setInterval(
			() => setSelected((current) => (current + 1) % GOALS.length),
			NEXT_GOAL_MS,
		);
		return () => clearInterval(timer);
	}, [isPaused]);

	const onKeyDown = (event: React.KeyboardEvent): void => {
		const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
			event.key
		];
		if (!step) return;
		event.preventDefault();
		const next = (selected + step + GOALS.length) % GOALS.length;
		setSelected(next);
		goals.current?.querySelectorAll('button')[next]?.focus();
	};

	return (
		<section className="ob-hero" aria-labelledby="first-visit-title">
			<HideButton className="ob-hero-close" />
			<div className="ob-hero-l">
				<h2 id="first-visit-title">
					{t('onboarding-what-do-you-want-to-do-first')}
				</h2>
				<p className="ob-p">{t('onboarding-pick-one-you-can-try-it-here')}</p>
				<div
					ref={goals}
					className="ob-goals"
					role="radiogroup"
					aria-labelledby="first-visit-title"
					onKeyDown={onKeyDown}
				>
					{GOALS.map(({ id, icon, title, text }, index) => (
						<button
							key={id}
							type="button"
							role="radio"
							className={`ob-goal${index === selected ? ' is-on' : ''}`}
							aria-checked={index === selected}
							tabIndex={index === selected ? 0 : -1}
							onClick={() => setSelected(index)}
							onDoubleClick={() => onPlay(id)}
							onPointerEnter={() => setIsPaused(true)}
							onFocus={() => setIsPaused(true)}
						>
							<span className="ob-tile" aria-hidden="true">
								<Icon name={icon} size={20} />
							</span>
							<span>
								<b>{t(title)}</b>
								<small>{t(text)}</small>
							</span>
							<i aria-hidden="true" />
						</button>
					))}
				</div>
				<div className="ob-acts">
					<button
						type="button"
						className="dk-button dk-button--primary"
						onClick={() => onPlay(goal.id)}
					>
						<span>{t('onboarding-show-me-how')}</span>
						<small>{t('onboarding-n-min', { n: byId(goal.id)?.min })}</small>
					</button>
					<button
						type="button"
						className="dk-button dk-button--secondary"
						onClick={() => onPlay('hello')}
					>
						<Icon name="player-play" size={17} />
						<span>{t('onboarding-30-second-intro')}</span>
					</button>
				</div>
			</div>
			<div className="ob-hero-r">
				<div className="ob-win">
					<StageView scene={getClosingScene(goal.id)} words={words} isLive />
				</div>
			</div>
		</section>
	);
};

const RING_LENGTH = 2 * Math.PI * 17;

interface GettingStartedProps {
	onShowMe: (tutorial: string) => void;
	onDoItNow: () => void;
}

/** A line gets its check when the person has really done it. */
export const GettingStarted: React.FC<GettingStartedProps> = ({
	onShowMe,
	onDoItNow,
}) => {
	const { t } = useTranslation();
	const { hasSharedScreen, hasSharedWindow, isHidden } = useFirstSteps();
	const doneTutorials = useDoneTutorials();
	const steps = [
		{
			id: 'hello',
			title: t('getting-started-hello'),
			isDone: doneTutorials.includes('hello'),
		},
		{
			id: 'first-share',
			title: t('getting-started-first-share'),
			isDone: hasSharedScreen,
		},
		{
			id: 'one-window',
			title: t('tutorial-one-window-name'),
			isDone: hasSharedWindow,
		},
	];
	const done = steps.filter((step) => step.isDone).length;
	if (isHidden || done === steps.length) return null;
	const next = steps.find((step) => !step.isDone)?.id;
	return (
		<section className="ob-start" aria-labelledby="home-started-title">
			<div className="ob-start-top">
				<span className="ob-ring">
					<svg viewBox="0 0 44 44" width="48" height="48" aria-hidden="true">
						<circle cx="22" cy="22" r="17" className="a" />
						<circle
							cx="22"
							cy="22"
							r="17"
							className="b"
							strokeDasharray={`${(RING_LENGTH * done) / steps.length} ${RING_LENGTH}`}
							transform="rotate(-90 22 22)"
						/>
					</svg>
					<b>{`${done}/${steps.length}`}</b>
				</span>
				<div className="ob-start-h">
					<b id="home-started-title">{t('onboarding-getting-started')}</b>
					<small>{t('onboarding-a-line-gets-its-check-when-you')}</small>
				</div>
				<HideButton />
			</div>
			<ol className="ob-lines">
				{steps.map(({ id, title, isDone }) => (
					<li key={id} className={isDone ? 'is-done' : id === next ? 'is-on' : ''}>
						<span className="ob-dot" aria-hidden="true">
							{isDone ? <Icon name="check" size={14} /> : null}
						</span>
						<b>{title}</b>
						{isDone ? (
							<small>{t('shell-done')}</small>
						) : (
							<div className="ob-line-acts">
								<button
									type="button"
									className="ob-link"
									onClick={() => onShowMe(id)}
								>
									{t('onboarding-show-me')}
								</button>
								{id === 'hello' ? null : (
									<button
										type="button"
										className={`dk-button dk-button--sm dk-button--${id === next ? 'primary' : 'secondary'}`}
										onClick={onDoItNow}
									>
										{t('onboarding-do-it-now')}
									</button>
								)}
							</div>
						)}
					</li>
				))}
			</ol>
		</section>
	);
};
