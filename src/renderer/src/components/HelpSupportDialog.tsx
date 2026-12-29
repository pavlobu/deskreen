import type React from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import { IpcEvents } from '../../../common/IpcEvents.enum';

interface HelpSupportDialogProps {
	isOpen: boolean;
	onClose: () => void;
	onFixReset: () => void;
}

const HelpSupportDialog: React.FC<HelpSupportDialogProps> = ({
	isOpen,
	onClose,
	onFixReset,
}) => {
	const { t } = useTranslation();

	useEffect(() => {
		if (!isOpen) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isOpen, onClose]);

	if (!isOpen) return null;

	const openLink = (url: string): void => {
		void window.electron.ipcRenderer.invoke(IpcEvents.OpenExternalLink, url);
	};

	return createPortal(
		<div
			className="ce-dialog-backdrop"
			role="dialog"
			aria-modal="true"
			aria-labelledby="help-support-title"
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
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
					<div className="dk-card dk-card--flush">
						<div className="dk-row-setting">
							<div className="dk-row-setting__text">
								<div className="dk-row-setting__title">{t('fix-reset')}</div>
								<div className="dk-row-setting__desc">
									{t('ce-fix-reset-desc')}
								</div>
							</div>
							<button
								type="button"
								className="dk-button dk-button--danger dk-button--sm"
								onClick={() => {
									onFixReset();
									onClose();
								}}
							>
								<Icon name="refresh" size={16} />
								<span>{t('fix-reset')}</span>
							</button>
						</div>

						<div className="dk-row-setting">
							<div className="dk-row-setting__text">
								<div className="dk-row-setting__title">{t('tutorial')}</div>
								<div className="dk-row-setting__desc">deskreen.com/howto</div>
							</div>
							<button
								type="button"
								className="dk-button dk-button--tertiary dk-button--sm"
								onClick={() => openLink('https://deskreen.com/howto')}
							>
								<Icon name="external-link" size={15} />
								<span>{t('learn-more')}</span>
							</button>
						</div>

						<div className="dk-row-setting">
							<div className="dk-row-setting__text">
								<div className="dk-row-setting__title">
									{t('community-discussions')}
								</div>
								<div className="dk-row-setting__desc">
									github.com/pavlobu/deskreen
								</div>
							</div>
							<button
								type="button"
								className="dk-button dk-button--tertiary dk-button--sm"
								onClick={() =>
									openLink('https://github.com/pavlobu/deskreen/issues')
								}
							>
								<Icon name="external-link" size={15} />
								<span>{t('search-issues')}</span>
							</button>
						</div>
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
		</div>,
		document.body,
	);
};

export default HelpSupportDialog;
