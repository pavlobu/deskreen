import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SharingSourcePreviewCard from '../SharingSourcePreviewCard';
import DeviceInfoCallout from '../DeviceInfoCallout';
import type { Device } from '../../../../common/Device';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import Icon from '@renderer/ui/Icon';

interface ConfirmStepProps {
	device: Device | null;
	onConfirm: () => Promise<void>;
	onBack: () => void;
}

export default function ConfirmStep({
	device,
	onConfirm,
	onBack,
}: ConfirmStepProps): React.ReactElement {
	const [
		waitingForConnectionSharingSessionSourceId,
		setWaitingForConnectionSharingSessionSourceId,
	] = useState<string | undefined>();
	const [isConfirming, setIsConfirming] = useState(false);
	const { t } = useTranslation();

	useEffect(() => {
		let cancelled = false;
		window.electron.ipcRenderer
			.invoke(IpcEvents.GetWaitingForConnectionSharingSessionSourceId)
			.then((id) => {
				if (!cancelled && typeof id === 'string') {
					setWaitingForConnectionSharingSessionSourceId(id);
				}
			})
			.catch((e) => console.error(e));
		return () => {
			cancelled = true;
		};
	}, []);

	const handleConfirmClick = async (): Promise<void> => {
		if (isConfirming) return;
		setIsConfirming(true);
		try {
			await onConfirm();
		} finally {
			setIsConfirming(false);
		}
	};

	return (
		<div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
			<p
				style={{
					fontSize: 'var(--fs-body)',
					color: 'var(--text-2)',
					textAlign: 'center',
				}}
			>
				{t('check-if-all-is-ok-and-click-confirm')}
			</p>

			<div className="ce-two-col">
				<div
					className="dk-card"
					style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
				>
					<DeviceInfoCallout
						showTitle
						deviceType={device?.deviceType}
						deviceIP={device?.deviceIP}
						deviceOS={device?.deviceOS}
						deviceBrowser={device?.deviceBrowser}
						deviceRoomId={device?.deviceRoomId}
					/>

					<div style={{ marginTop: 'auto' }}>
						<button
							type="button"
							className="dk-button dk-button--tertiary"
							style={{ width: '100%' }}
							onClick={onBack}
							disabled={isConfirming}
						>
							<Icon name="chevron-left" size={18} />
							<span>{t('no-i-need-to-choose-other')}</span>
						</button>
					</div>
				</div>

				<div
					className="dk-card"
					style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
				>
					<h4
						style={{
							fontSize: 'var(--fs-section)',
							fontWeight: 700,
							color: 'var(--text-strong)',
						}}
					>
						{t('this-screen-source-will-be-seen-by-the-client')}
					</h4>

					<SharingSourcePreviewCard
						variant="preview"
						sharingSourceID={waitingForConnectionSharingSessionSourceId}
					/>

					<div style={{ marginTop: 'auto' }}>
						<button
							type="button"
							className={`dk-button dk-button--primary ce-confirm-btn${isConfirming ? ' is-busy' : ''}`}
							onClick={() => {
								void handleConfirmClick();
							}}
							disabled={isConfirming}
							autoFocus
						>
							<Icon name="check" size={20} />
							<span>{t('confirm-button-text')}</span>
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
