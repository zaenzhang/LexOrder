import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm'
};
const port = process.env.THEMIS_PREVIEW_PORT || 49355;
const origin = 'http://127.0.0.1:' + port;
const pages = new Set([
  '/index.html', '/lexorder.html', '/en.html', '/workflow.html', '/case-demo.html', '/evidence.html', '/guide.html',
  '/lexorder-framer.css', '/lexorder.css', '/lexorder.js', '/lexorder-motion.js'
]);

createServer(async (request, response) => {
  const pathname = new URL(request.url, origin).pathname;
  const resource = pathname === '/' ? '/index.html' : pathname;
  if (!pages.has(resource) && !/^\/assets\/[a-zA-Z0-9_./-]+$/.test(resource)) {
    response.writeHead(404).end();
    return;
  }

  const file = new URL('.' + resource, import.meta.url);
  try {
    const info = await stat(file);
    if (!info.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(resource)] || 'application/octet-stream',
      'Content-Length': info.size
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(port), '127.0.0.1', () => console.log(origin));
