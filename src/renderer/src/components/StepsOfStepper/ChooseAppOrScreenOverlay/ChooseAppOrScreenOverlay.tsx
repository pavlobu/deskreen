import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IpcEvents } from '../../../../../common/IpcEvents.enum';
import Icon from '@renderer/ui/Icon';
import {
	groupWindowsByApp,
	type WindowSourceSummary,
} from '@renderer/utils/windowAppGrouping';

interface ChooseAppOrScreenOverlayProps {
	isEntireScreenToShareChosen: boolean;
	isChooseAppOrScreenOverlayOpen: boolean;
	handleNextEntireScreen: () => void;
	handleNextApplicationWindow: () => void;
	handleClose: () => void;
	isWaylandSession: boolean;
}

interface RawSourceRecord {
	source?: {
		thumbnail?: unknown;
		appIcon?: unknown;
		name?: string;
	};
}

export default function ChooseAppOrScreenOverlay({
	handleClose,
	isChooseAppOrScreenOverlayOpen,
	isEntireScreenToShareChosen,
	handleNextEntireScreen,
	handleNextApplicationWindow,
	isWaylandSession,
}: ChooseAppOrScreenOverlayProps): React.ReactElement | null {
	const { t } = useTranslation();

	const [sources, setSources] = useState<WindowSourceSummary[]>([]);
	const [isLoading, setIsLoading] = useState<boolean>(false);
	const [isSpinning, setIsSpinning] = useState<boolean>(false);
	const [selectedId, setSelectedId] = useState<string>('');
	const [appFilter, setAppFilter] = useState<string>('');
	const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
	const gridRef = useRef<HTMLDivElement | null>(null);

	const loadSources = useCallback(async (): Promise<WindowSourceSummary[]> => {
		if (isWaylandSession) {
			setSources([]);
			return [];
		}

		const ids: string[] = await window.electron.ipcRenderer.invoke(
			IpcEvents.GetDesktopSharingSourceIds,
			{
				isEntireScreenToShareChosen,
			},
		);
		const safeIds = Array.isArray(ids) ? ids : [];
		if (safeIds.length === 0) {
			setSources([]);
			return [];
		}

		const map = (await window.electron.ipcRenderer.invoke(
			IpcEvents.GetDesktopCapturerServiceSourcesByIds,
			safeIds,
		)) as Record<string, RawSourceRecord> | undefined;

		const rawList = safeIds.map((id) => {
			const record = map?.[id]?.source;
			return {
				id,
				name: record?.name || t('failed-to-get-source-name'),
				thumbnail: typeof record?.thumbnail === 'string' ? record.thumbnail : '',
				appIcon: typeof record?.appIcon === 'string' ? record.appIcon : '',
			};
		});

		const grouped = isEntireScreenToShareChosen
			? rawList.map((item) => ({ ...item, appName: '' }))
			: groupWindowsByApp(rawList).windows;

		setSources(grouped);
		return grouped;
	}, [isEntireScreenToShareChosen, isWaylandSession, t]);

	const handleRefresh = useCallback(async (): Promise<void> => {
		setIsSpinning(true);
		setIsLoading(true);
		try {
			await loadSources();
		} finally {
			setIsLoading(false);
			setTimeout(() => setIsSpinning(false), 650);
		}
	}, [loadSources]);

	useEffect(() => {
		if (!isChooseAppOrScreenOverlayOpen || isWaylandSession) {
			setIsLoading(false);
			setSources([]);
			setSelectedId('');
			setAppFilter('');
			return;
		}

		let cancelled = false;
		let attempts = 0;
		const maxAttempts = 8;
		const retryDelayMs = 400;
		let retryTimer: ReturnType<typeof setTimeout> | undefined;

		setIsLoading(true);
		setSelectedId('');
		setAppFilter('');

		const attemptLoad = async (): Promise<void> => {
			try {
				const loaded = await loadSources();
				if (cancelled) return;
				if (loaded.length > 0 || attempts >= maxAttempts) {
					setIsLoading(false);
					// Pre-select the first display in screen mode (matching Pro picker.js)
					if (isEntireScreenToShareChosen && loaded.length > 0) {
						setSelectedId(loaded[0].id);
					}
					return;
				}
				attempts += 1;
				retryTimer = setTimeout(() => {
					if (!cancelled) {
						void attemptLoad();
					}
				}, retryDelayMs);
			} catch (err) {
				console.error('Failed to load desktop sources:', err);
				if (!cancelled) setIsLoading(false);
			}
		};

		void attemptLoad();

		return () => {
			cancelled = true;
			if (retryTimer) clearTimeout(retryTimer);
			setIsLoading(false);
		};
	}, [
		isChooseAppOrScreenOverlayOpen,
		isEntireScreenToShareChosen,
		loadSources,
		isWaylandSession,
	]);

	// Escape returns to the Entire Screen / Application Window choices
	useEffect(() => {
		if (!isChooseAppOrScreenOverlayOpen) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && !isSubmitting) {
				event.preventDefault();
				handleClose();
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isChooseAppOrScreenOverlayOpen, handleClose, isSubmitting]);

	const appGroups = useMemo(() => {
		if (isEntireScreenToShareChosen) return [];
		return groupWindowsByApp(sources).apps;
	}, [isEntireScreenToShareChosen, sources]);

	const visibleSources = useMemo(() => {
		if (isEntireScreenToShareChosen || !appFilter) return sources;
		return sources.filter((src) => src.appName === appFilter);
	}, [isEntireScreenToShareChosen, appFilter, sources]);

	const selectedSource = useMemo(
		() => sources.find((src) => src.id === selectedId) ?? null,
		[sources, selectedId],
	);

	// Clear selection if current app filter hides it
	useEffect(() => {
		if (selectedSource && appFilter && selectedSource.appName !== appFilter) {
			setSelectedId('');
		}
	}, [appFilter, selectedSource]);

	const handleSubmitSelection = useCallback(
		async (sourceId: string): Promise<void> => {
			if (!sourceId || isSubmitting) return;
			setIsSubmitting(true);
			try {
				await window.electron.ipcRenderer.invoke(
					IpcEvents.SetDesktopCapturerSourceId,
					sourceId,
				);
				if (isEntireScreenToShareChosen) {
					handleNextEntireScreen();
				} else {
					handleNextApplicationWindow();
				}
				handleClose();
			} catch (err) {
				console.error('Failed to select desktop source:', err);
			} finally {
				setIsSubmitting(false);
			}
		},
		[
			handleClose,
			handleNextApplicationWindow,
			handleNextEntireScreen,
			isEntireScreenToShareChosen,
			isSubmitting,
		],
	);

	const handleSelectFilter = (nextFilter: string): void => {
		setAppFilter(nextFilter);
		if (gridRef.current) {
			gridRef.current.scrollTop = 0;
		}
	};

	if (!isChooseAppOrScreenOverlayOpen) return null;

	const countText = isEntireScreenToShareChosen
		? t('ce-picker-displays-count').replace(
				'{{count}}',
				String(sources.length),
			)
		: t('ce-picker-windows-count').replace(
				'{{count}}',
				appFilter
					? `${visibleSources.length} / ${sources.length}`
					: String(sources.length),
			);

	return (
		<section
			id="choose-app-or-screen-overlay-container"
			className="ce-picker-panel ce-picker-panel--grid choose-app-or-screen-dialog"
			data-kind={isEntireScreenToShareChosen ? 'display' : 'window'}
			aria-labelledby="choose-source-dialog-title"
		>
			<header className="ce-picker-topbar">
				<button
					type="button"
					className="dk-button dk-button--tertiary"
					onClick={handleClose}
					disabled={isSubmitting}
				>
					<Icon name="chevron-left" size={18} />
					<span>{t('go-back')}</span>
				</button>

				<button
					type="button"
					className="dk-button dk-button--tertiary ce-picker-close"
					aria-label={t('close')}
					title={t('close')}
					onClick={handleClose}
					disabled={isSubmitting}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<div className="picker-body">
				<div className="picker-grid">
					<div className="picker-grid__header">
						<div>
							<h2 id="choose-source-dialog-title" className="picker-heading">
								{isEntireScreenToShareChosen
									? t('select-entire-screen-to-share')
									: t('select-app-window-to-share')}
							</h2>
							{!isLoading && sources.length > 0 ? (
								<p className="picker-subtitle">{countText}</p>
							) : null}
						</div>

						<button
							type="button"
							className="dk-button dk-button--tertiary"
							onClick={() => {
								void handleRefresh();
							}}
							disabled={isLoading || isSubmitting}
							title={t('refresh')}
						>
							<Icon
								name="refresh"
								size={17}
								className={`dk-icon${isSpinning ? ' ce-picker-spin' : ''}`}
							/>
							<span>{t('refresh')}</span>
						</button>
					</div>

					{isEntireScreenToShareChosen ? (
						<div className="dk-banner dk-banner--info" role="note">
							<Icon name="info-circle" size={18} />
							<span className="dk-banner__text">
								{t('ce-entire-screen-notice')}
							</span>
						</div>
					) : null}

					{/* App filter chips in Window Share mode (matching Pro picker.js) */}
					{!isEntireScreenToShareChosen && !isLoading && sources.length > 0 ? (
						<div
							className="dk-chips dk-scroll"
							role="group"
							aria-label={t('application-window')}
						>
							<button
								type="button"
								className="dk-chip"
								aria-pressed={appFilter === ''}
								onClick={() => handleSelectFilter('')}
							>
								<span>{t('ce-picker-all')}</span>
								<span className="dk-chip__count dk-num">{sources.length}</span>
							</button>

							{appGroups.map((group) => (
								<button
									key={group.appName}
									type="button"
									className="dk-chip"
									aria-pressed={appFilter === group.appName}
									onClick={() => handleSelectFilter(group.appName)}
									translate="no"
								>
									<span
										className="dk-app-icon"
										style={{ ['--size' as string]: '20px' }}
										aria-hidden="true"
									>
										{group.appIcon ? (
											<img src={group.appIcon} alt="" />
										) : (
											group.appName.charAt(0).toUpperCase()
										)}
									</span>
									<span>{group.appName}</span>
									<span className="dk-chip__count dk-num">{group.count}</span>
								</button>
							))}
						</div>
					) : null}

					{isLoading ? (
						<div className="dk-empty" style={{ flex: 1, justifyContent: 'center' }}>
							<span className="dk-spinner" style={{ width: 32, height: 32 }} />
						</div>
					) : visibleSources.length === 0 ? (
						<div className="dk-empty" style={{ flex: 1, justifyContent: 'center' }}>
							<span className="dk-empty__icon" aria-hidden="true">
								<Icon
									name={
										isEntireScreenToShareChosen
											? 'device-desktop'
											: 'app-window'
									}
									size={26}
								/>
							</span>
							<p className="dk-empty__text">{t('ce-no-sources-found')}</p>
							<button
								type="button"
								className="dk-button dk-button--secondary"
								onClick={() => {
									void handleRefresh();
								}}
							>
								<Icon name="refresh" size={16} />
								<span>{t('refresh')}</span>
							</button>
						</div>
					) : (
						<div
							ref={gridRef}
							className="deskreen-picker__sources dk-scroll"
						>
							{visibleSources.map((src) => {
								const isSelected = selectedId === src.id;
								return (
									<button
										key={src.id}
										type="button"
										className={`dk-source-card deskreen-picker__card preview-share-thumb-container${!isEntireScreenToShareChosen ? ' dk-source-card--window' : ''}`}
										aria-pressed={isSelected}
										title={src.name}
										onClick={() => setSelectedId(src.id)}
										onDoubleClick={() => {
											void handleSubmitSelection(src.id);
										}}
									>
										<span className="dk-source-card__preview">
											<span
												className={`dk-live-preview${src.thumbnail ? ' has-frame' : ''}`}
											>
												{src.thumbnail ? (
													<img
														src={src.thumbnail}
														alt={src.name}
														className="dk-live-preview__frame"
													/>
												) : null}
												<span
													className="dk-live-preview__placeholder"
													aria-hidden="true"
												>
													<Icon
														name={
															isEntireScreenToShareChosen
																? 'device-desktop'
																: 'app-window'
														}
														size={32}
													/>
												</span>
											</span>

											{!isEntireScreenToShareChosen ? (
												<span className="dk-source-card__app" aria-hidden="true">
													<span
														className="dk-app-icon"
														style={{ ['--size' as string]: '28px' }}
													>
														{src.appIcon ? (
															<img src={src.appIcon} alt="" />
														) : (
															src.appName.charAt(0).toUpperCase()
														)}
													</span>
												</span>
											) : null}

											<span
												className="dk-source-card__check"
												aria-hidden="true"
											>
												<Icon name="check" size={16} />
											</span>
										</span>

										<span className="dk-source-card__text">
											<span className="dk-source-card__name" translate="no">
												{src.name}
											</span>
											{!isEntireScreenToShareChosen && src.appName ? (
												<span className="dk-source-card__meta" translate="no">
													<span>{src.appName}</span>
												</span>
											) : null}
										</span>
									</button>
								);
							})}
						</div>
					)}

					<footer>
						{!isEntireScreenToShareChosen ? (
							<span className="picker-summary" role="status">
								{selectedSource ? (
									<>
										{`${t('ce-picker-selected')}: `}
										<bdi translate="no">{selectedSource.name}</bdi>
									</>
								) : (
									t('ce-picker-select-window-prompt')
								)}
							</span>
						) : null}

						<button
							type="button"
							className={`dk-button dk-button--primary deskreen-picker__share${isSubmitting ? ' is-busy' : ''}`}
							disabled={!selectedSource || isLoading || isSubmitting}
							onClick={() => {
								if (selectedSource) {
									void handleSubmitSelection(selectedSource.id);
								}
							}}
						>
							<Icon name="check" size={18} />
							<span>
								{selectedSource && isEntireScreenToShareChosen
									? `${t('select')}: ${selectedSource.name}`
									: t('select')}
							</span>
						</button>
					</footer>
				</div>
			</div>
		</section>
	);
}
