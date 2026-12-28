import { readJson } from './api.mjs';
import { customName, invalid, providers, workerName } from './env-spec.mjs';

const encode = (v) => new TextEncoder().encode(v);
const json = (v) => encode(JSON.stringify(v));
const base64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const uuid = (v) =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
class Failure extends Error {}
function check(ok, message = 'Invalid request.', status = 400) {
  if (!ok) throw Object.assign(new Failure(message), { status });
}
const stale = 'Connections changed. Reload before trying again.';

// Both keys depend on the authenticated identity and project. A copied
// ciphertext or review cannot be used in a different vault or revision.
async function vault(secret, owner, project) {
  check(
    typeof secret === 'string' && /^[0-9a-f]{64}$/i.test(secret),
    'Project vault unavailable.',
    503,
  );
  const root = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(secret.match(/../g), (v) => parseInt(v, 16)),
    'HKDF',
    false,
    ['deriveBits'],
  );
  const material = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: encode('daftar-connections-v1'),
        info: json([owner, project]),
      },
      root,
      512,
    ),
  );
  const key = await crypto.subtle.importKey(
    'raw',
    material.slice(0, 32),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  const reviewKey = await crypto.subtle.importKey(
    'raw',
    material.slice(32),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const params = (iv, revision) => ({
    name: 'AES-GCM',
    iv,
    additionalData: json([project, owner, revision]),
  });
  return {
    async read(row) {
      if (!row) return [];
      const raw = Uint8Array.from(atob(row.sealed), (c) => c.charCodeAt(0));
      const result = await crypto.subtle.decrypt(
        params(raw.slice(0, 12), row.revision),
        key,
        raw.slice(12),
      );
      return JSON.parse(new TextDecoder().decode(result));
    },
    async seal(entries, revision) {
      const value = json(entries);
      check(
        entries.length <= 32 && value.length <= 32000,
        'Limit reached. Store up to 32 entries and 32 KB per project.',
        413,
      );
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        params(iv, revision),
        key,
        value,
      );
      return base64(iv) + base64(data);
    },
    async proof(fields) {
      return base64(await crypto.subtle.sign('HMAC', reviewKey, json(fields)));
    },
  };
}

async function providerCall(remote, entry, path = '', write) {
  const cf = entry.name === 'cloudflare';
  const url = cf
    ? 'https://api.cloudflare.com/client/v4/accounts/' +
      entry.id +
      '/workers/scripts' +
      path
    : entry.url + '/auth/v1/settings';
  const headers = cf
    ? { Authorization: 'Bearer ' + entry.token }
    : { apikey: entry.key };
  const options = {
    headers,
    method: 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  };
  if (write) {
    headers['Content-Type'] = 'application/json';
    options.method = 'PUT';
    options.body = JSON.stringify({
      name: write.name,
      text: write.value,
      type: 'secret_text',
    });
  }
  try {
    const response = await remote(url, options);
    if (!response.ok || response.redirected) throw Error();
    const data = await response.json();
    if (cf && data?.success !== true) throw Error();
    if (!cf && typeof data?.external !== 'object') throw Error();
    return cf ? data.result : true;
  } catch {
    throw Object.assign(
      new Failure(
        write
          ? 'Upload unconfirmed. Inspect the Worker before retrying.'
          : 'Provider did not confirm access. Check the project, credential and permissions.',
      ),
      { status: 502 },
    );
  }
}

