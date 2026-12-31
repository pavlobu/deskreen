/**
 * Browsers whose picture may stutter, lose quality or stay black in the Community Edition.
 * The host knows a device only by the words that the viewer sends (`Safari 15.6`, `iOS 15.8`),
 * so both sides ask here with the same words.
 */

const OLDEST_GOOD_BROWSER: [name: RegExp, version: number][] = [
	// apple's decoder paints black frames up to 17, see isLegacyIOSOrIPadOS in the viewer
	[/safari/i, 18],
	[/samsung/i, 14],
	[/firefox/i, 85],
	[/opera/i, 74],
	[/^edge/i, 88],
	[/chrom|webview|silk|yandex|miui/i, 88],
];

const ALWAYS_OLD = /^(ie|iemobile|internet explorer|android browser|uc ?browser|konqueror)\b/i;

const majorOf = (words: string): number | null => {
	const match = words.match(/(\d+)(?:[._]\d+)*\s*$/);
	return match ? Number.parseInt(match[1], 10) : null;
};

export function isLegacyBrowser(browser = '', os = ''): boolean {
	const name = browser.trim();
	const system = os.trim();

	// every browser on an iphone or ipad draws with the engine of its system
	if (/^(ios|ipados)\b/i.test(system)) {
		const version = majorOf(system);
		return version !== null && version <= 17;
	}
	if (ALWAYS_OLD.test(name)) return true;
	if (/^android\b/i.test(system)) {
		const version = majorOf(system);
		if (version !== null && version <= 8) return true;
	}
	const version = majorOf(name);
	if (version === null) return false;
	const rule = OLDEST_GOOD_BROWSER.find(([pattern]) => pattern.test(name));
	return rule !== undefined && version < rule[1];
}
