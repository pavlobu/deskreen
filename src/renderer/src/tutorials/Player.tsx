import type React from 'react';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import {
	byId,
	lastView,
	mix,
	ORDER,
	type RealPage,
	type StageScene,
	type TutorialDef,
} from './content';
import { prefersReducedMotion, type StageHandle, StageView } from './StageView';
import TutorialSteps from './TutorialSteps';
import type { TutorialTexts } from './words';

const CHEER_MS = 2600;
const PRESS_MS = 240;
const RESULT_MS = 1500;

interface PlayerProps {
	tutorial: TutorialDef;
	texts: TutorialTexts;
	done: readonly string[];
	onClose: () => void;
	onDone: (id: string) => void;
	onPlay: (id: string) => void;
	onReal: (page: RealPage) => void;
}

/** Plays one tutorial over the whole window. Nothing in it touches the real sharing. */
const Player: React.FC<PlayerProps> = ({
	tutorial,
	texts: { words, translate },
	done,
	onClose,
	onDone,
	onPlay,
	onReal,
}) => {
	const { t } = useTranslation();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const stageRef = useRef<StageHandle>(null);
	const stepsRef = useRef<HTMLOListElement>(null);
	const timersRef = useRef<number[]>([]);
	const isBusyRef = useRef(false);
	const [index, setIndex] = useState(0);
	const [scene, setScene] = useState<StageScene>(() => ({
		...tutorial.steps[0].at,
		reset: 1,
	}));
	const [isOverview, setIsOverview] = useState(false);
	const [isCheering, setIsCheering] = useState(false);

	const { steps } = tutorial;
	const step = steps.at(index);
	const isEnd = index >= steps.length;
	const title = t(`tutorial-${tutorial.id}-name`);

	const clearTimers = useCallback(() => {
		timersRef.current.forEach((timer) => window.clearTimeout(timer));
		timersRef.current = [];
		isBusyRef.current = false;
	}, []);
	const later = useCallback((ms: number, action: () => void) => {
		timersRef.current.push(
			window.setTimeout(action, prefersReducedMotion() ? 0 : ms),
		);
	}, []);

	useLayoutEffect(() => {
		if (!dialogRef.current?.open) dialogRef.current?.showModal();
	}, []);

	useEffect(() => {
		if (isOverview) return;
		clearTimers();
		if (isEnd) {
			setScene({ ...lastView(tutorial), tap: null });
			setIsCheering(!prefersReducedMotion());
			later(CHEER_MS, () => setIsCheering(false));
			return clearTimers;
		}
		const current = steps[index];
		setIsCheering(false);
		setScene({ ...current.at, reset: 1 });
		let wait = 0;
		for (const [ms, part] of current.beats ?? []) {
			wait += ms;
			later(wait, () => setScene(mix(current.at, part)));
		}
		if (current.at.tap) {
			later(40, () => {
				if (!stepsRef.current?.contains(document.activeElement))
					stageRef.current?.focusTarget();
			});
		}
		const line = stepsRef.current?.querySelector<HTMLElement>('.is-on');
		if (line && stepsRef.current)
			stepsRef.current.scrollTop = Math.max(0, line.offsetTop - 70);
		return clearTimers;
	}, [tutorial, steps, index, isEnd, isOverview, clearTimers, later]);

	const finish = isEnd && !done.includes(tutorial.id);
	useEffect(() => {
		if (finish) onDone(tutorial.id);
	}, [finish, onDone, tutorial.id]);

	const go = useCallback(
		(next: number) =>
			setIndex(Math.max(0, Math.min(steps.length, next))),
		[steps.length],
	);

	const press = (): void => {
		if (!step || isBusyRef.current) return;
		isBusyRef.current = true;
		stageRef.current?.hit();
		const { after } = step;
		later(PRESS_MS, () => {
			if (!after) {
				go(index + 1);
				return;
			}
			setScene(after);
			later(step.hold ?? RESULT_MS, () => go(index + 1));
		});
	};

	const handleKey = (event: React.KeyboardEvent): void => {
		if (isOverview) return;
		if (event.key === 'ArrowRight') go(index + 1);
		else if (event.key === 'ArrowLeft') go(index - 1);
		else return;
		event.preventDefault();
	};

	const close = (): void => dialogRef.current?.close();
	const next = byId(
		(tutorial.end.go && !done.includes(tutorial.end.go)
			? tutorial.end.go
			: ORDER.find((id) => id !== tutorial.id && !done.includes(id))) ??
			ORDER[0],
	);
	const nextName = next ? t(`tutorial-${next.id}-name`) : '';
	const { real, needs } = tutorial;

	return (
		<dialog
			ref={dialogRef}
			className="ob-player-dialog"
			aria-label={title}
			onClose={onClose}
			onKeyDown={handleKey}
		>
			<section className={`ob-play${isEnd ? ' is-end' : ''}`}>
				<header className="ob-ph">
					<div className="ob-player-tools">
						<button
							type="button"
							className="dk-button dk-button--tertiary dk-button--sm"
							onClick={close}
						>
							<Icon name="arrow-left" size={18} />
							<span>{t('onboarding-tutorials')}</span>
						</button>
						<div className="ob-pt">
							<b>{title}</b>
						</div>
						<button
							type="button"
							className="dk-button dk-button--secondary dk-button--sm"
							aria-pressed={isOverview}
							onClick={() => setIsOverview((current) => !current)}
						>
							<Icon name={isOverview ? 'player-play' : 'layout-grid'} size={16} />
							<span>
								{t(isOverview ? 'onboarding-mode-practice' : 'onboarding-all-steps')}
							</span>
						</button>
						<span className="ob-safe">
							<Icon name="lock" size={15} />
							<span>{t('onboarding-practice-nothing-is-shared')}</span>
						</span>
						<button
							type="button"
							className="dk-icon-button"
							aria-label={t('onboarding-close-the-tutorial')}
							onClick={close}
						>
							<Icon name="x" size={20} />
						</button>
					</div>
				</header>

				{isOverview ? (
					<div className="ob-player-overview dk-scroll">
						<TutorialSteps
							tutorial={tutorial}
							texts={{ words, translate }}
							onTry={(at) => {
								setIsOverview(false);
								go(at);
							}}
						/>
					</div>
				) : (
					<div className="ob-pb">
						<div className="ob-stage">
							<StageView
								ref={stageRef}
								scene={scene}
								words={words}
								isLive
								onAct={press}
								getHint={() => translate(step?.h)}
							/>
							{isCheering && (
								<div className="ob-cheer" aria-hidden="true">
									{[0, 1, 2, 3, 4].map((line) => (
										<i key={line} style={{ ['--i' as string]: line }} />
									))}
								</div>
							)}
						</div>
						<aside className="ob-side">
							{!isEnd && (
								<ol className="ob-steps" ref={stepsRef}>
									{steps.map((item, at) => (
										<li
											key={item.t}
											className={
												at === index ? 'is-on' : at < index ? 'is-done' : undefined
											}
											aria-current={at === index ? 'step' : undefined}
										>
											<span className="ob-dot" aria-hidden="true">
												{at < index ? <Icon name="check" size={14} /> : at + 1}
											</span>
											{at === index ? (
												<div className="ob-now">
													<h2>{translate(item.t)}</h2>
													<p>{translate(item.x)}</p>
													<p className={`ob-do${item.free ? ' free' : ''}`}>
														<Icon
															name={item.free ? 'player-play' : 'pointer'}
															size={17}
														/>
														<span>{translate(item.h)}</span>
													</p>
													{item.tip && (
														<p className="ob-tip">
															<Icon name="info-circle" size={16} />
															<span>{translate(item.tip)}</span>
														</p>
													)}
												</div>
											) : (
												<button type="button" onClick={() => go(at)}>
													{translate(item.t)}
												</button>
											)}
										</li>
									))}
								</ol>
							)}
							<div className="ob-pf">
								{isEnd ? (
									<div className="ob-end">
										<span className="ob-ring full" aria-hidden="true">
											<Icon name="check" size={26} />
										</span>
										<h2>{translate(tutorial.end.t)}</h2>
										<p>{translate(tutorial.end.x)}</p>
										{real && (
											<button
												type="button"
												className="dk-button dk-button--primary"
												onClick={() => onReal(real.page)}
											>
												<span>{translate(real.t)}</span>
												<Icon name="arrow-right" size={18} />
											</button>
										)}
										{real && needs && (
											<p className="ob-need">
												{t('onboarding-you-need-what', { what: translate(needs) })}
											</p>
										)}
										{next && !real && (
											<button
												type="button"
												className="dk-button dk-button--primary"
												onClick={() => onPlay(next.id)}
											>
												<span>
													{t('onboarding-try-it-name', { name: nextName })}
												</span>
												<Icon name="arrow-right" size={18} />
											</button>
										)}
										{next && real && (
											<button
												type="button"
												className="ob-nx"
												onClick={() => onPlay(next.id)}
											>
												<span className="ob-tile" aria-hidden="true">
													<Icon name={next.icon} size={20} />
												</span>
												<span>
													<small>{t('onboarding-next-tutorial')}</small>
													<b>{nextName}</b>
												</span>
												<Icon name="chevron-right" size={18} />
											</button>
										)}
										<button
											type="button"
											className="ob-link"
											onClick={() => go(0)}
										>
											{t('onboarding-play-it-again')}
										</button>
									</div>
								) : (
									<div className="ob-nav">
										<button
											type="button"
											className="dk-button dk-button--secondary dk-button--sm"
											onClick={() => (index > 0 ? go(index - 1) : close())}
										>
											{t('shell-back')}
										</button>
										<span>
											{t('onboarding-n-of-total', {
												n: index + 1,
												total: steps.length,
											})}
										</span>
										<button
											type="button"
											className={`dk-button dk-button--sm dk-button--${step?.free ? 'primary' : 'secondary'}`}
											onClick={() => go(index + 1)}
										>
											<span>
												{t(
													index === steps.length - 1 && !step?.at.tap
														? 'onboarding-finish'
														: 'onboarding-next',
												)}
											</span>
											<Icon name="arrow-right" size={16} />
										</button>
									</div>
								)}
							</div>
						</aside>
					</div>
				)}
				<p className="dk-sr-only" aria-live="polite">
					{isEnd
						? translate(tutorial.end.t)
						: `${t('onboarding-step-n-of-total', { n: index + 1, total: steps.length })} ${translate(step?.t)}. ${translate(step?.x)} ${translate(step?.h)}.`}
				</p>
			</section>
		</dialog>
	);
};

export default Player;
