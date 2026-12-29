import type React from 'react';
import { useSyncExternalStore } from 'react';
import {
	dismissToast,
	getToastsSnapshot,
	subscribeToasts,
	type ToastTone,
} from './toastStore';
import Icon, { type IconName } from './Icon';

const TONE_ICON: Record<ToastTone, IconName> = {
	info: 'info-circle',
	ok: 'circle-check',
	warn: 'alert-triangle',
	err: 'alert-triangle',
};

export const Toasts: React.FC = () => {
	const items = useSyncExternalStore(subscribeToasts, getToastsSnapshot);

	if (items.length === 0) return null;

	return (
		<ul className="dk-toasts" aria-live="polite" aria-atomic="false">
			{items.map((item) => (
				<li
					key={item.id}
					className={`dk-toast dk-toast--${item.tone}`}
					role="status"
				>
					<span className="dk-toast__icon" aria-hidden="true">
						<Icon name={TONE_ICON[item.tone]} size={20} />
						<i />
					</span>
					<div className="dk-toast__body">
						<div className="dk-toast__text">{item.message}</div>
					</div>
					<button
						type="button"
						className="dk-toast__close"
						aria-label="Dismiss"
						onClick={() => dismissToast(item.id)}
					>
						<Icon name="x" size={14} />
					</button>
					<span className="dk-toast__bar" aria-hidden="true" />
				</li>
			))}
		</ul>
	);
};

export default Toasts;
