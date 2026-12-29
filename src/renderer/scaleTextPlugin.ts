// Scales CSS pixel text sizes by --text-scale (body/controls) and --text-scale-title (headings > 20px).
// Adapted from DesktopUI/scale-text.mjs so changing Settings > Appearance > Text size scales
// every font-size, line-height, and --fs-* token across the entire app while leaving uppercase PX fixed.

const TITLE_FROM = 20;
const TITLE_LINE_FROM = 27;

const scaled = (value: string, titleThreshold = TITLE_FROM): string => {
	const numeric = Number(value);
	if (!numeric) return `${value}px`;
	const varName =
		numeric > titleThreshold ? '--text-scale-title' : '--text-scale';
	return `calc(${value}px * var(${varName}, 1))`;
};

export function scaleTextCss(css: string): string {
	return css.replace(
		/(?<![\w-])(font-size|line-height|font|--fs-[\w-]+)(\s*:\s*)([^;{}]+)/g,
		(whole, property: string, colon: string, value: string) => {
			if (value.includes('--text-scale')) return whole;
			if (property === 'font') {
				return (
					property +
					colon +
					value.replace(
						/(?<![\w.(-])([\d.]+)px(?:(\s*\/\s*)([\d.]+)px)?/,
						(
							_size: string,
							sizeNum: string,
							slash?: string,
							lineNum?: string,
						) =>
							scaled(sizeNum) +
							(slash && lineNum
								? slash + scaled(lineNum, TITLE_LINE_FROM)
								: ''),
					)
				);
			}
			const plain = value.match(/^([\d.]+)px(\s*!important\s*)?$/);
			if (plain) {
				return (
					property +
					colon +
					scaled(
						plain[1],
						property === 'line-height' ? TITLE_LINE_FROM : TITLE_FROM,
					) +
					(plain[2] ?? '')
				);
			}
			const fluid = value.match(/^((?:clamp|min|max)\(.*\))(\s*!important\s*)?$/s);
			if (fluid && !fluid[1].includes('var(')) {
				return `${property}${colon}calc(${fluid[1]} * var(--text-scale-title, 1))${fluid[2] ?? ''}`;
			}
			return whole;
		},
	);
}

export function scaleTextPlugin() {
	return {
		name: 'deskreen-scale-text',
		enforce: 'pre' as const,
		transform(code: string, id: string) {
			if (/\.css(\?|$)/.test(id) && !id.includes('node_modules')) {
				return { code: scaleTextCss(code), map: null };
			}
			return null;
		},
	};
}
