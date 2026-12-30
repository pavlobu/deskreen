import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ErrorMessageType } from '../../components/ErrorDialog/ErrorMessageEnum';
import MyDeviceInfoCard from '../../components/MyDeviceInfoCard';
import PrivacyControlDialog from '../../components/PrivacyControlDialog';
import i18nInstance from '../../config/i18n';
import Aurora from '../../ui/Aurora';
import {
	getViewerDeviceKind,
	type ViewerDeviceKind,
} from '../../ui/deviceKind';
import Icon, { type ViewerIconName } from '../../ui/Icon';
import Logo from '../../ui/Logo';
import { AVAILABLE_LANGUAGES } from '../../ui/theme';
import { showViewerToast } from '../../ui/toastStore';
import reloadPage from '../../utils/reloadPage';
import ConnectionDrawing, { type HostScreen } from './ConnectionDrawing';
import { type LobbyPage, lobbyPage } from './lobbyPage';

/** The host may need to look for the request, so the page helps only after a while. */
const HELP_DELAY_MS = 20_000;

interface PageLook {
	state: string;
	screen: HostScreen;
	icon?: ViewerIconName;
	/** How many tips the page has, as `vw-<page>-tip-1` and on. */
	tips?: number;
	/** The text of the main button, which connects again. */
	button?: 'ask-again' | 'connect-again' | 'try-again';
}

export const PAGES: Record<LobbyPage, PageLook> = {
	open: { state: 'is-go', screen: 'logo' },
	ask: { state: 'is-ask', screen: 'request' },
	ok: { state: 'is-ok', screen: 'logo', icon: 'check' },
	pick: { state: 'is-ok is-pick', screen: 'choices', icon: 'check' },
	denied: { state: 'is-cut', screen: 'logo', icon: 'x', button: 'ask-again' },
	ended: {
		state: 'is-cut is-off',
		screen: 'off',
		icon: 'power',
		button: 'connect-again',
	},
	unknown: {
		state: 'is-cut',
		screen: 'logo',
		icon: 'wifi-off',
		tips: 3,
		button: 'try-again',
	},
	network: {
		state: 'is-cut',
		screen: 'logo',
		icon: 'wifi-off',
		tips: 3,
		button: 'try-again',
	},
};

/** True once `isRunning` has been true for `milliseconds`. */
function useAfter(isRunning: boolean, milliseconds: number): boolean {
	const [isOver, setIsOver] = useState(false);
	useEffect(() => {
		if (!isRunning) return;
		const timer = window.setTimeout(() => setIsOver(true), milliseconds);
		return () => {
			window.clearTimeout(timer);
			setIsOver(false);
		};
	}, [isRunning, milliseconds]);
	return isOver;
}

interface ConnectionPromptsProps {
	myDeviceDetails: DeviceDetails;
	isShownTextPrompt?: boolean;
	promptStep: number;
	errorMessage?: ErrorMessageType | null;
	isErrorOpen?: boolean;
	onRetry?: () => void;
	deviceKind?: ViewerDeviceKind;
}

