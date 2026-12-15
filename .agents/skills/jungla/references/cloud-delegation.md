# Cloud Delegation (`claude --cloud` now, `agy --remote-agent` when Antigravity returns)

> 2026-12-15 (owner decision): Antigravity is out of quota until about 2026-12-19, so the Jungla delegates to `claude-cloud` (`claude --cloud`, Sonnet via `JUNGLA_CLOUD_MODEL`). Do not launch `antigravity-remote` until the owner confirms it is back; the Antigravity notes below stay for then.

Heavy ticket implementation (cloning, `bun install`, builds, typechecks, test suites, lint, and PR creation) can be delegated 100% to a managed Linux cloud devbox (Claude Code cloud now, Antigravity Remote later) through `scripts/cloud-worker.sh`, keeping zero local coding worktrees and zero heavy builds on the owner's Mac.

All per-project values come from `jungla.conf`, so the exact same wrapper and reference drop into sibling guild repositories (`upex-dojo`, `upex-my-mentor`) by editing only `jungla.conf`.

## Configuration (`jungla.conf`)

| Variable | Role | Example (`upex-soloq`) |
| --- | --- | --- |
| `JUNGLA_CLOUD_BACKEND` | Cloud execution backend (`claude-cloud` current; `antigravity-remote` when Antigravity returns) | `"claude-cloud"` |
| `JUNGLA_CLOUD_MODEL` | Model passed with `--model` (execution tier: Sonnet) | `"claude-sonnet-5-5"` |
| `JUNGLA_REMOTE_PROJECT` | Antigravity Remote project name or ID passed to `--project` (kept for when Antigravity returns) | `"upex-soloq"` |
| `JUNGLA_REMOTE_REPO` | Target GitHub repository (`<owner>/<repo>`) cloned inside the devbox | `"upex-galaxy/upex-soloq"` |
| `JUNGLA_BRANCH` | Integration base branch targeted by the worker's PR | `"staging"` |

Optional runtime overrides (env vars or CLI flags): `JUNGLA_CLOUD_TIMEOUT` (default `1800`s), `JUNGLA_CLOUD_MODEL`, `JUNGLA_CLOUD_EFFORT`.

## Usage

```bash
# Dry run: print the exact backend command and rendered prompt
.agents/skills/jungla/scripts/cloud-worker.sh \
  --ticket SQ-123 \
  --brief-file "$JUNGLA_STATE_DIR/runs/2026-12-14-sq-123/brief.md" \
  --dry-run

# Live run (delegates to the remote Linux devbox and opens an unmerged PR against JUNGLA_BRANCH)
.agents/skills/jungla/scripts/cloud-worker.sh \
  --ticket SQ-123 \
  --brief-file "$JUNGLA_STATE_DIR/runs/2026-12-14-sq-123/brief.md"
```

Supported flags:

- `--ticket <KEY>`: required tracker key (e.g. `SQ-123`).
- `--brief-file <path>`: required path to the 7-component brief markdown file.
- `--project <name>`: overrides `JUNGLA_REMOTE_PROJECT`.
- `--repo <owner/repo>`: overrides `JUNGLA_REMOTE_REPO`.
- `--base-branch <branch>`: overrides `JUNGLA_BRANCH`.
- `--backend <antigravity-remote|claude-cloud>`: overrides `JUNGLA_CLOUD_BACKEND`.
- `--timeout <seconds>`: max wall-clock wait before terminating (default `1800`).
- `--log-file <path>`: ANSI-stripped transcript path (default `$JUNGLA_STATE_DIR/runs/cloud-<ticket>-<ts>.log`).
- `--dry-run`: prints the exact command and prompt without launching a remote session.

## How the `agy --remote-agent` Workflow Runs

