#!/usr/bin/env bash
# El Jungla: cloud-delegation wrapper for heavy ticket implementation.
# Delegates coding, installs, builds, tests, and PR creation to a cloud devbox so
# zero local coding worktrees or heavy builds run on the owner's Mac.
#
# Parameterized entirely by jungla.conf (sourcing it from the sibling skill dir):
#   JUNGLA_CLOUD_BACKEND  - "claude-cloud" (current) | "antigravity-remote"
#   JUNGLA_CLOUD_MODEL    - model passed to the backend (claude-cloud: claude-sonnet-5-5)
#   JUNGLA_REMOTE_PROJECT - remote project name/ID (e.g. "upex-soloq")
#   JUNGLA_REMOTE_REPO    - GitHub repo "<owner>/<repo>" (e.g. "upex-galaxy/upex-soloq")
#   JUNGLA_BRANCH         - base integration branch for PRs (e.g. "staging")
#   JUNGLA_STATE_DIR      - state/log directory outside git
#
# Usage:
#   cloud-worker.sh --ticket <KEY> --brief-file <path> [options]
#
# Options:
#   --ticket <KEY>          Jira/tracker ticket key (required, e.g. SQ-123)
#   --brief-file <path>     Path to the 7-component brief markdown file (required)
#   --project <name>        Override JUNGLA_REMOTE_PROJECT
#   --repo <owner/repo>     Override JUNGLA_REMOTE_REPO
#   --base-branch <branch>  Override JUNGLA_BRANCH
#   --backend <name>        Override JUNGLA_CLOUD_BACKEND (antigravity-remote|claude-cloud)
#   --timeout <seconds>     Max wall-clock seconds to wait (default: 1800)
#   --log-file <path>       Transcript log path (default: $JUNGLA_STATE_DIR/runs/...)
#   --dry-run               Print the exact command and prompt without executing
#   -h, --help              Show this help

set -euo pipefail

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
. "$SKILL_DIR/jungla.conf"

BACKEND="${JUNGLA_CLOUD_BACKEND:-claude-cloud}"
REMOTE_PROJECT="${JUNGLA_REMOTE_PROJECT:-}"
REMOTE_REPO="${JUNGLA_REMOTE_REPO:-}"
BASE_BRANCH="${JUNGLA_BRANCH:-staging}"
TIMEOUT_SECONDS="${JUNGLA_CLOUD_TIMEOUT:-1800}"
MODEL="${JUNGLA_CLOUD_MODEL:-}"
EFFORT="${JUNGLA_CLOUD_EFFORT:-}"

TICKET=""
BRIEF_FILE=""
LOG_FILE=""
DRY_RUN=0

usage() {
  sed -n '2,25p' "$0" | sed 's/^# \{0,1\}//'
}

die() {
  echo "ERROR: $*" >&2
  exit 2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --ticket)
      [ $# -ge 2 ] || die "--ticket requires a value"
      TICKET="$2"
      shift 2
      ;;
    --brief-file)
      [ $# -ge 2 ] || die "--brief-file requires a value"
      BRIEF_FILE="$2"
      shift 2
      ;;
    --project)
      [ $# -ge 2 ] || die "--project requires a value"
      REMOTE_PROJECT="$2"
      shift 2
      ;;
    --repo)
      [ $# -ge 2 ] || die "--repo requires a value"
      REMOTE_REPO="$2"
      shift 2
      ;;
    --base-branch)
      [ $# -ge 2 ] || die "--base-branch requires a value"
      BASE_BRANCH="$2"
      shift 2
      ;;
    --backend)
      [ $# -ge 2 ] || die "--backend requires a value"
      BACKEND="$2"
      shift 2
      ;;
    --timeout)
      [ $# -ge 2 ] || die "--timeout requires a value"
      TIMEOUT_SECONDS="$2"
      shift 2
      ;;
    --log-file)
      [ $# -ge 2 ] || die "--log-file requires a value"
      LOG_FILE="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1 (use --help)"
      ;;
  esac
done

[ -n "$TICKET" ] || die "--ticket is required"
[ -n "$BRIEF_FILE" ] || die "--brief-file is required"
[ -f "$BRIEF_FILE" ] || die "brief file not found: $BRIEF_FILE"
[ -r "$BRIEF_FILE" ] || die "brief file is not readable: $BRIEF_FILE"
[ -n "$REMOTE_REPO" ] || die "JUNGLA_REMOTE_REPO is empty (set in jungla.conf or pass --repo)"
case "$TIMEOUT_SECONDS" in
  ''|*[!0-9]*) die "--timeout must be a positive integer (got: $TIMEOUT_SECONDS)" ;;
esac

SENTINEL="JUNGLA_CLOUD_DONE_${TICKET}"
BRIEF_CONTENT="$(cat "$BRIEF_FILE")"

