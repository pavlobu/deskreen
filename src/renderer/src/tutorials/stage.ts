// The drawn stage of the tutorials, the same as in the new Deskreen: drawn host laptop, viewer devices, live pointer sync, and clickable controls.
import { Art } from './art';
import type { StageScene, StageThing } from './content';

const W = 800;
const H = 620;
const SVG = 'http://www.w3.org/2000/svg';

type Child = Node | string | number | boolean | null | undefined | Child[];
type Props = Record<string, unknown> | null;
type RowSpec = { key: string; name: string; sub?: string; ic?: string; kind?: string; wait?: number; src?: number; off?: number; rc?: number; gone?: number };

export interface StageController {
	show: (next: StageScene) => void;
	el: HTMLElement;
	focusTarget: () => void;
	hit: () => void;
	theme: (mode: 'dark' | 'light') => void;
	stop: () => void;
}

export interface StageOptions {
	theme?: 'dark' | 'light';
	calm?: boolean;
	live?: boolean;
	thumb?: boolean;
	act?: (() => void) | null;
	hint?: (() => string) | null;
}

const put = <T extends Element>(el: T, kids: Child[]): T => {
	for (const item of kids) {
		if (Array.isArray(item)) put(el, item);
		else if (item != null && item !== false && item !== true) el.append(typeof item === 'number' ? String(item) : item);
	}
	return el;
};

function h(name: string, propsOrChild?: Props | Child, ...rest: Child[]): HTMLElement {
	const [tag, ...cls] = name.split('.');
	const el = document.createElement(tag || 'div');
	if (cls.length) el.className = cls.join(' ');
	let props: Props = null;
	const kids: Child[] = [...rest];
	if (propsOrChild && typeof propsOrChild === 'object' && !(propsOrChild instanceof Node) && !Array.isArray(propsOrChild)) {
		props = propsOrChild as Props;
	} else if (propsOrChild !== undefined) {
		kids.unshift(propsOrChild as Child);
	}
	for (const [k, v] of Object.entries(props || {})) {
		if (v == null || v === false) continue;
		if (k === 'style' && typeof v === 'object') {
			for (const [n, x] of Object.entries(v as Record<string, string | number>)) {
				el.style.setProperty(n, String(x));
			}
		} else if (k === 'on' && typeof v === 'object') {
			for (const [n, f] of Object.entries(v as Record<string, EventListener>)) {
				el.addEventListener(n, f);
			}
		} else {
			el.setAttribute(k, v === true ? '' : String(v));
		}
	}
	return put(el, kids);
}

function s(tag: string, attrs?: Record<string, string | number | null | undefined>, ...kids: Child[]): SVGElement {
	const el = document.createElementNS(SVG, tag);
	for (const [k, v] of Object.entries(attrs || {})) {
		if (v != null) el.setAttribute(k, String(v));
	}
	return put(el, kids);
}

