import { inspect } from '../layout.js';
export const headers = () => ({});
export function connect({ onRole, onStatus, onLayout, onComments }) {
  const key = 'daftar.floor2.' + location.pathname.replace(/index\.html$/, '');
  function read() {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    if (saved.floor) inspect(saved.floor);
    return saved;
  }
  function apply() {
    try {
      const { floor, notes } = read();
      if (floor) onLayout(floor);
      onComments(notes || []);
      onStatus('On device');
    } catch {
      onStatus('Storage unavailable');
    }
  }
  function save(merge) {
    try {
      localStorage.setItem(key, JSON.stringify(merge(read())));
      return true;
    } catch {
      onStatus('Storage unavailable');
      return false;
    }
  }
  const listener = (e) => {
    if (e.key === key) apply();
  };
  addEventListener('storage', listener);
  queueMicrotask(() => {
    onRole({ role: 'manager' });
    apply();
  });
  return {
    cursor() {},
    close() {
      removeEventListener('storage', listener);
    },
    publish: (floor) => save((data) => ({ ...data, floor })),
    comment(text) {
      const done = save((data) => ({
        ...data,
        notes: [
          ...(data.notes || []),
          {
            text,
            author: 'You',
            at: new Date().toISOString(),
            id: crypto.randomUUID(),
          },
        ].slice(-100),
      }));
      if (done) apply();
      return done;
    },
  };
}
