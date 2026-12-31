import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18nInstance from '../../config/i18n';
import Aurora from '../../ui/Aurora';
import Icon from '../../ui/Icon';
import ModalOverlay from '../../ui/ModalOverlay';
import { AVAILABLE_LANGUAGES } from '../../ui/theme';
import UsageData from '../../ui/UsageData';
import { useChoiceList } from '../../ui/useChoiceList';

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
	const languages = useChoiceList<HTMLDivElement>(isLangOpen, setIsLangOpen);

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

	if (!isOpen) return null;

	const activeLangName =
		AVAILABLE_LANGUAGES.find((l) => l.code === currentLanguage)?.name ||
		'English';

	const handleSelectLang = (code: string): void => {
		languages.close();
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
							<Icon name="chart-bar" size={24} />
						</span>

						<div
							ref={languages.box}
							style={{ position: 'relative' }}
							onKeyDown={languages.onKeyDown}
						>
							<button
								type="button"
								className="vw-hb"
								aria-haspopup="menu"
								aria-expanded={isLangOpen}
								aria-label={`${t('vw-language')}: ${activeLangName}`}
								onClick={languages.toggle}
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
											tabIndex={-1}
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

					<h2 id="privacy-consent-title" data-autofocus="" tabIndex={-1}>
						{t('vw-consent-title')}
					</h2>

					<p className="vw-p">{t('vw-consent-line')}</p>

					<UsageData />

					<div className="vw-answer privacy-consent-buttons-container">
						<button
							type="button"
							className="vw-btn pri allow-analytics-button"
							onClick={onAccept}
						>
							{t('vw-consent-allow')}
						</button>
						<button
							type="button"
							className="vw-deny-link disagree-analytics-button"
							onClick={onOptOut}
						>
							{t('vw-consent-deny')}
						</button>
					</div>
					<p className="vw-foot">{t('vw-consent-later')}</p>
			</div>
		</ModalOverlay>
	);
};

export default PrivacyConsentDialog;
