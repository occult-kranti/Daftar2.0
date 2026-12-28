# Donna’s agent panel

Open **Start a panel** or press **N**. Select two to five employees, or select **Donna solo**. Try a short brief, one phase, one round and Markdown first. The first browser run downloads [Qwen2.5-0.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) from the Site or Hugging Face. Its 491,400,032 bytes are checked against a pinned SHA-256 digest. Browser cache storage is best-effort. Use a recent desktop Chromium with WebAssembly and enough memory for the model and runtime. The tab must stay open during inference.

## Operating model

```mermaid
flowchart LR
  B[Brief and phase goal] --> S{Selected roles}
  S --> E[Engineering]
  S --> Q[QA]
  S --> D[Design]
  S --> R[Research]
  S --> F[Finance]
  W[Personal board notes] --> S
  E & Q & D & R & F --> M[Donna]
  S -->|Solo| M
  M -->|Next round| S
  M --> A[Editable text file]
  A --> Z[Download or ZIP]
  A --> V[Review Git snapshot]
  V --> G[New branch]
```

- Each phase runs 1–5 rounds. Choose 1–12 phases and optionally describe each phase goal. The first round produces contributions, even rounds critique and odd rounds after the first revise. Donna synthesizes after every round. Each specialist sees its own board notes, the previous draft and selected peer handoffs. Donna sees her notes and current handoffs. Long references are excerpted. Board drawings are visual aids.
- Each agent, including Donna, gets up to 120 seconds starting when its own turn begins. The download and queue time are separate. Completed turns advance immediately. The maximum run has 360 turns including Donna. Local generation runs one turn at a time. Configured hosted providers run independent specialists concurrently. These are separate prompts using the selected model.
- The floor shows active agents. Close the panel and use the status bar to return. Stop cancels the run. Completed turns are saved locally to IndexedDB. Reloading stops active work. **History** retrieves past outputs and supports editing and rerunning. Another browser or device starts a separate history.
- Open an employee’s **Whiteboard** for pan, zoom, notes, pen, arrows, shapes, undo, eraser and JSON import/export. Board changes apply to the next run. The board has a 2 MB local storage guard. Clearing a board does not erase previous runs. Delete those separately.
- The file type is a text extension. Examples include md, txt, csv, json, html, js, py, svg, sql and mmd. Check output manually before running or publishing. The small model may invent facts, ignore instructions or generate invalid syntax. The app detects some mechanical problems such as invalid JSON and repeated bullets. It never executes arbitrary generated scripts. ZIP and [reviewed Git export](GIT.md) optionally include handoffs.
- The original individual work orders, budget and specialized checks remain under **Office tools**.

## Hosting and APIs

| Edition | Execution | State |
|---|---|---|
| GitHub Pages | Browser Qwen via WebAssembly, browser tools | Local browser |
| Private ChatGPT Site | Cloudflare Worker serves the program and model, browser Qwen by default, optional server-side OpenAI or Anthropic | Browser for work, D1 for aggregate paid call limits |
| Node | Same browser engine, optional manager-only GGUF CPU endpoint, individual paid orders | Local panel history, SQLite for individual orders |

On the ChatGPT Site, sign-in is managed by Sites. The Worker exposes GET `/api/studio/health`, GET `/api/weights` and POST `/api/studio/turn`. The paid route requires a signed-in same-origin request, a supported provider, explicit consent, a server secret and a positive daily cap. Use the Sites environment settings for OPENAI_API_KEY or ANTHROPIC_API_KEY. Set DAFTAR_DAILY_TURNS to 1–1000 and provision the DB binding with the supplied migration. Disable by removing the cap. Every attempt consumes one call, even on ambiguous failure. Set monetary limits independently at the provider. Requests contain the selected task, notes and handoffs. A ChatGPT subscription does not supply provider API credits.

The Node panel endpoint accepts JSON fields employee, system and user for the manager's configured local GGUF only. One CPU turn can run at once. The published browser client contains no private server address, API keys or reusable access tokens. The two server editions have separate secrets and spending controls.

## Reproduction

Use Node 24. Run `npm ci`, `npm test`, `npm run build` and `npm run pages`. For the Sites Worker run `node play/studio/site-build.mjs` after building Pages. The server module and D1 migration land in dist/site. Keep the owner-specific hosting manifest in the private Site checkout. Copy the contents of dist/portable into docs for a branch-based Pages deployment and retain .nojekyll.

Run `URL=http://127.0.0.1:3031 DEVICE=1 node play/studio/live.mjs` against a disposable local build for the browser panel test. Omit DEVICE for a configured CPU server. Use `node play/studio/board.browser.js` and `node play/studio/git-browser.mjs` for board and mocked GitHub browser checks. The test suite simulates maximum-size schedules and provider traffic without spending money.
