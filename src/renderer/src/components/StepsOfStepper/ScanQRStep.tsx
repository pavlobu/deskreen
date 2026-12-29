import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import config from '../../../../common/config';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import Logo192 from '../../assets/logo192.png';
import Icon from '@renderer/ui/Icon';
import { showToast } from '@renderer/ui/toastStore';

const { hostname } = config;

interface ScanQRStepProps {
	onOpenConnectedDevices?: () => void;
}

const ScanQRStep: React.FC<ScanQRStepProps> = ({ onOpenConnectedDevices }) => {
	const { t } = useTranslation();
	const [clientViewerPort, setClientViewerPort] = useState('80');
	const [isViewerSlotAvailable, setIsViewerSlotAvailable] = useState(true);
	const [roomID, setRoomID] = useState('');
	const [localLanIP, setLocalLanIP] = useState('');
	const [isQRCodeMagnified, setIsQRCodeMagnified] = useState(false);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		window.electron.ipcRenderer
			.invoke(IpcEvents.GetPort)
			.then((port) => {
				if (port !== undefined && port !== null) {
					setClientViewerPort(String(port));
				}
			})
			.catch((error) => {
				console.error('Failed to get port:', error);
			});
	}, []);

	useEffect(() => {
		let cancelled = false;

		const handleAvailabilityChange = (
			_: unknown,
			payload: { isAvailable: boolean },
		): void => {
			if (cancelled) return;
			const isAvailable = Boolean(payload?.isAvailable);
			setIsViewerSlotAvailable(isAvailable);
			if (!isAvailable) {
				setRoomID('');
				setIsQRCodeMagnified(false);
			}
		};

		window.electron.ipcRenderer
			.invoke(IpcEvents.GetViewerConnectionAvailability)
			.then((availability) => {
				if (cancelled) return;
				const isAvailable = Boolean(availability);
				setIsViewerSlotAvailable(isAvailable);
				if (!isAvailable) {
					setRoomID('');
					setIsQRCodeMagnified(false);
				}
			})
			.catch((error) => {
				console.error('Failed to get viewer slot availability:', error);
			});

		window.electron.ipcRenderer.on(
			IpcEvents.ViewerConnectionAvailabilityChanged,
			handleAvailabilityChange,
		);

		return () => {
			cancelled = true;
			window.electron.ipcRenderer.removeListener(
				IpcEvents.ViewerConnectionAvailabilityChanged,
				handleAvailabilityChange,
			);
		};
	}, []);

	useEffect(() => {
		let cancelled = false;
		const fetchRoomId = async (): Promise<void> => {
			try {
				const roomId = await window.electron.ipcRenderer.invoke(
					IpcEvents.GetWaitingForConnectionSharingSessionRoomId,
				);
				if (cancelled) return;
				if (
					typeof roomId === 'string' &&
					roomId !== '' &&
					isViewerSlotAvailable
				) {
					setRoomID(roomId);
				} else {
					setRoomID('');
				}
			} catch (error) {
				console.error('Failed to get room ID:', error);
			}
		};

		const fetchLocalIp = async (): Promise<void> => {
			try {
				const gotIP =
					await window.electron.ipcRenderer.invoke('get-local-lan-ip');
				if (!cancelled && gotIP) {
					setLocalLanIP(gotIP);
				}
			} catch (error) {
				console.error('Failed to get local LAN IP:', error);
			}
		};

		void fetchRoomId();
		void fetchLocalIp();
		const roomInterval = setInterval(() => {
			void fetchRoomId();
		}, 1000);
		const ipInterval = setInterval(() => {
			void fetchLocalIp();
		}, 1000);

		return () => {
			cancelled = true;
			clearInterval(roomInterval);
			clearInterval(ipInterval);
		};
	}, [isViewerSlotAvailable]);

	useEffect(() => {
		if (!isQRCodeMagnified) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') {
				setIsQRCodeMagnified(false);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isQRCodeMagnified]);

	const portString = useMemo(() => `:${clientViewerPort}`, [clientViewerPort]);
	const roomPath = useMemo(() => (roomID !== '' ? `/${roomID}` : ''), [roomID]);
	const shareUrl = useMemo(() => {
		if (!isViewerSlotAvailable) return '';
		if (localLanIP === '' || roomPath === '') return '';
		return `http://${localLanIP}${portString}${roomPath}`;
	}, [localLanIP, portString, roomPath, isViewerSlotAvailable]);

	const isQrInteractive = shareUrl !== '';

	const handleCopyAddress = (): void => {
		if (!isQrInteractive) return;
		void window.electron.ipcRenderer.invoke(
			IpcEvents.WriteTextToClipboard,
			shareUrl,
		);
		setCopied(true);
		showToast(t('ce-address-copied'), 'ok', 2600);
		setTimeout(() => setCopied(false), 2000);
	};

	const handleGetPro = (): void => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.OpenExternalLink,
			'https://deskreen.com/download',
		);
	};

	if (!isViewerSlotAvailable) {
		return (
			<div className="dk-card ce-limit-card">
				<span className="edition-tile" aria-hidden="true">
					<Icon name="devices" size={22} />
				</span>
				<h2
					style={{
						fontSize: 'calc(20px * var(--text-scale, 1))',
						fontWeight: 700,
						color: 'var(--text-strong)',
					}}
				>
					{t('one-viewing-client-is-connected-already')}
				</h2>
				<p
					style={{
						fontSize: 'var(--fs-small)',
						color: 'var(--text-2)',
						maxWidth: '46ch',
						lineHeight: 1.5,
					}}
				>
					{t('deskreen-ce-allows-only-one-client-at-same-time')}
				</p>

				<div
					style={{
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						gap: '6px',
						width: '100%',
						maxWidth: '320px',
					}}
				>
					<div
						style={{
							display: 'flex',
							justifyContent: 'space-between',
							width: '100%',
							fontSize: 'var(--fs-caption)',
							color: 'var(--text-2)',
						}}
					>
						<span>{t('viewing-client-connected-label')}</span>
						<strong style={{ fontFamily: 'var(--font-num)' }}>1 / 1</strong>
					</div>
					<div className="ce-meter" aria-label="1 of 1">
						<div className="ce-meter__fill is-full" style={{ width: '100%' }} />
					</div>
				</div>

				<div className="ce-limit-actions">
					<button
						type="button"
						className="dk-button edition-get"
						data-plan="pro"
						onClick={handleGetPro}
					>
						<Icon name="crown" size={18} />
						<span>{t('ce-get-pro')}</span>
					</button>
					<span className="ce-limit-hint">
						{t('this-will-be-available-only-in-pro-version')}
					</span>
					{onOpenConnectedDevices ? (
						<button
							type="button"
							className="dk-button dk-button--secondary"
							style={{ marginTop: '6px' }}
							onClick={onOpenConnectedDevices}
						>
							<Icon name="devices" size={18} />
							<span>{t('ce-manage-connected-device')}</span>
						</button>
					) : null}
				</div>
			</div>
		);
	}

	return (
		<>
			<div className="ce-two-col">
				<div className="dk-card ce-qr-card">
					<div className="ce-qr-wrap">
						{isQrInteractive ? (
							<button
								id="magnify-qr-code-button"
								type="button"
								className="ce-qr-box"
								title={t('click-to-make-bigger')}
								aria-label={t('click-to-make-bigger')}
								onClick={() => setIsQRCodeMagnified(true)}
							>
								<QRCodeSVG
									value={shareUrl}
									size={172}
									level="H"
									bgColor="#FFFFFF"
									fgColor="#050E23"
									imageSettings={{
										src: Logo192,
										width: 38,
										height: 38,
										excavate: true,
									}}
								/>
							</button>
						) : (
							<div className="ce-qr-box" style={{ cursor: 'default' }}>
								<span className="dk-spinner" style={{ width: 28, height: 28 }} />
							</div>
						)}
						{isQrInteractive ? (
							<div className="ce-qr-actions">
								<button
									type="button"
									className="dk-button dk-button--tertiary dk-button--icon dk-button--sm"
									title={t('click-to-make-bigger')}
									aria-label={t('click-to-make-bigger')}
									onClick={() => setIsQRCodeMagnified(true)}
								>
									<Icon name="maximize" size={16} />
								</button>
							</div>
						) : null}
					</div>

					<p
						style={{
							fontSize: 'var(--fs-small)',
							color: 'var(--text-2)',
							maxWidth: '38ch',
						}}
					>
						{t(
							'enter-the-following-address-in-browser-address-bar-on-any-device',
						)}
					</p>

					<button
						type="button"
						className={`ce-addr-btn${copied ? ' is-copied' : ''}`}
						disabled={!isQrInteractive}
						title={t('click-to-copy')}
						onClick={handleCopyAddress}
					>
						<span>{isQrInteractive ? shareUrl : t('waiting-for-connection')}</span>
						<Icon name={copied ? 'check' : 'copy'} size={16} />
					</button>

					<div className="ce-net-line">
						<Icon name="wifi" size={16} />
						<span>
							{t(
								'make-sure-your-computer-and-screen-viewing-device-are-connected-to-same-wi-fi',
							)}
						</span>
					</div>
				</div>

				<div className="dk-card ce-info-card">
					<h3
						style={{
							fontSize: 'var(--fs-section)',
							fontWeight: 700,
							color: 'var(--text-strong)',
						}}
					>
						{t('scan-the-qr-code-to-connect')}
					</h3>

					<ol className="edition-steps">
						<li>
							<span className="edition-tile" aria-hidden="true">
								<Icon name="qrcode" size={20} />
							</span>
							<div>
								<b>{t('connect')}</b>
								<span>
									{t(
										'enter-the-following-address-in-browser-address-bar-on-any-device',
									)}
								</span>
							</div>
						</li>
						<li>
							<span className="edition-tile" aria-hidden="true">
								<Icon name="shield-check" size={20} />
							</span>
							<div>
								<b>{t('allow')}</b>
								<span>{t('someone-is-trying-to-connect-do-you-allow')}</span>
							</div>
						</li>
						<li>
							<span className="edition-tile" aria-hidden="true">
								<Icon name="device-desktop" size={20} />
							</span>
							<div>
								<b>{t('select')}</b>
								<span>
									{t('choose-entire-screen-or-app-window-you-want-to-share')}
								</span>
							</div>
						</li>
					</ol>

					<p className="edition-note">
						{t('deskreen-ce-allows-only-one-client-at-same-time')}
					</p>
				</div>
			</div>

			{isQrInteractive && isQRCodeMagnified
				? createPortal(
						<div
							className="ce-dialog-backdrop"
							role="dialog"
							aria-modal="true"
							aria-label={t('scan-the-qr-code-to-connect')}
							onClick={(event) => {
								if (event.target === event.currentTarget) {
									setIsQRCodeMagnified(false);
								}
							}}
						>
							<div
								id="qr-code-dialog-inner"
								className="ce-dialog-panel"
								style={{ alignItems: 'center', textAlign: 'center' }}
							>
								<div
									style={{
										display: 'flex',
										alignItems: 'center',
										justifyContent: 'space-between',
										width: '100%',
									}}
								>
									<h2 className="dk-dialog__title">
										{t('scan-the-qr-code-to-connect')}
									</h2>
									<button
										type="button"
										className="dk-icon-button"
										aria-label={t('close')}
										onClick={() => setIsQRCodeMagnified(false)}
									>
										<Icon name="x" size={18} />
									</button>
								</div>

								<div
									style={{
										padding: '18px',
										borderRadius: '20px',
										background: '#FFFFFF',
										display: 'inline-flex',
									}}
								>
									<QRCodeSVG
										value={shareUrl}
										size={300}
										level="H"
										bgColor="#FFFFFF"
										fgColor="#050E23"
										imageSettings={{
											src: Logo192,
											width: 48,
											height: 48,
											excavate: true,
										}}
									/>
								</div>

								<div
									style={{
										display: 'flex',
										flexDirection: 'column',
										gap: '6px',
										width: '100%',
										alignItems: 'center',
									}}
								>
									<button
										type="button"
										className={`ce-addr-btn${copied ? ' is-copied' : ''}`}
										onClick={handleCopyAddress}
									>
										<span>{shareUrl}</span>
										<Icon name={copied ? 'check' : 'copy'} size={16} />
									</button>
									<span
										style={{
											fontSize: 'var(--fs-caption)',
											fontFamily: 'var(--font-mono)',
											color: 'var(--text-3)',
										}}
									>
										{`${hostname}${portString}${roomPath}`}
									</span>
								</div>
							</div>
						</div>,
						document.body,
					)
				: null}
		</>
	);
};

export default ScanQRStep;
