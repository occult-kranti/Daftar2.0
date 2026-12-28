import { writeLocal } from '../backend/planner-cpu.mjs';
import { TURN_TIMEOUT_MS } from './engine.mjs';
import { roles, MAX_PROMPT_CHARS } from './prompts.mjs';

const MAX_BODY = 32768;
class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function readBody(req, signal) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => fail(408, 'Upload timed out'), 10000);
    function done() {
      clearTimeout(timer);
      req.removeListener('data', data);
      req.removeListener('end', end);
      req.removeListener('error', error);
      signal.removeEventListener('abort', abort);
    }
    function fail(code, message) {
      done();
      reject(new RequestError(code, message));
    }
    function abort() {
      done();
      reject(signal.reason);
    }
    function error() {
      fail(400, 'Could not read JSON body');
    }
    function data(chunk) {
      size += chunk.length;
      if (size > MAX_BODY) return fail(413, 'Body exceeds 32 KiB');
      chunks.push(chunk);
    }
    function end() {
      done();
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(
          Buffer.concat(chunks),
        );
        resolve(JSON.parse(text));
      } catch {
        reject(new RequestError(400, 'Malformed JSON'));
      }
    }
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    req.on('error', error);
    req.on('end', end);
    req.on('data', data);
  });
}

function input(body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== 3 ||
    typeof body.employee !== 'string' ||
    !Object.hasOwn(roles, body.employee)
  )
    throw new RequestError(422, 'Expected employee, system and user');
  const { system, user } = body;
  if (
    ![system, user].every(
      (s) => typeof s === 'string' && s.trim() && !s.includes('\u0000'),
    ) ||
    system.length + user.length > MAX_PROMPT_CHARS
  )
    throw new RequestError(
      422,
      'Supply nonempty prompts totaling at most 9000 characters',
    );
  return { system, user };
}
function failure(error) {
  if (error instanceof RequestError) return error;
  if (error?.message === 'Prompt too large')
    return new RequestError(
      422,
      'Over 3400 local model tokens. Shorten the brief or board notes.',
    );
  if (error?.message === 'Truncated generation')
    return new RequestError(
      502,
      'Output reached the local token limit. Request a shorter result.',
    );
  return new RequestError(
    503,
    'Local Qwen unavailable. Check the GGUF configuration and CPU runtime.',
  );
}

// A single trusted adapter per server. Request fields never select the model,
// its path or an alternate provider. The factory permits isolated test doubles.
export function createTurnHandler(localWrite) {
  let busy = false;
  return async function handleTurn(req, res, actor) {
    if (req.url.split('?')[0] !== '/api/studio/turn') return false;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const controller = new AbortController();
    const { signal } = controller;
    const disconnect = () => {
      if (!res.writableEnded)
        controller.abort(new RequestError(499, 'Client disconnected'));
    };
    req.once('aborted', disconnect);
    res.once('close', disconnect);
    const started = performance.now();
    const timeout = () =>
      controller.abort(
        new RequestError(504, 'Local turn exceeded 120 seconds'),
      );
    const timer = setTimeout(timeout, TURN_TIMEOUT_MS);
    try {
      if (!actor?.id || !actor.workspace || actor.role !== 'manager')
        throw new RequestError(403, 'Manager access required');
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        throw new RequestError(405, 'POST required');
      }
      if (
        req.headers['content-type']?.split(';')[0].trim().toLowerCase() !==
        'application/json'
      )
        throw new RequestError(415, 'Send JSON');
      if (Number(req.headers['content-length']) > MAX_BODY)
        throw new RequestError(413, 'Body exceeds 32 KiB');
      const prompt = input(await readBody(req, signal));
      signal.throwIfAborted();
      if (busy)
        throw new RequestError(
          429,
          'Local model busy. Wait for the current turn to finish.',
        );
      busy = true;
      const cancelled = new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        }),
      );
      // Keep the slot occupied until the underlying model actually stops. A
      // cancelled client must never start a second simultaneous CPU context.
      const pending = Promise.resolve()
        .then(() => {
          signal.throwIfAborted();
          return localWrite(prompt, signal);
        })
        .finally(() => {
          busy = false;
        });
      const text = await Promise.race([pending, cancelled]);
      if (performance.now() - started >= TURN_TIMEOUT_MS) timeout();
      signal.throwIfAborted();
      if (typeof text !== 'string' || !text.trim() || text.length > 32768)
        throw new RequestError(502, 'Invalid response from local model');
      res.end(JSON.stringify({ text }));
    } catch (cause) {
      if (!res.destroyed && !res.writableEnded) {
        const error = failure(signal.aborted ? signal.reason : cause);
        if (!req.complete) res.setHeader('Connection', 'close');
        if (error.status === 429) res.setHeader('Retry-After', '2');
        res.statusCode = error.status;
        res.end(JSON.stringify({ error: error.message }));
      }
    } finally {
      clearTimeout(timer);
      req.removeListener('aborted', disconnect);
      res.removeListener('close', disconnect);
    }
    return true;
  };
}
export const handleTurn = createTurnHandler(writeLocal);
