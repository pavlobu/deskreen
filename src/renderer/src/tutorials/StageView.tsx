import {
	forwardRef,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from 'react';
import type { StageScene } from './content';
import { Stage, type StageController } from './stage';
import type { TutorialWords } from './words';

export interface StageHandle {
	hit: () => void;
	focusTarget: () => void;
}

interface StageViewProps {
	scene: StageScene;
	words: TutorialWords;
	isLive?: boolean;
	isThumb?: boolean;
	zoom?: number;
	onAct?: () => void;
	getHint?: () => string;
}

export const prefersReducedMotion = (): boolean =>
	window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const readTheme = (): 'dark' | 'light' =>
	document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

/** Draws one scene of a tutorial and scales it to its box. */
export const StageView = forwardRef<StageHandle, StageViewProps>(
	function StageView(
		{
			scene,
			words,
			isLive = false,
			isThumb = false,
			zoom = 0,
			onAct,
			getHint,
		},
		ref,
	) {
		const boxRef = useRef<HTMLDivElement>(null);
		const stageRef = useRef<StageController | null>(null);
		const actRef = useRef(onAct);
		const hintRef = useRef(getHint);
		actRef.current = onAct;
		hintRef.current = getHint;
		const [theme, setTheme] = useState(readTheme);

		useEffect(() => {
			const observer = new MutationObserver(() => setTheme(readTheme()));
			observer.observe(document.documentElement, {
				attributeFilter: ['data-theme'],
			});
			return () => observer.disconnect();
		}, []);

		useImperativeHandle(
			ref,
			() => ({
				hit: () => stageRef.current?.hit(),
				focusTarget: () => stageRef.current?.focusTarget(),
			}),
			[],
		);

		useEffect(() => {
			const box = boxRef.current;
			if (!box) return;
			Stage.setWords(words);
			const hold = document.createElement('div');
			hold.className = 'ob-hold';
			box.append(hold);
			const stage = Stage.create(hold, {
				theme: readTheme(),
				live: isLive,
				calm: isThumb || prefersReducedMotion(),
				thumb: isThumb,
				act: () => actRef.current?.(),
				hint: () => hintRef.current?.() ?? '',
			});
			stageRef.current = stage;
			const fit = (): void => {
				const { clientWidth: width, clientHeight: height } = box;
				if (!width || !height) return;
				const scale = zoom
					? (width / Stage.W) * zoom
					: Math.min(width / Stage.W, height / Stage.H);
				hold.style.transform = `translate(${(width - Stage.W * scale) / 2}px, ${(height - Stage.H * scale) / 2}px) scale(${scale})`;
			};
			const observer = new ResizeObserver(fit);
			observer.observe(box);
			fit();
			return () => {
				observer.disconnect();
				stage.stop();
				hold.remove();
				stageRef.current = null;
			};
		}, [isLive, isThumb, zoom, words]);

		useEffect(() => {
			stageRef.current?.theme(theme);
		}, [theme]);

		useEffect(() => {
			stageRef.current?.show(scene);
			// new words draw the stage again
		}, [scene, words, isLive, isThumb, zoom]);

		// nobody can press a picture, so its drawn buttons are not for the keyboard or a screen reader
		const isPicture = !onAct;
		return (
			<div
				ref={boxRef}
				className="ob-stage-scope"
				translate="no"
				aria-hidden={isPicture || undefined}
				inert={isPicture}
			/>
		);
	},
);
