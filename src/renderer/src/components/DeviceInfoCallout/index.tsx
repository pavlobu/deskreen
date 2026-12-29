import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';

interface DeviceInfoCalloutProps {
	deviceType: string | undefined;
	deviceIP: string | undefined;
	deviceOS: string | undefined;
	deviceBrowser: string | undefined;
	deviceRoomId: string | undefined;
	showTitle?: boolean;
	showIpHint?: boolean;
}

const DeviceInfoCallout: React.FC<DeviceInfoCalloutProps> = ({
	deviceType,
	deviceIP,
	deviceOS,
	deviceRoomId,
	deviceBrowser,
	showTitle = false,
	showIpHint = true,
}) => {
	const { t } = useTranslation();

	return (
		<div
			id="device-info-callout"
			style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
		>
			{showTitle ? (
				<h4
					style={{
						fontSize: 'var(--fs-section)',
						fontWeight: 700,
						color: 'var(--text-strong)',
					}}
				>
					{t('partner-device-info')}
				</h4>
			) : null}

			<dl className="dk-details">
				<dt>{t('device-ip')}</dt>
				<dd>
					<span
						className="ce-ip-highlight"
						title={t(
							'this-should-match-with-device-ip-displayed-on-the-screen-of-device-that-is-trying-to-connect',
						)}
					>
						<Icon name="shield-check" size={15} />
						<span className="device-ip-span">{deviceIP || '—'}</span>
					</span>
				</dd>

				<dt>{t('device-connection-id')}</dt>
				<dd style={{ fontFamily: 'var(--font-mono)' }}>
					{deviceRoomId || '—'}
				</dd>

				<dt>{t('device-type')}</dt>
				<dd>{deviceType || '—'}</dd>

				<dt>{t('device-browser')}</dt>
				<dd>{deviceBrowser || '—'}</dd>

				<dt>{t('device-os')}</dt>
				<dd>{deviceOS || '—'}</dd>
			</dl>

			{showIpHint ? (
				<p
					style={{
						fontSize: 'var(--fs-caption)',
						color: 'var(--text-3)',
						lineHeight: 1.45,
					}}
				>
					{t(
						'this-should-match-with-device-ip-displayed-on-the-screen-of-device-that-is-trying-to-connect',
					)}{' '}
					{t('if-ip-addresses-dont-match-click-disconnect-button')}
				</p>
			) : null}
		</div>
	);
};

export default DeviceInfoCallout;
