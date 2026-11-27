// Injected into the fixture page before the userscript runs.
// Stubs the two GM APIs the script asks for, picks a fixture, then loads the
// live userscript source. A file change in dev/server.mjs triggers a page reload.
(function () {
	window.GM_addStyle = function (css) {
		const style = document.createElement('style');
		style.dataset.geminiExportDevStyle = 'true';
		style.textContent = css;
		document.head.appendChild(style);
		return style;
	};

	window.GM_setClipboard = function (text) {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			return navigator.clipboard.writeText(text);
		}
		return Promise.resolve();
	};

	const params = new URLSearchParams(location.search);
	if (params.has('aistudio')) {
		document.getElementById('chat-history')?.remove();
	} else {
		document.getElementById('aistudio-root')?.remove();
	}

	function showError(message) {
		const box = document.createElement('div');
		box.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:99999;max-width:480px;padding:12px 16px;border-radius:8px;background:#b3261e;color:#fff;font:13px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.4)';
		box.textContent = 'Userscript failed to load: ' + message;
		document.body.appendChild(box);
	}

	fetch('/userscript.js?t=' + Date.now(), { cache: 'no-store' })
		.then((response) => {
			if (!response.ok) throw new Error('HTTP ' + response.status);
			return response.text();
		})
		.then((source) => {
			const script = document.createElement('script');
			script.textContent = source;
			try {
				document.head.appendChild(script);
			} catch (error) {
				showError(error.message);
			}
		})
		.catch((error) => showError(error.message));

	const events = new EventSource('/events');
	events.addEventListener('reload', function () {
		location.reload();
	});
})();
