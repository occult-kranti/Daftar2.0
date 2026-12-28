import { reserveTurn } from '../director/vault.mjs';
import { director, readJson } from '../director/api.mjs';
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
export async function route(req, env, assets, remote = fetch, ctx) {
  const url = new URL(req.url);
  const shared = env.DAFTAR_PUBLIC === '1';
  const userID = req.headers.get('oai-authenticated-user-id')?.trim();
  if (url.pathname.startsWith('/api/director/')) {
    const limit = shared ? 0 : capacity(env);
    const config = {
      limit,
      providers: limit
        ? Object.keys(providers).filter((k) => !!env[providers[k].key])
        : [],
    };
    const generate = async (input, scoped) => {
      if (shared && scoped?.DAFTAR_PUBLIC !== '1')
        throw Error('Missing account context.');
      const res = await providerTurn(
        { ...input, consent: true },
        shared ? scoped : env,
        remote,
      );
      const result = await res.json();
      if (!res.ok)
        throw Object.assign(Error(result.error), { status: res.status });
      return result;
    };
    const runtime = shared
      ? {
          DAFTAR_PUBLIC: '1',
          DB: env.DB,
          DAFTAR_DAILY_TURNS: env.DAFTAR_DAILY_TURNS,
          DAFTAR_INBOX: env.DAFTAR_INBOX,
          OPENAI_API_KEY: env.OPENAI_API_KEY,
          DAFTAR_QUEUE_KEY: env.DAFTAR_QUEUE_KEY,
          DAFTAR_VAULT_KEY: env.DAFTAR_VAULT_KEY,
          githubFetch: remote,
        }
      : env;
    return director(req, runtime, ctx, generate, config);
  }
  if (url.pathname === '/api/studio/health') {
    return json({
      engine: 'daftar-panel-v3',
      turnSeconds: 120,
      providers:
        !shared && userID && capacity(env)
          ? Object.keys(providers).filter((k) => !!env[providers[k].key])
          : [],
      limit: !shared && userID ? capacity(env) : 0,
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
    if (shared) return json({ error: 'Use your signed-in office.' }, 403);
    if (
      !userID ||
      req.method !== 'POST' ||
      req.headers.get('origin') !== url.origin ||
      req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
        'application/json' ||
      req.headers.has('x-daftar-service')
    )
      return json({ error: 'Same-site sign-in required' }, 403);
    let input;
    try {
      input = await readJson(req, 60000);
    } catch (error) {
      return json(
        { error: error.status === 413 ? 'Request too large' : 'Invalid turn' },
        error.status === 413 ? 413 : 400,
      );
    }
    return providerTurn(input, env, remote);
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

export async function providerTurn(
  { system, user, provider, employee, consent },
  env,
  remote,
) {
  const target =
      typeof provider === 'string' &&
      Object.hasOwn(providers, provider) &&
      providers[provider],
    limit = capacity(env);
  if (!limit || !target || !env[target.key] || consent !== true)
    return json(
      { error: 'Enable this provider and approve the run first.' },
      403,
    );
  if (
    !['donna', 'arthur', 'daisy', 'henry', 'inez', 'nora'].includes(employee) ||
    ![system, user].every((s) => typeof s === 'string' && s.trim()) ||
    system.length + user.length > 9000
  )
    return json({ error: 'Invalid turn' }, 422);
  // Consume an atomic daily allowance before transmission. Ambiguous failures count.
  const allowance =
    env.DAFTAR_PUBLIC === '1'
      ? await reserveTurn(env)
      : await env.DB.prepare(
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
        reasoning: { effort: 'none' },
        text: { verbosity: 'low' },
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
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      const reason = failure.error?.code;
      const detail =
        reason === 'insufficient_quota'
          ? 'No API credit available. Check project billing.'
          : reason === 'model_not_found'
            ? 'Model unavailable for this API project.'
            : response.status === 401
              ? 'Provider rejected the configured key.'
              : response.status === 429
                ? 'Provider rate or spending limit reached.'
                : 'Provider rejected request (HTTP ' + response.status + ').';
      return json({ error: detail }, 502);
    }
    const data = await response.json();
    const content = anthropic
      ? data.content
      : data.output.flatMap((o) => o.content || []);
    const text = content
      .filter((x) => x.type === (anthropic ? 'text' : 'output_text'))
      .map((x) => x.text)
      .join('\n');
    if (
      !text.trim() ||
      text.length > 32768 ||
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
