// Standalone test, keeps the real app and local storage untouched.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const { outputFiles } = await build({
  stdin: {
    contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import './play/panel.css'
 import {Board} from './play/studio/Board.jsx'
 import {boardText,addBoardNote,readBoard} from './play/studio/board.js'
 const root=createRoot(document.getElementById('ui'))
 window.mount=name=>root.render(<Board employee={name} onClose={()=>root.render(null)}/>)
 Object.assign(window,{boardText,addBoardNote,readBoard})
 window.mount('daisy')
`,
    loader: 'jsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  outdir: 'unused',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
try {
  for (const [width, height] of [
    [1100, 730],
    [375, 760],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 600,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('http://board.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta name="viewport" content="width=device-width"><div id="ui"></div>',
      }),
    );
    await page.goto('http://board.test/');
    for (const f of outputFiles)
      if (f.path.endsWith('.css')) await page.addStyleTag({ content: f.text });
    for (const f of outputFiles)
      if (f.path.endsWith('.js')) await page.addScriptTag({ content: f.text });
    page.setDefaultTimeout(2500);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const click = async (name) =>
      width < 600 ? button(name).tap() : button(name).click();
    const count = () => page.evaluate(() => readBoard('daisy').items.length);
    const text = () => page.evaluate(() => boardText('daisy'));
    await click('Create first note');
    await page.locator('textarea').fill('A project note');
    assert.equal(await text(), 'A project note');
    await click('Move');
    const drag = async (x1, y1, x2, y2) => {
      await page.mouse.move(x1, y1);
      await page.mouse.down();
      await page.mouse.move(x2, y2, { steps: 8 });
      await page.mouse.up();
    };
    const grip = await page.locator('.wb-grab').boundingBox();
    await drag(grip.x + 30, grip.y + 15, grip.x + 40, grip.y + 45);
    assert.equal(await page.evaluate(() => readBoard('daisy').items[0].y), -48);
    for (const name of ['Pen', 'Arrow', 'Rectangle']) {
      await click(name);
      await drag(45, 200, width - 75, 260);
    }
    assert.equal(await count(), 4);
    await click('Eraser');
    await page.mouse.click(70, 200);
    assert.equal(await count(), 3);
    await click('Undo');
    assert.equal(await count(), 4);
    await click('Redo');
    assert.equal(await count(), 3);
    await click('Zoom in');
    assert.equal(await page.evaluate(() => readBoard('daisy').view.k), 1.25);
    await click('Fit board');
    await click('Board options');
    const download = page.waitForEvent('download');
    await click('Export JSON');
    const backup = await download;
    assert.equal(backup.suggestedFilename(), 'daisy-board.json');
    await click('Board options');
    await click('Clear board');
    await click('Confirm clear');
    assert.equal(await count(), 0);
    await page.locator('input[type=file]').setInputFiles(await backup.path());
    await page.waitForFunction(() => readBoard('daisy').items.length === 3);
    await page.evaluate(() => mount('donna'));
    await page.getByText('Donna’s whiteboard').waitFor();
    assert.equal(await page.locator('textarea').count(), 0);
    await page.evaluate(() => addBoardNote('donna', 'from the office'));
    await page.locator('textarea').waitFor();
    assert.equal(
      await page.locator('textarea').inputValue(),
      'from the office',
    );
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
    console.log(width, 'board pass');
    await page.close();
  }
} finally {
  await browser.close();
}
