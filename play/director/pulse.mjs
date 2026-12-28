// Supabase Cron signs a fixed instruction for one minute. No credentials
// traverse pg_net. The D1 compare-and-swap also rejects concurrent replay.
import { route } from '../studio/site-worker.mjs';
const reject = () => new Response(null, { status: 403 });
export async function pulse(req, env, remote = fetch) {
  const stamp = req.headers.get('x-daftar-minute');
  const signature = req.headers.get('x-daftar-signature');
  const start = Date.now();
  if (
    req.method !== 'POST' ||
    req.headers.has('origin') ||
    req.headers.has('oai-authenticated-user-id') ||
    !/^[0-9]{8,10}$/.test(stamp) ||
    Math.abs(Math.floor(start / 60000) - Number(stamp)) > 1 ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !/^[a-f0-9]{64}$/.test(env.DAFTAR_PULSE_KEY)
  )
    return reject();
  const encode = (x) => new TextEncoder().encode(x);
  const key = await crypto.subtle.importKey(
    'raw',
    encode(env.DAFTAR_PULSE_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const ok = await crypto.subtle.verify(
    'HMAC',
    key,
    Uint8Array.from(signature.match(/../g), (v) => parseInt(v, 16)),
    encode('daftar/office/tick/v1/' + stamp),
  );
  if (!ok) return reject();
  const accepted = await env.DB.prepare(
    'INSERT INTO director_pulse VALUES(1,?,1) ON CONFLICT(singleton) DO UPDATE SET last_stamp=excluded.last_stamp,accepted=accepted+1 WHERE last_stamp<excluded.last_stamp',
  )
    .bind(Number(stamp))
    .run();
  if (!accepted.meta.changes) return reject();
  const job = {
    ...env,
    DAFTAR_PUBLIC: '1',
    DAFTAR_QUEUE_KEY: crypto.randomUUID(),
  };
  let completed = 0;
  while (completed < 4 && Date.now() - start < 15000) {
    const result = await route(
      new Request(new URL('/api/director/tick', req.url), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-daftar-service': '1',
          'x-daftar-queue-key': job.DAFTAR_QUEUE_KEY,
        },
        body: '{}',
      }),
      job,
      {},
      remote,
    );
    if (!result.ok) return new Response(null, { status: 503 });
    if (!(await result.json()).worked) break;
    completed++;
  }
  return Response.json(
    { accepted: true, completed },
    { headers: { 'cache-control': 'no-store' } },
  );
}
