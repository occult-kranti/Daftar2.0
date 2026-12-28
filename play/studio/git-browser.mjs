import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const suite = await build({
  stdin: {
    contents: `
    import React from 'react'
    import {createRoot} from 'react-dom/client'
    import {Publish} from './Publish.jsx'
    createRoot(document.body).render(<Publish files={[{path:'memo.txt',content:'Synthetic hello'}]} />)
  `,
    loader: 'jsx',
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  write: false,
  outdir: 'unused',
  bundle: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 700 } });
  page.setDefaultTimeout(5000);
  const writes = [];
  const requests = [];
  const token = 'github_pat_' + 'T'.repeat(70);
  const sha = 'a'.repeat(40);
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    requests.push([method, url.href]);
    if (url.href === 'https://studio.test/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body></body>',
      });
    if (url.origin !== 'https://api.github.com') return route.abort();
    const headers = {
      'access-control-allow-origin': 'https://studio.test',
      'access-control-allow-headers': 'authorization, content-type, accept',
      'access-control-allow-methods': 'POST, GET',
    };
    if (method === 'OPTIONS') return route.fulfill({ headers, status: 204 });
    assert.equal(req.headers().authorization, 'Bearer ' + token);
    assert.ok(!req.postData()?.includes(token));
    if (method === 'POST') writes.push(url.pathname);
    const json = url.pathname.endsWith('/repo')
      ? {
          id: 3,
          full_name: 'test/repo',
          private: false,
          default_branch: 'main',
        }
      : url.pathname.endsWith('/refs')
        ? { ref: req.postDataJSON().ref, object: { sha } }
        : { sha, commit: { tree: { sha } } };
    return route.fulfill({ headers, json });
  });
  await page.goto('https://studio.test/');
  for (const file of suite.outputFiles) {
    if (file.path.endsWith('.js'))
      await page.addScriptTag({ content: file.text });
    else await page.addStyleTag({ content: file.text });
  }
  await page.getByText('Export to Git', { exact: true }).click();
  await page.getByLabel('Repository', { exact: true }).fill('test/repo');
  await page.getByLabel('Fine-grained GitHub token').fill(token);
  await page.getByText('Review destination').click();
  await page.getByText('test/repo · Public').waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector('dialog').scrollWidth <=
        document.querySelector('dialog').clientWidth,
    ),
    true,
  );
  assert.equal(await page.getByText('Create branch').isDisabled(), true);
  assert.equal(writes.length, 0);
  await page.getByRole('checkbox').check();
  await page.getByText('Create branch').click();
  await page.getByText('Branch created').waitFor();
  assert.equal(writes.length, 3);
  assert.equal(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
    0,
  );
  assert.equal(
    requests.some(([, url]) => url.includes(token)),
    false,
  );
  assert.equal(
    await page
      .locator('body')
      .innerText()
      .then((text) => text.includes(token)),
    false,
  );
  console.log(
    'Mobile GitHub review passed. All requests intercepted. Three mock writes after confirmation.',
  );
} finally {
  await browser.close();
}
