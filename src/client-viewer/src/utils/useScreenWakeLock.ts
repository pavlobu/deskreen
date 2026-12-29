import { useEffect } from 'react';

/**
 * Keeps viewing tablets, phones, and laptops awake while watching a live stream.
 */
export function useScreenWakeLock(active: boolean): void {
	useEffect(() => {
		if (!active) return;
		if (
			typeof navigator === 'undefined' ||
			!('wakeLock' in navigator) ||
			!navigator.wakeLock ||
			typeof navigator.wakeLock.request !== 'function'
		) {
			return;
		}

		let cancelled = false;
		let sentinel: WakeLockSentinel | null = null;

		const requestLock = async (): Promise<void> => {
			if (cancelled || document.hidden) return;
			try {
				sentinel = await navigator.wakeLock.request('screen');
			} catch {
				// Wake Lock can be denied on low battery or unsupported contexts
			}
		};

		const onVisibilityChange = (): void => {
			if (!document.hidden && (!sentinel || sentinel.released)) {
				void requestLock();
			}
		};

		void requestLock();
		document.addEventListener('visibilitychange', onVisibilityChange);

		return () => {
			cancelled = true;
			document.removeEventListener('visibilitychange', onVisibilityChange);
			if (sentinel) {
				void sentinel.release().catch(() => {
					// ignore release error
				});
				sentinel = null;
			}
		};
	}, [active]);
}
