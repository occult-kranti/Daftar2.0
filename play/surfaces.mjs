import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(8500);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e);
    console.log(e.message);
  });
  const btn = (name) =>
    p.getByRole('button', { name, exact: true }).first().click();
  await p.goto('http://127.0.0.1:' + process.env.PORT + '/');
  await p.getByText('online', { exact: true }).waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: '.sites-runtime/studio.png' });
  await btn('Field guide');
  await p.getByText('First shift', { exact: true }).waitFor();
  await btn('Go to Daisy');
  await p.locator('textarea').fill('セーブデータが必要です');
  await p.evaluate(() => document.fonts.ready);
  assert.ok(
    await p.evaluate(() =>
      document.fonts.check('16px "Noto Sans JP Variable"', 'セーブ'),
    ),
  );
  await btn('Back');
  await btn('Enable sound');
  await btn('Mute');
  const pos = async () => p.locator('.you').boundingBox();
  const initial = await pos();
  await p.keyboard.press('d');
  await p.waitForTimeout(420);
  assert.ok((await pos()).x > initial.x);
  await btn('Build');
  await btn('glass');
  const r = await p.locator('#map').boundingBox();
  await p.mouse.click(r.x + r.width / 2 + 84, r.y + r.height / 2 + 10);
  await p.getByText('Floor saved', { exact: false }).waitFor();
  async function readFloor() {
    const [file] = await Promise.all([p.waitForEvent('download'), btn('Save')]);
    return JSON.parse(await readFile(await file.path()));
  }
  const floor = await readFloor();
  assert.equal(floor.tiles[0].type, 'glass');
  await btn('Undo');
  assert.equal((await readFloor()).tiles.length, 0);
  const chooser = p.waitForEvent('filechooser');
  await btn('Load');
  await (
    await chooser
  ).setFiles({
    name: 'floor.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(floor)),
  });
  await p.waitForTimeout(350);
  await p.reload();
  await p.getByText('online', { exact: true }).waitFor();
  await btn('Build');
  assert.deepEqual(await readFloor(), floor);
  await btn('Done');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: '.sites-runtime/mobile.png' });
  await p.locator('.person').first().click();
  await p.waitForTimeout(200);
  const badge = await p.locator('.name').first().boundingBox();
  assert.ok(badge.x > 0 && badge.x + badge.width <= 390);
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  await p.keyboard.press('Escape');
  await p.getByText('Office team').waitFor();
  assert.equal(errors.length, 0);
  console.log(
    'Guide, audio, Japanese font, movement, build, undo, export/import, reload and mobile passed',
  );
} finally {
  await browser.close();
}
