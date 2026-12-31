import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	getHighlightCss,
	HIGHLIGHT_LIMITS,
	type CursorHighlightSettings,
	type HostSettings,
	type NetworkInterfaceInfo,
} from '../../../common/hostSettings';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import {
	LockedRow,
	SettingRow,
	SwitchRow,
} from '@renderer/components/Settings/SettingRow';
import { useHostSettings } from '@renderer/hooks/useHostSettings';
import { MACOS_SCREEN_RECORDING_SETTINGS_URL } from '@renderer/components/ScreenRecordingPermissionModal';
import Icon from '@renderer/ui/Icon';
import { showToast } from '@renderer/ui/toastStore';

const Panel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
	<div className="ce-settings-panel">
		<div className="dk-card dk-card--flush ce-rows">{children}</div>
	</div>
);

export const VideoSettings: React.FC = () => {
	const { t } = useTranslation();
	return (
		<Panel>
			<SettingRow
				icon="video"
				title={t('stream-codec-auto')}
				text={t('ce-quality-auto-text')}
			>
				<span className="dk-pill dk-pill--ok">
					<span className="dk-pill__dot" />
					{t('enabled')}
				</span>
			</SettingRow>
			<LockedRow
				icon="maximize"
				title={t('stream-resolution')}
				text={t('edition-b-resolution')}
				value="4K · 8K"
			/>
			<LockedRow
				icon="player-play"
				title={t('stream-codec')}
				text={t('vq-hint-codec-auto')}
				value="H.264 · HEVC · AV1"
			/>
			<LockedRow
				icon="refresh"
				title={t('stream-framerate')}
				text={t('vq-hint-framerate')}
				value="60 · 120"
			/>
			<LockedRow
				icon="wifi"
				title={t('stream-bitrate')}
				text={t('vq-hint-bitrate')}
			/>
		</Panel>
	);
};

export const DisplaySettings: React.FC = () => {
	const { t } = useTranslation();
	return (
		<Panel>
			<LockedRow
				icon="device-desktop-plus"
				title={t('ce-nav-virtual-displays')}
				text={t('edition-benefit-displays')}
				hasSwitch
			/>
			<LockedRow
				icon="maximize"
				title={t('vd-resolution')}
				text={t('vn-fit-hint')}
				value="1920 × 1080"
			/>
			<LockedRow
				icon="refresh"
				title={t('vd-hz')}
				text={t('vq-hint-framerate')}
				value="60 Hz"
			/>
			<LockedRow
				icon="arrows-right-left"
				title={t('vd-position')}
				text={t('vn-position-hint')}
				value={t('vd-right')}
			/>
			<LockedRow
				icon="palette"
				title={t('vn-hdr')}
				text={t('vn-hdr-hint')}
				hasSwitch
			/>
		</Panel>
	);
};

export const NotificationSettings: React.FC = () => {
	const { t } = useTranslation();
	const { settings, change, abilities } = useHostSettings();
	const canNotify = abilities?.canNotify !== false;
	const isOn = settings.isNotifying && canNotify;
	const kinds: {
		key: 'isNotifyingAsk' | 'isNotifyingWatch' | 'isNotifyingUpdate';
		title: string;
		text?: string;
	}[] = [
		{
			key: 'isNotifyingAsk',
			title: t('ce-notify-ask'),
			text: t('ce-notify-ask-text'),
		},
		{ key: 'isNotifyingWatch', title: t('ce-notify-watch') },
		{ key: 'isNotifyingUpdate', title: t('update-available') },
	];
	return (
		<Panel>
			<SwitchRow
				icon="bell"
				title={t('enable-system-notifications')}
				text={canNotify ? t('ce-notify-text') : t('desktop-permission-unsupported')}
				isOn={isOn}
				isDisabled={!canNotify}
				onChange={(isNotifying) => change({ isNotifying })}
			/>
			{kinds.map(({ key, title, text }) => (
				<SwitchRow
					key={key}
					title={title}
					text={text}
					isOn={isOn && settings[key]}
					isDisabled={!isOn}
					onChange={(value) => change({ [key]: value })}
				/>
			))}
		</Panel>
	);
};

