export type ViewerToastTone = 'ok' | 'warn' | 'info';

export interface ViewerToast {
	id: number;
	message: string;
	tone: ViewerToastTone;
}

type Listener = () => void;

let nextId = 1;
let activeToast: ViewerToast | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

function emit(): void {
	listeners.forEach((fn) => fn());
}

export function showViewerToast(
	message: string,
	tone: ViewerToastTone = 'ok',
	durationMs = 2600,
): void {
	if (timer) {
		clearTimeout(timer);
		timer = null;
	}
	activeToast = { id: nextId++, message, tone };
	emit();

	if (durationMs > 0) {
		timer = setTimeout(() => {
			activeToast = null;
			timer = null;
			emit();
		}, durationMs);
	}
}

export function dismissViewerToast(): void {
	if (timer) {
		clearTimeout(timer);
		timer = null;
	}
	if (activeToast) {
		activeToast = null;
		emit();
	}
}

export function subscribeViewerToast(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getViewerToastSnapshot(): ViewerToast | null {
	return activeToast;
}
