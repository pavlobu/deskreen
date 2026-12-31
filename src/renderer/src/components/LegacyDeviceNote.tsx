import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import type { Device } from '../../../common/Device';
import { isLegacyBrowser } from '../../../shared/legacyBrowser';
import { PlanButton } from './Plans/PlanButton';

interface LegacyDeviceNoteProps {
	device: Pick<Device, 'deviceBrowser' | 'deviceOS'> | null;
	/** without offers, for a question that has to be answered first */
	isShort?: boolean;
}

/** says why the picture on an old browser may be bad, and which editions support it */
const LegacyDeviceNote: React.FC<LegacyDeviceNoteProps> = ({
	device,
	isShort = false,
}) => {
	const { t } = useTranslation();
	if (!device || !isLegacyBrowser(device.deviceBrowser, device.deviceOS)) {
		return null;
	}
	return (
		<div className="ce-legacy" role="note">
			<Icon name="alert-triangle" size={20} />
			<div className="ce-legacy__text">
				<b>{t('ce-legacy-title')}</b>
				<p>{t('ce-legacy-text')}</p>
				{isShort ? null : (
					<>
						<p>{t('ce-legacy-offer')}</p>
						<div className="ce-legacy__actions">
							<PlanButton plan="pro" isSmall />
							<PlanButton plan="teams" isSmall />
						</div>
					</>
				)}
			</div>
		</div>
	);
};

export default LegacyDeviceNote;
