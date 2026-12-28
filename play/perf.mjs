import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
    ...(process.env.UNCAPPED === '1'
      ? ['--disable-frame-rate-limit', '--disable-gpu-vsync']
      : []),
  ],
});
try {
  for (const query of process.argv.slice(2)) {
    const page = await browser.newPage({
      viewport: {
        width: +process.env.W || 1280,
        height: +process.env.H || 720,
      },
      deviceScaleFactor: +process.env.DPR || 1,
    });
    page.on('pageerror', (e) => console.log(e.message));
    await page.goto(
      'http://127.0.0.1:' + (process.env.PORT || 3033) + '/?' + query,
    );
    await page.waitForFunction(() => window.ready, null, { timeout: 10000 });
    await page.waitForTimeout(+process.env.WARM || 1000);
    const data = await page.evaluate(async (ms) => {
      const times = [],
        start = performance.now();
      let prev = await new Promise(requestAnimationFrame);
      do {
        const now = await new Promise(requestAnimationFrame);
        times.push(now - prev);
        prev = now;
      } while (performance.now() - start < ms);
      const elapsed = times.reduce((a, b) => a + b);
      return {
        adapter: window.metrics.adapter,
        draws: window.metrics.draws,
        frames: times.length,
        fps: +((1000 * times.length) / elapsed).toFixed(2),
        p95: +times
          .sort((a, b) => a - b)
          [Math.ceil(0.95 * times.length) - 1].toFixed(2),
        over20: times.filter((t) => t > 20).length,
      };
    }, +process.env.DURATION || 3000);
    console.log(
      JSON.stringify({
        query,
        uncapped: process.env.UNCAPPED === '1',
        ...data,
      }),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
