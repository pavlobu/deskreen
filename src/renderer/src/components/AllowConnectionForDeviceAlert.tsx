import type React from 'react';
import { createPortal } from 'react-dom';
import AppDialog from '@renderer/ui/AppDialog';
import { useTranslation } from 'react-i18next';
import DeviceInfoCallout from './DeviceInfoCallout';
import LegacyDeviceNote from './LegacyDeviceNote';
import type { Device } from '../../../common/Device';
import Icon from '@renderer/ui/Icon';

interface AllowConnectionForDeviceAlertProps {
	device: Device | null;
	isOpen: boolean;
	onCancel: () => void;
	onConfirm: () => void;
}

const AllowConnectionForDeviceAlert: React.FC<
	AllowConnectionForDeviceAlertProps
> = ({ device, isOpen, onCancel, onConfirm }) => {
	const { t } = useTranslation();

	if (!isOpen) return null;

	return createPortal(
		<AppDialog
			className="ce-dialog-backdrop class-allow-device-to-connect-alert"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby="allow-device-dialog-title"
		>
			<div className="ce-dialog-panel">
				<div className="dk-dialog__header">
					<span className="dk-dialog__icon" aria-hidden="true">
						<Icon name="broadcast" size={24} />
					</span>
					<div className="dk-dialog__heading">
						<h2 id="allow-device-dialog-title" className="dk-dialog__title">
							{t('someone-is-trying-to-connect-do-you-allow')}
						</h2>
					</div>
				</div>

				<div className="dk-dialog__body">
					<div data-coach="ip">
						<DeviceInfoCallout
							deviceType={device?.deviceType}
							deviceIP={device?.deviceIP}
							deviceOS={device?.deviceOS}
							deviceBrowser={device?.deviceBrowser}
							deviceRoomId={device?.deviceRoomId}
						/>
					</div>
					<LegacyDeviceNote device={device} isShort />
				</div>

				<div className="dk-dialog__actions">
					<button
						type="button"
						className="dk-button dk-button--danger"
						onClick={onCancel}
					>
						<Icon name="x" size={18} />
						<span>{t('deny')}</span>
					</button>
					<button
						type="button"
						className="dk-button dk-button--primary"
						onClick={onConfirm}
						data-initial-focus=""
					>
						<Icon name="check" size={18} />
						<span>{t('allow')}</span>
					</button>
				</div>
			</div>
		</AppDialog>,
		document.body,
	);
};

export default AllowConnectionForDeviceAlert;
