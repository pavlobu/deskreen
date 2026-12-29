import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18nInstance from '../../config/i18n';
import MyDeviceInfoCard from '../../components/MyDeviceInfoCard';
import PrivacyControlDialog from '../../components/PrivacyControlDialog';
import Aurora from '../../ui/Aurora';
import Logo from '../../ui/Logo';
import Icon from '../../ui/Icon';
import { AVAILABLE_LANGUAGES } from '../../ui/theme';
import { getViewerDeviceKind } from '../../ui/deviceKind';
import type { ErrorMessageType } from '../../components/ErrorDialog/ErrorMessageEnum';

interface ConnectionPromptsProps {
	myDeviceDetails: DeviceDetails;
	isShownTextPrompt: boolean;
	promptStep: number;
	errorMessage?: ErrorMessageType | null;
	isErrorOpen?: boolean;
	onRetry?: () => void;
}

const ConnectionPrompts: React.FC<ConnectionPromptsProps> = ({
	myDeviceDetails,
	promptStep,
	errorMessage,
	isErrorOpen = false,
	onRetry,
}) => {
	const { t, i18n } = useTranslation();
	const [isLangOpen, setIsLangOpen] = useState(false);
	const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
	const langRef = useRef<HTMLDivElement | null>(null);
	const deviceKind = useMemo(() => getViewerDeviceKind(), []);

	useEffect(() => {
		if (!isLangOpen) return;
		const onMouseDown = (event: MouseEvent): void => {
			if (langRef.current && !langRef.current.contains(event.target as Node)) {
				setIsLangOpen(false);
			}
		};
		document.addEventListener('mousedown', onMouseDown);
		return () => document.removeEventListener('mousedown', onMouseDown);
	}, [isLangOpen]);

	const currentLang = i18n.language || 'en';
	const activeLangName =
		AVAILABLE_LANGUAGES.find((lang) => lang.code === currentLang)?.name ||
		'English';

	const handleSelectLang = (code: string): void => {
		setIsLangOpen(false);
		void i18nInstance.changeLanguage(code);
	};

	// Determine illustration & copy state
	const isError = isErrorOpen && Boolean(errorMessage);
	const lkClass = isError
		? 'is-cut'
		: promptStep === 2
			? 'is-ok'
			: promptStep >= 3
				? 'is-wait'
				: 'is-ask';

	const title = isError
		? t(errorMessage || 'Something went wrong')
		: promptStep === 1
			? t('Waiting for user to click ALLOW button on screen sharing device...')
			: promptStep === 2
				? t('Connected!')
				: t(
						'Waiting for user to select source to share from screen sharing device...',
					);

	const subtitle = isError
		? t('You may close this browser window then try to connect again')
		: promptStep === 1
			? t(
					'Your Device IP should match with Device IP in alert popup appeared on your computer, where Deskreen-CE is running',
				)
			: promptStep === 2
				? t(
						'Waiting for user to select source to share from screen sharing device...',
					)
				: t('Deskreen-CE Screen Viewer');

	const hasDeviceCard = !isError && Boolean(myDeviceDetails.myIP);

	return (
		<div className="vw-lobby">
			<Aurora />

			<header className="vw-hd">
				<div className="vw-hd-b">
					<Logo size={34} />
					<b>Deskreen</b>
					<span>CE</span>
				</div>

				<div className="vw-hd-r">
					<div ref={langRef} style={{ position: 'relative' }}>
						<button
							type="button"
							className="vw-hb"
							aria-expanded={isLangOpen}
							aria-label="Language"
							onClick={() => setIsLangOpen((prev) => !prev)}
						>
							<Icon name="language" size={18} />
							<span>{activeLangName}</span>
							<Icon name="chevron-down" size={15} />
						</button>

						{isLangOpen ? (
							<div className="vw-langs" role="menu">
								{AVAILABLE_LANGUAGES.map((lang) => (
									<button
										key={lang.code}
										type="button"
										role="menuitemradio"
										aria-checked={currentLang === lang.code}
										className={currentLang === lang.code ? 'on' : ''}
										onClick={() => handleSelectLang(lang.code)}
									>
										<span>{lang.name}</span>
										<Icon name="check" size={16} />
									</button>
								))}
							</div>
						) : null}
					</div>

					<button
						type="button"
						className="vw-hb ic"
						aria-label={t('Privacy Settings')}
						title={t('Privacy Settings')}
						onClick={() => setIsPrivacyOpen(true)}
					>
						<Icon name="shield-check" size={18} />
					</button>
				</div>
			</header>

			<main className={`vw-main${hasDeviceCard ? ' has-card' : ''}`}>
				<section className={`vw-say${isError ? ' has-tips' : ''}`}>
					<div className={`vw-lk ${lkClass}`} aria-hidden="true">
						<div className="vw-lk-n vw-lk-host">
							<div className="vw-lk-scr">
								{promptStep === 1 && !isError ? (
									<div className="vw-lk-dlg">
										<b />
										<i />
										<span>
											<em />
											<em className="y">
												<Icon name="check" size={11} />
											</em>
										</span>
									</div>
								) : promptStep >= 3 && !isError ? (
									<div className="vw-lk-picks">
										<i style={{ background: 'rgba(111,143,242,0.28)' }} />
										<i style={{ background: 'rgba(56,214,240,0.25)' }} />
										<i style={{ background: 'rgba(155,92,246,0.24)' }} />
										<i style={{ background: 'rgba(61,214,140,0.24)' }} />
									</div>
								) : (
									<span className="vw-lk-c">
										<Logo size={38} />
									</span>
								)}
							</div>
							<span className="vw-lk-base" />
						</div>

						<div className="vw-lk-line">
							<div className="vw-lk-dots">
								<i />
								<i />
								<i />
								<i />
								<i />
								<i />
								<i />
							</div>
							<span className="vw-lk-b">
								{isError ? (
									<Icon name="alert-triangle" size={22} />
								) : promptStep === 2 ? (
									<Icon name="check" size={22} />
								) : (
									<Icon name="device-desktop" size={20} />
								)}
							</span>
						</div>

						<div className={`vw-lk-n vw-lk-me is-${deviceKind}`}>
							<div className="vw-lk-scr">
								<Logo size={deviceKind === 'phone' ? 24 : 34} />
							</div>
							<span className="vw-lk-base" />
						</div>
					</div>

					<div className="vw-t1">
						<h1>{title}</h1>
						<p>{subtitle}</p>
					</div>

					{isError ? (
						<div className="vw-acts">
							<button
								type="button"
								className="vw-btn pri"
								onClick={() => {
									if (onRetry) {
										onRetry();
									} else {
										window.location.reload();
									}
								}}
							>
								<Icon name="refresh" size={18} />
								<span>{t('re-initiate-connection')}</span>
							</button>
						</div>
					) : (
						<div className="vw-wait" role="status">
							{promptStep === 2 ? (
								<Icon name="circle-check" size={20} />
							) : (
								<span className="vw-spin" aria-hidden="true" />
							)}
							<span>
								{promptStep === 2 ? t('Connected!') : t('Deskreen-CE Screen Viewer')}
							</span>
						</div>
					)}
				</section>

				{hasDeviceCard ? (
					<MyDeviceInfoCard myDeviceDetails={myDeviceDetails} />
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
