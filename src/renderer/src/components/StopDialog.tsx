import type React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import AppDialog from '@renderer/ui/AppDialog';
import Icon, { type IconName } from '@renderer/ui/Icon';

interface StopDialogProps {
	icon: IconName;
	title: string;
	text: string;
	confirmText: string;
	onConfirm: () => void;
	onKeep: () => void;
}

/** Asked before somebody who is watching loses the picture. */
const StopDialog: React.FC<StopDialogProps> = ({
	icon,
	title,
	text,
	confirmText,
	onConfirm,
	onKeep,
}) => {
	const { t } = useTranslation();
	return createPortal(
		<AppDialog
			className="ce-dialog-backdrop"
			role="alertdialog"
			onDismiss={onKeep}
			aria-labelledby="stop-dialog-title"
			aria-describedby="stop-dialog-text"
		>
			<div className="ce-dialog-panel ce-dialog-panel--sm dk-dialog--danger">
				<div className="dk-dialog__header">
					<span className="dk-dialog__icon" aria-hidden="true">
						<Icon name={icon} size={24} />
					</span>
					<div className="dk-dialog__heading">
						<h2 id="stop-dialog-title" className="dk-dialog__title">
							{title}
						</h2>
						<p id="stop-dialog-text" className="dk-dialog__text">
							{text}
						</p>
					</div>
				</div>
				<div className="dk-dialog__actions">
					<button
						type="button"
						className="dk-button dk-button--secondary"
						data-initial-focus=""
						onClick={onKeep}
					>
						{t('quit-keep')}
					</button>
					<button
						type="button"
						className="dk-button dk-button--danger"
						onClick={onConfirm}
					>
						{confirmText}
					</button>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default StopDialog;