export const NetworkSettings: React.FC = () => {
	const { t } = useTranslation();
	const { settings, change } = useHostSettings();
	const [adapters, setAdapters] = useState<NetworkInterfaceInfo[]>([]);
	const [address, setAddress] = useState('');
	const chosen = settings.networkInterface;

	const refresh = useCallback(async (): Promise<void> => {
		const { ipcRenderer } = window.electron;
		const [found, ip, port] = await Promise.all([
			ipcRenderer.invoke(IpcEvents.GetNetworkInterfaces),
			ipcRenderer.invoke('get-local-lan-ip'),
			ipcRenderer.invoke(IpcEvents.GetPort),
		]);
		setAdapters(Array.isArray(found) ? found : []);
		setAddress(ip ? `${ip}:${port}` : '');
	}, []);

	useEffect(() => {
		refresh().catch((error) =>
			console.error('Failed to read network adapters:', error),
		);
	}, [refresh, chosen]);

	const isMissing =
		chosen !== '' && !adapters.some((adapter) => adapter.name === chosen);

	return (
		<Panel>
			<SettingRow
				icon="network"
				title={t('default-network-interface')}
				text={address || t('label-no-address')}
				id="settings-network-label"
			>
				<div className="ce-row-actions">
					<select
						className="ce-select"
						aria-labelledby="settings-network-label"
						value={chosen}
						onChange={(event) =>
							change({ networkInterface: event.target.value })
						}
					>
						<option value="">{t('auto-detect-network-interface')}</option>
						{isMissing ? <option value={chosen}>{chosen}</option> : null}
						{adapters.map(({ name, address: ip }) => (
							<option key={`${name}-${ip}`} value={name}>
								{`${name} · ${ip}`}
							</option>
						))}
					</select>
					<button
						type="button"
						className="dk-button dk-button--secondary dk-button--sm"
						disabled={address === ''}
						onClick={() => {
							void window.electron.ipcRenderer.invoke(
								IpcEvents.WriteTextToClipboard,
								`http://${address}`,
							);
							showToast(t('ce-address-copied'), 'ok', 2600);
						}}
					>
						<Icon name="copy" size={16} />
						<span>{t('copy')}</span>
					</button>
				</div>
			</SettingRow>
			<SettingRow
				title={t('label-refresh-interfaces')}
				text={t('desktop-network-advanced-hint')}
			>
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					onClick={() => {
						void refresh();
					}}
				>
					<Icon name="refresh" size={16} />
					<span>{t('label-refresh-interfaces')}</span>
				</button>
			</SettingRow>
			<LockedRow
				icon="shield-check"
				title={t('vpn-access')}
				text={t('edition-benefit-vpn')}
				hasSwitch
			/>
			<LockedRow
				icon="settings"
				title={t('label-application-port')}
				text={t('edition-benefit-port')}
				value={address.split(':')[1]}
			/>
			<LockedRow
				icon="world"
				title={t('desktop-bonjour-enabled')}
				text={t('edition-benefit-bonjour')}
				hasSwitch
			/>
		</Panel>
	);
};

const toStyle = (css: string): React.CSSProperties =>
	Object.fromEntries(
		css.split(';').map((rule) => {
			const at = rule.indexOf(':');
			return [
				rule
					.slice(0, at)
					.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase()),
				rule.slice(at + 1),
			];
		}),
	);

const HIGHLIGHT_COLORS = [
	'#FFD60A',
	'#38D6F0',
	'#6F8FF2',
	'#A855F7',
	'#4DE38A',
	'#FF5A5F',
	'#FFFFFF',
];

