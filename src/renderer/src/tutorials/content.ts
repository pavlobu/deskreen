import type { IconName } from '@renderer/ui/Icon';
import type { Plan } from '@renderer/ui/plans';

// The tutorials of the new Deskreen. The ones of Pro and Teams can be played here too, they show what the plan adds.
// A text is written in English and is the key of its translation.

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

export type GroupId = 'start' | 'devices' | 'present' | 'more';
export type RealPage = 'device' | 'cursor' | 'video';

export interface TutorialDef {
	id: string;
	/** the smallest plan that can do it for real */
	plan: Plan;
	group: GroupId;
	icon: IconName;
	min: number;
	name: string;
	line: string;
	needs?: string;
	/** the page to do it for real, only in the Community edition */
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
const WIDE: [string, string, string][] = [['pc', 'dev', 'wide']];
const BIG: Partial<StageThing> = { x: 572, y: 82, s: 1.3 };

// both devices at home, and the computer at home with the phone in a café
const near = (pc: ViewSpec, dev: ViewSpec, o?: Omit<StageScene, 'els'>): StageScene => at({ pc: lap(pc, SM), dev: phone(dev, BIG) }, o);
const far = (pc: ViewSpec, dev: ViewSpec, o?: Omit<StageScene, 'els'>, turn?: number): StageScene => at({
	home: { d: 'place', x: 6, y: 90, s: 1, ic: 'home', text: 'Home' },
	cafe: { d: 'place', x: 434, y: 90, s: 1, ic: 'coffee', text: 'Café' },
	pc: lap(pc, { x: 36, y: 226, s: 0.6 }),
	dev: turn ? side(dev, { x: 466, y: 262 }) : phone(dev, { x: 526, y: 146, s: 1.2 }),
}, o);
const NAMES = ['Ava', 'Jonas', 'Mila', 'Omar', 'Lena', 'Kai'];
const DEV = ['phone', 'tab', 'phone', 'lap', 'phone', 'tab'];

function room(joined: number, view: string, o: { pc: ViewSpec; names?: number; more?: Omit<StageScene, 'els'> }): StageScene {
	const els: Record<string, StageThing> = { pc: lap(o.pc, { x: 224, y: 22, s: 0.7, name: '' }) };
	NAMES.forEach((n, i) => {
		const on = joined > i;
		const v: ViewSpec = view === 'ended' ? ['s-ended', {}] : view === 'name' && on ? ['s-name', { name: n }] : on ? ['pic', { pic: 'slide' }] : ['off', {}];
		els[`p${i}`] = { d: 'seat', who: i, dev: DEV[i], x: 12 + i * 130, y: i % 2 ? 392 : 366, v, tag: o.names && on ? n : '', cls: on ? 'in' : '' };
	});
	const beams: [string, string, string][] = view === 'ended' ? [] : NAMES.slice(0, joined).map((_, i) => ['pc', `p${i}`, 'thin']);
	return at(els, { bg: 'room', beams, ...o.more });
}

const prompt = (line: number): StageScene => at({ pc: lap(['live', { pic: 'script', still: 1, line }], { x: 24, y: 210, s: 0.62 }), rig: { d: 'rig', x: 360, y: 6, s: 0.96, z: 2, v: ['pic', { pic: 'script', flip: 0, still: 1, line }], v2: { flip: 1 } }, dev: tab(['flipset', { on: 1, line }], { x: 520, y: 350, s: 0.88 }) }, { beams: ON });

export const TUTORIALS: readonly TutorialDef[] = [
	{
		id: 'hello', plan: 'community', group: 'start', icon: 'player-play', min: 1,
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
		id: 'first-share', plan: 'community', group: 'start', icon: 'qrcode', min: 2,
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
		id: 'one-window', plan: 'community', group: 'start', icon: 'app-window', min: 1,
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
		id: 'tv', plan: 'community', group: 'start', icon: 'device-desktop', min: 2,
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
		id: 'trusted', plan: 'pro', group: 'devices', icon: 'shield-check', min: 2,
		name: 'Set up a device once', line: 'Trusted devices come back by themselves.',
		needs: 'The device you use every day',
		steps: [
			{
				t: 'A device you use every day', x: 'The tablet on your desk. The TV in the kitchen. Introduce it once and it never has to ask again.', h: 'Click Trusted Devices',
				at: at({ pc: lap(['home', { hot: 'Trusted Devices', n: 0 }], SM), dev: tab(['off', {}]) }, { tap: 'pc:way-trusted' }),
			},
			{
				t: 'Scan it in', x: 'The first time is the same as with any device.', h: 'Tap the tablet to scan',
				at: at({ pc: lap(['qr', {}], SM), dev: tab(['camera', {}]) }, { tap: 'dev' }),
			},
			{
				t: 'Allow it, and trust it', x: 'Allow future connections is the whole secret. While it is on, the device is trusted from now on.', h: 'Click Allow', tip: 'A guest? Turn the switch off first. They can still watch today.',
				at: at({ pc: lap(['ask', { trust: 'on', name: 'iPad', ip: '192.168.1.31', ic: 'tablet' }], SM), dev: tab(['wait', { ip: '192.168.1.31' }]) }, { tap: 'pc:allow', beams: WAIT }),
			},
			{
				t: 'Give it something to show', x: 'Leave Share the same source next time ticked. Then this picture starts as soon as the device opens. You touch nothing.', h: 'Click Confirm and start sharing',
				at: at({ pc: lap(['confirm', { name: 'Desk iPad', dflt: 'on' }], SM), dev: tab(['choosing', {}]) }, { tap: 'pc:confirm', beams: WAIT }),
			},
			{
				t: 'Save its personal link', x: 'The device gets a link that is only for itself. Bookmark it there.', h: 'Tap Add Bookmark on the tablet', tip: 'Keep the link to yourself. It opens on this one device only.',
				at: at({ pc: lap(['live', {}], SM), dev: tab(['save', {}]) }, { tap: 'dev:save', beams: ON }),
				hold: 2600,
				after: at({ pc: lap(['live', {}], SM), dev: tab(['save', { done: 1 }]) }, { beams: ON }),
			},
			{
				t: 'Tomorrow morning', x: 'No code, no question. One tap on the bookmark.', h: 'Tap the Deskreen bookmark',
				at: at({ pc: lap(['live', {}], SM), dev: tab(['apps', {}]) }, { tap: 'dev:app' }),
				after: at({ pc: lap(['live', {}], SM), dev: tab(['pic', {}]) }, { beams: ON }),
			},
		],
		end: { t: 'It knows the way home', x: 'Rename it, change its picture or remove it any time on the Trusted Devices page.' },
	},
	{
		id: 'connected', plan: 'pro', group: 'devices', icon: 'devices', min: 2,
		name: 'Connected devices', line: 'See who is here, change a picture, let one go.',
		steps: [
			{
				t: 'Everyone on one page', x: 'The number at the top tells you how many devices are connected right now.', h: 'Click the devices button',
				at: at({ pc: lap(['home', { n: 3 }], { x: 34, y: 60, s: 0.86 }), a: phone(['pic', {}], { x: 600, y: 58, s: 0.76, name: 'My phone' }), b: tab(['choosing', {}], { x: 442, y: 372, s: 0.8, name: 'Desk iPad' }), c: phone(['pic', { pic: 'slide' }], { x: 238, y: 372, s: 0.7, name: 'Old phone' }) }, { tap: 'pc:count', beams: [['pc', 'a'], ['pc', 'b', 'wait'], ['pc', 'c']] }),
			},
			{
				t: 'Read a row', x: 'Green means the device shows your picture. Amber means it is connected and waits for one.', h: 'Click Change source next to Desk iPad',
				at: at({ pc: lap(['list', { rows: [{ key: 'a', name: 'My phone', sub: 'iPhone · 192.168.1.44' }, { key: 'b', name: 'Desk iPad', sub: 'iPad · 192.168.1.31', ic: 'tablet', wait: 1, src: 1 }, { key: 'c', name: 'Old phone', sub: 'Android · 192.168.1.52' }] }], { x: 34, y: 60, s: 0.86 }), a: phone(['pic', {}], { x: 600, y: 58, s: 0.76, name: 'My phone' }), b: tab(['choosing', {}], { x: 442, y: 372, s: 0.8, name: 'Desk iPad' }), c: phone(['pic', { pic: 'slide' }], { x: 238, y: 372, s: 0.7, name: 'Old phone' }) }, { tap: 'pc:b-src', beams: [['pc', 'a'], ['pc', 'b', 'wait'], ['pc', 'c']] }),
			},
			{
				t: 'Every device can show something else', x: 'Your slides here, your notes there. You decide for each one, while the others go on.', h: 'Click Disconnect next to Old phone',
				at: at({ pc: lap(['list', { rows: [{ key: 'a', name: 'My phone', sub: 'iPhone · 192.168.1.44' }, { key: 'b', name: 'Desk iPad', sub: 'iPad · 192.168.1.31', ic: 'tablet' }, { key: 'c', name: 'Old phone', sub: 'Android · 192.168.1.52', off: 1 }] }], { x: 34, y: 60, s: 0.86 }), a: phone(['pic', {}], { x: 600, y: 58, s: 0.76, name: 'My phone' }), b: tab(['pic', { pic: 'notes' }], { x: 442, y: 372, s: 0.8, name: 'Desk iPad' }), c: phone(['pic', { pic: 'slide' }], { x: 238, y: 372, s: 0.7, name: 'Old phone' }) }, { tap: 'pc:c-off', beams: [['pc', 'a'], ['pc', 'b'], ['pc', 'c']] }),
			},
			{
				t: 'Gone, and the others never noticed', x: 'Pro connects up to 5 devices at once. The bar on the page shows how many places are left.', h: 'Move your mouse over the computer', free: 1, tip: 'A trusted device can come back with its bookmark. Remove it from Trusted Devices to stop that.',
				at: at({ pc: lap(['live', {}], { x: 34, y: 60, s: 0.86 }), a: phone(['pic', {}], { x: 600, y: 58, s: 0.76, name: 'My phone' }), b: tab(['pic', { pic: 'notes' }], { x: 442, y: 372, s: 0.8, name: 'Desk iPad' }), c: phone(['lock', {}], { x: 238, y: 372, s: 0.7, name: 'Old phone', cls: 'dim' }) }, { beams: [['pc', 'a'], ['pc', 'b']] }),
			},
		],
		end: { t: 'You always know who is watching', x: 'One look at the number is enough. One click lets anyone go.' },
	},
	{
		id: 'second-monitor', plan: 'pro', group: 'devices', icon: 'device-desktop-plus', min: 2,
		name: 'Get a second screen', line: 'Turn a tablet into more room for your windows.',
		needs: 'A tablet, a laptop or a TV',
		steps: [
			{
				t: 'More room, no new monitor', x: 'A virtual display is one more screen for your computer. It lives on whatever device you have.', h: 'Turn on the switch',
				at: at({ pc: lap(['vd', {}], SM), dev: tab(['off', {}]) }, { tap: 'pc:vd' }),
			},
			{
				t: 'Send it to the tablet', x: 'The new screen exists now, but nobody can see it yet. Give it a home.', h: 'Click Share to a device', tip: 'A trusted device is best. It gets its screen back every morning.',
				at: at({ pc: lap(['vd', { on: 1, n: 1 }], SM), dev: tab(['choosing', {}]) }, { tap: 'pc:share', beams: WAIT }),
			},
			{
				t: 'Drag a window across', x: 'Just like with a real monitor. Push it over the edge and it lands on the tablet.', h: 'Drag the Layers window to the tablet',
				at: at({ pc: lap(['live', {}], SM), dev: tab(['pic', { pic: 'empty', tag: 'Virtual display 1', still: 1 }]), w: { d: 'win', x: 262, y: 218, s: 0.9, z: 6, v: ['pic', { pic: 'win-layers', still: 1 }] } }, { tap: 'w', beams: ON }),
				after: at({ pc: lap(['live', {}], SM), dev: tab(['pic', { pic: 'empty', tag: 'Virtual display 1', still: 1 }]), w: { d: 'win', x: 548, y: 304, s: 0.98, z: 6, v: ['pic', { pic: 'win-layers', still: 1 }] } }, { beams: ON }),
			},
			{
				t: 'One more?', x: 'Every virtual display can go to its own device. A studio out of things you already own.', h: 'Click Add a display',
				at: at({ pc: lap(['vd', { on: 1, n: 1, to: ['Desk iPad'], more: 1 }], { x: 34, y: 54, s: 0.82 }), dev: tab(['pic', { pic: 'second', win: 'layers', tag: 'Virtual display 1', still: 1 }], { x: 500, y: 60, s: 0.92, name: 'Desk iPad' }), two: { d: 'tv', x: 452, y: 338, s: 0.78, z: 3, v: ['off', {}], name: 'TV' } }, { tap: 'pc:more', beams: ON }),
			},
			{
				t: 'Now it feels like a studio', x: 'Work in the middle. Layers on one side, colors on the other.', h: 'Move your mouse over the computer', free: 1,
				at: at({ pc: lap(['live', {}], { x: 34, y: 54, s: 0.82 }), dev: tab(['pic', { pic: 'second', win: 'layers', tag: 'Virtual display 1', still: 1 }], { x: 500, y: 60, s: 0.92, name: 'Desk iPad' }), two: { d: 'tv', x: 452, y: 338, s: 0.78, z: 3, v: ['pic', { pic: 'second', win: 'palette', tag: 'Virtual display 2', still: 1 }], name: 'TV' } }, { beams: [['pc', 'dev'], ['pc', 'two']] }),
			},
		],
		end: { t: 'You just bought zero monitors', x: 'Turn the switch off and the extra screens fold away. Your windows come back.' },
	},
	{
		id: 'control', plan: 'pro', group: 'devices', icon: 'pointer', min: 2,
		name: 'Control it from the sofa', line: 'Your computer, under your finger.',
		needs: 'A trusted phone or tablet',
		steps: [
			{
				t: 'Touch the picture', x: 'Share your entire screen with a trusted device. Then tap the picture, as if it were the computer.', h: 'Tap the picture on the tablet',
				at: at({ pc: lap(['live', {}], SM), dev: tab(['touch', {}]) }, { tap: 'dev', beams: ON }),
			},
			{
				t: 'Say yes on the computer', x: 'Control is never a side effect. You allow it on its own, and only for this device.', h: 'Click Allow control', tip: 'It gets your mouse and your keyboard. Say yes only to your own device or to a person you trust.',
				at: at({ pc: lap(['input', {}], SM), dev: tab(['pic', {}]) }, { tap: 'pc:allow', beams: ON }),
			},
			{
				t: 'Tap, drag, scroll', x: 'A tap is a click. Press and hold for a right-click. Three fingers scroll. The keyboard has its own button.', h: 'Move and click on the tablet', free: 1,
				at: at({ pc: lap(['live', { pill: 'rc' }], SM), dev: tab(['pic', {}]) }, { rc: 1, beams: [['dev', 'pc']] }),
			},
			{
				t: 'Take it back at any time', x: 'An amber button stays on your screen as long as somebody else holds the mouse.', h: 'Click Take back control',
				at: at({ pc: lap(['live', { pill: 'rc' }], SM), dev: tab(['pic', {}]) }, { rc: 1, tap: 'pc:back', beams: [['dev', 'pc']] }),
				after: at({ pc: lap(['live', {}], SM), dev: tab(['pic', {}]) }, { beams: ON }),
			},
		],
		end: { t: 'Stay where you are', x: 'Skip a song, close a window, answer a mail. The computer can stay on the desk.' },
	},
	{
		id: 'home-iphone', plan: 'pro', group: 'devices', icon: 'device-mobile', min: 1,
		name: 'Put it on your iPhone', line: 'One tap on the Home Screen, and no address bar.',
		needs: 'An iPhone or iPad that is a trusted device',
		steps: [
			{
				t: 'Open Deskreen in Safari', x: 'Connect it once and allow it as a trusted device. The page then holds its personal link, and that is what you save.', h: 'Tap Share on the iPhone', tip: 'On newer iPhones, Share is behind the button with three dots.',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['safari', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { tap: 'dev:share', beams: ON }),
			},
			{
				t: 'Add it to the Home Screen', x: 'Scroll down in the list until you see it.', h: 'Tap Add to Home Screen',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['sheet', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { tap: 'dev:home', beams: ON }),
			},
			{
				t: 'Keep Open as Web App on', x: 'With it, Deskreen opens like an app of its own. No address bar, no tabs, just your screen.', h: 'Tap Add',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['addhome', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { tap: 'dev:add', beams: ON }),
			},
			{
				t: 'Now it is one tap away', x: 'The icon stays between your other apps. No code, no question.', h: 'Tap the Deskreen icon',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['apps', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { tap: 'dev:app' }),
				after: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}], { name: 'iPhone' }) }, { beams: ON }),
			},
			{
				t: 'The whole screen is yours', x: 'Watch in full, or touch the picture and use the phone as mouse and keyboard.', h: 'Move and click on the phone', free: 1, tip: 'It has to be on the same network as this computer, or in your VPN.',
				at: at({ pc: lap(['live', { pill: 'rc' }], SM), dev: side(['pic', {}], { name: 'iPhone' }) }, { rc: 1, beams: [['dev', 'pc']] }),
			},
			{
				t: 'Open another connection', x: 'The menu of the app has New connection. Paste a link, type the six-digit code, or take a photo of the QR code.', h: 'Tap New connection',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['appmenu', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { tap: 'dev:conn', beams: ON }),
				after: at({ pc: lap(['live', {}], SM), dev: phone(['newconn', { scan: 1 }], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { beams: ON }),
			},
			{
				t: 'It updates itself', x: 'Update Deskreen on this computer, and the app takes its new version from here. No store and no internet.', h: 'Nothing to do', free: 1, tip: 'A page that cannot open means that Deskreen is closed or this computer is asleep. Wake it up and open the app again.',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['updated', {}], { x: 566, y: 62, s: 1.36, name: 'iPhone' }) }, { beams: ON }),
			},
		],
		end: { t: 'Your computer has an icon now', x: 'It works the same way on an iPad.' },
	},
	{
		id: 'home-android', plan: 'pro', group: 'devices', icon: 'device-mobile', min: 1,
		name: 'Put it on your Android phone', line: 'An icon that opens your computer.',
		needs: 'An Android phone or tablet that is a trusted device',
		steps: [
			{
				t: 'Open the menu of Chrome', x: 'Connect it once and allow it as a trusted device. The page then holds its personal link, and that is what you save.', h: 'Tap the three dots on the phone', tip: 'Samsung Internet, Edge and Firefox have the same choice in their menu.',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['chrome', {}], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { tap: 'dev:menu', beams: ON }),
			},
			{
				t: 'Choose Add to Home screen', x: 'Scroll down in the list until you see it.', h: 'Tap Add to Home screen',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['chrome', { menu: 1 }], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { tap: 'dev:home', beams: ON }),
			},
			{
				t: 'Install it', x: 'Choose Install when your phone offers it. Then Deskreen opens without the address bar. If there is only a shortcut, take that.', h: 'Tap Install',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['install', {}], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { tap: 'dev:install', beams: ON }),
			},
			{
				t: 'Now it is one tap away', x: 'The icon stays between your other apps. No code, no question.', h: 'Tap the Deskreen icon',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['apps', {}], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { tap: 'dev:app' }),
				after: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}], { name: 'Android phone' }) }, { beams: ON }),
			},
			{
				t: 'Watch it or steer it', x: 'Touch the picture, and the phone is your mouse and keyboard. Still an address bar at the top? Full screen in the bar of the picture hides it.', h: 'Move and click on the phone', free: 1,
				at: at({ pc: lap(['live', { pill: 'rc' }], SM), dev: side(['pic', {}], { name: 'Android phone' }) }, { rc: 1, beams: [['dev', 'pc']] }),
			},
			{
				t: 'Open another connection', x: 'The menu of the app has New connection. Paste a link, type the six-digit code, or take a photo of the QR code.', h: 'Tap New connection',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['appmenu', {}], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { tap: 'dev:conn', beams: ON }),
				after: at({ pc: lap(['live', {}], SM), dev: phone(['newconn', { scan: 1 }], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { beams: ON }),
			},
			{
				t: 'It updates itself', x: 'Update Deskreen on this computer, and the app takes its new version from here. No store and no internet.', h: 'Nothing to do', free: 1, tip: 'A page that cannot open means that Deskreen is closed or this computer is asleep. Wake it up and open the app again.',
				at: at({ pc: lap(['live', {}], SM), dev: phone(['updated', {}], { x: 566, y: 62, s: 1.36, name: 'Android phone' }) }, { beams: ON }),
			},
		],
		end: { t: 'Always in your pocket', x: 'The icon works as long as the phone stays a trusted device.' },
	},
	{
		id: 'home-computer', plan: 'pro', group: 'devices', icon: 'device-desktop', min: 2,
		name: 'Put it on another computer', line: 'An app in the Dock or the taskbar, without a store.',
		needs: 'A second computer that is a trusted device',
		steps: [
			{
				t: 'Open Deskreen in the browser', x: 'Connect the other computer once and allow it as a trusted device. The page then holds its personal link, and that is what you save.', h: 'Click the menu of the browser', tip: 'Save it from the address deskreen.local. The app then still works when this computer gets a new IP address.',
				at: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['chrome', { pc: 1 }], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { tap: 'dev:menu', beams: ON }),
			},
			{
				t: 'Turn the page into an app', x: 'Safari on a Mac calls it Add to Dock. Chrome and Edge call it Install page as app.', h: 'Click Add to Dock',
				at: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['chrome', { menu: 1, pc: 1 }], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { tap: 'dev:home', beams: ON }),
			},
			{
				t: 'It has a window of its own', x: 'No tabs and no address bar. You open it from the Dock or the taskbar like any other app.', h: 'Click the Deskreen icon',
				at: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['apps', {}], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { tap: 'dev:app' }),
				after: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['pic', {}], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { beams: ON }),
			},
			{
				t: 'Open another connection', x: 'The menu of the app has New connection. Paste a link, or type an address or the six-digit code.', h: 'Click New connection',
				at: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['appmenu', {}], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { tap: 'dev:conn', beams: ON }),
				after: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['newconn', {}], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { beams: ON }),
			},
			{
				t: 'It updates itself', x: 'Update Deskreen on this computer, and the app takes its new version from here. No store and no internet.', h: 'Nothing to do', free: 1, tip: 'A page that cannot open means that Deskreen is closed or this computer is asleep. Wake it up and open the app again.',
				at: at({ pc: lap(['live', {}], { x: 24, y: 44, s: 0.7 }), dev: lap(['updated', {}], { x: 300, y: 196, s: 0.92, z: 4, name: 'Other computer' }) }, { beams: ON }),
			},
		],
		end: { t: 'One app, always current', x: 'Watch, control and change screens. Everything works as in the browser.' },
	},
	{
		id: 'away', plan: 'pro', group: 'devices', icon: 'world', min: 3,
		name: 'Reach it from anywhere', line: 'Your computer at home, you somewhere else.',
		needs: 'A private VPN such as Tailscale, and a trusted device',
		steps: [
			{
				t: 'You left, the computer did not', x: 'The file you need is at home. There, both devices share one Wi-Fi. Out here, a private VPN joins them again.', h: 'Press Next', free: 1, tip: 'A private VPN connects your own devices with each other. A VPN that only hides your browsing cannot do that.',
				at: far(['live', {}], ['away-none', {}], { beams: WAIT }),
			},
			{
				t: 'Put the VPN on this computer', x: 'Tailscale is an easy one, and free for personal use. Install it and sign in.', h: 'Click Log in', tip: 'WireGuard, ZeroTier and NetBird work too.',
				at: near(['vpnapp', {}], ['lock', {}], { tap: 'pc:login' }),
				hold: 2200,
				after: near(['vpnapp', { n: 1 }], ['lock', {}]),
			},
			{
				t: 'And the same on your phone', x: 'Sign in there with the same account. The phone asks once if it may add a VPN.', h: 'Tap Log in on the phone', tip: 'A phone runs one VPN at a time. Turn off any other one first.',
				at: near(['vpnapp', { n: 1 }], ['vpnapp', {}], { tap: 'dev:login', beams: WAIT }),
				hold: 2800,
				after: near(['vpnapp', { n: 2 }], ['vpnapp', { n: 2 }], { beams: ON }),
			},
			{
				t: 'Let Deskreen answer there', x: 'Under Settings, Networking, turn on Private VPN access. Deskreen finds your VPN by itself.', h: 'Click the switch', tip: 'Your Wi-Fi keeps working at the same time.',
				at: near(['vpn', {}], ['vpnapp', { n: 2 }], { tap: 'pc:vpn', beams: ON }),
				hold: 2600,
				after: near(['vpn', { on: 1 }], ['vpnapp', { n: 2 }], { beams: ON }),
			},
			{
				t: 'Save the link for away from home', x: 'Do it now, while both are at home. Open Save link on the phone and copy the second link. Open it in a new tab, and add that page to the home screen.', h: 'Tap Copy next to the second link', tip: 'Only a trusted device has this link. Outside, the home link cannot load any more.',
				at: near(['live', {}], ['links', {}], { tap: 'dev:away', beams: ON }),
				hold: 2200,
				after: near(['live', {}], ['links', { done: 1 }], { beams: ON }),
			},
			{
				t: 'Try it before you leave', x: 'Turn off Wi-Fi on the phone, so that it uses mobile data. Then open the page you saved.', h: 'Tap the Deskreen icon', tip: 'The link works at home too, as long as the VPN is on.',
				at: near(['live', {}], ['apps', { vpn: 1, data: 1 }], { tap: 'dev:app' }),
				hold: 2400,
				after: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}]) }, { beams: WIDE }),
			},
		],
		end: { t: 'Distance is a detail', x: 'The road is ready. Next, take the mouse with you.', go: 'away-control' },
	},
	{
		id: 'away-control', plan: 'pro', group: 'devices', icon: 'pointer', min: 4,
		name: 'Control it from anywhere', line: 'Nobody at the desk, and your hand still on the mouse.',
		needs: 'A trusted device that reaches this computer',
		steps: [
			{
				t: 'Nobody is there to press Allow', x: 'At home you say yes on the computer. When you are away, nobody can. So you decide it now, for one device.', h: 'Click your phone in the list', tip: 'The list is under Trusted Devices, Manage trusted devices.',
				at: near(['known', {}], ['pic', {}], { tap: 'pc:mine', beams: ON }),
			},
			{
				t: 'Let it start without asking', x: 'The first setting lets this device ask for control. The second one lets it begin without a question.', h: 'Click the second switch', tip: 'Whoever holds this device then holds your computer. Turn it on only for your own device with a screen lock.',
				at: near(['perm', {}], ['pic', {}], { tap: 'pc:always', beams: ON }),
				hold: 3000,
				after: near(['perm', { on: 1 }], ['pic', {}], { beams: ON }),
			},
			{
				t: 'Let the picture start by itself', x: 'Share your entire screen with it once and keep that choice for next time. After that it opens without a click here.', h: 'Click Confirm', tip: 'Control needs an entire screen, never a single window.',
				at: near(['confirm', { real: 1, dflt: 'on', name: 'Phone' }], ['choosing', {}], { tap: 'pc:confirm', beams: WAIT }),
				after: near(['live', {}], ['pic', {}], { beams: ON }),
			},
			{
				t: 'Keep the computer awake', x: 'A sleeping computer does not answer. In its power settings, let it never sleep while it is plugged in.', h: 'Click Never', tip: 'Leave Deskreen open and the screen unlocked. Turn the monitor off instead of locking it.',
				at: near(['power', {}], ['pic', {}], { tap: 'pc:never', beams: ON }),
				hold: 2600,
				after: near(['rest', {}], ['pic', {}], { beams: ON }),
			},
			{
				t: 'Let Deskreen start by itself', x: 'The computer may restart while you are away. Under Settings, General, turn on Autostart on Login.', h: 'Click the switch', tip: 'After a restart somebody still has to sign in to the computer first.',
				at: near(['boot', {}], ['pic', {}], { tap: 'pc:boot', beams: ON }),
				hold: 2400,
				after: near(['boot', { on: 1 }], ['pic', {}], { beams: ON }),
			},
			{
				t: 'Now go out', x: 'In a café or on a train, turn on the VPN and open the page you saved.', h: 'Tap the Deskreen icon',
				at: far(['rest', {}], ['apps', { vpn: 1, data: 1 }], { tap: 'dev:app' }),
				after: far(['live', {}], ['pic', {}], { beams: WIDE }, 1),
			},
			{
				t: 'Touch the picture', x: 'A tap is a click. Press and hold for a right-click. Three fingers scroll, and the keyboard has its own button.', h: 'Move and click on the phone', free: 1,
				at: far(['live', { pill: 'rc' }], ['hands', {}], { rc: 1, beams: [['dev', 'pc', 'wide']] }, 1),
			},
			{
				t: 'Close it, and it is over', x: 'Close the page and nobody holds the mouse any more. Back home, Take back control stops it at once.', h: 'Click Take back control', tip: 'Lost the phone? Remove it under Trusted Devices and from your VPN account.',
				at: at({ pc: lap(['live', { pill: 'rc' }], SM), dev: side(['hands', {}]) }, { rc: 1, tap: 'pc:back', beams: [['dev', 'pc']] }),
				after: at({ pc: lap(['live', {}], SM), dev: side(['pic', {}]) }, { beams: ON }),
			},
		],
		end: { t: 'Your desk fits in your pocket', x: 'Send the file, close the app, check the result. Then finish your coffee.' },
	},
	{
		id: 'present', plan: 'teams', group: 'present', icon: 'presentation', min: 2,
		name: 'Your first presentation', line: 'One code, and the whole room follows.',
		needs: 'The slides you want to show',
		steps: [
			{
				t: 'You know this moment', x: 'Twelve people, one small screen, somebody in the back squints. A presentation puts your picture into every hand in the room.', h: 'Click Presentation',
				at: room(0, 'off', { pc: ['home', { hot: 'Presentation', n: 0 }], more: { tap: 'pc:way-presentation' } }),
			},
			{
				t: 'Choose what the room sees', x: 'One window is the calm choice. Your notes and your messages stay with you.', h: 'Click Application window',
				at: room(0, 'off', { pc: ['pick', {}], more: { tap: 'pc:window' } }),
			},
			{
				t: 'One last look', x: 'See exactly what your audience will see. Up to 25 people can watch.', h: 'Click Start presenting', tip: 'Nobody can see anything until you press this button.',
				at: room(0, 'off', { pc: ['start', {}], more: { tap: 'pc:start' } }),
			},
			{
				t: 'Show the code', x: 'Full screen for the projector, or print it for the tables. One code is for everyone.', h: 'Click Full screen',
				at: room(0, 'off', { pc: ['qr', { title: 'Presentation', badge: ['live', 'Live'], head: 'Scan to join', addr: 'deskreen.local/join', join: 1 }], more: { tap: 'pc:full' } }),
				hold: 2600,
				after: at({ big: { d: 'big', x: 100, y: 60, s: 0.84, z: 5, v: ['join', {}] } }, { bg: 'room' }),
			},
			{
				t: 'Watch them arrive', x: 'They scan and they are in. No app, no account, and you never have to press Allow.', h: 'Click the computer to change the slide', free: 1,
				at: room(1, 'pic', { pc: ['live', { pic: 'slide' }] }),
				beats: [[700, 2], [500, 3], [600, 4], [450, 5], [650, 6]].map(([ms, n]) => [ms, room(n, 'pic', { pc: ['live', { pic: 'slide' }] })]),
			},
			{
				t: 'End it with one button', x: 'Every device gets a friendly last page. Your own trusted devices stay connected.', h: 'Click Stop presenting',
				at: room(6, 'pic', { pc: ['live', { pic: 'slide', pill: 'stop' }], more: { tap: 'pc:stop' } }),
				hold: 2600,
				after: room(6, 'ended', { pc: ['home', { n: 0 }] }),
			},
		],
		end: { t: 'The room is yours', x: 'Do it once for yourself before the real thing. Your own phone makes a fine audience.' },
	},
	{
		id: 'audience', plan: 'teams', group: 'present', icon: 'users', min: 2,
		name: 'Know your audience', line: 'Names, viewers and notes only you can see.',
		steps: [
			{
				t: 'Ask for their names', x: 'With names, a list of phones turns into a list of people.', h: 'Turn on the switch',
				at: room(6, 'pic', { pc: ['names', {}], more: { tap: 'pc:names' } }),
				hold: 2600,
				after: room(6, 'name', { pc: ['names', { on: 1 }] }),
			},
			{
				t: 'See who is here', x: 'The bar on the Presentation page shows how full the room is.', h: 'Click the viewers bar',
				at: room(6, 'pic', { names: 1, pc: ['strip', {}], more: { tap: 'pc:strip' } }),
			},
			{
				t: 'Guests and your own devices', x: 'Presentation marks a guest. Trusted marks a device of yours. Disconnect works for each of them.', h: 'Press Next', free: 1,
				at: room(6, 'pic', { names: 1, pc: ['list', { tabs: [['g', 'Viewers', 6], ['t', 'Trusted', 1]], tab: 'g', rows: [{ key: 'a', name: 'Ava', sub: 'iPhone', kind: 'guest', off: 1 }, { key: 'b', name: 'Jonas', sub: 'Tablet', ic: 'tablet', kind: 'guest', off: 1 }, { key: 'c', name: 'Mila', sub: 'Android phone', kind: 'guest', off: 1 }] }] }),
			},
			{
				t: 'Your notes, only for you', x: 'Trusted Devices can run at the same time. Slides for the room, notes on the tablet in your hand.', h: 'Click Trusted Devices',
				at: at({ pc: lap(['both', {}], { x: 30, y: 70, s: 0.84 }), wall: { d: 'wall', x: 472, y: 40, s: 0.72, z: 2, v: ['pic', { pic: 'slide' }], name: 'The room' }, dev: tab(['off', {}], { x: 474, y: 330, s: 0.94, name: 'Your tablet' }) }, { bg: 'room', tap: 'pc:both', beams: [['pc', 'wall', 'wide']] }),
			},
			{
				t: 'Calm looks good on you', x: 'You read your notes. The room sees only the slide.', h: 'Click the computer to change the slide', free: 1,
				at: at({ pc: lap(['live', { pic: 'slide' }], { x: 30, y: 70, s: 0.84 }), wall: { d: 'wall', x: 472, y: 40, s: 0.72, z: 2, v: ['pic', { pic: 'slide' }], name: 'The room' }, dev: tab(['pic', { pic: 'notes', still: 1 }], { x: 474, y: 330, s: 0.94, name: 'Your tablet' }) }, { bg: 'room', beams: [['pc', 'wall', 'wide'], ['pc', 'dev']] }),
			},
		],
		end: { t: 'You run the room', x: 'Names on the list, notes in your hand, one button to stop.' },
	},
	{
		id: 'cursor', plan: 'community', group: 'more', icon: 'pointer', min: 1,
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
		id: 'quality', plan: 'community', group: 'more', icon: 'adjustments-horizontal', min: 1,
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
		id: 'prompter', plan: 'community', group: 'more', icon: 'flip-vertical', min: 2,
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
		id: 'offgrid', plan: 'community', group: 'more', icon: 'wifi-off', min: 1,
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
	{ id: 'devices', key: 'tutorials-group-devices' },
	{ id: 'present', key: 'tutorials-group-present' },
	{ id: 'more', key: 'tutorials-group-more' },
];