const icon = (name: string, size?: number) => s(
	'svg',
	{ viewBox: '0 0 24 24', width: size || 20, height: size || 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
	(Art.icons[name] || []).map((d) => s('path', { d })),
);

let made = 0;
function logo(size: number) {
	const id = `wdk${++made}`;
	const stops = (l: [number, string][]) => l.map(([o, c]) => s('stop', { offset: o, 'stop-color': c }));
	return s(
		'svg',
		{ viewBox: '0 0 1024 1024', width: size, height: size, 'aria-hidden': 'true' },
		s('defs', {}, s('linearGradient', { id, x1: 355, x2: 901, y1: 0, y2: 0, gradientUnits: 'userSpaceOnUse' }, stops([[0, '#0156FC'], [0.5, '#2A69F8'], [1, '#7290F9']]))),
		s('rect', { width: 1024, height: 1024, rx: 229, fill: '#050E23' }),
		['#2CF1E4', '#82E3D6', '#0C847F', `url(#${id})`].map((fill, i) => s('path', { d: Art.logo[i], fill })),
		s('rect', { x: 718.8, y: 458.3, width: 28.6, height: 107.4, rx: 14.3, fill: '#1778FA' }),
	);
}

const qr = () => {
	const l = logo(5);
	l.setAttribute('x', '10');
	l.setAttribute('y', '10');
	return h(
		'.qr',
		s(
			'svg',
			{ viewBox: '0 0 25 25', 'aria-hidden': 'true' },
			s('path', { d: Art.qr[0], fill: '#11131A', 'fill-rule': 'evenodd' }),
			s('path', { d: Art.qr[1], fill: '#11131A' }),
			s('rect', { x: 9.5, y: 9.5, width: 6, height: 6, rx: 1.5, fill: '#fff' }),
			l,
		),
	);
};

let words: Record<string, string> = {};
const T = (text: string) => words[text] || text;
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

const bars = (list: number[]) => list.map((v) => h('i', { style: { height: `${v}%` } }));
const lines = (list: [number, string?][]) => list.map((v) => h(`i${v[1] ? `.${v[1]}` : ''}`, { style: { width: `${v[0]}%` } }));
const slide = () => [
	h('.p-slide.n1', h('small', T('Q4 review')), h('b', T('Growth that compounds')), h('.p-chart', bars([28, 44, 38, 60, 76, 100]))),
	h('.p-slide.n2', h('small', T('Next year')), h('b', T('Three new cities')), h('.p-map', h('i'), h('i'), h('i'))),
];
const windowed = (title: string, kind: string, ...body: Child[]) => h('.p-win', h('.p-bar', h('i'), h('i'), h('i'), h('span', title)), h(`.p-body.${kind}`, ...body));
const notes = () => windowed(T('Talking points'), 'k-notes', h('b', T('Talking points')), lines([[82], [66], [74], [52], [70]]));
const chat = () => windowed(T('Messages'), 'k-chat', lines([[72], [52, 'me'], [64], [40, 'me']]));
const layers = () => windowed(T('Layers'), 'k-layers', ['a', 'b', 'c', 'd'].map((c) => h(`span.${c}`, h('i'), h('em'))));
const palette = () => windowed(T('Colors'), 'k-colors', ['#2CF1E4', '#38D6F0', '#4C8DFF', '#6683FF', '#9B5CF6', '#ED7599', '#FFA671', '#FFD58A', '#3DD68C', '#F0F2F9', '#6B7394', '#1C2140'].map((c) => h('i', { style: { background: c } })));
const task = () => h('.p-task', h('i'), h('i'), h('i'), h('i'), h('i'));
const mini = (x: number, y: number, w: number, node: Child) => h('.p-mini', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%` } }, node);
const lake = () => {
	const id = `wlk${++made}`;
	return s(
		'svg',
		{ class: 'p-lake', viewBox: '0 0 320 200', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
		s(
			'defs',
			{},
			s('linearGradient', { id: `${id}a`, x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#241E63' }), s('stop', { offset: 0.5, 'stop-color': '#C75C93' }), s('stop', { offset: 1, 'stop-color': '#FFC07E' })),
			s('linearGradient', { id: `${id}b`, x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#E98B8B' }), s('stop', { offset: 1, 'stop-color': '#3B2C7C' })),
		),
		s('rect', { width: 320, height: 130, fill: `url(#${id}a)` }),
		s('circle', { cx: 214, cy: 92, r: 17, fill: '#FFE7B8' }),
		s('path', { d: 'M0 126 46 74l26 26 40-50 48 62 30-30 42 40 30-22 58 32v10H0z', fill: '#5B3D92' }),
		s('path', { d: 'M0 130v-14l40-20 44 26 52-30 58 34 60-22 66 26z', fill: '#35276E' }),
		s('rect', { y: 128, width: 320, height: 72, fill: `url(#${id}b)` }),
		s('path', { d: 'M196 138h36M186 150h54M200 162h30M206 174h20', stroke: '#FFE1B0', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.75 }),
	);
};

const SECOND_WINS: Record<string, () => HTMLElement> = { notes, layers, palette, chat };
const PIC: Record<string, (p: Record<string, unknown>) => HTMLElement> = {
	desk: (p) => h('.p-desk.d1', mini(5, 7, 54, windowed('PowerPoint', 'k-slide', slide())), mini(62, 27, 33, chat()), p.folder ? mini(47, 40, 42, windowed(T('Photos'), 'k-slide', lake())) : null, p.toast ? h('.p-toast', h('b', 'Alex'), h('span', T('Are we still on for 3?'))) : null, task()),
	slide: () => h('.p-full', slide()),
	photo: () => h('.p-full', lake()),
	notes: () => h('.p-full', notes()),
	empty: (p) => h('.p-desk.d2', h('span.p-tag', T(str(p.tag)))),
	second: (p) => h('.p-desk.d2', mini(14, 12, 72, (SECOND_WINS[str(p.win, 'notes')] || notes)()), h('span.p-tag', T(str(p.tag)))),
	'win-layers': () => h('.p-full', layers()),
	script: (p) => {
		const all = [h('b', T('Good evening, and welcome.')), h('span', T('Tonight we look at three ideas.')), h('span', T('The first one began on a kitchen table.')), h('span', T('The second one needed a train ride.')), h('span', T('And the third one is in this room.'))];
		return h('.p-script' + (p.flip ? '.flip' : '') + (p.line ? '.moved' : ''), all.slice(Number(p.line) || 0, (Number(p.line) || 0) + 3));
	},
	text: (p) => h(`.p-text${p.soft ? '.soft' : ''}`, h('b', T('Terms, page 4')), lines([[92], [84], [96], [70], [88], [60]]), h('em', 'Aa 8 pt')),
};

const cursor = () => h('.p-cur', { 'aria-hidden': 'true' }, h('i'), s('svg', { viewBox: '0 0 24 24' }, s('path', { d: 'M4 2.5 20 12l-7.2 1.6L9.6 20.5z', fill: '#fff', stroke: '#101424', 'stroke-width': 1.6, 'stroke-linejoin': 'round' })));
const btn = (k: string, kind: string, text: string, ic?: string) => h(`button.u-b.${kind}`, { type: 'button', 'data-k': k, tabindex: -1 }, ic ? icon(ic, 15) : null, h('span', T(text)));
const sw = (k: string, on: unknown) => h(`button.u-sw${on ? '.on' : ''}`, { type: 'button', 'data-k': k, tabindex: -1, 'aria-label': T('Switch') }, h('i'));
const page = (title: string, badge: [string, string] | HTMLElement | null, ...body: Child[]) => h('.u', h('.u-h', logo(18), h('b', T(title)), h('em'), badge ? (badge instanceof Node ? badge : h(`span.u-st.${badge[0]}`, h('i'), T(badge[1]))) : null), h('.u-m', body));
const dialog = (...body: Child[]) => h('.u.is-dim', h('.u-d', body));
const tile = (ic: string, kind?: string) => h(`span.u-t${kind ? `.${kind}` : ''}`, icon(ic, 18));
const pic = (kind: string, p?: Record<string, unknown>, live?: boolean) => {
	const n = h(`.pic${live ? '.live' : ''}${kind === 'desk' ? '' : '.one'}`, (PIC[kind] || PIC.desk)(p || {}));
	if (live) n.append(cursor());
	return n;
};
const tag = (kind: string, text: string) => h(`span.u-tag.${kind}`, T(text));

// a plain window of a private network, drawn by us: first the button, then the devices that are in it
const vpnWindow = (box: HTMLElement, n: number): HTMLElement => {
	box.append(h('.v-h', icon('world', 15), h('b', T('Tailscale')), n ? h('span.v-on', h('i'), T('Connected')) : null));
	box.append(n
		? h('.v-l', [['This computer', 'device-desktop'], ['Phone', 'device-mobile']].slice(0, n).map(([name, ic]) => h('.v-r', icon(ic, 16), h('b', T(name)), h('i'))))
		: h('.v-m', h('span', icon('shield-check', 24)), h('b', T('Your private network')), h('small', T('Only your own devices are in it.')), btn('login', 'p', 'Log in')));
	return box;
};

const COMPUTER: Record<string, (p: Record<string, unknown>) => HTMLElement> = {
	qr: (p) => page(str(p.title, 'Trusted Devices'), (p.badge as [string, string] | undefined) || ['on', 'Ready'], h('.u-qr', h('div', { 'data-k': 'qr' }, qr()), h('div', h('b', T(str(p.head, 'Scan to connect'))), h('small', T('or type this address')), h(`code${p.addr2 ? '' : '.hot'}`, { 'data-k': 'addr' }, str(p.addr, '192.168.1.24:3131')), p.addr2 ? h('code.hot', str(p.addr2)) : null, p.join ? h('.u-row', btn('full', 'g', 'Full screen', 'maximize'), btn('print', 'g', 'Print', 'printer')) : null))),
	ask: (p) => dialog(
		h('.u-dh', tile(str(p.ic, 'device-mobile'), 'hot'), h('div', h('b', T('Someone is trying to connect')), h('small', T('Do you allow this device to view your screen?')))),
		h('.u-dl', h('span', T('Device')), h('b', T(str(p.name, 'iPhone'))), h('span', T('IP address')), h('b.ip', str(p.ip, '192.168.1.44'))),
		p.trust ? h('.u-tr', h('div', h('b', T('Allow future connections')), h('small', T('It will be added to your trusted devices.'))), sw('trust', p.trust === 'on')) : null,
		h('.u-row', btn('deny', 'd', 'Deny'), btn('allow', 'p', 'Allow', 'check')),
	),
	pick: () => h('.u', h('.u-m.mid', h('b.u-q', T('What should it see?')), h('.u-two', h('button.u-k', { type: 'button', 'data-k': 'screen', tabindex: -1 }, h('span', pic('desk')), h('b', T('Entire screen')), h('small', T('Everything on your display'))), h('button.u-k', { type: 'button', 'data-k': 'window', tabindex: -1 }, h('span', pic('slide')), h('b', T('Application window')), h('small', T('Share just one app')))))),
	windows: () => h('.u', h('.u-m.mid', h('b.u-q', T('Select an application window')), h('.u-three', [['slide', 'PowerPoint', 'w1'], ['photo', T('Photos'), 'w2'], ['notes', T('Talking points'), 'w3']].map(([k, n, key]) => h('button.u-k', { type: 'button', 'data-k': key, tabindex: -1 }, h('span', pic(k)), h('b', n)))))),
	confirm: (p) => page('Confirm', ['off', 'Not shared yet'], h('.u-cf', h('span', pic(str(p.pic, 'desk'))), h('div', h('b', T(str(p.name, 'iPhone'))), h('small', T(str(p.what, 'Entire screen'))), p.dflt ? h(`button.u-chk${p.dflt === 'on' ? '.on' : ''}`, { type: 'button', 'data-k': 'dflt', tabindex: -1 }, h('i', icon('check', 12)), h('span', T(p.real ? 'Share same screen source for this device when available' : 'Share the same source next time'))) : null, h('em')), btn('confirm', 'p.wide', p.real ? 'Confirm' : 'Confirm and start sharing', p.real ? 'check' : 'player'))),
	start: (p) => dialog(h('b.u-q', T('Start presenting on this network?')), h('.u-cf.st', h('span', pic('slide')), h('div', h('small', T('Who can watch')), h('b', T(str(p.who, 'Up to 25 viewers'))), h('small', T('Video quality')), h('.u-seg', ['Smooth', 'Automatic', 'Sharp'].map((n, i) => h(`span${i === 1 ? '.on' : ''}`, T(n))))), h('.u-row', btn('back', 'g', 'Back'), btn('start', 'p', 'Start presenting', 'player')))),
	live: (p) => {
		const n = h('.u-live', pic(str(p.pic, 'desk'), p, true));
		if (p.pill === 'msg') {
			n.append(h('button.u-pill.msg', { type: 'button', 'data-k': 'msg', tabindex: -1 }, icon('message', 14), T('Get a message')));
		} else if (typeof p.pill === 'string') {
			const key = p.pill === 'rc' ? 'back' : p.pill === 'change' ? 'change' : 'stop';
			const labels: Record<string, string> = { rc: 'Take back control', stop: 'Stop presenting', change: 'Change source' };
			n.append(h(`button.u-pill${p.pill === 'rc' ? '.rc' : ''}`, { type: 'button', 'data-k': key, tabindex: -1 }, h('i'), T(labels[p.pill] || p.pill)));
		}
		return n;
	},
	home: (p) => page('Deskreen', h('button.u-cnt', { type: 'button', 'data-k': 'count', tabindex: -1 }, icon('devices', 16), h('b', String(p.n == null ? 3 : p.n))), h('.u-ways', [['shield-check', 'Trusted Devices'], ['presentation', 'Presentation'], ['desktop-plus', 'Virtual Displays']].slice(0, num(p.ways, 3)).map(([ic, n]) => h(`button.u-way${p.hot === n ? '.hot' : ''}`, { type: 'button', 'data-k': `way-${n.split(' ')[0].toLowerCase()}`, tabindex: -1 }, tile(ic), h('b', T(n)), h('i'), h('i.sh'))))),
	list: (p) => {
		const meter = p.meter as [string, number] | undefined;
		const tabs = p.tabs as [string, string, number][] | undefined;
		const rows = (p.rows as RowSpec[] | undefined) || [];
		return page(
			'Connected Devices',
			p.rc ? h('button.u-cnt.rc', { type: 'button', tabindex: -1 }, icon('pointer', 16)) : null,
			meter ? h('.u-meter', h('small', T(meter[0])), h('span', h('i', { style: { width: `${meter[1]}%` } }))) : null,
			tabs ? h('.u-seg', tabs.map(([k, n, c]) => h(`button${p.tab === k ? '.on' : ''}`, { type: 'button', 'data-k': `tab-${k}`, tabindex: -1 }, `${T(n)} `, h('b', String(c))))) : null,
			h('.u-list', rows.map((r) => h(`.u-r${r.rc ? '.rc' : ''}${r.gone ? '.gone' : ''}`, tile(r.ic || 'device-mobile', r.kind === 'guest' ? 'gst' : 'tru'), h('div', h('b', T(r.name)), h('small', T(r.sub || ''))), tag(r.kind === 'guest' ? 'gst' : 'tru', r.kind === 'guest' ? 'Presentation' : 'Trusted'), h(`span.u-see${r.wait ? '.wait' : ''}`, { 'data-k': `${r.key}-see` }, h('i'), T(r.wait ? 'Waiting' : 'Viewing')), r.src ? btn(`${r.key}-src`, 'g', 'Change source') : null, r.off ? btn(`${r.key}-off`, 'x', 'Disconnect') : null, r.rc ? btn('back', 'a', 'Take back control') : null))),
		);
	},
	vd: (p) => {
		const count = num(p.n, 1);
		const to = p.to as string[] | undefined;
		return page(
			'Virtual Displays',
			null,
			h('.u-r.big', tile('desktop-plus', p.on ? 'hot' : ''), h('div', h('b', T('Enable Virtual Display')), h('small', T(p.on ? 'Your computer has one more screen' : 'Off'))), sw('vd', p.on)),
			p.on ? h('.u-list', Array.from({ length: count }, (_, i) => h('.u-r', h('span.u-t.num', String(i + 1)), h('div', h('b', `${T('Virtual display')} ${i + 1}`), h('small', (to?.[i] && T(to[i])) || '1920 × 1080')), i === count - 1 && !to?.[i] ? btn('share', 'p', 'Share to a device', 'share-up') : tag('tru', 'Showing it')))) : h('p.u-none', T('No extra screen yet')),
			p.on && p.more ? btn('more', 'g', 'Add a display', 'plus') : null,
		);
	},
	input: (p) => dialog(h('.u-dh', tile('pointer', 'warn'), h('div', h('b', T('Let this device control your computer?')), h('small', T('It can use your mouse and keyboard until it disconnects.')))), h('.u-dl', h('span', T('Device')), h('b', T(str(p.name, 'iPad'))), h('span', T('IP address')), h('b.ip', '192.168.1.31')), h('.u-row', btn('deny', 'd', 'Deny'), btn('allow', 'p', 'Allow control', 'check'))),
	vpn: (p) => page('Networking', null, h('.u-r.big', tile('world', p.on ? 'hot' : ''), h('div', h('b', T('Private VPN access')), h('small', T('Open Deskreen away from home'))), sw('vpn', p.on)), p.on ? h('.u-ok', h('i'), h('div', h('b', T('Ready on Tailscale')), h('code', 'studio-pc.ts.net:3131'), h('small', T('Wi-Fi keeps working at the same time.')))) : h('p.u-none', T('Off'))),
	pointer: (p) => page('Cursor Highlight', null, h('.u-r.big', tile('pointer', p.on ? 'hot' : ''), h('div', h('b', T('Highlight cursor')), h('small', T('Viewers see where you point'))), sw('hl', p.on)), p.on ? [h('.u-seg.full', ['Ring', 'Halo', 'Beacon'].map((n) => h(`button${p.style === n ? '.on' : ''}`, { type: 'button', 'data-k': `hl-${n}`, tabindex: -1 }, T(n)))), h('.u-sws', ['#38D6F0', '#6F8FF2', '#9B5CF6', '#3DD68C', '#F5B544', '#F0616D'].map((c, i) => h(`i${i ? '' : '.on'}`, { style: { background: c } })))] : null, h('.u-pv', pic('desk', {}, true))),
	quality: (p) => page('Video quality', null, h('.u-three.q', [['Smooth', 'Video and motion first'], ['Automatic', 'Good for most screens'], ['Sharp', 'Small text first']].map(([n, t]) => h(`button.u-k.txt${p.on === n ? '.on' : ''}`, { type: 'button', 'data-k': `q-${n}`, tabindex: -1 }, h('i'), h('b', T(n)), h('small', T(t))))), h('.u-bars', [['Sharpness', num(p.a)], ['Smooth motion', num(p.b)], ['Network use', num(p.c)]].map(([n, v]) => h('div', h('small', T(String(n))), h('span', [1, 2, 3, 4, 5].map((i) => h(`i${i <= Number(v) ? '.on' : ''}`))))))),
	names: (p) => page('Presentation', ['live', 'Live'], h('.u-r.big', tile('users', p.on ? 'hot' : ''), h('div', h('b', T('Ask viewers for their name')), h('small', T('They type it once, before they join.'))), sw('names', p.on)), h('.u-cf.sm', h('span', pic('slide', {}, true)))),
	strip: () => page('Presentation', ['live', 'Live'], h('.u-cf.sm.tall', h('span', pic('slide', {}, true))), h('button.u-strip', { type: 'button', 'data-k': 'strip', tabindex: -1 }, tile('users', 'gst'), h('div', h('b', T('Viewers')), h('span', h('i', { style: { width: '28%' } }))), h('.u-av', ['AV', 'JO', 'MB', '+4'].map((n) => h('i', n))), icon('chevron-right', 16))),
	both: (p) => page('Deskreen', null, h('.u-ways.two', h('.u-way.hot', tile('presentation', 'gst'), h('b', T('Presentation')), h('small.ok', h('i'), T('Live')), h('span.u-see', T('Slides for the room'))), h(`button.u-way${p.on ? '.hot' : ''}`, { type: 'button', 'data-k': 'both', tabindex: -1 }, tile('shield-check', 'tru'), h('b', T('Trusted Devices')), p.on ? h('small.ok', h('i'), T('Live')) : h('small', T('Off')), h('span.u-see', T('Notes for you'))))),
	server: (p) => page('Presentation', [p.on ? 'on' : 'off', p.on ? 'Venue is online' : 'Venue server not set up'], h('.u-r.big.srv', tile('server', p.on ? 'conf' : ''), h('div', h('b', p.on ? 'hall-a.venue.local' : T('Venue server')), h('small', T(p.on ? 'Guests join through this address.' : 'Install it on a computer in the hall.')))), p.on ? h('.u-qr.sm', h('div', qr()), h('div', h('b', T('Scan to join')), h('code.hot', 'hall-a.venue.local/join'), btn('start', 'p', 'Start presenting', 'player'))) : h('.u-row', btn('srv', 'p', 'Download venue server', 'download'))),
	wifi: (p) => h('.u', h('.u-m.mid', h('b.u-q', T('Networks')), h('.u-list.nar', [['Travel router', 'mine'], ['Campsite', ''], ['Lake house', '']].map(([n, k]) => h(`button.u-r${k && p.on ? '.onn' : ''}`, { type: 'button', 'data-k': k || 'other', tabindex: -1 }, tile('wifi', k && p.on ? 'hot' : ''), h('div', h('b', T(n)), h('small', T(k && p.on ? 'Connected, no internet' : 'Available')))))))),
	vpnapp: (p) => vpnWindow(h('.u'), num(p.n, 0)),
	known: () => page('Manage trusted devices', null, h('.u-list', [['mine', 'Phone', 'device-mobile', 'iPhone · 192.168.1.44'], ['other', 'Tablet', 'tablet', 'iPad · 192.168.1.31']].map(([k, n, ic, sub]) => h('button.u-r', { type: 'button', 'data-k': k, tabindex: -1 }, tile(ic, 'tru'), h('div', h('b', T(n)), h('small', sub)), icon('chevron-right', 16))))),
	perm: (p) => page('Phone', null, h('.u-r.big.long', h('div', h('b', T('Allow this device to request mouse control when sharing an entire screen'))), sw('ask', true)), h('.u-r.big.long', h('div', h('b', T('Always allow this device to control without asking again'))), sw('always', p.on)), p.on ? h('p.u-warn', T('Potentially insecure: anyone using this device can control your computer whenever it connects, without asking you first.')) : null),
	power: (p) => page('Power', null, h('.u-r.big', tile('plug'), h('div', h('b', T('Put the computer to sleep')), h('small', T('While it is plugged in')))), h('.u-seg.full', [['half', 'After 30 minutes'], ['hour', 'After 1 hour'], ['never', 'Never']].map(([k, n]) => h(`button${k === str(p.on, 'half') ? '.on' : ''}`, { type: 'button', 'data-k': k, tabindex: -1 }, T(n))))),
	boot: (p) => page('General', null, h('.u-r.big', tile('rocket', p.on ? 'hot' : ''), h('div', h('b', T('Autostart on Login')), h('small', T('Start Deskreen when you sign in.'))), sw('boot', p.on)), p.on ? h('.u-tray', icon('wifi', 14), logo(18)) : null),
	rest: () => h('.dark.u-rest', h('span', h('i'), T('Awake'))),
	off: () => h('.dark'),
};

const web = (addr: string, ...body: Child[]) => h('.w', h('.w-a', icon('lock', 11), h('span', addr)), h('.w-m', body));
const DEVICE: Record<string, (p: Record<string, unknown>) => HTMLElement> = {
	lock: () => h('.w-lock', h('b', '9:41'), h('span', T('Friday, 8 January')), h('i')),
	off: () => h('.dark'),
	camera: () => h('.w-cam', h('.w-vf', qr(), h('i.a'), h('i.b'), h('i.c'), h('i.d'), h('em')), h('span', T('Point at the code')), h('i.w-sh')),
	found: () => h('.w-cam', h('.w-vf.ok', qr(), h('i.a'), h('i.b'), h('i.c'), h('i.d')), h('button.w-open', { type: 'button', 'data-k': 'open', tabindex: -1 }, logo(16), T('Open Deskreen'))),
	wait: (p) => web(str(p.addr, '192.168.1.24:3131'), h('span.w-spin'), h('b', T('Allow this device on your computer')), h('small', T('This device')), h('code', str(p.ip, '192.168.1.44'))),
	choosing: (p) => web(str(p.addr, '192.168.1.24:3131'), h('span.w-ok', icon('check', 20)), h('b', T('Allowed')), h('small', T('Choose on the computer what to show.'))),
	typing: (p) => h('.w.tv', h(`.w-a.big${p.done ? '.done' : ''}`, { 'data-k': 'type' }, icon('world', 16), h('span.ty', str(p.text)), h('em')), p.keys ? h('.w-keys', Array.from('1234567890.:').map((c) => h('i', c))) : null),
	pic: (p) => {
		const n = pic(str(p.pic, 'desk'), p, !p.still);
		n.classList.add('on-dev');
		return n;
	},
	tvbar: (p) => h(`.w-tvb${p.full ? '.full' : ''}`, h('.w-a', icon('lock', 11), h('span', str(p.addr, '192.168.1.24:3131'))), h('.w-fit', pic(str(p.pic, 'desk'), p, true)), p.full ? null : h('.w-ctl', h('i'), h('button', { type: 'button', 'data-k': 'fs', tabindex: -1 }, icon('maximize', 15), T('Full screen')), h('i'))),
	save: (p) => web('deskreen.local', h('span.w-logo', logo(44)), h('b', T(p.done ? 'Bookmark saved' : 'Your personal link')), p.done ? h('span.w-ok', icon('check', 20)) : h('button.w-btn', { type: 'button', 'data-k': 'save', tabindex: -1 }, icon('bookmark', 15), T('Add Bookmark'))),
	name: (p) => web('deskreen.local/join', h('b', T('What is your name?')), h('.w-in', h('span', str(p.name)), h('em')), h('button.w-btn', { type: 'button', 'data-k': 'join', tabindex: -1 }, T('Join'))),
	nonet: () => web(T('No internet'), h('span.w-end', icon('wifi-off', 18)), h('b', T('You are offline')), h('small', T('and that is fine'))),
	vpnapp: (p) => vpnWindow(h('.w.w-vpn'), num(p.n, 0)),
	apps: (p) => h('.w-apps', p.vpn ? h('.w-stat', p.data ? icon('wifi-off', 12) : null, h('span', T('VPN'))) : null, ['#6F8FF2', '#3DD68C', '#F5B544', '#ED7599', '#9B5CF6', ''].map((c) => (c ? h('i', { style: { background: c } }) : h('span', { 'data-k': 'app' }, logo(40))))),
	links: (p) => web('192.168.1.24:3131', h('b', T('Save your link')), [['home', 'Your personal link', '192.168.1.24:3131/…'], ['away', 'Away from home, over Tailscale', 'studio-pc.ts.net:3131']].map(([k, n, a]) => h('.w-ln', h('small', T(n)), h('span', a), h(`button.w-btn${p.done && k === 'away' ? '.done' : ''}`, { type: 'button', 'data-k': k, tabindex: -1 }, icon(p.done && k === 'away' ? 'check' : 'copy', 13), T(p.done && k === 'away' ? 'Copied' : 'Copy'))))),
	touch: () => h('.w-flip', pic('desk', {}, true), h('.w-note', icon('pointer', 15), h('span', T('Touch the picture to ask for control')))),
	hands: () => h('.w-flip', pic('desk', {}, true), h('.w-strip', h('i', icon('keyboard', 14)), ['esc', 'tab', 'ctrl', 'shift'].map((k) => h('i', k)), h('i', icon('arrow-left', 12)), h('i', icon('arrow-right', 12)))),
	'away-none': () => web('deskreen.local', h('span.w-end', icon('wifi-off', 18)), h('b', T('Not found from here')), h('small', T('This is a different network.'))),
	join: () => h('.w-join', h('div', qr()), h('span', logo(34), h('b', T('Scan to join')), h('small', T('or open this address')), h('code', 'deskreen.local/join'))),
	's-ended': () => h('.w-s', h('span', icon('hand', 16))),
	's-name': (p) => h('.w-s', h('b', str(p.name))),
	ended: () => web('deskreen.local/join', h('span.w-end', icon('stop', 18)), h('b', T('The presentation has ended'))),
	safari: () => h('.w-flip.w-br', h('.w-half', pic('desk', {}, true)), h('.w-tools', h('i'), h('span', '192.168.1.24:3131'), h('button', { type: 'button', 'data-k': 'share', tabindex: -1, 'aria-label': T('Share') }, icon('share-up', 17)))),
	sheet: () => h('.w-flip.w-br', h('.w-half', pic('desk', {}, true)), h('.w-sheet', h('.w-sr', icon('bookmark', 14), T('Add Bookmark')), h('button.w-sr.hot', { type: 'button', 'data-k': 'home', tabindex: -1 }, icon('square-plus', 14), T('Add to Home Screen')), h('.w-sr', icon('printer', 14), T('Print')))),
	addhome: () => h('.w', h('.w-m', logo(44), h('b', 'Deskreen'), h('.w-lk', T('Open as Web App'), sw('web', true)), h('button.w-btn', { type: 'button', 'data-k': 'add', tabindex: -1 }, T('Add')))),
	chrome: (p) => h('.w-flip.w-br.is-top', h('.w-tools', h('span', p.pc ? 'deskreen.local:3131' : '192.168.1.24:3131'), h('button', { type: 'button', 'data-k': 'menu', tabindex: -1, 'aria-label': T('Menu') }, icon('dots-vertical', 17))), h('.w-half', pic('desk', {}, true)), p.menu ? h('.w-sheet', h('.w-sr', icon('plus', 14), T('New tab')), h('.w-sr', icon('bookmark', 14), T('Bookmarks')), h('button.w-sr.hot', { type: 'button', 'data-k': 'home', tabindex: -1 }, icon(p.pc ? 'app-window' : 'device-mobile', 14), p.pc ? T('Add to Dock') : T('Add to Home screen')), p.pc ? h('.w-sr', icon('download', 14), T('Install page as app')) : null) : null),
	install: () => h('.w', h('.w-m', logo(44), h('b', 'Deskreen'), h('button.w-btn', { type: 'button', 'data-k': 'install', tabindex: -1 }, T('Install')), h('.w-lk', T('Create shortcut')))),
	appmenu: () => h('.w-flip', pic('desk', {}, true), h('.w-sheet.w-menu', h('.w-sr', icon('bookmark', 14), T('Save link')), h('button.w-sr.hot', { type: 'button', 'data-k': 'conn', tabindex: -1 }, icon('plus', 14), T('New connection')), h('.w-sr', icon('world', 14), T('Language')))),
	newconn: (p) => h('.w', h('.w-m', h('b', T('New connection')), h('.w-in', h('span', '192.168.1.57:3131'), h('em')), h('button.w-btn', { type: 'button', 'data-k': 'go', tabindex: -1 }, T('Connect')), p.scan ? h('.w-lk', icon('qrcode', 15), T('Scan the QR code')) : null)),
	updated: () => h('.w-flip', pic('desk', {}, true), h('.w-new', icon('check', 14), T('Updated'))),
	flipset: (p) => h('.w-flip', pic('script', { flip: p.on, line: p.line }), h('.w-ctl', h(`button${p.on ? '.on' : ''}`, { type: 'button', 'data-k': 'flip', tabindex: -1 }, icon('flip', 15), T('Flip')))),
};

const phoneBody = () => [h('i.b-spk'), h('i.b-hl')];
const THING: Record<string, { w: number; h: number }> = {
	lap: { w: 500, h: 326 }, phone: { w: 150, h: 306 }, tab: { w: 300, h: 214 }, tabp: { w: 200, h: 272 },
	tv: { w: 420, h: 276 }, mon: { w: 380, h: 284 }, wall: { w: 440, h: 262 }, seat: { w: 130, h: 168 },
	win: { w: 190, h: 124 }, srv: { w: 116, h: 150 }, net: { w: 110, h: 92 }, crowd: { w: 760, h: 250 },
	rig: { w: 300, h: 340 }, place: { w: 360, h: 470 }, big: { w: 720, h: 460 },
};

const person = (n: number) => {
	const c = [['#7C8CFF', '#3A3F8F'], ['#5FD4E8', '#1F5C86'], ['#C48BFF', '#55338F'], ['#FF9DB6', '#8A3A6B'], ['#7FE3B4', '#22705E'], ['#FFC58A', '#94543A'], ['#9FB4F5', '#3C4C93']][n % 7];
	const id = `wpp${++made}`;
	return s(
		'svg',
		{ class: 'b-man', viewBox: '0 0 130 128', 'aria-hidden': 'true' },
		s('defs', {}, s('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': c[0] }), s('stop', { offset: 1, 'stop-color': c[1] }))),
		s('circle', { cx: 65, cy: 34, r: 24, fill: `url(#${id})` }),
		s('path', { d: 'M11 128c0-38 22-58 54-58s54 20 54 58z', fill: `url(#${id})` }),
	);
};

