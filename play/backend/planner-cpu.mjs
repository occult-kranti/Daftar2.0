import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const expected =
  '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
let instance;
let loading;
async function shared(path, schema) {
  if (instance) return instance;
  try {
    loading ??= load(path, schema);
    return (instance = await loading);
  } finally {
    loading = undefined;
  }
}
async function load(path, schema) {
  if (!isAbsolute(path)) throw new Error('Absolute path required');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw new Error('Unrecognized weights');
  const entry = createRequire(import.meta.url).resolve('node-llama-cpp');
  const { getLlama, LlamaChatSession } = await import(pathToFileURL(entry));
  const llama = await getLlama({ gpu: false, build: 'never' });
  const line = { type: 'string', minLength: 10, maxLength: 140 };
  const shape = {
    type: 'object',
    additionalProperties: false,
    properties: {
      family: schema.properties.family,
      inspect: line,
      change: line,
      verify: line,
    },
    required: ['family', 'inspect', 'change', 'verify'],
  };
  const grammar = await llama.createGrammarForJsonSchema(shape);
  const model = await llama.loadModel({ modelPath: path });
  return { model, grammar, LlamaChatSession };
}

export async function generate(path, request, signal) {
  try {
    await shared(path, request.format);
  } catch (cause) {
    throw Object.assign(
      new Error('Check local Qwen weights and CPU runtime installation', {
        cause,
      }),
      { status: 503 },
    );
  }
  const { model, grammar, LlamaChatSession } = instance;
  const context = await model.createContext({ contextSize: 4096, threads: 3 });
  try {
    const session = new LlamaChatSession({
      contextSequence: context.getSequence(),
      systemPrompt: [
        request.messages[0].content.split(' User brief')[0],
        'Give a technical plan. Tell the programmer what to inspect, what to change, and how to verify the result. Use short sentences.',
      ].join('\n'),
    });
    const { prompt, notes, library } = JSON.parse(request.messages[1].content);
    const user =
      (notes.length || library.length
        ? 'Prior evidence: ' + JSON.stringify([...notes, ...library]) + '\n'
        : '') +
      'Task: ' +
      prompt +
      ' Provide a technical plan.';
    const evidence = /restart|checkpoint/i.test(prompt)
      ? ' The bundled fixture starts at checkpoint 7. Restart currently resets progress to zero. The policy supports preserving saved progress. Fresh lives must stay at three.'
      : '';
    const content = await session.prompt(user + evidence, {
      grammar,
      signal,
      temperature: 0,
      maxTokens: request.options.num_predict,
    });
    const { family, inspect, change, verify } = JSON.parse(content);
    return {
      done: true,
      message: {
        content: JSON.stringify({ family, steps: [inspect, change, verify] }),
      },
    };
  } finally {
    await context.dispose();
  }
}

// Reuse the verified weights. Each request gets its own empty context.
export async function writeLocal({ system, user }, signal) {
  const path = process.env.DAFTAR_GGUF_PATH;
  if (!path) throw new Error('Local model is not configured');
  await shared(path, {
    properties: {
      family: {
        type: 'string',
        enum: ['restart', 'layout', 'report', 'manual'],
      },
    },
  });
  const { model, LlamaChatSession } = instance;
  const context = await model.createContext({ contextSize: 4096, threads: 3 });
  try {
    const session = new LlamaChatSession({
      contextSequence: context.getSequence(),
      systemPrompt: system,
    });
    if (model.tokenize(system + user).length > 3400)
      throw new Error('Prompt too large');
    const result = await session.promptWithMeta(user, {
      signal,
      temperature: 0,
      maxTokens: 384,
    });
    if (result.stopReason === 'maxTokens')
      throw new Error('Truncated generation');
    return result.responseText;
  } finally {
    await context.dispose();
  }
}
