// Private ChatGPT Site. Browser generation never sends the brief or board to the host.
const weights =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const providers = {
  openai: {
    key: 'OPENAI_API_KEY',
    model: 'gpt-5.4-mini-2026-03-17',
    url: 'https://api.openai.com/v1/responses',
  },
  anthropic: {
    key: 'ANTHROPIC_API_KEY',
    model: 'claude-haiku-4-5-20251001',
    url: 'https://api.anthropic.com/v1/messages',
  },
};
function json(obj, status = 200) {
  return Response.json(obj, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
function capacity(env) {
  const n = Number(env.DAFTAR_DAILY_TURNS);
  return env.DB && Number.isSafeInteger(n) && n > 0 && n <= 1000 ? n : 0;
}
export async function route(req, env, assets, remote = fetch) {
  const url = new URL(req.url);
  const userID = req.headers.get('oai-authenticated-user-id');
  if (url.pathname === '/api/studio/health') {
    return json({
      engine: 'daftar-panel-v3',
      turnSeconds: 120,
      providers:
        userID && capacity(env)
          ? Object.keys(providers).filter((k) => !!env[providers[k].key])
          : [],
      limit: capacity(env),
    });
  }
  if (url.pathname === '/api/weights' && req.method === 'GET') {
    // The weights are public. No request headers or sign-in credentials are forwarded.
    const response = await remote(weights, { redirect: 'follow' });
    if (!response.ok) return json({ error: 'Model unavailable' }, 502);
    return new Response(response.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'private, no-store',
      },
    });
  }
  if (url.pathname === '/api/studio/turn') {
    if (
      !userID ||
      req.method !== 'POST' ||
      req.headers.get('origin') !== url.origin ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return json({ error: 'Same-site sign-in required' }, 403);
    if (+req.headers.get('content-length') > 60000)
      return json({ error: 'Request too large' }, 413);
    const { system, user, provider, employee, consent } =
      (await req.json().catch(() => null)) || {};
    const target = Object.hasOwn(providers, provider) && providers[provider],
      limit = capacity(env);
    if (!limit || !target || !env[target.key] || consent !== true)
      return json(
        { error: 'Enable this provider and approve the run first.' },
        403,
      );
    if (
      !['donna', 'arthur', 'daisy', 'henry', 'inez', 'nora'].includes(
        employee,
      ) ||
      ![system, user].every((s) => typeof s === 'string' && s.trim()) ||
      system.length + user.length > 9000
    )
      return json({ error: 'Invalid turn' }, 422);
    // Consume an atomic daily allowance before transmission. Ambiguous failures count.
    const allowance = await env.DB.prepare(
      "INSERT INTO panel_usage(day,calls) VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls < ? RETURNING calls",
    )
      .bind(limit)
      .first();
    if (!allowance)
      return json({ error: 'Daily provider turn limit reached.' }, 429);
    const anthropic = provider === 'anthropic';
    const headers = {
      'Content-Type': 'application/json',
      ...(anthropic
        ? { 'x-api-key': env[target.key], 'anthropic-version': '2023-06-01' }
        : { Authorization: 'Bearer ' + env[target.key] }),
    };
    const payload = anthropic
      ? { system, messages: [{ role: 'user', content: user }], max_tokens: 512 }
      : {
          instructions: system,
          input: user,
          max_output_tokens: 512,
          store: false,
        };
    try {
      const response = await remote(target.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: target.model, ...payload }),
        redirect: 'error',
        signal: AbortSignal.timeout(115000),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      const content = anthropic
        ? data.content
        : data.output.flatMap((o) => o.content || []);
      const text = content
        .filter((x) => x.type === (anthropic ? 'text' : 'output_text'))
        .map((x) => x.text)
        .join('\n');
      if (
        !text ||
        data.stop_reason === 'max_tokens' ||
        data.status === 'incomplete'
      )
        throw Error();
      return json({ text, model: target.model, usage: data.usage });
    } catch {
      return json(
        {
          error:
            'No complete provider result. Check provider usage before retrying.',
        },
        502,
      );
    }
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!Object.hasOwn(assets, file) || !['HEAD', 'GET'].includes(req.method))
    return new Response('Not found', { status: 404 });
  const [type, encoded, compressed] = assets[file];
  const headers = {
    'Content-Type': type,
    'Cache-Control':
      file === 'index.html' || file.startsWith('main.')
        ? 'private, no-cache'
        : 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
  if (req.method === 'HEAD') return new Response(null, { headers });
  const data = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  return new Response(
    compressed
      ? new Response(data).body.pipeThrough(new DecompressionStream('gzip'))
      : data,
    { headers },
  );
}