export const HighlightSettings: React.FC = () => {
	const { t } = useTranslation();
	const { settings, change, abilities } = useHostSettings();
	const look = settings.cursorHighlight;
	const canHighlight = abilities?.canHighlightCursor !== false;
	const set = (next: Partial<CursorHighlightSettings>): void =>
		change({ cursorHighlight: { ...look, ...next } });

	const choice = <K extends 'style' | 'shape'>(
		key: K,
		options: { value: CursorHighlightSettings[K]; label: string }[],
	): React.ReactElement => (
		<SettingRow
			title={t(`desktop-cursor-highlight-${key}`)}
			id={`highlight-${key}`}
		>
			<div
				className="dk-segmented dk-segmented--sm"
				role="radiogroup"
				aria-labelledby={`highlight-${key}`}
			>
				{options.map(({ value, label }) => (
					<button
						key={value}
						type="button"
						role="radio"
						className="dk-segmented__option"
						aria-checked={look[key] === value}
						onClick={() => set({ [key]: value })}
					>
						{label}
					</button>
				))}
			</div>
		</SettingRow>
	);

	const slider = (
		key: keyof typeof HIGHLIGHT_LIMITS,
		unit: string,
	): React.ReactElement => {
		const { min, max, step } = HIGHLIGHT_LIMITS[key];
		const fill = ((look[key] - min) / (max - min)) * 100;
		return (
			<SettingRow
				title={t(`desktop-cursor-highlight-${key}`)}
				id={`highlight-${key}`}
			>
				<div className="dk-slider ce-highlight__slider">
					<input
						type="range"
						className="dk-slider__input"
						aria-labelledby={`highlight-${key}`}
						min={min}
						max={max}
						step={step}
						value={look[key]}
						aria-valuetext={`${look[key]}${unit}`}
						style={{ ['--fill' as string]: `${fill}%` }}
						onChange={(event) => set({ [key]: Number(event.target.value) })}
					/>
					<output className="dk-slider__value dk-num">
						{`${look[key]}${unit}`}
					</output>
				</div>
			</SettingRow>
		);
	};

	return (
		<Panel>
			<SwitchRow
				icon="pointer"
				title={t('desktop-cursor-highlight-enabled')}
				text={t(canHighlight ? 'ce-highlight-text' : 'ce-highlight-wayland')}
				isOn={look.isOn && canHighlight}
				isDisabled={!canHighlight}
				onChange={(isOn) => set({ isOn })}
			/>
			<div className="ce-highlight" aria-hidden="true">
				<span className="ce-highlight__half" data-side="dark">
					<i />
					<i />
					<i />
				</span>
				<span className="ce-highlight__half" data-side="light">
					<i />
					<i />
					<i />
				</span>
				<span className="ce-highlight__spot">
					<span
						className="ce-highlight__look"
						style={toStyle(getHighlightCss(look))}
					/>
					<svg viewBox="0 0 24 24" width="24" height="24">
						<path
							d="M5 3l5.6 16.2 2.3-6.3 6.3-2.3z"
							fill="#111"
							stroke="#fff"
							strokeWidth="1.4"
							strokeLinejoin="round"
						/>
					</svg>
				</span>
			</div>
			{choice('style', [
				{ value: 'ring', label: t('desktop-cursor-highlight-style-ring') },
				{ value: 'halo', label: t('desktop-cursor-highlight-style-halo') },
				{ value: 'beacon', label: t('desktop-cursor-highlight-style-beacon') },
			])}
			{choice('shape', [
				{ value: 'circle', label: t('desktop-cursor-highlight-shape-circle') },
				{
					value: 'squircle',
					label: t('desktop-cursor-highlight-shape-squircle'),
				},
			])}
			<SettingRow
				title={t('desktop-cursor-highlight-color')}
				id="highlight-color"
			>
				<div
					className="dk-swatches"
					role="radiogroup"
					aria-labelledby="highlight-color"
				>
					{HIGHLIGHT_COLORS.map((color) => (
						<label className="dk-swatch" key={color}>
							<input
								type="radio"
								name="highlight-color"
								value={color}
								aria-label={color}
								checked={look.color.toUpperCase() === color}
								onChange={() => set({ color })}
							/>
							<span
								className="dk-swatch__chip"
								style={{ ['--swatch' as string]: color }}
							/>
						</label>
					))}
				</div>
			</SettingRow>
			{slider('size', ' px')}
			{slider('thickness', ' px')}
			{slider('opacity', '%')}
			<SwitchRow
				title={t('desktop-cursor-highlight-contrast')}
				isOn={look.hasContrastEdge}
				onChange={(hasContrastEdge) => set({ hasContrastEdge })}
			/>
		</Panel>
	);
};

