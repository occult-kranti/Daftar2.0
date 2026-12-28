import { must, sql, rows, validBoard, ids } from './queue.mjs';
import { readJson } from './api.mjs';
const enc = new TextEncoder(),
  dec = new TextDecoder('utf-8', { fatal: true });
const bytes = (x) => enc.encode(x);
const encode = (buf) => {
  let s = '';
  for (let i = 0; i < buf.length; i += 16384)
    s += String.fromCharCode(...buf.subarray(i, i + 16384));
  return btoa(s);
};
const hex = (b) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join(
    '',
  );
const idOk = (s) =>
  typeof s === 'string' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
const max = 5900000;
async function store(env, owner, remote) {
  must(
    typeof env.DAFTAR_BACKUP_KEY === 'string' &&
      /^[a-f0-9]{64}$/.test(env.DAFTAR_BACKUP_KEY) &&
      env.DAFTAR_BACKUP_ACCESS &&
      /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.DAFTAR_SUPABASE),
    'Backups unavailable.',
    503,
  );
  // HKDF separates the lookup identifier and the authenticated encryption
  // key for every tenant. The remote database only receives opaque values.
  const material = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(env.DAFTAR_BACKUP_KEY.match(/../g), (h) => parseInt(h, 16)),
    'HKDF',
    false,
    ['deriveBits'],
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: bytes('daftar-snapshot-v1'),
        info: bytes(owner),
      },
      material,
      512,
    ),
  );
  const tag = hex(derived.slice(0, 32));
  const key = await crypto.subtle.importKey(
    'raw',
    derived.slice(32),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  const aad = (projectId, time, part) =>
    bytes(JSON.stringify(['v1', tag, projectId, time, part]));
  async function seal(x, id, time, part) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const raw = bytes(JSON.stringify(x));
    must(
      raw.length <= max,
      'This snapshot exceeds 5.9 MB. Reduce board size before saving.',
      413,
    );
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(id, time, part) },
      key,
      raw,
    );
    return encode(iv) + encode(new Uint8Array(data));
  }
  async function read(row, part) {
    const buffer = Uint8Array.from(atob(row[part]), (c) => c.charCodeAt(0));
    const data = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: buffer.slice(0, 12),
        additionalData: aad(row.project_id, row.saved_at, part),
      },
      key,
      buffer.slice(12),
    );
    return JSON.parse(dec.decode(data));
  }
  async function call(operation, projectId, body = {}) {
    const res = await remote(
      env.DAFTAR_SUPABASE + '/functions/v1/daftar-snapshots',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-daftar-backup': env.DAFTAR_BACKUP_ACCESS,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({ operation, owner: tag, projectId, ...body }),
      },
    );
    must(
      res.ok,
      'Supabase did not confirm the request. Check the snapshot list.',
      502,
    );
    return res.json();
  }
  return { call, seal, read };
}
export async function snapshotRoute(req, env, remote = fetch) {
  try {
    const url = new URL(req.url),
      op = url.pathname.slice('/api/director/'.length);
    const id = req.headers.get('oai-authenticated-user-id')?.trim();
    must(
      req.method === 'POST' &&
        id &&
        req.headers.get('origin') === url.origin &&
        !req.headers.has('x-daftar-service') &&
        req.headers.get('content-type')?.split(';')[0] === 'application/json',
      'Sign in first.',
      403,
    );
    const { projectId } = await readJson(req, 1500);
    const db = env.DB,
      owner = 'user:' + id;
    const { call, seal, read } = await store(env, owner, remote);
    if (op === 'backups') {
      const list = await call('list');
      const items = await Promise.all(
        list.map(async (row) => ({
          ...(await read(row, 'envelope')),
          projectId: row.project_id,
          savedAt: row.saved_at,
        })),
      );
      return reply({ items });
    }
    must(idOk(projectId), 'Choose a project.');
    if (op === 'dropBackup') {
      must(
        (await call('delete', projectId)).ok,
        'Deletion was not confirmed.',
        502,
      );
      return reply({ ok: true });
    }
    if (op === 'backup') {
      const info = await sql(
        db,
        'SELECT p.name title,c.name company,c.ceo FROM projects p JOIN companies c ON c.id=p.company WHERE p.id=? AND c.owner=?',
        projectId,
        owner,
      ).first();
      must(info, 'Project unavailable.', 404);
      const boards = await rows(
        db,
        'SELECT employee,body FROM boards WHERE project=?',
        projectId,
      );
      const count = await sql(
        db,
        "SELECT count(*) n,coalesce(sum(length(CAST(output AS BLOB))),0) size FROM missions WHERE project=? AND state='done' AND output IS NOT NULL",
        projectId,
      ).first();
      must(
        count.n <= 80 && count.size < max,
        'Snapshot limit reached. Keep at most 80 completed deliverables per project.',
        413,
      );
      const jobs = await rows(
        db,
        "SELECT json_extract(spec,'$.brief') brief,json_extract(spec,'$.format') format,output,created,updated FROM missions WHERE project=? AND state='done' AND output IS NOT NULL ORDER BY created",
        projectId,
      );
      // No provider secrets, active work, publication target, approval, Git receipt or chat history.
      const savedAt = Date.now(),
        meta = { title: info.title, boards: boards.length, jobs: jobs.length };
      const envelope = await seal(meta, projectId, savedAt, 'envelope');
      const payload = await seal(
        { info, boards, jobs },
        projectId,
        savedAt,
        'payload',
      );
      must(
        (await call('save', projectId, { savedAt, envelope, payload })).ok,
        'Save was not confirmed.',
        502,
      );
      return reply({ ...meta, savedAt });
    }
    must(op === 'restore', 'Unknown operation.', 404);
    const [row] = await call('load', projectId);
    must(row?.project_id === projectId, 'Snapshot unavailable.', 404);
    const { info, boards, jobs } = await read(row, 'payload');
    const next = crypto.randomUUID(),
      company = crypto.randomUUID(),
      now = Date.now();
    const batch = [
      sql(
        db,
        'INSERT INTO companies VALUES(?,?,?,?,?)',
        company,
        owner,
        info.company.slice(0, 43) + ' · Restored ' + next.slice(0, 7),
        info.ceo,
        now,
      ),
      sql(
        db,
        'INSERT INTO projects VALUES(?,?,?,?)',
        next,
        company,
        info.title,
        now,
      ),
    ];
    for (const board of boards) {
      must(ids.includes(board.employee), 'Unsupported board.');
      batch.push(
        sql(
          db,
          'INSERT INTO boards VALUES(?,?,1,?)',
          next,
          board.employee,
          validBoard(JSON.parse(board.body)),
        ),
      );
    }
    for (const job of jobs) {
      const spec = {
        provider: 'archive',
        brief: job.brief,
        format: job.format,
        agents: [],
        phases: 1,
        rounds: 1,
      };
      batch.push(
        sql(
          db,
          "INSERT INTO missions(id,project,spec,state,total,cursor,created,updated,output,pinned) VALUES(?,?,?,'done',1,1,?,?,?,1)",
          crypto.randomUUID(),
          next,
          JSON.stringify(spec),
          job.created,
          job.updated,
          job.output,
        ),
      );
    }
    await db.batch(batch);
    return reply({ projectId: next });
  } catch (e) {
    return reply(
      {
        error: e.status
          ? e.message
          : 'Snapshot unavailable or failed authentication. Original data was preserved.',
      },
      e.status || 502,
    );
  }
}
