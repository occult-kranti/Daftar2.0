// Worker-only module. Never import a token or provider response into a client bundle.
import { snapshot } from '../studio/git-files.mjs';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const repoName =
  /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
const isSha = (value) =>
  typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
function check(ok, message = 'Unexpected GitHub repository data.') {
  if (!ok) throw Error(message);
}
function client(env, fetcher) {
  const repo = env?.DAFTAR_GITHUB_REPO,
    token = env?.DAFTAR_GITHUB_TOKEN;
  check(
    typeof repo === 'string' &&
      repoName.test(repo) &&
      !/github_pat_|gh[pousr]_/i.test(repo),
    'Configure DAFTAR_GITHUB_REPO as owner/repository.',
  );
  check(
    typeof token === 'string' &&
      /^[a-zA-Z0-9_\-.]{10,512}$/.test(token) &&
      !repo.includes(token),
    'Set the DAFTAR_GITHUB_TOKEN secret.',
  );
  const api = async (path, body, optional = false) => {
    let response;
    try {
      response = await fetcher('https://api.github.com/repos/' + repo + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
        headers: {
          'User-Agent': 'Daftar-Director',
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + token,
          'Cache-Control': 'no-store',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw Error(
        'GitHub unavailable. Retry the same job to check its branch.',
      );
    }
    if (!response?.ok) {
      const code = Number.isInteger(response?.status) ? response.status : 0;
      if (response?.body?.cancel) await response.body.cancel().catch(() => {});
      if (optional && code === 404) return null;
      throw Object.assign(
        Error(
          'GitHub request failed (' +
            code +
            '). Check access and branch policy.',
        ),
        { githubStatus: code },
      );
    }
    try {
      const data = await response.json();
      if (!data || typeof data !== 'object') throw Error();
      return data;
    } catch {
      throw Error('Invalid GitHub response.');
    }
  };
  return { repo, api };
}

async function reference(api, name, optional = false) {
  const path = name.split('/').map(encodeURIComponent).join('/');
  const result = await api('/git/ref/heads/' + path, null, optional);
  if (!result) return null;
  check(
    result.ref === 'refs/heads/' + name &&
      result.object?.type === 'commit' &&
      isSha(result.object.sha),
  );
  return result.object.sha;
}
async function metadata({ api, repo }, readOnly = false) {
  const info = await api('');
  const base = info.default_branch;
  check(
    Number.isSafeInteger(info.id) &&
      info.id > 0 &&
      typeof info.private === 'boolean' &&
      typeof info.full_name === 'string' &&
      info.full_name.toLowerCase() === repo.toLowerCase() &&
      !info.disabled &&
      !info.archived &&
      (readOnly || info.permissions?.push !== false) &&
      typeof base === 'string' &&
      base.length <= 240 &&
      base
        .split('/')
        .every(
          (segment) =>
            /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(segment) &&
            !segment.includes('..'),
        ),
  );
  return { repo, private: info.private, base, id: info.id };
}

export async function inspectRepo(env, fetcher = fetch) {
  const connection = client(env, fetcher);
  const target = await metadata(connection);
  return { ...target, sha: await reference(connection.api, target.base) };
}

async function commit(api, sha) {
  const data = await api('/git/commits/' + sha);
  check(data.sha === sha && isSha(data.tree?.sha));
  return data;
}
async function rootEntries(api, sha) {
  const data = await api('/git/trees/' + sha);
  check(
    data.sha === sha && !data.truncated && Array.isArray(data.tree),
    'Could not verify the repository root.',
  );
  return data.tree;
}

// GitHub's Git Data API identifies UTF-8 blob objects using Git's SHA-1 format.
// Only used for comparing existing file objects on retry.
async function blobId(file) {
  const bytes = new TextEncoder().encode(
    'blob ' + file.bytes + '\0' + file.content,
  );
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
const conflict =
  'The run branch already exists with different content. No ref was changed.';
async function verifyExisting(api, sha, base, roots, folder, files, message) {
  const found = await commit(api, sha);
  check(
    found.parents?.length === 1 &&
      found.parents[0]?.sha === base &&
      typeof found.message === 'string' &&
      found.message.trimEnd() === message,
    conflict,
  );
  const after = await rootEntries(api, found.tree.sha);
  const index = new Map(after.map((entry) => [entry.path, entry]));
  const dir = index.get(folder);
  check(
    index.size === roots.length + 1 &&
      dir?.type === 'tree' &&
      isSha(dir.sha) &&
      roots.every((entry) => {
        const value = index.get(entry.path);
        return (
          value &&
          value.sha === entry.sha &&
          value.type === entry.type &&
          value.mode === entry.mode
        );
      }),
    conflict,
  );
  const data = await api('/git/trees/' + dir.sha + '?recursive=1');
  check(
    data.sha === dir.sha && !data.truncated && Array.isArray(data.tree),
    conflict,
  );
  const actual = new Map(
    data.tree.filter((e) => e.type !== 'tree').map((e) => [e.path, e]),
  );
  const directories = new Set();
  for (const { path } of files) {
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      directories.add(parts.join('/'));
    }
  }
  check(
    actual.size === files.length &&
      data.tree.length === files.length + directories.size &&
      data.tree
        .filter((e) => e.type === 'tree')
        .every((e) => directories.has(e.path)),
    conflict,
  );
  for (const file of files) {
    const entry = actual.get(file.path);
    check(
      entry?.type === 'blob' &&
        entry.mode === '100644' &&
        entry.sha === (await blobId(file)),
      conflict,
    );
  }
}

export async function publishRun(
  env,
  { id, files, target } = {},
  fetcher = fetch,
) {
  const { api, repo } = client(env, fetcher);
  check(typeof id === 'string' && uuid.test(id), 'Invalid run ID.');
  const data = snapshot(files);
  const secrets = Object.entries(env)
    .filter(
      ([key, value]) =>
        typeof value === 'string' &&
        value.length >= 8 &&
        /TOKEN|PASSWORD|SECRET|(?:^|_)KEY$/i.test(key),
    )
    .map(([, value]) => value);
  check(
    !data.files.some((file) =>
      secrets.some((s) => file.path.includes(s) || file.content.includes(s)),
    ),
    'Remove credentials before publishing.',
  );
  const branch = 'daftar/run-' + id.toLowerCase(),
    folder = 'daftar-' + id.toLowerCase();
  const approved = { ...target };
  check(
    approved.repo === repo &&
      typeof approved.private === 'boolean' &&
      Number.isSafeInteger(approved.id) &&
      isSha(approved.sha) &&
      typeof approved.base === 'string' &&
      approved.base.toLowerCase() !== branch,
    'Missing or invalid repository approval.',
  );
  const assertDestination = async () => {
    const current = await metadata({ api, repo });
    check(
      current.private === approved.private &&
        current.id === approved.id &&
        current.base === approved.base,
      'Repository identity, visibility or default branch changed. Review again.',
    );
  };
  await assertDestination();
  const existing = await reference(api, branch, true);
  const receipt = (commit) => ({
    url: 'https://github.com/' + repo + '/tree/' + branch + '/' + folder,
    branch,
    commit,
  });
  const base = await commit(api, approved.sha);
  const roots = await rootEntries(api, base.tree.sha);
  check(
    roots.every(
      (e) => typeof e.path === 'string' && e.path.toLowerCase() !== folder,
    ),
    'Export folder already exists.',
  );
  const message = 'Add reviewed Daftar run ' + id.toLowerCase();
  if (existing) {
    await verifyExisting(
      api,
      existing,
      approved.sha,
      roots,
      folder,
      data.files,
      message,
    );
    return receipt(existing);
  }
  check(
    (await reference(api, approved.base)) === approved.sha,
    'Base commit changed. Review again.',
  );
  const tree = await api('/git/trees', {
    base_tree: base.tree.sha,
    tree: data.files.map(({ path, content }) => ({
      path: folder + '/' + path,
      type: 'blob',
      mode: '100644',
      content,
    })),
  });
  check(isSha(tree.sha) && tree.sha !== base.tree.sha);
  const created = await api('/git/commits', {
    message,
    tree: tree.sha,
    parents: [approved.sha],
  });
  check(
    isSha(created.sha) &&
      created.tree?.sha === tree.sha &&
      created.parents?.length === 1 &&
      created.parents[0]?.sha === approved.sha,
  );
  await assertDestination();
  check(
    (await reference(api, approved.base)) === approved.sha,
    'Base commit changed. Review again.',
  );
  const ref = 'refs/heads/' + branch;
  try {
    const result = await api('/git/refs', { ref, sha: created.sha });
    check(result.ref === ref && result.object?.sha === created.sha);
    return receipt(created.sha);
  } catch (error) {
    // A concurrent Worker or an interrupted response may have created this ref.
    // Reconcile by reading it. A retry never force-updates or deletes a ref.
    const winner = await reference(api, branch, true);
    if (!winner) throw error;
    if (winner !== created.sha)
      await verifyExisting(
        api,
        winner,
        approved.sha,
        roots,
        folder,
        data.files,
        message,
      );
    return receipt(winner);
  }
}

// A read-only snapshot never follows API-supplied links. Resolve the exact
// branch to a commit first so a same-named Git tag cannot change its meaning.
function protectedSubject(subject, secrets, branch = false) {
  return (
    secrets.some((v) => subject.includes(v)) ||
    (!branch && /[A-Za-z0-9_-]{36}/.test(subject)) ||
    /(?:github_pat_|gh[pousr]_|sk-[A-Za-z0-9_-]{8}|AKIA[0-9A-Z]{12}|bearer\s|-----BEGIN|(?:token|api[ _-]?key|password|secret|auth)\s*[:=]|[a-z][a-z0-9+.\-]*:\/\/|@)/i.test(
      subject,
    )
  );
}
export async function commitSnapshot(env, requested = '', fetcher = fetch) {
  const connection = client(env, fetcher);
  const { repo, api } = connection;
  const secrets = [
    env.DAFTAR_GITHUB_TOKEN,
    env.OPENAI_API_KEY,
    env.ANTHROPIC_API_KEY,
  ].filter(Boolean);
  const valid = (b) =>
    typeof b === 'string' &&
    b.length <= 180 &&
    b
      .split('/')
      .every(
        (s) =>
          /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(s) &&
          !s.includes('..') &&
          !s.endsWith('.') &&
          !s.endsWith('.lock'),
      );
  check(requested === '' || valid(requested));
  const meta = await metadata(connection, true);
  check(meta.private);
  const branch = requested || meta.base;
  check(
    valid(branch) &&
      !protectedSubject(branch, secrets, true) &&
      !secrets.some((k) => repo.includes(k)),
  );
  const head = await reference(api, branch);
  const page = await api('/commits?sha=' + head + '&per_page=6');
  check(Array.isArray(page) && page[0]?.sha === head);
  const commits = page.slice(0, 6).map(({ sha, commit }) => {
    check(isSha(sha) && typeof commit?.message === 'string');
    const subject = commit.message
      .split(/[\r\n\u2028\u2029]/, 1)[0]
      .replace(/[\p{Cf}\p{Cc}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    const message = protectedSubject(subject, secrets)
      ? '[redacted]'
      : subject.slice(0, 112).replace(/[\uD800-\uDBFF]$/, '') ||
        '[empty subject]';
    return {
      sha,
      message,
      url: 'https://github.com/' + repo + '/commit/' + sha,
    };
  });
  return { repo, branch, commits };
}
