# Daftar 2.0 • Donna’s Office

[Open Daftar](https://daftar.occultkranti.com/) · [Try it without signing in](https://daftar.occultkranti.com/guest) · [Account and deployment guide](play/director/PRODUCTION.md)

Daftar opens on an infinite task canvas. Type in **Message Donna** or tap **Voice chat** and say “Start a swarm to prepare a release checklist.” Review the assignment and watch the team, handoffs and any Git delivery on its card. Say “Follow the active swarm” to move with the task. [Canvas and connections guide](play/atlas/README.md).

## Classic office

Open [Classic](https://daftar.occultkranti.com/?theme=classic), choose **Sign in with ChatGPT**, press **T** to open Donna, then select **Account** to configure your own providers and backups. Choose **Assign** for background work. Sign-in does not include model credits.

Daftar is a walkable office for assigning, reviewing and exporting work. Select Donna in Operations, Daisy in Engineering, Arthur in Quality Assurance, Henry in Product Design, Inez in Research or Nora in Finance.

Walk with WASD, arrows or a floor click. On a server-backed floor, press **T** to talk to Donna, **C** for companies or **R** for saved runs. Use **Assign** to send work to the [background queue](play/director/README.md).

For a foreground session in your browser, open the employee panel. In Classic, press **N** or choose **Start a panel**. Donna runs a team of two to five specialists, or works solo. Each turn has a two-minute deadline. Review an editable file, save handoffs to individual whiteboards or publish a reviewed snapshot on a new branch.

See [agent panel setup, workflow diagram and APIs](play/studio/README.md) and [Git export](play/studio/GIT.md). The first browser AI run downloads about 491 MB. Keep the tab open while work runs.

## Editions

- The browser edition in [docs](docs) supports real Qwen inference on the device, even without the Node server. GitHub Pages can serve it from main /docs.
- The hosted ChatGPT Site builds on the browser edition with a hosted Worker, verified model distribution and optional paid server adapters. It runs independently of the development workspace.
- Node supports optional CPU inference and collaborative floors. **Office tools** provides the original individual order workflow, provider budgets, review, release receipts and bounded local checks.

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
