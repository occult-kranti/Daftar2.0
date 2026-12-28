// Run after the Worker build with node play/atlas/verify-donna.mjs.
// Both sides of the browser boundary stay offline. The only job is a free report.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { database } from '../director/d1-testkit.mjs';

const origin = 'https://donna.invalid';
const screens = process.env.SHOTS;
if (screens) await mkdir(screens, { recursive: true });
const failures = [];
const nativeFetch = globalThis.fetch;
globalThis.fetch = async () => {
  failures.push('Unexpected Worker network request');
  throw Error('Network disabled in verify-donna');
};
const { default: worker } = await import('../../dist/web/server/index.js');
const env = {
  DB: database(),
  DAFTAR_QUEUE_KEY: 'test-only',
  DAFTAR_VAULT_KEY: 'ab'.repeat(32),
  DAFTAR_INBOX: 'owner@example.test',
};
const missions = () =>
  env.DB.sqlite
    .prepare("SELECT json_extract(spec,'$.provider') provider FROM missions")
    .all()
    .map((row) => row.provider);

function mockSpeech() {
  if (location.protocol !== 'https:') return;
  if (sessionStorage.getItem('donna-no-speech')) {
    for (const key of [
      'SpeechRecognition',
      'webkitSpeechRecognition',
      'speechSynthesis',
      'SpeechSynthesisUtterance',
    ]) {
      Object.defineProperty(window, key, {
        configurable: true,
        value: undefined,
      });
    }
    return;
  }
  const audio = (window.__donnaTest = { heard: 0, spoken: [] });
  class SpeechInput {
    start() {
      this.timer = setTimeout(() => {
        // If hands-free mode rearms, simulate a denied mic rather than
        // repeatedly issuing the same command.
        if (audio.heard++) return this.onerror?.({ error: 'not-allowed' });
        const result = Object.assign(
          [{ transcript: 'move left', confidence: 1 }],
          { isFinal: true },
        );
        this.onresult?.({ resultIndex: 0, results: [result] });
        this.onend?.();
      }, 60);
    }
    abort() {
      clearTimeout(this.timer);
    }
    stop() {
      this.abort();
      this.onend?.();
    }
  }
  class Utterance {
    constructor(text) {
      this.text = text;
    }
  }
  const synthesis = {
    speaking: false,
    getVoices: () => [],
    speak(u) {
      audio.spoken.push(u.text);
      this.speaking = true;
      this.timer = setTimeout(() => {
        this.speaking = false;
        u.onend?.();
      }, 50);
    },
    cancel() {
      clearTimeout(this.timer);
      this.speaking = false;
    },
  };
  for (const [key, value] of Object.entries({
    SpeechRecognition: SpeechInput,
    webkitSpeechRecognition: SpeechInput,
    SpeechSynthesisUtterance: Utterance,
    speechSynthesis: synthesis,
  }))
    Object.defineProperty(window, key, { configurable: true, value });
}

