# Daftar online

The public entry is [daftar.occultkranti.com](https://daftar.occultkranti.com). It has its own database and sign-in client. The earlier owner-only office retains its original audience, projects, handoffs and queue.

## Using Donna

1. Sign in with ChatGPT. Press **T** or select **Talk to Donna**.
2. Use **Account** to connect your own OpenAI or Anthropic API key. The site owner can use the office key. Your ChatGPT subscription does not provide API usage. The daily allowance defaults to 30 paid calls and can be set between 1 and 360. It resets at midnight UTC. Set provider billing limits too.
3. **Chat** supports text and browser speech when available. For a job that can run with the tab closed, use **Assign**. Review your brief, phase goals, roles, board context and total calls before approving. Confirm the job appears in **Runs** before leaving. Choosing five specialists, twelve phases and five rounds consumes up to 360 calls including Donna. Timed-out responses can still be billed. The worker pauses uncertain requests for review.
4. Connect a private repository and a fine-grained Contents read/write GitHub token under **Account** for optional Git delivery. Review the exact repo and base revision, then approve publishing for that assignment. Delivery creates a branch containing the output file. Generated code is not automatically executed or merged.
5. **Boards** stores employee notes and drawings. Account → Backups creates an optional encrypted Supabase snapshot of all boards and completed deliverables for one project. A snapshot is capped at 80 outputs and 5.9 MB before encryption. The list shows the newest 100 snapshots. Restoring creates a separate company and project, with no credentials, billing approvals or scheduled tasks.
6. Remove keys in Account when no longer needed. Changing credentials invalidates outstanding approvals. A provider request already transmitted cannot be recalled. Sign out before leaving a shared computer. Guest work and the device panel stay in this browser profile.

## Hosting boundaries

- The public build uses a dedicated Cloudflare-backed ChatGPT Site with a custom hostname and D1. Only a trusted Sites gateway may issue the authenticated user and email headers. Never publish this Worker directly on an untrusted HTTP origin. The public entry point forces per-account isolation and disables the private commission routes.
- Anonymous visitors can try the office and local Qwen. The first inference downloads approximately 491 MB. Local inference needs a running tab, a supported browser and sufficient device memory.
- Keep the provider vault key, snapshot encryption key and queue signing key independent. The Worker decrypts credentials only on the server. Back up server secrets through an approved secure system before replacing them. Changing encryption keys without migration makes existing ciphertext unreadable.
- D1 is the operational record. Supabase receives encrypted backups through a dedicated edge function using a separate high-entropy service capability. Its table has no client read/write privileges. The server can decrypt snapshots. See [privacy](https://daftar.occultkranti.com/privacy).
- Supabase Cron invokes a signed queue endpoint every minute. The deployed job uses the underlying Site origin for continuity during DNS changes. The SQL example uses the public hostname. Only the first valid timestamp is accepted. Each check performs up to four sequential units, stopping when idle or after the dispatch time window. Per-turn deadlines and queue leases are independent. Periodic checks are not a completion-time guarantee.
- The alternative standalone Cloudflare schedule in cron.mjs uses a separate queue credential. It is not active in the public deployment. Do not run both schedules together.

## Reproducing the build

Use Node 24 and npm. The browser harness uses a loopback server with synthetic identities and no live provider credentials.

```sh
npm ci
npm test
npm run build
npm run pages
node play/studio/site-build.mjs --public-office
CHROMIUM=/usr/bin/chromium node play/director/verify-public.mjs
```

Publish the worker and migrations from dist/web under the dedicated Site manifest. The private edition uses dist/site. Never copy an env file into either bundle. Use the platform's managed secrets for DAFTAR_INBOX, DAFTAR_STUDIO, OPENAI_API_KEY, DAFTAR_VAULT_KEY, DAFTAR_SUPABASE, DAFTAR_BACKUP_ACCESS, DAFTAR_BACKUP_KEY and DAFTAR_PULSE_KEY. DAFTAR_STUDIO is the original owner-only URL. The two encryption keys and queue signing key are independent 32-byte random values encoded as hex.

For a new Supabase project, install the snapshots schema, deploy the edge function with its digest marker replaced by the SHA-256 hex digest of the backup access capability, and enable the scheduled job only after creating its dedicated Vault entry. The edge function checks its own capability. No service-role token is needed in browser code or Site configuration. A live restore check should use disposable sample records and confirm deletion afterward.

Check /api/status, /api/session, the sign-in redirect and the director_pulse timestamp. A guest must receive HTTP 403 for account, job and scheduling actions. If the pulse stops, inspect the scheduler status and HTTP response code without logging headers, request bodies, access keys or private task content.

## Engineer Atlas release

Run the complete ordered migration journal including 0003_connections. The new tables hold project-bound encrypted connections and short-lived single-use Worker transfer approvals. These routes require the public office, server-supplied identity and matching request origin. No additional global provider keys are required for this migration. Preserve DAFTAR_VAULT_KEY across releases. Changing it without re-encrypting old data can make saved credentials unreadable.

See the [Atlas guide](../atlas/README.md) for gesture controls, temporary and persistent project variables, export limits, chat privacy and release tests.
