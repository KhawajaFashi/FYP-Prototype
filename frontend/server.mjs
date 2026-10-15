import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || '127.0.0.1';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end();
    }

    const parsedUrl = new URL(req.url, `http://${host}:${port}`);
    let pathname = decodeURIComponent(parsedUrl.pathname);

    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ status: 'ok', service: 'crucible-frontend-web' }));
    }

    const projectRoot = path.resolve(root, '..');
    const sharedRoot = path.resolve(projectRoot, 'shared');

    if (pathname === '/') pathname = '/index.html';

    let target;
    if (pathname.startsWith('/shared/')) {
      target = path.resolve(sharedRoot, '.' + pathname.slice('/shared'.length));
      if (!target.startsWith(sharedRoot) || pathname.includes('..')) {
        res.writeHead(403);
        return res.end('Access denied');
      }
    } else {
      target = path.resolve(root, '.' + pathname);
      if (!target.startsWith(root) || pathname.includes('..')) {
        res.writeHead(403);
        return res.end('Access denied');
      }
    }

    const fileStat = await stat(target).catch(() => null);
    if (!fileStat || !fileStat.isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }

    const body = await readFile(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': types[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (error) {
    res.writeHead(500);
    res.end('Server error: ' + error.message);
  }
});

server.listen(port, host, () => {
  console.log(`CRUCIBLE Web Interface available at: http://${host}:${port}`);
});
