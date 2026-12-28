import { headers } from './sync/client.js';
import { names } from './staff.js';
export async function request(route, body) {
  if (__PORTABLE__)
    return (await import('./static/index.js')).request(route, body);
  const res = await fetch('/api/work/' + route, {
    headers: { ...headers(), 'Content-Type': 'application/json' },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw Error((await res.json()).error || 'Office unavailable');
  return res.json();
}
export function observe(store, paint) {
  let seq = 0;
  async function refresh() {
    const stamp = ++seq,
      employee = names[store.getState().focus ?? 6].toLowerCase();
    try {
      const data = await request('state?employee=' + employee);
      if (seq === stamp) {
        store.setState({ ...data, online: true });
        paint(data.jobs, data.planning);
      }
    } catch {
      if (seq === stamp) {
        paint([]);
        store.setState({ role: 'viewer' });
        store.setState({
          budget: null,
          online: false,
          profile: null,
          skills: [],
          memory: [],
          jobs: [],
        });
      }
    }
  }
  store.subscribe((s, prev) => {
    if (s.focus !== prev.focus) {
      store.setState({ profile: null, memory: [], skills: [] });
      refresh();
    }
  });
  refresh();
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 4000);
  return refresh;
}
