const caveat =
  /\b(?:no|none|never|without|cannot|pending|uncertain|unknown|except|unless|risk|not|but|however|unconfirmed|unverified)\b|未定|不明|ただし|保留/iu;
const options = { type: 'key-points', format: 'plain-text', length: 'short' };
export async function capabilities() {
  let native = 'unavailable';
  try {
    const status = await limited(
      globalThis.Summarizer?.availability(options),
      AbortSignal.timeout(2000),
    );
    if (['available', 'downloadable', 'downloading'].includes(status))
      native = status;
  } catch {}
  return { native };
}

function sentences(source) {
  const items = [],
    seen = new Set();
  function add(raw, index) {
    const text = raw.trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    const start = index + raw.indexOf(text);
    items.push({ text, start, end: start + text.length });
  }
  if (Intl.Segmenter) {
    for (const { segment, index } of new Intl.Segmenter(undefined, {
      granularity: 'sentence',
    }).segment(source))
      add(segment, index);
  } else
    for (const match of source.matchAll(/[^.!?。？！\n]+[.!?。？！]*/gu))
      add(match[0], match.index);
  if (!items.length) add(source, 0);
  return items;
}

function extract(job) {
  const { source } = job;
  const focus = new Set(
    (job.prompt + ' ' + (job.versions.at(-1)?.note || ''))
      .toLowerCase()
      .match(/[\p{L}\d]{4,}/gu),
  );
  const items = sentences(source);
  const ranked = items
    .map(({ text, start, end }, i) => {
      const overlap = new Set(text.toLowerCase().match(/[\p{L}\d]{4,}/gu));
      const weight = [...overlap].filter((term) => focus.has(term)).length;
      const qualified = caveat.test(text);
      const score =
        Math.min(4, weight) +
        (i === 0 ? 1 : 0) +
        (/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred)\b/i.test(
          text,
        )
          ? 2
          : 0) +
        (qualified ? 8 : 0);
      return { start, end, score };
    })
    .sort((a, b) => b.score - a.score || a.start - b.start);
  const preserveCounts = /\b(counts?|numbers?|figures?|amounts?)\b/i.test(
    job.prompt,
  );
  const count = Math.min(
    3,
    Math.max(1, preserveCounts ? items.length : Math.ceil(items.length * 0.5)),
  );
  const excerpts = ranked
    .slice(0, count)
    .sort((a, b) => a.start - b.start)
    .map(({ start, end }) => ({ start, end }));
  const text = excerpts.map((s) => source.slice(s.start, s.end)).join('\n');
  return {
    model: 'Extractive · browser',
    text,
    excerpts,
    sourceLength: source.length,
    method:
      excerpts.length === items.length
        ? 'All distinct source sentences'
        : 'Selected source sentences',
    checks: [
      [
        'Verbatim excerpts',
        excerpts.every((s) => source.slice(s.start, s.end).trim().length > 0),
      ],
      [
        'Source order',
        excerpts.every((s, i) => !i || s.start >= excerpts[i - 1].end),
      ],
    ],
  };
}

// Bound the browser lock even if the host ignores AbortSignal.
function limited(work, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
    Promise.resolve(work)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}
function dispose(session) {
  try {
    session?.destroy();
  } catch {}
}
const figures = (s) => s.match(/[+−-]?\p{N}+(?:[.,/-]\p{N}+)*%?/gu) || [];
function grounded(source, text) {
  if (
    !text ||
    text.length > 3000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)
  )
    return false;
  const known = new Set(figures(source));
  if (figures(text).some((n) => !known.has(n))) return false;
  if (caveat.test(source) && !caveat.test(text)) return false;
  return true;
}

export async function summarize(job) {
  if (!job.native) return extract(job);
  let session;
  try {
    const { native } = await capabilities();
    if (native === 'unavailable') throw Error();
    if (
      native !== 'available' &&
      !globalThis.navigator?.userActivation?.isActive
    )
      throw Error();
    const signal = AbortSignal.timeout(30000);
    const creating = globalThis.Summarizer.create({ ...options, signal });
    creating.then(
      (created) => {
        if (signal.aborted) dispose(created);
      },
      () => {},
    );
    session = await limited(creating, signal);
    const context = [job.prompt, job.versions.at(-1)?.note]
      .filter(Boolean)
      .join('\n');
    const text = (
      await limited(session.summarize(job.source, { context, signal }), signal)
    ).trim();
    if (!grounded(job.source, text)) throw Error();
    return {
      text,
      model: 'Browser Summarizer',
      method: 'On-device model · review against the source',
      checks: [
        ['Summary within 3000 characters', text.length <= 3000],
        ['No new numeric literals', true],
        ['Qualification marker retained when present', true],
      ],
    };
  } catch {
    return {
      ...extract(job),
      fallback:
        'Native summary unavailable or failed checks. Showing source excerpts.',
    };
  } finally {
    dispose(session);
  }
}
