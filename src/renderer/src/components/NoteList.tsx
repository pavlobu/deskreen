import type React from 'react';
import { useTranslation } from 'react-i18next';
import { describeNote, type Note } from '@renderer/ui/notes';

const DAY_MS = 86_400_000;

const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0);

/** "2 min." for the last hour, a time of day before that. */
function formatNoteTime(at: number, language: string): string {
	const minutes = Math.floor((Date.now() - at) / 60_000);
	if (minutes < 60) {
		return new Intl.RelativeTimeFormat(language, {
			numeric: 'auto',
			style: 'narrow',
		}).format(-Math.max(0, minutes), 'minute');
	}
	return new Date(at).toLocaleTimeString(language, {
		hour: '2-digit',
		minute: '2-digit',
	});
}

export const toLocaleTag = (language: string): string =>
	language.replace('_', '-').replace(/^ua$/, 'uk');

export const NoteList: React.FC<{ notes: Note[] }> = ({ notes }) => {
	const { t, i18n } = useTranslation();
	const language = toLocaleTag(i18n.language);
	return (
		<ul className="ce-notes">
			{notes.map((note) => {
				const { title, body } = describeNote(note, t);
				return (
					<li key={note.id} className={`ce-note${note.isRead ? '' : ' is-unread'}`}>
						<i className="ce-note__dot" aria-hidden="true" />
						<span className="ce-note__text">
							<b>
								{title}
								{note.isRead ? null : (
									<span className="dk-sr-only">
										{`, ${t('notes-unread')}`}
									</span>
								)}
							</b>
							<span>{body}</span>
						</span>
						<time dateTime={new Date(note.at).toISOString()}>
							{formatNoteTime(note.at, language)}
						</time>
					</li>
				);
			})}
		</ul>
	);
};

/** The notes of today, of yesterday and all before that. */
export const NoteGroups: React.FC<{ notes: Note[] }> = ({ notes }) => {
	const { t } = useTranslation();
	const today = startOfDay(Date.now());
	const yesterday = startOfDay(today - DAY_MS / 2);
	const groups = [
		{ key: 'notes-today', from: today, to: Number.POSITIVE_INFINITY },
		{ key: 'notes-yesterday', from: yesterday, to: today },
		{ key: 'notes-earlier', from: 0, to: yesterday },
	];
	return (
		<>
			{groups.map(({ key, from, to }) => {
				const shown = notes.filter(({ at }) => at >= from && at < to);
				return shown.length > 0 ? (
					<section key={key} className="ce-notes-group">
						<h3 className="dk-overline">{t(key)}</h3>
						<NoteList notes={shown} />
					</section>
				) : null;
			})}
		</>
	);
};
