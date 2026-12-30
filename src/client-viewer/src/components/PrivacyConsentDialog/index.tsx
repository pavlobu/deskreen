import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18nInstance from '../../config/i18n';
import Aurora from '../../ui/Aurora';
import Icon from '../../ui/Icon';
import ModalOverlay from '../../ui/ModalOverlay';
import { AVAILABLE_LANGUAGES } from '../../ui/theme';

interface PrivacyConsentDialogProps {
	isOpen: boolean;
	onAccept: () => void;
	onOptOut: () => void;
}

const PrivacyConsentDialog: React.FC<PrivacyConsentDialogProps> = ({
	isOpen,
	onAccept,
	onOptOut,
}) => {
	const { t, i18n } = useTranslation();
	const [currentLanguage, setCurrentLanguage] = useState(i18n.language || 'en');
	const [isLangOpen, setIsLangOpen] = useState(false);
	const [isWhyOpen, setIsWhyOpen] = useState(false);
	const langMenuRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		const handleLanguageChanged = (): void => {
			setCurrentLanguage(i18nInstance.language || 'en');
		};
		i18nInstance.on('languageChanged', handleLanguageChanged);
		i18nInstance.on('loaded', handleLanguageChanged);
		return () => {
			i18nInstance.off('languageChanged', handleLanguageChanged);
			i18nInstance.off('loaded', handleLanguageChanged);
		};
	}, []);

	useEffect(() => {
		if (!isLangOpen) return;
		const onMouseDown = (event: MouseEvent): void => {
			if (
				langMenuRef.current &&
				!langMenuRef.current.contains(event.target as Node)
			) {
				setIsLangOpen(false);
			}
		};
		document.addEventListener('mousedown', onMouseDown);
		return () => document.removeEventListener('mousedown', onMouseDown);
	}, [isLangOpen]);

	if (!isOpen) return null;

	const activeLangName =
		AVAILABLE_LANGUAGES.find((l) => l.code === currentLanguage)?.name ||
		'English';

	const handleSelectLang = (code: string): void => {
		setIsLangOpen(false);
		i18nInstance
			.changeLanguage(code)
			.then(() => {
				setCurrentLanguage(code);
			})
			.catch((err) => {
				console.error('Error changing language:', err);
			});
	};

	return (
		<ModalOverlay
			isOpen={isOpen}
			role="dialog"
			ariaLabelledBy="privacy-consent-title"
			overlayClassName="privacy-consent-dialog-backdrop"
			backdrop={<Aurora />}
		>
			<div className="vw-dlg is-consent privacy-consent-dialog">
					<div className="vw-dlg-top">
						<span className="vw-ic pri" aria-hidden="true">
							<Icon name="shield-check" size={24} />
						</span>

						<div ref={langMenuRef} style={{ position: 'relative' }}>
							<button
								type="button"
								className="vw-hb"
								aria-expanded={isLangOpen}
								onClick={() => setIsLangOpen((prev) => !prev)}
							>
								<Icon name="language" size={18} />
								<span>{activeLangName}</span>
								<Icon name="chevron-down" size={16} />
							</button>

							{isLangOpen ? (
								<div className="vw-langs" role="menu">
									{AVAILABLE_LANGUAGES.map((lang) => (
										<button
											key={lang.code}
											type="button"
											role="menuitemradio"
											aria-checked={currentLanguage === lang.code}
											className={currentLanguage === lang.code ? 'on' : ''}
											onClick={() => handleSelectLang(lang.code)}
										>
											<span>{lang.name}</span>
											<Icon name="check" size={16} />
										</button>
									))}
								</div>
							) : null}
						</div>
					</div>

					<h2 id="privacy-consent-title">
						{t('Privacy Notice: Analytics in Deskreen CE Viewer')}
					</h2>

					<p className="vw-p">
						{t(
							'This app uses Google Analytics (a free service by Google) to anonymously track basic usage data. This helps us understand how people use the app so we can improve it for everyone.',
						)}
					</p>

					<div className="vw-data">
						<div className="y">
							<b>
								<Icon name="info-circle" size={17} />
								<span>{t('What we collect:')}</span>
							</b>
							<ul>
								<li>{t('Page views (which screens you visit)')}</li>
								<li>{t('Time spent on pages')}</li>
								<li>{t('Basic device info (browser type, screen size)')}</li>
								<li>
									{t(
										'Your IP address (anonymized — last part removed for privacy)',
									)}
								</li>
							</ul>
						</div>

						<div className="n">
							<b>
								<Icon name="shield-check" size={17} />
								<span>{t("What we DON'T collect:")}</span>
							</b>
							<ul>
								<li>{t('Personal info (names, emails, passwords)')}</li>
								<li>{t('Exact location')}</li>
								<li>{t('Any files or content you interact with')}</li>
							</ul>
						</div>
					</div>

					<div>
						<button
							type="button"
							className="vw-fold"
							aria-expanded={isWhyOpen}
							onClick={() => setIsWhyOpen((prev) => !prev)}
						>
							<span>{t('Why anonymous?')}</span>
							<Icon name="chevron-down" size={18} />
						</button>
						{isWhyOpen ? (
							<div className="vw-why">
								<p>
									{t(
										'Your IP is automatically shortened, and no one can identify you personally from this data.',
									)}
								</p>
								<p>
									{t('Data goes to: Google Analytics. See')}{' '}
									<a
										href="https://policies.google.com/privacy"
										target="_blank"
										rel="noopener noreferrer"
									>
										<span>{t('their privacy policy')}</span>
										<Icon name="external-link" size={14} />
									</a>
								</p>
							</div>
						) : null}
					</div>

					<div className="vw-answer privacy-consent-buttons-container">
						<button
							type="button"
							className="vw-btn pri allow-analytics-button"
							onClick={onAccept}
							autoFocus
						>
							{t('Allow')}
						</button>
						<button
							type="button"
							className="vw-deny-link disagree-analytics-button"
							onClick={onOptOut}
						>
							{t('Deny')}
						</button>
					</div>
			</div>
		</ModalOverlay>
	);
};

export default PrivacyConsentDialog;
