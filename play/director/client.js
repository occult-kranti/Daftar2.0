export async function directorRequest(headers, op, params = {}) {
  const r = await fetch('./api/director/' + op, {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    cache: 'no-store',
    redirect: 'error',
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(data.error || 'Donna is unavailable. Check your connection.');
  return data;
}
