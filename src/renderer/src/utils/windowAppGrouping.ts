/**
 * Groups Electron desktopCapturer window sources by application so the
 * Window Share picker can show Pro-style app filter chips with icons and counts.
 */

export interface WindowSourceSummary {
	id: string;
	name: string;
	thumbnail: string;
	appIcon: string;
	appName: string;
}

export interface WindowAppGroup {
	appName: string;
	appIcon: string;
	count: number;
}

const TITLE_SEPARATORS = [' — ', ' – ', ' - ', ' | '];

/**
 * Extracts a clean application name from a desktop window title.
 * Example: "HomePage.tsx - deskreen - Visual Studio Code" -> "Visual Studio Code".
 */
export function extractAppNameFromWindowTitle(title: string): string {
	const trimmed = (title || '').trim();
	if (!trimmed) return 'App';

	for (const sep of TITLE_SEPARATORS) {
		const idx = trimmed.lastIndexOf(sep);
		if (idx > 0 && idx + sep.length < trimmed.length) {
			const tail = trimmed.slice(idx + sep.length).trim();
			if (tail.length >= 2 && tail.length <= 42) {
				return tail;
			}
		}
	}

	return trimmed;
}

/**
 * Normalizes a list of window sources so windows sharing the exact same OS appIcon
 * coalesce under one canonical appName, then builds sorted app filter chips.
 */
export function groupWindowsByApp(
	rawSources: Array<{
		id: string;
		name: string;
		thumbnail: string;
		appIcon: string;
	}>,
): {
	windows: WindowSourceSummary[];
	apps: WindowAppGroup[];
} {
	const iconToAppName = new Map<string, string>();
	const candidateNamesByIcon = new Map<string, Map<string, number>>();

	// First pass: count extracted app names per identical OS appIcon
	for (const src of rawSources) {
		const candidate = extractAppNameFromWindowTitle(src.name);
		if (src.appIcon) {
			const counts = candidateNamesByIcon.get(src.appIcon) ?? new Map();
			counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
			candidateNamesByIcon.set(src.appIcon, counts);
		}
	}

	// Pick most frequent (or shortest) canonical name for each unique icon
	for (const [iconKey, counts] of candidateNamesByIcon.entries()) {
		let bestName = '';
		let bestScore = -1;
		for (const [name, freq] of counts.entries()) {
			if (
				freq > bestScore ||
				(freq === bestScore && name.length < bestName.length)
			) {
				bestName = name;
				bestScore = freq;
			}
		}
		if (bestName) {
			iconToAppName.set(iconKey, bestName);
		}
	}

	const appMap = new Map<string, WindowAppGroup>();
	const windows: WindowSourceSummary[] = rawSources.map((src) => {
		const appName =
			(src.appIcon && iconToAppName.get(src.appIcon)) ||
			extractAppNameFromWindowTitle(src.name);

		const existing = appMap.get(appName);
		if (existing) {
			existing.count += 1;
			if (!existing.appIcon && src.appIcon) {
				existing.appIcon = src.appIcon;
			}
		} else {
			appMap.set(appName, {
				appName,
				appIcon: src.appIcon,
				count: 1,
			});
		}

		return {
			...src,
			appName,
		};
	});

	const apps = Array.from(appMap.values()).sort(
		(a, b) => b.count - a.count || a.appName.localeCompare(b.appName),
	);

	return { windows, apps };
}
