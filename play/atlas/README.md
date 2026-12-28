# Engineer Atlas task canvas

[Open your canvas](https://daftar.occultkranti.com/?theme=atlas) · [Use only this device](https://daftar.occultkranti.com/guest?theme=atlas)

The first link opens your project if signed in. Otherwise, you can work on the device or sign in with ChatGPT. The second link always opens device mode.

## Work on the canvas

- Choose **New task** or press **T**. Check the brief, execution method, team and cost before starting. When a custom brief has no configured project provider, it opens the device panel. A first Qwen run downloads about 491 MB. Keep the tab open for device work. Queued background work runs independently of the tab.
- Choose **Note** or press **N**. You can also double-click empty space. Save a note with Ctrl+Enter or Command+Enter. Open it and choose **Use as task** to review the text as a brief. This does not start a paid run.
- Drag empty space to pan. Scroll or pinch to zoom. **F** fits all cards and **0** restores 100% zoom. Select a task card to open the run or its saved result. **R** opens run history.
- Drag cards to rearrange them. Task positions are per project in the current browser. Canvas notes are stored on Donna’s board using the existing `[Atlas] ` prefix. Their text and placement follow the board. The canvas loads these notes and the current project's runs, leaving the full board available from the menu.
- Use the Daftar menu for whiteboards and Classic. Signed-in users can also switch projects, import chats or open account connections. **Donna** opens chat and project actions.

## Project context

- **Import chats** reads extracted ChatGPT and Claude conversation JSON, Markdown or text on the device. Add up to eight files within 16 MB. Search, select up to eight chats and edit the last 4,000 characters of each. Only saved excerpts and titles go to Donna’s project board. Inspect for sensitive content before saving. Automatic masking has limits. Closing the panel clears unpinned import data. Deleting a note does not erase past prompts, saved outputs or backups.
- The **Chat** and **Assign** board toggles are off by default. Turn them on when the model needs recent relevant notes. Recent completed work in the active project can enter the model context even when notes are off. **Quick** uses one phase and one round. **Design** uses three by five and **Full** uses twelve by five. With two specialists plus Donna these plans require 3, 45 and 180 model calls respectively. The two-minute limit is per turn. A daily limit can stretch the work over multiple days.
- Under **Account → Connections**, sign in to Daftar with ChatGPT and configure separate OpenAI and Anthropic API keys if you want mixed assignments. In mixed mode OpenAI runs Donna and Claude runs the specialists. Sign-in provides identity only. Third-party Claude account sessions and private browsing history are unavailable. See the [OpenAI sign-in guide](https://help.openai.com/en/articles/20001410-sign-in-with-chatgpt), [ChatGPT export guide](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts), [Anthropic authentication rules](https://code.claude.com/docs/en/legal-and-compliance) and [Claude export guide](https://support.claude.com/en/articles/9450526-export-your-claude-data).
- Connect one private GitHub repository. **Assign → Review commits** reads up to six recent subjects and commit IDs. Pin a single reference or approve a snapshot. A changed branch head requires a fresh review. Context and delivery are separate choices. Git export publishes the final text file to a new branch using the reviewed destination. It may trigger your existing workflows. It does not check out the repository, merge code or deploy a game.

## Hosting connections

**Account → Project env** accepts Cloudflare account credentials, hosted Supabase URL and publishable key, and named custom values grouped by service. Temporary is the default and clears on leaving this panel. Choose **Save in encrypted project vault** before adding a value to keep it across sessions. Account-level OpenAI, Claude and GitHub connections are managed separately. Project values do not override the office’s own server configuration, become prompts, enter snapshots or appear in downloads.

**Setup templates for other apps** provides starter names for game hosting, R2, monitoring, speech, rendering, operations and commerce. Select a name to configure it. You can also download a placeholder file or pin a list of names to Donna’s board for planning. Each external service needs its own adapter to do work. Custom values never authorize arbitrary outbound URLs.

Test checks Cloudflare Worker listing or Supabase Auth settings. To transfer a custom secret to an existing Worker, select the variable, review the named Worker and type the requested confirmation. Reviews expire after two minutes and are single-use. The receiving Worker can read the secret and Cloudflare may deploy a new version. Deleting it here leaves the destination copy intact. Revoke access at the provider when needed. The hosted vault holds up to 32 entries and checks total request and encrypted sizes. The server holds the encryption keys.

## Test the release

Run `npm test`, `npm run build`, `npm run pages`, then `node play/studio/site-build.mjs --public-office`. Run `node play/atlas/verify-canvas.mjs` against the compiled Worker. Set `SHOTS` to an absolute directory for screenshots. The harness uses test identities and a disposable database. It checks account and device views, note handoffs, task placement, a queued project report, opening a saved result, project settings and Classic switching without making paid calls.
