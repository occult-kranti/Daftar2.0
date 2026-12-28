import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: +process.env.W || 1376, height: +process.env.H || 850 },
  });
  const errors = [];
  page.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 150));
  });
  await page.goto(
    'http://127.0.0.1:' +
      (process.env.PORT || 3031) +
      '/' +
      (process.argv[2] || ''),
  );
  await page.waitForFunction(() => window.ready, null, { timeout: 12000 });
  await page.waitForTimeout(+process.env.WAIT || 500);
  await page.screenshot({
    path: process.env.SHOT || 'daftar-check.png',
  });
  console.log(await page.evaluate(() => window.metrics || 'ready'));
  if (errors.length) throw errors[0];
} finally {
  await browser.close();
}
