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

## 2026-12-15 · claude-cloud workers are fire-and-forget

- `cloud-worker.sh` with `claude-cloud` exits as soon as the cloud session is created (it prints `CLOUD_SESSION_URL`); it does not wait for the PR. The PR shows up later on a branch the cloud agent names itself (`claude/...`), not the one in the brief. Find it with `gh pr list` on every wake-up, not by branch name.
- `exit 124` from the `antigravity-remote` path can hide "Individual quota reached" in the log: read the log tail before relaunching. The dispatch override (no Antigravity while out of quota) lives in `~/.agents/DISPATCH-PREFERENCES.md`; read it before any cloud launch.
- A keepalive and a watcher both die with their session; after a restart, check `watcher.alive` and relaunch both, and relaunch the keepalive again when its 6 h sleep ends.
- Several bug PRs on the same route file will conflict on merge; tell the workers to keep their edit small, and warn the owners.

## 2026-12-16 · Cloud-worker PRs lack app-screens evidence, and fixes on one file collide

- A cloud worker's PR fails `edd/evidence` whenever the contract asks `app-screens`: it needs a signed evidence commit from a tester session, which the cloud path does not produce. Plan the evidence step when dispatching an app change.
- Before asking the owners to merge several fix PRs, simulate the merge order with `git merge-tree` and stack the colliding branches with merge commits.

## 2026-12-16 · acli transitions and Supabase mail checks

- `acli jira workitem transition` can print "unknown error" and still have moved the issue: read the status back before retrying.
- Some Bug items in `Open` offer only `Re-Open`: check `GET /rest/api/3/issue/<KEY>/transitions` before insisting.
- A test signup is verifiable end to end without a real inbox: register `delivered+<tag>@resend.dev`, read the mail with `GET https://api.resend.com/emails/<id>`, open the confirm link in the same browser session, then delete the user.
- In a script REPL, work left unawaited dies when the script returns: await every Jira loop.
