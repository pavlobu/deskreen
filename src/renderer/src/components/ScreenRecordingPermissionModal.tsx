import type React from 'react';
import { useCallback } from 'react';
import { createPortal } from 'react-dom';
import AppDialog from '@renderer/ui/AppDialog';
import { useTranslation } from 'react-i18next';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import Icon from '@renderer/ui/Icon';

interface ScreenRecordingPermissionModalProps {
	isOpen: boolean;
}

export const MACOS_SCREEN_RECORDING_SETTINGS_URL =
	'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';

const ScreenRecordingPermissionModal: React.FC<
	ScreenRecordingPermissionModalProps
> = ({ isOpen }) => {
	const { t } = useTranslation();

	const handleOpenSettings = useCallback(() => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.OpenExternalLink,
			MACOS_SCREEN_RECORDING_SETTINGS_URL,
		);
	}, []);

	const handleRestartApp = useCallback(() => {
		void window.electron.ipcRenderer.invoke(IpcEvents.RelaunchApp);
	}, []);

	if (!isOpen) return null;

	return createPortal(
		<AppDialog
			className="ce-dialog-backdrop"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby="screen-recording-perm-title"
		>
			<div className="ce-dialog-panel dk-dialog--warn">
				<div className="dk-dialog__header">
					<span className="dk-dialog__icon" aria-hidden="true">
						<Icon name="alert-triangle" size={24} />
					</span>
					<div className="dk-dialog__heading">
						<h2 id="screen-recording-perm-title" className="dk-dialog__title">
							{t('screen-recording-permission-required')}
						</h2>
						<p className="dk-dialog__text">
							{t('screen-recording-permission-message')}
						</p>
					</div>
				</div>

				<div className="dk-dialog__body">
					<div className="dk-banner dk-banner--warn" role="note">
						<Icon name="info-circle" size={18} />
						<span className="dk-banner__text">
							{t('screen-recording-permission-restart-reminder')}
						</span>
					</div>
				</div>

				<div className="dk-dialog__actions ce-dialog-actions--stack">
					<button
						type="button"
						className="dk-button dk-button--primary"
						onClick={handleOpenSettings}
						data-initial-focus=""
					>
						<Icon name="settings" size={18} />
						<span>{t('screen-recording-permission-open-settings')}</span>
					</button>
					<button
						type="button"
						className="dk-button dk-button--secondary"
						onClick={handleRestartApp}
					>
						<Icon name="refresh" size={18} />
						<span>{t('screen-recording-permission-restart-app')}</span>
					</button>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default ScreenRecordingPermissionModal;
