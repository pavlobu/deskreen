/**
 * Pure-JavaScript polyfills for legacy browsers (Safari / iPadOS / iOS 12–17,
 * Chrome 68+, Firefox 68+, Android WebViews, Kindle Silk, Smart TVs).
 *
 * Loaded as the very first module in src/main.tsx so every downstream library
 * and viewer feature runs cleanly without external polyfill services.
 */

export function installLegacyPolyfills(): void {
	// globalThis (Safari < 12.1)
	if (typeof globalThis === 'undefined' && typeof window !== 'undefined') {
		(window as unknown as Record<string, unknown>).globalThis = window;
	}

	// Object.hasOwn (Safari < 15.4, Chrome < 93)
	if (typeof Object.hasOwn !== 'function') {
		const hasOwnProp = Object.getOwnPropertyDescriptor(
			Object.prototype,
			'hasOwnProperty',
		)?.value as ((prop: PropertyKey) => boolean) | undefined;
		if (hasOwnProp) {
			Object.defineProperty(Object, 'hasOwn', {
				value: (obj: object, prop: PropertyKey): boolean =>
					hasOwnProp.call(obj, prop),
				configurable: true,
				writable: true,
			});
		}
	}

	// Older WebKit can deliver Blob messages without Blob.arrayBuffer().
	if (
		typeof Blob !== 'undefined' &&
		typeof Blob.prototype.arrayBuffer !== 'function'
	) {
		Object.defineProperty(Blob.prototype, 'arrayBuffer', {
			configurable: true,
			writable: true,
			value: function arrayBuffer(this: Blob): Promise<ArrayBuffer> {
				return new Promise((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(reader.result as ArrayBuffer);
					reader.onabort = reader.onerror = () => reject(reader.error);
					reader.readAsArrayBuffer(this);
				});
			},
		});
	}

	// queueMicrotask (Safari < 12.1)
	if (typeof globalThis.queueMicrotask !== 'function') {
		globalThis.queueMicrotask = (callback: VoidFunction): void => {
			void Promise.resolve().then(callback);
		};
	}

	// Array.prototype.at (Safari < 15.4, Chrome < 92)
	if (typeof Array.prototype.at !== 'function') {
		Object.defineProperty(Array.prototype, 'at', {
			value: function at<T>(this: T[], index: number): T | undefined {
				const len = this.length >>> 0;
				const k = index >= 0 ? index : len + index;
				if (k < 0 || k >= len) return undefined;
				return this[k];
			},
			configurable: true,
			writable: true,
		});
	}

	// String.prototype.at (Safari < 15.4, Chrome < 92)
	if (typeof String.prototype.at !== 'function') {
		Object.defineProperty(String.prototype, 'at', {
			value: function at(this: string, index: number): string | undefined {
				const str = String(this);
				const len = str.length;
				const k = index >= 0 ? index : len + index;
				if (k < 0 || k >= len) return undefined;
				return str.charAt(k);
			},
			configurable: true,
			writable: true,
		});
	}

	// String.prototype.replaceAll (Safari < 13.1, Chrome < 85)
	if (typeof String.prototype.replaceAll !== 'function') {
		Object.defineProperty(String.prototype, 'replaceAll', {
			value: function replaceAll(
				this: string,
				searchValue: string | RegExp,
				replaceValue: string,
			): string {
				if (searchValue instanceof RegExp) {
					if (!searchValue.global) {
						throw new TypeError(
							'String.prototype.replaceAll called with a non-global RegExp',
						);
					}
					return this.replace(searchValue, replaceValue);
				}
				return this.split(String(searchValue)).join(String(replaceValue));
			},
			configurable: true,
			writable: true,
		});
	}

	// Element.prototype.replaceChildren (Safari < 14, Chrome < 86 — needed by direct-image fallback)
	if (
		typeof Element !== 'undefined' &&
		typeof Element.prototype.replaceChildren !== 'function'
	) {
		Object.defineProperty(Element.prototype, 'replaceChildren', {
			value: function replaceChildren(
				this: Element,
				...nodes: Array<Node | string>
			): void {
				while (this.firstChild) {
					this.removeChild(this.firstChild);
				}
				for (const node of nodes) {
					this.appendChild(
						typeof node === 'string' ? document.createTextNode(node) : node,
					);
				}
			},
			configurable: true,
			writable: true,
		});
	}
}

installLegacyPolyfills();
