import type React from 'react';
import { useContext, useEffect, useMemo } from 'react';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import i18n_client, {
	getLangFullNameToLangISOKeyMap,
	getLangISOKeyToLangFullNameMap,
} from '../../configs/i18next.config.client';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import config from '../../../../common/app.lang.config';

interface LanguageSelectorProps {
	id?: string;
	ariaLabel?: string;
}

export default function LanguageSelector({
	id,
	ariaLabel = 'Language',
}: LanguageSelectorProps): React.ReactElement {
	const { currentLanguage, setCurrentLanguageHook } =
		useContext(SettingsContext);

	const isoToFull = useMemo(() => getLangISOKeyToLangFullNameMap(), []);
	const fullToIso = useMemo(() => getLangFullNameToLangISOKeyMap(), []);

	const languagesList = useMemo(() => {
		const list: string[] = [];
		for (const langISOKey of config.languages) {
			const langFullName = isoToFull.get(langISOKey);
			if (langFullName) {
				list.push(langFullName);
			}
		}
		return list;
	}, [isoToFull]);

	useEffect(() => {
		if (i18n_client.language && i18n_client.language !== currentLanguage) {
			setCurrentLanguageHook(i18n_client.language);
		}
	}, [currentLanguage, setCurrentLanguageHook]);

	const handleChange = (event: React.ChangeEvent<HTMLSelectElement>): void => {
		const selectedName = event.currentTarget.value;
		const newLang = fullToIso.get(selectedName);
		if (!newLang) return;
		void i18n_client.changeLanguage(newLang);
		setCurrentLanguageHook(newLang);
		void window.electron.ipcRenderer.invoke(
			IpcEvents.AppLanguageChanged,
			newLang,
		);
	};

	const activeValue =
		isoToFull.get(currentLanguage) ||
		isoToFull.get(i18n_client.language) ||
		'English';

	return (
		<select
			id={id}
			aria-label={ariaLabel}
			className="ce-select"
			value={activeValue}
			onChange={handleChange}
		>
			{languagesList.map((langName) => (
				<option key={langName} value={langName}>
					{langName}
				</option>
			))}
		</select>
	);
}
