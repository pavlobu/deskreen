import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import DeviceInfoCallout from '@renderer/components/DeviceInfoCallout';
import SharingSourcePreviewCard from '@renderer/components/SharingSourcePreviewCard';
import type { Device } from '../../../common/Device';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import isProduction from '../../../common/isProduction';
import Icon from '@renderer/ui/Icon';
import { showToast } from '@renderer/ui/toastStore';

export type DeviceWithDesktopCapturerSourceId = Device & {
	desktopCapturerSourceId: string;
};

interface ConnectedDevicesViewProps {
	handleReset: () => void;
	onOpenTrustedDevices: () => void;
	onDevicesUpdated?: (devices: Device[]) => void;
}

const ConnectedDevicesView: React.FC<ConnectedDevicesViewProps> = ({
	handleReset,
	onOpenTrustedDevices,
	onDevicesUpdated,
}) => {
	const { t } = useTranslation();
	const [isAlertDisconnectAllOpen, setIsAlertDisconnectAllOpen] =
		useState(false);
	const [connectedDevices, setConnectedDevices] = useState<
		DeviceWithDesktopCapturerSourceId[]
	>([]);

	const fetchConnectedDevices = useCallback(async (): Promise<void> => {
		try {
			const devices: Device[] = await window.electron.ipcRenderer.invoke(
				IpcEvents.GetConnectedDevices,
			);
			const list = Array.isArray(devices) ? devices : [];
			const devicesWithSourceIds: DeviceWithDesktopCapturerSourceId[] = [];

			for (const device of list) {
				const sharingSourceId = await window.electron.ipcRenderer.invoke(
					IpcEvents.GetDesktopCapturerSourceIdBySharingSessionId,
					device.sharingSessionID,
				);
				devicesWithSourceIds.push({
					...device,
					desktopCapturerSourceId:
						typeof sharingSourceId === 'string' ? sharingSourceId : '',
				});
			}

			setConnectedDevices(devicesWithSourceIds);
			onDevicesUpdated?.(list);
		} catch (error) {
			console.error('Failed to fetch connected devices:', error);
		}
	}, [onDevicesUpdated]);

	useEffect(() => {
		void fetchConnectedDevices();
		const interval = setInterval(() => {
			void fetchConnectedDevices();
		}, 3000);
		return () => clearInterval(interval);
	}, [fetchConnectedDevices]);

	useEffect(() => {
		if (!isAlertDisconnectAllOpen) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') {
				setIsAlertDisconnectAllOpen(false);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isAlertDisconnectAllOpen]);

	const handleDisconnectOne = useCallback(
		async (device: DeviceWithDesktopCapturerSourceId): Promise<void> => {
			setConnectedDevices((prev) => prev.filter((item) => item.id !== device.id));
			await window.electron.ipcRenderer.invoke(
				IpcEvents.DisconnectPeerAndDestroySharingSessionBySessionID,
				device.sharingSessionID,
			);
			await window.electron.ipcRenderer.invoke(
				IpcEvents.DisconnectDeviceById,
				device.id,
			);
			showToast(
				t(
					'device-is-successfully-disconnected-by-you-you-can-connect-a-new-device',
				),
				'ok',
			);
			void fetchConnectedDevices();
		},
		[fetchConnectedDevices, t],
	);

	const handleDisconnectAll = useCallback((): void => {
		const snapshot = [...connectedDevices];
		setIsAlertDisconnectAllOpen(false);
		setConnectedDevices([]);
		setTimeout(
			() => {
				for (const device of snapshot) {
					void window.electron.ipcRenderer.invoke(
						IpcEvents.DisconnectPeerAndDestroySharingSessionBySessionID,
						device.sharingSessionID,
					);
				}
				void window.electron.ipcRenderer.invoke(IpcEvents.DisconnectAllDevices);
				handleReset();
				showToast(t('all-devices-are-successfully-disconnected'), 'ok');
				void fetchConnectedDevices();
			},
			isProduction() ? 300 : 0,
		);
	}, [connectedDevices, fetchConnectedDevices, handleReset, t]);

	const handleGetPro = (): void => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.OpenExternalLink,
			'https://deskreen.com/download',
		);
	};

	const isAtLimit = connectedDevices.length >= 1;
	const fillPct = Math.min(100, connectedDevices.length * 100);

	return (
		<div className="ce-devices-page">
			<div className="dk-card ce-meter-card">
				<div className="ce-meter-card__body">
					<div className="ce-meter-card__head">
						<strong style={{ fontSize: 'var(--fs-body)' }}>
							{t('ce-community-limit-title')}
						</strong>
						<span
							style={{
								fontFamily: 'var(--font-num)',
								fontSize: 'var(--fs-small)',
								fontWeight: 700,
								color: isAtLimit ? 'var(--warn-text)' : 'var(--info-text)',
							}}
						>
							{`${connectedDevices.length} / 1`}
						</span>
					</div>
					<div className="ce-meter" style={{ maxWidth: 'none' }}>
						<div
							className={`ce-meter__fill${isAtLimit ? ' is-full' : ''}`}
							style={{ width: `${fillPct}%` }}
						/>
					</div>
					<span
						style={{
							fontSize: 'var(--fs-caption)',
							color: 'var(--text-3)',
						}}
					>
						{t('deskreen-ce-allows-only-one-client-at-same-time')}
					</span>
				</div>

				<div className="ce-meter-card__cta">
					<button
						type="button"
						className="dk-button edition-get dk-button--sm"
						data-plan="pro"
						onClick={handleGetPro}
					>
						<Icon name="crown" size={16} />
						<span>{t('ce-get-pro')}</span>
					</button>
					<span className="ce-limit-hint">{t('ce-more-devices-with-pro')}</span>
				</div>
			</div>

			<div
				style={{
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'space-between',
					gap: '12px',
					flexWrap: 'wrap',
				}}
			>
				<span
					style={{
						fontSize: 'var(--fs-small)',
						color: 'var(--text-2)',
					}}
				>
					{connectedDevices.length > 0
						? `${connectedDevices.length} ${t('connected').toLowerCase()}`
						: t('ce-no-connected-devices')}
				</span>

				<button
					type="button"
					className="dk-button dk-button--danger dk-button--sm"
					disabled={connectedDevices.length === 0}
					onClick={() => setIsAlertDisconnectAllOpen(true)}
				>
					<Icon name="plug-connected-x" size={16} />
					<span>{t('disconnect-all-devices')}</span>
				</button>
			</div>

			{connectedDevices.length === 0 ? (
				<div className="dk-card dk-empty">
					<span className="dk-empty__icon" aria-hidden="true">
						<Icon name="devices" size={26} />
					</span>
					<h3 className="dk-empty__title">{t('ce-no-connected-devices')}</h3>
					<p className="dk-empty__text">{t('ce-no-connected-devices-desc')}</p>
					<button
						type="button"
						className="dk-button dk-button--primary"
						onClick={onOpenTrustedDevices}
					>
						<Icon name="qrcode" size={18} />
						<span>{t('connect-new-device')}</span>
					</button>
				</div>
			) : (
				<div className="dk-list">
					{connectedDevices.map((device) => (
						<article
							key={device.id}
							className="dk-card ce-device-card connected-device-card"
						>
							<div
								style={{
									display: 'flex',
									flexDirection: 'column',
									gap: '14px',
								}}
							>
								<DeviceInfoCallout
									showTitle
									showIpHint={false}
									deviceType={device.deviceType}
									deviceOS={device.deviceOS}
									deviceIP={device.deviceIP}
									deviceBrowser={device.deviceBrowser}
									deviceRoomId={device.deviceRoomId}
								/>

								<div>
									<button
										id={`disconnect-device-${device.deviceIP}`}
										type="button"
										className="dk-button dk-button--danger dk-button--sm"
										onClick={() => {
											void handleDisconnectOne(device);
										}}
									>
										<Icon name="plug-connected-x" size={16} />
										<span>{t('disconnect')}</span>
									</button>
								</div>
							</div>

							<SharingSourcePreviewCard
								variant="preview"
								isLive
								sharingSourceID={device.desktopCapturerSourceId}
							/>
						</article>
					))}
				</div>
			)}

			{isAlertDisconnectAllOpen
				? createPortal(
						<div
							className="ce-dialog-backdrop"
							role="alertdialog"
							aria-modal="true"
							aria-labelledby="disconnect-all-dialog-title"
							onClick={(event) => {
								if (event.target === event.currentTarget) {
									setIsAlertDisconnectAllOpen(false);
								}
							}}
						>
							<div className="ce-dialog-panel ce-dialog-panel--sm dk-dialog--danger">
								<div className="dk-dialog__header">
									<span className="dk-dialog__icon" aria-hidden="true">
										<Icon name="alert-triangle" size={24} />
									</span>
									<div className="dk-dialog__heading">
										<h2
											id="disconnect-all-dialog-title"
											className="dk-dialog__title"
										>
											{t(
												'are-you-sure-you-want-to-disconnect-all-connected-viewing-devices',
											)}
										</h2>
										<p className="dk-dialog__text">
											{`${t('this-step-can-not-be-undone')}. ${t('you-will-have-to-connect-all-devices-manually-again')}`}
										</p>
									</div>
								</div>

								<div className="dk-dialog__actions">
									<button
										type="button"
										className="dk-button dk-button--secondary"
										onClick={() => setIsAlertDisconnectAllOpen(false)}
										autoFocus
									>
										{t('no-cancel')}
									</button>
									<button
										type="button"
										className="dk-button dk-button--danger"
										onClick={handleDisconnectAll}
									>
										{t('yes-disconnect-all')}
									</button>
								</div>
							</div>
						</div>,
						document.body,
					)
				: null}
		</div>
	);
};

export default ConnectedDevicesView;
