import type { TFunction } from 'i18next';
import { createStoredValue } from './createStoredValue';

const KINDS = [
	'asked',
	'allowed',
	'declined',
	'connected',
	'disconnected',
	'old-device',
	'reset',
	'address',
] as const;

export type NoteKind = (typeof KINDS)[number];

export interface Note {
	id: string;
	kind: NoteKind;
	device: string;
	at: number;
	isRead: boolean;
}

const MAX_NOTES = 40;

const isNote = (value: unknown): value is Note => {
	const note = value as Partial<Note> | null;
	return (
		typeof note?.id === 'string' &&
		KINDS.includes(note.kind as NoteKind) &&
		typeof note.device === 'string' &&
		typeof note.at === 'number'
	);
};

const notes = createStoredValue<Note[]>('deskreen_ce_notes', (raw) =>
	Array.isArray(raw) ? raw.filter(isNote).slice(0, MAX_NOTES) : [],
);

export const useNotes = notes.use;

export function addNote(kind: NoteKind, device = ''): void {
	const at = Date.now();
	const id = `${at}-${Math.random().toString(36).slice(2, 7)}`;
	notes.set((previous) =>
		[{ id, kind, device, at, isRead: false }, ...previous].slice(0, MAX_NOTES),
	);
}

/** The question of a device turns into its answer instead of a second line. */
export function answerNote(kind: 'allowed' | 'declined'): void {
	notes.set((previous) => {
		const asked = previous.findIndex((note) => note.kind === 'asked');
		if (asked < 0) return previous;
		return previous.map((note, index) =>
			index === asked ? { ...note, kind, isRead: true } : note,
		);
	});
}

export const readAllNotes = (): void =>
	notes.set((previous) => previous.map((note) => ({ ...note, isRead: true })));

export function describeNote(
	{ kind, device }: Note,
	t: TFunction,
): { title: string; body: string } {
	switch (kind) {
		case 'connected':
			return {
				title: t('desktop-viewer-connected', { device }),
				body: t('ce-nav-trusted-devices'),
			};
		case 'disconnected':
			return {
				title: t('desktop-viewer-disconnected', { device }),
				body: t('ce-notify-stopped'),
			};
		case 'old-device':
			return { title: t('ce-legacy-title'), body: device };
		case 'reset':
			return { title: t('fix-reset'), body: t('ce-session-reset-toast') };
		case 'address':
			return { title: t('ce-note-address'), body: device };
		default:
			return {
				title: t('ce-note-asked', { device }),
				body: t(
					{
						asked: 'someone-is-trying-to-connect-do-you-allow',
						allowed: 'ce-note-allowed',
						declined: 'ce-note-declined',
					}[kind],
				),
			};
	}
}
