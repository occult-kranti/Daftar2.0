// Surface mechanical failures. A successful check does not establish accuracy.
const numbers = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];
export function review(text, brief, format) {
  const issues = [];
  if (!text?.trim()) return ['Missing file content.'];
  if (format === 'json') {
    try {
      JSON.parse(text);
    } catch {
      issues.push('Invalid JSON. Check brackets and quoting.');
    }
  }
  const target = bulletCount(brief);
  const lines = text
    .split('\n')
    .filter((s) => /^\s*(?:[-*+•]|\d+[.)])\s+\S/.test(s))
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '')
        .replace(/^[^:]{1,40}:\s+(?=.{12})/, '')
        .trim()
        .toLowerCase(),
    );
  if (new Set(lines).size < lines.length)
    issues.push('Repeated list items. Check the handoffs for alternatives.');
  if (target) {
    const found = lines.length;
    if (found !== target)
      issues.push('Requested ' + target + ' bullets. Found ' + found + '.');
  }
  const cap = brief.match(
    /\b(under|at most|no more than|fewer than)\s+(\d+)\s+words?\b/i,
  );
  if (cap) {
    const words = text
      .trim()
      .split(/\s+/)
      .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    if (words > Number(cap[2]) - (/under|fewer/i.test(cap[1]) ? 1 : 0))
      issues.push('Check length. Counted ' + words + ' words.');
  }
  if (brief.trim().toLowerCase() === text.trim().toLowerCase())
    issues.push('The response repeats the brief.');
  return issues;
}

export function bulletCount(brief) {
  const count = brief.match(
    /\b([1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:short|brief|concise|distinct|actionable)\s+)?bullet(?:s| points?)?\b/i,
  );
  return count
    ? Number(count[1]) || numbers.indexOf(count[1].toLowerCase())
    : 0;
}
export function shape(brief) {
  const n = bulletCount(brief);
  if (!n || n > 10) return '';
  const subjects = brief
    .match(/\b(?:include|cover|address)\s+([^.!?\n]{3,180})/i)?.[1]
    ?.split(/,\s*(?:and\s+)?|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const titles = subjects?.length === n ? subjects : null;
  return (
    'Answer in this exact format. Replace each placeholder with a distinct, specific action.\n' +
    Array.from(
      { length: n },
      (_, i) =>
        '- ' +
        (titles ? titles[i][0].toUpperCase() + titles[i].slice(1) + ': ' : '') +
        '[action ' +
        (i + 1) +
        ']',
    ).join('\n')
  );
}
