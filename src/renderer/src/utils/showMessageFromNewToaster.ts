import { showToast, type ToastTone } from '@renderer/ui/toastStore';

export async function showMessageFromNewToaster(
	msg: string,
	tone: ToastTone = 'ok',
): Promise<void> {
	showToast(msg, tone, 5000);
}