const ConnectionPrompts: React.FC<ConnectionPromptsProps> = ({
	myDeviceDetails,
	promptStep,
	errorMessage,
	isErrorOpen = false,
	onRetry,
	deviceKind: forcedDeviceKind,
}) => {
	const { t, i18n } = useTranslation();
	const [isLangOpen, setIsLangOpen] = useState(false);
	const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
	const langRef = useRef<HTMLSpanElement | null>(null);
	const detectedDeviceKind = useMemo(() => getViewerDeviceKind(), []);
	const deviceKind = forcedDeviceKind ?? detectedDeviceKind;

	useEffect(() => {
		if (!isLangOpen) return;
		const onOutside = (event: Event): void => {
			if (
				!(
					event.target instanceof Node &&
					langRef.current?.contains(event.target)
				)
			) {
				setIsLangOpen(false);
			}
		};
		document.addEventListener('pointerdown', onOutside);
		document.addEventListener('focusin', onOutside);
		return () => {
			document.removeEventListener('pointerdown', onOutside);
			document.removeEventListener('focusin', onOutside);
		};
	}, [isLangOpen]);

	const currentLang = i18n.language || 'en';
	const activeLangName =
		AVAILABLE_LANGUAGES.find((lang) => lang.code === currentLang)?.name ||
		'English';

	const handleSelectLang = (code: string): void => {
		setIsLangOpen(false);
		void i18nInstance.changeLanguage(code);
	};

	const problem = isErrorOpen && errorMessage ? errorMessage : null;
	const isReached = Boolean(myDeviceDetails.myIP);
	const page = lobbyPage({
		problem,
		step: promptStep,
		isReached,
	});
	const isLongAsk = useAfter(page === 'ask', HELP_DELAY_MS);
	const look = PAGES[page];
	const button = isLongAsk ? 'ask-again' : look.button;
	const tipCount = isLongAsk ? 2 : (look.tips ?? 0);
	const hasDetails = (page === 'ask' || page === 'ok') && isReached;

	const tryAgain = async (): Promise<void> => {
		if (onRetry) {
			onRetry();
			return;
		}
		if (!(await reloadPage())) {
			showViewerToast(t('vw-unknown-title'), 'info');
		}
	};

	return (
		<div className="vw-lobby">
			<Aurora />

			<header className="vw-hd">
				<span className="vw-hd-b">
					<Logo size={32} />
					<b>Deskreen CE</b>
					<span>{t('vw-viewer')}</span>
				</span>

				<span className="vw-hd-r">
					<span
						ref={langRef}
						className="vw-lang"
						onKeyDown={(event) => {
							if (event.key !== 'Escape' || !isLangOpen) return;
							event.stopPropagation();
							setIsLangOpen(false);
						}}
					>
						<button
							type="button"
							className="vw-hb"
							aria-haspopup="listbox"
							aria-expanded={isLangOpen}
							aria-label={`${t('vw-language')}: ${activeLangName}`}
							onClick={() => setIsLangOpen((prev) => !prev)}
						>
							<Icon name="world" size={18} />
							<span>{activeLangName}</span>
							<Icon name="chevron-down" size={16} />
						</button>

						{isLangOpen ? (
							<div
								className="vw-langs"
								role="listbox"
								aria-label={t('vw-language')}
							>
								{AVAILABLE_LANGUAGES.map((lang) => (
									<button
										key={lang.code}
										type="button"
										role="option"
										aria-selected={currentLang === lang.code}
										className={currentLang === lang.code ? 'on' : ''}
										onClick={() => handleSelectLang(lang.code)}
									>
										<span>{lang.name}</span>
										<Icon name="check" size={18} />
									</button>
								))}
							</div>
						) : null}
					</span>

					<button
						type="button"
						className="vw-hb ic"
						aria-label={t('Privacy Settings')}
						title={t('Privacy Settings')}
						onClick={() => setIsPrivacyOpen(true)}
					>
						<Icon name="chart-bar" size={18} />
					</button>
				</span>
			</header>

			<main className={`vw-main${hasDetails ? ' has-card' : ''}`}>
				<div className={`vw-say${tipCount > 0 ? ' has-tips' : ''}`}>
					<ConnectionDrawing
						state={look.state}
						screen={look.screen}
						icon={look.icon}
						deviceKind={deviceKind}
					/>

					<div className="vw-t1" role="status">
						<h1>{t(`vw-${page}-title`)}</h1>
						<p>{t(`vw-${page}-line`)}</p>
					</div>

					{tipCount > 0 ? (
						<ul className="vw-tips">
							{Array.from({ length: tipCount }, (_, index) => (
								<li key={index}>
									<Icon name="circle-check" size={18} />
									<span>{t(`vw-${page}-tip-${index + 1}`)}</span>
								</li>
							))}
						</ul>
					) : null}

					{button ? (
						<div className="vw-acts">
							<button
								type="button"
								className="vw-btn pri"
								onClick={() => {
									void tryAgain();
								}}
							>
								<Icon name="refresh" size={18} />
								{t(`vw-${button}`)}
							</button>
						</div>
					) : null}
				</div>

				{hasDetails ? (
					<MyDeviceInfoCard
						myDeviceDetails={myDeviceDetails}
						deviceKind={deviceKind}
					/>
				) : null}
			</main>

			<PrivacyControlDialog
				isOpen={isPrivacyOpen}
				onClose={() => setIsPrivacyOpen(false)}
			/>
		</div>
	);
};

export default ConnectionPrompts;