async function routeWorker(route, actor) {
  const req = route.request(),
    url = new URL(req.url());
  if (url.origin !== origin) return route.abort();
  const headers = new Headers({ origin });
  if (actor) {
    headers.set('oai-authenticated-user-id', actor);
    headers.set('oai-authenticated-user-email', actor + '@example.test');
  }
  if (req.method() === 'POST') headers.set('content-type', 'application/json');
  const pending = [];
  const response = await worker.fetch(
    new Request(url, {
      method: req.method(),
      headers,
      body: req.postDataBuffer() || undefined,
    }),
    env,
    {
      waitUntil(p) {
        pending.push(p);
      },
    },
  );
  await Promise.all(pending);
  if (!response.ok) failures.push(url.pathname + ' ' + response.status);
  return route.fulfill({
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: Buffer.from(await response.arrayBuffer()),
  });
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
});
try {
  for (const [actor, width, height] of [
    ['', 390, 844],
    ['member', 1440, 900],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: !actor,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(8000);
    const screenshot = async (label) => {
      if (screens)
        await p.screenshot({
          path: screens + '/donna-' + width + '-' + label + '.jpg',
          quality: 88,
        });
    };
    p.on('pageerror', (error) => failures.push(error.message));
    p.on('dialog', async (d) => {
      failures.push('Unexpected ' + d.type());
      await d.dismiss();
    });
    await p.context().route('**/*', (route) => routeWorker(route, actor));
    await p.addInitScript(mockSpeech);
    const input = p.getByLabel('Message Donna', { exact: true });
    const button = (name) => p.getByRole('button', { name, exact: true });
    const log = p.locator('.dc-log');
    const noDialog = async () => {
      assert.equal(
        await p
          .locator(
            'dialog[open], [role="dialog"]:visible, [role="alertdialog"]:visible, .ac-editor:visible',
          )
          .count(),
        0,
      );
      assert.deepEqual(failures, []);
    };
    const send = async (text) => {
      await input.fill(text);
      await button('Send to Donna').click();
      await p.waitForFunction(
        () =>
          document.querySelector('textarea[aria-label="Message Donna"]')
            ?.value === '' || document.querySelector('.dispatch') !== null,
      );
      await noDialog();
    };
    const camera = () =>
      p.locator('.ac-world').evaluate((el) => {
        const m = new DOMMatrix(el.style.transform);
        return { x: m.e, zoom: m.a };
      });
    try {
      await p.goto(origin + '/');
      assert.equal(p.url(), origin + '/');
      await p.locator('.ac-world[style]').waitFor({ state: 'attached' });
      await input.waitFor();
      if (actor) await p.getByRole('button',{name:'Note',exact:true,disabled:false}).waitFor();
      await p.evaluate(() => document.fonts.ready);
      assert.equal(
        await p.locator('meta[name="daftar-guest"]').count(),
        actor ? 0 : 1,
      );
      await send('help');
      await log.filter({ hasText: /move|zoom|pan|swarm|note/i }).waitFor();
      const start = await camera();
      await send('move right');
      const right = await camera();
      assert.ok(right.x < start.x, 'Moving right should shift the world left');
      await send('zoom in');
      assert.ok(
        (await camera()).zoom > right.zoom,
        'Zoom in should increase scale',
      );
      await send('add note From Donna');
      await p.locator('.ac-note').filter({ hasText: 'From Donna' }).waitFor();
      await noDialog();
      await screenshot('commands');
      const before = await camera();
      const spoken = await p.evaluate(() => window.__donnaTest.spoken.length);
      await button('Voice chat').click();
      await p.waitForFunction(
        (n) => window.__donnaTest.spoken.length > n,
        spoken,
      );
      assert.ok(
        (await camera()).x > before.x,
        'Voice should submit move left without clicking Send',
      );
      const reply = await p.evaluate(() => window.__donnaTest.spoken.at(-1));
      assert.ok(reply?.trim() && reply.trim().toLowerCase() !== 'move left');
      assert.equal(await input.inputValue(), '');
      await noDialog();
      await screenshot('voice');
      // A spoken turn must leave ordinary text input usable.
      await send('zoom out');
      assert.ok((await camera()).zoom < before.zoom);
      assert.deepEqual(missions(), []);
      if (actor) {
        await send('queue a project report');
        const confirm = button('Queue report');
        await confirm.waitFor();
        assert.deepEqual(missions(), [], 'No job before confirmation');
        await noDialog();
        await confirm.click();
        const card = p.locator('.ac-task');
        await card.locator('.ac-steps').waitFor();
        assert.ok((await card.locator('.ac-steps').innerText()).trim());
        assert.deepEqual(missions(), ['report']);
        await noDialog();
        await screenshot('report');
      } else {
        // Cold load on a browser with no speech APIs. The typed path should
        // still work, and the existing guest note must survive a reload.
        await p.evaluate(() => sessionStorage.setItem('donna-no-speech', '1'));
        await p.reload();
        await p.locator('.ac-note').filter({ hasText: 'From Donna' }).waitFor();
        await input.waitFor();
        const fallback = await camera();
        await send('zoom in');
        assert.ok((await camera()).zoom > fallback.zoom);
        await screenshot('text-only');
      }
      console.log(
        'Donna',
        actor ? 'member' : 'guest',
        width,
        'passed',
        missions(),
      );
    } catch (error) {
      console.error({ width, failures, log: await log.allTextContents() });
      await screenshot('failed');
      throw error;
    } finally {
      await p.context().close();
    }
  }
} finally {
  await browser.close();
  env.DB.close();
  globalThis.fetch = nativeFetch;
}
