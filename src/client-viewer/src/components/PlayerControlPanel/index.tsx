import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18nInstance from '../../config/i18n';
import {
	VideoQuality,
	type VideoQualityType,
} from '../../features/VideoAutoQualityOptimizer/VideoQualityEnum';
import { ScreenSharingSource } from '../../features/PeerConnection/ScreenSharingSourceEnum';
import {
	isPlayerFullscreen,
	subscribeToPlayerFullscreenChange,
} from '../../utils/playerFullscreen';
import { getPlanUrl } from '../../../../shared/planLinks';
import PrivacyControlDialog from '../PrivacyControlDialog';
import MyDeviceInfoCard from '../MyDeviceInfoCard';
import Logo from '../../ui/Logo';
import Icon from '../../ui/Icon';
import ModalOverlay from '../../ui/ModalOverlay';
import Switch from '../../ui/Switch';
import { DEVICE_ICON, getViewerDeviceKind } from '../../ui/deviceKind';
import { AVAILABLE_LANGUAGES } from '../../ui/theme';
import { attachPlayerSwipes } from './playerSwipes';
import { showViewerToast } from '../../ui/toastStore';
import { useChoiceList } from '../../ui/useChoiceList';

interface PlayerControlPanelProps {
	onSwitchChangedCallback: (isEnabled: boolean) => void;
	isDefaultPlayerTurnedOn: boolean;
	handleClickFullscreen: () => 'entered' | 'exited' | 'failed';
	handleClickPlayPause: () => void;
	isPlaying: boolean;
	setVideoQuality: (quality: VideoQualityType) => void;
	selectedVideoQuality: VideoQualityType;
	screenSharingSourceType: ScreenSharingSourceType;
	myDeviceDetails: DeviceDetails;
	barVisible: boolean;
	onShowBar: () => void;
	onHideBar: () => void;
	onPanelOpenChange: (isOpen: boolean) => void;
}

const QUALITY_OPTIONS: { value: VideoQualityType; label: string }[] = [
	{ value: VideoQuality.Q_AUTO, label: 'Auto' },
	{ value: VideoQuality.Q_100_PERCENT, label: '100%' },
	{ value: VideoQuality.Q_80_PERCENT, label: '80%' },
	{ value: VideoQuality.Q_60_PERCENT, label: '60%' },
	{ value: VideoQuality.Q_40_PERCENT, label: '40%' },
	{ value: VideoQuality.Q_25_PERCENT, label: '25%' },
];

