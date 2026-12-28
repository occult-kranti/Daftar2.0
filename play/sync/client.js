import * as Y from 'yjs';
import { changes, seed, snapshot } from './floor.js';

let token = '';
export function headers() {
  // Credentials stay in this tab's memory. Never send one in an HTTP URL,
  // copy it into an invite, write it to storage, or put it in the document.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('access')) {
    const value = hash.get('access');
    token = /^[A-Za-z0-9_-]{24,128}$/.test(value) ? value : 'invalid';
    hash.delete('access');
    history.replaceState(
      history.state,
      '',
      location.pathname + location.search + (hash.size ? '#' + hash : ''),
    );
  }
  return {
    ...(new URLSearchParams(location.search).get('viewer') === '1'
      ? { 'X-Daftar-Viewer': '1' }
      : {}),
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
  };
}

export function connect({
  onRole,
  onLayout,
  onPresence,
  onComments,
  onStatus,
}) {
  let ws,
    role,
    last,
    seq = 0,
    stopped = false,
    retry,
    timer,
    failures = 0,
    sentAt = 0;
  const peers = new Map(),
    pending = new Set();
  const send = (msg) => {
    if (ws?.readyState !== 1 || !role || stopped) return false;
    ws.send(JSON.stringify(msg));
    return true;
  };
  function launch() {
    if (stopped) return;
    const viewer = headers()['X-Daftar-Viewer'];
    if (token === 'invalid') return onStatus?.('denied');
    onStatus?.('connecting');
    const url =
      (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/sync' +
      (viewer ? '?viewer=1' : '');
    ws = new WebSocket(
      url,
      token ? ['daftar.v1', 'ticket.' + token] : ['daftar.v1'],
    );
    ws.binaryType = 'arraybuffer';
    let doc = new Y.Doc(),
      conflict;
    function reconcile(force = false) {
      if (pending.size) return;
      const floor = doc.getMap('floor');
      last = floor.size ? snapshot(floor) : seed();
      if (force || floor.size) onLayout?.(structuredClone(last));
    }
    function observe() {
      doc.getMap('floor').observe(() => {
        if (role) reconcile();
      });
      doc.getArray('comments').observe(() => {
        if (role) onComments?.(doc.getArray('comments').toArray());
      });
    }
    observe();
    ws.onmessage = ({ data }) => {
      if (stopped) return;
      if (data instanceof ArrayBuffer) {
        Y.applyUpdate(doc, new Uint8Array(data));
        return;
      }
      const m = JSON.parse(data);
      if (m.reset) {
        doc.destroy();
        doc = new Y.Doc();
        observe();
        return;
      }
      if (m.actor) {
        role = m.actor.role;
        failures = 0;
        onRole?.(m.actor);
        reconcile();
        onComments?.(doc.getArray('comments').toArray());
      }
      if (m.peer) peers.set(m.peer.id, m.peer);
      if (m.left) peers.delete(m.left);
      if (m.peer || m.left) onPresence?.([...peers.values()]);
      if (pending.delete(m.ack)) {
        if (m.status !== 'online') conflict = m.status;
        if (pending.size) return;
        reconcile(true);
        onStatus?.(conflict || m.status);
        conflict = null;
      } else if (m.status) onStatus?.(m.status);
    };
    ws.onclose = () => {
      role = null;
      doc.destroy();
      peers.clear();
      pending.clear();
      clearTimeout(timer);
      if (!stopped) {
        onPresence?.([]);
        onStatus?.('offline');
        if (++failures >= 4 && token) return onStatus?.('denied');
        retry = setTimeout(launch, Math.min(300 * 2 ** (failures - 1), 12000));
      }
    };
  }
  launch();
  return {
    publish(layout) {
      if (role !== 'manager' || !last) return false;
      try {
        const edits = changes(last, layout);
        if (!edits.length) return true;
        if (!send({ edits, seq: ++seq })) return false;
        pending.add(seq);
        last = structuredClone(layout);
        return true;
      } catch {
        onStatus?.('invalid');
        return false;
      }
    },
    cursor(x, y) {
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < 0 ||
        x > 2048 ||
        y < 0 ||
        y > 1280 ||
        stopped
      )
        return;
      const now = performance.now();
      clearTimeout(timer);
      const move = () => {
        sentAt = performance.now();
        send({ cursor: { x, y } });
      };
      if (now - sentAt >= 65) move();
      else timer = setTimeout(move, 65 - (now - sentAt));
    },
    comment(text) {
      if (
        role !== 'manager' ||
        typeof text !== 'string' ||
        !text.trim() ||
        text.length > 500
      )
        return false;
      return send({ comment: text, seq: ++seq });
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(retry);
      ws?.close();
    },
  };
}
