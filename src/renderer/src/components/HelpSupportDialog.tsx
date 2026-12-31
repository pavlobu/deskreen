import type React from 'react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import AppDialog from '@renderer/ui/AppDialog';
import { useTranslation } from 'react-i18next';
import { SettingRow } from '@renderer/components/Settings/SettingRow';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { IpcEvents } from '../../../common/IpcEvents.enum';

interface HelpSupportDialogProps {
	isOpen: boolean;
	onClose: () => void;
	onFixReset: () => void;
}

const CHECKS: { step: number; icon: IconName }[] = [
	{ step: 1, icon: 'wifi' },
	{ step: 2, icon: 'shield-check' },
	{ step: 3, icon: 'lock' },
	{ step: 4, icon: 'keyboard' },
];

const HelpSupportDialog: React.FC<HelpSupportDialogProps> = ({
	isOpen,
	onClose,
	onFixReset,
}) => {
	const { t } = useTranslation();
	const [isChecking, setIsChecking] = useState(false);

	if (!isOpen) return null;

	const openLink = (url: string): void => {
		void window.electron.ipcRenderer.invoke(IpcEvents.OpenExternalLink, url);
	};

	return createPortal(
		<AppDialog
			className="ce-dialog-backdrop"
			role="dialog"
			onDismiss={onClose}
			aria-labelledby="help-support-title"
		>
			<div className="ce-dialog-panel">
				<div className="dk-dialog__header">
					<span className="dk-dialog__icon" aria-hidden="true">
						<Icon name="lifebuoy" size={24} />
					</span>
					<div className="dk-dialog__heading">
						<h2 id="help-support-title" className="dk-dialog__title">
							{t('ce-help-support')}
						</h2>
						<p className="dk-dialog__text">{t('fix-reset-tooltip')}</p>
					</div>
					<button
						type="button"
						className="dk-icon-button"
						aria-label={t('close')}
						onClick={onClose}
					>
						<Icon name="x" size={18} />
					</button>
				</div>

				<div className="dk-dialog__body">
					<div className="ce-rows">
						<SettingRow
							icon="wifi"
							title={t('onboarding-my-device-does-not-connect')}
							text={t('onboarding-four-things-stop-a-device-from-connecting')}
						>
							<button
								type="button"
								className="dk-button dk-button--secondary dk-button--sm"
								aria-expanded={isChecking}
								aria-controls="help-connection-steps"
								onClick={() => setIsChecking((previous) => !previous)}
							>
								<Icon name="help-circle" size={16} />
								<span>{t('onboarding-show-me')}</span>
							</button>
						</SettingRow>
						{isChecking ? (
							<ol id="help-connection-steps" className="ce-checks">
								{CHECKS.map(({ step, icon }) => (
									<li key={step}>
										<span className="ce-setting-icon" aria-hidden="true">
											<Icon name={icon} size={18} />
										</span>
										<span>
											<b>{t(`no-connection-${step}-title`)}</b>
											<span>{t(`no-connection-${step}-text`)}</span>
										</span>
									</li>
								))}
							</ol>
						) : null}

						<SettingRow
							icon="tool"
							title={t('fix-reset')}
							text={t('ce-fix-reset-desc')}
						>
							<button
								type="button"
								className="dk-button dk-button--primary dk-button--sm"
								onClick={() => {
									onFixReset();
									onClose();
								}}
							>
								<Icon name="refresh" size={16} />
								<span>{t('fix-reset')}</span>
							</button>
						</SettingRow>

						<SettingRow
							icon="school"
							title={t('tutorial')}
							text="deskreen.com/howto"
						>
							<button
								type="button"
								className="dk-button dk-button--secondary dk-button--sm"
								onClick={() => openLink('https://deskreen.com/howto')}
							>
								<Icon name="external-link" size={15} />
								<span>{t('learn-more')}</span>
							</button>
						</SettingRow>

						<SettingRow
							icon="bug"
							title={t('bug-report-title')}
							text="github.com/pavlobu/deskreen"
						>
							<div className="ce-row-actions">
								<button
									type="button"
									className="dk-button dk-button--tertiary dk-button--sm"
									onClick={() =>
										openLink('https://github.com/pavlobu/deskreen/issues')
									}
								>
									<span>{t('search-issues')}</span>
								</button>
								<button
									type="button"
									className="dk-button dk-button--secondary dk-button--sm"
									onClick={() =>
										openLink('https://github.com/pavlobu/deskreen/issues/new')
									}
								>
									<Icon name="external-link" size={15} />
									<span>{t('bug-report-title')}</span>
								</button>
							</div>
						</SettingRow>
					</div>
				</div>

				<div className="dk-dialog__actions">
					<button
						type="button"
						className="dk-button dk-button--secondary"
						onClick={onClose}
					>
						{t('close')}
					</button>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default HelpSupportDialog;
