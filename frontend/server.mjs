import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || '127.0.0.1';
const resources = new Set(['/index.html', '/styles.css', '/favicon.svg', '/vendor/jszip.min.js', '/src/app.js', '/src/storage.js', '/src/package.js']);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.zip':'application/zip','.md':'text/plain; charset=utf-8'};
http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/health') {
      res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({status: 'ok', service: 'crucible-frontend'}));
    }
    const resource = pathname === '/' ? '/index.html' : pathname;
    if (!resources.has(resource)) { res.writeHead(404); return res.end('Not found'); }
    const target = path.resolve(root, '.' + resource);
    if (!target.startsWith(root + path.sep) || pathname.includes('..')) { res.writeHead(403); return res.end(); }
    const body = await readFile(target);
    res.writeHead(200, {'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-cache'});
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, host, () => console.log(`CRUCIBLE frontend: http://${host}:${port}`));
