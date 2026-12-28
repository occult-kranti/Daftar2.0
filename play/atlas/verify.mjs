import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
export async function verify(browser, origin, setIdentity, attach) {
  const screens = process.env.SHOTS;
  if (screens) await mkdir(screens, { recursive: true });
  for (const [id, width, height] of [
    ['boss', 1440, 900],
    ['', 390, 844],
    ['boss', 375, 812],
    ['bob', 1024, 768],
    ['', 320, 619],
  ]) {
    setIdentity(id);
    const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: width < 600,
      }),
      failures = [];
    p.on('pageerror', (e) => {
      console.log('Page exception', e.message.slice(0, 140));
      failures.push(e.message);
    });
    p.setDefaultTimeout(5500);
    const root = origin + '/?theme=atlas';
    if (attach) await attach(p);
    const shot = async (name) => {
      if (screens) await p.waitForTimeout(160);
      if (screens)
        await p.screenshot({
          path: screens + '/atlas-' + width + '-' + name + '.jpg',
          quality: 88,
        });
    };
    const button = (name) => p.getByRole('button', { name, exact: true });
    const wait = async () => {
      await p.locator('.ac-world[style]').waitFor({ state: 'attached' });
      await p.evaluate(() => document.fonts.ready);
      await p
        .getByRole('button', { name: 'Note', exact: true, disabled: false })
        .waitFor();
    };
    const overflow = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('.ac-bar,.dd-main,.dd-room,.ds-body')]
          .filter(
            (el) =>
              el.clientWidth &&
              (el.getBoundingClientRect().left < -0.5 ||
                el.getBoundingClientRect().right > innerWidth + 0.5 ||
                el.scrollWidth > el.clientWidth + 2),
          )
          .map((el) => el.className),
      );
    await p.goto(root);
    await wait();
    await p.locator('.ac-guide,.ac-task').first().waitFor();
    assert.equal(
      await p.locator('.bp-player, .bp-world, img.floor, .at-rail').count(),
      0,
    );
    await shot('empty');
    assert.deepEqual(await overflow(), []);
    const world = p.locator('.ac-world');
    if (width === 1440) {
      const before = await world.getAttribute('style');
      await p.mouse.move(320, 300);
      await p.mouse.down();
      await p.mouse.move(400, 380, { steps: 4 });
      await p.mouse.up();
      assert.notEqual(await world.getAttribute('style'), before);
      await button('Zoom in').click();
      assert.equal(await button('Reset zoom').innerText(), '125%');
      await button('Fit canvas').click();
      await p.mouse.dblclick(320, 306);
    } else if (width < 600) await button('Note').tap();
    else await button('Note').click();
    const content = 'Review the release checklist ' + width;
    const text = p.getByLabel('Note text', { exact: true });
    await text.fill(content);
    await button('Save').click();
    const note = p.locator('.ac-note').first();
    await note.waitFor();
    await p.waitForTimeout(160);
    const start = await note.boundingBox();
    const from = await note.getAttribute('style');
    await p.mouse.move(start.x + 110, start.y + 52);
    await p.mouse.down();
    await p.mouse.move(start.x + 120, start.y + 114, { steps: 6 });
    await p.mouse.up();
    await p.waitForFunction(() => !document.querySelector('.ac-note').disabled);
    assert.notEqual(await note.getAttribute('style'), from);
    const moved = await note.getAttribute('style');
    assert.equal(await p.locator('.ac-editor').count(), 0);
    await p.reload();
    await wait();
    await note.waitFor();
    assert.equal(await note.getAttribute('style'), moved);
    await note.click();
    assert.equal(await text.inputValue(), content);
    await button('Use as task').click();
    await p
      .getByLabel('Task brief', { exact: true })
      .waitFor();
    assert.equal(
      await p
        .getByLabel('Task brief', { exact: true })
        .inputValue(),
      content,
    );
    assert.equal(await p.locator('dialog[open]').count(),0);
    await shot('dispatch');
    await button('Cancel').click();
    if (id && width === 1440) {
      await button('New task').click();await button('Advanced').click();
      await p.getByLabel('Execution', { exact: true }).selectOption('report');
      await button('Queue report').click();
      await p.getByRole('heading', { name: 'Project status report' }).waitFor();
      await button('Back to canvas').click();
      await p.reload();
      await wait();
      const run = p.locator('.ac-task').first();
      await run.waitFor();
      await p.getByText('Open result', { exact: true }).waitFor();
      await button('Fit canvas').click();
      await shot('work');
      await button('Open result').click();
      await p.locator('.ac-result-text > pre').waitFor();
      await button('Collapse').click();await button('Fit canvas').click();
      await button('New task').click();await button('Advanced').click();
      await p.getByLabel('Execution', { exact: true }).selectOption('openai');
      await button('Back to canvas').click();
    }
    if (!id) {
      await p.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const r = indexedDB.open('daftar-studio', 1);
          r.onsuccess = () => resolve(r.result);
          r.onerror = reject;
        });
        await new Promise((resolve, reject) => {
          const t = db.transaction('runs', 'readwrite');
          for (const project of [null, 'another-project']) {
            t.objectStore('runs').put({
              id: 'saved-' + project,
              project,
              status: 'Delivered',
              time: Date.now(),
              brief: 'Draft the launch email',
              events: [],
              format: 'md',
              agents: [],
              phases: 1,
              rounds: 1,
              total: 1,
              text: 'Saved example for the canvas test.',
            });
          }
          t.oncomplete = resolve;
          t.onerror = reject;
        });
        db.close();
      });
      await p.reload();
      await wait();
      const card = p.locator('.ac-task');
      await card.first().waitFor();
      assert.equal(await card.count(), 1);
      await button('Fit canvas').click();
      await shot('work');
      const rect = await card.boundingBox();
      assert.ok(rect.width > 210, 'Readable portrait fit');
      const before = await card.getAttribute('style');
      await p.mouse.move(rect.x + 64, rect.y + 32);
      await p.mouse.down();
      await p.mouse.move(rect.x + 77, rect.y + 50, { steps: 5 });
      await p.mouse.up();
      const movedJob = await card.getAttribute('style');
      assert.notEqual(before, movedJob);
      await p.reload();
      await wait();
      await card.waitFor();
      assert.equal(await card.getAttribute('style'), movedJob);
      await button('Open result').click();
      await p
        .getByText('Saved example for the canvas test.', { exact: true })
        .waitFor();
      await button('Collapse').click();
      await button('Fit canvas').click();
    }
    await note.click();
    await button('Delete note').click();
    await note.waitFor({ state: 'detached' });
    await button('New task').click();await button('Advanced').click();
    console.log(
      width,
      id || 'guest',
      'PASS canvas, note drag, persistence, handoff, task opening',
    );
    if (id) {
      if (id === 'bob') {
        await p.getByLabel('Team brief', { exact: true }).waitFor();
        await button('Back to canvas').click();
        await p.locator('.ac-menu summary').click();
        await button('Run history').click();
        await p.locator('.dd-tabs').getByText('Assign').click();
      }
      await p.getByRole('heading', { name: 'Assign to Donna' }).waitFor();
      if (id === 'boss') {
        assert.equal(
          await p.getByLabel('Phases', { exact: true }).inputValue(),
          '1',
        );
        await p.getByText('Design · 3 × 5').click();
        await p.getByText('45 turns').waitFor();
        await p.getByText('Full · 12 × 5').click();
        await p.getByText('180 turns').waitFor();
      }
      await shot('assign');
      await p.locator('.dd-tabs').getByText('Account').click();
      await button('Project env').click();
      await p.getByRole('heading', { name: 'Project connections' }).waitFor();
      await shot('vault');
      await p.getByText('Setup templates for other apps').click();
      await button('GAME_SERVER_TOKEN').click();
      assert.equal(
        await p.getByLabel('Variable name', { exact: true }).inputValue(),
        'GAME_SERVER_TOKEN',
      );
      await p
        .getByLabel('Variable value', { exact: true })
        .fill('temporary-only-never-model');
      await p.locator('.pc-box .pc-go').click();
      await p.getByText('Panel only', { exact: false }).last().waitFor();
      assert.equal(
        await p.evaluate(() =>
          JSON.stringify(localStorage).includes('temporary-only-never-model'),
        ),
        false,
      );
      console.log('vault overflow', await overflow());
      await p.locator('.dd-tabs').getByText('Chat').click();
      await shot('chat');
      await p.locator('.dd-short').getByText('Import chats').click();
      await p.locator('.dd-import input[type=file]').setInputFiles([
        {
          name: 'chatgpt.json',
          mimeType: 'application/json',
          buffer: Buffer.from(
            JSON.stringify([
              {
                title: 'Game brief',
                mapping: {
                  one: {
                    parent: null,
                    message: {
                      author: { role: 'user' },
                      content: { parts: ['Keep the story. ' + width] },
                    },
                  },
                },
                current_node: 'one',
              },
            ]),
          ),
        },
        {
          name: 'claude.json',
          mimeType: 'application/json',
          buffer: Buffer.from(
            JSON.stringify([
              {
                name: 'Game plan',
                chat_messages: [{ sender: 'assistant', text: 'Pixel art.' }],
              },
              {
                name: 'Unselected',
                chat_messages: [{ sender: 'human', text: 'Private material' }],
              },
            ]),
          ),
        },
      ]);
      await p.getByRole('checkbox', { name: 'ChatGPT · Game brief' }).check();
      await p.getByRole('checkbox', { name: 'Claude · Game plan' }).check();
      await shot('import');
      await button('Pin to Donna’s board').click();
      await p.waitForFunction(
        () => document.querySelectorAll('dialog[open]').length > 1,
      );
      await p.waitForFunction(() =>
        [...document.querySelectorAll('textarea')].some((t) =>
          t.value.includes('Keep the story.'),
        ),
      );
      const notes = await p.evaluate(() =>
        [...document.querySelectorAll('textarea')]
          .map((t) => t.value)
          .join(' | '),
      );
      assert.match(notes, /Pixel art/);
      assert.doesNotMatch(notes, /Private material/);
      await shot('board');
    } else {
      await p.locator('.ds-nav').waitFor();
      await shot('guest');
    }
    if (width === 1440) {
      await p.goto(root);
      await wait();
      await p.locator('.ac-menu summary').click();
      await button('Switch to Classic').click();
      await button('Switch to Engineer Atlas').waitFor();
      assert.equal(await p.locator('#map canvas').count(), 1);
      await button('Switch to Engineer Atlas').click();
      await wait();
      assert.equal(await p.locator('#map canvas').count(), 0);
      await p.goto(origin);
      await wait();
    }
    assert.deepEqual(failures, []);
    await p.close();
  }
}
