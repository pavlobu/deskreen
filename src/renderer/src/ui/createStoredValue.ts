import { useSyncExternalStore } from 'react';

export interface StoredValue<T> {
	get: () => T;
	set: (next: T | ((previous: T) => T)) => void;
	use: () => T;
}

/** A value of the window that is still there after a restart. */
export function createStoredValue<T>(
	key: string,
	toValue: (raw: unknown) => T,
): StoredValue<T> {
	const listeners = new Set<() => void>();
	let value: T | undefined;

	const get = (): T => {
		if (value === undefined) {
			let raw: unknown = null;
			try {
				raw = JSON.parse(localStorage.getItem(key) ?? 'null');
			} catch {
				// ignore storage errors
			}
			value = toValue(raw);
		}
		return value;
	};

	const set: StoredValue<T>['set'] = (next) => {
		value = typeof next === 'function' ? (next as (p: T) => T)(get()) : next;
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {
			// ignore storage errors
		}
		listeners.forEach((listener) => listener());
	};

	const subscribe = (listener: () => void): (() => void) => {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	};

	return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
