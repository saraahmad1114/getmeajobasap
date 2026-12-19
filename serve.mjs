import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json',
  xml: 'application/xml', txt: 'text/plain' };
const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  let name = req.url.split('?')[0].slice(1);
  if (!name || name.endsWith('/')) name += 'index.html';
  try {
    // Only plain path segments, so nothing outside public/ can be requested.
    if (!/^([a-z0-9-]+\/)*[a-z0-9-]+\.(html|js|css|json|xml|txt)$/.test(name)) throw new Error('unknown path');
    const body = await readFile(new URL(`public/${name}`, import.meta.url));
    res.writeHead(200, { 'content-type': `${TYPES[name.split('.').pop()]}; charset=utf-8` }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
