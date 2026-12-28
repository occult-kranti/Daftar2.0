import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import * as Y from 'yjs';
import { applyEdits } from './floor.js';
import { actor } from './auth.mjs';
import { openStore, COMMENT_LIMIT } from './store.mjs';
export { actor };

const MAX_CLIENTS = 32;
const MAX_PAYLOAD = 512 * 1024;
function send(client, msg) {
  if (client.readyState !== WebSocket.OPEN) return;
  if (client.bufferedAmount > 2 * 1024 * 1024) return client.terminate();
  client.send(msg instanceof Uint8Array ? msg : JSON.stringify(msg));
}

// Token buckets tolerate bursts while bounding sustained cost per connection.
function budget(perSecond, burst) {
  let at = performance.now(),
    credit = burst;
  return (cost = 1) => {
    const now = performance.now();
    credit = Math.min(burst, credit + ((now - at) * perSecond) / 1000);
    at = now;
    if (credit < cost) return false;
    credit -= cost;
    return true;
  };
}

export function attach(server, { path, validate } = {}) {
  const store = openStore(path, validate);
  let doc = store.load(),
    writes = 0,
    unavailable = false;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD,
    handleProtocols: (protocols) =>
      protocols.has('daftar.v1') ? 'daftar.v1' : false,
  });
  const broadcast = (msg, except) => {
    for (const socket of wss.clients) if (socket !== except) send(socket, msg);
  };

  function settle(update) {
    try {
      store.save(doc);
      if (++writes % 256 === 0) {
        // Bound metadata from deleted Yjs objects in a long-running office.
        const previous = doc;
        doc = store.load();
        previous.destroy();
        broadcast({ reset: true });
        broadcast(Y.encodeStateAsUpdate(doc));
      } else broadcast(update);
      return true;
    } catch {
      // No uncommitted edits may leak to another session. Fail closed until
      // restart from the last durable snapshot if local storage becomes full.
      unavailable = true;
      for (const peer of wss.clients) peer.terminate();
      return false;
    }
  }

  function join(ws, identity) {
    const id = randomUUID();
    const messages = budget(40, 80),
      bytes = budget(MAX_PAYLOAD, 2 * MAX_PAYLOAD),
      writesAllowed = budget(15, 30);
    ws.alive = true;
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => broadcast({ left: id }, ws));
    send(ws, Y.encodeStateAsUpdate(doc));
    send(ws, { actor: identity, status: 'online' });
    for (const other of wss.clients)
      if (other.cursor) send(ws, { peer: other.cursor });
    ws.on('message', (raw, binary) => {
      if (unavailable || ws.readyState !== WebSocket.OPEN) return;
      if (!messages() || !bytes(raw.length)) return ws.close(1013, 'Slow down');
      let ack;
      try {
        if (binary) throw new TypeError();
        const msg = JSON.parse(raw);
        if (msg.cursor) {
          const { x, y } = msg.cursor;
          if (!(
            Number.isFinite(x) &&
            x >= 0 &&
            x <= 2048 &&
            Number.isFinite(y) &&
            y >= 0 &&
            y <= 1280
          ))
            throw new TypeError();
          ws.cursor = { id, role: identity.role, x, y };
          broadcast({ peer: ws.cursor }, ws);
          return;
        }
        if (identity.role !== 'manager') return send(ws, { status: 'denied' });
        if (!writesAllowed()) return ws.close(1013, 'Slow down');
        if (Number.isSafeInteger(msg.seq)) ack = msg.seq;
        let status = 'online',
          update;
        const capture = (b) => {
          update = b;
        };
        doc.on('update', capture);
        try {
          if (msg.edits) status = applyEdits(doc, msg.edits, validate);
          else {
            const text = msg.comment;
            if (typeof text !== 'string' || !text.trim() || text.length > 500)
              throw new TypeError();
            const comments = doc.getArray('comments');
            doc.transact(() => {
              if (comments.length >= COMMENT_LIMIT) comments.delete(0, 1);
              comments.push([
                {
                  id: randomUUID(),
                  author: identity.id,
                  role: identity.role,
                  text: text.trim(),
                  at: new Date().toISOString(),
                },
              ]);
            });
          }
        } finally {
          doc.off('update', capture);
        }
        if (update && !settle(update)) return;
        send(ws, { status, ack });
      } catch {
        send(ws, { status: 'invalid', ack });
      }
    });
  }

  const heartbeat = setInterval(() => {
    for (const peer of wss.clients) {
      if (!peer.alive) peer.terminate();
      else if (peer.readyState === WebSocket.OPEN) {
        peer.alive = false;
        peer.ping();
      }
    }
  }, 15000);
  heartbeat.unref();
  server.once('close', () => {
    clearInterval(heartbeat);
    for (const peer of wss.clients) peer.terminate();
    wss.close();
    doc.destroy();
    store.close();
  });
  server.on('upgrade', (req, socket, head) => {
    if (req.url.split('?')[0] != '/sync') return socket.destroy();
    const identity = actor(req);
    if (!identity)
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    if (unavailable || wss.clients.size >= MAX_CLIENTS)
      return socket.end(
        'HTTP/1.1 503 Unavailable\r\nConnection: close\r\n\r\n',
      );
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, identity));
  });
  return wss;
}