function build(kind: string, o: StageThing): Child[] {
	if (kind === 'lap') return [h('.b-lid', h('.scr')), h('.b-base', h('i'))];
	if (kind === 'phone') return [h('.b-ph', h('.scr'), phoneBody())];
	if (kind === 'tab' || kind === 'tabp') return [h('.b-tab', h('.scr'), h('i.b-hl'))];
	if (kind === 'tv') return [h('.b-tv', h('.scr')), h('.b-leg')];
	if (kind === 'mon') return [h('.b-tv', h('.scr')), h('.b-neck')];
	if (kind === 'wall') return [h('.b-wall', h('.scr')), h('.b-rays')];
	if (kind === 'big') return [h('.b-wall', h('.scr'))];
	if (kind === 'seat') return [person(o.who || 0), h(`.b-st.${o.dev || 'phone'}`, h('.scr')), h('span.b-nm', o.tag || '')];
	if (kind === 'win') return [h('.b-win', h('.scr'))];
	if (kind === 'srv') return [h('.b-srv', h('i'), h('i'), h('i'), h('span', icon('server', 26)))];
	if (kind === 'net') return [h('.b-net', h('i'), h('i'), h('span', icon('wifi', 22)))];
	if (kind === 'place') return [h('.b-pl', h('span', icon(o.ic || 'home', 18), h('b', T(o.text || ''))))];
	if (kind === 'rig') return [h('.b-rig', h('.b-glass', h('.scr')), h('.b-lens', h('i')), h('.b-tray', h('.scr2')), h('.b-pole'))];
	if (kind === 'crowd') {
		const n = h('.b-crowd');
		[13, 15, 17, 19].forEach((c, r) => {
			const line = h('.b-line', { style: { '--r': r } });
			for (let i = 0; i < c; i += 1) {
				line.append(h(`i${(i * 7 + r * 3) % 5 === 0 ? '.t' : (i + r) % 4 === 0 ? '.l' : ''}`, { style: { '--d': `${Math.abs(i - c / 2) * 45 + r * 170}ms` } }));
			}
			n.append(line);
		});
		return [n];
	}
	return [];
}

