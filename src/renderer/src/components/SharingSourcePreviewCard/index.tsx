import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import Icon from '@renderer/ui/Icon';

interface SharingSourcePreviewCardProps {
	sharingSourceID: string | undefined;
	onClickCard?: () => void;
	isChangeAppearanceOnHover?: boolean;
	isLive?: boolean;
	variant?: 'grid' | 'preview';
}

const SharingSourcePreviewCard: React.FC<SharingSourcePreviewCardProps> = ({
	isChangeAppearanceOnHover = false,
	onClickCard,
	sharingSourceID,
	isLive = false,
	variant,
}) => {
	const [sourceImage, setSourceImage] = useState('');
	const [sourceName, setSourceName] = useState('');
	const [appIconSourceImage, setAppIconSourceImage] = useState('');
	const { t } = useTranslation();
	const rootRef = useRef<HTMLDivElement | null>(null);
	const [isVisible, setIsVisible] = useState(false);

	const effectiveVariant =
		variant ?? (isChangeAppearanceOnHover || onClickCard ? 'grid' : 'preview');

	useEffect(() => {
		const el = rootRef.current;
		if (!el) return;
		if (typeof IntersectionObserver === 'undefined') {
			setIsVisible(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						setIsVisible(true);
					}
				}
			},
			{ root: null, threshold: 0.05 },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (!isVisible || !sharingSourceID) return;
		let cancelled = false;
		const timer = setTimeout(async () => {
			try {
				const sources = await window.electron.ipcRenderer.invoke(
					IpcEvents.GetDesktopCapturerServiceSourcesByIds,
					[sharingSourceID],
				);
				if (cancelled) return;
				const data = sources?.[sharingSourceID];
				if (data) {
					setSourceImage((data.source.thumbnail as unknown as string) || '');
					setAppIconSourceImage(
						data.source.appIcon != null
							? (data.source.appIcon as unknown as string) || ''
							: '',
					);
					setSourceName(data.source.name || t('failed-to-get-source-name'));
				}
			} catch (err) {
				console.error('Failed to load sharing source thumbnail:', err);
			}
		}, 120);

		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [isVisible, sharingSourceID, t]);

	if (effectiveVariant === 'grid') {
		return (
			<div ref={rootRef}>
				<button
					type="button"
					className="dk-source-card preview-share-thumb-container"
					style={{ width: '100%' }}
					onClick={onClickCard}
				>
					<span className="dk-source-card__preview">
						<span
							className={`dk-live-preview${sourceImage ? ' has-frame' : ''}`}
						>
							{sourceImage ? (
								<img
									src={sourceImage}
									alt={sourceName}
									className="dk-live-preview__frame"
								/>
							) : null}
							<span className="dk-live-preview__placeholder">
								<span className="dk-spinner" />
							</span>
						</span>
						{appIconSourceImage ? (
							<span className="dk-source-card__app">
								<span className="dk-app-icon">
									<img src={appIconSourceImage} alt="" />
								</span>
							</span>
						) : null}
					</span>
					<span className="dk-source-card__text">
						<span className="dk-source-card__name" title={sourceName}>
							{sourceName || t('waiting-for-connection')}
						</span>
					</span>
				</button>
			</div>
		);
	}

	return (
		<div
			ref={rootRef}
			className="preview-share-thumb-container"
			style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
		>
			<div className="ce-source-preview-frame">
				{sourceImage ? (
					<img src={sourceImage} alt={sourceName} />
				) : (
					<div
						style={{
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							gap: '8px',
							color: 'var(--text-3)',
						}}
					>
						<Icon name="device-desktop" size={32} />
						<span className="dk-spinner" />
					</div>
				)}
				{isLive ? (
					<span className="ce-source-preview-badge is-live">
						<i />
						{t('sharing-screen')}
					</span>
				) : sourceName ? (
					<span className="ce-source-preview-badge">{sourceName}</span>
				) : null}
				{appIconSourceImage ? (
					<span className="ce-source-preview-app">
						<img src={appIconSourceImage} alt="" />
					</span>
				) : null}
			</div>
			{isLive && sourceName ? (
				<span
					style={{
						fontSize: 'var(--fs-caption)',
						color: 'var(--text-2)',
						overflow: 'hidden',
						textOverflow: 'ellipsis',
						whiteSpace: 'nowrap',
					}}
					title={sourceName}
				>
					{sourceName}
				</span>
			) : null}
		</div>
	);
};

export default SharingSourcePreviewCard;
