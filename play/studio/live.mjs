import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = process.env.URL;
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({
  viewport: { width: 1370, height: 880 },
  acceptDownloads: true,
});
const button = (name) =>
  page.getByRole('button', { name, exact: true }).first();
const shot = (name) =>
  page.screenshot({ path: '.sites-runtime/' + name + '.png' });
page.on('pageerror', (e) => console.log(e.message));
page.setDefaultTimeout(14000);
try {
  await mkdir('.sites-runtime', { recursive: true });
  await page.goto(base);
  await button('Start a panel').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot('v3');
  await button('Start a panel').click();
  await page
    .getByLabel('Team brief')
    .fill(
      'Write two short bullets for releasing an app. Include testing and rollback. Keep the entire answer under 35 words.',
    );
  await shot('brief3');
  if (process.env.DEVICE)
    await page.getByLabel('AI engine').selectOption('device');
  else
    await page.waitForFunction(
      () => document.querySelector('.ds-model select').value === 'local',
    );
  await button('Run panel').click();
  await page
    .locator('[role=timer],.ds-body [role=alert]')
    .first()
    .waitFor({ timeout: 180000 });
  await shot('turn3');
  await page
    .locator('.ds-body pre,.ds-body [role=alert]')
    .first()
    .waitFor({ timeout: 385000 });
  await shot('delivery3');
  if (!(await page.locator('.ds-body pre').count()))
    throw Error('Panel failed');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button('Download').click(),
  ]);
  const text = await readFile(await file.path(), 'utf8');
  console.log(text);
  assert.equal(await page.locator('.ds-body details').count(), 3);
  assert.equal(text, await page.locator('.ds-body pre').first().textContent());
  await button('Pin to Donna’s board').click();
  await page.locator('dialog[open]').nth(1).waitFor();
  await shot('board3');
  await page.reload();
  await button('Start a panel').click();
  await button('History').click();
  await page.locator('.ds-record button').first().click();
  assert.equal(text, await page.locator('.ds-body pre').first().textContent());
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Brief').click();
  await shot('phone3');
  console.log('Pass', text.length);
} catch (e) {
  console.log(
    (
      await page
        .locator('.ds-body')
        .innerText()
        .catch(() => '')
    ).slice(-550),
  );
  throw e;
} finally {
  await browser.close();
}
