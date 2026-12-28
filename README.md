# Gemini Chat Export Extension

🚀 One-click export of chat conversations from the web versions of Google Gemini / AI Studio, with support for multiple formats (TXT/JSON/Markdown) and a smart navigation table of contents.

**Current version: v1.3.3**

## Install (Tampermonkey)

Copy this URL and paste it into your browser (with Tampermonkey installed) to install:

```text
https://github.com/djsnipa1/gemini-exporter/releases/latest/download/gemini_chat_export.user.js
```

Or just open it directly: [Install gemini_chat_export.user.js](https://github.com/djsnipa1/gemini-exporter/releases/latest/download/gemini_chat_export.user.js)

## ✨ Key Features

- **Multi-platform support**: export conversations from both [Google Gemini](https://gemini.google.com/app) and [Google AI Studio](https://aistudio.google.com/) chat pages.
- **Smart conversation TOC**: a separate panel on the right automatically extracts your questions; click an entry to jump straight to that point in the conversation.
- **Dark/light theme sync**: detects theme changes on the official Gemini site and switches the UI between dark and light mode in real time.
- **Auto-scroll export**: intelligently scrolls through the entire chat interface to capture every message, so even long conversations are exported completely.
- **Canvas content export**: export in-page Canvas/sidebar content such as code blocks and documents separately.
- **Combined export**: export the chat conversation and Canvas content together in one click, with a unified data structure.
- **Multiple formats**: choose from TXT, JSON and Markdown.
- **Visual format selection**: an intuitive format switcher lets you set the export format with one click.
- **Modern interface**: professional business color scheme with an emoji-free design for a clean, focused UI.
- **Safe and reliable**: follows the TrustedHTML security policy and is compatible with the latest Chrome/Edge browsers.

## 🛠️ Installation

1. Install a userscript manager such as [Tampermonkey](https://www.tampermonkey.net/).
2. Open the userscript URL and choose **Install** in your userscript manager:

   ```text
   https://github.com/djsnipa1/gemini-exporter/releases/latest/download/gemini_chat_export.user.js
   ```

   Direct link: [Install gemini_chat_export.user.js](https://github.com/djsnipa1/gemini-exporter/releases/latest/download/gemini_chat_export.user.js)

Installing from this URL (rather than pasting the code into a blank script) is what enables automatic updates. The script's `@updateURL` and `@downloadURL` both point to the same `releases/latest/download` URL, so when a new release with a higher `@version` is published, your userscript manager will detect it and offer to update. Tampermonkey checks for updates on its configured interval.

## 🧪 Development

A zero-dependency dev server is included. It serves a fixture page that mimics the Gemini and AI Studio DOM, loads the userscript directly from disk, and reloads the page whenever you edit the script or fixture.

```bash
npm run dev
```

- Gemini fixture: <http://localhost:5173/>
- AI Studio fixture: <http://localhost:5173/?aistudio>
- `npm run check` runs a syntax check on the userscript.

### Committing and pushing changes (checklist)

`gemini_chat_export.user.js` at the repo root is the final userscript — there is no build step. Every change that you want users to receive needs a version bump, a commit, a push, and a GitHub release.

**1. Bump the version in all 4 places** (pick the next number, e.g. `1.3.3` → `1.3.4`):

| File | What to change |
| --- | --- |
| `gemini_chat_export.user.js` | `// @version      1.3.3` (this is what Tampermonkey compares) |
| `gemini_chat_export.user.js` | Panel footer: `v1.3.3 \| sxuan © 2025-2026` |
| `gemini_chat_export.user.js` | Startup log: `Gemini_Chat_Export script (v1.3.3 - AI Studio support)...` |
| `README.md` | `**Current version: v1.3.3**` |

**2. Verify syntax and review your changes:**

```bash
npm run check
git status
git diff
```

**3. Commit and push to `main`:**

```bash
git add README.md gemini_chat_export.user.js
git commit -m "feat: short description of the change"
git push origin main
```

**4. Publish a GitHub release** (required — `@updateURL` and `@downloadURL` both point to `releases/latest/download`, so users only get the update once a release with the script attached exists). Requires the [GitHub CLI](https://cli.github.com/):

```bash
git tag -a v1.3.4 -m "Release v1.3.4"
git push origin v1.3.4
gh release create v1.3.4 gemini_chat_export.user.js --generate-notes
```

Use the same version as `@version` with a leading `v` (for example `1.3.4` → `v1.3.4`). Check `gh release list` to confirm the new release is **Latest**, and `gh release view v1.3.4 --json assets` to confirm `gemini_chat_export.user.js` is attached.

**If `git push` fails with "Invalid username or token":** GitHub no longer accepts account passwords over HTTPS. Log in with `gh auth login`, then tell git to use that token:

```bash
git config --local credential.helper "!$(command -v gh) auth git-credential"
# if another credential helper still wins, run the push with only the gh helper:
git -c credential.helper= -c credential.helper="!$(command -v gh) auth git-credential" push origin main
```

Tampermonkey checks for updates on its configured interval; to force it immediately, use **Dashboards → Utilities → Check for updates**.

The export panel appears about 2.5 seconds after the page loads (the script's own startup delay). The **Download file** button saves to your normal downloads folder. Set `PORT` to use a different port, e.g. `PORT=3000 npm run dev`.

For a more full-featured userscript toolchain with HMR and metadata generation, [vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey) is another option, but it expects a Vite project rather than a single standalone file.

## 📖 How to Use

### Basics

1. Open a chat page on [Google Gemini](https://gemini.google.com/app) or [Google AI Studio](https://aistudio.google.com/).
2. Click the **"<"** button on the right side of the page to expand the export panel.
3. **Choose a format**: click the switcher at the top of the panel to toggle between TXT / JSON / MD.
4. **Choose an action**:
   - **Export conversation (scroll)**: automatically scrolls and captures the entire chat history.
   - **Export Canvas**: exports only the code blocks and documents on the current page.
   - **Export conversation + Canvas**: the most complete backup option, including the conversation and all attached content.
5. **Review, copy, or download**: exports no longer download automatically. The generated file contents appear in the **Export preview** box; use the clipboard icon to copy them or click **Download file** to save the file.

### Advanced: Conversation TOC

- **Real-time indexing**: the script automatically analyzes the current conversation, extracts your questions and displays them in a separate TOC panel on the right.
- **Quick jump**: click an entry in the TOC and the page scrolls to the corresponding conversation.
- **Independent display**: the TOC panel is separate from the export sidebar, so it can stay visible even when the sidebar is hidden (if you want it to).

### Theme sync

- The script automatically detects the background brightness of the official Gemini page.
- When you switch themes in Gemini settings, the export panel and TOC colors adjust to match.

## 📁 Export Formats

- **Markdown (recommended)**: the clearest structure.
- **JSON**: standard structured data, ideal for importing into other tools or for data analysis.
- **TXT**: the most universal plain-text format, with clear separator lines.

## 🔧 Troubleshooting

- **Incomplete export**: before starting, try scrolling up manually a bit, or increase `SCROLL_DELAY_MS` to a higher value (e.g. 1500).
- **Button doesn't appear**: make sure the Tampermonkey script is enabled, then refresh the page.
- **TOC not updating**: long conversations may cause a brief delay (about 200 ms) — just wait a moment.

## 📄 License

This project is open source under the Apache 2.0 License.

Source code: [https://github.com/djsnipa1/gemini-exporter](https://github.com/djsnipa1/gemini-exporter)
This project was forked from this repo: [https://github.com/Sxuan-Coder/gemini_chat_export](https://github.com/Sxuan-Coder/gemini_chat_export). Almost all of the code was by this author. I have only added a few tweaks around the edges. Thank you for your time and hard work [Sxuan-Coder](https://github.com/Sxuan-Coder)!

---

💡 **Note**: This script is intended to help users back up their own chat history. Please do not use it to illegally scrape other people's private data.
