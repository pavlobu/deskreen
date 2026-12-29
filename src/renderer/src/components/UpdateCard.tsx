import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import { IpcEvents } from '../../../common/IpcEvents.enum';

interface UpdateCardProps {
	currentVersion: string;
	latestVersion: string;
	compact?: boolean;
}

const UpdateCard: React.FC<UpdateCardProps> = ({
	currentVersion,
	latestVersion,
	compact = false,
}) => {
	const { t } = useTranslation();

	const handleDownload = (): void => {
		void window.electron.ipcRenderer.invoke(
			IpcEvents.OpenExternalLink,
			'https://deskreen.com/download',
		);
	};

	return (
		<div
			className="ce-update-card"
			style={compact ? { padding: '14px 16px', gap: '12px' } : undefined}
		>
			<div className="ce-update-card__body">
				<h3>{t('deskreen-ce-update-is-available')}</h3>
				<p>{t('new-version-available')}</p>
				<div className="ce-update-track">
					<span>{currentVersion}</span>
					<Icon name="chevron-right" size={14} />
					<b>{latestVersion}</b>
				</div>
			</div>
			<button
				type="button"
				className="dk-button dk-button--primary dk-button--sm"
				onClick={handleDownload}
			>
				<Icon name="download" size={16} />
				<span>{t('ce-download-update')}</span>
			</button>
		</div>
	);
};

export default UpdateCard;
