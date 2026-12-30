import type React from 'react';
import { createPortal } from 'react-dom';
import AppDialog, { DialogStack } from '@renderer/ui/AppDialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import DeskreenStepper from './DeskreenStepper';
import type { Device } from '../../../common/Device';
import ScreenRecordingPermissionModal from '@renderer/components/ScreenRecordingPermissionModal';
import AllowConnectionForDeviceAlert from '@renderer/components/AllowConnectionForDeviceAlert';
import FirstStartDialog from '@renderer/components/FirstStartDialog';
import NoWifiDialog from '@renderer/components/NoWifiDialog';
import HelpSupportDialog from '@renderer/components/HelpSupportDialog';
import UpdateCard from '@renderer/components/UpdateCard';
import WelcomeView from '@renderer/views/WelcomeView';
import ConnectedDevicesView from '@renderer/views/ConnectedDevicesView';
import EditionPreviewView from '@renderer/views/EditionPreviewView';
import SettingsView, { type SettingsTab } from '@renderer/views/SettingsView';
import { BrandIcon, BrandWordmark } from '@renderer/ui/BrandLogo';
import Icon from '@renderer/ui/Icon';
import Toasts from '@renderer/ui/Toasts';
import { showToast } from '@renderer/ui/toastStore';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import { useScreenRecordingPermission } from '@renderer/hooks/useScreenRecordingPermission';
import { getShuffledArrayOfHello } from '@renderer/configs/i18next.config.client';

type AppPage =
	| 'welcome'
	| 'trusted-devices'
	| 'connected-devices'
	| 'presentation'
	| 'virtual-displays'
	| 'settings';

interface ActivityItem {
	id: number;
	title: string;
	body: string;
	time: string;
}

const DISMISSED_OFFERS_KEY = 'deskreen_ce_dismissed_offers';
const SIDEBAR_COLLAPSED_KEY = 'deskreen_ce_sidebar_collapsed';

function readDismissedOffers(): Record<'pro' | 'teams', boolean> {
	try {
		const raw = localStorage.getItem(DISMISSED_OFFERS_KEY);
		if (raw) {
			const parsed = JSON.parse(raw) as Partial<Record<'pro' | 'teams', boolean>>;
			return { pro: Boolean(parsed.pro), teams: Boolean(parsed.teams) };
		}
	} catch {
		// ignore storage errors
	}
	return { pro: false, teams: false };
}

function readSidebarCollapsed(): boolean {
	try {
		return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
	} catch {
		return false;
	}
}

