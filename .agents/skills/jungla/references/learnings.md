ok fetched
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

## 2026-12-21 · OpenCode launcher off, cloud workers need owner admin merge, Aurora notices

- `orca orchestration worker-start --agent opencode` failed with `agent_unconfigured` (launcher disabled in Orca). The documented fallback is `scripts/cloud-worker.sh` (claude-cloud, Sonnet); do not retry worker-start. Remove any worktree you provisioned first.
- Every cloud PR (SQ-42, SQ-245, SQ-65, SQ-293) failed only `edd/evidence` and needed 1 review. The owners accepted "merge with admin, evidence taken as good" each time through an Aurora item; ask for it in the same message that hands over the PR, read the owner event on the item, then verify ancestry before touching Jira.
- Aurora's "ended its turn without answering" notice is not an answer; the item stays open. Only an `Owner:` event on the item counts.
- `bun run jira:sync-issues get <KEY>` writes local story files into the shared checkout (untracked or modified): expect a dirtier tree after a gank audit and never commit them.
- A migration approved by the owners ships in the worker's PR but is applied by the conductor right after the merge (`mcp__supabase__apply_migration`), then read back from `information_schema` and `has_function_privilege`.
- Check `gh pr list` for `claude/` branches on every wake-up; the cloud session never reports.

## 2026-12-22 · Cloud PR branch names vary, owner items stay open all day

- The cloud worker opened its PR on `fix/SQ-356-invoice-list-defects`, not `claude/`. Find the PR with `gh pr list --state all --limit 5`, not by branch prefix.
- A security defect that needs a migration waits for the owners like any other; Aurora's "ended its turn without answering" notice repeats and is not an answer. Three requests stayed unanswered from 06:00 to 21:00, so ask for the decision early and put the exposure facts (rows at risk, who can exploit) in the first lines.

## 2026-12-23 · Owner order: autonomous merge to staging (Aurora item 617)

- From 2026-12-23 the owners allow the Jungla to merge PRs targeting `staging` by itself, with no admin and no Aurora ask, once `lint`, `types`, `unit` and `repo-gates` pass (`edd/evidence` red does not block). The `StagingAutonomous` ruleset on `staging` needs 0 approvals.
- Still needs the owner's own answer on an Aurora item: any PR to `main`, database migrations, and secrets or credentials changes. A migration PR keeps the ask even though its file merges to `staging`.
- Before this order the cloud-PR flow ended in an Aurora admin-merge ask; now it ends in `gh pr merge` by the conductor after the four checks are green, then the usual verify, Jira and tester steps.
- Owner approvals can sit on an item already in `Done`: at Phase 0 read the `Owner:` events of recent Aurora items, not only the open ones (SQ-361 waited overnight unread).

## 2026-12-24 · Stock stories and acli traps

- `autonomous_delivery.enabled` is false, so `/autonomous-delivery discovery` exits in Phase 0: create stock stories with `/product-management` directly, at most `discovery_definitions` per block.
- After `acli jira workitem create` the JQL search can lag: wait a few seconds and read the new key back by summary before linking.
- `acli jira workitem link create --out A --in B --type Dependencies` makes B "depends on" A: read the link back.
- Ready For QA clones whose welcome comment addresses a student and whose feature is not in the code look like practice copies (inferred, not confirmed by the owners): do not build them as "advanced status with no code".

## 2026-12-25 · Cloud workers and the ticket text

- A cloud worker cannot reach Jira and the repo's cached ticket can be months old: SQ-66 was first built from 7 AC instead of 14. Inline the current AC, scope and answered questions in every story brief, and check the PR body says which ticket text it used.
- Cloud commits can carry a `Claude-Session:` trailer, which rule 3 forbids. Say so in every brief.
- The repository only allows merge commits, although `project.yaml` says `feature_merge: squash`: use `gh pr merge --merge`.
- QA practice access is off on preview and staging, so a UI fix cannot be checked before merge without test credentials. Say it on the ticket.
- When an owner question to `bot:Aurora` returns "ended its turn without answering", check `orca bot item list` first: the item may already be open.

## 2026-12-26 · G4 shift-left cannot run as written from this repo

- G4 names the QA boilerplate's `/shift-left-testing`, whose preflight needs `business-e2e-context`; SoloQ has only the data, feature and api maps. It also never fires from `Backlog`, while `JUNGLA_SHIFTLEFT_JQL` includes it. Decide the procedure with the owners before the next sweep.

## 2026-12-27 · G4 is switched off in SoloQ (owner, item 697)

- The owner chose to keep the untaken stories in `Backlog` as student stock. No G4 sweep, proactive or otherwise.

## 2026-12-28 · wait-jungla.sh has no --help

- `wait-jungla.sh --help` is not a flag: the script takes it as the Slack timestamp and starts a real watcher that blocks the call for up to the max wait. Read the usage in the file header; the only flag is `--probe`.

## 2026-12-29 · Waiting conditions and cloud PR bodies

- Claude cloud PR bodies end with a "Generated by Claude Code" link even when the brief forbids it (rule 3): strip it with gh pr edit before merging.
- An owner answer such as "wait for X, then do Y" becomes actionable when the QA closes X, and no watcher event reports a Closed status: read those statuses in each proactive block.
- When a story says it releases together with another one, ask the owners before merging it to staging, because it would block the next promotion.
