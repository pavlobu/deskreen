import type React from 'react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import IntermediateStep from '@renderer/components/StepsOfStepper/IntermediateStep';
import type { Device } from '../../../common/Device';
import { showMessageFromNewToaster } from '@renderer/utils/showMessageFromNewToaster';
import Icon from '@renderer/ui/Icon';

interface DeskreenStepperProps {
	activeStep: number;
	setActiveStep: React.Dispatch<React.SetStateAction<number>>;
	isUserAllowedConnection: boolean;
	setIsUserAllowedConnection: (isAllowed: boolean) => void;
	pendingConnectionDevice: Device | null;
	setPendingConnectionDevice: (device: Device | null) => void;
	handleReset: () => void;
	onOpenConnectedDevices: () => void;
	/** the source kept for new devices was taken, nobody had to choose one */
	isSourceSkipped: boolean;
	onOpenNetworking: () => void;
}

const DeskreenStepper: React.FC<DeskreenStepperProps> = ({
	activeStep,
	setActiveStep,
	isUserAllowedConnection,
	setIsUserAllowedConnection,
	pendingConnectionDevice,
	setPendingConnectionDevice,
	handleReset,
	onOpenConnectedDevices,
	isSourceSkipped,
	onOpenNetworking,
}) => {
	const { t } = useTranslation();
	const [, setIsEntireScreenSelected] = useState(false);
	const [, setIsApplicationWindowSelected] = useState(false);

	const steps = [t('connect'), t('select'), t('confirm')];

	const handleNextEntireScreen = useCallback((): void => {
		setIsEntireScreenSelected(true);
		setIsApplicationWindowSelected(false);
		setActiveStep((prev) => prev + 1);
	}, [setActiveStep]);

	const handleNextApplicationWindow = useCallback((): void => {
		setIsEntireScreenSelected(false);
		setIsApplicationWindowSelected(true);
		setActiveStep((prev) => prev + 1);
	}, [setActiveStep]);

	const handleBack = useCallback((): void => {
		setActiveStep((prev) => Math.max(0, prev - 1));
	}, [setActiveStep]);

	const handleDisconnectPending = useCallback(async (): Promise<void> => {
		handleReset();
		await showMessageFromNewToaster(
			t(
				'device-is-successfully-disconnected-by-you-you-can-connect-a-new-device',
			),
		);
	}, [handleReset, t]);

	return (
		<div className="ce-share">
			<div className="ce-steps-bar">
				<ol className="dk-steps" aria-label="Sharing steps">
					{steps.map((label, idx) => {
						const isDone = idx < activeStep;
						const isCurrent = idx === activeStep;
						return (
							<li
								key={label}
								style={{
									display: 'inline-flex',
									alignItems: 'center',
									gap: '12px',
								}}
							>
								<div
									className={`dk-steps__step${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`}
								>
									<span className="dk-steps__num" aria-hidden="true">
										<span className="dk-steps__digit">{idx + 1}</span>
										<span className="dk-steps__done">
											<Icon name="check" size={14} />
										</span>
									</span>
									<span className="ce-step-label">
										{label}
										{idx === 1 && isSourceSkipped ? (
											<small>{t('ce-step-skipped')}</small>
										) : null}
									</span>
								</div>
								{idx < steps.length - 1 ? (
									<span
										className={`dk-steps__line${isDone ? ' is-done' : ''}`}
										aria-hidden="true"
									/>
								) : null}
							</li>
						);
					})}
				</ol>
			</div>

			{pendingConnectionDevice && isUserAllowedConnection ? (
				<div
					className="dk-card"
					style={{
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'space-between',
						gap: '12px',
						padding: '12px 18px',
						flexWrap: 'wrap',
					}}
				>
					<div
						style={{
							display: 'flex',
							alignItems: 'center',
							gap: '10px',
							minWidth: 0,
						}}
					>
						<span className="dk-pill dk-pill--ok">
							<span className="dk-pill__dot" />
							{t('connected')}
						</span>
						<span
							style={{
								fontSize: 'var(--fs-small)',
								fontWeight: 700,
								color: 'var(--text-strong)',
							}}
						>
							{pendingConnectionDevice.deviceType ||
								pendingConnectionDevice.deviceBrowser}
						</span>
						<span className="ce-ip-highlight">
							{pendingConnectionDevice.deviceIP}
						</span>
					</div>
					<button
						id="connected-device-info-stepper-button"
						type="button"
						className="dk-button dk-button--danger dk-button--sm"
						onClick={() => {
							void handleDisconnectPending();
						}}
					>
						<Icon name="plug-connected-x" size={16} />
						<span>{t('disconnect')}</span>
					</button>
				</div>
			) : null}

			<IntermediateStep
				activeStep={activeStep}
				handleBack={handleBack}
				handleNextEntireScreen={handleNextEntireScreen}
				handleNextApplicationWindow={handleNextApplicationWindow}
				resetPendingConnectionDevice={() => setPendingConnectionDevice(null)}
				resetUserAllowedConnection={() => setIsUserAllowedConnection(false)}
				connectedDevice={pendingConnectionDevice}
				handleReset={handleReset}
				onOpenConnectedDevices={onOpenConnectedDevices}
				onOpenNetworking={onOpenNetworking}
			/>
		</div>
	);
};

export default DeskreenStepper;
