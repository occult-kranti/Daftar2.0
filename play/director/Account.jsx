import { Connections } from "./Connections.jsx";
import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowUpRight,
  Check,
  CloudUpload,
  GitBranch,
  KeyRound,
  Laptop,
  RotateCcw,
  Trash2,
} from "lucide-react";

const credentials = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  github: "GitHub",
};
const when = (t) => new Date(t).toLocaleString();
const counts = (item) => item.boards + " boards · " + item.jobs + " saved runs";

function Connection({ id, account, save, busy }) {
  const name = credentials[id],
    git = id === "github",
    linked = account[id],
    inherited = id === "openai" && account.bootstrapOpenai;
  const secret = useRef(),
    repo = useRef();
  const [message, notify] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const patch = {};
    const key = secret.current.value.trim();
    if (key) patch[id] = key;
    if (git && repo.current.value.trim() !== account.repo)
      patch.repo = repo.current.value.trim();
    if (!Object.keys(patch).length) {
      notify("Enter a new " + (git ? "token or repository." : "API key."));
      return;
    }
    secret.current.value = "";
    notify("");
    const ok = await save(patch);
    notify(
      ok
        ? name + " settings saved."
        : "Check your details and connection, then try again.",
    );
  }
  async function remove() {
    if (
      !confirm(
        "Remove " +
          name +
          " from this account? Pending work that needs it may stop. Revoke the credential at " +
          name +
          " separately." +
          (id === "openai" && account.owner
            ? " If an office key is configured, it will become available for future approvals."
            : ""),
      )
    )
      return;
    secret.current.value = "";
    notify("");
    const ok = await save(git ? { github: "", repo: "" } : { [id]: "" });
    if (ok && git) repo.current.value = "";
    notify(
      ok
        ? name + " personal credential removed."
        : "Could not confirm removal. Refresh and try again.",
    );
  }
  return (
    <form className="dd-credential" onSubmit={submit} autoComplete="off">
      <div className="dd-between">
        <strong>
          {git ? <GitBranch /> : <KeyRound />}
          {name}
        </strong>
        {linked && (
          <span>
            <Check /> {inherited ? "Office key" : "Saved"}
          </span>
        )}
      </div>
      {inherited && (
        <p>
          Approved OpenAI calls use the original office key. Save a personal key
          here to replace it.
        </p>
      )}
      {git && (
        <>
          <p>
            Use a fine-grained token scoped to one private repository with
            Contents read and write access. Review the branch destination in
            Assign before publishing.
          </p>
          <label>
            Private repository
            <input
              ref={repo}
              required
              autoComplete="off"
              spellCheck="false"
              defaultValue={account.repo}
              maxLength={150}
              pattern="[A-Za-z0-9_.\x2D]+/[A-Za-z0-9_.\x2D]+"
              placeholder="owner/repository"
              title="Enter owner/repository"
            />
          </label>
        </>
      )}
      <label>
        {name} {git ? "token" : "API key"}
        <input
          type="password"
          ref={secret}
          required={!linked}
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck="false"
          placeholder={
            linked ? "Leave blank to keep saved value" : "Paste securely"
          }
          minLength={10}
          maxLength={512}
          pattern="[A-Za-z0-9_.\x2D]{10,512}"
        />
      </label>
      <div className="dd-actions">
        <button disabled={busy} aria-label={"Save " + name}>
          Save {name}
        </button>
        {linked && !inherited && (
          <button
            className="dd-remove"
            type="button"
            onClick={remove}
            disabled={busy}
            aria-label={"Remove " + name}
          >
            <Trash2 /> Remove
          </button>
        )}
      </div>
      {message && <small role="status">{message}</small>}
    </form>
  );
}

