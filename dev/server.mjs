import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const port = Number(process.env.PORT ?? 5173);

const scriptPath = path.join(root, 'gemini_chat_export.user.js');
const htmlPath = path.join(here, 'index.html');
const loaderPath = path.join(here, 'loader.js');

const clients = new Set();
let debounceTimer;

function notifyReload() {
	clearTimeout(debounceTimer);
	debounceTimer = setTimeout(() => {
		for (const response of clients) {
			response.write('event: reload\ndata: {}\n\n');
		}
		console.log('[dev] reload sent');
	}, 120);
}

fs.watch(root, (_event, filename) => {
	if (filename === 'gemini_chat_export.user.js') notifyReload();
});

fs.watch(here, (_event, filename) => {
	if (filename === 'index.html' || filename === 'loader.js') notifyReload();
});

const server = http.createServer((request, response) => {
	let pathname;
	try {
		pathname = new URL(request.url, `http://localhost:${port}`).pathname;
	} catch {
		response.writeHead(400).end('Bad request');
		return;
	}

	if (pathname === '/') {
		const html = fs.readFileSync(htmlPath, 'utf8');
		const loader = fs.readFileSync(loaderPath, 'utf8');
		const injected = html.replace('</body>', `<script>\n${loader}\n</script>\n</body>`);
		response.writeHead(200, {
			'Content-Type': 'text/html; charset=utf-8',
			'Cache-Control': 'no-store'
		});
		response.end(injected);
		return;
	}

	if (pathname === '/userscript.js') {
		response.writeHead(200, {
			'Content-Type': 'application/javascript; charset=utf-8',
			'Cache-Control': 'no-store'
		});
		response.end(fs.readFileSync(scriptPath, 'utf8'));
		return;
	}

	if (pathname === '/events') {
		response.writeHead(200, {
			'Content-Type': 'text/event-stream; charset=utf-8',
			'Cache-Control': 'no-cache, no-transform',
			Connection: 'keep-alive',
			'X-Accel-Buffering': 'no'
		});
		response.write('retry: 500\n\n');
		clients.add(response);
		request.on('close', () => clients.delete(response));
		return;
	}

	response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
	response.end('Not found');
});

server.listen(port, () => {
	console.log(`[dev] Gemini fixture:    http://localhost:${port}/`);
	console.log(`[dev] AI Studio fixture: http://localhost:${port}/?aistudio`);
	console.log('[dev] Watching the userscript and dev/* — edits reload the page automatically.');
});
