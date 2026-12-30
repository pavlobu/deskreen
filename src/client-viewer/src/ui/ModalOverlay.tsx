import type React from 'react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
	'[contenteditable="true"]',
].join(',');

const openOverlayStack: HTMLElement[] = [];
const backgroundStates = new Map<
	HTMLElement,
	{ inert: boolean; ariaHidden: string | null }
>();
let inertLockCount = 0;

function lockBackground(): void {
	inertLockCount += 1;
	if (inertLockCount !== 1 || typeof document === 'undefined') return;
	for (const child of [...document.body.children]) {
		if (!(child instanceof HTMLElement)) continue;
		if (
			child.hasAttribute('data-viewer-modal-portal') ||
			child.classList.contains('vw-ov') ||
			child.classList.contains('vw-toasts')
		) {
			continue;
		}
		backgroundStates.set(child, {
			inert: Boolean((child as HTMLElement & { inert?: boolean }).inert),
			ariaHidden: child.getAttribute('aria-hidden'),
		});
		(child as HTMLElement & { inert?: boolean }).inert = true;
		child.setAttribute('aria-hidden', 'true');
	}
}

function unlockBackground(): void {
	inertLockCount = Math.max(0, inertLockCount - 1);
	if (inertLockCount !== 0) return;
	for (const [el, prev] of backgroundStates) {
		if (!el.isConnected) continue;
		(el as HTMLElement & { inert?: boolean }).inert = prev.inert;
		if (prev.ariaHidden === null) el.removeAttribute('aria-hidden');
		else el.setAttribute('aria-hidden', prev.ariaHidden);
	}
	backgroundStates.clear();
}

function isVisibleFocusable(el: HTMLElement, root: HTMLElement): boolean {
	if (el.hidden || el.closest('[hidden],[inert]')) return false;
	for (
		let cur: HTMLElement | null = el;
		cur && cur !== root;
		cur = cur.parentElement
	) {
		if (cur.hidden || cur.hasAttribute('inert')) return false;
		const style = window.getComputedStyle(cur);
		if (style.display === 'none' || style.visibility === 'hidden') return false;
	}
	return true;
}

function getFocusables(root: HTMLElement): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) =>
		isVisibleFocusable(el, root),
	);
}

interface ModalOverlayProps {
	isOpen: boolean;
	role?: 'dialog' | 'alertdialog';
	ariaLabel?: string;
	ariaLabelledBy?: string;
	overlayClassName?: string;
	onClose?: () => void;
	/** Optional full-bleed backdrop content rendered behind the dialog inside the same portal (e.g. Aurora). */
	backdrop?: React.ReactNode;
	children: React.ReactNode;
}

function ModalOverlayPortal({
	role = 'dialog',
	ariaLabel,
	ariaLabelledBy,
	overlayClassName,
	onClose,
	backdrop,
	children,
}: Omit<ModalOverlayProps, 'isOpen'>): React.ReactElement {
	const overlayRef = useRef<HTMLDivElement | null>(null);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	useEffect(() => {
		const container = overlayRef.current;
		if (!container) return;
		const opener =
			document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		lockBackground();
		openOverlayStack.push(container);

		const focusInitial = (): void => {
			const explicit = container.querySelector<HTMLElement>(
				'[data-autofocus], [autofocus]',
			);
			const stops = getFocusables(container);
			const target =
				(explicit && isVisibleFocusable(explicit, container)
					? explicit
					: null) ??
				stops[0] ??
				container;
			target.focus({ preventScroll: true });
		};
		focusInitial();

		const isTopmost = (): boolean =>
			openOverlayStack[openOverlayStack.length - 1] === container;

		const onKeyDown = (event: KeyboardEvent): void => {
			if (!isTopmost()) return;
			if (event.key === 'Escape' && onCloseRef.current) {
				event.preventDefault();
				event.stopPropagation();
				onCloseRef.current();
				return;
			}
			if (event.key !== 'Tab') return;
			const stops = getFocusables(container);
			if (stops.length === 0) {
				event.preventDefault();
				container.focus({ preventScroll: true });
				return;
			}
			const first = stops[0];
			const last = stops[stops.length - 1];
			const active = document.activeElement;
			if (!active || !container.contains(active) || active === container) {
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
			if (target && (target === container || container.contains(target))) {
				return;
			}
			focusInitial();
		};

		document.addEventListener('keydown', onKeyDown, true);
		document.addEventListener('focusin', onFocusIn, true);

		return () => {
			document.removeEventListener('keydown', onKeyDown, true);
			document.removeEventListener('focusin', onFocusIn, true);
			const idx = openOverlayStack.lastIndexOf(container);
			if (idx >= 0) openOverlayStack.splice(idx, 1);
			unlockBackground();
			const nextTop = openOverlayStack[openOverlayStack.length - 1];
			if (nextTop && nextTop.isConnected) {
				if (!nextTop.contains(document.activeElement)) {
					(getFocusables(nextTop)[0] ?? nextTop).focus({ preventScroll: true });
				}
			} else if (opener && opener.isConnected) {
				opener.focus({ preventScroll: true });
			}
		};
	}, []);

	return (
		<div
			data-viewer-modal-portal=""
			className={backdrop ? 'vw-lobby' : undefined}
		>
			{backdrop}
			<div
				ref={overlayRef}
				className={`vw-ov${overlayClassName ? ` ${overlayClassName}` : ''}`}
				role={role}
				aria-modal="true"
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledBy}
				tabIndex={-1}
				onClick={(event) => {
					if (event.target === event.currentTarget) onClose?.();
				}}
			>
				{children}
			</div>
		</div>
	);
}

export default function ModalOverlay({
	isOpen,
	...props
}: ModalOverlayProps): React.ReactElement | null {
	if (!isOpen || typeof document === 'undefined') return null;
	return createPortal(<ModalOverlayPortal {...props} />, document.body);
}
