import { canvasActivity } from './activity.mjs';
import {
  projectEvidence,
  boardNotes,
  chatPrompt,
  reportedUsage,
} from './context.mjs';
import {
  githubTransport,
  accountAccess,
  ensureAccount,
  saveAccount,
  dailyUsage,
} from './vault.mjs';
import { commission, collect } from './commission.mjs';
function waker(env, generate, ctx) {
  const wake = (id) => {
    if (ctx?.waitUntil)
      ctx.waitUntil(
        (async () => {
          for (let i = 0; i < 4; i++)
            if (!(await tick(env, generate, { id })).worked) break;
        })().catch(() => {}),
      );
  };
  return wake;
}
import {
  must,
  sql,
  rows,
  enqueue,
  readBoard,
  boardStatement,
  settings,
  tick,
  recoverExpired,
} from './queue.mjs';
import { inspectRepo, commitSnapshot } from './github.mjs';
const uuid = () => crypto.randomUUID();
const checkId = (id) =>
  typeof id === 'string' &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id);
function line(s, max = 64) {
  must(
    typeof s === 'string' && s.trim() && s.length <= max,
    'Enter a value of 1–' + max + ' characters.',
  );
  return s.trim();
}
const good = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store, private' },
  });
async function newCompany(db, owner, name, ceo, title) {
  const id = uuid(),
    projectId = uuid(),
    t = Date.now();
  await db.batch([
    sql(db, 'INSERT INTO companies VALUES(?,?,?,?,?)', id, owner, name, ceo, t),
    sql(db, 'INSERT INTO projects VALUES(?,?,?,?)', projectId, id, title, t),
  ]);
  return { id, projectId };
}
async function list(db, owner) {
  return rows(
    db,
    'SELECT c.id,c.name,c.ceo,p.id projectId,p.name title FROM companies c JOIN projects p ON c.id=p.company WHERE owner=? ORDER BY c.created,c.name,p.created',
    owner,
  );
}
async function project(db, owner, id) {
  must(checkId(id), 'Select a project.');
  const p = await sql(
    db,
    'SELECT p.name,c.name company,c.ceo FROM companies c JOIN projects p ON p.company=c.id WHERE p.id=? AND c.owner=?',
    id,
    owner,
  ).first();
  must(p, 'Project not found.', 404);
  return p;
}
async function status(db, owner) {
  return rows(
    db,
    `SELECT m.id,m.project,m.state,m.cursor,m.total,m.created,m.updated,m.issue,m.receipt,substr(json_extract(m.spec,'$.brief'),1,220) brief,json_extract(m.spec,'$.provider') provider,json_extract(m.spec,'$.phases') phases,json_extract(m.spec,'$.rounds') rounds,json_extract(m.spec,'$.agents') agents FROM missions m JOIN projects p ON p.id=m.project JOIN companies c ON p.company=c.id WHERE c.owner=? ORDER BY m.updated DESC LIMIT 200`,
    owner,
  );
}
async function repository(env, access) {
  if (!access) return inspectRepo(env);
  must(
    access.config.account.github && access.config.account.repo,
    'Configure your GitHub token and repository.',
    403,
  );
  const target = await inspectRepo(
    access.scoped,
    githubTransport(access.scoped, env.githubFetch),
  );
  must(target.private, 'Choose a private GitHub repository.', 403);
  return target;
}
async function commits(env, access, branch) {
  const scope = access?.scoped || env;
  must(
    scope.DAFTAR_GITHUB_TOKEN && scope.DAFTAR_GITHUB_REPO,
    'Connect a private GitHub repository.',
    403,
  );
  try {
    return await commitSnapshot(
      scope,
      branch,
      access ? githubTransport(scope, env.githubFetch) : env.githubFetch,
    );
  } catch {
    must(
      false,
      'Cannot read that private branch. Check the name and repository permissions.',
      403,
    );
  }
}
const serve = async (env, owner, op, data, generate, config, ctx, access) => {
  const db = env.DB,
    t = Date.now(),
    pid = data.projectId;
  if (op === 'home') {
    await recoverExpired(db, { owner }, t);
    let catalog = await list(db, owner);
    if (!catalog.length) {
      try {
        await newCompany(db, owner, 'Daftar', 'You', 'Studio operations');
      } catch (e) {
        if (!(await list(db, owner)).length) throw e;
      }
      catalog = await list(db, owner);
    }
    const jobs = await status(db, owner);
    if (data.canvas === true) {
      const current = catalog.find((p) => p.projectId === pid) || catalog[0];
      if (current)
        await canvasActivity(
          db,
          owner,
          current.projectId,
          jobs,
          access?.scoped || env,
        );
    }
    const usage = access
      ? { calls: await dailyUsage(db, owner) }
      : await sql(
          db,
          "SELECT calls FROM panel_usage WHERE day=date('now')",
        ).first();
    return {
      catalog,
      jobs,
      config: {
        ...config,
        used: usage?.calls || 0,
        git: access
          ? !!(access.config.account.github && access.config.account.repo)
          : !!(env.DAFTAR_GITHUB_TOKEN && env.DAFTAR_GITHUB_REPO),
      },
    };
  }
  if (op === 'company')
    return newCompany(
      db,
      owner,
      line(data.name),
      line(data.ceo),
      line(data.title || 'Operations'),
    );
  if (op === 'project') {
    const id = uuid();
    must(checkId(data.company), 'Choose a company.');
    const result = await sql(
      db,
      'INSERT INTO projects SELECT ?,id,?,? FROM companies WHERE id=? AND owner=?',
      id,
      line(data.name),
      t,
      data.company,
      owner,
    ).run();
    must(result.meta.changes, 'Select one of your companies.', 403);
    return { projectId: id };
  }
  const p = await project(db, owner, pid);
  if (op === 'rename') {
    await db.batch([
      sql(
        db,
        'UPDATE companies SET name=?,ceo=? WHERE id=(SELECT company FROM projects WHERE id=?) AND owner=?',
        line(data.name),
        line(data.ceo),
        pid,
        owner,
      ),
      sql(db, 'UPDATE projects SET name=? WHERE id=?', line(data.title), pid),
    ]);
    return { projectId: pid };
  }
  if (op === 'pins') {
    const { board } = await readBoard(db, pid, 'donna');
    return {
      pins: (board?.items || []).filter(
        (n) => n.kind === 'note' && n.text.startsWith('[Atlas] '),
      ),
    };
  }
  if (op === 'board') return readBoard(db, pid, data.employee);
  if (op === 'saveBoard') {
    const result = await boardStatement(
      db,
      pid,
      data.employee,
      data.board,
      data.version,
    ).run();
    must(
      result.meta.changes,
      'A newer board is available. Reopen to merge.',
      409,
    );
    return { version: data.version + 1 };
  }
  if (op === 'messages')
    return {
      messages: (
        await rows(
          db,
          'SELECT id,role,text FROM chats WHERE project=? ORDER BY id DESC LIMIT 60',
          pid,
        )
      ).reverse(),
    };
  if (op === 'chat') {
    const question = line(data.text, 3000);
    if (data.provider === 'device') {
      // This is a user-supplied transcript. It cannot queue work, grant consent
      // or masquerade as an authenticated server-side inference result.
      const reply = line(data.deviceReply, 32768);
      await db.batch([
        sql(
          db,
          "INSERT INTO chats(project,role,text,created) VALUES(?,'manager',?,?)",
          pid,
          question,
          t,
        ),
        sql(
          db,
          "INSERT INTO chats(project,role,text,created) VALUES(?,'device',?,?)",
          pid,
          reply,
          Date.now(),
        ),
      ]);
      return { reply };
    }
    const jobs = await status(db, owner);
    const catalog = await list(db, owner);
    const portfolio =
      data.provider === 'office' ||
      /\b(portfolio|companies|all projects|other projects|across projects)\b/i.test(
        question,
      );
    const summary = catalog
      .filter((c) => portfolio || c.projectId === pid)
      .sort((a, b) => Number(b.projectId === pid) - Number(a.projectId === pid))
      .map(
        (c) =>
          c.name +
          ' · ' +
          c.ceo +
          ' / ' +
          c.title +
          ' — ' +
          (jobs
            .filter((j) => j.project === c.projectId)
            .slice(0, 4)
            .map(
              (j) => j.state + ' ' + j.cursor + '/' + j.total + ' ' + j.brief,
            )
            .join(' · ') || 'No tasks'),
      )
      .join('\n');
    let reply, usage;
    if (data.provider === 'office') {
      reply =
        /\b(projects?|companies|status|tasks?|progress|briefing|reports?)\b/i.test(
          question,
        )
          ? summary.slice(0, 10000)
          : 'You’re in ' +
            p.name +
            ' at ' +
            p.company +
            '. Ask for project status or switch to Assign to dispatch work. Connect an AI provider for open-ended chat.';
    } else {
      must(
        config.providers.includes(data.provider) &&
          (data.provider === 'local' || data.consent === true),
        'Enable and approve a provider for this chat.',
        403,
      );
      const prior = (
        await rows(
          db,
          'SELECT role,text FROM chats WHERE project=? ORDER BY id DESC LIMIT 8',
          pid,
        )
      ).reverse();
      const prompt = chatPrompt({
        project: p,
        question,
        summary,
        prior,
        evidence: await projectEvidence(db, pid, access?.scoped || env),
        notes:
          data.notes === true
            ? boardNotes((await readBoard(db, pid, 'donna')).board)
            : '',
      });
      const output = await generate(
        { employee: 'donna', provider: data.provider, ...prompt },
        access?.scoped,
      );
      usage = reportedUsage(output.usage);
      reply = output.text;
    }
    await db.batch([
      sql(
        db,
        "INSERT INTO chats(project,role,text,created) VALUES(?,'manager',?,?)",
        pid,
        question,
        t,
      ),
      sql(
        db,
        "INSERT INTO chats(project,role,text,created) VALUES(?,'donna',?,?)",
        pid,
        reply,
        Date.now(),
      ),
    ]);
    return { reply, usage };
  }
  if (op === 'repo') return repository(env, access);
  if (op === 'commits') return commits(env, access, data.branch);
  const wake = waker(env, generate, ctx);
  if (op === 'queue') {
    must(checkId(data.id), 'Invalid order ID.');
    const spec =
      data.provider === 'report'
        ? {
            provider: 'report',
            brief: 'Project status report',
            phases: 1,
            rounds: 1,
            agents: [],
            format: 'md',
          }
        : settings(data);
    if (spec.provider !== 'report') {
      const providers =
        spec.provider === 'mixed' ? ['openai', 'anthropic'] : [spec.provider];
      must(
        (spec.provider === 'local' || data.consent === true) &&
          providers.every((v) => config.providers.includes(v)),
        'Provider access and consent required.',
        403,
      );
      spec.notes = data.notes === true;
      // Reuse the original frozen context on an idempotent resubmission.
      const prior = await sql(
        db,
        'SELECT spec FROM missions WHERE project=? AND id=?',
        pid,
        data.id,
      ).first();
      const saved = prior ? JSON.parse(prior.spec) : null;
      const evidence = saved
        ? saved.evidence
        : await projectEvidence(db, pid, access?.scoped || env);
      if (evidence) spec.evidence = evidence;
      if (data.gitContext === true) {
        if (saved)
          must(
            saved.gitContext && (!data.branch || saved.branch === data.branch),
            'Conflicting request ID.',
            409,
          );
        spec.gitSnapshot =
          saved?.gitSnapshot || (await commits(env, access, data.branch));
        must(
          (data.previewHead === undefined ||
            data.previewHead === spec.gitSnapshot.commits[0]?.sha) &&
            (data.previewRepo === undefined ||
              data.previewRepo === spec.gitSnapshot.repo),
          'The repository or branch head changed. Review the latest commits.',
          409,
        );
        spec.branch = spec.gitSnapshot.branch;
        spec.gitContext = true;
      }
      spec.goals = Array.from({ length: spec.phases }, (_, i) =>
        data.goals?.[i] ? line(data.goals[i], 240) : '',
      );
    }
    if (data.publish === true) {
      const target = await repository(env, access);
      must(
        data.approveGit === true &&
          Object.keys(target).every((k) => target[k] === data.target?.[k]),
        'Review the latest repository before publishing.',
        409,
      );
      spec.target = target;
    }
    if (access && (spec.provider !== 'report' || spec.target))
      spec.approval = access.stamp;
    const result = await enqueue(db, pid, data.id, spec);
    wake(result.id);
    return result;
  }
  must(checkId(data.id), 'Select a task.');
  if (op === 'job')
    await recoverExpired(db, { owner, id: data.id, project: pid }, t);
  const m = await sql(
    db,
    'SELECT * FROM missions WHERE id=? AND project=?',
    data.id,
    pid,
  ).first();
  must(m, 'Task not found.', 404);
  if (op === 'job') {
    const handoffs = await rows(
      db,
      'SELECT * FROM handoffs WHERE mission=? ORDER BY step',
      m.id,
    );
    const spec = JSON.parse(m.spec);
    delete spec.approval;
    return { ...m, spec, lease: undefined, handoffs };
  }
  if (op === 'cancel') {
    const result = await sql(
      db,
      "UPDATE missions SET state='cancelled',lease=NULL,updated=? WHERE id=? AND state IN ('queued','running','review','blocked','waiting')",
      t,
      m.id,
    ).run();
    must(
      result.meta.changes,
      'This task is already being delivered or is finished.',
      409,
    );
    return { ok: true };
  }
  if (op === 'resume') {
    must(data.confirm === true, 'Confirm resuming this job.');
    const result = await sql(
      db,
      "UPDATE missions SET state='queued',issue=NULL,updated=? WHERE id=? AND state IN ('blocked','review')",
      t,
      m.id,
    ).run();
    must(result.meta.changes, 'Already resumed.', 409);
    wake(m.id);
    return { ok: true };
  }
  if (op === 'advance') return tick(env, generate, { id: m.id });
  must(false, 'Unknown command.', 404);
};
// Standard service operations may only drain approved work or test the isolated probe.
async function probe(db, env, generate) {
  const owner = 'service-probe';
  let catalog = await list(db, owner);
  if (!catalog.length)
    await newCompany(db, owner, 'Queue verification', 'Test', 'Systems check');
  const pid = (await list(db, owner))[0].projectId;
  let run = (await status(db, owner))[0];
  if (!run) {
    await enqueue(db, pid, uuid(), {
      provider: 'report',
      brief: 'Queue verification',
      phases: 1,
      rounds: 1,
      agents: [],
      format: 'md',
    });
    run = (await status(db, owner))[0];
  }
  for (let i = 0; i < 2; i++) await tick(env, generate, { id: run.id });
  const board = await readBoard(db, pid, 'donna');
  return {
    state: (await status(db, owner))[0].state,
    version: board.version,
    hasNote:
      board.board?.items?.some((n) => n.text?.includes('Systems check')) ||
      false,
  };
}
export async function director(req, env, ctx, generate, config) {
  try {
    must(
      req.method === 'POST' &&
        req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ===
          'application/json',
      'POST JSON required.',
      405,
    );
    const url = new URL(req.url),
      op = url.pathname.split('/').at(-1);
    must(url.pathname === '/api/director/' + op, 'Unknown command.', 404);
    const identity = req.headers.get('oai-authenticated-user-id')?.trim();
    must(env.DB, 'Database unavailable.', 503);
    const shared = env.DAFTAR_PUBLIC === '1';
    if (req.headers.has('x-daftar-service')) {
      if (shared) {
        must(
          op === 'tick' &&
            req.headers.get('x-daftar-service') === '1' &&
            !req.headers.has('origin') &&
            !req.headers.has('oai-authenticated-user-id') &&
            !req.headers.has('oai-authenticated-user-email') &&
            !!env.DAFTAR_QUEUE_KEY &&
            req.headers.get('x-daftar-queue-key') === env.DAFTAR_QUEUE_KEY,
          'Invalid service operation.',
          403,
        );
        await readJson(req, 1000000);
        return good(await tick(env, generate));
      }
      must(
        !identity &&
          req.headers.get('x-daftar-service') === '1' &&
          !req.headers.has('origin') &&
          ['probe', 'tick', 'dispatch', 'delivery', 'receipt'].includes(op),
        'Invalid service operation.',
        403,
      );
      const input = await readJson(req, 1000000);
      if (['dispatch', 'delivery', 'receipt'].includes(op))
        return good(
          await commission(env, op, input, config, waker(env, generate, ctx)),
        );
      if (op === 'probe') return good(await probe(env.DB, env, generate));
      if (op === 'tick') return good(await tick(env, generate));
    }
    must(
      identity &&
        req.headers.get('origin') === url.origin &&
        !['probe', 'tick', 'dispatch', 'delivery', 'receipt'].includes(op),
      shared ? 'Sign in to your office.' : 'Sign in to your private office.',
      403,
    );
    const data = await readJson(req, 1000000);
    if (shared) {
      const owner = 'user:' + identity;
      if (op === 'home' || op === 'settings')
        await ensureAccount(
          env,
          owner,
          req.headers.get('oai-authenticated-user-email'),
        );
      if (op === 'settings')
        return good({ account: await saveAccount(env, owner, data) });
      const access = ['home', 'repo', 'commits', 'queue', 'chat'].includes(op)
        ? await accountAccess(env, owner)
        : null;
      return good(
        await serve(
          env,
          owner,
          op,
          data,
          generate,
          access?.config,
          ctx,
          access,
        ),
      );
    }
    if (op === 'home')
      await collect(
        env,
        identity,
        req.headers.get('oai-authenticated-user-email'),
      );
    return good(
      await serve(env, 'user:' + identity, op, data, generate, config, ctx),
    );
  } catch (e) {
    return good(
      {
        error: e.status
          ? e.message
          : /UNIQUE constraint/.test(e.message)
            ? 'That name is already in use.'
            : 'Operation failed. Check connectivity, database and provider settings.',
      },
      e.status || 409,
    );
  }
}

// Bound actual UTF-8 bytes, even on streamed requests without Content-Length.
export async function readJson(req, max) {
  const size = req.headers.get('content-length');
  must(
    size === null || (/^\d+$/.test(size) && Number(size) <= max),
    'Request too large.',
    413,
  );
  const reader = req.body?.getReader();
  must(reader, 'Expected a JSON object.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0,
    text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) {
        void reader.cancel().catch(() => {});
        must(false, 'Request too large.', 413);
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    must(
      data && typeof data === 'object' && !Array.isArray(data),
      'Invalid payload.',
    );
    return data;
  } catch (error) {
    if (error.status === 413) throw error;
    must(false, 'Invalid payload.');
  } finally {
    reader.releaseLock();
  }
}