const PlayerControlPanel: React.FC<PlayerControlPanelProps> = ({
	onSwitchChangedCallback,
	isDefaultPlayerTurnedOn,
	handleClickFullscreen,
	handleClickPlayPause,
	isPlaying,
	setVideoQuality,
	selectedVideoQuality,
	screenSharingSourceType,
	myDeviceDetails,
	barVisible,
	onShowBar,
	onHideBar,
	onPanelOpenChange,
}) => {
	const { t, i18n } = useTranslation();
	const [openPanel, setOpenPanel] = useState<'none' | 'video' | 'menu'>('none');
	const [isFullscreen, setIsFullscreen] = useState(isPlayerFullscreen());
	const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
	const [isDeviceInfoOpen, setIsDeviceInfoOpen] = useState(false);
	const [isLangModalOpen, setIsLangModalOpen] = useState(false);
	const languages = useChoiceList<HTMLDivElement>(
		isLangModalOpen,
		setIsLangModalOpen,
	);
	const controls = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = controls.current?.parentElement;
		if (!root || isPrivacyOpen || isDeviceInfoOpen || isLangModalOpen) return;
		return attachPlayerSwipes(root, openPanel === 'none', (action) => {
			setOpenPanel(action === 'menu' || action === 'video' ? action : 'none');
			if (action === 'hide') onHideBar();
			else onShowBar();
		});
	}, [openPanel, isPrivacyOpen, isDeviceInfoOpen, isLangModalOpen, onHideBar, onShowBar]);
	const deviceIcon = useMemo(() => DEVICE_ICON[getViewerDeviceKind()], []);

	useEffect(() => {
		return subscribeToPlayerFullscreenChange(setIsFullscreen);
	}, []);

	useEffect(() => {
		const anyOpen =
			openPanel !== 'none' ||
			isPrivacyOpen ||
			isDeviceInfoOpen ||
			isLangModalOpen;
		onPanelOpenChange(anyOpen);
	}, [
		openPanel,
		isPrivacyOpen,
		isDeviceInfoOpen,
		isLangModalOpen,
		onPanelOpenChange,
	]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') {
				if (isLangModalOpen) setIsLangModalOpen(false);
				else if (isDeviceInfoOpen) setIsDeviceInfoOpen(false);
				else if (isPrivacyOpen) setIsPrivacyOpen(false);
				else if (openPanel !== 'none') setOpenPanel('none');
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [openPanel, isLangModalOpen, isDeviceInfoOpen, isPrivacyOpen]);

	const isWindowShare = screenSharingSourceType === ScreenSharingSource.WINDOW;

	const currentLang = i18n.language || 'en';
	const activeLangName =
		AVAILABLE_LANGUAGES.find((l) => l.code === currentLang)?.name || 'English';

	const handleQualityPick = (quality: VideoQualityType): void => {
		if (isWindowShare) return;
		setVideoQuality(quality);
		showViewerToast(
			`${t('Video quality has been changed to')} ${quality}`,
			'ok',
			2200,
		);
	};

	const handleDefaultPlayerToggle = (next: boolean): void => {
		onSwitchChangedCallback(next);
		showViewerToast(
			next
				? t('Default video player has been turned ON')
				: t('Default video player has been turned OFF'),
			'info',
			2200,
		);
	};

	return (
		<div ref={controls} className={`vw-play${barVisible ? ' has-bar' : ''}`}>
			{openPanel !== 'none' ? (
				<button
					type="button"
					className="vw-shade"
					aria-label="Close panel"
					onClick={() => setOpenPanel('none')}
				/>
			) : null}

			{barVisible ? (
				<div className="vw-bar" role="toolbar" aria-label="Viewer controls">
					<button
						type="button"
						className="vw-bar-br"
						onClick={() => {
							setOpenPanel('none');
							setIsDeviceInfoOpen(true);
						}}
						title={t('My Device Info')}
					>
						<Logo size={36} />
						<span>
							<b>Deskreen CE</b>
							<small className={isPlaying ? '' : 'wait'}>
								<i />
								{isPlaying ? t('Connected!') : t('vw-paused-user')}
							</small>
						</span>
					</button>

					<span className="vw-bar-s" aria-hidden="true" />

					<button
						type="button"
						className={`vw-t${!isPlaying ? ' is-warn' : ''}`}
						aria-label={isPlaying ? t('Pause') : t('Play')}
						title={
							isPlaying ? t('Click to Pause Video') : t('Click to Play Video')
						}
						onClick={handleClickPlayPause}
					>
						<Icon name={isPlaying ? 'pause' : 'play'} size={21} />
						<span>{isPlaying ? t('Pause') : t('Play')}</span>
					</button>

					<button
						type="button"
						className={`vw-t${openPanel === 'video' ? ' on' : ''}`}
						data-swipe-panel="video"
						aria-expanded={openPanel === 'video'}
						aria-label={t('Video Settings')}
						title={t('Click to Open Video Settings')}
						onClick={() =>
							setOpenPanel((prev) => (prev === 'video' ? 'none' : 'video'))
						}
					>
						<Icon name="sliders" size={21} />
						<span>{t('Video Settings')}</span>
					</button>

					<button
						type="button"
						className={`vw-t${isFullscreen ? ' on' : ''}`}
						aria-pressed={isFullscreen}
						aria-label={t('Click to Enter Full Screen Mode')}
						title={t('Click to Enter Full Screen Mode')}
						onClick={() => {
							handleClickFullscreen();
						}}
					>
						<Icon name={isFullscreen ? 'minimize' : 'maximize'} size={21} />
						<span>
							{isFullscreen ? t('vw-exit-fullscreen') : t('vw-fullscreen')}
						</span>
					</button>

					<button
						type="button"
						className={`vw-t${openPanel === 'menu' ? ' on' : ''}`}
						data-swipe-panel="menu"
						aria-expanded={openPanel === 'menu'}
						aria-label={t('vw-menu')}
						onClick={() =>
							setOpenPanel((prev) => (prev === 'menu' ? 'none' : 'menu'))
						}
					>
						<Icon name="dots-vertical" size={21} />
						<span>{t('vw-menu')}</span>
					</button>

					<span className="vw-bar-s hide" aria-hidden="true" />

					<button
						type="button"
						className="vw-t ic hide"
						aria-label={t('vw-hide-bar')}
						title={t('vw-hide-bar')}
						onClick={() => {
							setOpenPanel('none');
							onHideBar();
						}}
					>
						<Icon name="chevron-up" size={20} />
					</button>
				</div>
			) : (
				<button
					type="button"
					className="vw-tab"
					aria-label={t('vw-show-bar')}
					title={t('vw-show-bar')}
					onClick={onShowBar}
				>
					<Icon name="chevron-down" size={18} />
				</button>
			)}

			{openPanel === 'video' ? (
				<section
					className="vw-panel"
					role="dialog"
					aria-label={t('Video Settings')}
				>
					<header>
						<div>
							<b>{t('Video Settings')}</b>
							<small>{selectedVideoQuality}</small>
						</div>
						<button
							type="button"
							className="vw-x"
							aria-label="Close"
							onClick={() => setOpenPanel('none')}
						>
							<Icon name="x" size={20} />
						</button>
					</header>

					<div className="vw-panel-b">
						<div className="vw-rows">
							<div
								className={`vw-row is-open${isWindowShare ? ' is-dis' : ''}`}
							>
								<button type="button" disabled={isWindowShare}>
									<span>
										{t('vw-quality')}
										{isWindowShare ? (
											<small>{t('vw-quality-window-note')}</small>
										) : null}
									</span>
									<em>{selectedVideoQuality}</em>
								</button>
								<div className="vw-chips">
									{QUALITY_OPTIONS.map((opt) => (
										<button
											key={opt.value}
											type="button"
											disabled={isWindowShare}
											className={selectedVideoQuality === opt.value ? 'on' : ''}
											onClick={() => handleQualityPick(opt.value)}
										>
											{selectedVideoQuality === opt.value ? (
												<Icon name="check" size={15} />
											) : null}
											<span>{opt.label}</span>
										</button>
									))}
								</div>
							</div>
						</div>

						<div className="vw-sw box">
							<span>
								<b>{t('Default Video Player')}</b>
								<small>{t('vw-default-player-desc')}</small>
							</span>
							<Switch
								checked={isDefaultPlayerTurnedOn}
								ariaLabel={t('Default Video Player')}
								onChange={handleDefaultPlayerToggle}
							/>
						</div>

						<div className="vw-rows">
							<div className="vw-row is-dis">
								<button type="button" disabled>
									<span>
										{t('Flip')}
										<small>{t('flip-the-screen-is-pro-version-only')}</small>
									</span>
									<span className="vw-ce-tag">Pro</span>
								</button>
							</div>
						</div>
					</div>
				</section>
			) : null}

			{openPanel === 'menu' ? (
				<section
					className="vw-panel is-menu"
					role="menu"
					aria-label={t('vw-menu')}
				>
					<button
						type="button"
						className="vw-mi me"
						role="menuitem"
						onClick={() => {
							setOpenPanel('none');
							setIsDeviceInfoOpen(true);
						}}
					>
						<span className="vw-ic pri" aria-hidden="true">
							<Icon name={deviceIcon} size={20} />
						</span>
						<span>
							<b>{t('My Device Info')}</b>
							<small>{myDeviceDetails.myIP || '—'}</small>
						</span>
						<Icon name="chevron-right" size={18} />
					</button>

					<button
						type="button"
						className="vw-mi"
						role="menuitem"
						onClick={() => {
							setOpenPanel('none');
							setIsLangModalOpen(true);
						}}
					>
						<span className="vw-mi-i" aria-hidden="true">
							<Icon name="language" size={20} />
						</span>
						<span>
							<b>{t('vw-language')}</b>
						</span>
						<em>{activeLangName}</em>
						<Icon name="chevron-right" size={18} />
					</button>

					<button
						type="button"
						className="vw-mi"
						role="menuitem"
						onClick={() => {
							setOpenPanel('none');
							setIsPrivacyOpen(true);
						}}
					>
						<span className="vw-mi-i" aria-hidden="true">
							<Icon name="shield-check" size={20} />
						</span>
						<span>
							<b>{t('Privacy Settings')}</b>
						</span>
						<Icon name="chevron-right" size={18} />
					</button>

					<div className="vw-hr" />

					<div className="vw-plan">
						<b>Deskreen Community Edition</b>
						<a
							className="vw-link"
							href={getPlanUrl('pro', currentLang)}
							target="_blank"
							rel="noopener noreferrer"
						>
							<Icon name="crown" size={15} />
							<span>{t('get-deskreen-pro')}</span>
							<Icon name="external-link" size={13} />
						</a>
						<a
							className="vw-link"
							href={getPlanUrl('teams', currentLang)}
							target="_blank"
							rel="noopener noreferrer"
						>
							<Icon name="users" size={15} />
							<span>{t('vw-get-teams')}</span>
							<Icon name="external-link" size={13} />
						</a>
					</div>
				</section>
			) : null}

			<ModalOverlay
				isOpen={isDeviceInfoOpen}
				role="dialog"
				ariaLabelledBy="viewer-device-info-title"
				onClose={() => setIsDeviceInfoOpen(false)}
			>
				<div className="vw-dlg">
					<div className="vw-dlg-top">
						<span className="vw-ic pri" aria-hidden="true">
							<Icon name={deviceIcon} size={22} />
						</span>
						<button
							type="button"
							className="vw-x"
							aria-label="Close"
							onClick={() => setIsDeviceInfoOpen(false)}
						>
							<Icon name="x" size={20} />
						</button>
					</div>
					<h2 id="viewer-device-info-title">{t('My Device Info')}</h2>
					<MyDeviceInfoCard myDeviceDetails={myDeviceDetails} compact />
				</div>
			</ModalOverlay>

			<ModalOverlay
				isOpen={isLangModalOpen}
				role="dialog"
				ariaLabelledBy="viewer-lang-modal-title"
				onClose={() => setIsLangModalOpen(false)}
			>
				<div className="vw-dlg is-langs">
					<div className="vw-dlg-top">
						<h2 id="viewer-lang-modal-title">{t('vw-language')}</h2>
						<button
							type="button"
							className="vw-x"
							aria-label="Close"
							onClick={() => setIsLangModalOpen(false)}
						>
							<Icon name="x" size={20} />
						</button>
					</div>
					<div
						ref={languages.box}
						className="vw-langs"
						role="menu"
						onKeyDown={languages.onKeyDown}
					>
						{AVAILABLE_LANGUAGES.map((lang) => (
							<button
								key={lang.code}
								type="button"
								role="menuitemradio"
								tabIndex={currentLang === lang.code ? 0 : -1}
								aria-checked={currentLang === lang.code}
								className={currentLang === lang.code ? 'on' : ''}
								onClick={() => {
									void i18nInstance.changeLanguage(lang.code);
									setIsLangModalOpen(false);
								}}
							>
								<span>{lang.name}</span>
								<Icon name="check" size={16} />
							</button>
						))}
					</div>
				</div>
			</ModalOverlay>

			<PrivacyControlDialog
				isOpen={isPrivacyOpen}
				onClose={() => setIsPrivacyOpen(false)}
			/>
		</div>
	);
};

export default PlayerControlPanel;
