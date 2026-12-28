// All three tracked files are trusted, bundled fixtures. No task text or
// caller-supplied source, path, argument, environment or code enters the repo.
import childProcess from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const baseline = `export function restart(save) {
  return { checkpoint: 0, lives: 3 }
}
`;
const fixed = baseline.replace('checkpoint: 0', 'checkpoint: save.checkpoint');
const fixture = '{"checkpoint":7,"lives":0}\n';
const checks = `import {readFileSync} from 'node:fs'
import {restart} from './restart.mjs'
const save = Object.freeze(JSON.parse(readFileSync('save.json','utf8')))
const result = restart(save)
const alternate = Object.freeze({checkpoint:12,lives:0})
console.log(JSON.stringify([
  result.checkpoint===save.checkpoint,
  restart(restart(alternate)).checkpoint===12,
  result.lives===3,
  restart({checkpoint:0,lives:0}).checkpoint===0,
  save.checkpoint===7 && save.lives===0
]))
`;
const labels = [
  'Checkpoint 7',
  'Second restart at 12',
  'Fresh lives',
  'New game',
  'Input unchanged',
];

export function gitRepair() {
  const root = mkdtempSync(join(resolve(tmpdir()), 'daftar-repair-'));
  const repo = join(root, 'source'),
    tree = join(root, 'review');
  try {
    mkdirSync(repo, { mode: 0o700 });
    // No inherited GIT_DIR, SSH settings, Git filters, NODE_OPTIONS or PATH.
    const env = {
      HOME: root,
      PATH: '/usr/local/bin:/usr/bin:/bin',
      LC_ALL: 'C',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CEILING_DIRECTORIES: root,
      GIT_TERMINAL_PROMPT: '0',
    };
    const deadline = performance.now() + 5000;
    function run(cwd, file, args) {
      const timeout = Math.min(1500, Math.floor(deadline - performance.now()));
      if (timeout < 1) throw Error('Repair time limit reached');
      try {
        return childProcess.execFileSync(file, args, {
          cwd,
          env,
          encoding: 'utf8',
          timeout,
          maxBuffer: 16384,
          killSignal: 'SIGKILL',
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: false,
        });
      } catch (error) {
        if (error.code === 'ETIMEDOUT')
          throw Error('Repair time limit reached');
        if (error.code === 'ENOENT')
          throw Error('Required repair executable unavailable');
        throw Error('Trusted repair subprocess failed');
      }
    }
    const git = (cwd, ...args) =>
      run(cwd, 'git', [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'gc.auto=0',
        '-c',
        'user.name=Daftar fixture',
        '-c',
        'user.email=fixture@daftar.invalid',
        ...args,
      ]);
    git(repo, 'init', '--quiet', '--template=', '--initial-branch=main');
    for (const [name, body] of [
      ['restart.mjs', baseline],
      ['save.json', fixture],
      ['check.mjs', checks],
    ]) {
      writeFileSync(join(repo, name), body, { mode: 0o600, flag: 'wx' });
    }
    git(repo, 'add', '--', 'restart.mjs', 'save.json', 'check.mjs');
    git(repo, 'commit', '--quiet', '-m', 'Checkpoint loss reproducer');
    git(repo, 'worktree', 'add', '--quiet', '--detach', tree, 'HEAD');
    const read = (name) => readFileSync(join(tree, name), 'utf8');
    function verify(source, expected) {
      if (
        read('restart.mjs') !== source ||
        read('save.json') !== fixture ||
        read('check.mjs') !== checks
      )
        throw Error('Unexpected repair input');
      const result = run(tree, process.execPath, [
        '--permission',
        '--allow-fs-read=.',
        '--disallow-code-generation-from-strings',
        '--max-old-space-size=32',
        'check.mjs',
      ]);
      if (result.trim() !== JSON.stringify(expected))
        throw Error('Unexpected repair check results');
      return JSON.parse(result);
    }
    const before = verify(baseline, [false, false, true, true, true]);
    writeFileSync(join(tree, 'restart.mjs'), fixed);
    const after = verify(fixed, [true, true, true, true, true]);
    git(tree, 'diff', '--check', 'HEAD');
    const patch = git(
      tree,
      'diff',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      'HEAD',
      '--',
      'restart.mjs',
    );
    if (
      git(tree, 'status', '--porcelain') !== ' M restart.mjs\n' ||
      !patch.endsWith(
        '@@ -1,3 +1,3 @@\n export function restart(save) {\n-  return { checkpoint: 0, lives: 3 }\n+  return { checkpoint: save.checkpoint, lives: 3 }\n }\n',
      ) ||
      readFileSync(join(repo, 'restart.mjs'), 'utf8') !== baseline
    )
      throw Error('Unexpected repair patch');
    const verdict = (ok) => (ok ? 'PASS' : 'FAIL');
    return {
      patch,
      tests: labels
        .map(
          (label, i) =>
            label + ': ' + verdict(before[i]) + ' → ' + verdict(after[i]),
        )
        .join('\n'),
    };
  } finally {
    // The detached worktree and its registration are both beneath root.
    rmSync(root, { recursive: true, force: true, maxRetries: 2 });
  }
}
