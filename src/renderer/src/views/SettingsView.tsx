import type React from 'react';
import { useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import LanguageSelector from '@renderer/components/LanguageSelector';
import UpdateCard from '@renderer/components/UpdateCard';
import { BrandIcon } from '@renderer/ui/BrandLogo';
import Icon from '@renderer/ui/Icon';
import {
	INTERFACE_SIZE_STEPS,
	TEXT_SIZE_STEPS,
	TEXT_WEIGHT_STROKES,
	type InterfaceSizeStep,
	type TextSizeStep,
	type TextWeight,
	type ThemeMode,
} from '@renderer/ui/theme';
import { IpcEvents } from '../../../common/IpcEvents.enum';

export type SettingsTab = 'general' | 'plans' | 'appearance' | 'about';

interface SettingsViewProps {
	tab: SettingsTab;
	currentVersion: string;
	latestVersion: string;
	hasUpdate: boolean;
	onFixReset: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({
	tab,
	currentVersion,
	latestVersion,
	hasUpdate,
	onFixReset,
}) => {
	const { t } = useTranslation();
	const {
		themeMode,
		setThemeMode,
		textSize,
		setTextSize,
		textWeight,
		setTextWeight,
		interfaceSize,
		setInterfaceSize,
		resetLook,
	} = useContext(SettingsContext);

	// Draft slider values preview live on the sample card without moving the slider under the pointer.
	const [draftTextSize, setDraftTextSize] = useState<TextSizeStep | null>(null);
	const [draftInterfaceSize, setDraftInterfaceSize] =
		useState<InterfaceSizeStep | null>(null);

	const commitTextSize = useCallback(
		(next: TextSizeStep | null): void => {
			if (next === null) return;
			setDraftTextSize(null);
			if (next !== textSize) {
				setTextSize(next);
			}
		},
		[setTextSize, textSize],
	);

	const commitInterfaceSize = useCallback(
		(next: InterfaceSizeStep | null): void => {
			if (next === null) return;
			setDraftInterfaceSize(null);
			if (next !== interfaceSize) {
				setInterfaceSize(next);
			}
		},
		[interfaceSize, setInterfaceSize],
	);

	const openExternal = (url: string): void => {
		void window.electron.ipcRenderer.invoke(IpcEvents.OpenExternalLink, url);
	};

	const [isResetModalOpen, setIsResetModalOpen] = useState(false);
	const [isResettingApp, setIsResettingApp] = useState(false);

	useEffect(() => {
		if (!isResetModalOpen) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && !isResettingApp) {
				setIsResetModalOpen(false);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isResetModalOpen, isResettingApp]);

	const handleConfirmResetApp = useCallback(async (): Promise<void> => {
		if (isResettingApp) return;
		setIsResettingApp(true);
		try {
			try {
				localStorage.clear();
				sessionStorage.clear();
			} catch {
				// ignore storage errors; main process also clears session storage
			}
			await window.electron.ipcRenderer.invoke(
				IpcEvents.ResetAppSettingsAndRestart,
			);
		} catch (error) {
			console.error('Failed to reset app settings and restart:', error);
			setIsResettingApp(false);
		}
	}, [isResettingApp]);

	if (tab === 'general') {
		return (
			<>
				<div className="ce-settings-panel">
					{hasUpdate ? (
						<UpdateCard
							currentVersion={currentVersion}
							latestVersion={latestVersion}
						/>
					) : null}

					<div className="dk-card dk-card--flush">
						<div className="dk-row-setting">
							<div className="dk-row-setting__text">
								<label
									htmlFor="settings-lang-select"
									className="dk-row-setting__title"
								>
									{t('language')}
								</label>
								<div className="dk-row-setting__desc">
									{t('ce-language-desc')}
								</div>
							</div>
							<LanguageSelector
								id="settings-lang-select"
								ariaLabel={t('language')}
							/>
						</div>

						<div className="dk-row-setting">
							<div className="dk-row-setting__text">
								<div className="dk-row-setting__title">{t('fix-reset')}</div>
								<div className="dk-row-setting__desc">
									{t('fix-reset-tooltip')}
								</div>
							</div>
							<button
								type="button"
								className="dk-button dk-button--secondary dk-button--sm"
								onClick={onFixReset}
							>
								<Icon name="refresh" size={16} />
								<span>{t('fix-reset')}</span>
							</button>
						</div>
					</div>

					<section
						className="dk-card ce-danger-card"
						aria-labelledby="general-reset-title"
						aria-describedby="general-reset-text"
					>
						<span className="ce-setting-icon ce-setting-icon--danger" aria-hidden="true">
							<Icon name="refresh" size={20} />
						</span>
						<div className="ce-danger-card__text">
							<b id="general-reset-title">{t('ce-reset-app-title')}</b>
							<span id="general-reset-text">
								{t('reset-app-data-card-description')}
							</span>
						</div>
						<button
							id="desktop-reset-app-data"
							type="button"
							className="dk-button dk-button--danger dk-button--sm"
							aria-haspopup="dialog"
							onClick={() => setIsResetModalOpen(true)}
						>
							<Icon name="refresh" size={16} />
							<span>{t('reset-app-data-confirm')}</span>
						</button>
					</section>
				</div>

				{isResetModalOpen
					? createPortal(
							<div
								className="ce-dialog-backdrop"
								role="alertdialog"
								aria-modal="true"
								aria-labelledby="reset-app-data-title"
								aria-describedby="reset-app-data-message"
								onClick={(event) => {
									if (
										event.target === event.currentTarget &&
										!isResettingApp
									) {
										setIsResetModalOpen(false);
									}
								}}
							>
								<div className="ce-dialog-panel ce-dialog-panel--sm dk-dialog--danger">
									<div className="dk-dialog__header">
										<span className="dk-dialog__icon" aria-hidden="true">
											<Icon name="alert-triangle" size={24} />
										</span>
										<div className="dk-dialog__heading">
											<h2
												id="reset-app-data-title"
												className="dk-dialog__title"
											>
												{t('reset-app-data-modal-title')}
											</h2>
											<p
												id="reset-app-data-message"
												className="dk-dialog__text"
											>
												{t('ce-reset-app-modal-desc')}
											</p>
										</div>
									</div>

									<div className="dk-dialog__actions">
										<button
											type="button"
											className="dk-button dk-button--secondary"
											disabled={isResettingApp}
											onClick={() => setIsResetModalOpen(false)}
											autoFocus
										>
											{t('cancel')}
										</button>
										<button
											id="confirm-reset-app-data"
											type="button"
											className={`dk-button dk-button--danger${isResettingApp ? ' is-busy' : ''}`}
											disabled={isResettingApp}
											onClick={() => {
												void handleConfirmResetApp();
											}}
										>
											<Icon name="refresh" size={16} />
											<span>{t('reset-app-data-confirm')}</span>
										</button>
									</div>
								</div>
							</div>,
							document.body,
						)
					: null}
			</>
		);
	}

	if (tab === 'appearance') {
		const themes: {
			mode: ThemeMode;
			title: string;
			sub: string;
		}[] = [
			{
				mode: 'system',
				title: t('ce-theme-system'),
				sub: t('desktop-theme-system-hint'),
			},
			{
				mode: 'light',
				title: t('ce-theme-light'),
				sub: t('desktop-theme-light-hint'),
			},
			{
				mode: 'dark',
				title: t('ce-theme-dark'),
				sub: t('desktop-theme-dark-hint'),
			},
		];

		const weights: { value: TextWeight; label: string }[] = [
			{ value: 'regular', label: t('desktop-look-weight-regular') },
			{ value: 'medium', label: t('desktop-look-weight-medium') },
			{ value: 'bold', label: t('desktop-look-weight-bold') },
		];

		const shownTextSize = draftTextSize ?? textSize;
		const shownInterfaceSize = draftInterfaceSize ?? interfaceSize;
		const textSizeIndex = Math.max(0, TEXT_SIZE_STEPS.indexOf(shownTextSize));
		const interfaceSizeIndex = Math.max(
			0,
			INTERFACE_SIZE_STEPS.indexOf(shownInterfaceSize),
		);
		const textFillPct =
			(textSizeIndex / (TEXT_SIZE_STEPS.length - 1)) * 100;
		const interfaceFillPct =
			(interfaceSizeIndex / (INTERFACE_SIZE_STEPS.length - 1)) * 100;

		const isStandardLook =
			shownTextSize === 100 &&
			textWeight === 'regular' &&
			shownInterfaceSize === 100;

		const isMac = document.documentElement.dataset.platform === 'mac';
		const modKey = isMac ? '⌘' : 'Ctrl';
		const interfaceHint = t('desktop-look-interface-hint')
			.replace('{{larger}}', `${modKey} +`)
			.replace('{{smaller}}', `${modKey} −`);

		const previewScale = shownTextSize / 100;
		const previewTitleScale = 1 + (previewScale - 1) / 2;
		const previewStyle = {
			'--text-scale': String(previewScale),
			'--text-scale-title': String(previewTitleScale),
			'--text-stroke': TEXT_WEIGHT_STROKES[textWeight],
			zoom: shownInterfaceSize / interfaceSize,
		} as React.CSSProperties;

		return (
			<div
				className="ce-settings-panel look-panel"
				id="settings-panel-appearance"
			>
				<fieldset className="look-themes">
					<legend>{t('color-theme')}</legend>
					<div
						className="look-themes__grid"
						role="radiogroup"
						aria-label={t('color-theme')}
					>
						{themes.map((item) => (
							<button
								key={item.mode}
								type="button"
								role="radio"
								aria-checked={themeMode === item.mode}
								className="look-theme"
								onClick={() => setThemeMode(item.mode)}
							>
								<span className="look-theme__art" aria-hidden="true">
									{item.mode === 'system' ? (
										<>
											<span className="look-window" data-window="light">
												<i />
												<i />
												<i />
												<i />
											</span>
											<span className="look-window" data-window="dark">
												<i />
												<i />
												<i />
												<i />
											</span>
										</>
									) : (
										<span className="look-window" data-window={item.mode}>
											<i />
											<i />
											<i />
											<i />
										</span>
									)}
								</span>
								<span className="look-theme__text">
									<b>{item.title}</b>
									<small>{item.sub}</small>
								</span>
							</button>
						))}
					</div>
				</fieldset>

				<div className="dk-card look-card">
					<div className="look-heading">
						<h4>{t('desktop-look-title')}</h4>
						<button
							id="look-reset-button"
							type="button"
							className="dk-button dk-button--tertiary dk-button--sm"
							disabled={isStandardLook}
							onClick={() => {
								setDraftTextSize(null);
								setDraftInterfaceSize(null);
								resetLook();
							}}
						>
							<Icon name="refresh" size={16} />
							<span>{t('desktop-look-reset')}</span>
						</button>
					</div>

					<div className="look-stage" aria-hidden="true">
						<div className="look-preview" style={previewStyle}>
							<span className="look-preview__icon">
								<Icon name="device-tablet" size={22} />
							</span>
							<span className="look-preview__text">
								<b>{t('desktop-look-preview-name')}</b>
								<span>{t('connected')}</span>
							</span>
							<span className="look-preview__button">
								{t('desktop-look-preview-button')}
							</span>
						</div>
					</div>

					<div className="look-row">
						<div className="look-row__text">
							<label htmlFor="desktop-text-size">
								{t('desktop-look-text')}
							</label>
							<span className="look-hint" id="desktop-text-size-hint">
								{t('desktop-look-text-hint')}
							</span>
						</div>
						<div className="look-slider">
							<span className="look-letter" aria-hidden="true" translate="no">
								A
							</span>
							<span className="look-slider__track">
								<span className="look-slider__ticks" aria-hidden="true">
									{TEXT_SIZE_STEPS.map((step) => (
										<i
											key={step}
											data-standard={step === 100 ? '' : undefined}
										/>
									))}
								</span>
								<input
									id="desktop-text-size"
									type="range"
									min={0}
									max={TEXT_SIZE_STEPS.length - 1}
									step={1}
									value={textSizeIndex}
									aria-valuetext={`${shownTextSize}%`}
									aria-describedby="desktop-text-size-hint"
									style={{ ['--fill' as string]: `${textFillPct}%` }}
									onChange={(event) => {
										const next = TEXT_SIZE_STEPS[Number(event.target.value)];
										if (next !== undefined) setDraftTextSize(next);
									}}
									onPointerUp={(event) =>
										commitTextSize(
											TEXT_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftTextSize,
										)
									}
									onTouchEnd={(event) =>
										commitTextSize(
											TEXT_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftTextSize,
										)
									}
									onBlur={(event) =>
										commitTextSize(
											TEXT_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftTextSize,
										)
									}
									onKeyUp={(event) => {
										if (
											[
												'ArrowLeft',
												'ArrowRight',
												'ArrowUp',
												'ArrowDown',
												'Home',
												'End',
												'PageUp',
												'PageDown',
											].includes(event.key)
										) {
											commitTextSize(
												TEXT_SIZE_STEPS[Number(event.currentTarget.value)] ??
													draftTextSize,
											);
										}
									}}
								/>
							</span>
							<span
								className="look-letter look-letter--large"
								aria-hidden="true"
								translate="no"
							>
								A
							</span>
							<output
								className="look-slider__value"
								htmlFor="desktop-text-size"
								translate="no"
							>
								{`${shownTextSize}%`}
							</output>
						</div>
					</div>

					<div
						className="look-row"
						role="radiogroup"
						aria-labelledby="desktop-text-weight"
						aria-describedby="desktop-text-weight-hint"
					>
						<div className="look-row__text">
							<span id="desktop-text-weight">{t('desktop-look-weight')}</span>
							<span className="look-hint" id="desktop-text-weight-hint">
								{t('desktop-look-weight-hint')}
							</span>
						</div>
						<div className="look-weights">
							{weights.map((item) => (
								<button
									key={item.value}
									type="button"
									role="radio"
									aria-checked={textWeight === item.value}
									className="look-weight"
									onClick={() => setTextWeight(item.value)}
								>
									<i
										data-weight={item.value}
										aria-hidden="true"
										translate="no"
									>
										Aa
									</i>
									<span>{item.label}</span>
								</button>
							))}
						</div>
					</div>

					<div className="look-row">
						<div className="look-row__text">
							<label htmlFor="desktop-interface-size">
								{t('desktop-look-interface')}
							</label>
							<span className="look-hint" id="desktop-interface-size-hint">
								{interfaceHint}
							</span>
						</div>
						<div className="look-slider">
							<span className="look-letter" aria-hidden="true">
								<Icon name="app-window" size={15} />
							</span>
							<span className="look-slider__track">
								<span className="look-slider__ticks" aria-hidden="true">
									{INTERFACE_SIZE_STEPS.map((step) => (
										<i
											key={step}
											data-standard={step === 100 ? '' : undefined}
										/>
									))}
								</span>
								<input
									id="desktop-interface-size"
									type="range"
									min={0}
									max={INTERFACE_SIZE_STEPS.length - 1}
									step={1}
									value={interfaceSizeIndex}
									aria-valuetext={`${shownInterfaceSize}%`}
									aria-describedby="desktop-interface-size-hint"
									style={{ ['--fill' as string]: `${interfaceFillPct}%` }}
									onChange={(event) => {
										const next =
											INTERFACE_SIZE_STEPS[Number(event.target.value)];
										if (next !== undefined) setDraftInterfaceSize(next);
									}}
									onPointerUp={(event) =>
										commitInterfaceSize(
											INTERFACE_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftInterfaceSize,
										)
									}
									onTouchEnd={(event) =>
										commitInterfaceSize(
											INTERFACE_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftInterfaceSize,
										)
									}
									onBlur={(event) =>
										commitInterfaceSize(
											INTERFACE_SIZE_STEPS[Number(event.currentTarget.value)] ??
												draftInterfaceSize,
										)
									}
									onKeyUp={(event) => {
										if (
											[
												'ArrowLeft',
												'ArrowRight',
												'ArrowUp',
												'ArrowDown',
												'Home',
												'End',
												'PageUp',
												'PageDown',
											].includes(event.key)
										) {
											commitInterfaceSize(
												INTERFACE_SIZE_STEPS[
													Number(event.currentTarget.value)
												] ?? draftInterfaceSize,
											);
										}
									}}
								/>
							</span>
							<span
								className="look-letter look-letter--large"
								aria-hidden="true"
							>
								<Icon name="app-window" size={23} />
							</span>
							<output
								className="look-slider__value"
								htmlFor="desktop-interface-size"
								translate="no"
							>
								{`${shownInterfaceSize}%`}
							</output>
						</div>
					</div>

					<p className="look-note">
						<Icon name="info-circle" size={16} />
						<span>{t('desktop-look-note')}</span>
					</p>
				</div>
			</div>
		);
	}

	if (tab === 'plans') {
		return (
			<div className="ce-settings-panel ce-settings-panel--wide">
				<div className="edition-plans__cards">
					<article
						className="edition-plan"
						id="plan-community"
						data-plan="community"
						data-current="true"
						aria-labelledby="plan-name-community"
					>
						<header>
							<span
								className="edition-tile"
								data-plan="community"
								aria-hidden="true"
							>
								<Icon name="device-desktop" size={18} />
							</span>
							<h3 id="plan-name-community">
								{t('subscription-plan-community')}
							</h3>
						</header>
						<p>{t('edition-who-community')}</p>
						<ul className="edition-benefits" data-plan="community">
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-plan-community-b1')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-plan-community-b2')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-plan-community-b3')}</span>
							</li>
						</ul>
						<footer>
							<b>{t('edition-free')}</b>
							<span className="edition-plan__state">
								{t('ce-current-plan')}
							</span>
						</footer>
					</article>

					<article
						className="edition-plan"
						id="plan-pro"
						data-plan="pro"
						aria-labelledby="plan-name-pro"
					>
						<header>
							<span className="edition-tile" data-plan="pro" aria-hidden="true">
								<Icon name="crown" size={18} />
							</span>
							<h3 id="plan-name-pro">Pro</h3>
						</header>
						<p>{t('edition-who-pro')}</p>
						<ul className="edition-benefits" data-plan="pro">
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-vd-benefit-1')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-vd-benefit-2')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-vd-benefit-3')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-vd-benefit-4')}</span>
							</li>
						</ul>
						<footer>
							<button
								type="button"
								className="dk-button edition-get"
								data-plan="pro"
								id="plan-get-pro"
								onClick={() => openExternal('https://deskreen.com/download')}
							>
								<Icon name="crown" size={16} />
								<span>{t('ce-get-pro')}</span>
							</button>
						</footer>
					</article>

					<article
						className="edition-plan"
						id="plan-teams"
						data-plan="teams"
						aria-labelledby="plan-name-teams"
					>
						<span className="edition-plan__flag">
							<Icon name="users" size={14} />
							<span>{t('edition-best-for-groups')}</span>
						</span>
						<header>
							<span
								className="edition-tile"
								data-plan="teams"
								aria-hidden="true"
							>
								<Icon name="users" size={18} />
							</span>
							<h3 id="plan-name-teams">Teams</h3>
						</header>
						<p>{t('edition-who-teams')}</p>
						<ul className="edition-benefits" data-plan="teams">
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-pres-benefit-1')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-pres-benefit-2')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-pres-benefit-3')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-pres-benefit-4')}</span>
							</li>
						</ul>
						<footer>
							<button
								type="button"
								className="dk-button edition-get"
								data-plan="teams"
								id="plan-get-teams"
								onClick={() => openExternal('https://deskreen.com/download')}
							>
								<Icon name="users" size={16} />
								<span>{t('ce-get-teams')}</span>
							</button>
						</footer>
					</article>

					<article
						className="edition-plan"
						id="plan-conference"
						data-plan="conference"
						aria-labelledby="plan-name-conference"
					>
						<header>
							<span
								className="edition-tile"
								data-plan="conference"
								aria-hidden="true"
							>
								<Icon name="building" size={18} />
							</span>
							<h3 id="plan-name-conference">
								{t('subscription-plan-conference')}
							</h3>
						</header>
						<p>{t('edition-who-conference')}</p>
						<ul className="edition-benefits" data-plan="conference">
							<li>
								<Icon name="check" size={16} />
								<span>{t('edition-b-no-limit')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('edition-b-trusted-no-limit')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('edition-b-venue')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('edition-b-guests')}</span>
							</li>
							<li>
								<Icon name="check" size={16} />
								<span>{t('ce-plan-conference-everything')}</span>
							</li>
						</ul>
						<footer>
							<button
								type="button"
								className="dk-button edition-get"
								data-plan="conference"
								id="plan-get-conference"
								onClick={() => openExternal('https://deskreen.com/download')}
							>
								<Icon name="building" size={16} />
								<span>{t('ce-get-conference')}</span>
							</button>
						</footer>
					</article>
				</div>

				<article
					className="edition-custom"
					id="plan-custom"
					aria-labelledby="plan-name-custom"
				>
					<span className="edition-plan__flag">
						<Icon name="shield-check" size={14} />
						<span>{t('edition-custom-flag')}</span>
					</span>
					<span className="edition-tile" aria-hidden="true">
						<Icon name="shield-check" size={22} />
					</span>
					<div className="edition-custom__text">
						<h3 id="plan-name-custom">{t('edition-custom')}</h3>
						<p>{t('edition-custom-text')}</p>
						<ul>
							<li>
								<Icon name="check" size={14} />
								<span>{t('edition-custom-branding')}</span>
							</li>
							<li>
								<Icon name="check" size={14} />
								<span>{t('edition-custom-volume')}</span>
							</li>
							<li>
								<Icon name="check" size={14} />
								<span>{t('edition-custom-security')}</span>
							</li>
							<li>
								<Icon name="check" size={14} />
								<span>{t('edition-custom-limits')}</span>
							</li>
						</ul>
					</div>
					<div className="edition-custom__action">
						<b>{t('edition-custom-price')}</b>
						<button
							type="button"
							className="dk-button edition-get"
							data-plan="custom"
							id="plan-contact"
							onClick={() => openExternal('https://deskreen.com/get-in-touch')}
						>
							<Icon name="message-circle" size={16} />
							<span>{t('edition-contact')}</span>
						</button>
					</div>
				</article>
			</div>
		);
	}

	return (
		<div className="ce-settings-panel">
			<div className="dk-card ce-about">
				<BrandIcon size={72} className="dk-brand__icon" />
				<h2
					style={{
						fontSize: 'calc(24px * var(--text-scale-title, 1))',
						fontWeight: 700,
						color: 'var(--text-strong)',
					}}
				>
					{t('about-deskreen')}
				</h2>
				<span className="dk-pill">
					{`${t('version')}: ${currentVersion || '—'}`}
				</span>
				<p
					style={{
						fontSize: 'var(--fs-small)',
						color: 'var(--text-2)',
						maxWidth: '48ch',
					}}
				>
					{`${t('copyright')} © ${new Date().getFullYear()} Pavlo Buidenkov`}
				</p>

				<div className="ce-about__links">
					<button
						type="button"
						className="dk-button dk-button--secondary dk-button--sm"
						onClick={() => openExternal('https://www.deskreen.com')}
					>
						<Icon name="world" size={16} />
						<span>{t('website')}</span>
					</button>
					<button
						type="button"
						className="dk-button dk-button--tertiary dk-button--sm"
						onClick={() => openExternal('https://deskreen.com/howto')}
					>
						<Icon name="school" size={16} />
						<span>{t('tutorial')}</span>
					</button>
					<button
						type="button"
						className="dk-button dk-button--tertiary dk-button--sm"
						onClick={() => openExternal('https://www.linkedin.com/in/pavlobu/')}
					>
						<Icon name="external-link" size={16} />
						<span>Pavlo Buidenkov</span>
					</button>
				</div>
			</div>
		</div>
	);
};

export default SettingsView;
