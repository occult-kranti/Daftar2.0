import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
export async function verify(browser, origin, setIdentity) {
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
    const p = await browser.newPage({ viewport: { width, height } }),
      failures = [];
    p.on('pageerror', (e) => {
      console.log('Page exception', e.message.slice(0, 140));
      failures.push(e.message);
    });
    p.setDefaultTimeout(5500);
    const root = origin + (id ? '/' : '/guest') + '?theme=atlas';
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
      await p.locator('.bp-world[style]').waitFor();
      if (id)
        await p
          .getByRole('button', { name: 'Account and connections' })
          .waitFor();
      await p.evaluate(() => document.fonts.ready);
    };
    await p.goto(root);
    await wait();
    await shot('plan');
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector('.bp-paper').clientWidth ===
          document.querySelector('.bp-root').clientWidth,
      ),
    );
    if (width === 1440) {
      const player = p.locator('.bp-player');
      const start = await player.getAttribute('transform');
      await p.keyboard.down('d');
      await p.waitForTimeout(160);
      await p.keyboard.up('d');
      assert.notEqual(await player.getAttribute('transform'), start);
      await p.locator('.bp-staff[data-person=daisy]').click();
      await button('Close inspector').click();
      await button('Fit whole office · F').click();
      await p.waitForTimeout(255);
    }
    const overflow = async () =>
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.at-top,.at-head,.at-status,.at-mobilebar,.dd-main,.dd-room',
          ),
        ]
          .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
          .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
      );
    console.log(
      id || 'guest',
      width,
      'overflow',
      await overflow(),
      'JS KiB',
      await p.evaluate(() =>
        Math.round(
          performance
            .getEntriesByType('resource')
            .filter((r) => r.name.endsWith('.js'))
            .reduce((s, r) => s + r.encodedBodySize, 0) / 1024,
        ),
      ),
    );
    assert.deepEqual(await overflow(), []);
    if (width === 1440) {
      const stats = await p.evaluate(async () => {
        const el = document.querySelector('.bp-root'),
          frames = [],
          world = el.querySelector('.bp-world');
        const start = world.style.transform;
        let prev;
        for (let i = 0; i < 49; i++) {
          const now = await new Promise(requestAnimationFrame);
          if (i > 0) frames.push(now - prev);
          prev = now;
          el.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: i < 24 ? -5 : 5,
              clientX: 600,
              clientY: 400,
              bubbles: true,
              cancelable: true,
            }),
          );
        }
        return {
          moving: world.style.transform !== start,
          p50: frames.sort((a, b) => a - b)[23],
          p95: frames[45],
          fps: Math.round(48000 / frames.reduce((a, b) => a + b)),
        };
      });
      assert.ok(stats.moving);
      console.log('48-frame wheel test', stats);
      await button('Fit whole office · F').click();
      await p.waitForTimeout(275);
    }
    await button('Place a board pin · N').click();
    const svg = p.locator('.bp-root');
    await svg.click({ position: { x: 50, y: 74 } });
    const content = 'Floor note for test ' + width;
    await p.getByLabel('Floor note', { exact: true }).fill(content);
    await button('Save pin').click();
    await p.locator('.at-pin').first().waitFor();
    await p.reload();
    await wait();
    await p.locator('.at-pin').first().click();
    assert.equal(
      await p.getByLabel('Floor note', { exact: true }).inputValue(),
      content,
    );
    if (width === 1440) {
      await button('Use as brief').click();
      assert.equal(
        await p.getByLabel('Brief', { exact: true }).inputValue(),
        content,
      );
      await button('Return to office').click();
    }
    await button('Remove pin').click();
    await p.locator('.at-pin').waitFor({ state: 'detached' });
    if (width < 811) await button('Office menu').click();
    await p.locator('.at-person').first().click();
    await shot('detail');
    await p.locator('.at-detail').getByText('Assign task').click();
    if (id) {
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
