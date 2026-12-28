# Local model planning

The default server makes no inference calls. A manager can enable one of two backends. Both serve POST /api/work/plan with a JSON object containing employee and prompt. The existing Ollama mode uses DAFTAR_OLLAMA_MODEL and a trusted local daemon, as described in ROUNDS.md. The optional direct CPU mode below takes precedence when DAFTAR_GGUF_PATH is set. It needs no Ollama daemon.

## Reproduce the CPU run

On Linux x86-64 with Node 24, start in projects/daftar-office/play/backend. Keep the model and its optional native dependency outside the project. Only use a private directory under your control. The following downloads Qwen's [Qwen2.5-0.5B-Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) and installs the [node-llama-cpp](https://node-llama-cpp.withcat.ai/) prebuilt CPU package. No global installs, package lifecycle scripts, runtime compilation, model uploads or hosted inference. The tar override addresses npm advisories in the default transitive package set. The isolated install reported zero known vulnerabilities after the override.

```sh
set -eu
model_dir=$(mktemp -d)
(
  cd "$model_dir"
  printf '%s\n' '{"private":true,"overrides":{"tar":"8.2.3"}}' > package.json
  npm install --ignore-scripts --no-fund --omit=optional --save-exact node-llama-cpp@3.22.5 @node-llama-cpp/linux-x64@3.22.5
  npm audit --omit=optional
  curl --fail --location --max-filesize 495000000 -o model.gguf \
    https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf
  echo '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db  model.gguf' | sha256sum -c
)
NODE_PATH="$model_dir/node_modules" DAFTAR_GGUF_PATH="$model_dir/model.gguf" node planner-live.mjs
```

Use the same two environment variables on the Play server process to enable CPU planning in the office. Run the regular node --test *.test.mjs suite without model variables so disabled-mode tests see the default configuration. The server verifies the 491,400,032-byte model by SHA-256 on first use. It retains the weights in memory and creates a new context per request. The model uses three CPU threads, a 4096-token context, greedy decoding, a 512-token generation limit, and a grammar requiring inspect, change and verify text. The direct path adds relevant bundled restart fixture facts to restart or checkpoint prompts. It uses the employee focus, up to four scoped memories and the current skill list. No model output can expand the set of tools.

## What was observed

The live test starts a private loopback HTTP server backed by fresh in-memory SQLite. It submits a synthetic restart request, verifies a three-step proposal mentioning a checkpoint, checks there are still no jobs, then binds that proposal to an unapproved draft. Two cold runs of the final prompt took 5.006 s and 11.513 s to return the plan. The model generated a verification step about preserving checkpoint 7 on a second run. The first two steps were repetitive. The runtime emitted a warning about the control token for the end of a sentence. Neither run invoked tools or incurred an external API charge. These two measurements do not establish p95 or general planning quality.

Earlier prompt trials produced duplicate text, copied an unrelated layout example, or returned punctuation. Validation rejects duplicate and punctuation-only steps. Plausible but wrong classifications remain possible. Read the proposed family and deterministic tool checklist before approving. Manual proposals cannot execute. The live test covers the restart case only. The model and its packages are deliberately excluded from Git.
