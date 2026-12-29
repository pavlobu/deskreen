import type React from 'react';
import { useTranslation } from 'react-i18next';

interface MyDeviceInfoCardProps {
	myDeviceDetails: DeviceDetails;
	compact?: boolean;
}

const MyDeviceInfoCard: React.FC<MyDeviceInfoCardProps> = ({
	myDeviceDetails,
	compact = false,
}) => {
	const { t } = useTranslation();

	const ip = myDeviceDetails.myIP || '—';
	const roomId = myDeviceDetails.myRoomId || '—';
	const deviceType = myDeviceDetails.myDeviceType || '—';
	const browser = myDeviceDetails.myBrowser || '—';
	const os = myDeviceDetails.myOS || '—';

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
					<dd>{deviceType}</dd>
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
		<aside className="vw-card" aria-label={t('My Device Info')}>
			<div className="vw-card-h">
				<b>{t('My Device Info')}</b>
				<p>
					{t(
						'These details should match with the ones that you see in alert popup on computer screen, where Deskreen-CE is running',
					)}
				</p>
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
					<dd>{deviceType}</dd>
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
		</aside>
	);
};

export default MyDeviceInfoCard;
