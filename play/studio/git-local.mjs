import { spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { isAbsolute, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { snapshot, destination } from './git-files.mjs';

function git(repo, args, input = '') {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'git',
      [
        '--git-dir=' + repo,
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      {
        shell: false,
        cwd: repo,
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: {
          PATH: process.env.PATH,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_NO_REPLACE_OBJECTS: '1',
          GIT_AUTHOR_NAME: 'Daftar',
          GIT_AUTHOR_EMAIL: 'export@localhost',
          GIT_COMMITTER_NAME: 'Daftar',
          GIT_COMMITTER_EMAIL: 'export@localhost',
        },
      },
    );
    let output = '';
    proc.on('error', reject);
    proc.stdin.on('error', reject);
    proc.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.length > 1024) proc.kill();
    });
    proc.once('close', (code) =>
      code === 0 ? resolve(output.trim()) : reject(Error('Git command failed')),
    );
    proc.stdin.end(input);
  });
}

async function repository() {
  const path = process.env.DAFTAR_EXPORT_REPO;
  if (!path || !isAbsolute(path)) return null;
  const root = await realpath(path);
  const cwd = await realpath(process.cwd());
  if (
    root === cwd ||
    root.startsWith(cwd + sep) ||
    (await git(root, ['rev-parse', '--is-bare-repository'])) !== 'true'
  )
    return null;
  return root;
}

export async function writeBranch(repo, review, invoke = git) {
  const { files } = snapshot(review.files);
  if (
    !/^daftar\/export-[0-9a-f-]{36}$/.test(review.branch) ||
    review.folder !== 'daftar-' + review.branch.slice(14)
  )
    throw Error('Invalid branch');
  const root = new Map();
  for (const file of files) {
    let node = root;
    const parts = [review.folder, ...file.path.split('/')];
    const name = parts.pop();
    for (const part of parts) {
      if (!node.has(part)) node.set(part, new Map());
      node = node.get(part);
    }
    node.set(name, file.content);
  }
  async function object(args, input) {
    const sha = await invoke(repo, args, input);
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha))
      throw Error('Invalid object');
    return sha;
  }
  async function tree(node) {
    let input = '';
    for (const [name, entry] of node) {
      const dir = entry instanceof Map;
      const sha = dir
        ? await tree(entry)
        : await object(['hash-object', '-w', '--stdin'], entry);
      input +=
        (dir ? '040000 tree ' : '100644 blob ') + sha + '\t' + name + '\0';
    }
    return object(['mktree', '-z'], input);
  }
  const id = await object(
    ['commit-tree', await tree(root)],
    'Add reviewed Daftar export\n',
  );
  await invoke(repo, [
    'update-ref',
    '--no-deref',
    'refs/heads/' + review.branch,
    id,
    '0'.repeat(id.length),
  ]);
  return { branch: review.branch, commit: id };
}

const pending = new Map();
export async function handleGit(
  req,
  res,
  actor,
  ports = { repository, writeBranch },
) {
  if (!req.url.startsWith('/api/studio/git/')) return false;
  function send(status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(data));
    return true;
  }
  if (actor?.role !== 'manager' || !actor.id || !actor.workspace)
    return send(403, { error: 'Manager access required.' });
  try {
    const repo = await ports.repository();
    if (req.url === '/api/studio/git/status' && req.method === 'GET')
      return send(200, { enabled: !!repo });
    if (!repo) return send(404, { error: 'Local export is not configured.' });
    if (
      req.method !== 'POST' ||
      req.headers['content-type']?.split(';')[0] !== 'application/json'
    )
      return send(415, { error: 'Expected a JSON request.' });
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 2300000)
        return send(413, { error: 'Request is too large.' });
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString());
    for (const [key, item] of pending)
      if (item.expires <= Date.now()) pending.delete(key);
    if (req.url === '/api/studio/git/preview') {
      if (pending.size >= 12)
        return send(429, {
          error: 'Too many reviews. Retry in three minutes.',
        });
      const data = snapshot(body.files);
      const review = {
        ...destination(),
        expires: Date.now() + 180000,
        ticket: randomUUID(),
      };
      pending.set(review.ticket, {
        ...review,
        ...data,
        repo,
        id: actor.id,
        workspace: actor.workspace,
      });
      return send(200, review);
    }
    if (req.url === '/api/studio/git/create') {
      const item = pending.get(body.ticket);
      if (
        !item ||
        item.id !== actor.id ||
        item.workspace !== actor.workspace ||
        item.repo !== repo ||
        body.branch !== item.branch ||
        body.confirm !== true
      )
        return send(409, {
          error: 'Review expired or unavailable. Start again.',
        });
      pending.delete(body.ticket);
      return send(201, await ports.writeBranch(repo, item));
    }
    return send(404, { error: 'Unknown export operation.' });
  } catch {
    return send(400, {
      error: 'Local export failed. Verify the repository and files.',
    });
  }
}