IFS= read -r -d '' PROMPT <<EOF || true
You are a cloud coding worker for ${JUNGLA_DISPLAY:-El Jungla} (${JUNGLA_ID:-jungla}).
All cloning, dependency installation, builds, tests, and git operations MUST execute inside this remote Linux devbox. Never instruct the host machine to run local builds.

## Target
- Ticket: ${TICKET}
- Repository: ${REMOTE_REPO} (https://github.com/${REMOTE_REPO}.git)
- Base branch: ${BASE_BRANCH}

## Execution Steps
1. Prepare a clean checkout inside the devbox (for example ~/work/${TICKET}): clone https://github.com/${REMOTE_REPO}.git (or fetch if already present), check out origin/${BASE_BRANCH}, and create a new feature/fix branch off origin/${BASE_BRANCH} following .agents/project.yaml branch naming conventions.
2. Read AGENTS.md, .agents/project.yaml, and package.json before editing code.
3. Implement the ticket according to the brief below. Never commit secrets, tokens, or .env* files. Never push directly to ${BASE_BRANCH} or main.
4. Install dependencies and run the required verification suite inside this devbox (tests, typecheck, lint, and repo gates declared in package.json).
5. Commit cleanly on your feature branch, push it to origin, and open ONE pull request targeting ${BASE_BRANCH} via: gh pr create --base "${BASE_BRANCH}" (if gh pr fails behind the cloud proxy, use gh api or the built-in GitHub tools). Do not merge the PR.
6. End your final response with these exact four lines so the conductor can parse the outcome:
PR_URL: <https://github.com/${REMOTE_REPO}/pull/... or NONE>
BRANCH: <feature-branch-name>
SUMMARY: <1-3 sentences: what changed, verification results, and any remaining blocker>
${SENTINEL}

## Ticket Brief
${BRIEF_CONTENT}
EOF

build_agy_args() {
  AGY_ARGS=(agy --remote-agent)
  if [ -n "$REMOTE_PROJECT" ]; then
    AGY_ARGS+=(--project "$REMOTE_PROJECT")
  fi
  if [ -n "$MODEL" ]; then
    AGY_ARGS+=(--model "$MODEL")
  fi
  if [ -n "$EFFORT" ]; then
    AGY_ARGS+=(--effort "$EFFORT")
  fi
  AGY_ARGS+=(-i "$PROMPT")
}

build_claude_cloud_args() {
  CLAUDE_ARGS=(claude)
  if [ -n "$MODEL" ]; then
    CLAUDE_ARGS+=(--model "$MODEL")
  fi
  if [ -n "$EFFORT" ]; then
    CLAUDE_ARGS+=(--effort "$EFFORT")
  fi
  CLAUDE_ARGS+=(--permission-mode auto --cloud "$PROMPT")
}

if [ -z "$LOG_FILE" ]; then
  RUN_TS="$(date -u +%Y%m%dT%H%M%SZ)"
  SAFE_TICKET="$(printf '%s' "$TICKET" | tr -c 'A-Za-z0-9._-' '_')"
  LOG_FILE="${JUNGLA_STATE_DIR:-/tmp/jungla}/runs/cloud-${SAFE_TICKET}-${RUN_TS}.log"
fi

case "$BACKEND" in
  antigravity-remote)
    build_agy_args
    if [ "$DRY_RUN" -eq 1 ]; then
      echo "=== DRY RUN: cloud-worker.sh ==="
      echo "Backend:        $BACKEND"
      echo "Ticket:         $TICKET"
      echo "Model:          ${MODEL:-<default>}"
      echo "Remote project: ${REMOTE_PROJECT:-<default>}"
      echo "Remote repo:    $REMOTE_REPO"
      echo "Base branch:    $BASE_BRANCH"
      echo "Timeout:        ${TIMEOUT_SECONDS}s"
      echo "Log file:       $LOG_FILE"
      echo ""
      echo "Command:"
      printf '  %q' "${AGY_ARGS[@]:0:${#AGY_ARGS[@]}-1}"
      printf ' %q\n' "<PROMPT>"
      echo ""
      echo "Prompt:"
      echo "---"
      printf '%s\n' "$PROMPT"
      echo "---"
      exit 0
    fi

    command -v agy >/dev/null 2>&1 || die "agy CLI not found in PATH"
    command -v python3 >/dev/null 2>&1 || die "python3 not found in PATH (required for PTY runner)"
    mkdir -p "$(dirname "$LOG_FILE")"

    # Note: agy --remote-agent does not support --print (-p) yet (verified on agy 1.5.30),
    # so we drive `agy --remote-agent -i` inside a lightweight PTY runner until native
    # remote --print lands.
    JUNGLA_CLOUD_TIMEOUT="$TIMEOUT_SECONDS" \
    JUNGLA_CLOUD_SENTINEL="$SENTINEL" \
    JUNGLA_CLOUD_LOG="$LOG_FILE" \
    python3 - "${AGY_ARGS[@]}" <<'PYEOF'
