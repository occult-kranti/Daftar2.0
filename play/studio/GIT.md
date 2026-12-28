# Reviewed Git export

Use the **Export to Git** button with 1–40 text files. Expand each filename to inspect the exact snapshot. If the studio changes while review is open, close and reopen to capture the new revision. The file limit is 256 KiB each and 1 MiB total. Relative paths only. Hidden components, directory traversal, duplicate names, common secret formats, disallowed control characters and nonportable device names are rejected. The credential screen is a heuristic. Read all files before approving.

## GitHub from the browser

1. Open the trusted app directly on HTTPS or localhost. Use a repository you control with an existing commit and permission to create branches. Review its push workflows and app integrations. A new branch can trigger automation. Public repositories expose all uploaded content.
2. Create a short-lived [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new). Restrict it to the selected repository. Grant repository **Contents** read and write and the required metadata access. Do not grant Actions or workflow permissions. The app can check the token format but cannot verify the full scope you chose.
3. Enter owner/repository and the token. **Review destination** uses the GitHub REST API to read the repository, visibility and base commit. No artifact leaves the browser during that check. The app keeps the token in memory for this review, clears the input, and sends it only as authorization on requests to api.github.com with redirects refused. Never put tokens in URLs, files or build variables. Do not save this token in the browser's password manager. Use a trusted device and avoid untrusted extensions or hosted scripts.
4. Check the exact repository, visibility, base, new branch and folder. Confirm the checkbox and choose **Create branch** within three minutes. GitHub receives a new tree with the reviewed files in a unique directory, one commit with the reviewed parent, and one create-only branch reference. No default-branch update, force push, merge, pull request or deployment is performed by Daftar.
5. Open the success link to review the files. Revoke the token after use. If the connection fails, check the branch before trying again. Tree or commit objects may already have reached GitHub even if branch creation fails. The app never retries or overwrites an existing branch.

## Optional local repository

A server operator can provide a separate trusted bare repository on a POSIX host with Git. Do not use a checkout, the application repository or an untrusted Git configuration. Give the service user exclusive write access. For a new, empty, non-public export archive, a local example is

    git init --bare "$HOME/daftar-exports.git"
    DAFTAR_EXPORT_REPO="$HOME/daftar-exports.git" npm start

Keep this repository outside the application directory and any web root. Protect the server with its manager authentication and TLS. With the feature configured, a manager can choose **Local Git repository**. Local review sends the snapshot to this server and gets a single-use, three-minute ticket. The ticket is bound to manager, workspace, repository and new branch. Up to twelve outstanding snapshots are retained in process memory. An expired ticket is unusable and removed on the next export request. Server restart discards all tickets. A managed multi-instance deployment needs sticky routing or a shared ticket store.

Confirmation creates a root commit on a new local branch using Git plumbing with no shell, worktree, hooks, parent commit or remote push. The new branch is created only if the reference is absent. Read it with git show or a local Git viewer. Exported text remains untrusted. Inspect it before opening or running it.

## Integration and checks

Render the named Publish component with files containing path and content, an optional local-only headers function from the studio, and local set true for server builds. The component imports its own CSS. In the existing Node server import handleGit from ./studio/git-local.mjs and dispatch it before static routing inside the authenticated request handler.

    if (req.url.startsWith('/api/studio/git/') && await handleGit(req, res, actor(req))) return

Run from the project directory.

    node --test play/studio/git.test.mjs
    node play/studio/git-browser.mjs

Browser tests use Chromium at /usr/bin/chromium or CHROMIUM. They bundle the component in memory and intercept all traffic. Unit tests use synthetic credentials, mocked GitHub, an in-memory local router and simulated Git plumbing. They do not verify live repository permissions, provider quotas or deployment configuration. No private content or real credentials are needed.