function formatDuration(seconds: number): string {
	const mins = Math.floor(seconds / 60);
	const secs = seconds % 60;
	return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function HomePage(): React.ReactElement {
	const { t } = useTranslation();
	const hasScreenPermission = useScreenRecordingPermission();

	const [page, setPage] = useState<AppPage>('trusted-devices');
	const [lastAppPage, setLastAppPage] = useState<Exclude<AppPage, 'settings'>>(
		'trusted-devices',
	);
	const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
	const [collapsed, setCollapsed] = useState<boolean>(readSidebarCollapsed);
	const [isNarrow, setIsNarrow] = useState<boolean>(
		() => window.innerWidth < 940,
	);
	const [dismissedOffers, setDismissedOffers] = useState<
		Record<'pro' | 'teams', boolean>
	>(readDismissedOffers);

	// Stepper / sharing state
	const [activeStep, setActiveStep] = useState(0);
	const [isAllowDeviceAlertOpen, setIsAllowDeviceAlertOpen] = useState(false);
	const [isUserAllowedConnection, setIsUserAllowedConnection] = useState(false);
	const [pendingConnectionDevice, setPendingConnectionDevice] =
		useState<Device | null>(null);

	// Global status state
	const [connectedDevices, setConnectedDevices] = useState<Device[]>([]);
	const [shareSeconds, setShareSeconds] = useState(0);
	const [isNoWiFiError, setIsNoWiFiError] = useState(false);
	const [isFirstStartOpen, setIsFirstStartOpen] = useState(false);
	const [helloWord, setHelloWord] = useState('Hello');
	const [isHelpOpen, setIsHelpOpen] = useState(false);
	const [dialogs, setDialogs] = useState<HTMLDialogElement[]>([]);
	const dialog = dialogs.at(-1);
	const [devicesOverPrompt, setDevicesOverPrompt] = useState(false);

	// Versions & bell popover
	const [latestVersion, setLatestVersion] = useState('');
	const [currentVersion, setCurrentVersion] = useState('');
	const [isBellOpen, setIsBellOpen] = useState(false);
	const [activities, setActivities] = useState<ActivityItem[]>([]);
	const bellWrapRef = useRef<HTMLDivElement | null>(null);

	const pushActivity = useCallback((title: string, body: string): void => {
		const now = new Date();
		const time = now.toLocaleTimeString([], {
			hour: '2-digit',
			minute: '2-digit',
		});
		setActivities((prev) =>
			[{ id: Date.now() + Math.random(), title, body, time }, ...prev].slice(
				0,
				6,
			),
		);
	}, []);

	// Responsive narrow check across resizes, fullscreen transitions, and zoom changes
	useEffect(() => {
		const media = window.matchMedia('(max-width: 940px)');
		const syncNarrow = (): void => {
			setIsNarrow(
				media.matches || (window.innerWidth > 0 && window.innerWidth < 940),
			);
		};
		syncNarrow();
		media.addEventListener('change', syncNarrow);
		window.addEventListener('resize', syncNarrow);
		document.addEventListener('fullscreenchange', syncNarrow);
		const observer =
			typeof ResizeObserver === 'function'
				? new ResizeObserver(syncNarrow)
				: null;
		observer?.observe(document.documentElement);
		return () => {
			media.removeEventListener('change', syncNarrow);
			window.removeEventListener('resize', syncNarrow);
			document.removeEventListener('fullscreenchange', syncNarrow);
			observer?.disconnect();
		};
	}, []);

	// Fetch current & latest version (same IPC as legacy CE, with follow-up checks in case main's async tag fetch completes after mount)
	useEffect(() => {
		let cancelled = false;
		const fetchVersions = async (): Promise<void> => {
			try {
				const [latest, current] = await Promise.all([
					window.electron.ipcRenderer.invoke('get-latest-version'),
					window.electron.ipcRenderer.invoke('get-current-version'),
				]);
				if (cancelled) return;
				if (typeof latest === 'string' && latest !== '') {
					setLatestVersion(latest);
				}
				if (typeof current === 'string' && current !== '') {
					setCurrentVersion(current);
				}
			} catch (err) {
				console.error('Failed to fetch versions:', err);
			}
		};
		void fetchVersions();
		const retryShort = setTimeout(() => {
			void fetchVersions();
		}, 4000);
		const retryLater = setTimeout(() => {
			void fetchVersions();
		}, 15000);
		return () => {
			cancelled = true;
			clearTimeout(retryShort);
			clearTimeout(retryLater);
		};
	}, []);

	// First-time start check
	useEffect(() => {
		let helloInterval: ReturnType<typeof setInterval> | undefined;
		let cancelled = false;

		const checkFirstStart = async (): Promise<void> => {
			try {
				const isFirst = await window.electron.ipcRenderer.invoke(
					IpcEvents.GetIsFirstTimeAppStart,
				);
				if (cancelled) return;
				setIsFirstStartOpen(Boolean(isFirst));
				if (!isFirst) return;
				const helloWords = getShuffledArrayOfHello();
				let pos = 0;
				helloInterval = setInterval(() => {
					pos = (pos + 1) % helloWords.length;
					setHelloWord(helloWords[pos]);
				}, 3500);
			} catch (err) {
				console.error('Failed to check first start:', err);
			}
		};

		void checkFirstStart();
		return () => {
			cancelled = true;
			if (helloInterval) clearInterval(helloInterval);
		};
	}, []);

	// Wi-Fi / LAN check
	useEffect(() => {
		const wifiCheckInterval = setInterval(async () => {
			try {
				const isConnected = await window.electron.ipcRenderer.invoke(
					'check-wifi-connection',
				);
				setIsNoWiFiError(!isConnected);
			} catch (err) {
				console.error('Wi-Fi check failed:', err);
			}
		}, 1500);

		return () => clearInterval(wifiCheckInterval);
	}, []);

	// Poll connected devices globally for sidebar badge, status pill & timer
	useEffect(() => {
		let cancelled = false;
		const fetchDevices = async (): Promise<void> => {
			try {
				const devices = await window.electron.ipcRenderer.invoke(
					IpcEvents.GetConnectedDevices,
				);
				if (!cancelled && Array.isArray(devices)) {
					setConnectedDevices(devices);
				}
			} catch (err) {
				console.error('Failed to poll connected devices:', err);
			}
		};
		void fetchDevices();
		const interval = setInterval(() => {
			void fetchDevices();
		}, 2000);
		return () => {
			cancelled = true;
			clearInterval(interval);
		};
	}, []);

	// Live elapsed sharing timer when a device is connected
	const isSharingLive = connectedDevices.length > 0;
	useEffect(() => {
		if (!isSharingLive) {
			setShareSeconds(0);
			return;
		}
		const timer = setInterval(() => {
			setShareSeconds((prev) => prev + 1);
		}, 1000);
		return () => clearInterval(timer);
	}, [isSharingLive]);

	// Initialize waiting sharing session & listen for incoming device connections globally
	useEffect(() => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.CreateWaitingForConnectionSharingSession,
		);

		const handlePendingConnectionDevice = (
			_: unknown,
			device: Device,
		): void => {
			setPendingConnectionDevice(device);
			setIsAllowDeviceAlertOpen(true);
		};

		window.electron.ipcRenderer.on(
			IpcEvents.SetPendingConnectionDevice,
			handlePendingConnectionDevice,
		);

		return () => {
			window.electron.ipcRenderer.removeListener(
				IpcEvents.SetPendingConnectionDevice,
				handlePendingConnectionDevice,
			);
		};
	}, []);

	// Close bell popover on outside click / Esc
	useEffect(() => {
		if (!isBellOpen) return;
		const onMouseDown = (event: Event): void => {
			if (
				bellWrapRef.current &&
				!bellWrapRef.current.contains(event.target as Node)
			) {
				setIsBellOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			setIsBellOpen(false);
			bellWrapRef.current?.querySelector('button')?.focus();
		};
		document.addEventListener('mousedown', onMouseDown);
		document.addEventListener('focusin', onMouseDown);
		window.addEventListener('keydown', onKeyDown, true);
		return () => {
			document.removeEventListener('mousedown', onMouseDown);
			document.removeEventListener('focusin', onMouseDown);
			window.removeEventListener('keydown', onKeyDown, true);
		};
	}, [isBellOpen]);

	const handleResetWithSharingSessionRestart =
		useCallback(async (): Promise<void> => {
			setActiveStep(0);
			setPendingConnectionDevice(null);
			setIsUserAllowedConnection(false);
			setIsAllowDeviceAlertOpen(false);

			await window.electron.ipcRenderer.invoke(
				IpcEvents.ResetWaitingForConnectionSharingSession,
			);
			await window.electron.ipcRenderer.invoke(
				IpcEvents.CreateWaitingForConnectionSharingSession,
			);
		}, []);

	const handleFixReset = useCallback((): void => {
		void handleResetWithSharingSessionRestart().then(() => {
			showToast(t('ce-session-reset-toast'), 'info', 3500);
			pushActivity(t('fix-reset'), t('ce-session-reset-toast'));
		});
	}, [handleResetWithSharingSessionRestart, pushActivity, t]);

	const handleCancelAlert = useCallback(async (): Promise<void> => {
		setIsAllowDeviceAlertOpen(false);
		await handleResetWithSharingSessionRestart();
	}, [handleResetWithSharingSessionRestart]);

	const handleConfirmAlert = useCallback(async (): Promise<void> => {
		setIsAllowDeviceAlertOpen(false);
		setIsUserAllowedConnection(true);
		setActiveStep(1);
		setPage('trusted-devices');
		setLastAppPage('trusted-devices');
		await window.electron.ipcRenderer.invoke(
			IpcEvents.SetDeviceConnectedStatus,
		);
	}, []);

	const navigateToAppPage = useCallback(
		(target: Exclude<AppPage, 'settings'>): void => {
			setPage(target);
			setLastAppPage(target);
		},
		[],
	);

	const openSettings = useCallback((tab: SettingsTab = 'general'): void => {
		setSettingsTab(tab);
		setPage('settings');
	}, []);

	const toggleCollapsed = useCallback((): void => {
		setCollapsed((prev) => {
			const next = !prev;
			try {
				localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
			} catch {
				// ignore
			}
			return next;
		});
	}, []);

	const dismissOffer = useCallback((offer: 'pro' | 'teams'): void => {
		setDismissedOffers((prev) => {
			const next = { ...prev, [offer]: true };
			try {
				localStorage.setItem(DISMISSED_OFFERS_KEY, JSON.stringify(next));
			} catch {
				// ignore
			}
			return next;
		});
	}, []);

	const openExternal = useCallback((url: string): void => {
		void window.electron.ipcRenderer.invoke(IpcEvents.OpenExternalLink, url);
	}, []);

	const hasUpdate =
		latestVersion !== '' &&
		currentVersion !== '' &&
		latestVersion !== currentVersion;

	const inSettings = page === 'settings';

	const pageTitle = (() => {
		if (page === 'welcome') return t('ce-welcome-title');
		if (page === 'trusted-devices') return t('ce-nav-trusted-devices');
		if (page === 'connected-devices') return t('connected-devices');
		if (page === 'presentation') return t('ce-nav-presentation');
		if (page === 'virtual-displays') return t('ce-nav-virtual-displays');
		if (settingsTab === 'general') return t('general');
		if (settingsTab === 'plans') return t('ce-nav-plans');
		if (settingsTab === 'appearance') return t('ce-nav-appearance');
		return t('about');
	})();

	const openDevices = (): void => {
		setIsBellOpen(false);
		if (dialog && !dialog.dataset.dismissible) {
			// A pending permission or connection must stay unanswered.
			setDevicesOverPrompt(true);
			return;
		}
		dialog?.dispatchEvent(new Event('cancel', { cancelable: true }));
		if (!devicesOverPrompt) navigateToAppPage('connected-devices');
	};

	const headerActions = (
		<div className="dk-header__actions ce-no-drag">
			{!dialog && hasUpdate ? (
				<button
					type="button"
					className="dk-pill dk-pill--ok"
					style={{ cursor: 'pointer', border: '1px solid rgba(var(--succ-rgb), 0.35)' }}
					title={`${t('your-current-version-is')} ${currentVersion} | ${t('click-to-download-new-updated-version')} ${latestVersion}`}
					onClick={() => openExternal('https://deskreen.com/download')}
				>
					<Icon name="download" size={14} />
					<span>{t('new-version-available')}</span>
				</button>
			) : null}

			<button
				id="top-panel-connected-devices-list-button"
				type="button"
				className={`dk-header-button${page === 'connected-devices' || devicesOverPrompt ? ' is-open' : ''}`}
				aria-label={t('connected-devices')}
				title={t('connected-devices')}
				onClick={openDevices}
			>
				<Icon name="devices" size={20} />
				{connectedDevices.length > 0 ? (
					<span className="dk-count dk-count--info">
						{connectedDevices.length}
					</span>
				) : null}
			</button>

			<div className="ce-bell-wrap" ref={bellWrapRef}>
				<button
					id="top-panel-notifications-button"
					type="button"
					className={`dk-header-button${isBellOpen ? ' is-open' : ''}`}
					aria-label={t('ce-notifications')}
					aria-expanded={isBellOpen}
					aria-controls={isBellOpen ? 'ce-notifications' : undefined}
					title={t('ce-notifications')}
					onClick={() => setIsBellOpen((prev) => !prev)}
				>
					<Icon name="bell" size={20} />
					{hasUpdate ? (
						<span className="ce-update-badge" aria-hidden="true">
							<Icon name="arrow-up" size={11} />
						</span>
					) : activities.length > 0 ? (
						<span className="dk-count dk-count--pri">
							{activities.length}
						</span>
					) : null}
				</button>

				{isBellOpen ? (
					<div id="ce-notifications" className="ce-bell-popover" role="region" aria-label={t('ce-notifications')}>
						<div
							style={{
								display: 'flex',
								alignItems: 'center',
								justifyContent: 'space-between',
								padding: '2px 4px',
							}}
						>
							<strong style={{ fontSize: 'var(--fs-body)' }}>
								{t('ce-notifications')}
							</strong>
							{activities.length > 0 ? (
								<button
									type="button"
									className="dk-button dk-button--tertiary dk-button--xs"
									onClick={() => setActivities([])}
								>
									{t('ce-clear')}
								</button>
							) : null}
						</div>

						{hasUpdate ? (
							<UpdateCard
								compact
								currentVersion={currentVersion}
								latestVersion={latestVersion}
							/>
						) : null}

						{activities.length > 0 ? (
							<div className="dk-list">
								{activities.map((item) => (
									<div
										key={item.id}
										style={{
											display: 'flex',
											flexDirection: 'column',
											gap: '2px',
											padding: '8px 10px',
											borderRadius: 'var(--radius-10)',
											background: 'var(--surface)',
											border: '1px solid var(--border)',
										}}
									>
										<div
											style={{
												display: 'flex',
												justifyContent: 'space-between',
												gap: '8px',
												fontSize: 'var(--fs-small)',
											}}
										>
											<b>{item.title}</b>
											<span
												style={{
													fontSize: 'var(--fs-micro)',
													color: 'var(--text-3)',
												}}
											>
												{item.time}
											</span>
										</div>
										<span
											style={{
												fontSize: 'var(--fs-caption)',
												color: 'var(--text-2)',
											}}
										>
											{item.body}
										</span>
									</div>
								))}
							</div>
						) : !hasUpdate ? (
							<p
								style={{
									padding: '16px 8px',
									textAlign: 'center',
									fontSize: 'var(--fs-small)',
									color: 'var(--text-3)',
								}}
							>
								{t('ce-no-notifications')}
							</p>
						) : null}
					</div>
				) : null}
			</div>
		</div>
	);

	const app = (
		<div
			className={`dk-app${isNarrow ? ' is-narrow' : ''}`}
			data-collapsed={collapsed || isNarrow ? 'true' : 'false'}
		>
			<aside className="dk-sidebar" aria-label="Primary navigation">
				<div className="dk-sidebar__top ce-drag-region">
					<button
						type="button"
						className="dk-brand-button ce-no-drag"
						onClick={() => navigateToAppPage('welcome')}
						title="Deskreen Community Edition"
					>
						<span className="dk-brand__icon">
							<BrandIcon size={38} />
						</span>
						<span className="dk-brand">
							<BrandWordmark height={15} className="dk-brand__wordmark" />
							<span className="dk-brand__plan">{t('ce-plan-badge')}</span>
						</span>
					</button>

					{!isNarrow ? (
						<button
							type="button"
							className="dk-icon-button ce-no-drag"
							aria-label={
								collapsed ? t('ce-expand-sidebar') : t('ce-collapse-sidebar')
							}
							title={
								collapsed ? t('ce-expand-sidebar') : t('ce-collapse-sidebar')
							}
							onClick={toggleCollapsed}
						>
							<Icon
								name={
									collapsed
										? 'layout-sidebar-left-expand'
										: 'layout-sidebar-left-collapse'
								}
								size={19}
							/>
						</button>
					) : null}
				</div>

				{!inSettings ? (
					<nav className="dk-sidebar__nav">
						<div className="dk-nav-group">
							<span className="dk-overline">{t('ce-group-modes')}</span>
						</div>

						<button
							type="button"
							className={`dk-nav dk-nav--mode${page === 'presentation' ? ' is-current' : ''}`}
							aria-current={page === 'presentation' ? 'page' : undefined}
							onClick={() => navigateToAppPage('presentation')}
							title={t('ce-nav-presentation')}
						>
							<span className="dk-nav__icon">
								<Icon name="presentation" size={20} />
							</span>
							<span className="dk-nav__label">{t('ce-nav-presentation')}</span>
							<span className="edition-badge" data-plan="teams">
								Teams
							</span>
						</button>

						<button
							type="button"
							className={`dk-nav dk-nav--mode${page === 'trusted-devices' ? ' is-current' : ''}`}
							aria-current={page === 'trusted-devices' ? 'page' : undefined}
							onClick={() => navigateToAppPage('trusted-devices')}
							title={t('ce-nav-trusted-devices')}
						>
							<span className="dk-nav__icon">
								<Icon name="shield-check" size={20} />
								{isSharingLive ? <span className="dk-nav__lamp" /> : null}
							</span>
							<span className="dk-nav__label">
								{t('ce-nav-trusted-devices')}
							</span>
							{isSharingLive ? (
								<span className="dk-nav__timer dk-num">
									{formatDuration(shareSeconds)}
								</span>
							) : null}
						</button>

						<div className="dk-nav-group">
							<span className="dk-overline">{t('ce-group-features')}</span>
						</div>

						<button
							type="button"
							className={`dk-nav${page === 'connected-devices' ? ' is-current' : ''}`}
							aria-current={page === 'connected-devices' ? 'page' : undefined}
							onClick={() => navigateToAppPage('connected-devices')}
							title={t('connected-devices')}
						>
							<span className="dk-nav__icon">
								<Icon name="devices" size={20} />
							</span>
							<span className="dk-nav__label">{t('connected-devices')}</span>
							{connectedDevices.length > 0 ? (
								<span className="dk-nav-count">{connectedDevices.length}</span>
							) : null}
						</button>

						<button
							type="button"
							className={`dk-nav${page === 'virtual-displays' ? ' is-current' : ''}`}
							aria-current={page === 'virtual-displays' ? 'page' : undefined}
							onClick={() => navigateToAppPage('virtual-displays')}
							title={t('ce-nav-virtual-displays')}
						>
							<span className="dk-nav__icon">
								<Icon name="device-desktop-plus" size={20} />
							</span>
							<span className="dk-nav__label">
								{t('ce-nav-virtual-displays')}
							</span>
							<span className="edition-badge" data-plan="pro">
								Pro
							</span>
						</button>

						<div style={{ flex: 1 }} />

						{!dismissedOffers.pro || !dismissedOffers.teams ? (
							<div className="edition-offers">
								{!dismissedOffers.pro ? (
									<div className="edition-offer">
										<button
											id="top-panel-donate-button"
											type="button"
											className="dk-upgrade dk-upgrade--pro"
											title={t('get-deskreen-pro-tooltip')}
											onClick={() =>
												openExternal('https://deskreen.com/download')
											}
										>
											<Icon name="crown" size={18} />
											<span className="dk-upgrade__label">
												{t('ce-get-pro')}
											</span>
											<em className="dk-upgrade__tag">Pro</em>
										</button>
										<button
											type="button"
											className="edition-offer__hide"
											aria-label={t('close')}
											onClick={() => dismissOffer('pro')}
										>
											<Icon name="x" size={12} />
										</button>
									</div>
								) : null}

								{!dismissedOffers.teams ? (
									<div className="edition-offer">
										<button
											type="button"
											className="dk-upgrade dk-upgrade--teams"
											title={t('ce-get-teams')}
											onClick={() =>
												openExternal('https://deskreen.com/download')
											}
										>
											<Icon name="users" size={18} />
											<span className="dk-upgrade__label">
												{t('ce-get-teams')}
											</span>
											<em className="dk-upgrade__tag">Teams</em>
										</button>
										<button
											type="button"
											className="edition-offer__hide"
											aria-label={t('close')}
											onClick={() => dismissOffer('teams')}
										>
											<Icon name="x" size={12} />
										</button>
									</div>
								) : null}
							</div>
						) : null}
					</nav>
				) : (
					<nav className="dk-sidebar__nav">
						<button
							type="button"
							className="dk-nav"
							onClick={() => setPage(lastAppPage)}
						>
							<span className="dk-nav__icon">
								<Icon name="arrow-left" size={18} />
							</span>
							<span className="dk-nav__label">{t('ce-back-to-app')}</span>
						</button>

						<div className="ce-settings-pins">
							<button
								type="button"
								className={`ce-settings-pin${settingsTab === 'general' ? ' is-current' : ''}`}
								onClick={() => setSettingsTab('general')}
								title={t('general')}
							>
								<span className="ce-settings-pin__icon">
									<Icon name="settings" size={18} />
								</span>
								<span className="ce-settings-pin__text">
									<b>{t('general')}</b>
									<span>{t('ce-settings-general-sub')}</span>
								</span>
							</button>

							<button
								type="button"
								className={`ce-settings-pin${settingsTab === 'plans' ? ' is-current' : ''}`}
								onClick={() => setSettingsTab('plans')}
								title={t('ce-nav-plans')}
							>
								<span className="ce-settings-pin__icon">
									<Icon name="crown" size={18} />
								</span>
								<span className="ce-settings-pin__text">
									<b>{t('ce-nav-plans')}</b>
									<span>{t('ce-plan-badge')}</span>
								</span>
							</button>
						</div>

						<button
							type="button"
							className={`dk-nav${settingsTab === 'appearance' ? ' is-current' : ''}`}
							aria-current={settingsTab === 'appearance' ? 'page' : undefined}
							onClick={() => setSettingsTab('appearance')}
							title={t('ce-nav-appearance')}
						>
							<span className="dk-nav__icon">
								<Icon name="palette" size={20} />
							</span>
							<span className="dk-nav__label">{t('ce-nav-appearance')}</span>
						</button>

						<button
							type="button"
							className={`dk-nav${settingsTab === 'about' ? ' is-current' : ''}`}
							aria-current={settingsTab === 'about' ? 'page' : undefined}
							onClick={() => setSettingsTab('about')}
							title={t('about')}
						>
							<span className="dk-nav__icon">
								<Icon name="info-circle" size={20} />
							</span>
							<span className="dk-nav__label">{t('about')}</span>
						</button>
					</nav>
				)}

				<div className="dk-sidebar__foot">
					<button
						id="top-panel-tutorial-button"
						type="button"
						className="dk-nav"
						onClick={() => openExternal('https://deskreen.com/howto')}
						title={t('tutorial')}
					>
						<span className="dk-nav__icon">
							<Icon name="school" size={20} />
						</span>
						<span className="dk-nav__label">{t('tutorial')}</span>
						<span className="dk-nav__out" aria-hidden="true">
							<Icon name="external-link" size={14} />
						</span>
					</button>

					<button
						id="top-panel-help-button"
						type="button"
						className="dk-nav dk-nav--help"
						onClick={() => setIsHelpOpen(true)}
						title={t('ce-help-support')}
					>
						<span className="dk-nav__icon">
							<Icon name="lifebuoy" size={20} />
						</span>
						<span className="dk-nav__label">{t('ce-help-support')}</span>
					</button>

					<button
						id="top-panel-settings-button"
						type="button"
						className={`dk-nav${inSettings ? ' is-current' : ''}`}
						aria-current={inSettings ? 'page' : undefined}
						onClick={() => openSettings('general')}
						title={t('settings')}
					>
						<span className="dk-nav__icon">
							<Icon name="settings" size={20} />
						</span>
						<span className="dk-nav__label">{t('settings')}</span>
					</button>
				</div>
			</aside>

			<main className="dk-main">
				<header className="dk-header ce-drag-region">
					<h1 className="dk-title">{pageTitle}</h1>

					{!inSettings ? (
						isNoWiFiError ? (
							<span className="dk-pill dk-pill--warn">
								<span className="dk-pill__dot" />
								{t('ce-status-offline')}
							</span>
						) : isSharingLive ? (
							<span className="dk-pill dk-pill--live">
								<span className="dk-pill__dot" />
								{t('ce-status-live')}
							</span>
						) : (
							<span className="dk-pill dk-pill--ok">
								<span className="dk-pill__dot" />
								{t('ce-status-ready')}
							</span>
						)
					) : null}

					<span className="dk-header__spacer" />

					{dialog ? createPortal(headerActions, dialog) : headerActions}
				</header>

				<div className="dk-content dk-scroll">
					{page === 'welcome' ? (
						<WelcomeView
							connectedDevices={connectedDevices}
							onOpenTrustedDevices={() => navigateToAppPage('trusted-devices')}
							onOpenConnectedDevices={() =>
								navigateToAppPage('connected-devices')
							}
							onOpenPresentationPreview={() =>
								navigateToAppPage('presentation')
							}
							onOpenVirtualDisplaysPreview={() =>
								navigateToAppPage('virtual-displays')
							}
						/>
					) : page === 'trusted-devices' ? (
						<DeskreenStepper
							activeStep={activeStep}
							setActiveStep={setActiveStep}
							isUserAllowedConnection={isUserAllowedConnection}
							setIsUserAllowedConnection={setIsUserAllowedConnection}
							pendingConnectionDevice={pendingConnectionDevice}
							setPendingConnectionDevice={setPendingConnectionDevice}
							handleReset={handleResetWithSharingSessionRestart}
							onOpenConnectedDevices={() =>
								navigateToAppPage('connected-devices')
							}
							onSharingStarted={(device) => {
								pushActivity(
									t('sharing-screen'),
									device
										? `${device.deviceType || device.deviceBrowser} (${device.deviceIP})`
										: t('now-you-can-see-your-screen-on-other-device'),
								);
							}}
						/>
					) : page === 'connected-devices' ? (
						<ConnectedDevicesView
							handleReset={handleResetWithSharingSessionRestart}
							onOpenTrustedDevices={() => navigateToAppPage('trusted-devices')}
							onDevicesUpdated={setConnectedDevices}
						/>
					) : page === 'presentation' ? (
						<EditionPreviewView
							feature="presentation"
							onOpenPlans={() => openSettings('plans')}
						/>
					) : page === 'virtual-displays' ? (
						<EditionPreviewView
							feature="virtual-displays"
							onOpenPlans={() => openSettings('plans')}
						/>
					) : (
						<SettingsView
							tab={settingsTab}
							currentVersion={currentVersion}
							latestVersion={latestVersion}
							hasUpdate={hasUpdate}
							onFixReset={handleFixReset}
						/>
					)}
				</div>
			</main>

			<AllowConnectionForDeviceAlert
				device={pendingConnectionDevice}
				isOpen={isAllowDeviceAlertOpen}
				onCancel={() => {
					void handleCancelAlert();
				}}
				onConfirm={() => {
					void handleConfirmAlert();
				}}
			/>

			<FirstStartDialog
				isOpen={isFirstStartOpen}
				helloWord={helloWord}
				onContinue={() => {
					setIsFirstStartOpen(false);
					void window.electron.ipcRenderer.invoke(IpcEvents.SetAppStartedOnce);
				}}
			/>

			<NoWifiDialog isOpen={isNoWiFiError} />

			<HelpSupportDialog
				isOpen={isHelpOpen}
				onClose={() => setIsHelpOpen(false)}
				onFixReset={handleFixReset}
			/>

			<ScreenRecordingPermissionModal isOpen={!hasScreenPermission} />

			{devicesOverPrompt && (
				<AppDialog
					className="ce-dialog-backdrop"
					aria-labelledby="devices-over-prompt-title"
					onDismiss={() => setDevicesOverPrompt(false)}
				>
					<div className="ce-dialog-panel ce-dialog-panel--lg">
						<div className="dk-dialog__header">
							<h2 id="devices-over-prompt-title" className="dk-dialog__heading dk-dialog__title">
								{t('connected-devices')}
							</h2>
							<button type="button" className="dk-icon-button" aria-label={t('close')}
								onClick={() => setDevicesOverPrompt(false)}>
								<Icon name="x" size={18} />
							</button>
						</div>
						<ConnectedDevicesView
							handleReset={handleResetWithSharingSessionRestart}
							onOpenTrustedDevices={() => {
								setDevicesOverPrompt(false);
								navigateToAppPage('trusted-devices');
							}}
							onDevicesUpdated={setConnectedDevices}
						/>
					</div>
				</AppDialog>
			)}
			<Toasts />
		</div>
	);
	return <DialogStack.Provider value={setDialogs}>{app}</DialogStack.Provider>;
}
