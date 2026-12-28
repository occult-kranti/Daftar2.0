const models = {
  openai: {
    model: 'gpt-5.4-mini-2026-03-17',
    url: 'https://api.openai.com/v1/responses',
    input: 750,
    cached: 75,
    output: 4500,
  },
  anthropic: {
    model: 'claude-haiku-4-5-20251001',
    url: 'https://api.anthropic.com/v1/messages',
    input: 1000,
    cached: 100,
    output: 5000,
  },
};
const key = (id) => process.env['DAFTAR_' + id.toUpperCase() + '_KEY'];
export function ceiling() {
  const value = Number(process.env.DAFTAR_PAID_LIMIT_MICROS);
  return Number.isSafeInteger(value) && value > 0 && value <= 1e9 ? value : 0;
}
export function remoteProviders() {
  return Object.entries(models).map(([id, { model }]) => ({
    id,
    model,
    paid: true,
    enabled: Boolean(
      process.env.DAFTAR_ENABLE_PAID === '1' &&
      ceiling() &&
      key(id) &&
      /^[A-Za-z0-9_-]{24,128}$/.test(process.env.DAFTAR_MANAGER_TOKEN ?? ''),
    ),
  }));
}

export function payload(id, { system, user }) {
  const { model, url } = models[id];
  if (id === 'openai')
    return {
      url,
      body: {
        model,
        instructions: system,
        input: user,
        store: false,
        max_output_tokens: 512,
      },
    };
  return {
    url,
    body: {
      model,
      system,
      messages: [{ role: 'user', content: user }],
      max_tokens: 512,
    },
  };
}

export function cost(id, usage) {
  const rate = models[id];
  const cached =
    usage.input_tokens_details?.cached_tokens ??
    usage.cache_read_input_tokens ??
    0;
  const input =
    id === 'openai' ? usage.input_tokens - cached : usage.input_tokens;
  check(
    [usage.input_tokens, usage.output_tokens, input, cached].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n < 1e7,
    ) && !usage.cache_creation_input_tokens,
    'Invalid usage receipt',
  );
  return Math.ceil(
    (rate.input * input +
      rate.cached * cached +
      rate.output * usage.output_tokens) /
      1000,
  );
}

import { randomUUID, createHash } from 'node:crypto';
const fingerprint = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function estimate(id, inputs) {
  const rate = models[id];
  // Tokenizers vary. Reserve one input token per encoded byte plus envelope padding.
  const bytes = Buffer.byteLength(JSON.stringify(payload(id, inputs).body));
  return Math.ceil(((bytes + 512) * rate.input + 512 * rate.output) / 1000);
}
export function quote(id, inputs) {
  return {
    currency: 'USD',
    quoteId: randomUUID(),
    estimatedMicros: estimate(id, inputs),
    expiresAt: Date.now() + 900000,
    scope: fingerprint([models[id], inputs]),
    reconciliation: 'quoted',
    providerRequestId: null,
    settledMicros: null,
    reservedMicros: 0,
  };
}
function check(ok, error, status = 422) {
  if (!ok) throw Object.assign(new Error(error), { status });
}

export function authorize(job, cmd, inputs, budget) {
  const provider = remoteProviders().find((p) => p.id === job.provider);
  check(
    provider?.enabled && provider.model === job.model,
    'Paid provider disabled',
    403,
  );
  const q = job.usage;
  check(
    cmd.consent === true &&
      cmd.quoteId === q.quoteId &&
      cmd.maxMicros === q.estimatedMicros,
    'Confirm this provider, data transfer and spend ceiling',
    403,
  );
  check(
    q.expiresAt > Date.now() &&
      q.scope === fingerprint([models[job.provider], inputs]) &&
      q.estimatedMicros === estimate(job.provider, inputs),
    'Quote expired or changed. Redraft.',
    409,
  );
  check(budget.pendingCount === 0, 'Reconcile the previous attempt first', 409);
  check(
    q.estimatedMicros <= budget.remainingMicros &&
      q.estimatedMicros + budget.settledMicros <= ceiling(),
    'Not enough approved budget',
    409,
  );
}

export async function sendPaid(job, inputs) {
  const id = job.provider;
  const { url, body } = payload(id, inputs);
  check(
    remoteProviders().some((p) => p.id === id && p.enabled) &&
      job.status === 'working' &&
      job.usage.reservedMicros === estimate(id, inputs) &&
      job.usage.scope === fingerprint([models[id], inputs]),
    'Invalid dispatch',
  );
  const auth =
    id === 'openai'
      ? {
          Authorization: 'Bearer ' + key(id),
          'X-Client-Request-Id': job.usage.attemptId,
        }
      : { 'x-api-key': key(id), 'anthropic-version': '2023-06-01' };
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(90000),
    redirect: 'error',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  check(res.ok, 'Provider rejected request');
  let size = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    size += chunk.length;
    check(size <= 262144, 'Response too large');
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString());
  check(
    typeof data.id === 'string' && /^[\w-]{1,180}$/.test(data.id),
    'Missing receipt',
  );
  check(data.model === job.model, 'Unrecognized response model');
  const settledMicros = cost(id, data.usage);
  const text =
    id === 'openai'
      ? data.status === 'completed' &&
        data.output
          ?.find((item) => item.type === 'message')
          ?.content?.find((c) => c.type === 'output_text')?.text
      : data.stop_reason === 'end_turn' &&
        data.content?.find((c) => c.type === 'text')?.text;
  return {
    text,
    receipt: {
      settledMicros,
      providerRequestId: data.id,
      inputTokens: data.usage.input_tokens,
      outputTokens: data.usage.output_tokens,
    },
  };
}

// Imported only by the server operator, never exposed as an HTTP action.
export function recordReceipt(db, provider, providerRequestId, attemptId) {
  check(
    typeof providerRequestId === 'string' &&
      /^[\w-]{1,180}$/.test(providerRequestId),
    'Invalid receipt',
  );
  db.prepare('INSERT INTO remote_receipts VALUES(?,?,?)').run(
    provider,
    providerRequestId,
    attemptId,
  );
}
