import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  const a = await browser.newPage(),
    b = await browser.newPage();
  const origin = 'http://127.0.0.1:' + (process.env.PORT || 3033);
  for (const [page, q] of [
    [a, ''],
    [b, '&viewer=1'],
  ]) {
    page.setDefaultTimeout(7000);
    await page.goto(origin + '/?canvas' + q);
    await page.getByText('online', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Notes', exact: true }).click();
  }
  assert.ok(
    await b.getByRole('button', { name: 'Build', exact: true }).isDisabled(),
  );
  const text = 'Check fixture ' + Date.now();
  await a.getByLabel('Floor note').fill(text);
  await a.getByText('Post note').click();
  await b.getByText(text).waitFor();
  await a.mouse.move(400, 270);
  await b.locator('.peer').first().waitFor();
  console.log('Viewer role, live note and cursor verified');
} finally {
  await browser.close();
}
