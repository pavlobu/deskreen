/*
 * For browsers that are too old to start the viewer at all: they get words instead of an empty page.
 * Plain ES5 on purpose. Keep it free of anything newer, no build step touches this file.
 */
(function () {
	var WAIT_MS = 6000;
	var LANGUAGES = 'da de en es fi fr it ja ko nl ru sv ua zh_CN zh_TW'.split(' ');
	var words = {
		'vw-old-title': 'Old device detected',
		'vw-old-line':
			'Sorry, the Community Edition does not support this old browser. The picture may stutter, lose quality or stay black.',
		'vw-old-offer':
			'We strongly recommend Pro or Teams on the host computer. They are made for old browsers too and keep the picture smooth.',
		'vw-get-pro': 'Get Pro',
		'vw-get-teams': 'Get Teams'
	};

	function languageOf(tag) {
		var parts = String(tag || 'en').replace('_', '-').toLowerCase().split('-');
		if (parts[0] === 'uk') return 'ua';
		if (parts[0] === 'zh') {
			return /tw|hk|mo|hant/.test(parts.slice(1).join('-')) ? 'zh_TW' : 'zh_CN';
		}
		for (var i = 0; i < LANGUAGES.length; i++) {
			if (LANGUAGES[i] === parts[0]) return parts[0];
		}
		return 'en';
	}

	function add(parent, tag, text, style) {
		var node = document.createElement(tag);
		if (text) node.appendChild(document.createTextNode(text));
		node.style.cssText = style || '';
		parent.appendChild(node);
		return node;
	}

	function planButton(parent, plan, text, color, language) {
		var link = add(
			parent,
			'a',
			text,
			'display:inline-block;margin:0 10px 10px 0;padding:13px 22px;border-radius:12px;font-weight:bold;text-decoration:none;color:#fff;background:' + color
		);
		link.href =
			'https://app.deskreen.com/' + language.replace('_', '-') + '?click_ver=' + plan + '&from=ce';
		link.target = '_blank';
		link.rel = 'noopener noreferrer';
	}

	function show(root, language) {
		// the viewer started after all
		if (root.children.length > 0) return;
		var page = add(
			root,
			'div',
			'',
			'position:absolute;top:0;right:0;bottom:0;left:0;overflow:auto;padding:12% 24px 24px;background:#0d0e16;color:#f4f5fa;font:17px/1.5 -apple-system,Helvetica,Arial,sans-serif'
		);
		page.setAttribute('role', 'alert');
		var box = add(page, 'div', '', 'max-width:520px;margin:0 auto');
		add(box, 'p', 'Deskreen CE', 'margin:0 0 22px;font-weight:bold;color:#aeb4c6');
		add(box, 'h1', words['vw-old-title'], 'margin:0 0 14px;font-size:30px;line-height:1.2');
		add(box, 'p', words['vw-old-line'], 'margin:0 0 12px;color:#ffd58a');
		add(box, 'p', words['vw-old-offer'], 'margin:0 0 24px');
		planButton(box, 'pro', words['vw-get-pro'], '#5c4cdc', language);
		planButton(box, 'teams', words['vw-get-teams'], '#136f95', language);
	}

	function check() {
		var root = document.getElementById('root');
		if (!root || root.children.length > 0) return;
		var language = languageOf(navigator.language || navigator.userLanguage);
		try {
			var request = new XMLHttpRequest();
			request.open('GET', '/locales/' + language + '/translation.json', true);
			request.onreadystatechange = function () {
				if (request.readyState !== 4) return;
				try {
					var loaded = JSON.parse(request.responseText);
					for (var key in words) {
						if (words.hasOwnProperty(key) && loaded[key]) words[key] = loaded[key];
					}
				} catch (_e) {
					// the english words stay
				}
				show(root, language);
			};
			request.send();
		} catch (_e) {
			show(root, language);
		}
	}

	function start() {
		setTimeout(check, WAIT_MS);
	}
	if (window.addEventListener) window.addEventListener('load', start, false);
	else if (window.attachEvent) window.attachEvent('onload', start);
})();
