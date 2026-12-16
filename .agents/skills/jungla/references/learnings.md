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

## 2026-12-14 · A 10-minute start still pays for itself

- The automation launched at 20:50, so the day closed 10 minutes later on `END_OF_DAY`. Phase 0 is still worth running to the end: the startup audit fits in that window and it is what gives the next start a queue instead of a cold JQL.
- The ancestry sweep is one `git log origin/staging --oneline -i --grep "<KEY>"` per key, 29 keys in under a minute. Result worth keeping: the 10 QA Approved stories (SQ-2, SQ-8, SQ-25, SQ-32, SQ-47, SQ-53, SQ-54, SQ-56, SQ-57, SQ-58) all carry a real merged feature commit; SQ-169 and SQ-176 are status lag with a merged fix; the other 9 Open bugs have zero commits.
- `scripts/slack.sh channel` still answers `ERROR conversations.create: restricted_action` while `#jungla-soloq` does not exist. The close happens with no channel at all, so the failure has to travel through `bot:Aurora`.
- The Supabase MCP dies on `SUPABASE_ACCESS_TOKEN` ("provide a personal access token with the --access-token flag or set the SUPABASE_ACCESS_TOKEN environment variable"). Critical Rule #9 applies: no workaround, the DB audit waits for the owner.
- `direct_push_to_protected: forbidden` with `staging` protected means even a one-line process-file edit ships as a PR from a throwaway worktree, not as a commit in the shared checkout.
