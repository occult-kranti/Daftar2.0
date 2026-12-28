# Phase 2 · Context and communication review

## Five measured builds

Each pass ran the project’s queue and engine tests plus the context tests written so far. Each bundled `play/director/web.mjs` as a minified browser-format ES module in memory. The worker bundle includes changes by other contributors, so byte deltas cannot be attributed solely to this work.

| Build | Revision and reason | Input characters | Focused tests passed | Worker bytes |
|---|---|---:|---:|---:|
| Before | Existing prompt allocation | 39,523 | 33 | 168,939 |
| 1 | Replace fuzzy word overlap with repeated prose-line removal. Preserve revised dates, negations and original logs. | 28,369 | 34 | 169,077 |
| 2 | Bound peer excerpts by discipline. Donna receives current handoffs and the most space for synthesis. | 18,699 | 35 | 169,308 |
| 3 | Add scoped Donna notes, completed project excerpts and a previous delivery reference. Keep the default fixture unchanged to isolate overhead. | 18,699 | 37 | 170,736 |
| 4 | Read a private branch only with consent. Freeze a redacted six-subject snapshot for repeatable queue execution. | 18,699 | 39 | 172,646 |
| 5 | Compact history, scope ordinary chat to the active project, allowlist provider usage, bind previews and screen whole prior outputs before clipping. | 18,699 | 43 | 182,886 |

The final director and studio suites passed 110 tests, including a 360-turn mocked queue. The focused suite is a subset.

## Measurement

The repeat fixture in `context.test.mjs` uses five specialist revisions and one Donna synthesis. Each synthetic report contains a distinct finding, a repeated manager request, repeated guidance and six numbered lines. The benchmark sums the literal JavaScript string lengths of system and user messages. The UTF-16 length is exact for this fixture. The baseline employee sizes were 6,591, 6,611, 6,586, 6,607, 6,604 and 6,524. Final sizes were 2,806, 2,826, 2,801, 2,822, 2,819 and 4,625.

At a rough four English characters per input token, the six calls went from about 9,881 to 4,675 estimated input tokens, saving about 5,206 or 52.7%. A separate run adding a shared note, completed result, delivery reference and six mock commits measured 21,027 characters, about 5,257 estimated input tokens or 46.8% below the original fixture. These estimates exclude model-specific message framing, output tokens and cache pricing. Short or nonrepeating prompts may grow when context is added. No paid model, live Git service or provider tokenizer was used. Actual API usage is available in the chat response and stored handoffs when supplied by the provider.

Run from the project root.

```sh
node --test play/director/context*.test.mjs play/director/queue.test.mjs play/studio/engine.test.mjs
node_modules/.bin/esbuild play/director/web.mjs --bundle --platform=browser --format=esm --minify --log-level=error | wc -c
node --test play/director/*.test.mjs play/studio/*.test.*
```

## Contract and limits

- POST `/api/director/commits` with `{projectId, branch?}`. Omit the branch or send an empty string for the default. A signed-in project owner with an authorized private repository gets `{repo, branch, commits:[{sha,message,url}]}`. The read path accepts read-only push permissions. Branches use a restricted ASCII subset. The worker resolves the exact branch ref and requests the six most recent commits at that SHA. Returned links use a fixed GitHub origin and verified repository and SHA. Commit bodies, authors and code are excluded from the snapshot.
- POST `/api/director/queue` with `gitContext:true`, `branch`, `previewRepo` and `previewHead` from the preview. Each optional preview field is checked when supplied. A mismatching head or repository returns HTTP 409. A repeated order ID reuses its original snapshot. Clients should send both fields and the selected branch. Without those fields, the server resolves the latest snapshot when queuing. The subject preview and branch publication have separate consent. Snapshot subjects are untrusted data, clipped to 112 characters. Engineering, QA and Donna see up to six, other roles up to two. The snapshot remains part of the job record after disconnecting GitHub.
- With `notes:true`, specialists read up to 12 recent notes from their own board and Donna’s shared board. Donna reads her own board. These are live at turn time. Other employees’ boards stay out of the prompt. Three recent completed outputs and the most recent matching delivery branch and short SHA are frozen at assignment time within the same project. Previous delivery references require no new Git request. No tasks, notes or receipts cross owner boundaries.
- Chat uses a 1,200-character history budget, a 920-character summary, optional Donna notes and up to 550 characters of prior results. Explicit portfolio or all-project requests include the owner’s wider catalog. Provider chat replies may include `usage` with input, output and available cache counters. Handoff usage remains JSON text for the existing meter. Missing counters remain unknown.
- Excerpts favor the beginning and end. Important middle details can be omitted. Deduplication is case-sensitive and heuristic. The original artifacts and handoffs remain intact. Secret screening rejects common credential patterns and known active keys in prior results and redacts suspect Git subjects. It can miss arbitrary sensitive content and can suppress legitimate URLs, IDs or examples. Briefs, board notes, history and live handoffs still require user discretion. Treat every model response as unverified.
