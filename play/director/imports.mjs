// Browser-only import. Never trust tool results, hidden instructions or alternate branches.
const clean = (s) => (typeof s === 'string' ? s.trim() : '');
const of = (parts) =>
  Array.isArray(parts)
    ? parts
        .map((p) => clean(p) || (p?.type === 'text' ? clean(p.text) : ''))
        .filter(Boolean)
        .join(' ')
    : '';
export function scrub(text) {
  return text
    .replace(
      /\b(?:sk-(?:proj-|ant-)?|gh[pousr]_|github_pat_|sb_secret_|AKIA)[\w-]{12,}/gi,
      '[redacted]',
    )
    .replace(
      /\b(?:authorization\s*:\s*bearer\s+|(?:[\w-]*(?:api[_-]?key|token|secret|password|passwd|private_key))["']?\s*[:=]\s*["']?)[^\s,"']+/gi,
      '[redacted]',
    )
    .replace(
      /-----BEGIN [^\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\n]*PRIVATE KEY-----|$)/g,
      '[redacted key]',
    );
}
function messages(row) {
  const lines = [];
  function add(role, body) {
    if (!['user', 'human', 'assistant'].includes(role) || !body) return;
    const line = (role === 'assistant' ? 'Assistant' : 'You') + ' · ' + body;
    if (lines.at(-1) !== line) lines.push(line);
  }
  if (Array.isArray(row?.chat_messages)) {
    for (const m of row.chat_messages)
      add(m?.sender, clean(m?.text) || of(m?.content));
    return ['Claude', lines];
  }
  const map = row?.mapping;
  if (map && typeof map === 'object' && !Array.isArray(map)) {
    const seen = new Set(),
      chain = [];
    let id = row.current_node;
    if (!id)
      id = Object.keys(map)
        .filter((key) => map[key]?.children?.length === 0)
        .at(-1);
    while (typeof id === 'string' && Object.hasOwn(map, id) && !seen.has(id)) {
      seen.add(id);
      const n = map[id];
      chain.push(n?.message);
      id = n?.parent;
    }
    for (const m of chain.reverse())
      if (!m?.metadata?.is_visually_hidden_from_conversation)
        add(m?.author?.role, of(m?.content?.parts));
    return ['ChatGPT', lines];
  }
  return ['', []];
}
export function extract(source, name = 'conversations.json') {
  if (!clean(source) || source.length > 16 * 1024 * 1024)
    throw Error('Choose a non-empty file up to 16 MB.');
  if (/\.(txt|md)$/i.test(name))
    return [
      {
        title: scrub(name).slice(0, 96),
        source: 'Document',
        text: scrub(source.trim()),
      },
    ];
  let json;
  try {
    json = JSON.parse(source.replace(/^\ufeff/, ''));
  } catch {
    throw Error('Open an extracted conversations.json, text or Markdown file.');
  }
  const results = [];
  for (const row of Array.isArray(json)
    ? json
    : Array.isArray(json?.conversations)
      ? json.conversations
      : [json]) {
    const [source, lines] = messages(row);
    if (!lines.length) continue;
    results.push({
      source,
      title: scrub(
        clean(row.title) || clean(row.name) || 'Untitled chat',
      ).slice(0, 96),
      text: scrub(lines.join('\n')),
    });
  }
  if (!results.length)
    throw Error('No readable ChatGPT or Claude conversations in that file.');
  return results;
}
export function pinText(entry, excerpt) {
  const text = scrub(excerpt.trim());
  if (!text || text.length > 4000)
    throw Error('Choose 1–4,000 characters for each reference.');
  return (
    '[Reference · ' +
    entry.source +
    '] ' +
    scrub(entry.title).replace(/\s+/g, ' ') +
    '\n' +
    text
  );
}
