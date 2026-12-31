import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChooseAppOrScreenOverlay from './StepsOfStepper/ChooseAppOrScreenOverlay/ChooseAppOrScreenOverlay';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import type { Device } from '../../../common/Device';
import Icon from '@renderer/ui/Icon';

interface ShareAppOrScreenControlGroupProps {
	handleNextEntireScreen: () => void;
	handleNextApplicationWindow: () => void;
	connectedDevice?: Device | null;
}

export default function ShareAppOrScreenControlGroup({
	handleNextEntireScreen,
	handleNextApplicationWindow,
	connectedDevice,
}: ShareAppOrScreenControlGroupProps): React.ReactElement {
	const { t } = useTranslation();

	const [isChooseAppOrScreenOverlayOpen, setChooseAppOrScreenOverlayOpen] =
		useState(false);
	const [isEntireScreenToShareChosen, setEntireScreenToShareChosen] =
		useState(false);
	const [isWaylandSession, setIsWaylandSession] = useState(false);

	useEffect(() => {
		let cancelled = false;

		window.electron.ipcRenderer
			.invoke(IpcEvents.GetIsLinuxWaylandSession)
			.then((value: boolean) => {
				if (!cancelled) {
					setIsWaylandSession(Boolean(value));
				}
			})
			.catch((error: unknown) => {
				console.error('failed to detect session environment', error);
			});

		return () => {
			cancelled = true;
		};
	}, []);

	const handleCloseChooseAppOrScreenOverlay = useCallback(() => {
		setChooseAppOrScreenOverlayOpen(false);
	}, []);

	const handleWaylandShare = useCallback(
		async (mode: 'screen' | 'window') => {
			try {
				const sourceId: string | null =
					await window.electron.ipcRenderer.invoke(
						IpcEvents.RequestDesktopCapturerPortalSource,
						{ mode },
					);
				if (!sourceId) {
					return;
				}
				await window.electron.ipcRenderer.invoke(
					IpcEvents.SetDesktopCapturerSourceId,
					sourceId,
				);
				if (mode === 'screen') {
					handleNextEntireScreen();
				} else {
					handleNextApplicationWindow();
				}
			} catch (error) {
				console.error(
					'failed to acquire desktop capture source via portal',
					error,
				);
			}
		},
		[handleNextApplicationWindow, handleNextEntireScreen],
	);

	const handleChooseEntireScreenOverlayOpen = useCallback(() => {
		if (isWaylandSession) {
			void handleWaylandShare('screen');
			return;
		}
		setEntireScreenToShareChosen(true);
		setChooseAppOrScreenOverlayOpen(true);
	}, [handleWaylandShare, isWaylandSession]);

	const handleChooseAppOverlayOpen = useCallback(() => {
		if (isWaylandSession) {
			void handleWaylandShare('window');
			return;
		}
		setEntireScreenToShareChosen(false);
		setChooseAppOrScreenOverlayOpen(true);
	}, [handleWaylandShare, isWaylandSession]);

	if (isChooseAppOrScreenOverlayOpen) {
		return (
			<ChooseAppOrScreenOverlay
				isEntireScreenToShareChosen={isEntireScreenToShareChosen}
				isChooseAppOrScreenOverlayOpen={isChooseAppOrScreenOverlayOpen}
				handleClose={handleCloseChooseAppOrScreenOverlay}
				handleNextEntireScreen={handleNextEntireScreen}
				handleNextApplicationWindow={handleNextApplicationWindow}
				isWaylandSession={isWaylandSession}
			/>
		);
	}

	const deviceSummary = connectedDevice
		? [
				[connectedDevice.deviceBrowser, connectedDevice.deviceOS]
					.filter(Boolean)
					.join(' · '),
				connectedDevice.deviceIP,
			]
				.filter(Boolean)
				.join(' · ')
		: '';

	return (
		<section className="ce-picker-panel" id="secure-select" data-coach="pick">
			<div className="picker-kinds">
				<div>
					<h2 className="picker-heading">
						{t('choose-entire-screen-or-app-window-you-want-to-share')}
					</h2>
					{deviceSummary ? (
						<p className="picker-subtitle" translate="no">
							<bdi>{deviceSummary}</bdi>
						</p>
					) : null}
				</div>

				<div id="share-screen-or-app-btn-group" className="dk-source-kinds">
					<button
						type="button"
						className="dk-source-kind dk-source-kind--screen"
						onClick={handleChooseEntireScreenOverlayOpen}
					>
						<span className="dk-source-kind__preview" aria-hidden="true">
							<span className="dk-source-kind__art">
								<i />
								<i />
							</span>
						</span>
						<span className="dk-source-kind__row">
							<span className="dk-source-kind__icon" aria-hidden="true">
								<Icon name="device-desktop" size={22} />
							</span>
							<span className="dk-source-kind__text">
								<span className="dk-source-kind__title">
									{t('entire-screen')}
								</span>
								<span className="dk-source-kind__sub">
									{t('select-entire-screen-to-share')}
								</span>
							</span>
							<span className="dk-source-kind__go" aria-hidden="true">
								<Icon name="chevron-right" size={20} />
							</span>
						</span>
					</button>

					<span className="picker-or" aria-hidden="true">
						{t('or')}
					</span>

					<button
						type="button"
						className="dk-source-kind dk-source-kind--window"
						onClick={handleChooseAppOverlayOpen}
					>
						<span className="dk-source-kind__preview" aria-hidden="true">
							<span className="dk-source-kind__art">
								<i />
								<i />
							</span>
						</span>
						<span className="dk-source-kind__row">
							<span className="dk-source-kind__icon" aria-hidden="true">
								<Icon name="app-window" size={22} />
							</span>
							<span className="dk-source-kind__text">
								<span className="dk-source-kind__title">
									{t('application-window')}
								</span>
								<span className="dk-source-kind__sub">
									{t('select-app-window-to-share')}
								</span>
							</span>
							<span className="dk-source-kind__go" aria-hidden="true">
								<Icon name="chevron-right" size={20} />
							</span>
						</span>
					</button>
				</div>
			</div>
		</section>
	);
}
