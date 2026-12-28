import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { route } from './site-worker.mjs';
const origin = 'https://test.example';
const request = (data, id = 'tester', site = origin) =>
  new Request(origin + '/api/studio/turn', {
    method: 'POST',
    headers: {
      'oai-authenticated-user-id': id,
      origin: site,
      'content-type': 'application/json',
    },
    body: JSON.stringify(data),
  });
const data = {
  user: 'Prepare a short text',
  system: 'Write',
  employee: 'donna',
  provider: 'openai',
  consent: true,
};
function env() {
  const db = new DatabaseSync(':memory:');
  db.exec(
    'CREATE TABLE panel_usage(day TEXT PRIMARY KEY,calls INTEGER NOT NULL)',
  );
  return {
    OPENAI_API_KEY: 'demo',
    ANTHROPIC_API_KEY: 'demo',
    DAFTAR_DAILY_TURNS: '2',
    DB: {
      prepare(sql) {
        return {
          bind(n) {
            return { first: () => db.prepare(sql).get(n) };
          },
        };
      },
    },
  };
}
test('site rejects anonymous, cross-origin, disabled, malformed and unapproved calls', async () => {
  const enabled = env();
  for (const [q, config] of [
    [request(data, ''), enabled],
    [request(data, 'owner', 'https://other.example'), enabled],
    [request(data), {}],
    [request({ ...data, consent: false }), enabled],
    [request({ ...data, user: 'a'.repeat(9001) }), enabled],
    [request({ ...data, provider: 'other' }), enabled],
  ]) {
    const res = await route(q, config, {}, () =>
      assert.fail('No external requests allowed'),
    );
    assert.ok([403, 422].includes(res.status));
  }
});
test('site sends only to the configured providers and applies a shared daily allowance', async () => {
  const config = env();
  let calls = 0;
  const send = async (url, options) => {
    const isOpenAI = calls++ === 0;
    assert.equal(
      url,
      isOpenAI
        ? 'https://api.openai.com/v1/responses'
        : 'https://api.anthropic.com/v1/messages',
    );
    assert.equal(options.redirect, 'error');
    const content = [
      { type: isOpenAI ? 'output_text' : 'text', text: 'written' },
    ];
    return Response.json(isOpenAI ? { output: [{ content }] } : { content });
  };
  for (const provider of ['openai', 'anthropic']) {
    const response = await route(
      request({ ...data, provider }),
      config,
      {},
      send,
    );
    assert.equal((await response.json()).text, 'written');
  }
  assert.equal((await route(request(data), config, {}, send)).status, 429);
  assert.equal(calls, 2);
});
test('model endpoint forwards no credentials to the fixed weight origin', async () => {
  const response = await route(
    new Request(origin + '/api/weights', { headers: { Cookie: 'test' } }),
    {},
    {},
    async (url, opts) => {
      assert.equal(new URL(url).hostname, 'huggingface.co');
      assert.deepEqual(opts, { redirect: 'follow' });
      return new Response('gguf');
    },
  );
  assert.equal(await response.text(), 'gguf');
});
