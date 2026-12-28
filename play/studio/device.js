import { Wllama } from '@wllama/wllama';
const source =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const size = 491400032;
const fingerprint =
  '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
let instance;
async function weights(report, signal, hosted) {
  const key = new URL('./qwen-' + fingerprint, location.href).href;
  const cache = await window.caches
    ?.open('daftar.weights.v1')
    .catch(() => null);
  let buffer = await (await cache?.match(key))?.arrayBuffer().catch(() => null);
  const cached = !!buffer;
  if (!cached) {
    let response;
    for (const url of hosted ? ['./api/weights', source] : [source]) {
      try {
        response = await fetch(url, {
          signal,
          credentials: url === source ? 'omit' : 'same-origin',
        });
        if (
          response.ok &&
          !response.headers.get('content-type')?.includes('text/html')
        )
          break;
      } catch {
        signal.throwIfAborted();
      }
    }
    if (!response?.ok)
      throw Error(
        'Cannot reach Qwen weights. Retry on a network that allows Hugging Face.',
      );
    let bytes = 0;
    const data = new Uint8Array(size),
      reader = response.body.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > size) {
        await reader.cancel();
        throw Error('Invalid model size.');
      }
      data.set(value, bytes - value.length);
      report('Downloading Qwen · ' + Math.floor(bytes / 1e6) + ' / 491 MB');
    }
    if (bytes !== size)
      throw Error('Incomplete Qwen download. Retry on a stable network.');
    buffer = data.buffer;
  }
  report('Checking model integrity…');

  if (
    buffer.byteLength !== size ||
    Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
      (x) => x.toString(16).padStart(2, '0'),
    ).join('') !== fingerprint
  ) {
    await cache?.delete(key);
    throw Error('Invalid model download. Check the network and retry.');
  }
  signal.throwIfAborted();
  if (!cached) await cache?.put(key, new Response(buffer)).catch(() => {});
  // Async reads in wllama 4.1 use slice().arrayBuffer(). Keep them independent
  // of the browser's temporary backing files for large sliced Blobs.
  if (!WebAssembly.Suspending) return new Blob([buffer]);
  return {
    size: buffer.byteLength,
    slice(start, end) {
      return { arrayBuffer: async () => buffer.slice(start, end) };
    },
  };
}
export async function prepareDevice(report, signal, hosted = false) {
  if (!instance) {
    const file = await weights(report, signal, hosted);
    report('Starting Qwen on this device…');
    const llm = new Wllama({
      default: new URL('./wllama.wasm', location.href).href,
    });
    try {
      await llm.loadModel([file], {
        n_ctx: 4096,
        n_threads: 1,
        n_gpu_layers: 0,
      });
      signal.throwIfAborted();
      instance = llm;
    } catch (e) {
      await llm.exit().catch(() => {});
      throw e;
    }
  }
  return async ({ system, user, signal }) => {
    const response = await instance.createChatCompletion({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0,
      max_tokens: 384,
      abortSignal: signal,
    });
    signal.throwIfAborted();
    const choice = response.choices[0];
    if (choice.finish_reason === 'length')
      throw Error(
        'Turn reached the token limit. Shorten the brief or ask for a shorter file.',
      );
    return choice.message.content.trim();
  };
}
