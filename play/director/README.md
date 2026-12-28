# Donna and the project queue

**T** opens Donna. **C** visits the campus. **R** opens runs. Use **Assign** for work that needs to continue after you leave. The separate **Start a panel** workflow runs in the current tab.

Select or create a company, CEO and project. Each project has independent messages and employee boards. Type or speak “Assign a release checklist” to prepare a brief. The manager reviews the actual team, notes and call count before dispatch. Microphone availability and speech processing depend on browser and operating system. Voice input goes through the same chat and approval controls as typing.

## Execution

```mermaid
flowchart LR
  A[Chat or speech] --> B[Review brief, roles and permissions]
  B --> C[Saved project queue]
  C --> D[Lease one turn]
  D --> E[Specialist handoff]
  E -->|Next employee| D
  E --> F[Donna combines handoffs]
  F -->|Next round or phase| D
  F --> G[Check final text]
  G -->|Needs review| H[Manager decision]
  G -->|Accepted| I[Versioned board notes]
  H -->|Approve| I
  I --> J[Saved delivery]
  I -->|Approved Git target| K[New branch and receipt]
```

Each round has two to five specialists followed by Donna. A 12-phase, five-round job needs 180–360 sequential turns. Each has a two-minute ceiling. The first round drafts a solution, even rounds critique it and subsequent odd rounds revise it. Give each phase a distinct goal. A handoff is generated text and can contain code. Review it before executing. Donna does not have an unrestricted shell.

A signed-in manager can open a saved run with the URL fragment `#run=<mission UUID>`. A link grants no read permission. The project owner must sign in. The panel reports token usage and estimated charges on saved text responses using standard per-million rates from the repository. Verify actual charges in the provider console. An upstream timeout may have billed a turn without saving text.

## Background execution

The hosted Site uses an owner-private worker and persistent D1 storage. New assignments start a bounded burst. The open manager view and [hourly service check](QUEUE.md) can drain the rest. A tab is unnecessary after acceptance. Scheduling is periodic and does not guarantee uninterrupted work. A lease prevents two workers from completing the same turn. Ambiguous provider failures pause for review. The office's own daily limit resumes automatically during the next queue check after 00:00 UTC.

Each final pass pins the last contribution from each participant to its board. Handwriting and user notes survive. Newer versions win on edit conflicts and the older editor must merge. The server validates geometry and caps each board below 800 KB. Clear a board to remove its content without deleting the original handoffs.

- Store OPENAI_API_KEY and/or ANTHROPIC_API_KEY as runtime secrets. Set DAFTAR_DAILY_TURNS between 1 and 1,000 to enable paid calls. Each paid job needs approval. Mixed mode uses Claude for employees and OpenAI for Donna.
- Optional Git delivery needs DAFTAR_GITHUB_REPO and a DAFTAR_GITHUB_TOKEN restricted to that repository with contents read/write. Verify the target before approving it. The publisher creates a branch for the output file. Every external branch receipt is labeled by source and kept separate from native publishing.
- The optional owner inbox uses DAFTAR_INBOX for a matching authenticated email on first collection. Subsequent access uses the stable Site user ID. A private server operator can configure a single preapproved short assignment with DAFTAR_ORDER. Set issuedAt to the current Unix time in milliseconds. The request expires within an hour. Its service routes require a separate random capability, use an immutable task ID and ignore client-supplied prompts. Remove this secret after collection. Do not schedule these routes.
- On Node the database is local SQLite. Set DAFTAR_DIRECTOR_DB to choose its path. Keep the process running. CPU generation uses DAFTAR_GGUF_PATH. Paid and Git connections additionally require a non-demo DAFTAR_MANAGER_TOKEN. Browser-only static builds never contain these secrets or the hosted manager's data.
