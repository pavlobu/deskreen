import type { IconName } from '@renderer/ui/Icon';

// The tutorials of the Community edition, as in the new Deskreen. A text is written in English and is the key of its translation.

export type ViewSpec = [string, Record<string, unknown>];

export interface StageThing {
	d: string;
	x: number;
	y: number;
	s?: number;
	z?: number;
	v?: ViewSpec;
	v2?: Record<string, unknown>;
	name?: string;
	turn?: number;
	cls?: string;
	ic?: string;
	text?: string;
	who?: number;
	dev?: string;
	tag?: string;
}

export interface StageScene {
	els: Record<string, StageThing>;
	beams?: [string, string, string?][];
	tap?: string | null;
	bg?: string;
	hl?: string;
	rc?: number;
	hold?: number;
	reset?: number;
}

export type BeatPatch = StageScene | Record<string, ViewSpec>;
export interface TutorialStep {
	t: string;
	x: string;
	h: string;
	tip?: string;
	free?: number;
	hold?: number;
	at: StageScene;
	after?: StageScene;
	beats?: [number, BeatPatch][];
}

export type GroupId = 'start' | 'more';
export type RealPage = 'device' | 'cursor' | 'video';

export interface TutorialDef {
	id: string;
	group: GroupId;
	icon: IconName;
	min: number;
	name: string;
	line: string;
	needs?: string;
	real?: { t: string; page: RealPage };
	steps: TutorialStep[];
	end: { t: string; x: string; go?: string };
}

const lap = (v: ViewSpec, o?: Partial<StageThing>): StageThing => ({ d: 'lap', x: 44, y: 118, s: 1, z: 3, v, name: 'This computer', ...o });
const phone = (v: ViewSpec, o?: Partial<StageThing>): StageThing => ({ d: 'phone', x: 612, y: 146, s: 1, z: 4, v, name: 'Phone', ...o });
const tab = (v: ViewSpec, o?: Partial<StageThing>): StageThing => ({ d: 'tab', x: 496, y: 268, s: 0.98, z: 4, v, name: 'Tablet', ...o });
const SM: Partial<StageThing> = { x: 34, y: 92, s: 0.9 };
const side = (v: ViewSpec, o?: Partial<StageThing>): StageThing => phone(v, { x: 492, y: 318, s: 0.97, turn: 1, ...o });
const at = (els: Record<string, StageThing>, o?: Omit<StageScene, 'els'>): StageScene => ({ els, ...o });
const ON: [string, string][] = [['pc', 'dev']];
const WAIT: [string, string, string][] = [['pc', 'dev', 'wait']];

const prompt = (line: number): StageScene => at({ pc: lap(['live', { pic: 'script', still: 1, line }], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['pic', { pic: 'script', flip: 0, still: 1, line }], v2: { flip: 1 } }, dev: tab(['flipset', { on: 1, line }], { x: 520, y: 350, s: 0.88 }) }, { beams: ON });

