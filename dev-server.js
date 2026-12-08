// Local server for the demo, because `vercel dev` is not installed.
// Node built-ins only. Serves the static files and runs /api/*.js
// with a small Vercel-like req/res (req.body, res.status().json()).
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const port = Number(process.env.PORT) || 3000;

// load .env.local into process.env
if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const hidden = ['.env', 'api/', 'lib/', 'prompts/', 'examples/', 'test/', '.git', 'dev-server.js'];

async function runApi(name, req, res) {
  const file = path.join(root, 'api', `${name}.js`);
  if (!existsSync(file)) return send(res, 404, 'Not found');

  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }

  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); return res; };

  // reload the handler file on each request, so edits show without a restart
  const { default: handler } = await import(`${pathToFileURL(file)}?t=${Date.now()}`);
  await handler(req, res);
}

function send(res, code, text) {
  res.writeHead(code, { 'Content-Type': 'text/plain' });
  res.end(text);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    if (url.pathname.startsWith('/api/')) return await runApi(url.pathname.slice(5), req, res);

    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = path.join(root, rel);
    if (!file.startsWith(root) || hidden.some((h) => rel.startsWith(h)) || !existsSync(file) || statSync(file).isDirectory()) {
      return send(res, 404, 'Not found');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch (err) {
    console.error('Server error:', err.message);
    if (!res.headersSent) send(res, 500, 'Server error');
  }
}).listen(port, () => console.log(`Prompt Improver on http://localhost:${port}`));
