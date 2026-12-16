# The Jungla's learnings (live skill)

One dated entry per learning, newest at the end: what turned out false, the trap that cost time, the question you could not route. Confirmed twice -> move it into the file it belongs to and mark it `promoted`. Never rewrite an owner decision here; propose it via `bot:Aurora`.

Format: `## AAAA-MM-DD · <title>` then what happened, the evidence, and what to do next time.

## 2026-12-14 · Initial operational invariants (SoloQ setup)

- The Aurora bot may receive `restricted_action` on `conversations.create` for private Slack channels: an owner creates `#jungla-soloq` and invites the Aurora bot, and `scripts/slack.sh channel` then finds it and writes its id to `JUNGLA_SLACK_CHANNEL_FILE`.
- On macOS, `git log --grep 'KEY\b' -E` matches nothing (BSD regex has no `\b`): always use `-i --grep '<KEY>'` and confirm ancestry with `git merge-base --is-ancestor`.
- A fresh worktree has no `.claude/skills` alias (gitignored) and no `.env`: provision every worker worktree by copying `.env` from `JUNGLA_REPO`, running `bun install`, and running `bun run agents:compat` before launching the worker.
- `orca worktree create` should be called without `--reference` when Orca's Jira lookup does not see the target site, and `orca worktree rm` should be followed by `git worktree prune` before deleting branches.
- A worker's `question` and `worker_done` do not fire `wait-jungla.sh`: always check each active run's mailbox on every wake-up, right after relaunching the watcher.
- `scripts/bridge.sh write` takes a body file path as its third argument, never raw text; `scripts/bridge.sh announce <KEY> auto ...` resolves the QA Assignee custom field from `.agents/jira-fields.json` (`qa_assignee.id`).