const fields = {
  envList: [],
  envSave: ['entry'],
  envRemove: ['name'],
  envTest: ['name', 'temporary'],
  envReview: ['name', 'worker', 'cloudflare', 'variable'],
  envPush: [
    'name',
    'worker',
    'cloudflare',
    'variable',
    'ticket',
    'confirm',
    'replace',
  ],
};
export async function envRoute(req, env, remote = fetch) {
  try {
    const url = new URL(req.url);
    const id = req.headers.get('oai-authenticated-user-id')?.trim();
    check(
      id &&
        id.length <= 512 &&
        env.DAFTAR_PUBLIC === '1' &&
        req.headers.get('origin') === url.origin &&
        !req.headers.has('x-daftar-service'),
      'Sign in to your office.',
      403,
    );
    check(
      req.method === 'POST' &&
        req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ===
          'application/json',
      'POST JSON required.',
      405,
    );
    const op = url.pathname.split('/').pop();
    check(
      url.pathname === '/api/director/' + op &&
        !url.search &&
        Object.hasOwn(fields, op),
      'Unknown connection operation.',
      404,
    );
    const data = await readJson(req, 32000).catch((err) => {
      check(
        false,
        'Invalid or oversized request.',
        err.status === 413 ? 413 : 400,
      );
    });
    const { projectId, revision } = data,
      owner = 'user:' + id;
    check(
      uuid(projectId) &&
        Object.keys(data).every((k) =>
          ['projectId', 'revision', ...fields[op]].includes(k),
        ),
    );
    const query = (s, ...args) => env.DB.prepare(s).bind(...args);
    const project = await query(
      'SELECT p.id FROM projects p JOIN companies c ON c.id=p.company WHERE p.id=? AND c.owner=?',
      projectId,
      owner,
    ).first();
    check(project, 'Project unavailable.', 404);
    const keys = await vault(env.DAFTAR_VAULT_KEY, owner, projectId);
    const row = await query(
      'SELECT revision,sealed FROM director_connections WHERE project=? AND owner=?',
      projectId,
      owner,
    ).first();
    if (op !== 'envList') check(revision === (row?.revision || ''), stale, 409);
    const entries = await keys.read(row);
    const result = (rev) =>
      reply({
        revision: rev,
        items: entries.map(({ name, group }) =>
          group ? { name, group } : { name },
        ),
      });
    if (op === 'envList') return result(row?.revision || '');
    if (op === 'envSave' || op === 'envRemove') {
      const save = op === 'envSave';
      if (save) {
        const msg = invalid(data.entry);
        check(!msg, msg);
      }
      const name = save ? data.entry.name : data.name;
      const index = entries.findIndex((e) => e.name === name);
      if (!save) check(index >= 0, 'Connection missing.', 404);
      if (index >= 0) entries.splice(index, 1);
      if (save) entries.push(data.entry);
      const next = crypto.randomUUID(),
        sealed = await keys.seal(entries, next);
      const stmt = row
        ? query(
            'UPDATE director_connections SET revision=?,sealed=? WHERE project=? AND owner=? AND revision=?',
            next,
            sealed,
            projectId,
            owner,
            revision,
          )
        : query(
            'INSERT OR IGNORE INTO director_connections(project,owner,revision,sealed) VALUES(?,?,?,?)',
            projectId,
            owner,
            next,
            sealed,
          );
      check((await stmt.run()).meta.changes === 1, stale, 409);
      return result(next);
    }
    function get(name, temporary) {
      const entry =
        temporary === undefined
          ? entries.find((e) => e.name === name)
          : temporary;
      check(
        entry && entry.name === name && !invalid(entry),
        'Configure the connection first.',
      );
      return entry;
    }
    if (op === 'envTest') {
      check(
        typeof data.name === 'string' && Object.hasOwn(providers, data.name),
        'Only Cloudflare and Supabase have access tests.',
      );
      const entry = get(data.name, data.temporary);
      const scripts = await providerCall(remote, entry);
      if (data.name === 'cloudflare')
        check(Array.isArray(scripts), 'Worker listing unavailable.', 502);
      return reply({ ok: true });
    }

    // Review exactly one selected custom variable. Only fixed Cloudflare URLs
    // are permitted. The short-lived ticket is single-use, even on timeout.
    const { worker, name } = data;
    check(
      workerName(worker) && customName(name),
      'Select a valid Worker and custom variable.',
    );
    const cf = get('cloudflare', data.cloudflare),
      variable = get(name, data.variable);
    const review = op === 'envReview';
    const ticket = review ? crypto.randomUUID() : data.ticket;
    check(
      uuid(ticket) && (review || data.confirm === worker),
      'Confirm the exact Worker name.',
    );
    const bind = (replace) =>
      keys.proof([
        revision,
        worker,
        ticket,
        cf.id,
        cf.token,
        name,
        variable.value,
        variable.group,
        replace,
      ]);
    if (!review) {
      const proof = await bind(data.replace);
      const res = await query(
        'DELETE FROM director_env_reviews WHERE project=? AND owner=? AND proof=? AND expires>?',
        projectId,
        owner,
        proof,
        Date.now(),
      ).run();
      check(
        res.meta.changes === 1,
        'Approval expired or changed. Review again.',
        409,
      );
    }
    const details = await providerCall(remote, cf, '/' + worker + '/settings');
    check(
      Array.isArray(details?.bindings),
      'Could not verify this Worker.',
      502,
    );
    const existing = details.bindings.find((b) => b?.name === name);
    check(
      !existing || existing.type === 'secret_text',
      'An existing non-secret binding uses this name.',
      409,
    );
    if (review) {
      const proof = await bind(!!existing);
      const expires = Date.now() + 120000;
      await query(
        'INSERT OR REPLACE INTO director_env_reviews(project,owner,proof,expires) VALUES(?,?,?,?)',
        projectId,
        owner,
        proof,
        expires,
      ).run();
      return reply({ ticket, expires, replace: !!existing });
    }
    check(!!existing === data.replace, 'Bindings changed. Review again.', 409);
    const latest = await query(
      'SELECT revision FROM director_connections WHERE project=? AND owner=?',
      projectId,
      owner,
    ).first();
    check((latest?.revision || '') === revision, stale, 409);
    const uploaded = await providerCall(
      remote,
      cf,
      '/' + worker + '/secrets',
      variable,
    );
    check(
      uploaded?.name === name && uploaded.type === 'secret_text',
      'Upload unconfirmed. Check the Worker.',
      502,
    );
    return reply({ ok: true });
  } catch (e) {
    return e instanceof Failure
      ? reply({ error: e.message }, e.status)
      : reply(
          {
            error:
              'Connection unavailable. Check the project vault and try again.',
          },
          503,
        );
  }
}
