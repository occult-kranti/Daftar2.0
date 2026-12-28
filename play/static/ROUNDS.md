# Daftar 2 · Portable office

## Phase 8 · Browser delivery

**1.** Built a four-task, localStorage-backed draft and approval prototype. A Node storage fixture verified persisted document retrieval.

**2. Review against the office contract**

1. Draft accepts unknown staff. Validate the six role IDs.
2. Output only repeats the brief. Produce a bounded department handoff.
3. One status transition omits independent review and release. Preserve every gate.
4. Receipt has no checks. Record verifiable evidence and a content digest.
5. A stringified checkpoint proves nothing. Actually run the broken and corrected policies.
6. Floor validator misses duplicates. Enforce integer bounds and uniqueness.
7. Ledger lacks acceptance history. Derive totals from durable events.
8. Old revisions can approve. Require the expected revision on every transition.
9. Repeated commands create duplicates. Record command identity.
10. Interface lacks memory and skill history. Preserve scoped observations and accepted checklists.

**3.** Rebuilt with six role profiles, a status graph, blocked fixture recovery, evidence, local release, revisions, review handoffs, cost records and event-backed memory. Four Node checks passed.

**4. Stress review**

1. Parallel tabs can lose writes. Serialize under a named Web Lock.
2. A disabled storage API stops all work. Offer explicit session-only fallback.
3. A failed quota write may appear successful. Reject the command without publishing its result.
4. Large layouts inflate every state response. Retain source geometry only in storage.
5. No planning route. Offer a deterministic checklist with explicit attribution.
6. Audit lists grow indefinitely. Bound versions, receipts and recent memory.
7. Viewing state exposes submitted source. Keep raw summary material in the local job only.
8. Layout checks lack a stable source reference. Bind the approved coordinates to the receipt.
9. Revision and handoff behavior is untested. Exercise both transitions end to end.
10. Ambiguous errors can conceal corrupted stored values. Validate board version shape before a write.

**5. Freeze.** Added deployment-path storage, Web Locks with same-tab serialization fallback, explicit ephemeral mode for unavailable storage, bounded history, six department templates and layout fingerprints. The latest 512 command keys and 300 notes are retained. Each job supports 12 revisions. State excludes raw summary input and geometry. The document is available as artifact.text. A SHA-256 digest detects accidental artifact changes and carries no authorization. Eight tests passed. The standalone minified ES module measured 12.8 KiB. No service fee applies. Offline checklists and document templates do not perform external actions or research. Browser storage is origin-local and clearing site data deletes the board.

## Phase 9 · Private source summarization

**1.** Added a two-sentence extractive path and tested receipt generation. Nine checks passed with no external dependency.

**2. Review**

1. Leading sentences can bury the conclusion.
2. Splitting on periods ignores Japanese sentence endings.
3. Short notes can be repeated without qualification.
4. Numbers and decision constraints have no priority.
5. A key reservation can disappear even when the leading claim survives.
6. Duplicate observations crowd out useful facts.
7. No distinction between compression and an unchanged short source.
8. Missing capability information prevents a meaningful browser AI choice.
9. No browser-native summarization path is available.
10. The receipt cannot link each excerpt to its source span.

**3.** Rebuilt the extractor around locale-aware sentence boundaries. It ranks evidence by prompt relevance, numeric claims and caveats, then restores source order. Integrated the [Summarizer API](https://developer.chrome.com/docs/ai/summarizer-api) only for explicitly requested, approved summaries. Eleven tests passed, including a mocked opt-in browser session.

**4. Stress review**

1. A hanging availability probe can stall the editor.
2. An unfinished model operation can block the browser write lock.
3. A late-created model may leak resources after cancellation.
4. A failing session cleanup can erase a useful fallback.
5. Invented figures can pass the output length check.
6. A missing qualification can reverse a source claim.
7. A short unchanged text needs an honest disclosure.
8. An explicit summary revision should influence the next request.
9. The source needs an integrity reference without exposing the full input in state.
10. Node fixtures cannot confirm same-origin reloads, tab races, native availability or transfer size.

**5. Freeze.** Availability probes time out after 2 seconds. Approved native summary work has a 30-second session budget. A downloadable model requires both explicit opt-in and browser user activation. Session failure, unsupported numeric literals or a lost caveat marker trigger a labelled extractive fallback. Excerpts use offsets into the trimmed source in UTF-16 units. The supplied source and browser board remain in the current deployment's local browser storage. Generated summaries still require human review. The marker checks do not establish factual equivalence.

Run `node --test play/static/static.test.mjs` and `node play/static/browser.mjs` from the project root. Fourteen tests passed. Chromium persisted two simultaneous tab writes, retained the board on reload and isolated another deployment path. After disabling networking, 20 approval and artifact-read pairs had 26.9 ms p95 on the test host. The isolated ES module measured 16,235 B minified and 7,189 B gzip. No external requests or paid calls occurred. Chromium reported the native API unavailable. Native session success and failure paths used test doubles. No model download or native quality claim.

### Interface and limits

- `request('state?employee=inez')` reports providers, jobs, profile, skills, memory, budget and storage mode. If storage is memory only, leaving the page loses data.
- `request('capabilities')` probes the browser without starting a session. Use `native: true` only after explicit consent at summary draft time. A supporting browser may fetch an on-device model package when the user approves the job. No prompt, input document, credentials or board data is posted by this module.
- `request('command', body)` supports draft, approve, fixture, meeting, review, accept, ship, archive, revise, handoff, cap and retire. Use a new idempotencyKey per command and expectedRevision on each order mutation. Handoffs take to and optional note. Revision requires note. Source is limited to 3,000 characters and prompts to 1,200.
- `request('artifact/'+job.id)` returns text, manifest, model and digest for export. `request('plan',body)` returns a deterministic checklist.
- A browser-local board is a single-user workspace. It cannot access the server's jobs or issue paid requests. Use Web Locks for tab coordination where available. Without Web Locks, the fallback serializes within a tab and checks for stale data before writing. It cannot guarantee simultaneous cross-tab writes.

**Integration check after the panel became available.** Returned source notes to the local manager for direct comparison against the summary. Earlier notes about omitting raw source from state apply only to the intermediate API. The downloadable summary artifact contains source excerpts and a source digest, with no extra copy of the entire input. Kept non-writing tasks out of provider-specific UI, and exposed live activity during an opted-in browser model attempt. Rechecked 14 Node cases and the offline browser flow. Final isolated module measured 16,562 B minified, 7,326 B gzip, 12.1 ms p95 approval and retrieval over 20 local samples.
