import type React from 'react';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { PlanBadge, PlanButton } from '@renderer/components/Plans/PlanButton';
import Icon from '@renderer/ui/Icon';
import { type CoachId, type CoachStep, COACHES } from './coaches';

const STUCK_AFTER_MS = 45_000;
const GAP = 20;
const EDGE = 12;
const RING = 6;

interface CoachProps {
	id: CoachId;
	onStep: (step: CoachStep) => void;
	onStuck: () => void;
	onOpenTutorial: (id: string) => void;
	onClose: () => void;
}

interface Layout {
	ring: DOMRect;
	left: number;
	top: number;
	width?: number;
	side: CoachStep['side'] | 'left';
	tick: number;
}

const findTarget = (name: string): HTMLElement | undefined =>
	[...document.querySelectorAll<HTMLElement>(`[data-coach~="${name}"]`)].find(
		(element) => element.checkVisibility(),
	);

/** hints must lie above an open dialog, everything outside of it can't be pressed */
const getHost = (): Element =>
	[...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;

function place(
	target: HTMLElement,
	card: HTMLElement,
	wanted: CoachStep['side'],
): Layout {
	const rect = target.getBoundingClientRect();
	const { innerWidth, innerHeight } = window;
	const { offsetWidth: width, offsetHeight: height } = card;
	const middle = rect.left + rect.width / 2;
	const center = rect.top + rect.height / 2;
	const ring = new DOMRect(
		rect.left - RING,
		rect.top - RING,
		rect.width + RING * 2,
		rect.height + RING * 2,
	);
	const clampX = (x: number, w: number): number =>
		Math.max(EDGE, Math.min(innerWidth - w - EDGE, x));
	const clampY = (y: number): number =>
		Math.max(EDGE, Math.min(innerHeight - height - EDGE, y));

	// beside a dialog when there is room, never over its buttons
	const panel = target
		.closest('dialog[open]')
		?.querySelector('.ce-dialog-panel')
		?.getBoundingClientRect();
	const roomBeside = panel ? innerWidth - panel.right : 0;
	let side: Layout['side'] = wanted;
	if (panel) {
		if (roomBeside > 250) {
			const cardWidth = Math.min(320, roomBeside - 32);
			const top = clampY(center - height / 2);
			return {
				ring,
				side: 'right',
				left: panel.right + 18,
				top,
				width: cardWidth,
				tick: Math.max(22, Math.min(height - 22, center - top)),
			};
		}
		side = panel.bottom + GAP + height <= innerHeight - 10 ? 'below' : 'above';
		const left = clampX(middle - width / 2, width);
		return {
			ring,
			side,
			left,
			top: clampY(
				side === 'below' ? panel.bottom + 14 : panel.top - height - 14,
			),
			tick: Math.max(26, Math.min(width - 26, middle - left)),
		};
	}

	if (side === 'below' && rect.bottom + GAP + height > innerHeight - 10)
		side = 'above';
	if (side === 'above' && rect.top - GAP - height < 10) side = 'below';
	if (side === 'right' && rect.right + GAP + width > innerWidth - 10)
		side = 'left';
	if (side === 'left' && rect.left - GAP - width < 10) side = 'below';

	if (side === 'right' || side === 'left') {
		const top = clampY(center - height / 2);
		return {
			ring,
			side,
			left: clampX(
				side === 'right' ? rect.right + GAP : rect.left - GAP - width,
				width,
			),
			top,
			tick: Math.max(22, Math.min(height - 22, center - top)),
		};
	}
	const left = clampX(middle - width / 2, width);
	return {
		ring,
		side,
		left,
		top: clampY(side === 'below' ? rect.bottom + GAP : rect.top - GAP - height),
		tick: Math.max(26, Math.min(width - 26, middle - left)),
	};
}

const Coach: React.FC<CoachProps> = ({
	id,
	onStep,
	onStuck,
	onOpenTutorial,
	onClose,
}) => {
	const { t } = useTranslation();
	const { name, isTour, steps: allSteps } = COACHES[id];
	// the folded button for the sidebar is missing in a narrow window
	const steps = useMemo(
		() => (isTour ? allSteps.filter(({ find }) => findTarget(find)) : allSteps),
		[allSteps, isTour],
	);
	const [index, setIndex] = useState(0);
	const [host, setHost] = useState(getHost);
	const [layout, setLayout] = useState<Layout | null>(null);
	const [isStuck, setIsStuck] = useState(false);
	const cardRef = useRef<HTMLElement>(null);
	const step = steps[index];
	const isLast = isTour ? index === steps.length - 1 : step.isEnd === true;

	const latestOnStep = useRef(onStep);
	useEffect(() => {
		latestOnStep.current = onStep;
	});
	useEffect(() => {
		latestOnStep.current(step);
		if (isTour) findTarget(step.find)?.scrollIntoView({ block: 'nearest' });
	}, [step, isTour]);

	useEffect(() => {
		const follow = (): void => {
			setHost(getHost());
			if (isTour) return;
			// a live hint moves on as soon as something of a later step is there
			setIndex((current) => {
				const next = steps.findLastIndex(
					({ find }, i) => i > current && findTarget(find) !== undefined,
				);
				return next === -1 ? current : next;
			});
		};
		follow();
		const observer = new MutationObserver(follow);
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			attributeFilter: ['open', 'hidden'],
		});
		return () => observer.disconnect();
	}, [isTour, steps]);

	useEffect(() => {
		setIsStuck(false);
		if (!step.wait) return;
		const timer = setTimeout(() => setIsStuck(true), STUCK_AFTER_MS);
		return () => clearTimeout(timer);
	}, [step]);

	useEffect(() => {
		if (!isTour) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			onClose();
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, [isTour, onClose]);

	const measure = useCallback((): void => {
		const target = findTarget(step.find);
		setLayout(
			target && cardRef.current
				? place(target, cardRef.current, step.side)
				: null,
		);
	}, [step]);

	useLayoutEffect(() => {
		measure();
		// the page under the card also moves without any event, after a picture was loaded for example
		const timer = setInterval(measure, 300);
		window.addEventListener('resize', measure);
		document.addEventListener('scroll', measure, true);
		return () => {
			clearInterval(timer);
			window.removeEventListener('resize', measure);
			document.removeEventListener('scroll', measure, true);
		};
	}, [measure, host]);

	return createPortal(
		<div className="ob-coach-layer ce-no-drag">
			{layout ? (
				<div
					className="ob-mark"
					data-plan={step.plan}
					aria-hidden="true"
					style={{
						left: layout.ring.left,
						top: layout.ring.top,
						width: layout.ring.width,
						height: layout.ring.height,
					}}
				/>
			) : null}
			<aside
				ref={cardRef}
				className={`ob-coach${layout ? '' : ' is-free'}${isLast ? ' end' : ''}`}
				role="status"
				aria-label={t(name)}
				data-plan={step.plan}
				data-side={layout?.side ?? step.side}
				style={
					layout
						? {
								left: Math.round(layout.left),
								top: Math.round(layout.top),
								width: layout.width,
								['--t' as string]: `${Math.round(layout.tick)}px`,
							}
						: undefined
				}
			>
				<div className="ob-ch">
					<small>{t(name)}</small>
					<span className="ob-pips" aria-hidden="true">
						{steps.map(({ find }, i) => (
							<i
								key={find}
								className={i < index ? 'd' : i === index ? 'on' : ''}
							/>
						))}
					</span>
					<button
						type="button"
						className="dk-icon-button"
						aria-label={t('onboarding-hide-the-tips')}
						title={t('onboarding-hide-the-tips')}
						onClick={onClose}
					>
						<Icon name="x" size={16} />
					</button>
				</div>
				<b>
					<span>{t(step.title)}</span>
					{step.plan && step.tutorial ? <PlanBadge plan={step.plan} /> : null}
				</b>
				<p>{t(step.text)}</p>
				{step.more ? <p className="ob-coach-more">{t(step.more)}</p> : null}
				{step.plan ? (
					<div className="ob-coach-offer">
						<PlanButton plan={step.plan} isSmall />
						{step.tutorial ? (
							<button
								type="button"
								className="dk-button dk-button--tertiary dk-button--sm"
								onClick={() => step.tutorial && onOpenTutorial(step.tutorial)}
							>
								<Icon name="player-play" size={15} />
								<span>{t('ce-tut-try')}</span>
							</button>
						) : null}
					</div>
				) : null}
				{step.wait ? (
					<>
						<p className="ob-wait">
							<i aria-hidden="true" />
							<span>{t(step.wait)}</span>
						</p>
						<button
							type="button"
							className={`ob-link${isStuck ? ' ob-stuck-emph' : ''}`}
							onClick={onStuck}
						>
							{t('onboarding-nothing-happens')}
						</button>
					</>
				) : null}
				{isTour ? (
					<div className="ob-coach-nav">
						<button
							type="button"
							className="dk-button dk-button--secondary dk-button--sm"
							disabled={index === 0}
							onClick={() => setIndex(index - 1)}
						>
							<Icon name="arrow-left" size={15} />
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
							className="dk-button dk-button--primary dk-button--sm"
							onClick={() => (isLast ? onClose() : setIndex(index + 1))}
						>
							{t(isLast ? 'shell-done' : 'onboarding-next')}
							{isLast ? null : <Icon name="arrow-right" size={15} />}
						</button>
					</div>
				) : isLast ? (
					<button
						type="button"
						className="dk-button dk-button--primary dk-button--sm"
						onClick={onClose}
					>
						{t('shell-done')}
					</button>
				) : null}
				<i className="ob-tick" aria-hidden="true" />
			</aside>
		</div>,
		host,
	);
};

export default Coach;
