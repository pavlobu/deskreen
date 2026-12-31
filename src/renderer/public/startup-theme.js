// runs before the first paint, the app itself sets the same mark again in ui/theme.ts
(function () {
	var theme = null;
	try {
		theme = localStorage.getItem('deskreen_ce_theme');
	} catch (_error) {
		// no storage, then the look of the system counts
	}
	if (theme !== 'light' && theme !== 'dark') {
		theme = window.matchMedia('(prefers-color-scheme: light)').matches
			? 'light'
			: 'dark';
	}
	document.documentElement.dataset.theme = theme;
})();