export const TUTORIALS: readonly TutorialDef[] = [
	{
		id: 'hello', group: 'start', icon: 'player-play', min: 1,
		name: 'Deskreen in 30 seconds', line: 'What it does, and what that feels like.',
		steps: [
			{
				t: 'Your screen, somewhere else too', x: 'Deskreen shows this computer’s screen on any device that has a browser. A phone, a tablet, a TV.', h: 'Move your mouse over the computer', free: 1,
				at: at({ pc: lap(['live', {}], { x: 150, y: 36, s: 0.94, name: '' }), a: side(['pic', {}], { x: 14, y: 398, s: 0.72, name: '' }), b: tab(['pic', {}], { x: 266, y: 398, s: 0.86, name: '' }), c: { d: 'tv', x: 560, y: 360, s: 0.54, z: 4, v: ['pic', {}] } }, { beams: [['pc', 'a'], ['pc', 'b'], ['pc', 'c']], hold: 1 }),
			},
			{
				t: 'Nothing to install over there', x: 'The other device opens a page in its browser. That is everything it will ever need.', h: 'Tap the phone to scan',
				at: at({ pc: lap(['qr', {}]), dev: phone(['camera', {}]) }, { tap: 'dev' }),
				after: at({ pc: lap(['qr', {}]), dev: phone(['found', {}]) }, {}),
			},
			{
				t: 'You decide, every time', x: 'Nobody sees anything until you allow the device and choose what to show.', h: 'Click Allow on the computer',
				at: at({ pc: lap(['ask', {}]), dev: phone(['wait', {}]) }, { tap: 'pc:allow', beams: WAIT }),
				after: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}]) }, { beams: ON }),
			},
			{
				t: 'It stays between your devices', x: 'The picture goes straight from this computer to the other device, over your own network.', tip: 'It works with no internet at all, as long as both devices are on the same network.', free: 1, h: 'Move your mouse. Nothing leaves this room.',
				at: at({ home: { d: 'place', x: 14, y: 40, s: 1, ic: 'home', text: 'Your network', cls: 'wide' }, pc: lap(['live', {}], { x: 64, y: 96, s: 0.88 }), dev: side(['pic', {}], { x: 470, y: 330, s: 0.9 }) }, { beams: ON }),
			},
		],
		end: { t: 'That is the whole idea', x: 'One computer, any screen around you. Ready to try it for real?', go: 'first-share' },
	},
	{
		id: 'first-share', group: 'start', icon: 'qrcode', min: 2,
		name: 'Share your screen', line: 'From this computer to a phone, with one scan.',
		needs: 'A phone or tablet on the same Wi-Fi',
		real: { t: 'Connect a device', page: 'device' },
		steps: [
			{
				t: 'Pick up the other device', x: 'A phone is the easiest start. It has to be on the same Wi-Fi as this computer.', h: 'Tap the phone', tip: 'A guest Wi-Fi is usually a separate network. Use the main one.',
				at: at({ pc: lap(['qr', {}]), dev: phone(['lock', {}]) }, { tap: 'dev' }),
			},
			{
				t: 'Point its camera at the code', x: 'The usual camera app is enough. No camera? Type the address next to the code into the browser.', h: 'Tap the phone to scan',
				at: at({ pc: lap(['qr', {}]), dev: phone(['camera', {}]) }, { tap: 'dev' }),
				after: at({ pc: lap(['qr', {}]), dev: phone(['found', {}]) }, {}),
			},
			{
				t: 'Allow it on the computer', x: 'Deskreen asks you first. Compare the IP address on both screens. Same numbers mean it is really your device.', h: 'Click Allow', tip: 'Not your device? Press Deny. Nothing was shown.',
				at: at({ pc: lap(['ask', {}]), dev: phone(['wait', {}]) }, { tap: 'pc:allow', beams: WAIT }),
			},
			{
				t: 'Choose what it sees', x: 'Entire screen shows everything. Application window shows one app and keeps the rest to yourself.', h: 'Click Entire screen',
				at: at({ pc: lap(['pick', {}]), dev: phone(['choosing', {}]) }, { tap: 'pc:screen', beams: WAIT }),
			},
			{
				t: 'Check, then start', x: 'Nothing has been shared so far. This button is the moment it begins.', h: 'Click Confirm and start sharing',
				at: at({ pc: lap(['confirm', {}]), dev: phone(['choosing', {}]) }, { tap: 'pc:confirm', beams: WAIT }),
			},
			{
				t: 'There it is', x: 'Move your mouse and watch the phone follow. Turned sideways, the picture fills it.', h: 'Move your mouse over the computer', free: 1, tip: 'To stop, open Connected devices and press Disconnect.',
				at: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}]) }, { beams: ON }),
			},
		],
		end: { t: 'You can share your screen', x: 'Scan, allow, choose, start. It is always the same four moves.' },
	},
	{
		id: 'one-window', group: 'start', icon: 'app-window', min: 1,
		name: 'Share just one window', line: 'Show one app. Keep the rest to yourself.',
		real: { t: 'Connect a device', page: 'device' },
		steps: [
			{
				t: 'Everything means everything', x: 'With the entire screen shared, people also see the message that just came in.', h: 'Click Change source on the computer',
				at: at({ pc: lap(['live', { pill: 'change', toast: 1 }], SM), dev: tab(['pic', { toast: 1 }]) }, { tap: 'pc:change', beams: ON }),
			},
			{
				t: 'Choose Application window', x: 'Now only one app travels. Your desktop, your messages and your other windows stay here.', h: 'Click Application window',
				at: at({ pc: lap(['pick', {}], SM), dev: tab(['choosing', {}]) }, { tap: 'pc:window', beams: WAIT }),
			},
			{
				t: 'Pick the app', x: 'You see every open window. Take the one people came for.', h: 'Click PowerPoint', tip: 'Keep that window open while you share it.',
				at: at({ pc: lap(['windows', {}], SM), dev: tab(['choosing', {}]) }, { tap: 'pc:w1', beams: WAIT }),
			},
			{
				t: 'Let a message arrive', x: 'Try the thing you were afraid of.', h: 'Click Get a message',
				at: at({ pc: lap(['live', { pill: 'msg' }], SM), dev: tab(['pic', { pic: 'slide' }]) }, { tap: 'pc:msg', beams: ON }),
			},
			{
				t: 'Only you saw it', x: 'The message is on your computer. On the tablet there is still just the slide.', h: 'Click the slide to change it', free: 1,
				at: at({ pc: lap(['live', { toast: 1 }], SM), dev: tab(['pic', { pic: 'slide' }]) }, { beams: ON }),
			},
		],
		end: { t: 'Your desktop is yours again', x: 'Share one window whenever other people are looking.' },
	},
	{
		id: 'tv', group: 'start', icon: 'device-desktop', min: 2,
		name: 'Put it on a TV', line: 'No cable and no camera needed.',
		needs: 'A TV, console or streaming stick with a web browser',
		real: { t: 'Connect a device', page: 'device' },
		steps: [
			{
				t: 'Open the browser on the TV', x: 'Smart TVs, game consoles and many streaming sticks have one. Look for Internet or Web browser.', h: 'Click the TV',
				at: at({ pc: lap(['qr', { head: 'No camera?' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['off', {}], name: 'Living room TV' } }, { tap: 'dev' }),
			},
			{
				t: 'Type the address', x: 'It stands next to the code. The four numbers after the colon belong to it.', h: 'Click the address bar when it is typed',
				at: at({ pc: lap(['qr', { head: 'No camera?' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['typing', { text: '192.168', keys: 1 }], name: 'Living room TV' } }, { tap: 'dev:type' }),
				beats: [[900, { dev: ['typing', { text: '192.168.1.24', keys: 1 }] }], [900, { dev: ['typing', { text: '192.168.1.24:3131', keys: 1 }] }]],
			},
			{
				t: 'Allow the TV', x: 'The question comes to the computer, so you never have to walk back to the TV.', h: 'Click Allow',
				at: at({ pc: lap(['ask', { name: 'Living room TV', ip: '192.168.1.60', ic: 'device-desktop' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['wait', { ip: '192.168.1.60' }], name: 'Living room TV' } }, { tap: 'pc:allow', beams: WAIT }),
			},
			{
				t: 'Fill the whole TV', x: 'The bar under the picture has Full screen. After that, the browser is gone.', h: 'Click Full screen on the TV',
				at: at({ pc: lap(['live', { pic: 'photo' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['tvbar', { pic: 'photo' }], name: 'Living room TV' } }, { tap: 'dev:fs', beams: ON }),
				after: at({ pc: lap(['live', { pic: 'photo' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['tvbar', { pic: 'photo', full: 1 }], name: 'Living room TV' } }, { beams: ON }),
			},
			{
				t: 'Lean back', x: 'Holiday photos, a recipe, a game plan. Everyone on the sofa sees the same thing.', h: 'Move your mouse over the computer', free: 1, tip: 'Deskreen sends the picture. Sound keeps playing on the computer.',
				at: at({ pc: lap(['live', { pic: 'photo' }], { x: 26, y: 246, s: 0.66 }), dev: { d: 'tv', x: 360, y: 76, s: 1, z: 3, v: ['pic', { pic: 'photo' }], name: 'Living room TV' } }, { beams: [['pc', 'dev', 'wide']] }),
			},
		],
		end: { t: 'The big screen is yours', x: 'Any screen with a browser can do this. Even an old tablet on a shelf.' },
	},
	{
		id: 'cursor', group: 'more', icon: 'pointer', min: 1,
		name: 'Highlight your cursor', line: 'People see what you point at.',
		real: { t: 'Open Cursor Highlight', page: 'cursor' },
		steps: [
			{
				t: 'Where are you pointing?', x: 'On a screen across the room, a small arrow is easy to lose.', h: 'Turn on the switch',
				at: at({ pc: lap(['pointer', {}], { x: 26, y: 246, s: 0.7 }), dev: { d: 'tv', x: 356, y: 60, s: 1, z: 3, v: ['pic', {}], name: 'The big screen' } }, { tap: 'pc:hl', beams: ON }),
			},
			{
				t: 'Pick a look', x: 'A thin ring, a soft halo, or a beacon for the last row. Any color you like.', h: 'Click Beacon',
				at: at({ pc: lap(['pointer', { on: 1, style: 'Ring' }], { x: 26, y: 246, s: 0.7 }), dev: { d: 'tv', x: 356, y: 60, s: 1, z: 3, v: ['pic', {}], name: 'The big screen' } }, { hl: 'ring', tap: 'pc:hl-Beacon', beams: ON }),
			},
			{
				t: 'Now click', x: 'Every click makes a small wave, so nobody asks what you just pressed.', h: 'Move and click on the computer', free: 1, tip: 'You can hide it on your own screen and keep it for the viewers.',
				at: at({ pc: lap(['live', {}], { x: 26, y: 246, s: 0.7 }), dev: { d: 'tv', x: 356, y: 60, s: 1, z: 3, v: ['pic', {}], name: 'The big screen' } }, { hl: 'beacon', beams: ON }),
			},
		],
		end: { t: 'All eyes on the right spot', x: 'Switch it on before a demo and off when you are done.' },
	},
	{
		id: 'quality', group: 'more', icon: 'adjustments-horizontal', min: 1,
		name: 'Smooth or sharp', line: 'The right picture for text and for video.',
		real: { t: 'Open Video settings', page: 'video' },
		steps: [
			{
				t: 'Small text wants Sharp', x: 'Contracts, code, spreadsheets. Sharp spends everything on clear edges.', h: 'Click Sharp',
				at: at({ pc: lap(['quality', { on: 'Automatic', a: 3, b: 3, c: 3 }], SM), dev: tab(['pic', { pic: 'text', soft: 1 }]) }, { tap: 'pc:q-Sharp', beams: ON }),
				after: at({ pc: lap(['quality', { on: 'Sharp', a: 5, b: 2, c: 4 }], SM), dev: tab(['pic', { pic: 'text' }]) }, { beams: ON }),
			},
			{
				t: 'Moving pictures want Smooth', x: 'Videos, maps, games. Smooth keeps the motion even when the Wi-Fi is busy.', h: 'Click Smooth',
				at: at({ pc: lap(['quality', { on: 'Sharp', a: 5, b: 2, c: 4 }], SM), dev: tab(['pic', { pic: 'photo' }]) }, { tap: 'pc:q-Smooth', beams: ON }),
				after: at({ pc: lap(['quality', { on: 'Smooth', a: 2, b: 5, c: 3 }], SM), dev: tab(['pic', { pic: 'photo' }]) }, { beams: ON }),
			},
			{
				t: 'Not sure? Automatic', x: 'It is right for most days. You can change it while you share, and people just keep watching.', h: 'Click Automatic',
				at: at({ pc: lap(['quality', { on: 'Smooth', a: 2, b: 5, c: 3 }], SM), dev: tab(['pic', {}]) }, { tap: 'pc:q-Automatic', beams: ON }),
				after: at({ pc: lap(['quality', { on: 'Automatic', a: 3, b: 3, c: 3 }], SM), dev: tab(['pic', {}]) }, { beams: ON }),
			},
		],
		end: { t: 'One word instead of ten settings', x: 'The full list is under Video settings.' },
	},
	{
		id: 'prompter', group: 'more', icon: 'flip-vertical', min: 2,
		name: 'Use it as a teleprompter', line: 'Read your text and look into the lens.',
		needs: 'A teleprompter glass and a tablet',
		real: { t: 'Connect a device', page: 'device' },
		steps: [
			{
				t: 'Lay the tablet under the glass', x: 'The glass stands in front of the camera and mirrors the tablet below it. You read the words, the camera never sees them.', h: 'Tap the tablet to scan', tip: 'A phone works too. The bigger the screen, the further away you can stand.',
				at: at({ pc: lap(['qr', {}], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['off', {}] }, dev: tab(['camera', {}], { x: 520, y: 350, s: 0.88 }) }, { tap: 'dev' }),
				after: at({ pc: lap(['qr', {}], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['off', {}] }, dev: tab(['found', {}], { x: 520, y: 350, s: 0.88 }) }, {}),
			},
			{
				t: 'Share only your text', x: 'Open your text in any app and pick just that window. No message can pop up in front of your words.', h: 'Click Talking points',
				at: at({ pc: lap(['windows', {}], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['off', {}] }, dev: tab(['choosing', {}], { x: 520, y: 350, s: 0.88 }) }, { tap: 'pc:w3', beams: WAIT }),
			},
			{
				t: 'The glass turns words around', x: 'A mirror shows normal text backwards. The tablet can turn its own picture, and your computer stays as it is.', h: 'Tap Flip on the tablet', tip: 'Flip is under Video in the bar of the picture.',
				at: at({ pc: lap(['live', { pic: 'script', still: 1 }], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['pic', { pic: 'script', flip: 1, still: 1 }], v2: { flip: 0 } }, dev: tab(['flipset', {}], { x: 520, y: 350, s: 0.88 }) }, { tap: 'dev:flip', beams: ON }),
			},
			{
				t: 'Flipped twice is just right', x: 'Now the glass shows it the right way round. The camera looks straight through and sees only you.', h: 'Look into the lens', free: 1, tip: 'Make the text bigger in its own app until you can read it without moving your eyes.',
				at: at({ pc: lap(['live', { pic: 'script', still: 1 }], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['pic', { pic: 'script', flip: 0, still: 1 }], v2: { flip: 1 } }, dev: tab(['flipset', { on: 1 }], { x: 520, y: 350, s: 0.88 }) }, { beams: ON }),
			},
			{
				t: 'Scroll while you speak', x: 'Scroll the text on the computer and the glass follows at once. A helper can do it, or a clicker in your hand.', h: 'Look into the lens', free: 1,
				at: prompt(0),
				beats: [[1500, prompt(1)], [1500, prompt(2)], [1500, prompt(3)]],
			},
		],
		end: { t: 'Good evening, and welcome', x: 'Lay the tablet down, share the text, flip it, go. It takes less than a minute.' },
	},
	{
		id: 'offgrid', group: 'more', icon: 'wifi-off', min: 1,
		name: 'Share without internet', line: 'A cabin, a boat, a field. It still works.',
		needs: 'A small router or a phone hotspot',
		real: { t: 'Connect a device', page: 'device' },
		steps: [
			{
				t: 'A network is enough', x: 'Deskreen needs the two devices to find each other. It does not need the internet. A small router in your bag will do.', h: 'Click Travel router',
				at: at({ pc: lap(['wifi', {}], { x: 24, y: 150, s: 0.84 }), net: { d: 'net', x: 462, y: 66, s: 1, z: 3, name: 'Travel router' }, dev: tab(['nonet', {}], { x: 500, y: 300, s: 0.94 }) }, { bg: 'lake', tap: 'pc:mine' }),
				hold: 2600,
				after: at({ pc: lap(['wifi', { on: 1 }], { x: 24, y: 150, s: 0.84 }), net: { d: 'net', x: 462, y: 66, s: 1, z: 3, name: 'Travel router' }, dev: tab(['nonet', {}], { x: 500, y: 300, s: 0.94 }) }, { bg: 'lake', beams: [['pc', 'net'], ['net', 'dev']] }),
			},
			{
				t: 'Then scan as always', x: 'The code works the same way. Nothing has to be looked up online.', h: 'Tap the tablet to scan',
				at: at({ pc: lap(['qr', { addr: '192.168.8.10:3131' }], { x: 24, y: 150, s: 0.84 }), net: { d: 'net', x: 462, y: 66, s: 1, z: 3, name: 'Travel router' }, dev: tab(['camera', {}], { x: 500, y: 300, s: 0.94 }) }, { bg: 'lake', tap: 'dev', beams: [['pc', 'net'], ['net', 'dev']] }),
			},
			{
				t: 'No bars, big picture', x: 'The lake does not know what a cloud is. Deskreen does not mind.', h: 'Move your mouse over the computer', free: 1,
				at: at({ pc: lap(['live', { pic: 'photo' }], { x: 24, y: 150, s: 0.84 }), net: { d: 'net', x: 462, y: 66, s: 1, z: 3, name: 'Travel router' }, dev: tab(['pic', { pic: 'photo' }], { x: 500, y: 300, s: 0.94 }) }, { bg: 'lake', beams: [['pc', 'net'], ['net', 'dev']] }),
			},
		],
		end: { t: 'Take it anywhere', x: 'The hotspot of a phone works too.' },
	},
];

export const GROUPS: readonly { id: GroupId; key: string }[] = [
	{ id: 'start', key: 'tutorials-group-start' },
	{ id: 'more', key: 'tutorials-group-more' },
];

/** The next tutorial after one is done, the useful ones first. */
export const ORDER: readonly string[] = [
	...new Set([
		'hello',
		'first-share',
		'tv',
		'one-window',
		...TUTORIALS.map(({ id }) => id),
	]),
];

export const byId = (id: string): TutorialDef | undefined =>
	TUTORIALS.find((item) => item.id === id);

export function mix(base: StageScene, part: BeatPatch): StageScene {
	if ('els' in part && part.els) return part as StageScene;
	const els: Record<string, StageThing> = { ...base.els };
	for (const [key, value] of Object.entries(part)) {
		if (els[key]) els[key] = { ...els[key], v: value as ViewSpec };
	}
	return { ...base, els };
}

export function stepPreview(step: TutorialStep): StageScene {
	if (step.beats?.length) return mix(step.at, step.beats[step.beats.length - 1][1]);
	return step.at;
}

export const lastView = (tutorial: TutorialDef): StageScene =>
	stepPreview(tutorial.steps[tutorial.steps.length - 1]);

const closingScenes = new Map(
	TUTORIALS.map((tutorial) => [
		tutorial.id,
		{ ...lastView(tutorial), tap: null, hold: 1 },
	]),
);

/** The picture of a finished tutorial, always the same object, so nothing is drawn twice. */
export const getClosingScene = (id: string): StageScene =>
	closingScenes.get(id) ?? lastView(TUTORIALS[0]);
