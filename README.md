# Daftar 2.0 • Donna’s Office

Daftar is a walkable office for assigning, reviewing and exporting work. Select Donna in Operations, Daisy in Engineering, Arthur in Quality Assurance, Henry in Product Design, Inez in Research or Nora in Finance.

Walk with WASD, arrows or a floor click. Press **N** for a new assignment. Choose an owner and output, describe the task, then use **Draft order** and **Approve & run**. Read the result, verify the file, request a revision or accept it. Local release creates a receipt. Reviewers are designated owners. The application never claims a human read an artifact.

## Two editions

- The static website in [docs](docs) can be served by GitHub Pages from main /docs. It organizes text, extracts source passages, creates budget reports, validates layouts, and stores data in this browser. On supported devices you can opt into browser-native summarization. It contains no keys, authenticated workspace URL or private inference server.
- The local server supports SQLite, collaborative editing, optional Qwen CPU generation, optional paid OpenAI and Anthropic Claude generation, and tested local tools. It starts with deterministic tools only until you configure an AI provider.

## Start locally

Use Node 24, npm and Git. The server listens on loopback port 3031 by default. From this checkout run the following.

```sh
npm ci
npm test
npm run build
node start.mjs
```

Open http://127.0.0.1:3031/ and keep the terminal open. For optional CPU generation follow [model setup](play/backend/PLANNER.md), then run the following in the same shell from this repository's root.

```sh
DAFTAR_MODEL_DIR="$model_dir" node start.mjs --ai
```

Use the pinned local model only for drafts you review. It can omit details, invent facts or repeat text. No weights are in this repository. Ollama is an alternative planning adapter only. The sample checkpoint fixture can run [a bounded Git repair](play/backend/GIT-REPAIR.md) when DAFTAR_GIT_REPAIR=1.

## OpenAI and Claude

Read [provider setup, limits and reconciliation](play/backend/V2.md#operator-setup). Use server secrets only. Set DAFTAR_ENABLE_PAID, DAFTAR_PAID_LIMIT_MICROS, DAFTAR_MANAGER_TOKEN and one or both of DAFTAR_OPENAI_KEY and DAFTAR_ANTHROPIC_KEY. Configure an independent workspace cap in Budget. Use the manager token as in [the local access guide](play/sync/ROUNDS.md). Choose the model, review the quote, and explicitly consent before dispatch. No production keys, remote calls or spending are required for tests. Provider interfaces were tested with mocked responses. Verify configured model availability and rates before enabling billing.

## Data and testing

The server uses one workspace. Local demo access grants manager rights to local clients. Never expose the demo directly on a public network. Set manager and viewer tokens for enforced roles. Jobs, prompts and outputs are visible to authorized workspace members. Keep private work out of the public source and docs folders. The work database defaults to ~/.daftar/work.sqlite. The collaborative floor uses .sites-runtime/shared-floor.sqlite. Use DAFTAR_WORK_DB and DAFTAR_FLOOR_DB for separate stores.

Run npm run pages for a portable build in dist/portable. Run PAGES_DIR=docs node play/v2/execute.mjs with Chromium installed to verify a static assignment under the repository subpath. Use CHROME to override /usr/bin/chromium. This test creates a synthetic release. Never point it at real user data.