import os
import pty
import re
import select
import subprocess
import sys
import time

cmd = sys.argv[1:]
timeout = int(os.environ["JUNGLA_CLOUD_TIMEOUT"])
sentinel = os.environ["JUNGLA_CLOUD_SENTINEL"]
log_path = os.environ["JUNGLA_CLOUD_LOG"]

ansi_re = re.compile(r"\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07|\x1b[()][AB012]")

master, slave = pty.openpty()
env = os.environ.copy()
env.setdefault("TERM", "xterm-256color")

proc = subprocess.Popen(
    cmd,
    stdin=slave,
    stdout=slave,
    stderr=slave,
    env=env,
    close_fds=True,
)
os.close(slave)

buf = bytearray()
trusted_sent = False
completed = False
start = time.time()

while time.time() - start < timeout:
    r, _, _ = select.select([master], [], [], 0.5)
    if r:
        try:
            chunk = os.read(master, 8192)
            if not chunk:
                break
            buf.extend(chunk)
        except OSError:
            break
    if proc.poll() is not None:
        break

    clean = ansi_re.sub("", buf.decode("utf-8", errors="replace"))
    if not trusted_sent and "Do you trust the contents" in clean:
        time.sleep(0.5)
        os.write(master, b"\r")
        trusted_sent = True

    if clean.count(sentinel) >= 2:
        time.sleep(2.0)
        completed = True
        break

proc.terminate()
try:
    proc.wait(timeout=5)
except subprocess.TimeoutExpired:
    proc.kill()
os.close(master)

clean_final = ansi_re.sub("", buf.decode("utf-8", errors="replace"))
with open(log_path, "w", encoding="utf-8") as fh:
    fh.write(clean_final)

pr_match = re.findall(r"PR_URL:\s*(\S+)", clean_final)
branch_match = re.findall(r"BRANCH:\s*(\S+)", clean_final)
summary_match = re.findall(r"SUMMARY:\s*(.+)", clean_final)

print(f"CLOUD_BACKEND=antigravity-remote")
print(f"CLOUD_COMPLETED={str(completed).lower()}")
print(f"CLOUD_ELAPSED_SECONDS={int(time.time() - start)}")
print(f"CLOUD_LOG={log_path}")
if pr_match:
    print(f"PR_URL={pr_match[-1]}")
if branch_match:
    print(f"BRANCH={branch_match[-1]}")
if summary_match:
    print(f"SUMMARY={summary_match[-1].strip()}")

sys.exit(0 if completed else 124)
PYEOF
    ;;

  claude-cloud)
    build_claude_cloud_args
    if [ "$DRY_RUN" -eq 1 ]; then
      echo "=== DRY RUN: cloud-worker.sh ==="
      echo "Backend:        $BACKEND"
      echo "Ticket:         $TICKET"
      echo "Model:          ${MODEL:-<default>}"
      echo "Remote repo:    $REMOTE_REPO"
      echo "Base branch:    $BASE_BRANCH"
      echo "Timeout:        ${TIMEOUT_SECONDS}s"
      echo "Log file:       $LOG_FILE"
      echo ""
      echo "Command:"
      printf '  %q' "${CLAUDE_ARGS[@]:0:${#CLAUDE_ARGS[@]}-1}"
      printf ' %q\n' "<PROMPT>"
      echo ""
      echo "Prompt:"
      echo "---"
      printf '%s\n' "$PROMPT"
      echo "---"
      exit 0
    fi

    command -v claude >/dev/null 2>&1 || die "claude CLI not found in PATH"
    mkdir -p "$(dirname "$LOG_FILE")"
    # claude --cloud needs a TTY and only creates the session (it exits once the URL prints);
    # the session keeps running in the cloud, so follow it through the PR or the session URL.
    if [ "$(uname -s)" = "Darwin" ]; then
      script -q "$LOG_FILE" "${CLAUDE_ARGS[@]}" </dev/null
    else
      script -q -c "$(printf '%q ' "${CLAUDE_ARGS[@]}")" "$LOG_FILE" </dev/null
    fi
    grep -Eo 'https://claude\.ai/code/session_[A-Za-z0-9_]+' "$LOG_FILE" | tail -1 | sed 's/^/CLOUD_SESSION_URL=/' || true
    ;;

  *)
    die "unsupported JUNGLA_CLOUD_BACKEND: $BACKEND (expected: antigravity-remote | claude-cloud)"
    ;;
esac
