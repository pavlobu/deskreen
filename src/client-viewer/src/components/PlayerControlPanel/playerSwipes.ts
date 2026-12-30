type Action = 'show' | 'hide' | 'close' | 'video' | 'menu';
type Start = {
	id: number;
	x: number;
	y: number;
	at: number;
	area: 'picture' | 'tab' | 'bar' | 'panel';
	tool: string | undefined;
	bottom: boolean;
	canDismiss: boolean;
};

// Use touch events so mouse drags remain clicks and the browser can still scroll a long sheet.
// Mirror the gesture at the top edge on tablets and landscape phones.
export function attachPlayerSwipes(root: HTMLElement, picture: boolean, apply: (action: Action) => void) {
	let start: Start | null = null;
	const cancel = () => { start = null; };
	const begin = (event: TouchEvent) => {
		cancel();
		if (event.touches.length !== 1 || !(event.target instanceof Element)) return;
		const target = event.target;
		if (target.closest('input, textarea, select, [role="slider"], .vw-ov, .vw-panel.is-scrs')) return;
		const panel = target.closest('.vw-panel, .vw-shade');
		const area = panel ? 'panel' : target.closest('.vw-bar') ? 'bar' : target.closest('.vw-tab') ? 'tab' : 'picture';
		if (area === 'picture' && (!picture || !target.closest('#video-container') ||
			target.closest('.remote-control, .vjs-control-bar') || root.querySelector<HTMLElement>('.player-wrapper')?.style.scale)) return;
		const touch = event.touches[0];
		const bottom = window.matchMedia('(max-width: 620px)').matches;
		const scroller = target.closest('.vw-panel-b, .vw-panel.is-menu');
		start = {
			id: touch.identifier, x: touch.clientX, y: touch.clientY, at: event.timeStamp, area, bottom,
			tool: target.closest<HTMLElement>('[data-swipe-panel]')?.dataset.swipePanel,
			canDismiss: !scroller || (bottom ? scroller.scrollTop <= 0 :
				scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1),
		};
	};
	const end = (event: TouchEvent) => {
		const from = start;
		cancel();
		const touch = event.changedTouches[0];
		if (!from || !touch || touch.identifier !== from.id || event.touches.length || event.timeStamp - from.at > 700) return;
		const dx = touch.clientX - from.x;
		const inward = (touch.clientY - from.y) * (from.bottom ? -1 : 1);
		let action: Action;
		if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(inward) * 1.5 && from.area !== 'picture') {
			action = dx < 0 ? 'menu' : 'video';
		} else if (Math.abs(inward) >= 32 && Math.abs(inward) > Math.abs(dx) * 1.5) {
			if (from.area === 'panel') {
				if (inward > 0 || !from.canDismiss) return;
				action = 'close';
			} else if (inward < 0) {
				action = 'hide';
			} else if (from.area === 'bar') {
				action = from.tool === 'menu' ? 'menu' : 'video';
			} else {
				action = 'show';
			}
		} else return;
		// Suppress the compatibility click on the original button after a swipe.
		if (event.cancelable) event.preventDefault();
		apply(action);
	};
	root.addEventListener('touchstart', begin, { passive: true });
	root.addEventListener('touchcancel', cancel);
	root.addEventListener('touchend', end, { passive: false });
	return () => {
		root.removeEventListener('touchstart', begin);
		root.removeEventListener('touchcancel', cancel);
		root.removeEventListener('touchend', end);
	};
}
