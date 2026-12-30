import type React from 'react';
import { createPortal } from 'react-dom';
import AppDialog from '@renderer/ui/AppDialog';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';

interface NoWifiDialogProps {
	isOpen: boolean;
}

const NoWifiDialog: React.FC<NoWifiDialogProps> = ({ isOpen }) => {
	const { t } = useTranslation();

	if (!isOpen) return null;

	return createPortal(
		<AppDialog
			className="ce-dialog-backdrop"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby="no-wifi-dialog-title"
		>
			<div className="ce-dialog-panel ce-dialog-panel--sm dk-dialog--warn">
				<div
					style={{
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						textAlign: 'center',
						gap: '14px',
						padding: '8px 4px',
					}}
				>
					<span className="dk-dialog__icon" aria-hidden="true">
						<Icon name="wifi-off" size={26} />
					</span>
					<h2 id="no-wifi-dialog-title" className="dk-dialog__title">
						{t('no-wifi-and-lan-connection')}
					</h2>
					<p className="dk-dialog__text">
						{t('deskreen-ce-works-only-with-wifi-and-lan-networks')}
					</p>
					<div
						style={{
							display: 'inline-flex',
							alignItems: 'center',
							gap: '10px',
							padding: '8px 16px',
							borderRadius: 'var(--radius-pill)',
							background: 'var(--surface)',
							border: '1px solid var(--border)',
							fontSize: 'var(--fs-small)',
							color: 'var(--text-2)',
						}}
					>
						<span className="dk-spinner" style={{ width: 16, height: 16 }} />
						<span>{t('waiting-for-connection')}</span>
					</div>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default NoWifiDialog;
