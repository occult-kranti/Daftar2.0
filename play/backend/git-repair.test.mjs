import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { gitRepair } from './git-repair.mjs';

function isolated(t, intercept) {
  const temp = mkdtempSync(join(process.cwd(), '.repair-test-'));
  const env = {
    TMPDIR: temp,
    GIT_DIR: join(temp, 'outside'),
    NODE_OPTIONS: '--invalid-inherited-option',
  };
  for (const [key, value] of Object.entries(env)) {
    const saved = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    });
  }
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const original = childProcess.execFileSync;
  t.mock.method(childProcess, 'execFileSync', (file, args, options) => {
    assert.ok(options.cwd.startsWith(temp + '/daftar-repair-'));
    assert.ok(options.timeout > 0 && options.timeout <= 1500);
    assert.equal(options.shell, false);
    assert.equal(options.maxBuffer, 16384);
    assert.equal(options.env.GIT_DIR, undefined);
    assert.equal(options.env.NODE_OPTIONS, undefined);
    return intercept?.(file, args, options) ?? original(file, args, options);
  });
  return () => assert.deepEqual(readdirSync(temp), []);
}
test('private detached worktree produces one reviewed diff and real check outcomes', (t) => {
  let runs = 0;
  const empty = isolated(t, (file, args, { cwd }) => {
    if (file !== process.execPath) return;
    assert.equal(statSync(join(cwd, '..')).mode & 0o077, 0);
    assert.match(
      readFileSync(join(cwd, '.git'), 'utf8'),
      /source\/.git\/worktrees\/review/,
    );
    assert.ok(args.includes('--permission'));
    runs++;
  });
  const { patch, tests } = gitRepair();
  assert.equal(runs, 2);
  assert.match(patch, /^diff --git a\/restart.mjs b\/restart.mjs/);
  assert.match(patch, /\+  return \{ checkpoint: save.checkpoint, lives: 3 \}/);
  assert.equal(tests.match(/FAIL → PASS/g).length, 2);
  assert.equal(tests.match(/PASS → PASS/g).length, 3);
  empty();
});
for (const [code, expected] of [
  ['ENOENT', /unavailable/],
  ['ETIMEDOUT', /time limit/],
  ['EACCES', /subprocess failed/],
]) {
  test('cleanup and safe error on ' + code, (t) => {
    const empty = isolated(t, () => {
      throw Object.assign(Error('private details'), { code });
    });
    assert.throws(gitRepair, expected);
    empty();
  });
}
test('do not accept a changed check file', (t) => {
  let ran = 0;
  const empty = isolated(t, (file, args, { cwd }) => {
    if (file === process.execPath) {
      ran++;
      writeFileSync(join(cwd, 'check.mjs'), '// replacement');
      return '[false,false,true,true,true]';
    }
  });
  assert.throws(gitRepair, /Unexpected repair input/);
  assert.equal(ran, 1);
  empty();
});
test('reject an unverifiable patch even with matching test outcomes', (t) => {
  const empty = isolated(t, (_, args) => {
    if (args.includes('--no-ext-diff')) return 'wrong diff';
  });
  assert.throws(gitRepair, /Unexpected repair patch/);
  empty();
});
