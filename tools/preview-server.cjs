'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 4173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

if (!fs.existsSync(DIST)) {
  console.error('Execute npm run build antes de iniciar a pré-visualização.');
  process.exit(1);
}

const server = http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('Method Not Allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400);
    response.end('Bad Request');
    return;
  }

  const requested = path.resolve(DIST, '.' + pathname);
  const relative = path.relative(DIST, requested);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  const target = pathname.endsWith('/')
    ? path.join(requested, 'index.html')
    : requested;

  fs.stat(target, (error, stats) => {
    if (error || !stats.isFile()) {
      const html = path.join(DIST, '404.html');
      const wantsPage = String(request.headers.accept || '').includes('text/html') || !path.extname(pathname) || pathname.endsWith('.html');
      if (wantsPage && fs.existsSync(html)) {
        response.writeHead(404, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(html).pipe(response);
        return;
      }
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : 'Página não encontrada');
      return;
    }

    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cache-Control': 'no-cache',
    });

    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    fs.createReadStream(target).pipe(response);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('Tico Bot Site disponível em http://127.0.0.1:' + PORT);
  console.log('Pré-visualização local da pasta dist/. Pressione Ctrl+C para encerrar.');
});
