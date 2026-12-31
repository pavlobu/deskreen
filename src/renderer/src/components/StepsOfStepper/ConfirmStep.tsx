import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SharingSourcePreviewCard from '../SharingSourcePreviewCard';
import DeviceInfoCallout from '../DeviceInfoCallout';
import type { Device } from '../../../../common/Device';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import Icon from '@renderer/ui/Icon';
import { setDefaultSource, useDefaultSource } from '@renderer/ui/sharingHistory';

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
	const [isWaylandSession, setIsWaylandSession] = useState(true);
	const [isKeepingSource, setIsKeepingSource] = useState(false);
	const defaultSource = useDefaultSource();
	const { t } = useTranslation();
	const sourceId = waitingForConnectionSharingSessionSourceId;
	// the system asks again every time on wayland, and a window is gone after its app was closed
	const canKeepSource =
		sourceId?.startsWith('screen:') === true && !isWaylandSession;

	useEffect(() => {
		setIsKeepingSource(
			sourceId !== undefined && defaultSource?.id === sourceId,
		);
	}, [defaultSource, sourceId]);

	const keepSource = async (): Promise<void> => {
		if (!canKeepSource || !sourceId) return;
		if (!isKeepingSource) {
			if (defaultSource?.id === sourceId) setDefaultSource(null);
			return;
		}
		const sources = await window.electron.ipcRenderer.invoke(
			IpcEvents.GetDesktopCapturerServiceSourcesByIds,
			[sourceId],
		);
		setDefaultSource({
			id: sourceId,
			name: sources?.[sourceId]?.source?.name ?? '',
		});
	};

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
		window.electron.ipcRenderer
			.invoke(IpcEvents.GetIsLinuxWaylandSession)
			.then((value) => {
				if (!cancelled) setIsWaylandSession(Boolean(value));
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
			await keepSource();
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

					{canKeepSource ? (
						<label className="dk-checkbox">
							<input
								type="checkbox"
								className="dk-checkbox__input"
								checked={isKeepingSource}
								onChange={(event) => setIsKeepingSource(event.target.checked)}
							/>
							<span className="dk-checkbox__box" aria-hidden="true">
								{isKeepingSource ? <Icon name="check" size={14} /> : null}
							</span>
							<span>{t('ce-keep-source')}</span>
						</label>
					) : null}

					<div style={{ marginTop: 'auto' }}>
						<button
							type="button"
							data-coach="confirm"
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
