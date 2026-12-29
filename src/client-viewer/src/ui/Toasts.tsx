import type React from 'react';
import { useSyncExternalStore } from 'react';
import {
	getViewerToastSnapshot,
	subscribeViewerToast,
	type ViewerToastTone,
} from './toastStore';
import Icon, { type ViewerIconName } from './Icon';

const TONE_ICON: Record<ViewerToastTone, ViewerIconName> = {
	ok: 'circle-check',
	warn: 'alert-triangle',
	info: 'info-circle',
};

const Toasts: React.FC = () => {
	const toast = useSyncExternalStore(
		subscribeViewerToast,
		getViewerToastSnapshot,
	);
	if (!toast) return null;

	return (
		<div className="vw-toast" role="status" aria-live="polite">
			<Icon name={TONE_ICON[toast.tone]} size={20} />
			<span>{toast.message}</span>
		</div>
	);
};

export default Toasts;
