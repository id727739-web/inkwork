import http from 'node:http';

const syncRooms = new Map();

function decodeAsset([type, content, isBinary]) {
  return { type, body: isBinary ? Buffer.from(content, 'base64') : content };
}

const port = Number(process.env.PORT || 8787);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');

  if (url.pathname === '/api/chess-sync') {
    const room = (url.searchParams.get('room') || 'ink-local').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'ink-local';
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(syncRooms.get(room) || { room, updatedAt: 0 }));
      return;
    }
    if (req.method === 'PUT') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      syncRooms.set(room, { ...body, room, updatedAt: Number(body.updatedAt) || Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, room }));
      return;
    }
  }

  if (Object.hasOwn(assets, path)) {
    const { type, body } = decodeAsset(assets[path]);
    res.writeHead(200, { 'Content-Type': type });
    res.end(body);
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Inkwork bundle server listening on http://0.0.0.0:${port}/#chess`);
});
