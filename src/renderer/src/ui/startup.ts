import { useSyncExternalStore } from 'react';

// the picture stands in index.html, so it moves before this code is loaded.
// its numbers come from design/startup/ce.mjs of the design kit.
const FADE_MS = 300;
// long enough to read the name
const REST_MS = 450;
const listeners = new Set<() => void>();
let isLeaving = false;
let isDone = false;

function setDone(): void {
	isDone = true;
	for (const listener of listeners) listener();
}

/** fades the startup picture away once the app is drawn. nobody waits long for the show: what is left of it plays faster. */
export async function finishStartup(): Promise<void> {
	if (isLeaving) return;
	isLeaving = true;
	const picture = document.getElementById('startup');
	if (!picture) {
		setDone();
		return;
	}
	const wayIn = picture
		.getAnimations({ subtree: true })
		.filter(
			(animation) =>
				animation.effect?.getComputedTiming().iterations === 1 &&
				!(animation.effect.getTiming().delay ?? 0),
		);
	for (const animation of wayIn) animation.updatePlaybackRate(1.5);
	await Promise.race([
		Promise.allSettled(wayIn.map((animation) => animation.finished)),
		// a hidden window does not play animations
		new Promise((resolve) => setTimeout(resolve, 1600)),
	]);
	await new Promise((resolve) => setTimeout(resolve, REST_MS));
	picture.classList.add('is-leaving');
	setTimeout(() => {
		picture.remove();
		setDone();
	}, FADE_MS);
}

/** false while the startup picture covers the window. questions wait for it. */
export function useIsStartupDone(): boolean {
	return useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		() => isDone,
	);
}
