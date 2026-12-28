import { propose, activePlan } from './planner.mjs';
import { toolsFor } from './tools.mjs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { open } from './memory.mjs';
import {
  setup,
  state,
  dispatch,
  recover,
  requireWork,
  getJob,
} from './workflow.mjs';

let database;
function connect() {
  if (!database) {
    const path =
      process.env.DAFTAR_WORK_DB || join(homedir(), '.daftar', 'work.sqlite');
    if (path !== ':memory:')
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const db = open(path);
    setup(db);
    database = db;
  }
  return database;
}

async function read(req) {
  requireWork(
    req.headers['content-type']?.split(';')[0].trim() === 'application/json',
    'Send JSON',
    415,
  );
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    requireWork(length <= 32768, 'Request too large', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    requireWork(false, 'Malformed JSON', 400);
  }
}

export async function handle(req, res, actor) {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (!pathname.startsWith('/api/work/')) return false;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    requireWork(
      actor?.workspace &&
        actor.id &&
        ['manager', 'viewer'].includes(actor.role),
      'No access',
      403,
    );
    const db = connect();
    recover(db);
    if (req.method === 'GET' && pathname === '/api/work/state') {
      res.end(
        JSON.stringify({
          ...state(
            db,
            actor.workspace,
            searchParams.get('employee') ?? 'daisy',
          ),
          planning: activePlan(actor.workspace),
          role: actor.role,
        }),
      );
    } else if (req.method === 'POST' && pathname === '/api/work/plan') {
      const plan = await propose(db, actor, await read(req));
      res.end(JSON.stringify({ plan }));
    } else if (req.method === 'POST' && pathname === '/api/work/command') {
      const cmd = await read(req);
      const job = await dispatch(db, actor, cmd, toolsFor(db, actor.workspace));
      res.end(JSON.stringify({ job }));
    } else if (
      req.method === 'GET' &&
      /^\/api\/work\/artifact\/[a-f0-9-]{36}$/.test(pathname)
    ) {
      let job = getJob(db, actor.workspace, pathname.split('/').at(-1));
      const version = searchParams.get('version');
      if (version !== null) {
        requireWork(/^[1-6]$/.test(version), 'Invalid version', 400);
        const saved = job?.versions?.[Number(version) - 1];
        requireWork(saved, 'Version not found', 404);
        job = {
          ...job,
          artifact: saved.artifact,
          feedback: job.versions[Number(version) - 2]?.note,
        };
      }
      requireWork(job?.artifact, 'Artifact not found', 404);
      requireWork(
        toolsFor(db, actor.workspace).verify(job),
        'Artifact integrity check failed',
        409,
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=daftar-' +
          job.id +
          (version ? '-v' + version : '') +
          '.json',
      );
      res.end(JSON.stringify(job.artifact, null, 2));
    } else requireWork(false, 'Unknown work route', 404);
  } catch (error) {
    res.statusCode = error.status || 500;
    res.end(
      JSON.stringify({
        error: error.status ? error.message : 'Could not process the order',
      }),
    );
  }
  return true;
}
