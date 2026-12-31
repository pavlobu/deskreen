export type HighlightStyle = 'ring' | 'halo' | 'beacon';
export type HighlightShape = 'circle' | 'squircle';

export interface CursorHighlightSettings {
	isOn: boolean;
	style: HighlightStyle;
	shape: HighlightShape;
	color: string;
	size: number;
	thickness: number;
	opacity: number;
	hasContrastEdge: boolean;
}

/** what the main process keeps in its store for the settings pages */
export interface HostSettings {
	isNotifying: boolean;
	isNotifyingAsk: boolean;
	isNotifyingWatch: boolean;
	isNotifyingUpdate: boolean;
	isKeepingAwake: boolean;
	/** name of the adapter, empty for auto-detect */
	networkInterface: string;
	cursorHighlight: CursorHighlightSettings;
}

export interface NetworkInterfaceInfo {
	name: string;
	address: string;
	isVirtual: boolean;
}

export const DEFAULT_HOST_SETTINGS: HostSettings = {
	isNotifying: true,
	isNotifyingAsk: true,
	isNotifyingWatch: true,
	isNotifyingUpdate: true,
	isKeepingAwake: true,
	networkInterface: '',
	cursorHighlight: {
		isOn: false,
		style: 'ring',
		shape: 'circle',
		color: '#FFD60A',
		size: 72,
		thickness: 4,
		opacity: 90,
		hasContrastEdge: true,
	},
};

export const HIGHLIGHT_LIMITS = {
	size: { min: 40, max: 140, step: 4 },
	thickness: { min: 2, max: 12, step: 1 },
	opacity: { min: 20, max: 100, step: 5 },
} as const;

const isIn = <T extends string>(value: unknown, list: readonly T[]): value is T =>
	list.includes(value as T);

const inRange = (
	value: unknown,
	{ min, max }: { min: number; max: number },
	otherwise: number,
): number =>
	typeof value === 'number' && Number.isFinite(value)
		? Math.min(max, Math.max(min, value))
		: otherwise;

/** the file and the window can hold anything, what comes out here is always complete and valid */
export function toHostSettings(value: unknown): HostSettings {
	const base = DEFAULT_HOST_SETTINGS;
	const from = (typeof value === 'object' && value ? value : {}) as Partial<
		Record<keyof HostSettings, unknown>
	>;
	const flag = (key: keyof HostSettings): boolean =>
		typeof from[key] === 'boolean' ? (from[key] as boolean) : Boolean(base[key]);
	const look = (
		typeof from.cursorHighlight === 'object' && from.cursorHighlight
			? from.cursorHighlight
			: {}
	) as Partial<Record<keyof CursorHighlightSettings, unknown>>;
	const standard = base.cursorHighlight;
	return {
		isNotifying: flag('isNotifying'),
		isNotifyingAsk: flag('isNotifyingAsk'),
		isNotifyingWatch: flag('isNotifyingWatch'),
		isNotifyingUpdate: flag('isNotifyingUpdate'),
		isKeepingAwake: flag('isKeepingAwake'),
		networkInterface:
			typeof from.networkInterface === 'string' ? from.networkInterface : '',
		cursorHighlight: {
			isOn: look.isOn === true,
			style: isIn(look.style, ['ring', 'halo', 'beacon'] as const)
				? look.style
				: standard.style,
			shape: isIn(look.shape, ['circle', 'squircle'] as const)
				? look.shape
				: standard.shape,
			color:
				typeof look.color === 'string' && /^#[0-9a-f]{6}$/i.test(look.color)
					? look.color
					: standard.color,
			size: inRange(look.size, HIGHLIGHT_LIMITS.size, standard.size),
			thickness: inRange(
				look.thickness,
				HIGHLIGHT_LIMITS.thickness,
				standard.thickness,
			),
			opacity: inRange(
				look.opacity,
				HIGHLIGHT_LIMITS.opacity,
				standard.opacity,
			),
			hasContrastEdge: look.hasContrastEdge !== false,
		},
	};
}

/** the same picture in the overlay over the screen and in the preview of the settings page */
export function getHighlightCss(look: CursorHighlightSettings): string {
	const alpha = Math.round((look.opacity / 100) * 255)
		.toString(16)
		.padStart(2, '0');
	const soft = Math.round((look.opacity / 100) * 96)
		.toString(16)
		.padStart(2, '0');
	const css = [
		`width:${look.size}px`,
		`height:${look.size}px`,
		`border-radius:${look.shape === 'circle' ? '50%' : '30%'}`,
		'box-sizing:border-box',
	];
	if (look.style === 'halo') {
		css.push(`background:${look.color}${soft}`);
	} else {
		css.push(`border:${look.thickness}px solid ${look.color}${alpha}`);
	}
	if (look.style === 'beacon') {
		css.push(
			`background:radial-gradient(circle,${look.color}${alpha} 0 8%,${look.color}${soft} 9% 34%,transparent 35%)`,
		);
	}
	if (look.hasContrastEdge) {
		css.push(
			'box-shadow:0 0 0 1px rgba(0,0,0,.55),inset 0 0 0 1px rgba(0,0,0,.35)',
		);
	}
	return css.join(';');
}
