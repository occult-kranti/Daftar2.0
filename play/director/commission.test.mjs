import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../studio/site-worker.mjs';
import { database } from './d1-testkit.mjs';
test('private preapproved assignment is immutable, delivered without a client, and collected only by its intended owner', async (t) => {
  const DB = database();
  t.after(() => DB.close());
  const id = () => crypto.randomUUID();
  const order = {
    issuedAt: Date.now(),
    company: id(),
    project: id(),
    id: id(),
    token: id(),
    companyName: 'Studio',
    projectName: 'Project',
    repo: 'example/private',
    branch: 'donna/output',
    agents: ['henry', 'daisy'],
    phases: 1,
    rounds: 1,
    brief: 'Material review',
    provider: 'openai',
    format: 'md',
    approved: true,
  };
  const env = {
    DB,
    DAFTAR_ORDER: JSON.stringify(order),
    DAFTAR_INBOX: 'owner@site.test',
    DAFTAR_DAILY_TURNS: 4,
    OPENAI_API_KEY: 'mock',
  };
  const work = [];
  let calls = 0;
  const caller = async (op, body = {}, visitor = '') => {
    const request = new Request('https://site.test/api/director/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(visitor
          ? {
              'oai-authenticated-user-email': visitor + '@site.test',
              'oai-authenticated-user-id': visitor,
              origin: 'https://site.test',
            }
          : { 'x-daftar-service': '1' }),
      },
      body: JSON.stringify(body),
    });
    return await route(
      request,
      env,
      {},
      async (url, opts) => {
        assert.match(JSON.parse(opts.body).input, /Material review/);
        return Response.json({
          output: [
            {
              content: [
                { type: 'output_text', text: 'Contribution ' + ++calls },
              ],
            },
          ],
        });
      },
      { waitUntil: (p) => work.push(p) },
    );
  };
  const data = { token: order.token };
  assert.equal((await caller('dispatch')).status, 403);
  assert.equal((await caller('dispatch', data, 'owner')).status, 403);
  assert.equal(
    (await caller('dispatch', { ...data, brief: 'not approved' })).status,
    200,
  );
  await Promise.all(work);
  assert.equal((await caller('delivery')).status, 403);
  const result = await (await caller('delivery', data)).json();
  assert.equal(result.state, 'done');
  assert.equal(result.handoffs.length, 3);
  assert.ok(
    result.boards.length === 3 && result.boards.every((b) => b.hasOutput),
  );
  await caller('dispatch', data);
  await Promise.all(work);
  assert.equal(calls, 3);
  assert.equal((await caller('receipt', { ...data, sha: 'bad' })).status, 400);
  assert.equal(
    (await caller('receipt', { ...data, sha: 'a'.repeat(40) })).status,
    200,
  );
  assert.equal(
    (await caller('receipt', { ...data, sha: 'b'.repeat(40) })).status,
    409,
  );
  env.DAFTAR_ORDER = JSON.stringify({
    ...order,
    issuedAt: Date.now() - 3600000,
  });
  assert.equal((await caller('delivery', data)).status, 403);
  assert.equal((await caller('dispatch', data)).status, 403);
  delete order.issuedAt;
  env.DAFTAR_ORDER = JSON.stringify(order);
  assert.equal((await caller('delivery', data)).status, 403);
  delete env.DAFTAR_ORDER;
  assert.equal((await caller('delivery', data)).status, 403);
  assert.equal(
    (await (await caller('home', {}, 'other')).json()).jobs.length,
    0,
  );
  const lobby = await (await caller('home', {}, 'owner')).json();
  assert.equal(lobby.jobs[0].id, order.id);
  assert.equal(JSON.parse(lobby.jobs[0].receipt).source, 'external');
});
