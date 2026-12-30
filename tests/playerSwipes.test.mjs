import assert from 'node:assert/strict';
import test from 'node:test';
import { attachPlayerSwipes } from '../src/client-viewer/src/components/PlayerControlPanel/playerSwipes.ts';

test('Touch swipes reveal and hide controls, switch Video and Menu, and respect scrolling and pinch', t => {
	const saved = { Element: globalThis.Element, window: globalThis.window };
	t.after(() => Object.assign(globalThis, saved));
	let bottom = true;
	globalThis.window = { matchMedia: () => ({ matches: bottom }) };
	globalThis.Element = class {
		constructor(...selectors) { this.selectors = selectors; }
		closest(query) { return query.split(', ').some(s => this.selectors.includes(s)) ? this : null; }
	};
	const handlers = new Map();
	const root = {
		addEventListener: (type, f) => handlers.set(type, f),
		removeEventListener: (type, f) => { if (handlers.get(type) === f) handlers.delete(type); },
		querySelector: () => null,
	};
	const actions = [];
	const bind = picture => attachPlayerSwipes(root, picture, action => actions.push(action));
	const detach = bind(true);
	function swipe(target, x, y, { fingers = 1, duration = 250, cancel = false } = {}) {
		const touch = { identifier: 42, clientX: 0, clientY: 0 };
		handlers.get('touchstart')({ target, touches: Array(fingers).fill(touch), timeStamp: 0 });
		if (cancel) handlers.get('touchcancel')();
		let prevented = false;
		handlers.get('touchend')({
			changedTouches: [{ ...touch, clientX: x, clientY: y }], touches: [], timeStamp: duration,
			cancelable: true, preventDefault() { prevented = true; },
		});
		assert.equal(prevented, actions.length > 0, 'only a recognized gesture consumes the click');
		return actions.pop();
	}
	const tab = new Element('.vw-tab');
	const video = new Element('#video-container');
	const bar = new Element('.vw-bar');
	const menu = Object.assign(new Element('.vw-bar', '[data-swipe-panel]'), { dataset: { swipePanel: 'menu' } });
	const panel = Object.assign(new Element('.vw-panel', '.vw-panel-b'), { scrollHeight: 300, clientHeight: 100, scrollTop: 40 });
	assert.equal(swipe(tab, 0, -70), 'show');
	assert.equal(swipe(video, 0, -70), 'show');
	assert.equal(swipe(bar, 0, 60), 'hide');
	assert.equal(swipe(bar, 0, -60), 'video');
	assert.equal(swipe(menu, 0, -60), 'menu');
	assert.equal(swipe(bar, -85, 10), 'menu');
	assert.equal(swipe(panel, 80, 5), 'video');
	assert.equal(swipe(panel, 0, 90), undefined);
	panel.scrollTop = 0;
	assert.equal(swipe(panel, 0, 90), 'close');
	bottom = false;
	assert.equal(swipe(tab, 0, 70), 'show');
	assert.equal(swipe(bar, 0, -60), 'hide');
	assert.equal(swipe(panel, 0, -90), undefined);
	panel.scrollTop = 200;
	assert.equal(swipe(panel, 0, -90), 'close');
	for (const target of [new Element('.vw-panel', 'input'), new Element('.vw-panel.is-scrs'), new Element('.vw-ov')]) {
		assert.equal(swipe(target, 80, 0), undefined);
	}
	for (const options of [{ fingers: 2 }, { duration: 1000 }, { cancel: true }]) {
		assert.equal(swipe(tab, 0, 70, options), undefined);
	}
	assert.equal(swipe(bar, 60, 55), undefined);
	assert.equal(swipe(tab, 1, 5), undefined);
	detach();
	assert.equal(handlers.size, 0);
	const stop = bind(false);
	assert.equal(swipe(video, 0, 70), undefined, 'remote control keeps the picture');
	assert.equal(swipe(tab, 0, 70), 'show');
	stop();
});
