import { type KeyboardEvent, useEffect, useRef } from 'react';

const ROWS = '[role="option"], [role="menuitemradio"]';
const TYPING_PAUSE = 600;

function rowsOf(box: HTMLElement | null): HTMLElement[] {
	return box ? Array.from(box.querySelectorAll<HTMLElement>(ROWS)) : [];
}

function isChosen(row: HTMLElement): boolean {
	return (
		row.getAttribute('aria-selected') === 'true' ||
		row.getAttribute('aria-checked') === 'true'
	);
}

/**
 * A list of choices, below its button or in a dialog. Arrows, Home, End and typing move through it, Escape and Tab
 * leave it. A list below a button also closes when the user presses or moves somewhere else.
 * Put `box` and `onKeyDown` on the element that holds the list, and its button if it has one.
 */
export function useChoiceList<T extends HTMLElement>(
	isOpen: boolean,
	setIsOpen: (isOpen: boolean) => void,
) {
	const box = useRef<T>(null);
	const typed = useRef({ text: '', at: 0 });
	const button = (): HTMLElement | null =>
		box.current?.querySelector<HTMLElement>('[aria-expanded]') ?? null;

	useEffect(() => {
		if (!isOpen) return;
		const rows = rowsOf(box.current);
		(rows.filter(isChosen)[0] || rows[0])?.focus();
		// a dialog closes itself.
		if (!button()) return;
		const leave = (event: Event): void => {
			if (
				!(event.target instanceof Node && box.current?.contains(event.target))
			) {
				setIsOpen(false);
			}
		};
		document.addEventListener('pointerdown', leave);
		document.addEventListener('mousedown', leave);
		document.addEventListener('focusin', leave);
		return () => {
			document.removeEventListener('pointerdown', leave);
			document.removeEventListener('mousedown', leave);
			document.removeEventListener('focusin', leave);
		};
	}, [isOpen, setIsOpen]);

	/** Safari does not focus a button that is clicked, so the focus is put back by hand. */
	const close = (): void => {
		setIsOpen(false);
		button()?.focus();
	};

	const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const isArrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
		if (!isOpen) {
			if (!isArrow || event.target !== button()) return;
			event.preventDefault();
			setIsOpen(true);
			return;
		}
		const rows = rowsOf(box.current);
		const at = rows.indexOf(document.activeElement as HTMLElement);
		const last = rows.length - 1;
		// a wide window shows the choices in two columns.
		const columns = rows.filter(
			(row) => row.offsetTop === rows[0].offsetTop,
		).length;
		const to = (step: number): number =>
			at < 0 ? 0 : at + step < 0 || at + step > last ? at : at + step;
		let next = -1;
		if (event.key === 'ArrowDown') next = to(columns);
		else if (event.key === 'ArrowUp') next = to(-columns);
		else if (event.key === 'ArrowRight' && columns > 1) next = to(1);
		else if (event.key === 'ArrowLeft' && columns > 1) next = to(-1);
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = last;
		else if (event.key === 'Escape' && button()) {
			event.stopPropagation();
			event.preventDefault();
			close();
			return;
		} else if (event.key === 'Tab' && button()) {
			// from the button, the browser goes on to the control before or after it.
			close();
			return;
		} else if (event.key.length === 1 && event.key !== ' ') {
			const now = Date.now();
			const text =
				now - typed.current.at > TYPING_PAUSE
					? event.key
					: typed.current.text + event.key;
			typed.current = { text, at: now };
			const start = Math.max(0, text.length === 1 ? at + 1 : at);
			const order = rows.slice(start).concat(rows.slice(0, start));
			const query = text.toLowerCase();
			next = rows.indexOf(
				order.filter(
					(row) =>
						(row.textContent || '').trim().toLowerCase().indexOf(query) === 0,
				)[0],
			);
		}
		if (next < 0) return;
		event.preventDefault();
		event.stopPropagation();
		rows[next]?.focus();
	};

	const toggle = (): void => (isOpen ? close() : setIsOpen(true));

	return { box, close, toggle, onKeyDown };
}
