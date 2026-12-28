# Engineer Atlas

[Sign in to the office](https://daftar.occultkranti.com/?theme=atlas) · [Try the floor as a guest](https://daftar.occultkranti.com/guest?theme=atlas)

Use **Atlas** or **Classic** in the top bar to change the theme. On a small screen Classic is in the office menu. The browser remembers your selection. An explicit theme link overrides the saved preference for that visit. Account work continues across switches. Finish device work first.

## Work from the floor

- Walk with WASD, arrows or a tap. Drag to pan. Scroll or pinch around the point under your fingers. **F** fits the sheet, **H** selects the hand, **V** returns to walking and **N** places a note. **Find me** recenters the player.
- Select someone on the plan or the roster to see their last assignment, open their whiteboard or give them a brief. **T** opens Donna. **C** opens projects and **R** opens saved runs. Guest play uses the device panel.
- A pin is a note prefixed with `[Atlas]` on Donna’s board. Moving or removing that note moves or removes the pin. The office reads only those pins when loading the drawing. Open a pin to use its text as a brief. Review before queuing. Use the hand tool to pan beyond the edges of the building. The manager walks only inside the office.
- **Import chats** reads extracted ChatGPT and Claude conversation JSON, Markdown or text on the device. Add up to eight files within 16 MB. Search, select up to eight chats and edit the last 4,000 characters of each. Only saved excerpts and titles go to Donna’s project board. Inspect for sensitive content before saving. Automatic masking has limits. Closing the panel clears unpinned import data. Deleting a note does not erase past prompts, saved outputs or backups.
- The **Chat** and **Assign** board toggles are off by default. Turn them on when the model needs recent relevant notes. Recent completed work in the active project can enter the model context even when notes are off. **Quick** uses one phase and one round. **Design** uses three by five and **Full** uses twelve by five. With two specialists plus Donna these plans require 3, 45 and 180 model calls respectively. The two-minute limit is per turn. A daily limit can stretch the work over multiple days.
- Under **Account → Connections**, sign in to Daftar with ChatGPT and configure separate OpenAI and Anthropic API keys if you want mixed assignments. In mixed mode OpenAI runs Donna and Claude runs the specialists. Sign-in provides identity only. Third-party Claude account sessions and private browsing history are unavailable. See the [OpenAI sign-in guide](https://help.openai.com/en/articles/20001410-sign-in-with-chatgpt), [ChatGPT export guide](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts), [Anthropic authentication rules](https://code.claude.com/docs/en/legal-and-compliance) and [Claude export guide](https://support.claude.com/en/articles/9450526-export-your-claude-data).
- Connect one private GitHub repository. **Assign → Review commits** reads up to six recent subjects and commit IDs. Pin a single reference or approve a snapshot. A changed branch head requires a fresh review. Context and delivery are separate choices. Git export publishes the final text file to a new branch using the reviewed destination. It may trigger your existing workflows. It does not check out the repository, merge code or deploy a game.

## Hosting connections

**Account → Project env** accepts Cloudflare account credentials, hosted Supabase URL and publishable key, and named custom values grouped by service. Temporary is the default and clears on leaving this panel. Choose **Save in encrypted project vault** before adding a value to keep it across sessions. Account-level OpenAI, Claude and GitHub connections are managed separately. Project values do not override the office’s own server configuration, become prompts, enter snapshots or appear in downloads.

**Setup templates for other apps** provides starter names for game hosting, R2, monitoring, speech, rendering, operations and commerce. Select a name to configure it. You can also download a placeholder file or pin a list of names to Donna’s board for planning. Each external service needs its own adapter to do work. Custom values never authorize arbitrary outbound URLs.

Test checks Cloudflare Worker listing or Supabase Auth settings. To transfer a custom secret to an existing Worker, select the variable, review the named Worker and type the requested confirmation. Reviews expire after two minutes and are single-use. The receiving Worker can read the secret and Cloudflare may deploy a new version. Deleting it here leaves the destination copy intact. Revoke access at the provider when needed. The hosted vault holds up to 32 entries and checks total request and encrypted sizes. The server holds the encryption keys.

## Review record

[Five drawing and interaction passes](plan-review.md) · [Five context and Git passes](../director/context-review.md)

| Integration pass | Change | Verification |
|---|---|---|
| 1 | Split theme loading, reuse portraits, connect both office modes, add project routing and the D1 migration | Existing welcome, guest, owner and member browser flows |
| 2 | Add revision-checked floor pins, dual chat import, assignment presets, Git preview and per-project environment controls | Pin after reload, removal, preset turn counts, independent chat selection, duplicate checks and account isolation |
| 3 | Remove Classic badge styling on the dark roster, tune mobile controls, add service templates and opt-in name handoffs | Browser checks at 320, 375, 390, 1024 and 1440 pixels and example manifest tests |
| 4 | Fetch pins separately, pause hidden UI polling, move zoom updates out of React and add interruptible focus motion | Full-screen wheel trace exposed costly vector repaints |
| 5 | Separate grid and drawing layers, reuse the transformed floor while moving, restore vector detail after settling and respect reduced motion | Recheck grid coverage, movement, focus, pin-to-brief, theme switching and isolated imports |

Run `npm test`, `npm run build`, `npm run pages`, then `node play/studio/site-build.mjs --public-office`. Run `node play/director/verify-public.mjs` for Classic and `ATLAS=1 node play/director/verify-public.mjs` for the Atlas browser suite. Set SHOTS to an absolute directory for captures. Tests use synthetic local identities and mock paid providers. The short wheel trace measures animation frame scheduling in headless Chromium. It is not a physical-device or 200-person benchmark.

### Release measurements

The build passed 206 Node tests. The Atlas browser suite checked 1440 × 900, 1024 × 768, 390 × 844, 375 × 812 and 320 × 619. There were no page exceptions or measured horizontal overflow in the tested layout regions. In the 1440 × 900 synthetic wheel test the six-person floor rose from 20 to 58 frames per second, with the 95th percentile frame interval falling from 83.4 to 16.8 ms over 48 intervals. The browser loaded approximately 438 KiB of JavaScript by the first view in the hosted test harness. Local and browser-only builds use different bundles. The portable test created, verified and downloaded a local extractive artifact.
