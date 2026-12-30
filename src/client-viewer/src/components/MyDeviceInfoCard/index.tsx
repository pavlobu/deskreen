import type React from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
	getViewerDeviceKind,
	type ViewerDeviceKind,
} from '../../ui/deviceKind';

interface MyDeviceInfoCardProps {
	myDeviceDetails: DeviceDetails;
	compact?: boolean;
	deviceKind?: ViewerDeviceKind;
}

const MyDeviceInfoCard: React.FC<MyDeviceInfoCardProps> = ({
	myDeviceDetails,
	compact = false,
	deviceKind: forcedDeviceKind,
}) => {
	const { t } = useTranslation();
	const detectedDeviceKind = useMemo(() => getViewerDeviceKind(), []);
	const deviceKind = forcedDeviceKind ?? detectedDeviceKind;

	const ip = myDeviceDetails.myIP || '—';
	const roomId = myDeviceDetails.myRoomId || '—';
	const deviceLabel = t(`vw-device-${deviceKind}`);
	const browser = myDeviceDetails.myBrowser?.trim() || '—';
	const os = myDeviceDetails.myOS?.trim() || '—';

	if (compact) {
		return (
			<dl className="vw-dl2 box">
				<div className="is-ip">
					<dt>{t('Device IP')}</dt>
					<dd>{ip}</dd>
				</div>
				<div>
					<dt>{t('Session ID')}</dt>
					<dd>{roomId}</dd>
				</div>
				<div>
					<dt>{t('Device Type')}</dt>
					<dd>{deviceLabel}</dd>
				</div>
				<div>
					<dt>{t('Device Browser')}</dt>
					<dd>{browser}</dd>
				</div>
				<div>
					<dt>{t('Device OS')}</dt>
					<dd>{os}</dd>
				</div>
			</dl>
		);
	}

	return (
		<section className="vw-card" aria-label={t('vw-details-title')}>
			<div className="vw-card-h">
				<b>{t('vw-details-title')}</b>
				<p>{t('vw-details-line')}</p>
			</div>

			<div className="vw-key">
				<div className="is-ip">
					<small>{t('Device IP')}</small>
					<b>{ip}</b>
				</div>
				<div>
					<small>{t('Session ID')}</small>
					<b>{roomId}</b>
				</div>
			</div>

			<dl className="vw-dl2">
				<div>
					<dt>{t('Device Type')}</dt>
					<dd>{deviceLabel}</dd>
				</div>
				<div>
					<dt>{t('Device Browser')}</dt>
					<dd>{browser}</dd>
				</div>
				<div>
					<dt>{t('Device OS')}</dt>
					<dd>{os}</dd>
				</div>
			</dl>
		</section>
	);
};

export default MyDeviceInfoCard;
