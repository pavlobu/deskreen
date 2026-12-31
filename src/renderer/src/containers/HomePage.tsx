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
import { NoteList } from '@renderer/components/NoteList';
import { PlanBadge } from '@renderer/components/Plans/PlanButton';
import StopDialog from '@renderer/components/StopDialog';
import UpdateCard from '@renderer/components/UpdateCard';
import WelcomeView from '@renderer/views/WelcomeView';
import ConnectedDevicesView from '@renderer/views/ConnectedDevicesView';
import EditionPreviewView from '@renderer/views/EditionPreviewView';
import NotificationsView from '@renderer/views/NotificationsView';
import SettingsView, { type SettingsTab } from '@renderer/views/SettingsView';
import TutorialsView, {
	type TutorialRequest,
} from '@renderer/views/TutorialsView';
import Coach from '@renderer/tutorials/Coach';
import type { CoachId, CoachStep } from '@renderer/tutorials/coaches';
import { BrandIcon, BrandWordmark } from '@renderer/ui/BrandLogo';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { addNote, answerNote, readAllNotes, useNotes } from '@renderer/ui/notes';
import { openPlan, PLAN_ICONS } from '@renderer/ui/plans';
import {
	getDefaultSource,
	getDeviceName,
	rememberSharing,
} from '@renderer/ui/sharingHistory';
import Toasts from '@renderer/ui/Toasts';
import { showToast } from '@renderer/ui/toastStore';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import { isLegacyBrowser } from '../../../shared/legacyBrowser';
import { useScreenRecordingPermission } from '@renderer/hooks/useScreenRecordingPermission';
import { getShuffledArrayOfHello } from '@renderer/configs/i18next.config.client';

type AppPage =
	| 'welcome'
	| 'trusted-devices'
	| 'connected-devices'
	| 'presentation'
	| 'virtual-displays'
	| 'notifications'
	| 'tutorials'
	| 'settings';

const SIDEBAR_OFFERS = ['pro', 'teams'] as const;
const OFFER_TAGS = { pro: 'edition-upgrade', teams: 'edition-for-groups' };
const NOTES_IN_POPOVER = 3;

const SETTINGS_PAGES: { tab: SettingsTab; icon: IconName; title: string }[] = [
	{ tab: 'appearance', icon: 'palette', title: 'ce-nav-appearance' },
	{ tab: 'video', icon: 'video', title: 'shell-video-quality' },
	{
		tab: 'displays',
		icon: 'device-desktop-plus',
		title: 'ce-nav-virtual-displays',
	},
	{ tab: 'notifications', icon: 'bell', title: 'ce-notifications' },
	{ tab: 'networking', icon: 'network', title: 'networking' },
	{ tab: 'cursor', icon: 'pointer', title: 'desktop-cursor-highlight' },
	{ tab: 'permissions', icon: 'key', title: 'desktop-permissions' },
];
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

/** Takes the screen that was kept for new devices, if it is still there. */
async function chooseDefaultSource(): Promise<boolean> {
	const source = getDefaultSource();
	if (!source) return false;
	try {
		const { ipcRenderer } = window.electron;
		const ids: unknown = await ipcRenderer.invoke(
			IpcEvents.GetDesktopSharingSourceIds,
			{ isEntireScreenToShareChosen: true },
		);
		if (!Array.isArray(ids) || !ids.includes(source.id)) return false;
		await ipcRenderer.invoke(IpcEvents.SetDesktopCapturerSourceId, source.id);
		return true;
	} catch (err) {
		console.error('Failed to choose the default source:', err);
		return false;
	}
}

