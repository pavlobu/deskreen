const ANSWER_TIMEOUT_MS = 4000;

/**
 * Loads the page again if the host answers, and reports whether it did.
 * Without that check a host that is gone would leave the browser's own error page.
 */
export default async function reloadPage(): Promise<boolean> {
	const request = new AbortController();
	const timer = window.setTimeout(() => request.abort(), ANSWER_TIMEOUT_MS);
	try {
		await fetch(window.location.href, {
			cache: 'no-store',
			signal: request.signal,
		});
	} catch {
		return false;
	} finally {
		window.clearTimeout(timer);
	}
	window.location.reload();
	return true;
}
