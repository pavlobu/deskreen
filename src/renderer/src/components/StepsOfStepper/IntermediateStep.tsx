import type React from 'react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ScanQRStep from './ScanQRStep';
import ChooseAppOrScreenStep from './ChooseAppOrScreenStep';
import ConfirmStep from './ConfirmStep';
import type { Device } from '../../../../common/Device';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import { showToast } from '@renderer/ui/toastStore';

interface IntermediateStepProps {
	activeStep: number;
	handleBack: () => void;
	handleNextEntireScreen: () => void;
	handleNextApplicationWindow: () => void;
	resetPendingConnectionDevice: () => void;
	resetUserAllowedConnection: () => void;
	connectedDevice: Device | null;
	handleReset: () => void;
	onOpenConnectedDevices?: () => void;
	onSharingStarted?: (device: Device | null) => void;
}

export default function IntermediateStep({
	activeStep,
	handleBack,
	handleNextEntireScreen,
	handleNextApplicationWindow,
	resetPendingConnectionDevice,
	resetUserAllowedConnection,
	connectedDevice,
	handleReset,
	onOpenConnectedDevices,
	onSharingStarted,
}: IntermediateStepProps): React.ReactElement {
	const { t } = useTranslation();

	const handleConfirmShare = useCallback(async (): Promise<void> => {
		const deviceSnapshot = connectedDevice;
		await window.electron.ipcRenderer.invoke(
			IpcEvents.StartSharingOnWaitingForConnectionSharingSession,
		);
		resetPendingConnectionDevice();
		resetUserAllowedConnection();
		showToast(t('now-you-can-see-your-screen-on-other-device'), 'ok', 4500);
		onSharingStarted?.(deviceSnapshot);
		setTimeout(() => {
			handleReset();
		}, 700);
	}, [
		connectedDevice,
		handleReset,
		onSharingStarted,
		resetPendingConnectionDevice,
		resetUserAllowedConnection,
		t,
	]);

	return (
		<div
			id="intermediate-step-container"
			style={{
				width: '100%',
				flex: 1,
				minHeight: 0,
				display: 'flex',
				flexDirection: 'column',
			}}
		>
			{activeStep === 0 ? (
				<ScanQRStep onOpenConnectedDevices={onOpenConnectedDevices} />
			) : activeStep === 1 ? (
				<ChooseAppOrScreenStep
					handleNextEntireScreen={handleNextEntireScreen}
					handleNextApplicationWindow={handleNextApplicationWindow}
					connectedDevice={connectedDevice}
				/>
			) : (
				<ConfirmStep
					device={connectedDevice}
					onConfirm={handleConfirmShare}
					onBack={handleBack}
				/>
			)}
		</div>
	);
}
