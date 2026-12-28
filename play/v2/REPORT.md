# Daftar 2.0 release log

Each phase covers an initial implementation, design review, rebuild, second critique and release check. These are development rounds within one release. Shipping the static package and granting hosting permissions are separate steps.

| Phase | Result and round notes |
|---|---|
| 1 | [Department routing](phase-1.md) |
| 2 | [Local inference preview and origin checks](phase-2.md) |
| 3 | [Room art and department signs](../art/DEPARTMENTS.md) |
| 4 | [Assignment and export](phase-4.md) |
| 5 | [Local document writing and summaries](../backend/V2.md) |
| 6 | [OpenAI and Claude consent, budgets and accounting](../backend/V2.md) |
| 7 | [Ownership, review and version history](../backend/V2.md) |
| 8 | [Portable office](../static/ROUNDS.md) |
| 9 | [Browser summarization](../static/ROUNDS.md) |
| 10 | [Private ChatGPT Site](phase-10.md) |
| 11 | [Repository and Pages package](phase-11.md) |
| 12 | [Release checks](phase-12.md) |

For repeatable browser checks start a disposable local server with the model enabled and empty databases. Set URL to the loopback origin of that server and CHROME to the Chromium executable. Run `node play/v2/execute.mjs` then `node play/v2/review.mjs`. These create and release sample work. For the static version run `PAGES_DIR=docs node play/v2/execute.mjs`. Review accuracy, omissions and formatting manually. A verified receipt confirms file integrity.