export default function HomePage(): React.ReactElement {
	const { t } = useTranslation();
	const hasScreenPermission = useScreenRecordingPermission();

	const [page, setPage] = useState<AppPage>('welcome');
	const [lastAppPage, setLastAppPage] =
		useState<Exclude<AppPage, 'settings'>>('welcome');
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
	const [isFirstStart, setIsFirstStart] = useState(false);
	const [helloWord, setHelloWord] = useState('Hello');
	const [isHelpOpen, setIsHelpOpen] = useState(false);
	const [dialogs, setDialogs] = useState<HTMLDialogElement[]>([]);
	const dialog = dialogs.at(-1);
	const [devicesOverPrompt, setDevicesOverPrompt] = useState(false);

	// Versions & bell popover
	const [latestVersion, setLatestVersion] = useState('');
	const [currentVersion, setCurrentVersion] = useState('');
	const [isBellOpen, setIsBellOpen] = useState(false);
	const notes = useNotes();
	const unreadNotes = notes.filter((note) => !note.isRead).length;
	const bellWrapRef = useRef<HTMLDivElement | null>(null);

	// Trusted Devices on and off, and the two questions before a device loses the picture
	const [isTrustedOn, setIsTrustedOn] = useState(true);
	const [question, setQuestion] = useState<'stop' | 'quit' | null>(null);
	const [tutorial, setTutorial] = useState<TutorialRequest | null>(null);
	const [coach, setCoach] = useState<CoachId | null>(null);
	const [isSourceSkipped, setIsSourceSkipped] = useState(false);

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
				setIsFirstStart(Boolean(isFirst));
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

	// Keep a line for every device that comes and goes
	const knownDevices = useRef<Device[] | null>(null);
	useEffect(() => {
		const before = knownDevices.current;
		knownDevices.current = connectedDevices;
		if (before === null) return;
		connectedDevices
			.filter(({ id }) => !before.some((device) => device.id === id))
			.forEach((device) => {
				addNote('connected', getDeviceName(device));
				void window.electron.ipcRenderer
					.invoke(
						IpcEvents.GetDesktopCapturerSourceIdBySharingSessionId,
						device.sharingSessionID,
					)
					.catch(() => undefined)
					.then((sourceId) => rememberSharing(device, sourceId));
			});
		before
			.filter(({ id }) => !connectedDevices.some((device) => device.id === id))
			.forEach((device) => addNote('disconnected', getDeviceName(device)));
	}, [connectedDevices]);

	// A new address means that every open link has stopped working
	useEffect(() => {
		let known = '';
		const interval = setInterval(() => {
			window.electron.ipcRenderer
				.invoke('get-local-lan-ip')
				.then((ip) => {
					if (typeof ip !== 'string' || ip === '') return;
					if (known !== '' && known !== ip) addNote('address', ip);
					known = ip;
				})
				.catch((err) => console.error('Failed to read the address:', err));
		}, 5000);
		return () => clearInterval(interval);
	}, []);

	useEffect(() => {
		const { ipcRenderer } = window.electron;
		ipcRenderer
			.invoke(IpcEvents.GetIsTrustedDevicesOn)
			.then((isOn) => setIsTrustedOn(isOn !== false))
			.catch((err) => console.error('Failed to read Trusted Devices:', err));
		const ask = (): void => setQuestion('quit');
		ipcRenderer.on(IpcEvents.AskBeforeQuit, ask);
		return () => {
			ipcRenderer.removeListener(IpcEvents.AskBeforeQuit, ask);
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

	// Initialize waiting sharing session
	useEffect(() => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.CreateWaitingForConnectionSharingSession,
		);
	}, []);

	// Listen for incoming device connections globally
	useEffect(() => {
		const handlePendingConnectionDevice = (
			_: unknown,
			device: Device,
		): void => {
			setPendingConnectionDevice(device);
			setIsAllowDeviceAlertOpen(true);
			addNote('asked', getDeviceName(device));
			if (isLegacyBrowser(device.deviceBrowser, device.deviceOS)) {
				addNote(
					'old-device',
					`${device.deviceBrowser.trim()} (${device.deviceIP})`,
				);
			}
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
			setIsSourceSkipped(false);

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
			addNote('reset');
		});
	}, [handleResetWithSharingSessionRestart, t]);

	const switchTrusted = useCallback(async (isOn: boolean): Promise<void> => {
		setQuestion(null);
		setIsTrustedOn(isOn);
		setActiveStep(0);
		setPendingConnectionDevice(null);
		setIsUserAllowedConnection(false);
		setIsAllowDeviceAlertOpen(false);
		await window.electron.ipcRenderer.invoke(
			IpcEvents.SetIsTrustedDevicesOn,
			isOn,
		);
		if (!isOn) setConnectedDevices([]);
	}, []);

	const handleCancelAlert = useCallback(async (): Promise<void> => {
		setIsAllowDeviceAlertOpen(false);
		answerNote('declined');
		await handleResetWithSharingSessionRestart();
	}, [handleResetWithSharingSessionRestart]);

	const handleConfirmAlert = useCallback(async (): Promise<void> => {
		setIsAllowDeviceAlertOpen(false);
		answerNote('allowed');
		setIsUserAllowedConnection(true);
		const hasDefault = await chooseDefaultSource();
		setIsSourceSkipped(hasDefault);
		setActiveStep(hasDefault ? 2 : 1);
		setPage('trusted-devices');
		setLastAppPage('trusted-devices');
		await window.electron.ipcRenderer.invoke(
			IpcEvents.SetDeviceConnectedStatus,
		);
	}, []);

	const answerQuestion = (): void => {
		if (question === 'quit') {
			void window.electron.ipcRenderer.invoke(IpcEvents.QuitApp);
		} else {
			void switchTrusted(false);
		}
	};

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

	const startFirstShare = useCallback((): void => {
		navigateToAppPage('trusted-devices');
		setCoach('first-share');
	}, [navigateToAppPage]);

	const showCoachStep = useCallback(
		({ opensTutorials }: CoachStep): void => {
			if (!opensTutorials) return;
			setTutorial(null);
			navigateToAppPage('tutorials');
		},
		[navigateToAppPage],
	);

	const closeCoach = useCallback((): void => setCoach(null), []);

	const openTutorial = useCallback(
		(id: string): void => {
			setCoach(null);
			setTutorial({ id });
			navigateToAppPage('tutorials');
		},
		[navigateToAppPage],
	);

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
		if (page === 'welcome') {
			return isFirstStart ? t('ce-welcome-title') : t('ce-welcome-back');
		}
		if (page === 'trusted-devices') return t('ce-nav-trusted-devices');
		if (page === 'connected-devices') return t('connected-devices');
		if (page === 'presentation') return t('ce-nav-presentation');
		if (page === 'virtual-displays') return t('ce-nav-virtual-displays');
		if (page === 'notifications') return t('ce-notifications');
		if (page === 'tutorials') return t('onboarding-tutorials');
		if (settingsTab === 'general') return t('general');
		if (settingsTab === 'plans') return t('ce-nav-plans');
		return t(
			SETTINGS_PAGES.find(({ tab }) => tab === settingsTab)?.title ?? 'about',
		);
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

			{!dialog && page === 'trusted-devices' && isTrustedOn ? (
				<button
					type="button"
					className="dk-button dk-button--danger ce-stop-trusted"
					title={t('shell-trusted-stop')}
					onClick={() => {
						if (isSharingLive) setQuestion('stop');
						else void switchTrusted(false);
					}}
				>
					<Icon name="square" size={16} />
					<span>{t('shell-trusted-stop')}</span>
					{isSharingLive ? (
						<em className="dk-num">{formatDuration(shareSeconds)}</em>
					) : null}
				</button>
			) : null}

			<button
				id="top-panel-connected-devices-list-button"
				type="button"
				data-coach="header-devices"
				className={`dk-header-button${page === 'connected-devices' || devicesOverPrompt ? ' is-open' : ''}`}
				aria-label={t('connected-devices')}
				title={t('connected-devices')}
				onClick={openDevices}
			>
				<Icon name="devices" size={20} />
				<span
					className={`dk-count${connectedDevices.length > 0 ? ' dk-count--info' : ' ce-count--none'}`}
				>
					{connectedDevices.length}
				</span>
			</button>

			<div className="ce-bell-wrap" ref={bellWrapRef}>
				<button
					id="top-panel-notifications-button"
					type="button"
					data-coach="header-notifications"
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
					) : unreadNotes > 0 ? (
						<span className="dk-count dk-count--pri">{unreadNotes}</span>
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
							{unreadNotes > 0 ? (
								<button
									type="button"
									className="dk-button dk-button--tertiary dk-button--xs"
									onClick={readAllNotes}
								>
									{t('notes-mark-all')}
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

						{notes.length > 0 ? (
							<>
								<NoteList notes={notes.slice(0, NOTES_IN_POPOVER)} />
								<button
									type="button"
									className="dk-button dk-button--secondary dk-button--sm"
									onClick={() => {
										setIsBellOpen(false);
										dialog?.dispatchEvent(
											new Event('cancel', { cancelable: true }),
										);
										if (!dialog || dialog.dataset.dismissible) {
											navigateToAppPage('notifications');
										}
									}}
								>
									{t('notes-view-all')}
								</button>
							</>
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
						data-coach="nav-home"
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
							data-coach="nav-sidebar-toggle"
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
							data-coach="nav-presentation"
							onClick={() => navigateToAppPage('presentation')}
							title={t('ce-nav-presentation')}
						>
							<span className="dk-nav__icon">
								<Icon name="presentation" size={20} />
							</span>
							<span className="dk-nav__label">{t('ce-nav-presentation')}</span>
							<PlanBadge plan="teams" />
						</button>

						<button
							type="button"
							className={`dk-nav dk-nav--mode${page === 'trusted-devices' ? ' is-current' : ''}`}
							aria-current={page === 'trusted-devices' ? 'page' : undefined}
							data-coach="nav-trusted"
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
							data-coach="nav-connected"
							onClick={() => navigateToAppPage('connected-devices')}
							title={t('connected-devices')}
						>
							<span className="dk-nav__icon">
								<Icon name="devices" size={20} />
							</span>
							<span className="dk-nav__label">{t('connected-devices')}</span>
							<span className="dk-nav-count">{connectedDevices.length}</span>
						</button>

						<button
							type="button"
							className={`dk-nav${page === 'virtual-displays' ? ' is-current' : ''}`}
							aria-current={page === 'virtual-displays' ? 'page' : undefined}
							data-coach="nav-displays"
							onClick={() => navigateToAppPage('virtual-displays')}
							title={t('ce-nav-virtual-displays')}
						>
							<span className="dk-nav__icon">
								<Icon name="device-desktop-plus" size={20} />
							</span>
							<span className="dk-nav__label">
								{t('ce-nav-virtual-displays')}
							</span>
							<PlanBadge plan="pro" />
						</button>

						{SIDEBAR_OFFERS.some((plan) => !dismissedOffers[plan]) ? (
							<div className="edition-offers">
								{SIDEBAR_OFFERS.filter((plan) => !dismissedOffers[plan]).map(
									(plan) => (
										<div
											className="edition-offer"
											key={plan}
											data-coach={`nav-get-${plan}`}
										>
											<button
												id={plan === 'pro' ? 'top-panel-donate-button' : undefined}
												type="button"
												className={`dk-upgrade dk-upgrade--${plan}`}
												title={t(`ce-get-${plan}`)}
												onClick={() => openPlan(plan)}
											>
												<Icon name={PLAN_ICONS[plan]} size={18} />
												<span className="dk-upgrade__label">
													{t(`ce-get-${plan}`)}
												</span>
												<em className="dk-upgrade__tag">
													{t(OFFER_TAGS[plan])}
												</em>
											</button>
											<button
												type="button"
												className="edition-offer__hide"
												aria-label={`${t('close')}: ${t(`ce-get-${plan}`)}`}
												onClick={() => dismissOffer(plan)}
											>
												<Icon name="x" size={12} />
											</button>
										</div>
									),
								)}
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

						<div className="dk-nav-group">
							<span className="dk-overline">{t('settings-app-group')}</span>
						</div>

						{SETTINGS_PAGES.map(({ tab, icon, title }) => (
							<button
								key={tab}
								type="button"
								className={`dk-nav${settingsTab === tab ? ' is-current' : ''}`}
								aria-current={settingsTab === tab ? 'page' : undefined}
								onClick={() => setSettingsTab(tab)}
								title={t(title)}
							>
								<span className="dk-nav__icon">
									<Icon name={icon} size={20} />
								</span>
								<span className="dk-nav__label">{t(title)}</span>
							</button>
						))}
					</nav>
				)}

				<div className="dk-sidebar__foot">
					{inSettings ? (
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
					) : (
						<>
							<button
								id="top-panel-tutorial-button"
								type="button"
								data-coach="nav-tutorial"
								className={`dk-nav${page === 'tutorials' ? ' is-current' : ''}`}
								aria-current={page === 'tutorials' ? 'page' : undefined}
								onClick={() => {
									setTutorial(null);
									navigateToAppPage('tutorials');
								}}
								title={t('onboarding-tutorials')}
							>
								<span className="dk-nav__icon">
									<Icon name="school" size={20} />
								</span>
								<span className="dk-nav__label">{t('onboarding-tutorials')}</span>
							</button>

							<button
								id="top-panel-help-button"
								type="button"
								data-coach="nav-help"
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
								data-coach="nav-settings"
								className="dk-nav"
								onClick={() => openSettings('general')}
								title={t('settings')}
							>
								<span className="dk-nav__icon">
									<Icon name="settings" size={20} />
								</span>
								<span className="dk-nav__label">{t('settings')}</span>
							</button>
						</>
					)}
				</div>
			</aside>

			<main className="dk-main">
				<header className="dk-header ce-drag-region">
					<h1 className="dk-title">{pageTitle}</h1>

					{!inSettings ? (
						page === 'trusted-devices' && !isTrustedOn ? (
							<span className="dk-pill">
								<span className="dk-pill__dot" />
								{t('desktop-permission-off')}
							</span>
						) : isNoWiFiError ? (
							<span className="dk-pill dk-pill--warn">
								<span className="dk-pill__dot" />
								{t('ce-status-offline')}
							</span>
						) : isSharingLive ? (
							<span className="dk-pill dk-pill--live" data-coach="live">
								<span className="dk-pill__dot" />
								{`${t('ce-status-live')} · ${getDeviceName(connectedDevices[0])}`}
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
							onOpenTutorial={openTutorial}
							onStartFirstShare={startFirstShare}
						/>
					) : page === 'notifications' ? (
						<NotificationsView
							onBack={() => navigateToAppPage('welcome')}
							onOpenSettings={() => openSettings('notifications')}
						/>
					) : page === 'tutorials' ? (
						<TutorialsView
							key={tutorial?.id}
							request={tutorial}
							onOpenTrustedDevices={startFirstShare}
							onOpenCursorHighlight={() => openSettings('cursor')}
							onOpenVideoSettings={() => openSettings('video')}
							onStartTour={() => {
								navigateToAppPage('welcome');
								setCoach('ui-tour');
							}}
							onOpenPlans={() => openSettings('plans')}
							onStuck={() => setIsHelpOpen(true)}
						/>
					) : page === 'trusted-devices' && !isTrustedOn ? (
						<div className="dk-card dk-empty ce-trusted-off">
							<span className="dk-empty__icon" aria-hidden="true">
								<Icon name="shield-check" size={26} />
							</span>
							<h3 className="dk-empty__title">{t('ce-trusted-off')}</h3>
							<p className="dk-empty__text">{t('ce-trusted-off-text')}</p>
							<button
								type="button"
								className="dk-button dk-button--primary"
								onClick={() => void switchTrusted(true)}
							>
								<Icon name="player-play" size={18} />
								<span>{t('shell-trusted-start')}</span>
							</button>
						</div>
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
							isSourceSkipped={isSourceSkipped}
							onOpenNetworking={() => openSettings('networking')}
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
							onOpenTutorial={openTutorial}
							onOpenPlans={() => openSettings('plans')}
						/>
					) : page === 'virtual-displays' ? (
						<EditionPreviewView
							feature="virtual-displays"
							onOpenTutorial={openTutorial}
							onOpenPlans={() => openSettings('plans')}
						/>
					) : (
						<SettingsView
							tab={settingsTab}
							currentVersion={currentVersion}
							latestVersion={latestVersion}
							hasUpdate={hasUpdate}
							onFixReset={handleFixReset}
							onLatestVersion={setLatestVersion}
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
					navigateToAppPage('welcome');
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

			{question ? (
				<StopDialog
					icon={question === 'quit' ? 'power' : 'square'}
					title={t(
						question === 'quit' ? 'quit-title' : 'shell-stop-trusted-title',
					)}
					text={t('quit-text-one')}
					confirmText={t(
						question === 'quit' ? 'quit-confirm' : 'shell-trusted-stop',
					)}
					onConfirm={answerQuestion}
					onKeep={() => setQuestion(null)}
				/>
			) : null}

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
			{coach ? (
				<Coach
					id={coach}
					onStep={showCoachStep}
					onStuck={() => setIsHelpOpen(true)}
					onOpenTutorial={openTutorial}
					onClose={closeCoach}
				/>
			) : null}
			<Toasts />
		</div>
	);
	return <DialogStack.Provider value={setDialogs}>{app}</DialogStack.Provider>;
}
