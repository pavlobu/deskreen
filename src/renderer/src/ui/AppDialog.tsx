import {
	createContext,
	useContext,
	useLayoutEffect,
	useRef,
	type ComponentProps,
	type Dispatch,
	type SetStateAction,
} from 'react';
import { useIsStartupDone } from './startup';

const FOCUSABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
	'[contenteditable="true"]',
].join(',');

const openDialogStack: HTMLDialogElement[] = [];

function isVisibleFocusable(el: HTMLElement, root: HTMLElement): boolean {
	if (el.hidden || el.closest('[hidden],[inert]')) return false;
	for (let cur: HTMLElement | null = el; cur && cur !== root; cur = cur.parentElement) {
		if (cur.hidden || cur.hasAttribute('inert')) return false;
		if (cur.tagName === 'DIALOG' && !(cur as HTMLDialogElement).open) return false;
		const style = window.getComputedStyle(cur);
		if (style.display === 'none' || style.visibility === 'hidden') return false;
	}
	return true;
}

function getDialogFocusables(dialog: HTMLDialogElement): HTMLElement[] {
	return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) =>
		isVisibleFocusable(el, dialog),
	);
}

function focusDialogInitial(dialog: HTMLDialogElement): void {
	const explicit = dialog.querySelector<HTMLElement>(
		'[data-initial-focus], [autofocus]',
	);
	if (explicit && isVisibleFocusable(explicit, dialog)) {
		explicit.focus({ preventScroll: true });
		return;
	}
	const items = getDialogFocusables(dialog);
	const panelFirst = items.find((el) => !el.closest('.dk-header__actions'));
	const target = panelFirst ?? items[0];
	if (target) {
		target.focus({ preventScroll: true });
	} else {
		dialog.focus({ preventScroll: true });
	}
}

// Only the front dialog receives the live header. showModal keeps the rest of
// the application inert and traps Tab navigation strictly inside the front modal
// (including its portaled emergency header controls), restoring focus on close.
export const DialogStack = createContext<
	Dispatch<SetStateAction<HTMLDialogElement[]>>
>(() => {});

type AppDialogProps = ComponentProps<'dialog'> & { onDismiss?: () => void };

// An open dialog lies above everything, also above the startup picture. It waits until that is gone.
export default function AppDialog(props: AppDialogProps) {
	return useIsStartupDone() ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ children, onDismiss, ...props }: AppDialogProps) {
	const ref = useRef<HTMLDialogElement>(null);
	const setStack = useContext(DialogStack);

	useLayoutEffect(() => {
		const dialog = ref.current;
		if (!dialog) return;
		const previousFocus =
			document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;

		if (!dialog.open) dialog.showModal();
		openDialogStack.push(dialog);
		setStack((stack) => [...stack, dialog]);
		focusDialogInitial(dialog);

		const isTopmost = (): boolean =>
			openDialogStack[openDialogStack.length - 1] === dialog;

		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key !== 'Tab' || event.defaultPrevented || !isTopmost()) return;
			const items = getDialogFocusables(dialog);
			if (items.length === 0) {
				event.preventDefault();
				dialog.focus({ preventScroll: true });
				return;
			}
			const first = items[0];
			const last = items[items.length - 1];
			const active = document.activeElement;
			if (!active || !dialog.contains(active) || active === dialog) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus({ preventScroll: true });
			} else if (event.shiftKey && active === first) {
				event.preventDefault();
				last.focus({ preventScroll: true });
			} else if (!event.shiftKey && active === last) {
				event.preventDefault();
				first.focus({ preventScroll: true });
			}
		};

		const onFocusIn = (event: FocusEvent): void => {
			if (!isTopmost()) return;
			const target = event.target as Node | null;
			if (target && (target === dialog || dialog.contains(target))) return;
			focusDialogInitial(dialog);
		};

		document.addEventListener('keydown', onKeyDown, true);
		document.addEventListener('focusin', onFocusIn, true);

		return () => {
			document.removeEventListener('keydown', onKeyDown, true);
			document.removeEventListener('focusin', onFocusIn, true);
			const idx = openDialogStack.lastIndexOf(dialog);
			if (idx >= 0) openDialogStack.splice(idx, 1);
			if (dialog.open) dialog.close();
			setStack((stack) => stack.filter((item) => item !== dialog));

			const nextTop = openDialogStack[openDialogStack.length - 1];
			if (nextTop && nextTop.isConnected && nextTop.open) {
				if (!nextTop.contains(document.activeElement)) {
					focusDialogInitial(nextTop);
				}
			} else if (
				previousFocus &&
				previousFocus.isConnected &&
				isVisibleFocusable(previousFocus, document.body)
			) {
				previousFocus.focus({ preventScroll: true });
			}
		};
	}, [setStack]);

	return (
		<dialog
			{...props}
			ref={ref}
			tabIndex={-1}
			data-dismissible={onDismiss ? 'true' : undefined}
			onCancel={(event) => {
				event.preventDefault();
				onDismiss?.();
			}}
			onClick={(event) => {
				if (event.target === event.currentTarget) onDismiss?.();
			}}
		>
			{children}
		</dialog>
	);
}
