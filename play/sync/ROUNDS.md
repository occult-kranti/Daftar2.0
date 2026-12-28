# Phase 10 · Shared floor
Scope is the standalone Play service. Rebuild the module with `npx esbuild play/sync/client.js --bundle --format=esm --outfile=dist/sync.js` from the project and run `node --test play/sync/sync.test.mjs`. Integrated builds are tracked separately.

### Round 1 · Implement the wire
A loopback WebSocket hub authenticates a demonstration role, writes a whole floor to Y.Map, stores ordered comments in Y.Array and broadcasts cursor coordinates. The browser adapter delivers snapshots by callback. One integration test passed against two actual socket clients. An unminified ES module bundle weighed 993 B.

### Round 2 · Review against the research and the floor
|Failure|Why the player notices it and how to repair|
|---|---|
|1. Whole floor replacement|Simultaneous edits erase other people's rooms. Keep a Yjs entry per room and tile.|
|2. No concurrent edit guard|Two managers can silently disagree about a doorway. Verify each changed location against its expected prior value and surface conflicts.|
|3. No replica|A JSON snapshot misses the document update mechanism. Apply binary Yjs changes to a browser replica, retaining server-side write validation.|
|4. Arbitrary object persistence|An invalid layout can place a worker outside the 64 × 40 board. Enforce the geometric constraints in Phase 1.|
|5. Unstructured text payloads|A comment can impersonate commands or carry a large object. Follow MetaGPT's typed handoff principle and permit only bounded text, with server-assigned attribution.|
|6. Self cursor|The player's own cursor appears as a second participant. Filter it by connection ID.|
|7. Lone cursor snapshot|An update displaces every other onscreen participant. Track peers independently and remove disconnected cursors.|
|8. Missing stable ownership boundary|Any local loopback user can become manager. Provide explicit role credentials and keep demo auth local only.|
|9. Lost receipt on network drop|A send attempt looks identical to an accepted write. Follow ReAct's observation step and wait for the authoritative response.|
|10. No session recovery|A dropped tab remains offline until a manual reload. Restore the replica after reconnect, with no automatic command replay.|

### Round 3 · Rebuild for convergence
The floor now uses a Y.Map per document, with one key per room and occupied tile. Clients propose typed deltas with the prior value. The server validates an entire candidate floor and broadcasts accepted Yjs bytes to replicas. Independent changes merge and an overlapping stale change returns the existing floor. A Y.Array carries server-attributed comments. A separate cursor stream carries no authority. The browser tracks connection IDs, throttles coordinates, restores from a fresh document on reconnect and never replays a pending mutation. Optional explicit credentials gate both HTTP and upgrade paths. Five tests passed, including simultaneous changes from two sockets and viewer denial. Browser bundle size increased to 231.5 KiB unminified with Yjs.

### Round 4 · Stress review
|Failure|Revision for round 5|
|---|---|
|1. Volatile floor|Server restart discards successful edits. Save canonical snapshots before broadcast and test restart.|
|2. Unlimited history|A long shift retains every comment. Cap at 100 entries, bounding text to 500 UTF-16 units.|
|3. Deleted Yjs metadata|A long-lived room accumulates old IDs. Rebuild documents after a bounded number of writes and resync clients.|
|4. Unbounded write rate|Cursor floods amplify across clients. Add connection, rate and message limits.|
|5. Backpressure|A slow viewer can buffer an unbounded stream. Disconnect lagging peers and allow a clean join.|
|6. Stuck presence|A dead connection holds its cursor indefinitely. Add ping and timeout cleanup.|
|7. Failure loops|A malformed access key can break client startup. Validate credentials before connecting and stop retrying explicit denials.|
|8. Optimistic UI gaps|Late replies can visually undo a second pending draft or reset valid comments. Bind receipts to their individual requests and hold intermediate local echoes.|
|9. No real browser proof|Socket tests omit browser protocol negotiation and URL parsing. Bundle and run two separate headless Chromium pages.|
|10. No load data|The cost of initial sync, edit fan-out and retained bytes is unknown. Measure a fixed local sample and record scope and limits.|

### Round 5 · Freeze the local collaboration contract
Rebuilt the socket hub with role-checked write admission, canonical SQLite snapshots committed before broadcast, fresh Yjs metadata every 256 updates, heartbeat cleanup and a 32-client limit. Default storage is `.sites-runtime/shared-floor.sqlite` relative to the launch directory. The latest 100 comments survive restart. The client distinguishes acknowledgement, conflict, disconnect and denied access, and waits to reconcile local edits until the last pending response.

**Measured checks** with Node 24.22.3 and local Chromium, no game renderer or external services in the harness.

- `node --test play/sync/sync.test.mjs` passed 10 of 10 checks. One test sent 260 comments through 10 manager sockets, verified a live viewer across compaction, then compared a late viewer's retained history. Other cases exercised concurrent edits, forged writes, bounds, stale conflicts, persisted restart, origin, explicit credentials and rejected path changes.
- `node play/sync/browser.mjs` bundled the client and opened isolated manager and viewer pages. Both saw 20 identical edits and a shared comment. The manager saw the viewer's world-space cursor. A forced disconnect rejoined both pages. The two runs measured local receipt p95 of 21.2 ms and 5.9 ms over 20 sequential tile changes each including browser polling, with both pages connected in 490 ms and 463 ms respectively. These were in-memory runs without external latency. The isolated minified module weighed 80,493 B or 25,090 B gzip.
- No model or hosted collaboration charges. Renderer frame rate and draw calls are measured in Play rather than this module.

### Integration
Attach `attach(server, {validate: inspect})` once to the same Node HTTP server that serves Play and check `actor(req)` before work routes. Supply an optional SQLite `path`, including `:memory:` for tests. The office has six fixed 12 × 9 room footprints. The parent validator can reject an edit that blocks the entrance or a desk. Every write checks its expected previous cells. Disjoint changes commute. A conflict rejects the entire proposed change and restores the authoritative layout. Locally unsent edits are never replayed automatically.

Import `connect({onRole,onLayout,onPresence,onComments,onStatus})` from `client.js`. The result exposes `publish(layout)`, `comment(text)`, `cursor(worldX,worldY)` and `close()`. A true return on publish means queued or unchanged. Render only the confirmed shared floor from onLayout. Show the conflict or invalid status to the manager. The first connection leaves the seed floor unchanged when no shared floor exists. Render comments as plain text. Include `headers()` in work API fetches.

**Local identity limits.** With neither token configured, direct loopback access at localhost or 127.0.0.1 is a trusted manager. The `?viewer=1` link previews the read-only interface. Any trusted local user could omit that query. For distinct privileges set independent, private, randomly generated `DAFTAR_MANAGER_TOKEN` and `DAFTAR_VIEWER_TOKEN` values of 24–128 URL-safe alphanumeric, underscore or dash characters. Setting either variable disables implicit manager access. Open the manager tab with `/#access=<manager-token>` and viewer tab with `/?viewer=1#access=<viewer-token>`. Never give a viewer a manager secret. The client removes the fragment and retains the token only in page memory, so refresh requires the corresponding credential again. Keep Authorization and Sec-WebSocket-Protocol out of logs. Restart to rotate tokens.

This is one local workspace with role-level identities. A socket ID distinguishes simultaneous cursor sessions. The role tokens do not identify individual employees. Do not expose the demo over a proxy. Direct origin checks intentionally fail closed on a mismatched origin. No hosted Clerk or Liveblocks deployment has been configured. Keep job approvals, money, provider evidence and capability grants outside this document.
