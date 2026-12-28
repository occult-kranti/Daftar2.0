// USD per million tokens, matching the server's standard text price assumptions.
// The provider invoice is authoritative. No cost is imputed to failed requests.
export function usageSummary(handoffs) {
  let input = 0,
    output = 0,
    usd = 0,
    missing = 0,
    paid = 0;
  for (const h of handoffs) {
    if (!['openai', 'anthropic'].includes(h.provider)) continue;
    paid++;
    try {
      const u = typeof h.usage === 'string' ? JSON.parse(h.usage) : h.usage;
      const i = u.input_tokens,
        o = u.output_tokens,
        c = u.input_tokens_details?.cached_tokens || 0;
      if (
        ![i, o, c].every((k) => Number.isSafeInteger(k) && k >= 0) ||
        c > i ||
        u.cache_creation_input_tokens ||
        u.cache_read_input_tokens
      )
        throw Error();
      input += i;
      output += o;
      usd +=
        (h.provider === 'openai'
          ? 0.75 * (i - c) + 0.075 * c + 4.5 * o
          : i + 5 * o) / 1e6;
    } catch {
      missing++;
    }
  }
  if (!paid) return '';
  return [
    input + ' input',
    output + ' output tokens',
    'estimated $' + usd.toFixed(6) + ' USD',
    missing ? missing + ' unpriced' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
