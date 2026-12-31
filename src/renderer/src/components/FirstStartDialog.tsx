import type React from 'react';
import { useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import AppDialog from '@renderer/ui/AppDialog';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '@renderer/components/LanguageSelector';
import InterfaceSizeSlider from '@renderer/components/InterfaceSizeSlider';
import { PlanButton } from '@renderer/components/Plans/PlanButton';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import { BrandIcon } from '@renderer/ui/BrandLogo';
import Icon from '@renderer/ui/Icon';
import {
	getEverythingIn,
	getPlanDevicesText,
	getPlanName,
	PLAN_DEVICES,
	PLAN_ICONS,
	type Plan,
} from '@renderer/ui/plans';
import {
	TEXT_SIZE_STEPS,
	type InterfaceSizeStep,
	type ThemeMode,
} from '@renderer/ui/theme';

const HELLO_PLANS: Plan[] = ['community', 'pro', 'teams'];

interface FirstStartDialogProps {
	isOpen: boolean;
	helloWord: string;
	onContinue: () => void;
}

const FirstStartDialog: React.FC<FirstStartDialogProps> = ({
	isOpen,
	helloWord,
	onContinue,
}) => {
	const { t } = useTranslation();
	const { themeMode, setThemeMode, textSize, setTextSize } =
		useContext(SettingsContext);
	const [draftInterfaceSize, setDraftInterfaceSize] =
		useState<InterfaceSizeStep | null>(null);
	const [isLookStep, setIsLookStep] = useState(false);

	if (!isOpen) return null;

	const themeOptions: { value: ThemeMode; label: string }[] = [
		{ value: 'system', label: t('ce-theme-system') },
		{ value: 'light', label: t('ce-theme-light') },
		{ value: 'dark', label: t('ce-theme-dark') },
	];

	if (!isLookStep) {
		return createPortal(
			<AppDialog
				key="hello"
				className="ce-dialog-backdrop"
				role="dialog"
				aria-modal="true"
				aria-labelledby="first-start-title"
			>
				<div className="ce-dialog-panel ce-dialog-panel--lg ce-first-start ce-hello">
					<div className="ce-hello__language">
						<LanguageSelector
							id="first-start-hello-lang"
							ariaLabel={t('language')}
						/>
					</div>

					<div className="ce-hello__head">
						<BrandIcon size={64} className="dk-brand__icon" />
						{/* the key fades every greeting in */}
						<h2 id="first-start-title" key={helloWord}>
							{helloWord}
						</h2>
						<p>{t('ce-hello-lead')}</p>
					</div>

					<div className="ce-hello__plans">
						{HELLO_PLANS.map((plan) => (
							<article key={plan} data-plan={plan}>
								<header>
									<span
										className="edition-tile"
										data-plan={plan}
										aria-hidden="true"
									>
										<Icon name={PLAN_ICONS[plan]} size={18} />
									</span>
									<b>{getPlanName(plan, t)}</b>
									<strong aria-hidden="true" translate="no">
										{PLAN_DEVICES[plan]}
									</strong>
								</header>
								<p>{getPlanDevicesText(plan, t)}</p>
								{plan === 'community' ? null : (
									<p className="ce-plan-includes">
										<Icon name="check" size={16} />
										<span>{getEverythingIn(plan, t)}</span>
									</p>
								)}
								<p>
									{plan === 'community'
										? t('ce-hello-community')
										: t(`ce-hello-${plan}`)}
								</p>
								{plan === 'community' || plan === 'conference' ? (
									<span className="edition-plan__state">
										{t('edition-free')}
									</span>
								) : (
									<PlanButton plan={plan} isSmall id={`hello-get-${plan}`} />
								)}
							</article>
						))}
					</div>

					<div className="dk-dialog__actions">
						<button
							type="button"
							id="first-start-community"
							className="dk-button dk-button--primary dk-button--lg"
							style={{ width: '100%' }}
							onClick={() => setIsLookStep(true)}
							data-initial-focus=""
						>
							<span>{t('ce-hello-start')}</span>
							<Icon name="chevron-right" size={18} />
						</button>
					</div>
				</div>
			</AppDialog>,
			document.body,
		);
	}

	return createPortal(
		<AppDialog
			key="look"
			className="ce-dialog-backdrop"
			role="dialog"
			aria-modal="true"
			aria-labelledby="first-start-look-title"
		>
			<div className="ce-dialog-panel ce-first-start">
				<div className="ce-hello__head">
					<h2 id="first-start-look-title">{t('ce-look-title')}</h2>
					<p>{t('ce-look-lead')}</p>
				</div>

				<div className="dk-card dk-card--flush">
					<div className="dk-row-setting">
						<div className="dk-row-setting__text">
							<label
								htmlFor="first-start-lang"
								className="dk-row-setting__title"
							>
								{t('language')}
							</label>
						</div>
						<LanguageSelector id="first-start-lang" ariaLabel={t('language')} />
					</div>

					<div className="dk-row-setting">
						<div className="dk-row-setting__text">
							<div className="dk-row-setting__title">{t('color-theme')}</div>
						</div>
						<div
							className="dk-segmented dk-segmented--sm"
							role="radiogroup"
							aria-label={t('color-theme')}
						>
							{themeOptions.map((opt) => (
								<button
									key={opt.value}
									type="button"
									role="radio"
									aria-checked={themeMode === opt.value}
									className="dk-segmented__option"
									onClick={() => setThemeMode(opt.value)}
								>
									{opt.label}
								</button>
							))}
						</div>
					</div>

					<div className="dk-row-setting">
						<div className="dk-row-setting__text">
							<label
								htmlFor="first-start-text-size"
								className="dk-row-setting__title"
							>
								{t('desktop-look-text')}
							</label>
						</div>
						<div className="look-slider look-slider--compact">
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
									id="first-start-text-size"
									type="range"
									min={0}
									max={TEXT_SIZE_STEPS.length - 1}
									step={1}
									value={Math.max(0, TEXT_SIZE_STEPS.indexOf(textSize))}
									aria-valuetext={`${textSize}%`}
									style={{
										['--fill' as string]: `${(Math.max(0, TEXT_SIZE_STEPS.indexOf(textSize)) / (TEXT_SIZE_STEPS.length - 1)) * 100}%`,
									}}
									onChange={(event) => {
										const next = TEXT_SIZE_STEPS[Number(event.target.value)];
										if (next !== undefined) setTextSize(next);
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
								htmlFor="first-start-text-size"
								translate="no"
							>
								{`${textSize}%`}
							</output>
						</div>
					</div>

					<div className="dk-row-setting">
						<div className="dk-row-setting__text">
							<label
								htmlFor="first-start-interface-size"
								className="dk-row-setting__title"
							>
								{t('desktop-look-interface')}
							</label>
						</div>
						<InterfaceSizeSlider
							id="first-start-interface-size"
							compact
							draft={draftInterfaceSize}
							setDraft={setDraftInterfaceSize}
						/>
					</div>
				</div>

				<div className="dk-dialog__actions">
					<button
						type="button"
						className="dk-button dk-button--secondary dk-button--lg"
						onClick={() => setIsLookStep(false)}
					>
						<Icon name="arrow-left" size={18} />
						<span>{t('go-back')}</span>
					</button>
					<button
						type="button"
						id="first-start-continue"
						className="dk-button dk-button--primary dk-button--lg"
						onClick={onContinue}
						data-initial-focus=""
					>
						<span>{t('continue')}</span>
						<Icon name="chevron-right" size={18} />
					</button>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default FirstStartDialog;
