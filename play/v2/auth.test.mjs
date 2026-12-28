import { actor } from '../sync/auth.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('portal actor', () => {
  const host = (process.env.CODEX_PREVIEW_HOST =
    'office--3000--preview.chatgpt.site');
  const who = (headers, url = '/') =>
    actor({ socket: { remoteAddress: '192.0.2.1' }, headers, url });
  assert.equal(who({ host, origin: 'https://' + host }).role, 'manager');
  assert.equal(who({ host }, '/?viewer=1').role, 'viewer');
  assert.equal(who({ host, origin: 'https://example.com' }), null);
  assert.equal(who({ host: 'unrelated' }), null);
});
