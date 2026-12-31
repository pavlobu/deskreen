// Writes src/shared/openSource.json: the names of all open source projects inside Deskreen CE, for Settings > About.
//   node scripts/open-source.mjs [LICENSES.chromium.html]
// Run it after a change of packages. It needs the installed packages here and in src/client-viewer. The page with the
// licenses of Chromium comes with Electron. Names of what the window and the viewer use come from their built files.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const chromiumPage =
	process.argv[2] ??
	join(root, 'node_modules/electron/dist/LICENSES.chromium.html');

async function insideBuild(folder, options) {
	const from = createRequire(join(folder, 'package.json'));
	const load = async (name) => import(pathToFileURL(from.resolve(name)).href);
	const { build } = await load('vite');
	const names = new Set();
	const listen = {
		name: 'names-of-packages',
		generateBundle(_, files) {
			for (const file of Object.values(files)) {
				for (const [id, part] of Object.entries(file.modules ?? {})) {
					const name = id
						.replaceAll('\\', '/')
						.match(/.*\/node_modules\/((?:@[^/]+\/)?[^/?]+)/)?.[1];
					if (name && part.renderedLength > 0) names.add(name);
				}
			}
		},
	};
	const { plugins = [], ...rest } = await options(load);
	await build({
		...rest,
		logLevel: 'error',
		build: { write: false, emptyOutDir: false },
		plugins: [...plugins, listen],
	});
	return [...names];
}

const viewer = join(root, 'src/client-viewer');
const inWindow = await insideBuild(root, async (load) => ({
	root: join(root, 'src/renderer'),
	configFile: false,
	resolve: { alias: { '@renderer': join(root, 'src/renderer/src') } },
	plugins: [(await load('@vitejs/plugin-react')).default()],
}));
const inViewer = await insideBuild(viewer, async () => ({
	root: viewer,
	configFile: join(viewer, 'vite.config.ts'),
}));

// the server part is not bundled: all its packages are in the app, with everything that they need
const { packages } = JSON.parse(
	readFileSync(join(root, 'package-lock.json'), 'utf8'),
);
const inServer = Object.entries(packages)
	.filter(([path, { dev, devOptional }]) => path && !dev && !devOptional)
	.map(([path]) => path.slice(path.lastIndexOf('node_modules/') + 13))
	.filter((name) => !/^@types\/|^@roamhq\/wrtc-|^undici-types$/.test(name));

// chromium lists its parts for phones and its test tools too, these are not in a desktop app
const NOT_HERE =
	/android|firebase|play-services|kotlin|dagger|guava|\/material-|java(?!script)|gms|jspecify|checkerframework|error-prone|robolectric|\bios\b|_ios|chromeos|chromium os|chromium-os/i;
const TOOLS =
	/^(animal sniffer|apiclient|autoservice|axe-core|beautifulsoup|cachetools|cardboard|castcore|checked in build|chrome d8|chromevox|core ml|coverage|findbugs|fuchsia|gifplayer|google app engine|google cloud storage|google-auth|graphy|gsutil|idna|ijson|impress|jakarta|j2objc|libipp|minigbm|okio|parsel|pprof|pyasn1|pyfakefs|pyparsing|python-gflags|rjsmin|selenium|simplejson|six|sizzle|tamachiyomi|typ$|url_parse|webapp2|webtest|xdg-u)/i;
const plain = (text) =>
	text
		.replace(/&amp;/g, '&')
		.replace(/&#x27;/g, "'")
		.replace(/&quot;/g, '"')
		.trim();
const NAMES = [
	[/^headers for the windows 10 webauthn/i, 'WebAuthn headers'],
	[/webdriver bidi/i, 'Chromium BiDi'],
	[/^the diff match and patch/i, 'diff-match-patch'],
	[/^in line a-law/i, 'G.711'],
	[/^the itu g\.722/i, 'G.722'],
	[/^recurrent neural network/i, 'RNNoise'],
	[/^fideltyfx/i, 'FidelityFX SPD'],
];
const short = (name) => {
	const known = NAMES.find(([words]) => words.test(name));
	if (known) return known[1];
	const cut =
		name.length > 40
			? name.split(/: |, | - | \(| is an | for (?!SIMD)| unicode /)[0]
			: name;
	return cut.replace(/( is an AV1 decoder :\)|: a pretty fast FFT\.|\.)$/, '');
};
const inChromium = [
	...readFileSync(chromiumPage, 'utf8').matchAll(
		/class="title">([^<]*)<\/span>\s*(?:<span class="homepage"><a href="([^"]*)")?/g,
	),
]
	.filter(
		([, title, page = '']) =>
			!NOT_HERE.test(`${title} ${page}`) && !TOOLS.test(title),
	)
	.map(([, title]) => short(plain(title)));

const key = (name) => name.toLowerCase().replace(/^@/, '');
const names = [
	'Electron',
	'V8',
	...inChromium,
	'Tabler Icons',
	// inside the file that video.js is built into
	'@videojs/http-streaming',
	'aes-decrypter',
	...inWindow,
	...inViewer,
	...inServer,
];
const list = [
	...new Map(names.map((name) => [key(name), name])).values(),
].sort((a, b) => (key(a) < key(b) ? -1 : 1));
writeFileSync(
	join(root, 'src/shared/openSource.json'),
	`${JSON.stringify(list, null, '\t')}\n`,
);
console.log(
	`${list.length} projects: window ${inWindow.length}, viewer ${inViewer.length}, server ${inServer.length}, chromium ${inChromium.length}`,
);
