import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1376, height: 850 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => {
    console.error(e);
    errors.push(e);
  });
  const btn = (name) =>
    p.getByRole('button', { name, exact: true }).first().click();
  const contains = (text) =>
    p.getByText(text, { exact: false }).first().waitFor();
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 3032) + '/?canvas');
  await p.locator('.person').first().click();
  await btn('Skills');
  await contains('Reproduce before editing');
  await btn('Mood');
  await contains('Workload estimate');
  await btn('Tasks');
  console.log('Profiles, skills, workload passed');
  if (process.env.LIVE_PLAN) {
    await p
      .getByLabel('Assignment')
      .fill(
        'Fix restart so a second run preserves the last checkpoint in the bundled save fixture.',
      );
    const [response] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith('/api/work/plan'), {
        timeout: 80000,
      }),
      btn('Plan with local AI'),
      p
        .locator('.name[data-state=working]')
        .first()
        .waitFor({ timeout: 18000 }),
    ]);
    const body = await response.json();
    assert.equal(body.plan?.family, 'restart', JSON.stringify(body));
    await contains('Suggested by');
    console.log('Live CPU plan', body.plan.model);
    await p.screenshot({ path: '.sites-runtime/plan.png' });
    await p.getByText("Built-in checks").click()
  } else await btn('Repair the restart checkpoint');
  await btn('Draft order');
  await btn('Approve & run');
  await contains('Missing checkpoint save');
  await btn('Decision meeting');
  await contains('Meeting notes');
  console.log('Draft, approve, blocked and meeting passed');
  await p.screenshot({
    path: process.env.BLOCKED || '.sites-runtime/blocked.png',
  });
  await btn('Zoom out');
  await btn('Zoom out');
  await btn('Zoom out');
  await contains('50%');
  const stop = p.locator('.name[data-state=blocked]').first();
  await stop.waitFor();
  const box = await stop.boundingBox();
  assert.ok(box.height >= 16 && box.width >= 16);
  assert.equal(
    await stop.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    }),
    true,
  );
  await p.screenshot({ path: '.sites-runtime/half.png' });
  await btn('Fit floor');
  await btn('Use checkpoint save');
  await btn('Approve & run');
  await btn('Verify artifact');
  await btn('Accept work');
  await btn('Release locally');
  await contains('Released to the local shelf');
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    btn('Download artifact'),
  ]);
  const artifact = JSON.parse(
    await (await import('node:fs/promises')).readFile(await file.path()),
  );
  if (process.env.DAFTAR_GIT_REPAIR)
    assert.match(artifact.patch, /save.checkpoint/);
  assert.equal(artifact.after.checkpoint, 7);
  assert.ok(artifact.manifest.checks.every((c) => c.pass));
  await btn('Skills');
  await contains('restart preflight');
  console.log('Verified local release, artifact and skill');
  if (process.env.DAFTAR_CLASSIC) {
    await btn('Team');
    await p.getByText('Open classic office', { exact: false }).click();
    await p.locator('.play-switch').waitFor();
    await p.getByText('Office floor', { exact: true }).first().waitFor();
    await p.locator('.play-switch').click();
    await contains('Office team');
    console.log('Classic office navigation passed');
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