function Backups({ current, api, act, busy, onRestore, refresh }) {
  const [items, list] = useState(null),
    [notice, notify] = useState(""),
    [error, warn] = useState("");
  const revision = useRef(0);
  const projectId = current.projectId;
  async function reload() {
    const number = ++revision.current;
    warn("");
    try {
      const result = await api("backups");
      if (number === revision.current) list(result.items);
    } catch {
      if (number === revision.current) {
        list(null);
        warn("Could not load snapshots. Check your connection.");
      }
    }
  }
  useEffect(() => {
    reload();
    return () => {
      revision.current++;
    };
  }, []);
  const existing = items?.find((item) => item.projectId === projectId);
  function perform(op, item) {
    if (
      op === "backup" &&
      existing &&
      !confirm(
        "Replace the snapshot of " +
          current.title +
          " from " +
          when(existing.savedAt) +
          "?",
      )
    )
      return;
    if (
      op === "dropBackup" &&
      !confirm(
        "Permanently delete the snapshot of " +
          item.title +
          " from " +
          when(item.savedAt) +
          "? The live project will stay intact.",
      )
    )
      return;
    act(async () => {
      warn("");
      notify("");
      try {
        const data = await api(op, { projectId: item.projectId });
        if (op === "restore") {
          await refresh();
          onRestore(data.projectId);
          return;
        }
        notify(
          op === "backup"
            ? "Saved " + when(data.savedAt) + " · " + counts(data)
            : "Snapshot deleted.",
        );
        await reload();
      } catch {
        warn(
          "Could not confirm this change. Reload snapshots before retrying.",
        );
      }
    });
  }
  return (
    <>
      <div className="dd-credential">
        <strong>
          <Archive /> Supabase backups
        </strong>
        <p>
          Save an encrypted snapshot of project boards and saved deliverables.
          Each project keeps one snapshot. Restoring opens a new, independent
          copy.
        </p>
        <small>
          Active project · {current.name} / {current.title}
        </small>
        <div className="dd-actions">
          <button
            className="dd-go"
            disabled={busy || !items}
            onClick={() => perform("backup", current)}
          >
            <CloudUpload />
            {existing ? "Replace snapshot" : "Save snapshot"}
          </button>
          <button disabled={busy} onClick={reload}>
            Reload snapshots
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      <h3>Saved snapshots</h3>
      {!items && !error && <p role="status">Loading snapshots…</p>}
      {!items?.length && items && <p>No snapshots yet.</p>}
      {items?.map((item) => (
        <div className="dd-credential" key={item.projectId}>
          <strong>
            {item.title}
            {item.projectId === projectId ? " · Active project" : ""}
          </strong>
          <small>
            {when(item.savedAt)} · {counts(item)}
          </small>
          <div className="dd-actions">
            <button disabled={busy} onClick={() => perform("restore", item)}>
              <RotateCcw />
              Restore copy
            </button>
            <button
              className="dd-remove"
              disabled={busy}
              onClick={() => perform("dropBackup", item)}
            >
              <Trash2 />
              Delete snapshot
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

export function Account(props) {
  const { account, used, busy, api, act, refresh, onChange, onFree } = props;
  const [backup, select] = useState(false),
    [limit, setLimit] = useState(String(account.limit || 10)),
    [notice, notify] = useState("");
  async function save(patch) {
    return act(async () => {
      try {
        await api("settings", patch);
      } catch {
        throw Error(
          "Account change unconfirmed. Check the submitted settings and refresh before retrying.",
        );
      }
      onChange();
      await refresh();
    });
  }
  async function update(e) {
    e.preventDefault();
    notify("");
    if (await save({ limit: Number(limit) })) notify("Daily limit saved.");
  }
  return (
    <div className="dd-account">
      <div className="dd-between">
        <h2>Account</h2>
        <div className="dd-actions">
          {account.owner && (
            <a href="/my-studio" target="_top">
              Open original office <ArrowUpRight />
            </a>
          )}
          <a href="/signout-with-chatgpt?returnTo=%2F" target="_top">
            Sign out
          </a>
        </div>
      </div>
      <div className="dd-choices" role="group" aria-label="Account sections">
        <button
          disabled={busy}
          aria-pressed={backup === false}
          onClick={() => select(false)}
        >
          Connections
        </button>
        <button
          disabled={busy}
          aria-pressed={backup === "env"}
          onClick={() => select("env")}
        >
          Project env
        </button>
        <button
          disabled={busy}
          aria-pressed={backup === true}
          onClick={() => select(true)}
        >
          Backups
        </button>
      </div>
      {backup === "env" ? (
        <Connections {...props} />
      ) : backup ? (
        <Backups {...props} />
      ) : (
        <>
          <div className="dd-credential dd-qwen">
            <h3>Start free with Qwen</h3>
            <p>
              No key or setup required. Qwen runs in this browser after a 491 MB
              download. Keep the tab open while it works. Chat history saves to
              your project.
            </p>
            <button disabled={busy} onClick={onFree} className="dd-go">
              <Laptop />
              Use free Qwen
            </button>
          </div>
          <h3>Personal API keys</h3>
          <p>
            Optional for paid chat and background assignments. OpenAI and
            Anthropic bill your own accounts for approved work. Each employee
            response uses a turn. Set spending limits with your providers too.
            Changing a credential may require resubmitting pending assignments.
          </p>
          <form className="dd-credential" onSubmit={update}>
            <div className="dd-between">
              <strong>Daily paid turns</strong>
              <small>
                {used || 0} used · {account.limit || 0} allowed · Resets at
                00:00 UTC
              </small>
            </div>
            <div className="dd-quota">
              <input
                aria-label="Adjust daily turns"
                type="range"
                min="1"
                max="360"
                value={Number(limit) || 1}
                onChange={(e) => {
                  setLimit(e.target.value);
                  notify("");
                }}
              />
              <input
                aria-label="Daily turn limit"
                type="number"
                required
                min="1"
                max="360"
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value);
                  notify("");
                }}
              />
              <button disabled={busy || Number(limit) === account.limit}>
                Save limit
              </button>
            </div>
            <small role="status">
              {notice ||
                "Choose 1–360 turns per day. Token prices vary by model."}
            </small>
          </form>
          <div className="dd-providers">
            {["openai", "anthropic"].map((id) => (
              <Connection
                key={id}
                id={id}
                account={account}
                save={save}
                busy={busy}
              />
            ))}
          </div>
          <Connection id="github" account={account} save={save} busy={busy} />
        </>
      )}
    </div>
  );
}
