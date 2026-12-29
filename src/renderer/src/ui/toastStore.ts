export type ToastTone = 'info' | 'ok' | 'warn' | 'err';

export interface ToastItem {
	id: number;
	message: string;
	tone: ToastTone;
}

type Listener = () => void;

let nextId = 1;
let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit(): void {
	listeners.forEach((listener) => listener());
}

export function showToast(
	message: string,
	tone: ToastTone = 'ok',
	durationMs = 5000,
): number {
	const id = nextId++;
	toasts = [...toasts.slice(-2), { id, message, tone }];
	emit();

	if (durationMs > 0) {
		const timer = setTimeout(() => {
			dismissToast(id);
		}, durationMs);
		timers.set(id, timer);
	}
	return id;
}

export function dismissToast(id: number): void {
	const timer = timers.get(id);
	if (timer) {
		clearTimeout(timer);
		timers.delete(id);
	}
	const next = toasts.filter((item) => item.id !== id);
	if (next.length !== toasts.length) {
		toasts = next;
		emit();
	}
}

export function subscribeToasts(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getToastsSnapshot(): ToastItem[] {
	return toasts;
}
