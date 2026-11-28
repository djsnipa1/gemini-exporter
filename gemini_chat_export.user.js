// ==UserScript==
// @name         Gemini Chat Export Extension
// @namespace    http://tampermonkey.net/
// @version      1.3.1
// @description  One-click export of Google Gemini / AI Studio web chat conversations to JSON / TXT / Markdown files, with in-conversation TOC navigation.
// @author       sxuan
// @match        https://gemini.google.com/app*
// @match        https://gemini.google.com/u/*/app*
// @match        https://aistudio.google.com/*
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCACAyNCIgZmlsbD0iIzAwNzhmZiI+PHBhdGggZD0iTTE5LjUgMi4yNWgtMTVjLTEuMjQgMC0yLjI1IDEuMDEtMi4yNSAyLjI1djE1YzAgMS4yNCAxLjAxIDIuMjUgMi4yNSAyLjI1aDE1YzEuMjQgMCAyLjI1LTEuMDEgMi4yNS0yLjI1di0xNWMwLTEuMjQtMS4wMS0yLjI1LTIuMjUtMi4yNXptLTIuMjUgNmgtMTAuNWMtLjQxIDAtLjc1LS4zNC0uNzUtLjc1cy4zNC0uNzUuNzUtLjc1aDEwLjVjLjQxIDAgLjc1LjM0Ljc1Ljc1cy0uMzQuNzUtLjc1Ljc1em0wIDRoLTEwLjVjLS40MSAwLS43NS0uMzQtLjc1LS43NXMuMzQtLjc1Ljc1LS43NWgxMC41Yy40MSAwIC43NS4zNC43NS43NXMtLjM0Ljc1LS4yNS43NXptLTMgNGgtNy41Yy0uNDEgMC0uNzUtLjM0LS43NS0uNzVzLjM0LS43NS43NS0uNzVoNy41Yy40MSAwIC43NS4zNC43NS43NXMtLjM0Ljc1LS43NS43NXoiLz48L3N2Zz4=
// @updateURL    https://raw.githubusercontent.com/Sxuan-Coder/gemini_chat_export/main/gemini_chat_export.user.js
// @downloadURL  https://raw.githubusercontent.com/Sxuan-Coder/gemini_chat_export/main/gemini_chat_export.user.js
// @license      Apache-2.0
// ==/UserScript==