const Allowed: React.FC<{ isAllowed: boolean }> = ({ isAllowed }) => {
	const { t } = useTranslation();
	return (
		<span className={`dk-pill dk-pill--${isAllowed ? 'ok' : 'warn'}`}>
			<span className="dk-pill__dot" />
			{t(isAllowed ? 'desktop-permission-granted' : 'desktop-permission-blocked')}
		</span>
	);
};

export const PermissionSettings: React.FC = () => {
	const { t } = useTranslation();
	const { abilities } = useHostSettings();
	const isMac = abilities?.platform === 'darwin';
	return (
		<Panel>
			<SettingRow
				icon="device-desktop"
				title={t('desktop-permission-screen-capture')}
				text={t('desktop-permission-screen-capture-help')}
			>
				<div className="ce-row-actions">
					<Allowed isAllowed={abilities?.screenAccess === 'granted'} />
					{isMac ? (
						<button
							type="button"
							className="dk-button dk-button--secondary dk-button--sm"
							onClick={() =>
								void window.electron.ipcRenderer.invoke(
									IpcEvents.OpenExternalLink,
									MACOS_SCREEN_RECORDING_SETTINGS_URL,
								)
							}
						>
							<Icon name="external-link" size={15} />
							<span>{t('screen-recording-permission-open-settings')}</span>
						</button>
					) : null}
				</div>
			</SettingRow>
			<SettingRow
				icon="bell"
				title={t('desktop-permission-notifications')}
				text={t('desktop-permission-notifications-help')}
			>
				<Allowed isAllowed={abilities?.canNotify !== false} />
			</SettingRow>
			<SettingRow
				icon="wifi"
				title={t('no-connection-3-title')}
				text={t('no-connection-3-text')}
			/>
			<LockedRow
				icon="pointer"
				title={t('desktop-permission-input')}
				text={t('edition-benefit-control')}
			/>
		</Panel>
	);
};

/** the switches of the General page that the main process keeps */
export const ComputerCard: React.FC = () => {
	const { t } = useTranslation();
	const { settings, change } = useHostSettings();
	const set = (next: Partial<HostSettings>): void => change(next);
	return (
		<div className="dk-card dk-card--flush ce-rows">
			<SwitchRow
				icon="mug"
				title={t('desktop-prevent-sleep')}
				text={t('ce-prevent-sleep-text')}
				isOn={settings.isKeepingAwake}
				onChange={(isKeepingAwake) => set({ isKeepingAwake })}
			/>
			<LockedRow
				icon="rocket"
				title={t('autostart-on-login')}
				text={t('edition-benefit-autostart')}
				hasSwitch
			/>
			<LockedRow
				icon="terminal-2"
				title={t('edition-row-cli')}
				text={t('ce-cli-text')}
			/>
			<SettingRow
				icon="file-text"
				title={t('application-logs')}
				text={t('general-logs-hint')}
			>
				<button
					type="button"
					className="dk-button dk-button--secondary dk-button--sm"
					onClick={() =>
						void window.electron.ipcRenderer.invoke(IpcEvents.OpenLogFolder)
					}
				>
					<Icon name="folder-open" size={16} />
					<span>{t('logs-open-folder')}</span>
				</button>
			</SettingRow>
		</div>
	);
};
