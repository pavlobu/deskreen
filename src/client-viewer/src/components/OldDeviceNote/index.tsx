import type React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPlanUrl } from '../../../../shared/planLinks';
import Icon from '../../ui/Icon';
import { isOldDevice } from '../../utils/oldDevice';

/** the page forgets it with a reload, then the picture may be black again */
let wasClosed = false;

interface OldDeviceNoteProps {
	/** over the picture it can be closed */
	isOverPicture?: boolean;
	/** a playthrough shows it on every device */
	isForced?: boolean;
}

const OldDeviceNote: React.FC<OldDeviceNoteProps> = ({
	isOverPicture = false,
	isForced = false,
}) => {
	const { t, i18n } = useTranslation();
	const [isOld] = useState(() => isForced || isOldDevice());
	const [isClosed, setIsClosed] = useState(isOverPicture && wasClosed);
	if (!isOld || isClosed) return null;

	const language = i18n.language || 'en';
	return (
		<aside
			className={`vw-old${isOverPicture ? ' is-over' : ''}`}
			aria-label={t('vw-old-title')}
		>
			<span className="vw-ic warn" aria-hidden="true">
				<Icon name="alert-triangle" size={22} />
			</span>
			<div className="vw-old-t">
				<b>{t('vw-old-title')}</b>
				<p>{t('vw-old-line')}</p>
				<p>{t('vw-old-offer')}</p>
			</div>
			{isOverPicture ? (
				<button
					type="button"
					className="vw-x"
					aria-label={t('vw-close')}
					onClick={() => {
						wasClosed = true;
						setIsClosed(true);
					}}
				>
					<Icon name="x" size={20} />
				</button>
			) : null}
			<div className="vw-old-acts">
				<a
					className="vw-btn sm pro"
					href={getPlanUrl('pro', language)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<Icon name="crown" size={16} />
					{t('vw-get-pro')}
				</a>
				<a
					className="vw-btn sm teams"
					href={getPlanUrl('teams', language)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<Icon name="users" size={16} />
					{t('vw-get-teams')}
				</a>
			</div>
		</aside>
	);
};

export default OldDeviceNote;