(function () {
	'use strict';

	// TrustedTypes policy reference
	let trustedHTMLPolicy = null;

	if (window.trustedTypes && window.trustedTypes.createPolicy) {
		try {
			if (!window.trustedTypes.defaultPolicy) {
				trustedHTMLPolicy = window.trustedTypes.createPolicy('default', {
					createHTML: (string) => string,
					createScript: (string) => string,
					createScriptURL: (string) => string
				});
			} else {
				trustedHTMLPolicy = window.trustedTypes.defaultPolicy;
			}
		} catch (e) {
			try {
				trustedHTMLPolicy = window.trustedTypes.createPolicy('gemini-export-policy', {
					createHTML: (string) => string,
					createScript: (string) => string,
					createScriptURL: (string) => string
				});
			} catch (e2) {
				console.warn('Failed to create a TrustedTypes policy; falling back to the DOM API', e2);
			}
		}
	}

	const safeSetInnerHTML = (element, html) => {
		if (!element) return;

		if (trustedHTMLPolicy) {
			try {
				element.innerHTML = trustedHTMLPolicy.createHTML(html);
				return;
			} catch (e) { }
		}

		if (window.trustedTypes && window.trustedTypes.defaultPolicy) {
			try {
				element.innerHTML = window.trustedTypes.defaultPolicy.createHTML(html);
				return;
			} catch (e) { }
		}

		if (!window.trustedTypes) {
			element.innerHTML = html;
			return;
		}

		try {
			const template = document.createElement('template');
			if (element.setHTML) {
				element.setHTML(html);
				return;
			}
			while (element.firstChild) {
				element.removeChild(element.firstChild);
			}
			const range = document.createRange();
			range.selectNode(document.body);
			const fragment = range.createContextualFragment(html);
			element.appendChild(fragment);
		} catch (e) {
			console.warn('safeSetInnerHTML falling back to plain text', e);
			element.textContent = html.replace(/<[^>]*>/g, '');
		}
	};

	// --- Global configuration constants ---
	window.__GEMINI_EXPORT_FORMAT = window.__GEMINI_EXPORT_FORMAT || 'txt';
	const buttonTextStartScroll = "Export conversation (scroll)";
	const buttonTextStopScroll = "Stop scrolling";
	const buttonTextProcessingScroll = "Processing scroll data...";
	const successTextScroll = "Conversation export successful!";
	const errorTextScroll = "Conversation export failed";

	const buttonTextCanvasExport = "Export Canvas";
	const buttonTextCanvasProcessing = "Processing Canvas data...";
	const successTextCanvas = "Canvas export successful!";
	const errorTextCanvas = "Canvas export failed";

	const buttonTextCombinedExport = "Export conversation + Canvas";
	const buttonTextCombinedProcessing = "Processing combined data...";
	const successTextCombined = "Combined export successful!";
	const errorTextCombined = "Combined export failed";

	const exportTimeout = 3000;

	// Keep the side panel inside the viewport, reserving space for the toggle button.
	const PANEL_MAX_WIDTH = 400;
	const TOGGLE_GUTTER = 44;

	const CLIPBOARD_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
	const CHECK_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

	const SCROLL_DELAY_MS = 1000;
	const MAX_SCROLL_ATTEMPTS = 300;
	const SCROLL_INCREMENT_FACTOR = 0.85;
	const SCROLL_STABILITY_CHECKS = 3;

	if (!window.__GEMINI_EXPORT_FORMAT) { window.__GEMINI_EXPORT_FORMAT = 'txt'; }

	// --- Internal script state ---
	let isScrolling = false;
	let collectedData = new Map();
	let scrollCount = 0;
	let noChangeCounter = 0;

	let captureButtonScroll = null;
	let stopButtonScroll = null;
	let captureButtonCanvas = null;
	let captureButtonCombined = null;
	let statusDiv = null;
	let hideButton = null;
	let buttonContainer = null;
	let sidePanel = null;
	let toggleButton = null;
	let exportPreviewSection = null;
	let exportPreviewText = null;
	let exportPreviewFilename = null;
	let copyExportButton = null;
	let downloadExportButton = null;
	let pendingExport = null;
	let formatSelector = null;
	let conversationDirectoryPanel = null;
	let conversationDirectoryContainer = null;
	let conversationDirectoryObserver = null;
	let tocUnlocked = false;
	let conversationDirectoryUpdateTimer = null;
	let conversationDirectoryAnchorSeq = 0;
	let conversationDirectoryLastSignature = '';
	let directoryCollapsed = false;
	let directoryDragState = { isDragging: false, startX: 0, startY: 0, startTop: 0, startRight: 0 };
	const DIRECTORY_POS_KEY = 'gemini_export_directory_position';
	const DIRECTORY_COLLAPSED_KEY = 'gemini_export_directory_collapsed';
	let themeObserver = null;
	let themeUpdateTimer = null;
	let currentThemeMode = null;
		let toastContainer = null;

	function delay(ms) {
		return new Promise(resolve => setTimeout(resolve, ms));
	}

	// On narrow screens shrink the panel so the toggle button stays on-screen.
	function getSidePanelWidth() {
		return Math.max(0, Math.min(PANEL_MAX_WIDTH, window.innerWidth - TOGGLE_GUTTER));
	}

	function parseRgbColor(colorString) {
		if (!colorString) return null;
		const m = colorString.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
		if (!m) return null;
		return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
	}

	function getPageBackgroundColor() {
		try {
			const bodyBg = window.getComputedStyle(document.body).backgroundColor;
			if (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent') return bodyBg;
		} catch (_) { }
		try {
			return window.getComputedStyle(document.documentElement).backgroundColor;
		} catch (_) { }
		return '';
	}

	function detectPageThemeMode() {
		try {
			const scheme = window.getComputedStyle(document.documentElement).colorScheme;
			if (scheme && scheme.includes('dark')) return 'dark';
			if (scheme && scheme.includes('light')) return 'light';
		} catch (_) { }

		const rgb = parseRgbColor(getPageBackgroundColor());
		if (rgb) {
			const luminance = (0.2126 * rgb.r) + (0.7152 * rgb.g) + (0.0722 * rgb.b);
			return luminance < 128 ? 'dark' : 'light';
		}

		try {
			return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
		} catch (_) { }
		return 'dark';
	}

	function applyThemeVariables(mode) {
		const darkVars = {
			'--ge-panel-bg': 'rgba(30, 30, 45, 0.85)',
			'--ge-panel-text': '#F9FAFB',
			'--ge-text-muted': '#D1D5DB',
			'--ge-text-muted-2': '#9CA3AF',
			'--ge-border': 'rgba(255, 255, 255, 0.15)',
			'--ge-border-hover': 'rgba(255, 255, 255, 0.35)',
			'--ge-surface': 'rgba(255, 255, 255, 0.08)',
			'--ge-surface-2': 'rgba(30, 30, 45, 0.95)',
			'--ge-surface-hover': 'rgba(255, 255, 255, 0.12)',
			'--ge-divider': 'rgba(255, 255, 255, 0.08)',
			'--ge-primary': '#3b82f6',
			'--ge-primary-hover': '#60a5fa',
			'--ge-primary-border': '#3b82f6',
			'--ge-on-primary': '#FFFFFF',
			'--ge-success': '#10b981',
			'--ge-success-border': '#10b981',
			'--ge-danger': '#ef4444',
			'--ge-danger-border': '#ef4444',
			'--ge-neutral': '#64748b',
			'--ge-neutral-border': '#64748b',
			'--ge-scroll-thumb': 'rgba(255, 255, 255, 0.2)',
			'--ge-scroll-thumb-hover': 'rgba(255, 255, 255, 0.35)',
			'--ge-accent': '#f59e0b',
			'--ge-gradient-primary': 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
			'--ge-gradient-success': 'linear-gradient(135deg, #11998e 0%, #10b981 100%)',
			'--ge-gradient-danger': 'linear-gradient(135deg, #ed213a 0%, #ef4444 100%)',
			'--ge-glass-blur': 'blur(20px) saturate(180%)',
			'--ge-glass-shadow': '0 12px 48px rgba(31, 38, 135, 0.25)',
			'--ge-font-family': "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
		};
		const lightVars = {
			'--ge-panel-bg': 'rgba(255, 255, 255, 0.75)',
			'--ge-panel-text': '#1F2937',
			'--ge-text-muted': '#4B5563',
			'--ge-text-muted-2': '#6B7280',
			'--ge-border': 'rgba(255, 255, 255, 0.9)',
			'--ge-border-hover': 'rgba(255, 255, 255, 0.6)',
			'--ge-surface': 'rgba(255, 255, 255, 0.5)',
			'--ge-surface-2': 'rgba(255, 255, 255, 0.9)',
			'--ge-surface-hover': 'rgba(255, 255, 255, 0.65)',
			'--ge-divider': 'rgba(255, 255, 255, 0.7)',
			'--ge-primary': '#3b82f6',
			'--ge-primary-hover': '#2563eb',
			'--ge-primary-border': '#3b82f6',
			'--ge-on-primary': '#FFFFFF',
			'--ge-success': '#10b981',
			'--ge-success-border': '#10b981',
			'--ge-danger': '#ef4444',
			'--ge-danger-border': '#ef4444',
			'--ge-neutral': '#64748b',
			'--ge-neutral-border': '#64748b',
			'--ge-scroll-thumb': 'rgba(0, 0, 0, 0.15)',
			'--ge-scroll-thumb-hover': 'rgba(0, 0, 0, 0.3)',
			'--ge-accent': '#f59e0b',
			'--ge-gradient-primary': 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
			'--ge-gradient-success': 'linear-gradient(135deg, #11998e 0%, #10b981 100%)',
			'--ge-gradient-danger': 'linear-gradient(135deg, #ed213a 0%, #ef4444 100%)',
			'--ge-glass-blur': 'blur(20px) saturate(180%)',
			'--ge-glass-shadow': '0 12px 48px rgba(31, 38, 135, 0.15)',
			'--ge-font-family': "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
		};

		const vars = mode === 'light' ? lightVars : darkVars;
		Object.entries(vars).forEach(([key, value]) => {
			document.documentElement.style.setProperty(key, value);
		});
		currentThemeMode = mode;
	}

	function refreshThemeIfNeeded() {
		const nextMode = detectPageThemeMode();
		if (nextMode === currentThemeMode) return;
		applyThemeVariables(nextMode);
	}

	function scheduleThemeRefresh(delayMs = 120) {
		if (themeUpdateTimer) window.clearTimeout(themeUpdateTimer);
		themeUpdateTimer = window.setTimeout(() => {
			themeUpdateTimer = null;
			refreshThemeIfNeeded();
		}, delayMs);
	}

	function startThemeSync() {
		applyThemeVariables(detectPageThemeMode());

		if (themeObserver) themeObserver.disconnect();
		themeObserver = new MutationObserver(() => scheduleThemeRefresh(120));
		try {
			themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme', 'color-scheme']
			});
		} catch (_) { }
		try {
			themeObserver.observe(document.body, {
				attributes: true,
				attributeFilter: ['class', 'style']
			});
		} catch (_) { }

		try {
			const media = window.matchMedia('(prefers-color-scheme: dark)');
			if (media && media.addEventListener) media.addEventListener('change', () => scheduleThemeRefresh(120));
			else if (media && media.addListener) media.addListener(() => scheduleThemeRefresh(120));
		} catch (_) { }
	}

	function getCurrentTimestamp() {
		const n = new Date();
		const YYYY = n.getFullYear();
		const MM = (n.getMonth() + 1).toString().padStart(2, '0');
		const DD = n.getDate().toString().padStart(2, '0');
		const hh = n.getHours().toString().padStart(2, '0');
		const mm = n.getMinutes().toString().padStart(2, '0');
		const ss = n.getSeconds().toString().padStart(2, '0');
		return `${YYYY}${MM}${DD}_${hh}${mm}${ss}`;
	}

	function getProjectName() {
		// AI Studio: prefer the first user message on the page as the project name
		if (location.hostname.includes('aistudio.google.com')) {
			try {
				const firstUserTurn = document.querySelector('ms-chat-turn .chat-turn-container.user .turn-content ms-cmark-node');
				if (firstUserTurn && firstUserTurn.textContent && firstUserTurn.textContent.trim()) {
					const raw = firstUserTurn.textContent.trim().replace(/\s+/g, ' ');
					const clean = raw.substring(0, 20).replace(/[\\/:\*\?"<>\|]/g, '_');
					if (clean) return `AiStudio_${clean}`;
				}
				if (document.title && document.title.trim() && !/^new chat$/i.test(document.title.trim())) {
					return `AiStudio_${document.title.trim().replace(/[\\/:\*\?"<>\|]/g, '_')}`;
				}
			} catch (e) { console.warn('Failed to extract the AI Studio project name', e); }
			return "AiStudioChat";
		}
		try {
			const firstUser = document.querySelector('#chat-history user-query .query-text, #chat-history user-query .query-text-line, #chat-history user-query .query-text p');
			if (firstUser && firstUser.textContent && firstUser.textContent.trim()) {
				const raw = firstUser.textContent.trim().replace(/\s+/g, ' ');
				const clean = raw.substring(0, 20).replace(/[\\/:\*\?"<>\|]/g, '_');
				if (clean) return `Gemini_${clean}`;
			}
		} catch (e) { console.warn('Failed to extract the Gemini project name; falling back to XPath', e); }
		const xpath = "/html/body/app-root/ms-app/div/div/div/div/span/ms-prompt-switcher/ms-chunk-editor/section/ms-toolbar/div/div[1]/div/div/h1";
		const defaultName = "GeminiChat";
		try {
			const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
			const titleElement = result.singleNodeValue;
			if (titleElement && titleElement.textContent) {
				const cleanName = titleElement.textContent.trim().replace(/[\\/:\*\?"<>\|]/g, '_');
				return cleanName || defaultName;
			}
		} catch (e) { }
		return defaultName;
	}


	function getMainScrollerElement_AiStudio() {
		console.log("Looking for the scroll container (for scroll export)...");
		let scroller = document.querySelector('.chat-scrollable-container');
		if (scroller && scroller.scrollHeight > scroller.clientHeight) {
			console.log("Found scroll container (strategy 1: .chat-scrollable-container):", scroller);
			return scroller;
		}
		scroller = document.querySelector('mat-sidenav-content');
		if (scroller && scroller.scrollHeight > scroller.clientHeight) {
			console.log("Found scroll container (strategy 2: mat-sidenav-content):", scroller);
			return scroller;
		}
		const chatTurnsContainer = document.querySelector('ms-chat-turn')?.parentElement;
		if (chatTurnsContainer) {
			let parent = chatTurnsContainer;
			for (let i = 0; i < 5 && parent; i++) {
				if (parent.scrollHeight > parent.clientHeight + 10 &&
					(window.getComputedStyle(parent).overflowY === 'auto' || window.getComputedStyle(parent).overflowY === 'scroll')) {
					console.log("Found scroll container (strategy 3: walking up parent elements):", parent);
					return parent;
				}
				parent = parent.parentElement;
			}
		}
		console.warn("Warning (scroll export): could not precisely locate the AI Studio scroll area with the specific selectors; falling back to document.documentElement. If scrolling does not work, press F12 to inspect the chat area HTML and update the selectors in this function.");
		return document.documentElement;
	}

	// Gemini scroll container lookup and parsing logic
	function getMainScrollerElement_Gemini() {
		return document.querySelector('#chat-history') || document.documentElement;
	}

	// Dispatch by site: prefer the Gemini structure, then AI Studio
	function getMainScrollerElement_Dispatch() {
		if (document.querySelector('#chat-history')) return getMainScrollerElement_Gemini();
		return getMainScrollerElement_AiStudio();
	}

	function extractDataIncremental_Gemini() {
		let newly = 0, updated = false;
		const nodes = document.querySelectorAll('#chat-history .conversation-container');
		const seenUserTexts = new Set(); // used to deduplicate user messages

		nodes.forEach((c, idx) => {
			let info = collectedData.get(c) || { domOrder: idx, type: 'unknown', userText: null, thoughtText: null, responseText: null };
			let changed = false;
			if (!collectedData.has(c)) { collectedData.set(c, info); newly++; }
			if (!info.userText) {
				const userTexts = Array.from(c.querySelectorAll('user-query .query-text-line, user-query .query-text p, user-query .query-text'))
					.map(el => el.innerText.trim()).filter(Boolean);
				if (userTexts.length) {
					const combinedUserText = userTexts.join('\n');
					// check whether the same user message already exists
					if (!seenUserTexts.has(combinedUserText)) {
						seenUserTexts.add(combinedUserText);
						info.userText = combinedUserText;
						changed = true;
						if (info.type === 'unknown') info.type = 'user';
					}
				}
			}
			const modelRoot = c.querySelector('.response-container-content, model-response');
			if (modelRoot) {
				if (!info.responseText) {
					const md = modelRoot.querySelector('.model-response-text .markdown');
					if (md && md.innerText.trim()) { info.responseText = md.innerText.trim(); changed = true; }
				}
				if (!info.thoughtText) {
					const thoughts = modelRoot.querySelector('model-thoughts');
					if (thoughts) {
						let textReal = '';
						const body = thoughts.querySelector('.thoughts-body, .thoughts-content');
						if (body && body.innerText.trim() && !/(?:show (?:thinking|reasoning|thoughts)|thinking process)/i.test(body.innerText.trim())) textReal = body.innerText.trim();
						info.thoughtText = textReal || '(thinking not expanded)'; // placeholder strategy A
						changed = true;
					}
				}
			}
			if (changed) {
				if (info.userText && info.responseText && info.thoughtText) info.type = 'model_thought_reply';
				else if (info.userText && info.responseText) info.type = 'model_reply';
				else if (info.userText) info.type = 'user';
				else if (info.responseText && info.thoughtText) info.type = 'model_thought_reply';
				else if (info.responseText) info.type = 'model_reply';
				else if (info.thoughtText) info.type = 'model_thought';
				collectedData.set(c, info); updated = true;
			}
		});
		updateStatus(`Scrolling ${scrollCount}/${MAX_SCROLL_ATTEMPTS}... ${collectedData.size} records collected..`);
		scheduleConversationDirectoryUpdate(0);
		return newly > 0 || updated;
	}

	function extractDataIncremental_Dispatch() {
		if (document.querySelector('#chat-history .conversation-container')) return extractDataIncremental_Gemini();
		return extractDataIncremental_AiStudio();
	}

	function scheduleConversationDirectoryUpdate(delayMs = 200) {
		if (!conversationDirectoryContainer) return;
		if (conversationDirectoryUpdateTimer) window.clearTimeout(conversationDirectoryUpdateTimer);
		conversationDirectoryUpdateTimer = window.setTimeout(() => {
			conversationDirectoryUpdateTimer = null;
			updateConversationDirectory();
		}, delayMs);
	}

	function ensureConversationAnchor(element) {
		if (!element) return null;
		const existing = element.dataset.geminiExportAnchorId;
		if (existing) return existing;
		if (element.id) {
			element.dataset.geminiExportAnchorId = element.id;
			return element.id;
		}
		conversationDirectoryAnchorSeq += 1;
		const id = `gemini-export-anchor-${conversationDirectoryAnchorSeq}`;
		element.id = id;
		element.dataset.geminiExportAnchorId = id;
		return id;
	}

	function collectUserPromptsForDirectory() {
		const results = [];
		const geminiContainers = document.querySelectorAll('#chat-history .conversation-container');
		if (geminiContainers && geminiContainers.length) {
			const seenTexts = new Set();
			geminiContainers.forEach((c) => {
				// prefer the most specific text element to avoid duplicates
				let userText = '';
				const queryTextLine = c.querySelector('user-query .query-text-line');
				const queryTextP = c.querySelector('user-query .query-text p');
				const queryText = c.querySelector('user-query .query-text');

				if (queryTextLine) {
					userText = (queryTextLine.innerText || '').trim();
				} else if (queryTextP) {
					userText = (queryTextP.innerText || '').trim();
				} else if (queryText) {
					userText = (queryText.innerText || '').trim();
				}

				if (!userText) return;
				// deduplicate: avoid identical text appearing more than once
				if (seenTexts.has(userText)) return;
				seenTexts.add(userText);

				const anchorId = ensureConversationAnchor(c);
				if (!anchorId) return;
				results.push({ anchorId, text: userText });
			});
			return results;
		}

		const turns = document.querySelectorAll('ms-chat-turn');
		if (turns && turns.length) {
			turns.forEach((turn) => {
				const userContainer = turn.querySelector('.chat-turn-container.user');
				if (!userContainer) return;
				const userNode = turn.querySelector('.turn-content ms-cmark-node');
				const text = (userNode ? userNode.innerText : turn.innerText) || '';
				const cleaned = text.trim().replace(/\s+/g, ' ');
				if (!cleaned) return;
				const anchorId = ensureConversationAnchor(turn);
				if (!anchorId) return;
				results.push({ anchorId, text: cleaned });
			});
		}
		return results;
	}

	function renderConversationDirectoryItems(items) {
		safeSetInnerHTML(conversationDirectoryContainer, '');
		if (!items.length) {
			const empty = document.createElement('div');
			empty.textContent = 'No user prompts detected';
			empty.style.cssText = 'padding: 10px; color: var(--ge-text-muted-2); font-size: 12px;';
			conversationDirectoryContainer.appendChild(empty);
			return;
		}

		items.forEach((item, idx) => {
			const row = document.createElement('div');
			row.className = 'gemini-conversation-directory-item';
			row.dataset.anchorId = item.anchorId;
			const preview = item.text.replace(/\s+/g, ' ').trim();
			const shortText = preview.length > 60 ? `${preview.slice(0, 60)}...` : preview;
			row.textContent = `${idx + 1}. ${shortText}`;
			conversationDirectoryContainer.appendChild(row);
		});
	}

	function updateConversationDirectory() {
		if (!conversationDirectoryContainer) return;
		const items = collectUserPromptsForDirectory();
		// TOC signature includes text snippets so it refreshes when an anchor's content is completed
		const signature = items.map(i => `${i.anchorId}:${i.text.slice(0, 80)}`).join('|');
		if (signature === conversationDirectoryLastSignature) return;
		conversationDirectoryLastSignature = signature;
		renderConversationDirectoryItems(items);
	}

	function startConversationDirectoryObserver() {
		if (conversationDirectoryObserver) conversationDirectoryObserver.disconnect();
		const root = document.querySelector('#chat-history') || document.body;
		conversationDirectoryObserver = new MutationObserver(() => {
			scheduleConversationDirectoryUpdate(150);
		});
		conversationDirectoryObserver.observe(root, { childList: true, subtree: true });
	}

	// Persist TOC panel position
	function loadDirectoryPosition() {
		try {
			const saved = localStorage.getItem(DIRECTORY_POS_KEY);
			if (saved) return JSON.parse(saved);
		} catch (_) { }
		return null;
	}

	function saveDirectoryPosition(top, right) {
		try {
			localStorage.setItem(DIRECTORY_POS_KEY, JSON.stringify({ top, right }));
		} catch (_) { }
	}

	function loadDirectoryCollapsed() {
		try {
			return localStorage.getItem(DIRECTORY_COLLAPSED_KEY) === 'true';
		} catch (_) { }
		return false;
	}

	function saveDirectoryCollapsed(collapsed) {
		try {
			localStorage.setItem(DIRECTORY_COLLAPSED_KEY, collapsed ? 'true' : 'false');
		} catch (_) { }
	}

	// TOC panel collapse toggle
	function toggleDirectoryCollapse() {
		if (!conversationDirectoryPanel || !conversationDirectoryContainer) return;
		directoryCollapsed = !directoryCollapsed;
		conversationDirectoryContainer.style.display = directoryCollapsed ? 'none' : 'block';
		const toggleBtn = conversationDirectoryPanel.querySelector('.directory-toggle-btn');
		if (toggleBtn) toggleBtn.textContent = directoryCollapsed ? '+' : '-';
		saveDirectoryCollapsed(directoryCollapsed);
	}

	// TOC panel dragging
	function initDirectoryDrag() {
		if (!conversationDirectoryPanel) return;
		const header = conversationDirectoryPanel.querySelector('.directory-header');
		if (!header) return;

		header.style.cursor = 'move';

		header.addEventListener('mousedown', (e) => {
			// don't start dragging when the collapse button is clicked
			if (e.target.classList.contains('directory-toggle-btn')) return;
			e.preventDefault();
			const rect = conversationDirectoryPanel.getBoundingClientRect();
			directoryDragState = {
				isDragging: true,
				startX: e.clientX,
				startY: e.clientY,
				startTop: rect.top,
				startRight: window.innerWidth - rect.right
			};
			conversationDirectoryPanel.style.transition = 'none';
		});

		document.addEventListener('mousemove', (e) => {
			if (!directoryDragState.isDragging) return;
			const deltaX = e.clientX - directoryDragState.startX;
			const deltaY = e.clientY - directoryDragState.startY;
			let newTop = directoryDragState.startTop + deltaY;
			let newRight = directoryDragState.startRight - deltaX;
			// clamp to bounds
			newTop = Math.max(10, Math.min(window.innerHeight - 100, newTop));
			newRight = Math.max(10, Math.min(window.innerWidth - 100, newRight));
			conversationDirectoryPanel.style.top = newTop + 'px';
			conversationDirectoryPanel.style.right = newRight + 'px';
		});

		document.addEventListener('mouseup', () => {
			if (!directoryDragState.isDragging) return;
			directoryDragState.isDragging = false;
			conversationDirectoryPanel.style.transition = '';
			// save position
			const top = parseInt(conversationDirectoryPanel.style.top, 10);
			const right = parseInt(conversationDirectoryPanel.style.right, 10);
			saveDirectoryPosition(top, right);
		});
	}


	// --- UI creation and updates ---
	function createUI() {
		console.log("Creating UI elements...");

		// create the right-side collapse button
		toggleButton = document.createElement('div');
		toggleButton.id = 'gemini-export-toggle';
		safeSetInnerHTML(toggleButton, '<');
		toggleButton.style.cssText = `
			position: fixed;
			top: 50%;
			right: 0;
			width: 40px;
			height: 60px;
			background: var(--ge-gradient-primary);
			color: var(--ge-on-primary);
			border: 1px solid rgba(255, 255, 255, 0.3);
			border-right: none;
			border-radius: 16px 0 0 16px;
			cursor: pointer;
			z-index: 10001;
			display: flex;
			align-items: center;
			justify-content: center;
			font-size: 18px;
			font-weight: bold;
			box-shadow: var(--ge-glass-shadow);
			backdrop-filter: var(--ge-glass-blur);
			-webkit-backdrop-filter: var(--ge-glass-blur);
			transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);
			transform: translateY(-50%);
		`;
		document.body.appendChild(toggleButton);

		// create the right-side panel
		const panelWidth = getSidePanelWidth();
		sidePanel = document.createElement('div');
		sidePanel.id = 'gemini-export-panel';
		sidePanel.style.cssText = `
			position: fixed;
			top: 0;
			right: -${panelWidth}px;
			width: ${panelWidth}px;
			height: 100vh;
			background: var(--ge-panel-bg);
			backdrop-filter: var(--ge-glass-blur);
			-webkit-backdrop-filter: var(--ge-glass-blur);
			border-left: 1px solid var(--ge-border);
			z-index: 10000;
			transition: right 200ms cubic-bezier(0.4, 0, 0.2, 1);
			box-shadow: var(--ge-glass-shadow);
			overflow-y: auto;
			font-family: var(--ge-font-family);
		`;
		document.body.appendChild(sidePanel);

		// create the conversation TOC panel (independent of the sidebar, collapsible and draggable)
		conversationDirectoryPanel = document.createElement('div');
		conversationDirectoryPanel.id = 'gemini-conversation-directory-panel';
		// load saved position
		const savedPos = loadDirectoryPosition();
		const tocWidth = Math.min(280, window.innerWidth - 16);
		const initTop = Math.min(savedPos?.top ?? 90, Math.max(10, window.innerHeight - 100));
		const initRight = Math.min(savedPos?.right ?? 44, Math.max(8, window.innerWidth - tocWidth - 8));
		conversationDirectoryPanel.style.cssText = `
			position: fixed;
			top: ${initTop}px;
			right: ${initRight}px;
			width: min(280px, calc(100vw - 16px));
			max-height: min(400px, calc(100vh - 100px));
			display: ${tocUnlocked ? 'block' : 'none'};
			background: var(--ge-panel-bg);
			backdrop-filter: var(--ge-glass-blur);
			-webkit-backdrop-filter: var(--ge-glass-blur);
			border: 1px solid var(--ge-border);
			border-radius: 12px;
			z-index: 9999;
			overflow: hidden;
			font-family: var(--ge-font-family);
			transition: right 200ms cubic-bezier(0.4, 0, 0.2, 1);
			box-shadow: var(--ge-glass-shadow);
		`;
		// load collapsed state
		directoryCollapsed = loadDirectoryCollapsed();
		safeSetInnerHTML(conversationDirectoryPanel, `
			<div class="directory-header" style="padding: 10px 12px; border-bottom: 1px solid var(--ge-border); color: var(--ge-panel-text); font-size: 13px; font-weight: 600; display: flex; justify-content: space-between; align-items: center; user-select: none;">
				<span>Conversation TOC</span>
				<button class="directory-toggle-btn" style="width: 24px; height: 24px; border: none; background: var(--ge-surface); color: var(--ge-panel-text); border-radius: 4px; cursor: pointer; font-size: 14px; font-weight: bold; line-height: 1;">${directoryCollapsed ? '+' : '-'}</button>
			</div>
			<div id="conversation-directory" style="max-height: 340px; overflow: auto; display: ${directoryCollapsed ? 'none' : 'block'};"></div>
		`);
		document.body.appendChild(conversationDirectoryPanel);

		// bind the collapse button event
		const toggleBtn = conversationDirectoryPanel.querySelector('.directory-toggle-btn');
		if (toggleBtn) {
			toggleBtn.addEventListener('click', (e) => {
				e.stopPropagation();
				toggleDirectoryCollapse();
			});
		}

		// panel content
		safeSetInnerHTML(sidePanel, `
			<div style="padding: 24px 20px; color: var(--ge-panel-text); font-family: var(--ge-font-family);">
				<div style="display: flex; align-items: center; margin-bottom: 20px;">
					<div style="width: 4px; height: 20px; background: var(--ge-accent); margin-right: 10px; border-radius: 2px;"></div>
					<h2 style="margin: 0; font-size: 18px; font-weight: 600;">Gemini Export Assistant</h2>
				</div>
				<p style="margin: 0 0 20px 0; font-size: 13px; color: var(--ge-text-muted); line-height: 1.5;">One-click export of chat history and Canvas content</p>

				<div style="background: var(--ge-surface); border: 1px solid var(--ge-border); border-radius: 12px; padding: 14px; margin-bottom: 20px; backdrop-filter: blur(10px);">
					<h3 style="margin: 0 0 10px 0; font-size: 13px; color: var(--ge-panel-text); font-weight: 600;">Tips</h3>
					<div style="font-size: 12px; color: var(--ge-text-muted); line-height: 1.6;">
						<div style="margin-bottom: 6px;">Scroll to the top of the conversation before exporting to avoid missing messages</div>
						<div>If a page structure change breaks detection, update the selectors</div>
					</div>
				</div>

				<div style="margin-bottom: 20px;">
					<h3 style="margin: 0 0 12px 0; font-size: 13px; color: var(--ge-panel-text); font-weight: 600;">Export format</h3>
					<div id="format-selector" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
						<div class="format-option aihub-format-btn" data-format="txt" style="padding: 12px 8px; background: var(--ge-surface); border-radius: 12px; text-align: center; cursor: pointer; font-size: 12px; border: 1px solid var(--ge-border); position: relative; transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);">
							<div style="font-weight: 600; margin-bottom: 2px;">TXT</div>
							<div style="color: var(--ge-text-muted-2); font-size: 10px;">Plain text</div>
						</div>
						<div class="format-option aihub-format-btn" data-format="json" style="padding: 12px 8px; background: var(--ge-surface); border-radius: 12px; text-align: center; cursor: pointer; font-size: 12px; border: 1px solid var(--ge-border); position: relative; transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);">
							<div style="font-weight: 600; margin-bottom: 2px;">JSON</div>
							<div style="color: var(--ge-text-muted-2); font-size: 10px;">Structured</div>
						</div>
						<div class="format-option aihub-format-btn" data-format="md" style="padding: 12px 8px; background: var(--ge-surface); border-radius: 12px; text-align: center; cursor: pointer; font-size: 12px; border: 1px solid var(--ge-border); position: relative; transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);">
							<div style="font-weight: 600; margin-bottom: 2px;">MD</div>
							<div style="color: var(--ge-text-muted-2); font-size: 10px;">Markdown</div>
						</div>
					</div>
				</div>

				<!-- Action buttons -->
				<div id="button-container" style="display: flex; flex-direction: column; gap: 12px;">
					<!-- Scroll export button -->
					<button id="capture-chat-scroll-button" class="aihub-button aihub-button-primary" style="
						width: 100%;
						padding: 14px;
						background: var(--ge-gradient-primary);
						color: var(--ge-on-primary);
						border: none;
						border-radius: 99px;
						cursor: pointer;
						font-size: 14px;
						font-weight: 600;
						font-family: var(--ge-font-family);
						transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);
						box-shadow: 0 4px 15px rgba(102, 126, 234, 0.35);
					">${buttonTextStartScroll}</button>

					<!-- Canvas export button -->
					<button id="capture-canvas-button" class="aihub-button aihub-button-success" style="
						width: 100%;
						padding: 14px;
						background: var(--ge-gradient-success);
						color: var(--ge-on-primary);
						border: none;
						border-radius: 99px;
						cursor: pointer;
						font-size: 14px;
						font-weight: 600;
						font-family: var(--ge-font-family);
						transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);
						box-shadow: 0 4px 15px rgba(16, 185, 129, 0.35);
					">${buttonTextCanvasExport}</button>

					<!-- Combined export button -->
					<button id="capture-combined-button" class="aihub-button aihub-button-neutral" style="
						width: 100%;
						padding: 14px;
						background: var(--ge-surface);
						color: var(--ge-panel-text);
						border: 1px solid var(--ge-border);
						border-radius: 99px;
						cursor: pointer;
						font-size: 14px;
						font-weight: 600;
						font-family: var(--ge-font-family);
						transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);
						box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
					">${buttonTextCombinedExport}</button>

					<!-- Stop button -->
					<button id="stop-scrolling-button" class="aihub-button aihub-button-danger" style="
						width: 100%;
						padding: 14px;
						background: var(--ge-gradient-danger);
						color: var(--ge-on-primary);
						border: none;
						border-radius: 99px;
						cursor: pointer;
						font-size: 14px;
						font-weight: 600;
						font-family: var(--ge-font-family);
						transition: all 200ms cubic-bezier(0.4, 0, 0.2, 1);
						box-shadow: 0 4px 15px rgba(239, 68, 68, 0.35);
						display: none;
					">${buttonTextStopScroll}</button>
				</div>

				<!-- Status message -->
				<div id="extract-status-div" class="aihub-status" style="
					margin-top: 20px;
					padding: 12px 14px;
					background: var(--ge-surface);
					border: 1px solid var(--ge-border);
					border-radius: 12px;
					font-size: 12px;
					line-height: 1.5;
					display: none;
					color: var(--ge-text-muted);
					backdrop-filter: blur(10px);
				"></div>

				<!-- Progress bar -->
				<div id="export-progress-container" style="margin-top: 16px; display: none;">
					<div class="aihub-progress-bar" style="height: 6px; background: var(--ge-surface); border-radius: 3px; overflow: hidden;">
						<div id="export-progress-fill" style="height: 100%; width: 0%; background: var(--ge-gradient-primary); border-radius: 3px; transition: width 200ms ease;"></div>
					</div>
				</div>

				<!-- Export preview: capture prepares the text, the user chooses when to download -->
				<div id="export-preview-section" style="margin-top: 20px; display: none;">
					<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;">
						<h3 style="margin: 0; font-size: 13px; color: var(--ge-panel-text); font-weight: 600;">Export preview</h3>
						<button id="copy-export-button" type="button" title="Copy to clipboard" aria-label="Copy to clipboard" style="width: 30px; height: 30px; flex: none; display: flex; align-items: center; justify-content: center; padding: 0; border: 1px solid var(--ge-border); border-radius: 8px; background: var(--ge-surface); color: var(--ge-panel-text); cursor: pointer;">
							${CLIPBOARD_ICON}
						</button>
					</div>
					<textarea id="export-preview-text" readonly spellcheck="false" aria-label="Export text preview" style="width: 100%; box-sizing: border-box; min-height: 180px; max-height: 320px; padding: 12px; border: 1px solid var(--ge-border); border-radius: 12px; background: var(--ge-surface); color: var(--ge-panel-text); font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; resize: vertical;"></textarea>
					<div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px;">
						<span id="export-preview-filename" style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--ge-text-muted);"></span>
						<button id="download-export-button" type="button" class="aihub-button" style="flex: none; padding: 9px 14px; background: var(--ge-gradient-primary); color: var(--ge-on-primary); border: none; border-radius: 99px; cursor: pointer; font-size: 12px; font-weight: 600; font-family: var(--ge-font-family);">Download file</button>
					</div>
				</div>

				<!-- Toast container -->
				<div id="aihub-toast-container" style="position: fixed; top: 20px; right: 20px; z-index: 10010; display: flex; flex-direction: column; gap: 10px;"></div>

				<!-- Attribution -->
				<div style="margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--ge-divider); text-align: center; font-size: 11px; color: var(--ge-text-muted-2);">
					<div style="margin-bottom: 6px;">v1.3.0 | sxuan © 2025-2026</div>
					<a href="https://github.com/Sxuan-Coder/gemini_chat_export" target="_blank" style="color: var(--ge-primary); text-decoration: none; font-size: 11px;">GitHub</a>
				</div>
			</div>
		`);

		// get element references
		captureButtonScroll = document.getElementById('capture-chat-scroll-button');
		captureButtonCanvas = document.getElementById('capture-canvas-button');
		captureButtonCombined = document.getElementById('capture-combined-button');
		stopButtonScroll = document.getElementById('stop-scrolling-button');
		statusDiv = document.getElementById('extract-status-div');
		exportPreviewSection = document.getElementById('export-preview-section');
		exportPreviewText = document.getElementById('export-preview-text');
		exportPreviewFilename = document.getElementById('export-preview-filename');
		copyExportButton = document.getElementById('copy-export-button');
		downloadExportButton = document.getElementById('download-export-button');
		formatSelector = document.getElementById('format-selector');
		conversationDirectoryContainer = document.getElementById('conversation-directory');

		// initialize the format selector
		initFormatSelector();

		// add event listeners
		captureButtonScroll.addEventListener('click', handleScrollExtraction);
		captureButtonCanvas.addEventListener('click', handleCanvasExtraction);
		captureButtonCombined.addEventListener('click', handleCombinedExtraction);
		stopButtonScroll.addEventListener('click', () => {
			if (isScrolling) {
				updateStatus('Manual stop signal sent..');
				isScrolling = false;
				stopButtonScroll.disabled = true;
				stopButtonScroll.textContent = 'Stopping...';
			}
		});

		// preview actions: the export is ready, downloading is explicit
		copyExportButton.addEventListener('click', copyPendingExport);
		downloadExportButton.addEventListener('click', downloadPendingExport);

		// collapse button click handler
		toggleButton.addEventListener('click', togglePanel);

		conversationDirectoryContainer.addEventListener('click', (event) => {
			const target = event.target.closest('.gemini-conversation-directory-item');
			if (!target) return;
			const anchorId = target.dataset.anchorId;
			if (!anchorId) return;
			const anchorEl = document.getElementById(anchorId);
			if (!anchorEl) return;
			anchorEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
			target.classList.add('active');
			window.setTimeout(() => target.classList.remove('active'), 1200);
		});

		// add styles
		GM_addStyle(`
			/* Pill button hover effect */
			.aihub-button:hover {
				transform: translateY(-2px);
				filter: brightness(1.08);
			}
			.aihub-button:active {
				transform: translateY(0);
				filter: brightness(0.95);
			}
			.aihub-button:disabled {
				opacity: 0.6;
				cursor: not-allowed;
				transform: none !important;
				filter: grayscale(0.5) !important;
			}

			/* Primary button */
			.aihub-button-primary:hover {
				box-shadow: 0 6px 20px rgba(102, 126, 234, 0.5) !important;
			}
			/* Success button */
			.aihub-button-success:hover {
				box-shadow: 0 6px 20px rgba(16, 185, 129, 0.5) !important;
			}
			/* Danger button */
			.aihub-button-danger:hover {
				box-shadow: 0 6px 20px rgba(239, 68, 68, 0.5) !important;
			}

			/* Success/error states */
			.success {
				background: var(--ge-gradient-success) !important;
				box-shadow: 0 4px 15px rgba(16, 185, 129, 0.4) !important;
			}
			.error {
				background: var(--ge-gradient-danger) !important;
				box-shadow: 0 4px 15px rgba(239, 68, 68, 0.4) !important;
			}

			/* Format option hover */
			.format-option:hover {
				border-color: var(--ge-border-hover) !important;
				background: var(--ge-surface-hover) !important;
			}
			.format-option.selected {
				border-color: var(--ge-primary) !important;
				background: rgba(59, 130, 246, 0.15) !important;
				box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
			}

			/* Toggle hover: only nudge the closed button; while open it must stay next to the panel */
			#gemini-export-toggle:hover {
				transform: translateY(-50%) scale(1.05);
				box-shadow: 0 8px 25px rgba(102, 126, 234, 0.4);
			}
			#gemini-export-toggle:not(.ge-panel-open):hover {
				right: 8px;
			}

			/* Panel scrollbar */
			#gemini-export-panel::-webkit-scrollbar {
				width: 6px;
			}
			#gemini-export-panel::-webkit-scrollbar-track {
				background: transparent;
			}
			#gemini-export-panel::-webkit-scrollbar-thumb {
				background: var(--ge-scroll-thumb);
				border-radius: 3px;
			}
			#gemini-export-panel::-webkit-scrollbar-thumb:hover {
				background: var(--ge-scroll-thumb-hover);
			}

			/* TOC scrollbar */
			#conversation-directory::-webkit-scrollbar {
				width: 5px;
			}
			#conversation-directory::-webkit-scrollbar-track {
				background: transparent;
			}
			#conversation-directory::-webkit-scrollbar-thumb {
				background: var(--ge-scroll-thumb);
				border-radius: 3px;
			}
			#conversation-directory::-webkit-scrollbar-thumb:hover {
				background: var(--ge-scroll-thumb-hover);
			}

			/* TOC item */
			.gemini-conversation-directory-item {
				padding: 10px 12px;
				font-size: 12px;
				line-height: 1.4;
				color: var(--ge-panel-text);
				border-bottom: 1px solid var(--ge-divider);
				cursor: pointer;
				transition: all 150ms ease;
			}
			.gemini-conversation-directory-item:hover {
				background: var(--ge-surface-hover);
				padding-left: 16px;
			}
			.gemini-conversation-directory-item.active {
				background: rgba(59, 130, 246, 0.15);
				border-left: 2px solid var(--ge-primary);
				padding-left: 14px;
			}

			/* TOC collapse button */
			.directory-toggle-btn:hover {
				background: var(--ge-surface-hover) !important;
			}
			.directory-header:hover {
				background: var(--ge-surface);
			}

			/* Toast styles */
			.aihub-toast {
				padding: 12px 16px;
				border-radius: 12px;
				font-size: 13px;
				font-weight: 500;
				backdrop-filter: blur(20px);
				-webkit-backdrop-filter: blur(20px);
				box-shadow: 0 8px 32px rgba(31, 38, 135, 0.25);
				animation: aihub-toast-in 300ms cubic-bezier(0.4, 0, 0.2, 1);
				max-width: 320px;
			}
			.aihub-toast-success {
				background: rgba(16, 185, 129, 0.9);
				color: white;
				border: 1px solid rgba(255, 255, 255, 0.2);
			}
			.aihub-toast-error {
				background: rgba(239, 68, 68, 0.9);
				color: white;
				border: 1px solid rgba(255, 255, 255, 0.2);
			}
			.aihub-toast-info {
				background: rgba(59, 130, 246, 0.9);
				color: white;
				border: 1px solid rgba(255, 255, 255, 0.2);
			}
			@keyframes aihub-toast-in {
				from {
					transform: translateX(100%);
					opacity: 0;
				}
				to {
					transform: translateX(0);
					opacity: 1;
				}
			}
			@keyframes aihub-toast-out {
				from {
					transform: translateX(0);
					opacity: 1;
				}
				to {
					transform: translateX(100%);
					opacity: 0;
				}
			}

			/* Accessibility: reduce motion */
			@media (prefers-reduced-motion: reduce) {
				* {
					transition-duration: 0.01ms !important;
					animation-duration: 0.01ms !important;
				}
			}

			/* Focus style */
			:focus-visible {
				outline: 2px solid var(--ge-primary);
				outline-offset: 2px;
			}
		`);

		startConversationDirectoryObserver();
		scheduleConversationDirectoryUpdate(0);
		updateConversationDirectoryPanelPosition();
		initDirectoryDrag();

		// Re-fit the panel when the device rotates or the window is resized.
		window.addEventListener('resize', () => applySidePanelWidth());

		console.log("UI elements created");
	}

	// format selector initialization
	function initFormatSelector() {
		const options = formatSelector.querySelectorAll('.format-option');
		const currentFormat = window.__GEMINI_EXPORT_FORMAT || 'txt';

		// set initial selected state
		options.forEach(option => {
			if (option.dataset.format === currentFormat) {
				option.classList.add('selected');
			}

			// add click handler
			option.addEventListener('click', () => {
				options.forEach(opt => opt.classList.remove('selected'));
				option.classList.add('selected');
				window.__GEMINI_EXPORT_FORMAT = option.dataset.format;
				updateStatus(`Export format switched to: ${option.dataset.format.toUpperCase()}`);

				// clear the status message after 2 seconds
				setTimeout(() => {
					if (statusDiv.textContent.includes('Export format switched')) {
						updateStatus('');
					}
				}, 2000);
			});
		});
	}

	// Keep the panel and its toggle button inside the current viewport.
	function applySidePanelWidth(isOpen) {
		if (!sidePanel || !toggleButton) return;
		const width = getSidePanelWidth();
		const open = isOpen === undefined ? sidePanel.style.right === '0px' : isOpen;
		sidePanel.style.width = `${width}px`;
		sidePanel.style.right = open ? '0px' : `-${width}px`;
		toggleButton.style.right = open ? `${width}px` : '0px';
		updateConversationDirectoryPanelPosition();
	}

	// panel toggle
	function togglePanel() {
		const isOpen = sidePanel.style.right === '0px';

		// The TOC only appears after the user has opened and closed the panel once.
		if (isOpen) tocUnlocked = true;

		safeSetInnerHTML(toggleButton, isOpen ? '<' : '>');
		toggleButton.classList.toggle('ge-panel-open', !isOpen);
		applySidePanelWidth(!isOpen);
	}

	function updateConversationDirectoryPanelPosition() {
		if (!conversationDirectoryPanel || !sidePanel) return;
		const isOpen = sidePanel.style.right === '0px';
		const panelWidth = getSidePanelWidth();
		const tocWidth = Math.min(280, window.innerWidth - 16);

		// Hide the TOC until the panel has been opened and closed once, and on
		// small screens while the open panel leaves no room for it.
		const noRoomBesidePanel = isOpen && panelWidth + 20 + tocWidth + 8 > window.innerWidth;
		conversationDirectoryPanel.style.display = !tocUnlocked || noRoomBesidePanel ? 'none' : '';

		const savedPos = loadDirectoryPosition();
		if (savedPos) return;
		conversationDirectoryPanel.style.right = isOpen
			? `${panelWidth + 20}px`
			: `${Math.min(44, Math.max(8, window.innerWidth - tocWidth - 8))}px`;
	}

	function updateStatus(message) {
		if (statusDiv) {
			statusDiv.textContent = message;
			statusDiv.style.display = message ? 'block' : 'none';
		}
		console.log(`[Status] ${message}`);
	}

	// Toast notification system
	function showToast(message, type = 'info', duration = 3000) {
		if (!toastContainer) {
			toastContainer = document.getElementById('aihub-toast-container');
		}
		if (!toastContainer) return;

		const toast = document.createElement('div');
		toast.className = `aihub-toast aihub-toast-${type}`;
		toast.textContent = message;
		toastContainer.appendChild(toast);

		// auto-remove
		setTimeout(() => {
			toast.style.animation = 'aihub-toast-out 300ms cubic-bezier(0.4, 0, 0.2, 1) forwards';
			setTimeout(() => {
				if (toast.parentNode) toast.parentNode.removeChild(toast);
			}, 300);
		}, duration);
	}


	// --- Core logic (scroll export) ---

	// Canvas extraction
	async function extractCanvasContent() {
		console.log("Starting Canvas content extraction...");
		const canvasData = [];
		const seen = new Set();
		const wait = (ms) => new Promise(r => setTimeout(r, ms));

		// scroll to extract Monaco content
		async function extractScrollableMonaco(panel) {
			try {
				const scrollable = panel.querySelector('.monaco-scrollable-element');
				const linesContainer = panel.querySelector('.view-lines, .lines-content');
				if (!scrollable || !linesContainer) return null;

				const { scrollHeight, clientHeight } = scrollable;
				if (scrollHeight <= clientHeight + 50) return null;

				const originalScrollTop = scrollable.scrollTop;
				const lineMap = new Map();
				let currentScroll = 0;
				const maxAttempts = 150;

				for (let i = 0; i < maxAttempts && currentScroll < scrollHeight; i++) {
					scrollable.scrollTop = currentScroll;
					await wait(80);
					const lines = linesContainer.querySelectorAll('.view-line');
					lines.forEach(line => {
						const top = parseInt(line.style.top || '0', 10);
						if (!isNaN(top)) lineMap.set(top, line.textContent || '');
					});
					currentScroll += clientHeight;
				}
				scrollable.scrollTop = originalScrollTop;

				if (lineMap.size === 0) return null;
				return Array.from(lineMap.entries()).sort((a, b) => a[0] - b[0]).map(e => e[1]).join('\n');
			} catch (e) {
				console.error('Scroll extraction failed', e);
				return null;
			}
		}

		// find immersive-panel
		const panels = Array.from(document.querySelectorAll('immersive-panel, code-immersive-panel'));
		let targetPanel = panels.find(p => {
			const rect = p.getBoundingClientRect();
			return rect.width > 0 && rect.height > 0;
		}) || panels[0];

		if (targetPanel) {
			// switch to code mode
			const tabGroup = targetPanel.querySelector('mat-button-toggle-group');
			if (tabGroup) {
				const codeTab = Array.from(tabGroup.querySelectorAll('mat-button-toggle')).find(
					tab => /code/i.test(tab.textContent || '')
				);
				if (codeTab && !codeTab.classList.contains('mat-button-toggle-checked')) {
					const btn = codeTab.querySelector('button');
					if (btn) btn.click();
					let attempts = 0;
					while (attempts < 30) {
						await wait(100);
						if (targetPanel.querySelectorAll('.view-line').length > 5) break;
						attempts++;
					}
				}
			}

			let codeContent = '';

			updateStatus('Scanning Canvas code...');
			const scrolledContent = await extractScrollableMonaco(targetPanel);
			if (scrolledContent) codeContent = scrolledContent;

			if (!codeContent) {
				let viewLines = targetPanel.querySelectorAll('.view-line');
				if (viewLines.length <= 1) { await wait(500); viewLines = targetPanel.querySelectorAll('.view-line'); }

				if (viewLines.length > 0) {
					codeContent = Array.from(viewLines).map(line => line.textContent || '').join('\n').trim();
				}

				if (!codeContent) {
					const rawEl = targetPanel.querySelector('.lines-content, .monaco-scrollable-element');
					if (rawEl) codeContent = (rawEl.textContent || '').trim();
				}

				if (!codeContent) {
					const monacoEditor = targetPanel.querySelector('.monaco-editor');
					if (monacoEditor) codeContent = (monacoEditor.textContent || '').trim();
				}
			}

			if (codeContent) {
				const key = codeContent.substring(0, 100);
				if (!seen.has(key)) {
					seen.add(key);
					const langHint = targetPanel.querySelector('[data-mode-id]')?.getAttribute('data-mode-id')
						|| targetPanel.querySelector('.detected-link')?.textContent?.toLowerCase()
						|| 'html';
					canvasData.push({
						type: 'code', index: canvasData.length + 1, content: codeContent.trim(), language: langHint, source: 'canvas'
					});
				}
			}
		}

		// extract code blocks
		const codeBlocks = document.querySelectorAll('code-block, pre code, .code-block');
		codeBlocks.forEach((block) => {
			if (block.closest('immersive-panel, code-immersive-panel')) return;

			const codeContent = block.textContent || block.innerText;
			if (!codeContent || !codeContent.trim()) return;
			const trimmedContent = codeContent.trim();
			const key = trimmedContent.substring(0, 100);
			if (seen.has(key)) return;
			seen.add(key);
			canvasData.push({
				type: 'code',
				index: canvasData.length + 1,
				content: trimmedContent,
				language: block.querySelector('[data-lang]')?.getAttribute('data-lang') || 'unknown',
				source: 'code-block'
			});
		});

		// extract response text
		if (canvasData.length === 0) {
			const responseElements = document.querySelectorAll('.markdown, .model-response-text');
			responseElements.forEach((element) => {
				if (element.closest('code-block') || element.querySelector('code-block')) return;
				const textContent = element.textContent || element.innerText;
				if (!textContent || !textContent.trim()) return;
				const trimmedContent = textContent.trim();
				const key = trimmedContent.substring(0, 100);
				if (seen.has(key)) return;
				seen.add(key);
				canvasData.push({
					type: 'text',
					index: canvasData.length + 1,
					content: trimmedContent,
					source: 'response'
				});
			});
		}

		console.log(`Canvas extraction complete; exported ${canvasData.length} blocks`);
		return canvasData;
	}

	function formatCanvasDataForExport(canvasData, context) {
		const mode = (window.__GEMINI_EXPORT_FORMAT || 'txt').toLowerCase();
		const projectName = getProjectName();
		const ts = getCurrentTimestamp();
		const base = `${projectName}_Canvas_${context}_${ts}`;

		function escapeMd(s) {
			return s.replace(/`/g, '\u0060').replace(/</g, '&lt;');
		}

		if (mode === 'txt') {
			let body = `Gemini Canvas Content Export\n=========================================\n\n`;
			canvasData.forEach(item => {
				if (item.type === 'code') {
					body += `--- Code block ${item.index} (${item.language}) ---\n${item.content}\n\n`;
				} else if (item.type === 'text') {
					body += `--- Text content ${item.index} ---\n${item.content}\n\n`;
				} else {
					body += `--- Full content ---\n${item.content}\n\n`;
				}
				body += "------------------------------\n\n";
			});
			body = body.replace(/\n\n------------------------------\n\n$/, '\n').trim();
			return { blob: new Blob([body], { type: 'text/plain;charset=utf-8' }), filename: `${base}.txt` };
		}

		if (mode === 'json') {
			const jsonData = {
				exportType: 'canvas',
				timestamp: ts,
				projectName: projectName,
				content: canvasData
			};
			return { blob: new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json;charset=utf-8' }), filename: `${base}.json` };
		}

		if (mode === 'md') {
			let md = `# ${projectName} Canvas Content Export\n\n`;
			md += `Export time: ${ts}\n\n`;
			canvasData.forEach((item, idx) => {
				md += `## Content block ${idx + 1}\n\n`;
				if (item.type === 'code') {
					md += `**Code block** (language: ${item.language}):\n\n\`\`\`${item.language}\n${item.content}\n\`\`\`\n\n`;
				} else if (item.type === 'text') {
					md += `**Text content**:\n\n${escapeMd(item.content)}\n\n`;
				} else {
					md += `**Full content**:\n\n${escapeMd(item.content)}\n\n`;
				}
				md += `---\n\n`;
			});
			return { blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: `${base}.md` };
		}
	}

	async function handleCanvasExtraction() {
		resetExportPreview();
		captureButtonCanvas.disabled = true;
		captureButtonCanvas.textContent = buttonTextCanvasProcessing;

		try {
			updateStatus('Extracting Canvas content...');
			const canvasData = await extractCanvasContent();

			if (canvasData.length === 0) {
				alert('No content found; make sure the page has code blocks.');
				captureButtonCanvas.textContent = `${errorTextCanvas}: no content`;
				captureButtonCanvas.classList.add('error');
			} else {
				updateStatus(`Formatting ${canvasData.length} blocks...`);
				const exportData = formatCanvasDataForExport(canvasData, 'export');
				await prepareExportPreview(exportData, successTextCanvas);

				captureButtonCanvas.textContent = successTextCanvas;
				captureButtonCanvas.classList.add('success');
			}
		} catch (error) {
			console.error('Canvas export error:', error);
			updateStatus(`Error: ${error.message}`);
			captureButtonCanvas.textContent = `${errorTextCanvas}: processing error`;
			captureButtonCanvas.classList.add('error');
		} finally {
			setTimeout(() => {
				captureButtonCanvas.textContent = buttonTextCanvasExport;
				captureButtonCanvas.disabled = false;
				captureButtonCanvas.classList.remove('success', 'error');
				updateStatus('');
			}, exportTimeout);
		}
	}

	// Combined export
	async function handleCombinedExtraction() {
		resetExportPreview();
		captureButtonCombined.disabled = true;
		captureButtonCombined.textContent = buttonTextCombinedProcessing;

		try {
			updateStatus('1/3: Extracting Canvas...');
			const canvasData = await extractCanvasContent();

			updateStatus('2/3: Scrolling to collect the conversation...');

			collectedData.clear();
			isScrolling = true;
			scrollCount = 0;
			noChangeCounter = 0;

			stopButtonScroll.style.display = 'block';
			stopButtonScroll.disabled = false;
			stopButtonScroll.textContent = buttonTextStopScroll;

			const scroller = getMainScrollerElement_AiStudio();
			if (scroller) {
				const isWindowScroller = (scroller === document.documentElement || scroller === document.body);
				if (isWindowScroller) window.scrollTo({ top: 0, behavior: 'smooth' });
				else scroller.scrollTo({ top: 0, behavior: 'smooth' });
				await delay(1500);
			}

			const scrollSuccess = await autoScrollDown_AiStudio();
			if (scrollSuccess !== false) {
				updateStatus('2/3: Processing conversation data...');
				await delay(500);
				extractDataIncremental_AiStudio();
				await delay(200);
			} else {
				throw new Error('Scrolling failed');
			}

			updateStatus('3/3: Combining export...');
			let scrollData = [];
			if (document.querySelector('#chat-history .conversation-container')) {
				const cs = document.querySelectorAll('#chat-history .conversation-container');
				cs.forEach(c => { if (collectedData.has(c)) scrollData.push(collectedData.get(c)); });
			} else {
				const turns = document.querySelectorAll('ms-chat-turn');
				turns.forEach(t => { if (collectedData.has(t)) scrollData.push(collectedData.get(t)); });
			}

			const combinedData = formatCombinedDataForExport(scrollData, canvasData);
			await prepareExportPreview(combinedData, successTextCombined);

			captureButtonCombined.textContent = successTextCombined;
			captureButtonCombined.classList.add('success');

		} catch (error) {
			console.error('Combined export error:', error);
			updateStatus(`Error: ${error.message}`);
			captureButtonCombined.textContent = `${errorTextCombined}: error`;
			captureButtonCombined.classList.add('error');
		} finally {
			stopButtonScroll.style.display = 'none';
			isScrolling = false;
			setTimeout(() => {
				captureButtonCombined.textContent = buttonTextCombinedExport;
				captureButtonCombined.disabled = false;
				captureButtonCombined.classList.remove('success', 'error');
				updateStatus('');
			}, exportTimeout);
		}
	}

	// Combined data formatting and export
	function formatCombinedDataForExport(scrollData, canvasData) {
		const mode = (window.__GEMINI_EXPORT_FORMAT || 'txt').toLowerCase();
		const projectName = getProjectName();
		const ts = getCurrentTimestamp();
		const base = `${projectName}_Combined_${ts}`;

		function escapeMd(s) {
			return s.replace(/`/g, '\u0060').replace(/</g, '&lt;');
		}

		// deduplicate conversation data
		function deduplicateScrollData(data) {
			if (!data || !Array.isArray(data)) return [];

			const seen = new Set();
			const deduplicated = [];

			data.forEach(item => {
				// create a unique key for the content
				const contentKey = [
					item.userText || '',
					item.thoughtText || '',
					item.responseText || ''
				].join('|||').substring(0, 200); // use the first 200 characters as the unique key

				if (!seen.has(contentKey)) {
					seen.add(contentKey);
					deduplicated.push(item);
				}
			});

			return deduplicated;
		}

		// deduplication
		const deduplicatedScrollData = deduplicateScrollData(scrollData);

		if (mode === 'txt') {
			let body = `Gemini Combined Export (Conversation + Canvas)
=========================================

`;

			// add conversation content
			if (deduplicatedScrollData && deduplicatedScrollData.length > 0) {
				body += `=== Conversation ===

`;
				deduplicatedScrollData.forEach(item => {
					let block = '';
					if (item.userText) block += `--- User ---\n${item.userText}\n\n`;
					if (item.thoughtText) block += `--- AI thinking ---\n${item.thoughtText}\n\n`;
					if (item.responseText) block += `--- AI response ---\n${item.responseText}\n\n`;
					body += block.trim() + "\n\n------------------------------\n\n";
				});
			}

			// add Canvas content
			if (canvasData && canvasData.length > 0) {
				body += `\n\n=== Canvas Content ===\n\n`;
				canvasData.forEach(item => {
					if (item.type === 'code') {
						body += `--- Code block ${item.index} (${item.language}) ---\n${item.content}\n\n`;
					} else if (item.type === 'text') {
						body += `--- Text content ${item.index} ---\n${item.content}\n\n`;
					} else {
						body += `--- Full content ---\n${item.content}\n\n`;
					}
					body += "------------------------------\n\n";
				});
			}

			body = body.replace(/\n\n------------------------------\n\n$/, '\n').trim();
			return { blob: new Blob([body], { type: 'text/plain;charset=utf-8' }), filename: `${base}.txt` };
		}

		if (mode === 'json') {
			const jsonData = {
				exportType: 'combined',
				timestamp: ts,
				projectName: projectName,
				dialogue: [],
				canvas: canvasData || []
			};

			// add conversation data
			if (deduplicatedScrollData && deduplicatedScrollData.length > 0) {
				deduplicatedScrollData.forEach(item => {
					if (item.userText) jsonData.dialogue.push({ role: 'user', content: item.userText, id: `${item.domOrder}-user` });
					if (item.thoughtText) jsonData.dialogue.push({ role: 'thought', content: item.thoughtText, id: `${item.domOrder}-thought` });
					if (item.responseText) jsonData.dialogue.push({ role: 'assistant', content: item.responseText, id: `${item.domOrder}-assistant` });
				});
			}

			return { blob: new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json;charset=utf-8' }), filename: `${base}.json` };
		}

		if (mode === 'md') {
			let md = `# ${projectName} Combined Export

Export time: ${ts}

`;

			// add conversation content
			if (deduplicatedScrollData && deduplicatedScrollData.length > 0) {
				md += `## Conversation

`;
				deduplicatedScrollData.forEach((item, idx) => {
					md += `### Turn ${idx + 1}

`;
					if (item.userText) md += `**User**:

${escapeMd(item.userText)}

`;
					if (item.thoughtText) md += `<details><summary>AI thinking</summary>

${escapeMd(item.thoughtText)}

</details>

`;
					if (item.responseText) md += `**AI response**:

${escapeMd(item.responseText)}

`;
					md += `---

`;
				});
			}

			// add Canvas content
			if (canvasData && canvasData.length > 0) {
				md += `## Canvas Content

`;
				canvasData.forEach((item, idx) => {
					md += `### Content block ${idx + 1}

`;
					if (item.type === 'code') {
						md += `**Code block** (language: ${item.language}):

\`\`\`${item.language}
${item.content}
\`\`\`

`;
					} else if (item.type === 'text') {
						md += `**Text content**:

${escapeMd(item.content)}

`;
					} else {
						md += `**Full content**:

${escapeMd(item.content)}

`;
					}
					md += `---

`;
				});
			}

			return { blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: `${base}.md` };
		}
	}
	function extractDataIncremental_AiStudio() {
		let newlyFoundCount = 0;
		let dataUpdatedInExistingTurn = false;
		const currentTurns = document.querySelectorAll('ms-chat-turn');
		const seenUserTexts = new Set(); // used to deduplicate user messages

		currentTurns.forEach((turn, index) => {
			const turnKey = turn;
			const turnContainer = turn.querySelector('.chat-turn-container.user, .chat-turn-container.model');
			if (!turnContainer) {
				return;
			}

			let isNewTurn = !collectedData.has(turnKey);
			let extractedInfo = collectedData.get(turnKey) || {
				domOrder: index, type: 'unknown', userText: null, thoughtText: null, responseText: null
			};
			if (isNewTurn) {
				collectedData.set(turnKey, extractedInfo);
				newlyFoundCount++;
			}

			let dataWasUpdatedThisTime = false;

			if (turnContainer.classList.contains('user')) {
				if (extractedInfo.type === 'unknown') extractedInfo.type = 'user';
				if (!extractedInfo.userText) {
					let userNode = turn.querySelector('.turn-content ms-cmark-node');
					let userText = userNode ? userNode.innerText.trim() : null;
					if (userText) {
						// check whether the same user message already exists
						if (!seenUserTexts.has(userText)) {
							seenUserTexts.add(userText);
							extractedInfo.userText = userText;
							dataWasUpdatedThisTime = true;
						}
					}
				}
			} else if (turnContainer.classList.contains('model')) {
				if (extractedInfo.type === 'unknown') extractedInfo.type = 'model';

				if (!extractedInfo.thoughtText) {
					let thoughtNode = turn.querySelector('.thought-container .mat-expansion-panel-body');
					if (thoughtNode) {
						let thoughtText = thoughtNode.textContent.trim();
						if (thoughtText && thoughtText.toLowerCase() !== 'thinking process:') {
							extractedInfo.thoughtText = thoughtText;
							dataWasUpdatedThisTime = true;
						}
					}
				}

				if (!extractedInfo.responseText) {
					const responseChunks = Array.from(turn.querySelectorAll('.turn-content > ms-prompt-chunk'));
					const responseTexts = responseChunks
						.filter(chunk => !chunk.querySelector('.thought-container'))
						.map(chunk => {
							const cmarkNode = chunk.querySelector('ms-cmark-node');
							return cmarkNode ? cmarkNode.innerText.trim() : chunk.innerText.trim();
						})
						.filter(text => text);

					if (responseTexts.length > 0) {
						extractedInfo.responseText = responseTexts.join('\n\n');
						dataWasUpdatedThisTime = true;
					} else if (!extractedInfo.thoughtText) {
						const turnContent = turn.querySelector('.turn-content');
						if (turnContent) {
							extractedInfo.responseText = turnContent.innerText.trim();
							dataWasUpdatedThisTime = true;
						}
					}
				}

				if (dataWasUpdatedThisTime) {
					if (extractedInfo.thoughtText && extractedInfo.responseText) extractedInfo.type = 'model_thought_reply';
					else if (extractedInfo.responseText) extractedInfo.type = 'model_reply';
					else if (extractedInfo.thoughtText) extractedInfo.type = 'model_thought';
				}
			}

			if (dataWasUpdatedThisTime) {
				collectedData.set(turnKey, extractedInfo);
				dataUpdatedInExistingTurn = true;
			}
		});

		if (currentTurns.length > 0 && collectedData.size === 0) {
			console.warn("Warning (scroll export): chat turns (ms-chat-turn) are present on the page but no data could be extracted. The CSS selectors may be completely broken; press F12 to inspect and update the selectors in extractDataIncremental_Gemini.");
			updateStatus(`Warning: could not extract data from the chat history; check the script!`);
		} else {
			updateStatus(`Scrolling ${scrollCount}/${MAX_SCROLL_ATTEMPTS}... ${collectedData.size} records collected.`);
		}
		scheduleConversationDirectoryUpdate(0);

		return newlyFoundCount > 0 || dataUpdatedInExistingTurn;
	}

	async function autoScrollDown_AiStudio() {
		console.log("Starting automatic scrolling (scroll export)...");
		isScrolling = true; collectedData.clear(); scrollCount = 0; noChangeCounter = 0;
		const scroller = getMainScrollerElement_Dispatch();
		if (!scroller) {
			updateStatus('Error (scroll): scroll area not found');
			alert('Could not find the chat scroll area, so automatic scrolling is not possible. Check the selectors in the script.');
			isScrolling = false; return false;
		}
		console.log('Scroll element used (scroll export):', scroller);
		const isWindowScroller = (scroller === document.documentElement || scroller === document.body);
		const getScrollTop = () => isWindowScroller ? window.scrollY : scroller.scrollTop;
		const getScrollHeight = () => isWindowScroller ? document.documentElement.scrollHeight : scroller.scrollHeight;
		const getClientHeight = () => isWindowScroller ? window.innerHeight : scroller.clientHeight;
		updateStatus(`Starting incremental scrolling (up to ${MAX_SCROLL_ATTEMPTS} attempts)...`);
		let lastScrollHeight = -1;

		while (scrollCount < MAX_SCROLL_ATTEMPTS && isScrolling) {
			const currentScrollTop = getScrollTop(); const currentScrollHeight = getScrollHeight(); const currentClientHeight = getClientHeight();
			if (currentScrollHeight === lastScrollHeight) { noChangeCounter++; } else { noChangeCounter = 0; }
			lastScrollHeight = currentScrollHeight;
			if (noChangeCounter >= SCROLL_STABILITY_CHECKS && currentScrollTop + currentClientHeight >= currentScrollHeight - 20) {
				console.log("Scrollbar appears to be at the bottom (scroll export); stopping.");
				updateStatus(`Scroll complete (reached bottom).`);
				break;
			}
			if (currentScrollTop === 0 && scrollCount > 10) {
				console.log("Scrollbar returned to the top (scroll export); stopping.");
				updateStatus(`Scroll complete (returned to top).`);
				break;
			}
			const targetScrollTop = currentScrollTop + (currentClientHeight * SCROLL_INCREMENT_FACTOR);
			if (isWindowScroller) { window.scrollTo({ top: targetScrollTop, behavior: 'smooth' }); } else { scroller.scrollTo({ top: targetScrollTop, behavior: 'smooth' }); }
			scrollCount++;
			updateStatus(`Scrolling ${scrollCount}/${MAX_SCROLL_ATTEMPTS}... waiting ${SCROLL_DELAY_MS}ms... (${collectedData.size} records collected.)`);
			await delay(SCROLL_DELAY_MS);
			// use unified dispatch: prefer the Gemini structure, then AI Studio
			try { extractDataIncremental_Dispatch(); } catch (e) { console.warn('Dispatched extraction failed; falling back to AI Studio extraction', e); try { extractDataIncremental_AiStudio(); } catch (_) { } }
			if (!isScrolling) {
				console.log("Manual stop signal detected (scroll export); exiting scroll loop."); break;
			}
		}

		if (!isScrolling && scrollCount < MAX_SCROLL_ATTEMPTS) {
			updateStatus(`Scrolling stopped manually (${scrollCount} scrolls).`);
		} else if (scrollCount >= MAX_SCROLL_ATTEMPTS) {
			updateStatus(`Scrolling stopped: maximum attempts reached (${MAX_SCROLL_ATTEMPTS}).`);
		}
		isScrolling = false;
		return true;
	}

	function resetExportPreview() {
		pendingExport = null;
		exportPreviewSection.style.display = 'none';
		exportPreviewText.value = '';
		exportPreviewFilename.textContent = '';
	}

	// Show the exact file contents in the panel; downloading becomes a separate, explicit action.
	async function prepareExportPreview(exportPack, successMessage) {
		if (!exportPack || !exportPack.blob) throw new Error('No export data was generated.');
		const text = await exportPack.blob.text();
		pendingExport = {
			text,
			filename: exportPack.filename,
			mimeType: exportPack.blob.type || 'text/plain;charset=utf-8'
		};
		exportPreviewText.value = text;
		exportPreviewFilename.textContent = exportPack.filename;
		exportPreviewSection.style.display = 'block';
		updateStatus(`${successMessage}: ${exportPack.filename}. Review, copy, or download it below.`);
	}

	async function copyPendingExport() {
		if (!pendingExport) return;
		let copied = false;
		try {
			if (navigator.clipboard && navigator.clipboard.writeText) {
				await navigator.clipboard.writeText(pendingExport.text);
				copied = true;
			}
		} catch (_) { }
		if (!copied) {
			try {
				exportPreviewText.focus();
				exportPreviewText.select();
				copied = document.execCommand('copy');
				exportPreviewText.setSelectionRange(0, 0);
			} catch (_) { }
		}
		if (!copied) {
			updateStatus('Copy failed; select the preview text and copy it manually.');
			return;
		}
		safeSetInnerHTML(copyExportButton, CHECK_ICON);
		copyExportButton.title = 'Copied';
		copyExportButton.setAttribute('aria-label', 'Copied');
		setTimeout(() => {
			safeSetInnerHTML(copyExportButton, CLIPBOARD_ICON);
			copyExportButton.title = 'Copy to clipboard';
			copyExportButton.setAttribute('aria-label', 'Copy to clipboard');
		}, 1500);
		updateStatus('Export text copied to clipboard.');
	}

	function downloadPendingExport() {
		if (!pendingExport) return;
		const blob = new Blob([pendingExport.text], { type: pendingExport.mimeType });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = pendingExport.filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		updateStatus(`Downloaded: ${pendingExport.filename}`);
	}

	function formatAndExport(sortedData, context) { // multi-format scaffold
		const mode = (window.__GEMINI_EXPORT_FORMAT || 'txt').toLowerCase();
		const projectName = getProjectName();
		const ts = getCurrentTimestamp();
		const base = `${projectName}_${context}_${ts}`;

		// deduplicate the data
		function deduplicateData(data) {
			if (!data || !Array.isArray(data)) return [];

			const seen = new Set();
			const deduplicated = [];

			data.forEach(item => {
				// create a unique key for the content
				const contentKey = [
					item.userText || '',
					item.thoughtText || '',
					item.responseText || ''
				].join('|||').substring(0, 200); // use the first 200 characters as the unique key

				if (!seen.has(contentKey)) {
					seen.add(contentKey);
					deduplicated.push(item);
				}
			});

			return deduplicated;
		}

		// deduplication
		const deduplicatedData = deduplicateData(sortedData);

		function escapeMd(s) {
			return s.replace(/`/g, '\u0060').replace(/</g, '&lt;');
		}
		if (mode === 'txt') {
			let header = context === 'scroll' ? 'Gemini Chat History (scroll capture)' : 'Gemini Conversation (SDK code)';
			let body = `${header}\n=========================================\n\n`;
			deduplicatedData.forEach(item => {
				let block = '';
				if (item.userText) block += `--- User ---\n${item.userText}\n\n`;
				if (item.thoughtText) block += `--- AI thinking ---\n${item.thoughtText}\n\n`;
				if (item.responseText) block += `--- AI response ---\n${item.responseText}\n\n`;
				if (!block) {
					block = '--- Turn (content incomplete or extraction failed) ---\n';
					if (item.thoughtText) block += `Thinking (possibly incomplete): ${item.thoughtText}\n`;
					if (item.responseText) block += `Response (possibly incomplete): ${item.responseText}\n`;
					block += '\n';
				}
				body += block.trim() + "\n\n------------------------------\n\n";
			});
			body = body.replace(/\n\n------------------------------\n\n$/, '\n').trim();
			return { blob: new Blob([body], { type: 'text/plain;charset=utf-8' }), filename: `${base}.txt` };
		}
		if (mode === 'json') {
			let arr = [];
			deduplicatedData.forEach(item => {
				if (item.userText) arr.push({ role: 'user', content: item.userText, id: `${item.domOrder}-user` });
				if (item.thoughtText) arr.push({ role: 'thought', content: item.thoughtText, id: `${item.domOrder}-thought` });
				if (item.responseText) arr.push({ role: 'assistant', content: item.responseText, id: `${item.domOrder}-assistant` });
			});
			return { blob: new Blob([JSON.stringify(arr, null, 2)], { type: 'application/json;charset=utf-8' }), filename: `${base}.json` };
		}
		if (mode === 'md') { // full Markdown format
			let md = `# ${projectName} Conversation Export (${context})\n\n`;
			md += `Export time: ${ts}\n\n`;
			deduplicatedData.forEach((item, idx) => {
				md += `## Turn ${idx + 1}\n\n`;
				if (item.userText) md += `**User**:\n\n${escapeMd(item.userText)}\n\n`;
				if (item.thoughtText) md += `<details><summary>AI thinking</summary>\n\n${escapeMd(item.thoughtText)}\n\n</details>\n\n`;
				if (item.responseText) md += `**AI response**:\n\n${escapeMd(item.responseText)}\n\n`;
				md += `---\n\n`;
			});
			return { blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: `${base}.md` };
		}
	}
	async function formatAndPrepareScrollExport() { // unified dispatch for Gemini/AI Studio
		updateStatus(`Processing ${collectedData.size} scroll records and generating a file...`);
		let sorted = [];
		if (document.querySelector('#chat-history .conversation-container')) {
			const cs = document.querySelectorAll('#chat-history .conversation-container');
			cs.forEach(c => { if (collectedData.has(c)) sorted.push(collectedData.get(c)); });
		} else {
			const turns = document.querySelectorAll('ms-chat-turn');
			turns.forEach(t => { if (collectedData.has(t)) sorted.push(collectedData.get(t)); });
		}
		if (!sorted.length) {
			updateStatus('No valid scroll records were collected.');
			alert('No chat records were collected after scrolling; cannot export.');
			captureButtonScroll.textContent = buttonTextStartScroll; captureButtonScroll.disabled = false; captureButtonScroll.classList.remove('success', 'error'); updateStatus('');
			return;
		}
		try {
			const pack = formatAndExport(sorted, 'scroll');
			await prepareExportPreview(pack, successTextScroll);
			captureButtonScroll.textContent = successTextScroll; captureButtonScroll.classList.add('success');
		} catch (e) {
			console.error('Scroll export preview creation failed:', e);
			captureButtonScroll.textContent = `${errorTextScroll}: preview creation failed`; captureButtonScroll.classList.add('error'); alert('Error creating the scroll export preview: ' + e.message);
		}
		setTimeout(() => { captureButtonScroll.textContent = buttonTextStartScroll; captureButtonScroll.disabled = false; captureButtonScroll.classList.remove('success', 'error'); updateStatus(''); }, exportTimeout);
	}

	// TODO 2025-09-08: Could later auto-expand Gemini's hidden thinking by simulating a click on the "Show thinking" button; currently marked with a placeholder
	// TODO 2025-09-08: Full Markdown formatting is not implemented yet; currently outputs a placeholder header for backward compatibility

	async function handleScrollExtraction() {
		if (isScrolling) return;
		resetExportPreview();
		captureButtonScroll.disabled = true;
		captureButtonScroll.textContent = 'Scrolling..';
		stopButtonScroll.style.display = 'block';
		stopButtonScroll.disabled = false;
		stopButtonScroll.textContent = buttonTextStopScroll;

		// scroll to the top of the page first
		const scroller = getMainScrollerElement_Dispatch();
		if (scroller) {
			updateStatus('Scrolling to the top..');
			const isWindowScroller = (scroller === document.documentElement || scroller === document.body);
			if (isWindowScroller) {
				window.scrollTo({ top: 0, behavior: 'smooth' });
			} else {
				scroller.scrollTo({ top: 0, behavior: 'smooth' });
			}
			await delay(1500); // wait for the scroll animation to finish
		}

		updateStatus('Initializing scroll (scroll export)...');

		try {
			const scrollSuccess = await autoScrollDown_AiStudio();
			if (scrollSuccess !== false) {
				captureButtonScroll.textContent = buttonTextProcessingScroll;
				updateStatus('Scrolling finished; preparing final processing..');
				await delay(500);
				extractDataIncremental_AiStudio();
				await delay(200);
				await formatAndPrepareScrollExport();
			} else {
				captureButtonScroll.textContent = `${errorTextScroll}: scrolling failed`;
				captureButtonScroll.classList.add('error');
				setTimeout(() => {
					captureButtonScroll.textContent = buttonTextStartScroll;
					captureButtonScroll.disabled = false;
					captureButtonScroll.classList.remove('error');
					updateStatus('');
				}, exportTimeout);
			}
		} catch (error) {
			console.error('Error occurred during scroll processing', error);
			updateStatus(`Error (scroll export): ${error.message}`);
			alert(`Error during scroll processing: ${error.message}`);
			captureButtonScroll.textContent = `${errorTextScroll}: processing error`;
			captureButtonScroll.classList.add('error');
			setTimeout(() => {
				captureButtonScroll.textContent = buttonTextStartScroll;
				captureButtonScroll.disabled = false;
				captureButtonScroll.classList.remove('error');
				updateStatus('');
			}, exportTimeout);
			isScrolling = false;
		} finally {
			stopButtonScroll.style.display = 'none';
			isScrolling = false;
		}
	}

	// --- Script initialization ---
	console.log("Gemini_Chat_Export script (v1.3.1 - AI Studio support): waiting for page load (2.5 seconds)...");
	startThemeSync();
	setTimeout(createUI, 2500);

})();