function reducedMotion(): boolean {
	try {
		return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
	} catch {
		return false;
	}
}

interface MountedThing {
	kind: string;
	el: HTMLElement;
	scr: HTMLElement | null;
	view: string;
	now: StageThing;
}

function create(host: HTMLElement, options: StageOptions = {}): StageController {
	const o = { theme: 'dark' as 'dark' | 'light', calm: false, live: true, thumb: false, act: null as (() => void) | null, hint: null as (() => string) | null, ...options };
	const calm = () => o.calm || reducedMotion();
	const beams = s('svg', { class: 'st-beams', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
	const gid = `wbm${++made}`;
	beams.append(s('defs', {}, s('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: 0, x2: W, y1: 0, y2: 0 }, s('stop', { offset: 0, 'stop-color': '#2CF1E4' }), s('stop', { offset: 0.45, 'stop-color': '#3B7BFF' }), s('stop', { offset: 1, 'stop-color': '#A98BFF' }))));
	const back = h('.st-back', h('i.a'), h('i.b'), h('i.floor'));
	const things = h('.st-things');
	const root = h('.st', { translate: 'no', style: { width: `${W}px`, height: `${H}px` } }, back, beams, things);
	host.append(root);

	const on: Record<string, MountedThing> = {};
	const waits = new Set<number>();
	let state: StageScene | null = null;
	let frame = 0;
	let held = 0;
	let first = true;
	let tapped: HTMLElement | null = null;
	let linesList: SVGElement[] = [];

	const later = (f: () => void, ms: number) => {
		const id = window.setTimeout(() => {
			waits.delete(id);
			f();
		}, calm() ? 0 : ms);
		waits.add(id);
		return id;
	};

	const at = { x: 34, y: 42 };
	const WALK: [number, number][] = [[34, 42], [22, 28], [44, 34], [52, 58], [28, 62], [40, 22]];
	let leg = 0;
	let t0 = 0;
	let from: [number, number] = [34, 42];
	const move = (x: number, y: number) => {
		at.x = x;
		at.y = y;
		root.style.setProperty('--cx', x.toFixed(2));
		root.style.setProperty('--cy', y.toFixed(2));
	};
	const press = () => {
		root.classList.remove('is-hit');
		void root.offsetWidth;
		root.classList.add('is-hit');
	};
	const walk = (now: number) => {
		frame = window.requestAnimationFrame(walk);
		if (held > now) {
			from = [at.x, at.y];
			t0 = now;
			return;
		}
		if (!t0) t0 = now;
		const p = Math.min(1, (now - t0) / 1500);
		const e = p < 0.5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2;
		const to = WALK[leg % WALK.length];
		if (p < 1) move(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e);
		else if (now - t0 > 2300) {
			from = to;
			leg += 1;
			t0 = now;
			if (leg % 3 === 0) press();
		}
	};
	move(34, 42);
	if (o.live && !calm()) frame = window.requestAnimationFrame(walk);
	const flip = () => root.classList.toggle('is-next');
	const over = (e: Event) => {
		const targetEl = e.target instanceof Element ? e.target : null;
		const p = targetEl?.closest(root.classList.contains('is-rc') ? '.pic.live' : '.sd-lap .pic.live, .sd-wall .pic.live') ?? null;
		return p && !targetEl?.closest('[data-k]') ? p : null;
	};
	root.addEventListener('pointermove', (e) => {
		const p = over(e);
		if (!p) return;
		const r = p.getBoundingClientRect();
		if (!r.width || !r.height) return;
		held = performance.now() + 2600;
		move(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
	});

	const place = (t: MountedThing, w: StageThing) => {
		const S = THING[w.d];
		t.el.style.width = `${w.turn ? S.h : S.w}px`;
		t.el.style.height = `${w.turn ? S.w : S.h}px`;
		t.el.style.setProperty('--k', (1 / (w.s || 1)).toFixed(3));
		t.el.style.transform = `translate(${w.x}px,${w.y}px) scale(${w.s || 1})`;
		t.el.style.zIndex = String(w.z || (w.d === 'place' ? 0 : w.d === 'seat' ? 2 : 3));
	};

	function look(t: MountedThing, w: StageThing) {
		if (!w.v) return;
		const [name, p] = w.v;
		const key = JSON.stringify(w.v);
		if (t.view === key) return;
		t.view = key;
		const make = (t.kind === 'lap' ? COMPUTER[name] : DEVICE[name]) || DEVICE[name] || COMPUTER[name];
		if (!make) return;
		[t.scr, t.el.querySelector<HTMLElement>('.scr2')].forEach((box, i) => {
			if (!box) return;
			const now = h('.v', make(i ? { ...p, ...(w.v2 || {}) } : p || {}));
			const old = [...box.children];
			box.append(now);
			if (!first && !calm()) {
				now.classList.add('is-in');
				window.requestAnimationFrame(() => window.requestAnimationFrame(() => now.classList.remove('is-in')));
			}
			for (const x of old) {
				x.classList.add('is-out');
				later(() => x.remove(), 320);
			}
		});
	}

	function drop(id: string) {
		const t = on[id];
		if (!t) return;
		delete on[id];
		t.el.classList.add('is-new');
		later(() => t.el.remove(), 420);
	}

	function thing(id: string, w: StageThing) {
		let t = on[id];
		if (t && t.kind !== w.d) {
			drop(id);
			t = undefined as unknown as MountedThing;
		}
		if (!t) {
			const el = h(`.sd.sd-${w.d}`, { 'data-id': id });
			put(el, build(w.d, w));
			if (!['seat', 'win', 'place', 'crowd'].includes(w.d)) el.append(h('span.sd-n'));
			t = on[id] = { kind: w.d, el, scr: el.querySelector('.scr'), view: '', now: w };
			place(t, { ...w, y: w.y + (w.d === 'place' ? 0 : 26) });
			el.classList.add('is-new');
			things.append(el);
			void el.offsetWidth;
			el.classList.remove('is-new');
		}
		place(t, w);
		t.now = w;
		t.el.className = `sd sd-${w.d}${w.cls ? ` ${w.cls}` : ''}${w.turn ? ' turn' : ''}`;
		const n = t.el.querySelector('.sd-n');
		if (n) n.textContent = w.name ? T(w.name) : '';
		if (w.d === 'seat') {
			const nm = t.el.querySelector('.b-nm');
			if (nm) nm.textContent = w.tag || '';
		}
		if (t.scr && w.v) look(t, w);
		return t;
	}

	const mid = (w: StageThing): [number, number] => {
		const S = THING[w.d];
		const k = w.s || 1;
		const cx = w.x + ((w.turn ? S.h : S.w) * k) / 2;
		const cy = w.y + (w.turn ? S.w : S.h) * k * (w.d === 'seat' ? 0.72 : 0.42);
		return [cx, cy];
	};

	function draw(list?: [string, string, string?][]) {
		const keep = linesList;
		linesList = [];
		(list || []).forEach(([a, b, kind], i) => {
			if (!on[a] || !on[b]) return;
			const [x1, y1] = mid(on[a].now);
			const [x2, y2] = mid(on[b].now);
			const up = Math.min(y1, y2) - Math.abs(x2 - x1) * 0.16 - 26;
			const d = `M${x1} ${y1}C${x1 + (x2 - x1) * 0.3} ${up} ${x1 + (x2 - x1) * 0.7} ${up} ${x2} ${y2}`;
			const key = d + (kind || '');
			const old = keep.find((g) => g.dataset.key === key);
			if (old) {
				linesList.push(old);
				return;
			}
			const g = s('g', { class: `bm ${kind || 'on'}`, 'data-key': key, 'data-pair': a + b }, s('path', { d, class: 'bm-g', stroke: `url(#${gid})` }), s('path', { d, class: 'bm-l', stroke: `url(#${gid})`, pathLength: 1 }), s('path', { d, class: 'bm-f', pathLength: 100 }));
			g.style.setProperty('--d', `${i * 90}ms`);
			beams.append(g);
			linesList.push(g);
		});
		for (const g of keep) {
			if (!linesList.includes(g)) g.remove();
		}
	}

	function target(): HTMLElement | null {
		const k = state?.tap;
		if (!k) return null;
		const [id, key] = k.split(':');
		const t = on[id];
		if (!t) return null;
		return key ? ([...t.el.querySelectorAll<HTMLElement>(`.v:not(.is-out) [data-k="${key}"]`)].pop() || t.el) : t.el;
	}

	function arm() {
		if (tapped) {
			tapped.classList.remove('is-tap');
			tapped.removeAttribute('role');
			tapped.removeAttribute('title');
			if (tapped.localName === 'button') tapped.tabIndex = -1;
			else tapped.removeAttribute('tabindex');
			tapped = null;
		}
		const el = target();
		if (!el) return;
		tapped = el;
		el.classList.add('is-tap');
		el.tabIndex = 0;
		const tip = o.hint ? o.hint() : '';
		if (tip) el.title = tip;
		if (el.localName !== 'button') {
			el.setAttribute('role', 'button');
			if (tip) el.setAttribute('aria-label', tip);
		}
	}

	const act = () => {
		if (tapped && o.act) o.act();
	};
	let drag: { w: HTMLElement; x: number; y: number; k: number; o: StageThing; far: boolean; dx: number } | null = null;
	root.addEventListener('pointerdown', (e) => {
		const targetEl = e.target instanceof Element ? e.target : null;
		const w = targetEl?.closest<HTMLElement>('.sd-win.is-tap');
		if (!w || !w.dataset.id) return;
		const k = root.getBoundingClientRect().width / W || 1;
		drag = { w, x: e.clientX, y: e.clientY, k, o: on[w.dataset.id].now, far: false, dx: 0 };
		w.setPointerCapture?.(e.pointerId);
		w.classList.add('is-drag');
	});
	root.addEventListener('pointermove', (e) => {
		if (!drag) return;
		const dx = (e.clientX - drag.x) / drag.k;
		const dy = (e.clientY - drag.y) / drag.k;
		drag.far = drag.far || Math.hypot(dx, dy) > 6;
		drag.dx = dx;
		drag.w.style.transform = `translate(${drag.o.x + dx}px,${drag.o.y + dy}px) scale(${drag.o.s || 1})`;
	});
	root.addEventListener('pointerup', () => {
		if (!drag) return;
		const d = drag;
		d.w.classList.remove('is-drag');
		if (d.far && Math.abs(d.dx) < 90 && d.w.dataset.id) {
			place(on[d.w.dataset.id], d.o);
			window.setTimeout(() => { drag = null; });
			return;
		}
		drag = null;
		act();
	});
	root.addEventListener('click', (e) => {
		const targetEl = e.target instanceof Element ? e.target : null;
		if (targetEl?.closest('.sd-win.is-tap')) {
			if (!drag) act();
			return;
		}
		if (tapped && targetEl && tapped.contains(targetEl)) {
			act();
			return;
		}
		if (over(e)) {
			press();
			if (!state?.hold) flip();
			return;
		}
		if (tapped) {
			tapped.classList.remove('is-nudge');
			void tapped.offsetWidth;
			tapped.classList.add('is-nudge');
		}
	});
	root.addEventListener('keydown', (e) => {
		if ((e.key === 'Enter' || e.key === ' ') && tapped && tapped.localName !== 'button' && e.target === tapped) {
			e.preventDefault();
			act();
		}
	});

	function show(next: StageScene) {
		state = next;
		for (const id of waits) window.clearTimeout(id);
		waits.clear();
		for (const x of things.querySelectorAll('.v.is-out')) x.remove();
		for (const x of things.querySelectorAll('.sd.is-new')) x.remove();
		root.className = `st${o.theme === 'light' ? ' is-light' : ''}${calm() ? ' is-calm' : ''}${next.hl ? ` hl hl-${next.hl}` : ''}${next.bg ? ` bg-${next.bg}` : ''}${next.rc ? ' is-rc' : ''}${o.thumb ? ' is-thumb' : ''}${root.classList.contains('is-next') && !next.reset ? ' is-next' : ''}`;
		const E = next.els;
		for (const id of Object.keys(on)) {
			if (!E[id]) drop(id);
		}
		for (const id of Object.keys(E)) thing(id, E[id]);
		if (first || calm()) draw(next.beams);
		else {
			draw((next.beams || []).filter(([a, b]) => linesList.some((g) => g.dataset.pair === a + b)));
			later(() => draw(next.beams), 380);
		}
		arm();
		first = false;
	}

	return {
		show,
		el: root,
		focusTarget: () => { tapped?.focus?.({ preventScroll: true }); },
		hit: () => {
			if (tapped) tapped.classList.add('is-done');
			press();
		},
		theme: (mode) => {
			o.theme = mode;
			root.classList.toggle('is-light', mode === 'light');
		},
		stop: () => {
			window.cancelAnimationFrame(frame);
			for (const id of waits) window.clearTimeout(id);
			waits.clear();
			root.remove();
		},
	};
}

export const Stage = {
	create,
	W,
	H,
	T,
	setWords: (w: Record<string, string>) => { words = w || {}; },
};
