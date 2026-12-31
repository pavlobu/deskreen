import type React from 'react';
import {
	useCallback,
	useContext,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { createPortal } from 'react-dom';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import i18n_client, {
	getLangISOKeyToLangFullNameMap,
} from '../../configs/i18next.config.client';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import config from '../../../../common/app.lang.config';
import Icon from '@renderer/ui/Icon';

interface LanguageSelectorProps {
	id?: string;
	ariaLabel?: string;
}

interface LanguageOption {
	code: string;
	name: string;
}

interface PopoverStyle {
	left: number;
	top: number;
	minWidth: number;
	maxWidth: number;
	maxHeight: number;
	side: 'bottom' | 'top';
}

export default function LanguageSelector({
	id,
	ariaLabel = 'Language',
}: LanguageSelectorProps): React.ReactElement {
	const { currentLanguage, setCurrentLanguageHook } =
		useContext(SettingsContext);
	const generatedId = useId();
	const listboxId = `ce-lang-listbox-${generatedId.replace(/:/g, '')}`;

	const triggerRef = useRef<HTMLButtonElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);
	const typeAheadRef = useRef({ query: '', at: 0 });
	const requestIdRef = useRef(0);
	const pointerRef = useRef('');

	const [isOpen, setIsOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const activeIndexRef = useRef(0);
	activeIndexRef.current = activeIndex;
	const [popoverStyle, setPopoverStyle] = useState<PopoverStyle | null>(null);

	const isoToFull = useMemo(() => getLangISOKeyToLangFullNameMap(), []);

	const options = useMemo<LanguageOption[]>(() => {
		const list: LanguageOption[] = [];
		for (const code of config.languages) {
			const name = isoToFull.get(code);
			if (name) list.push({ code, name });
		}
		return list;
	}, [isoToFull]);

	const activeCode = useMemo(() => {
		if (currentLanguage && isoToFull.has(currentLanguage)) return currentLanguage;
		if (i18n_client.language && isoToFull.has(i18n_client.language)) {
			return i18n_client.language;
		}
		return options[0]?.code ?? 'en';
	}, [currentLanguage, isoToFull, options]);

	const activeName = isoToFull.get(activeCode) ?? 'English';

	const computePosition = useCallback(() => {
		const trigger = triggerRef.current;
		if (!trigger) return;
		const rect = trigger.getBoundingClientRect();
		const margin = 12;
		const gap = 6;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const spaceBelow = Math.max(0, vh - rect.bottom - margin - gap);
		const spaceAbove = Math.max(0, rect.top - margin - gap);
		const listHeight = listRef.current?.scrollHeight ?? 320;
		const desiredHeight = Math.min(360, listHeight);
		const side: 'bottom' | 'top' =
			spaceBelow < Math.min(desiredHeight, 220) && spaceAbove > spaceBelow
				? 'top'
				: 'bottom';
		const available = Math.max(
			120,
			Math.min(360, side === 'bottom' ? spaceBelow : spaceAbove),
		);
		const maxWidth = Math.max(180, vw - margin * 2);
		const minWidth = Math.min(Math.max(rect.width, 190), maxWidth);
		const renderedWidth = Math.min(
			Math.max(listRef.current?.offsetWidth ?? minWidth, minWidth),
			maxWidth,
		);
		const left = Math.max(
			margin,
			Math.min(rect.left, vw - renderedWidth - margin),
		);
		const effectiveHeight = Math.min(available, listHeight || available);
		const top =
			side === 'bottom'
				? Math.min(rect.bottom + gap, vh - margin - effectiveHeight)
				: Math.max(margin, rect.top - gap - effectiveHeight);

		setPopoverStyle({
			left,
			top,
			minWidth,
			maxWidth,
			maxHeight: available,
			side,
		});
	}, []);

	const closeDropdown = useCallback((returnFocus = false) => {
		setIsOpen(false);
		if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
	}, []);

	const openDropdown = useCallback(() => {
		const idx = Math.max(
			0,
			options.findIndex((item) => item.code === activeCode),
		);
		setActiveIndex(idx);
		pointerRef.current = '';
		setIsOpen(true);
	}, [activeCode, options]);

	// scrolls only the list. scrollIntoView would move the page behind it as well.
	const revealOption = useCallback((index: number) => {
		const list = listRef.current;
		const row = list?.children[index] as HTMLElement | undefined;
		if (!list || !row) return;
		const top = row.offsetTop - 6;
		const bottom = row.offsetTop + row.offsetHeight + 6;
		if (top < list.scrollTop) list.scrollTop = top;
		else if (bottom > list.scrollTop + list.clientHeight) {
			list.scrollTop = bottom - list.clientHeight;
		}
	}, []);

	const moveTo = useCallback(
		(index: number) => {
			const next = Math.max(0, Math.min(options.length - 1, index));
			setActiveIndex(next);
			revealOption(next);
		},
		[options.length, revealOption],
	);

	// the list stands at the end of the page, so the browser can't know what follows the field.
	const leaveTo = useCallback(
		(step: 1 | -1) => {
			const trigger = triggerRef.current;
			closeDropdown(false);
			if (!trigger) return;
			const page = trigger.closest('dialog') ?? document.body;
			const controls = [
				...page.querySelectorAll<HTMLElement>(
					'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
				),
			].filter(
				(item) => item.tabIndex >= 0 && item.getClientRects().length > 0 && !item.closest('[inert]'),
			);
			const at = controls.indexOf(trigger);
			controls[(at + step + controls.length) % controls.length]?.focus();
		},
		[closeDropdown],
	);

	const selectLanguage = useCallback(
		async (newLang: string) => {
			closeDropdown(true);
			if (!newLang || newLang === activeCode) return;
			const reqId = ++requestIdRef.current;
			setCurrentLanguageHook(newLang);
			try {
				await i18n_client.changeLanguage(newLang);
				if (requestIdRef.current !== reqId) return;
				await window.electron?.ipcRenderer?.invoke?.(
					IpcEvents.AppLanguageChanged,
					newLang,
				);
			} catch (error) {
				console.error('Failed to change language:', error);
			}
		},
		[activeCode, closeDropdown, setCurrentLanguageHook],
	);

	const findTypeAheadIndex = useCallback(
		(key: string): number => {
			const now = Date.now();
			const state = typeAheadRef.current;
			state.query = now - state.at > 600 ? key : state.query + key;
			state.at = now;
			const query = state.query.toLocaleLowerCase();
			const start = state.query.length === 1 ? activeIndex + 1 : activeIndex;
			for (let offset = 0; offset < options.length; offset += 1) {
				const idx = (start + offset) % options.length;
				if (options[idx].name.toLocaleLowerCase().startsWith(query)) {
					return idx;
				}
			}
			return -1;
		},
		[activeIndex, options],
	);

	useLayoutEffect(() => {
		if (!isOpen) return;
		computePosition();
		const raf = requestAnimationFrame(() => {
			computePosition();
			revealOption(activeIndexRef.current);
			listRef.current?.focus({ preventScroll: true });
		});
		return () => cancelAnimationFrame(raf);
	}, [isOpen, computePosition, revealOption]);

	useEffect(() => {
		if (!isOpen) return;
		const onReposition = (event: Event): void => {
			// the list scrolls inside itself, and stays where it is.
			if (event.target === listRef.current) return;
			computePosition();
		};
		const onPointerDown = (event: PointerEvent): void => {
			const target = event.target as Node | null;
			if (!target) return;
			if (
				triggerRef.current?.contains(target) ||
				listRef.current?.contains(target)
			) {
				return;
			}
			if (
				id &&
				target instanceof Element &&
				target.closest('label')?.htmlFor === id
			) {
				return;
			}
			closeDropdown(false);
		};
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				closeDropdown(true);
			}
		};
		const dialog = triggerRef.current?.closest('dialog');
		const onDialogClose = (): void => {
			closeDropdown(false);
		};
		window.addEventListener('resize', onReposition);
		window.addEventListener('scroll', onReposition, true);
		document.addEventListener('fullscreenchange', onReposition);
		window.visualViewport?.addEventListener('resize', onReposition);
		document.addEventListener('pointerdown', onPointerDown, true);
		document.addEventListener('keydown', onKeyDown, true);
		dialog?.addEventListener('close', onDialogClose);
		return () => {
			window.removeEventListener('resize', onReposition);
			window.removeEventListener('scroll', onReposition, true);
			document.removeEventListener('fullscreenchange', onReposition);
			window.visualViewport?.removeEventListener('resize', onReposition);
			document.removeEventListener('pointerdown', onPointerDown, true);
			document.removeEventListener('keydown', onKeyDown, true);
			dialog?.removeEventListener('close', onDialogClose);
		};
	}, [isOpen, id, computePosition, closeDropdown]);

	const handleTriggerClick = (
		event: React.MouseEvent<HTMLButtonElement>,
	): void => {
		event.preventDefault();
		if (isOpen) closeDropdown(false);
		else openDropdown();
	};

	const handleTriggerKeyDown = (
		event: React.KeyboardEvent<HTMLButtonElement>,
	): void => {
		if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
			event.preventDefault();
			openDropdown();
		} else if (
			event.key.length === 1 &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.altKey
		) {
			const idx = findTypeAheadIndex(event.key);
			if (idx >= 0) {
				setActiveIndex(idx);
				void selectLanguage(options[idx].code);
			}
		}
	};

	const handleListKeyDown = (
		event: React.KeyboardEvent<HTMLDivElement>,
	): void => {
		switch (event.key) {
			case 'ArrowDown':
				event.preventDefault();
				moveTo(activeIndex + 1);
				break;
			case 'ArrowUp':
				event.preventDefault();
				moveTo(activeIndex - 1);
				break;
			case 'Home':
				event.preventDefault();
				moveTo(0);
				break;
			case 'End':
				event.preventDefault();
				moveTo(options.length - 1);
				break;
			case 'Enter':
			case ' ':
				event.preventDefault();
				if (options[activeIndex]) {
					void selectLanguage(options[activeIndex].code);
				}
				break;
			case 'Tab':
				event.preventDefault();
				leaveTo(event.shiftKey ? -1 : 1);
				break;
			default:
				if (
					event.key.length === 1 &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					const idx = findTypeAheadIndex(event.key);
					if (idx >= 0) moveTo(idx);
				}
				break;
		}
	};

	return (
		<div
			className={`dk-dropdown ce-lang-dropdown${isOpen ? ' is-open' : ''}`}
			data-value={activeCode}
		>
			<button
				ref={triggerRef}
				id={id}
				type="button"
				className="dk-dropdown__trigger dk-field ce-lang-dropdown__trigger"
				aria-label={ariaLabel}
				aria-haspopup="listbox"
				aria-expanded={isOpen}
				aria-controls={listboxId}
				onClick={handleTriggerClick}
				onKeyDown={handleTriggerKeyDown}
			>
				<span className="dk-dropdown__value" translate="no">
					{activeName}
				</span>
				<Icon
					name="chevron-down"
					size={16}
					className="dk-dropdown__chevron"
				/>
			</button>

			{isOpen &&
				typeof document !== 'undefined' &&
				createPortal(
					<div
						ref={listRef}
						id={listboxId}
						role="listbox"
						tabIndex={-1}
						translate="no"
						aria-label={ariaLabel}
						aria-activedescendant={`${listboxId}-${activeIndex}`}
						data-side={popoverStyle?.side ?? 'bottom'}
						className="dk-popover dk-dropdown__list ce-lang-dropdown__list"
						style={
							popoverStyle
								? {
										left: `${popoverStyle.left}px`,
										top: `${popoverStyle.top}px`,
										minWidth: `${popoverStyle.minWidth}px`,
										maxWidth: `${popoverStyle.maxWidth}px`,
										maxHeight: `${popoverStyle.maxHeight}px`,
									}
								: { left: '-9999px', top: '-9999px' }
						}
						onKeyDown={handleListKeyDown}
					>
						{options.map((option, index) => {
							const isSelected = option.code === activeCode;
							const isActive = index === activeIndex;
							return (
								<div
									key={option.code}
									id={`${listboxId}-${index}`}
									role="option"
									aria-selected={isSelected}
									data-value={option.code}
									className={`dk-dropdown__option${isActive ? ' is-active' : ''}`}
									onMouseDown={(event) => event.preventDefault()}
									onPointerMove={(event) => {
										// the browser also reports a pointer that rests while the list scrolls under it.
										const at = `${event.clientX},${event.clientY}`;
										if (at === pointerRef.current) return;
										pointerRef.current = at;
										if (activeIndex !== index) setActiveIndex(index);
									}}
									onClick={() => {
										void selectLanguage(option.code);
									}}
								>
									<span className="dk-dropdown__option-text">
										<span>{option.name}</span>
									</span>
									<Icon
										name="check"
										size={16}
										className="dk-dropdown__check"
									/>
								</div>
							);
						})}
					</div>,
					triggerRef.current?.closest('dialog[open]') ?? document.body,
				)}
		</div>
	);
}
