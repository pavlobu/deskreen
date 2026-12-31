import type React from 'react';
import { useTranslation } from 'react-i18next';
import { NoteGroups } from '@renderer/components/NoteList';
import Icon from '@renderer/ui/Icon';
import { readAllNotes, useNotes } from '@renderer/ui/notes';

interface NotificationsViewProps {
	onBack: () => void;
	onOpenSettings: () => void;
}

const NotificationsView: React.FC<NotificationsViewProps> = ({
	onBack,
	onOpenSettings,
}) => {
	const { t } = useTranslation();
	const notes = useNotes();
	const unread = notes.filter((note) => !note.isRead).length;
	return (
		<section className="dk-card ce-notes-page">
			<div className="ce-notes-page__bar">
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					onClick={onBack}
				>
					<Icon name="arrow-left" size={16} />
					<span>{t('shell-back')}</span>
				</button>
				<span className={`dk-pill${unread > 0 ? ' dk-pill--live' : ''}`}>
					{unread > 0 ? <span className="dk-pill__dot" /> : null}
					{unread > 0
						? t('notes-count', { count: unread })
						: t('notes-all-read')}
				</span>
				<span className="dk-header__spacer" />
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--icon dk-button--sm"
					aria-label={t('settings')}
					title={t('settings')}
					onClick={onOpenSettings}
				>
					<Icon name="settings" size={16} />
				</button>
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					disabled={unread === 0}
					onClick={readAllNotes}
				>
					{t('notes-mark-all')}
				</button>
			</div>
			{notes.length > 0 ? (
				<NoteGroups notes={notes} />
			) : (
				<div className="dk-empty">
					<span className="dk-empty__icon" aria-hidden="true">
						<Icon name="bell" size={26} />
					</span>
					<h3 className="dk-empty__title">{t('notes-empty')}</h3>
				</div>
			)}
		</section>
	);
};

export default NotificationsView;
