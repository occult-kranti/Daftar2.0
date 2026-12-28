// A single indexed query for the selected project's visible missions.
// The step ceiling comes from the status snapshot, so a concurrent new
// handoff cannot appear before its task's progress catches up.
import { rows, stepAt } from './queue.mjs';
import { safeResult } from './context.mjs';

function parse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function summary(text, scope) {
  if (!safeResult(text, scope)) return 'Content withheld';
  const lead = text
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
    .trim()
    .replace(/^[-#* >]+/, '');
  if (!lead) return '';
  const sentence = lead.match(/^.{1,104}?[.!?](?:\s|$)/u)?.[0]?.trim();
  return (
    sentence ||
    (lead.length > 104
      ? lead.slice(0, 103).replace(/[\uD800-\uDBFF]$/, '') + '…'
      : lead)
  );
}

const sha = (s) => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
function gitInfo(job, row, scope) {
  const allow = (part) =>
    typeof part === 'string' &&
    part.length <= 240 &&
    /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) &&
    !part.includes('..') &&
    !/(?:github_pat_|gh[pousr]_|sk-[A-Za-z0-9_-]{8})/i.test(part) &&
    ![
      scope.OPENAI_API_KEY,
      scope.ANTHROPIC_API_KEY,
      scope.DAFTAR_GITHUB_TOKEN,
    ].some((k) => k && part.includes(k));
  const repoOK = (repo) =>
    typeof repo === 'string' &&
    repo.split('/').length === 2 &&
    repo.split('/').every(allow);
  const branchOK = (b) =>
    typeof b === 'string' && b.length <= 240 && b.split('/').every(allow);
  const receipt = parse(job.receipt);
  if (
    receipt?.source === 'external' &&
    job.state === 'done' &&
    sha(receipt.sha)
  ) {
    const parts =
      /^https:\/\/github\.com\/([^/]+\/[^/]+)\/tree\/(donna\/[^/]+)$/.exec(
        receipt.url,
      );
    if (parts && repoOK(parts[1]) && branchOK(parts[2]))
      return {
        repo: parts[1],
        branch: parts[2],
        commit: receipt.sha,
        url: receipt.url,
        status: 'delivered',
        base: '',
      };
    return null;
  }
  if (repoOK(row.repo) && branchOK(row.base)) {
    const id = job.id.toLowerCase(),
      branch = 'daftar/run-' + id;
    if (!branchOK(branch)) return null;
    const url =
      'https://github.com/' + row.repo + '/tree/' + branch + '/daftar-' + id;
    if (
      job.state === 'done' &&
      receipt?.branch === branch &&
      receipt.url === url &&
      sha(receipt.commit)
    )
      return {
        repo: row.repo,
        branch,
        commit: receipt.commit,
        url,
        status: 'delivered',
        base: row.base,
      };
    if (job.state !== 'done')
      return {
        repo: row.repo,
        branch,
        commit: '',
        url: '',
        status: 'planned',
        base: row.base,
      };
  }
  if (repoOK(row.sourceRepo) && branchOK(row.sourceBranch) && sha(row.head))
    return {
      repo: row.sourceRepo,
      branch: row.sourceBranch,
      commit: row.head,
      url: 'https://github.com/' + row.sourceRepo + '/commit/' + row.head,
      status: 'context',
      base: '',
    };
  return null;
}

export async function canvasActivity(db, owner, project, jobs, scope = {}) {
  const selected = jobs.filter((job) => job.project === project);
  if (!selected.length) return;
  const detail = await rows(
    db,
    `
    SELECT m.id,
      json_extract(m.spec,'$.target.repo') repo,json_extract(m.spec,'$.target.base') base,
      json_extract(m.spec,'$.gitSnapshot.repo') sourceRepo,
      json_extract(m.spec,'$.gitSnapshot.branch') sourceBranch,
      json_extract(m.spec,'$.gitSnapshot.commits[0].sha') head,
      (SELECT json_group_array(json_object(
         'step',step+1,'employee',employee,'provider',provider,'phase',phase,
         'round',round,'duration',duration,'lead',substr(text,1,640)))
       FROM (SELECT step,employee,provider,phase,round,duration,text FROM handoffs
          WHERE mission=m.id AND step<json_extract(card.value,'$[1]')
          ORDER BY step DESC LIMIT 3)) trail
    FROM json_each(?) card CROSS JOIN missions m ON m.id=json_extract(card.value,'$[0]')
    JOIN projects p ON p.id=m.project JOIN companies c ON c.id=p.company
    WHERE m.project=? AND c.owner=?`,
    JSON.stringify(selected.map((j) => [j.id, j.cursor])),
    project,
    owner,
  );
  const byId = new Map(detail.map((r) => [r.id, r]));
  for (const job of selected) {
    const row = byId.get(job.id);
    if (!row) continue;
    const agents = parse(job.agents);
    const pending =
      job.cursor < job.total &&
      Array.isArray(agents) &&
      job.rounds > 0 &&
      ['running', 'queued', 'waiting', 'blocked'].includes(job.state);
    const current = pending
      ? { ...stepAt({ ...job, agents }, job.cursor), step: job.cursor + 1 }
      : null;
    const handoffs = JSON.parse(row.trail).map(({ lead, ...h }) => ({
      ...h,
      summary: summary(lead, scope),
    }));
    job.activity = { current, handoffs };
    job.git = gitInfo(job, row, scope);
    // Keep the legacy field for valid deliveries, without forwarding
    // arbitrary receipt payloads, metadata or client-supplied links.
    job.receipt =
      job.git?.status === 'delivered'
        ? JSON.stringify(
            parse(job.receipt)?.source === 'external'
              ? { source: 'external', sha: job.git.commit, url: job.git.url }
              : {
                  branch: job.git.branch,
                  commit: job.git.commit,
                  url: job.git.url,
                },
          )
        : null;
  }
}
