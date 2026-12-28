import test from 'node:test';
import assert from 'node:assert/strict';
import { usageSummary } from './meter.mjs';
test('token receipt excludes local turns, prices cached input and flags incomplete usage', () => {
  assert.equal(usageSummary([{ provider: 'local' }]), '');
  const rows = [
    {
      provider: 'openai',
      usage: JSON.stringify({
        input_tokens: 500,
        output_tokens: 25,
        input_tokens_details: { cached_tokens: 100 },
      }),
    },
    { provider: 'anthropic', usage: { input_tokens: 50, output_tokens: 20 } },
    { provider: 'openai', usage: 'null' },
  ];
  assert.equal(
    usageSummary(rows),
    '550 input · 45 output tokens · estimated $0.000570 USD · 1 unpriced',
  );
});
