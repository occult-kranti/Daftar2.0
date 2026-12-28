import { destination, snapshot } from './git-files.mjs';

function validate(value) {
  if (!value)
    throw Error(
      'GitHub returned unexpected repository data. Check the destination.',
    );
}
function sha(value) {
  validate(typeof value === 'string' && /^[a-f0-9]{40}$/.test(value));
  return value;
}

export async function reviewGitHub(files, repo, token) {
  const data = snapshot(files);
  if (
    repo.includes('github_pat_') ||
    !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,99}$/.test(
      repo,
    )
  )
    throw Error('Enter owner/repository without a URL.');
  if (!/^github_pat_[a-zA-Z0-9_]{40,180}$/.test(token))
    throw Error('Use a fine-grained personal access token for one repository.');
  const root = 'https://api.github.com/repos/' + repo;
  async function api(route, body) {
    let response;
    try {
      response = await fetch(root + route, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw Error('GitHub did not respond. Check the branch before retrying.');
    }
    if (!response.ok)
      throw Error(
        'GitHub request failed (' +
          response.status +
          '). Check repository access, existing commits and branch rules.',
      );
    try {
      return await response.json();
    } catch {
      throw Error('Invalid GitHub response. Check the branch before retrying.');
    }
  }
  async function readRepo() {
    const info = await api('');
    validate(
      info.full_name?.toLowerCase() === repo.toLowerCase() &&
        Number.isSafeInteger(info.id) &&
        typeof info.private === 'boolean' &&
        !info.archived &&
        info.permissions?.push !== false &&
        typeof info.default_branch === 'string' &&
        info.default_branch.length > 0 &&
        !['.', '..'].includes(info.default_branch),
    );
    return info;
  }
  const info = await readRepo();
  const commit = await api(
    '/commits/' + encodeURIComponent(info.default_branch),
  );
  const base = sha(commit.sha),
    baseTree = sha(commit.commit?.tree?.sha);
  const { branch, folder } = destination();
  const expires = Date.now() + 180000;
  let used = false;
  async function publish() {
    if (used || Date.now() >= expires)
      throw Error('Review expired. Start again.');
    used = true;
    try {
      const latest = await readRepo();
      validate(
        info.id === latest.id &&
          info.private === latest.private &&
          info.default_branch === latest.default_branch,
      );
      const tree = await api('/git/trees', {
        base_tree: baseTree,
        tree: data.files.map((file) => ({
          path: folder + '/' + file.path,
          mode: '100644',
          type: 'blob',
          content: file.content,
        })),
      });
      const created = await api('/git/commits', {
        message: 'Add reviewed Daftar export',
        tree: sha(tree.sha),
        parents: [base],
      });
      const id = sha(created.sha);
      const ref = 'refs/heads/' + branch;
      const result = await api('/git/refs', { ref, sha: id });
      validate(result.ref === ref && result.object?.sha === id);
      return {
        branch,
        commit: id,
        url: 'https://github.com/' + repo + '/tree/' + branch + '/' + folder,
      };
    } finally {
      token = '';
    }
  }
  return Object.freeze({
    ...data,
    repo,
    folder,
    branch,
    base,
    visibility: info.private ? 'Private' : 'Public',
    expires,
    publish,
    forget() {
      used = true;
      token = '';
    },
  });
}
