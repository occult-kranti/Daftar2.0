// Standalone Cloudflare module. Bind only DAFTAR_ORIGIN and the queue secret.
// A lane may issue another tick only after an unambiguous response. Leave
// enough time for a full provider request, even on the final iteration.
const cutoff = 127_000;
export async function drain(env, send = fetch, now = Date.now) {
  const counts = {
    calls: 0,
    worked: 0,
    idle: 0,
    waiting: 0,
    blocked: 0,
    failed: 0,
  };
  const latestStart = now() + 235_000 - cutoff;
  const key = env.DAFTAR_QUEUE_KEY;
  let endpoint;
  try {
    const source = env.DAFTAR_ORIGIN;
    const url = new URL(source);
    if (
      url.protocol !== 'https:' ||
      (source !== url.origin && source !== url.origin + '/') ||
      typeof key !== 'string' ||
      !/^[!-~]{1,1024}$/.test(key)
    ) {
      throw Error();
    }
    endpoint = url.origin + '/api/director/tick';
  } catch {
    counts.failed++;
    return counts;
  }

  async function lane() {
    for (let i = 0; i < 6 && !counts.failed && now() <= latestStart; i++) {
      counts.calls++;
      try {
        const response = await send(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(cutoff),
          headers: {
            'Content-Type': 'application/json',
            'x-daftar-service': '1',
            'x-daftar-queue-key': key,
          },
          body: '{}',
        });
        if (response.status !== 200 || response.redirected) {
          void response.body?.cancel().catch(() => {});
          throw Error();
        }
        const result = await response.json();
        if (result.worked === true) counts.worked++;
        else if (result.worked !== false) throw Error();
        else if (result.waiting === true) counts.waiting++;
        else if (result.blocked === true) counts.blocked++;
        else {
          counts.idle++;
          return;
        }
      } catch {
        // Never retry an unknown outcome or log a response, URL or exception.
        counts.failed++;
        return;
      }
    }
  }
  await Promise.all([lane(), lane()]);
  return counts;
}

export default {
  async scheduled(_event, env) {
    const counts = await drain(env);
    console.log(JSON.stringify(counts));
    return counts;
  },
  fetch() {
    return new Response(null, { status: 404 });
  },
};