1. **CLI flag constraint (`--print` vs `-i`)**: `agy --remote-agent` does not currently support `--print` (`-p`); passing it fails immediately with `error: --remote-agent does not support --print yet` (also listed under Antigravity Remote Agents CLI limitations). Instead, `cloud-worker.sh` invokes `agy --remote-agent [--project <name>] -i "<prompt>"` (`--prompt-interactive`) inside a standard-library Python PTY runner (`pty` + `select`).
2. **Workspace trust**: If the host folder has not been trusted yet by `agy`, the PTY runner detects `Do you trust the contents` and confirms once automatically. Subsequent runs in the same checkout skip the trust prompt.
3. **Remote execution**: The remote agent clones or fetches `JUNGLA_REMOTE_REPO` inside `/home/antigravity/work/<TICKET>`, checks out `origin/$JUNGLA_BRANCH`, creates a feature/fix branch, implements the brief, runs dependency install and project verification gates inside the Linux devbox, pushes the branch, and opens ONE unmerged PR targeting `JUNGLA_BRANCH`.
4. **Completion & parsing**: The worker ends its final response with parseable lines (`PR_URL:`, `BRANCH:`, `SUMMARY:`) followed by `JUNGLA_CLOUD_DONE_<TICKET>`. The PTY runner writes the stripped transcript to `--log-file`, prints `PR_URL`, `BRANCH`, and `SUMMARY` to stdout, and exits cleanly (`0` on sentinel, `124` on timeout).
5. **Conductor verification**: El Jungla still owns verifying the opened PR (`gh pr view`, CI checks, git ancestry), Jira transitions, bridge notifications, and journal logging.

## Live Devbox Probe Results (`upex-soloq`)

Verified with a non-destructive read-only probe against `agy --remote-agent --project upex-soloq` (`Antigravity CLI 1.5.30`):

- **Remote project attachment**: `--project upex-soloq` attaches cleanly to the existing `upex-soloq` remote project (`remote · upex-soloq`, no `Project Not Found` fallback).
- **GitHub auth & repo access**: `gh auth status` and `gh repo view upex-galaxy/upex-soloq --json nameWithOwner,viewerPermission,defaultBranchRef` both succeeded inside the devbox, returning `{"defaultBranchRef":{"name":"staging"},"nameWithOwner":"upex-galaxy/upex-soloq","viewerPermission":"ADMIN"}` (write/PR access confirmed for the authenticated account).
- **Git remote access**: `git ls-remote --heads https://github.com/upex-galaxy/upex-soloq.git staging` succeeded inside the devbox and resolved `refs/heads/staging` to `2d620c9e60c51f44cfe7eeb130993149ed14ea78` (matching `origin/staging`).
- **1-time UI/auth prerequisite for `upex-soloq`**: **None** — `upex-soloq` is already provisioned and authenticated for clone, push, and PR creation.
- **Operational quota observed**: Antigravity Remote enforces a cap of **15 concurrent running environments** (`resource_exhausted: Reached the limit of 15 running environments; wait for one to stop or delete a conversation`). Keeping one heavy cloud worker per Jungla avoids hitting this cap.

## Mirroring to Sibling Guild Repos (`upex-dojo`, `upex-my-mentor`)

1. Copy `scripts/cloud-worker.sh` and `references/cloud-delegation.md` into the repo's `.agents/skills/jungla/`.
2. Add `JUNGLA_CLOUD_BACKEND="antigravity-remote"`, `JUNGLA_REMOTE_PROJECT="<project-name>"`, and `JUNGLA_REMOTE_REPO="<owner>/<repo>"` to that repo's `jungla.conf`.
3. **1-time per-repo check**:
   - Ensure the remote project `<project-name>` exists in Antigravity (create it in Antigravity App / `antigravity.google.com` or via `/projects` inside `agy --remote-agent`; if absent, `agy` logs `Project Not Found` and falls back to the machine's default CLI project).
   - Verify the remote devbox's GitHub account has write access to `<owner>/<repo>` (`gh repo view <owner>/<repo> --json nameWithOwner,viewerPermission`).
   - If the repo requires non-public runtime env vars for tests inside the devbox, configure them via Antigravity Remote **Project Settings > Environment** (or `/credentials` in `agy --remote-agent`) — never pass local `.env` values through prompts or `jungla.conf`.
4. Smoke-test with `bash -n .agents/skills/jungla/scripts/cloud-worker.sh` and `--dry-run`.

## Fallback Backend (`claude-cloud`)

Setting `JUNGLA_CLOUD_BACKEND="claude-cloud"` (or passing `--backend claude-cloud`) routes the exact same prompt through `claude --cloud -p "<PROMPT>"` once Claude cloud billing is active, without changing any caller script or brief format.

## Guardrails

- **No secrets in config, prompts, or logs**: `jungla.conf` and `cloud-worker.sh` never read, print, or forward `.env*` files or tokens (Critical Rule #1).
- **No direct pushes to protected branches**: workers always branch off `origin/$JUNGLA_BRANCH` and open ONE unmerged PR targeting `JUNGLA_BRANCH` (never `main`).
- **One heavy cloud run per ticket**: track active runs in `$JUNGLA_STATE_DIR/state.json` `active_runs` so the same ticket is never dispatched twice.