/** The next tutorial after one is done: how to share first, then what the bigger plans are best at. */
export const ORDER: readonly string[] = [
	...new Set([
		'hello',
		'first-share',
		'tv',
		'one-window',
		'second-monitor',
		'control',
		'present',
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

/** the step with the best picture, where it is not the last one */
const BEST_STEP: Record<string, number> = {
	control: 2,
	'away-control': 6,
	present: 4,
	'home-iphone': 3,
	'home-android': 3,
	'home-computer': 2,
};

/** The last press of "away" brings the picture, so that one shows what came after it. */
export const lastView = ({ id, steps }: TutorialDef): StageScene =>
	(id === 'away' && steps[steps.length - 1].after) ||
	stepPreview(steps[BEST_STEP[id] ?? steps.length - 1]);

const closingScenes = new Map(
	TUTORIALS.map((tutorial) => [
		tutorial.id,
		{ ...lastView(tutorial), tap: null, hold: 1 },
	]),
);

/** The picture of a finished tutorial, always the same object, so nothing is drawn twice. */
export const getClosingScene = (id: string): StageScene =>
	closingScenes.get(id) ?? lastView(TUTORIALS[0]);

/** the tutorial that shows a plan best */
export const FIRST_OF_PLAN = {
	pro: 'second-monitor',
	teams: 'present',
} as const;
