// Public Site only. The caller identity comes from the trusted edge, never
// request JSON. Background work derives it from the claimed mission instead.
const utf8 = new TextEncoder();
const credentials = ['openai', 'anthropic', 'github', 'repo'];
function requireThat(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const query = (db, text, ...args) => db.prepare(text).bind(...args);
const hasMaster = (env) =>
  typeof env.DAFTAR_VAULT_KEY === 'string' &&
  /^[0-9a-f]{64}$/i.test(env.DAFTAR_VAULT_KEY);

async function aes(env) {
  requireThat(hasMaster(env), 'Account vault is unavailable.', 503);
  const raw = Uint8Array.from(env.DAFTAR_VAULT_KEY.match(/../g), (b) =>
    parseInt(b, 16),
  );
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}
function parameters(owner, epoch, iv) {
  return {
    name: 'AES-GCM',
    iv,
    additionalData: utf8.encode(JSON.stringify(['daftar:v1', owner, epoch])),
  };
}
async function seal(env, owner, epoch, keys) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    parameters(owner, epoch, iv),
    await aes(env),
    utf8.encode(JSON.stringify(keys)),
  );
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(encrypted)));
}
async function unseal(env, owner, row) {
  if (row.sealed === null) return {};
  try {
    const bytes = Uint8Array.from(atob(row.sealed), (ch) => ch.charCodeAt(0));
    const clear = await crypto.subtle.decrypt(
      parameters(owner, row.epoch, bytes.slice(0, 12)),
      await aes(env),
      bytes.slice(12),
    );
    return JSON.parse(new TextDecoder().decode(clear));
  } catch {
    requireThat(
      false,
      'Cannot read account vault. Check the deployment key.',
      503,
    );
  }
}
export async function ensureAccount(env, owner, email) {
  const n = Number(env.DAFTAR_DAILY_TURNS);
  const limit = Number.isInteger(n) && n >= 1 && n <= 360 ? n : 30;
  const statements = [
    query(
      env.DB,
      'INSERT OR IGNORE INTO director_accounts(owner,daily,epoch) VALUES(?,?,?)',
      owner,
      limit,
      crypto.randomUUID(),
    ),
  ];
  // Bind at most one ID, even if another signed-in account later presents
  // the same email. A changed inbox does not transfer existing authority.
  if (email && email === env.DAFTAR_INBOX)
    statements.push(
      query(
        env.DB,
        'INSERT OR IGNORE INTO director_bootstrap(singleton,owner,inbox) VALUES(1,?,?)',
        owner,
        email,
      ),
    );
  await env.DB.batch(statements);
}
async function record(env, owner) {
  const row = await query(
    env.DB,
    `SELECT daily,epoch,sealed,
    EXISTS(SELECT 1 FROM director_bootstrap b WHERE b.owner=a.owner AND b.inbox=?) AS bootstrap
    FROM director_accounts a WHERE owner=?`,
    env.DAFTAR_INBOX || '',
    owner,
  ).first();
  requireThat(row, 'Account is unavailable.', 403);
  return row;
}
export async function saveAccount(env, owner, data) {
  const fields = Object.keys(data);
  requireThat(
    fields.length &&
      fields.every((k) => credentials.includes(k) || k === 'limit'),
    'Unknown or missing account setting.',
  );
  const row = await record(env, owner);
  const daily = Object.hasOwn(data, 'limit') ? data.limit : row.daily;
  requireThat(
    Number.isInteger(daily) && daily >= 1 && daily <= 360,
    'Choose a daily limit from 1 to 360.',
  );
  const keys = await unseal(env, owner, row);
  let changed = false;
  for (const name of credentials) {
    if (!Object.hasOwn(data, name)) continue;
    const value = data[name];
    requireThat(typeof value === 'string', 'Expected a text setting.');
    if (value) {
      if (name === 'repo')
        requireThat(
          /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/.test(
            value,
          ) &&
            !/github_pat_|gh[pousr]_|(?:^|\/)sk-[a-z0-9_-]{12,}/i.test(value),
          'Enter a GitHub owner/repository.',
        );
      else
        requireThat(
          /^[a-zA-Z0-9_.-]{10,512}$/.test(value),
          'Invalid provider credential.',
        );
    }
    if (value !== (keys[name] || '')) changed = true;
    if (value) keys[name] = value;
    else delete keys[name];
  }
  requireThat(
    !keys.repo ||
      !['openai', 'anthropic', 'github'].some(
        (k) => keys[k] && keys.repo.includes(keys[k]),
      ),
    'Invalid repository.',
  );
  const epoch = changed ? crypto.randomUUID() : row.epoch;
  const sealed = !changed
    ? row.sealed
    : Object.keys(keys).length
      ? await seal(env, owner, epoch, keys)
      : null;
  const result = await query(
    env.DB,
    'UPDATE director_accounts SET daily=?,epoch=?,sealed=? WHERE owner=? AND epoch=? AND daily=?',
    daily,
    epoch,
    sealed,
    owner,
    row.epoch,
    row.daily,
  ).run();
  requireThat(
    result.meta.changes,
    'Account settings changed. Reload and retry.',
    409,
  );
  return (await accountAccess(env, owner)).config.account;
}
export async function accountAccess(env, owner) {
  const row = await record(env, owner);
  const keys = await unseal(env, owner, row);
  const fallback =
    row.bootstrap && !keys.openai ? env.OPENAI_API_KEY : undefined;
  const openai = keys.openai || fallback;
  const account = {
    openai: !!openai,
    anthropic: !!keys.anthropic,
    github: !!keys.github,
    repo: keys.repo || '',
    limit: row.daily,
    owner: !!row.bootstrap,
    bootstrapOpenai: !!fallback,
  };
  // Never spread deployment bindings into tenant credentials. The consent
  // stamp also changes on rotation or removal of the owner's bootstrap key.
  const stamp = await crypto.subtle.digest(
    'SHA-256',
    utf8.encode(JSON.stringify([owner, row.epoch, fallback || ''])),
  );
  return {
    stamp: btoa(String.fromCharCode(...new Uint8Array(stamp))),
    config: {
      account,
      limit: row.daily,
      providers: ['openai', 'anthropic'].filter((k) => account[k]),
    },
    scoped: {
      DAFTAR_PUBLIC: '1',
      DB: env.DB,
      accountOwner: owner,
      accountEpoch: row.epoch,
      DAFTAR_DAILY_TURNS: row.daily,
      OPENAI_API_KEY: openai,
      ANTHROPIC_API_KEY: keys.anthropic,
      DAFTAR_GITHUB_TOKEN: keys.github,
      DAFTAR_GITHUB_REPO: keys.repo,
    },
  };
}
export async function missionAccess(env, mission, spec) {
  const company = await query(
    env.DB,
    `SELECT c.owner FROM companies c JOIN projects p ON c.id=p.company
    JOIN missions m ON m.project=p.id WHERE m.id=? AND m.lease=?`,
    mission.id,
    mission.lease,
  ).first();
  requireThat(company, 'Task no longer active.', 409);
  const access = await accountAccess(env, company.owner);
  requireThat(
    spec.approval === access.stamp,
    'Provider settings changed. Submit a new assignment to approve use.',
    409,
  );
  return {
    ...access.scoped,
    missionId: mission.id,
    missionLease: mission.lease,
  };
}
// One conditional write doubles as a final consent and lease check. Limit
// changes take effect on the next attempt. Ambiguous outcomes stay charged.
export async function reserveTurn(scope) {
  const {
    DB,
    accountOwner,
    accountEpoch,
    missionId = null,
    missionLease = null,
  } = scope;
  requireThat(accountOwner && accountEpoch, 'Account approval required.', 403);
  const result = await query(
    DB,
    `INSERT INTO director_usage(owner,day,calls)
    SELECT owner,date('now'),1 FROM director_accounts
    WHERE owner=? AND epoch=? AND (? IS NULL OR EXISTS(
      SELECT 1 FROM missions m JOIN projects p ON p.id=m.project JOIN companies c ON c.id=p.company
      WHERE m.id=? AND m.lease=? AND m.state='running' AND c.owner=director_accounts.owner))
    ON CONFLICT(owner,day) DO UPDATE SET calls=calls+1
    WHERE calls<(SELECT daily FROM director_accounts WHERE owner=excluded.owner)
    RETURNING calls`,
    accountOwner,
    accountEpoch,
    missionId,
    missionId,
    missionLease,
  ).first();
  if (!result) {
    const current = await query(
      DB,
      'SELECT daily,epoch FROM director_accounts WHERE owner=?',
      accountOwner,
    ).first();
    requireThat(
      current?.epoch === accountEpoch &&
        (await dailyUsage(DB, accountOwner)) >= current.daily,
      'Task or provider approval changed. Review before retrying.',
      409,
    );
  }
  return result;
}
export async function dailyUsage(db, owner) {
  return (
    (
      await query(
        db,
        "SELECT calls FROM director_usage WHERE owner=? AND day=date('now')",
        owner,
      ).first()
    )?.calls || 0
  );
}

// Publishing spans several GitHub requests. Recheck revocation between
// them, including immediately before creating a branch.
export function githubTransport(scope, remote = fetch) {
  return async (url, init) => {
    const {
      DB,
      accountOwner,
      accountEpoch,
      missionId = null,
      missionLease = null,
    } = scope;
    const approved = await query(
      DB,
      `SELECT 1 FROM director_accounts
      WHERE owner=? AND epoch=? AND (? IS NULL OR EXISTS(
        SELECT 1 FROM missions WHERE id=? AND lease=? AND state='delivering'))`,
      accountOwner,
      accountEpoch,
      missionId,
      missionId,
      missionLease,
    ).first();
    requireThat(approved, 'GitHub approval changed. Review again.', 409);
    return remote(url, init);
  };
}
