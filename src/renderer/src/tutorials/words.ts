import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type TutorialWords = Record<string, string>;

const FILES = import.meta.glob<{ default: TutorialWords }>('./words/*.json');

/** "Click {{Allow}}" takes the name of the button from the same file, so a hint always names what the drawing shows. */
const fillNames = (words: TutorialWords): TutorialWords =>
	Object.fromEntries(
		Object.entries(words).map(([english, translation]) => [
			english,
			translation.replace(/{{(.+?)}}/g, (_, name) => words[name] ?? name),
		]),
	);

export interface TutorialTexts {
	words: TutorialWords;
	translate: (english?: string) => string;
}

export function useTutorialTexts(): TutorialTexts {
	const { i18n } = useTranslation();
	const [words, setWords] = useState<TutorialWords>({});
	useEffect(() => {
		let isCurrent = true;
		const load = FILES[`./words/${i18n.language}.json`];
		// english is the key itself, so there is nothing to load for it
		void (load ? load() : Promise.resolve({ default: {} })).then((file) => {
			if (isCurrent) setWords(fillNames(file.default));
		});
		return () => {
			isCurrent = false;
		};
	}, [i18n.language]);
	const translate = useCallback(
		(english = '') => words[english] || english,
		[words],
	);
	return { words, translate };
}
