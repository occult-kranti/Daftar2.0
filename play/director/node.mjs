import { director } from './api.mjs';
import { tick, must } from './queue.mjs';
import { database } from './sqlite.mjs';
import { providerTurn } from '../studio/site-worker.mjs';
import { writeLocal } from '../backend/planner-cpu.mjs';

const routes = new Set([
  'home',
  'company',
  'project',
  'rename',
  'board',
  'pins',
  'saveBoard',
  'messages',
  'chat',
  'repo',
  'commits',
  'queue',
  'job',
  'cancel',
  'resume',
  'advance',
]);
let db,
  runner,
  localBusy = false;
function runtime() {
  const vars = process.env;
  const secure =
    /^[a-zA-Z0-9_-]{24,128}$/.test(vars.DAFTAR_MANAGER_TOKEN ?? '') &&
    vars.DAFTAR_MANAGER_TOKEN !== vars.DAFTAR_VIEWER_TOKEN;
  const turns = Number(vars.DAFTAR_DAILY_TURNS);
  const limit =
    secure && Number.isSafeInteger(turns) && turns > 0 && turns <= 1000
      ? turns
      : 0;
  db ??= database();
  const env = { DB: db, DAFTAR_DAILY_TURNS: limit };
  const providers = [];
  if (vars.DAFTAR_GGUF_PATH) providers.push('local');
  if (secure) {
    if (limit && vars.OPENAI_API_KEY) {
      env.OPENAI_API_KEY = vars.OPENAI_API_KEY;
      providers.push('openai');
    }
    if (limit && vars.ANTHROPIC_API_KEY) {
      env.ANTHROPIC_API_KEY = vars.ANTHROPIC_API_KEY;
      providers.push('anthropic');
    }
    if (vars.DAFTAR_GITHUB_TOKEN && vars.DAFTAR_GITHUB_REPO) {
      env.DAFTAR_GITHUB_TOKEN = vars.DAFTAR_GITHUB_TOKEN;
      env.DAFTAR_GITHUB_REPO = vars.DAFTAR_GITHUB_REPO;
    }
  }
  async function generate(input) {
    must(
      providers.includes(input.provider),
      'Provider unavailable. Check server configuration.',
      403,
    );
    if (input.provider === 'local') {
      must(
        !localBusy,
        'The local model is already in use. Try again shortly.',
        429,
      );
      localBusy = true;
      try {
        const text = await writeLocal(
          {
            ...input,
            system:
              input.system +
              ' Keep the answer under 100 words. Use plain, short statements and stop after the requested content.',
          },
          AbortSignal.timeout(115000),
        );
        must(text?.trim(), 'The local model returned empty text.', 502);
        return { text, model: 'qwen2.5:0.5b-instruct-q4_k_m' };
      } catch (error) {
        if (error.message === 'Truncated generation')
          must(
            false,
            'Qwen reached 384 output tokens. Request a shorter result or split the work into smaller assignments.',
            422,
          );
        if (error.message === 'Prompt too large')
          must(
            false,
            'Qwen needs a smaller prompt. Trim the brief and attached notes.',
            422,
          );
        must(
          false,
          'Local generation failed. Check the CPU runtime and weights, or shorten the brief.',
          503,
        );
      } finally {
        localBusy = false;
      }
    }
    const response = await providerTurn(
      { ...input, consent: true },
      env,
      fetch,
    );
    const output = await response.json();
    must(response.ok, output.error, response.status);
    return output;
  }
  return { env, config: { providers, limit }, generate };
}

// The server authenticates the actor before dispatch. Do not forward caller-supplied
// identities, service credentials or provider keys to the Worker API.
export async function handleDirector(req, res, actor) {
  if (!req.url.startsWith('/api/director/')) return false;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const reject = (status, error) => {
    res.statusCode = status;
    res.end(JSON.stringify({ error }));
    return true;
  };
  const op = req.url.split('?')[0].slice('/api/director/'.length);
  if (!routes.has(op) || req.headers['x-daftar-service'] !== undefined)
    return reject(404, 'Unknown director operation.');
  if (
    actor?.role !== 'manager' ||
    typeof actor.id !== 'string' ||
    !actor.id.trim()
  )
    return reject(403, 'Manager access required.');
  if (
    req.method !== 'POST' ||
    req.headers['content-type']?.split(';')[0].trim().toLowerCase() !==
      'application/json'
  )
    return reject(405, 'POST JSON required.');
  if (Number(req.headers['content-length']) > 1000000)
    return reject(413, 'Request too large.');
  try {
    let length = 0;
    const parts = [];
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      length += chunk.length;
      if (length > 1000000) {
        res.setHeader('Connection', 'close');
        req.resume();
        return reject(413, 'Request too large.');
      }
      parts.push(chunk);
    }
    const origin = 'https://director.invalid';
    const identity = encodeURIComponent(
      JSON.stringify([actor.workspace ?? 'local', actor.id]),
    );
    const request = new Request(origin + '/api/director/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'oai-authenticated-user-id': identity,
        'content-length': String(length),
      },
      body: Buffer.concat(parts),
    });
    const { env, generate, config } = runtime();
    // The serial process loop drains jobs. Do not schedule a second waitUntil drain.
    const result = await director(request, env, null, generate, config);
    res.statusCode = result.status;
    res.end(await result.text());
    if (result.ok && ['queue', 'resume'].includes(op)) runner?.wake();
    return true;
  } catch {
    return reject(
      503,
      'Director unavailable. Check the database and server configuration.',
    );
  }
}

// Start once per server. Each invocation claims at most one step. Interrupted turns
// stay governed by tick's persisted lease, including its paid-retry safeguard.
export function startDirector() {
  if (runner) return runner.stop;
  let timer,
    pending,
    closed = false;
  function schedule(delay) {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(pump, delay);
    timer.unref();
  }
  async function step() {
    if (localBusy) return false;
    const { env, generate } = runtime();
    return (await tick(env, generate)).worked;
  }
  async function pump() {
    if (closed || pending) return;
    pending = step();
    let delay = 1500;
    try {
      if (await pending) delay = 100;
    } catch {
      delay = 5000;
      console.warn(
        'Daftar director paused. Check database availability and server configuration.',
      );
    } finally {
      pending = null;
      schedule(delay);
    }
  }
  async function stop() {
    closed = true;
    clearTimeout(timer);
    if (pending) await pending.catch(() => {});
    if (runner?.stop === stop) {
      runner = null;
      db?.close();
      db = null;
    }
  }
  runner = {
    stop,
    wake() {
      if (!pending) schedule(0);
    },
  };
  schedule(0);
  return stop;
}
