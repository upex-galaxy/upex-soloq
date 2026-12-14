# Delegating heavy work (OpenCode free-agent execution)

El Jungla de SoloQ runs on OpenCode's free/cheap agent to save frontier tokens, and delegates heavy ticket work (stories, defects, multi-file refactors) to OpenCode workers in isolated local worktrees born from `origin/staging`.

## Before the first launch of the day

1. Confirm `orca status` is healthy and `opencode` is installed and reachable.
2. Confirm `origin/staging` is freshly fetched (`git fetch -q origin staging`) so every worker worktree starts from the latest integration SHA.
3. Confirm no other heavy worker is already active in `state.json` `active_runs` (one heavy worker at a time).

## Dispatch

1. Write the worker brief outside git under `$JUNGLA_STATE_DIR/runs/<AAAA-MM-DD>-<slug>/brief.md`, including:
   - Goal and ticket key (`$JUNGLA_JIRA_KEY-<n>`).
   - Context docs and skills to load (`/sprint-development <KEY>` or `/autonomous-delivery`).
   - Exact branch name (`feat/<KEY>-<slug>` or `fix/<KEY>-<slug>`), base `origin/staging`, and PR target `staging` (never `main`).
   - Verification order: tests, types, lint, and `bun run repo:gates` before pushing.
   - How to report back via `orca orchestration`.
2. Create an isolated worktree born from `origin/staging` (without `--reference`) and provision it before starting the worker:
   - Copy `.env` from `$JUNGLA_REPO` (never print or paste its contents).
   - Run `bun install` and `bun run agents:compat` so `.claude/skills` and harness surfaces exist.
3. Launch the worker on OpenCode (`--agent opencode`) via `orca orchestration run-create` and `worker-start --run <run>`, handing the brief in the launch spec.
4. Register `{run_id, task_id, key, gank, worktree, started}` in `state.json` `active_runs`.

## What stays with the Jungla

Jira transitions, migration apply (subject to `.agents/project.yaml` `autonomous_delivery.migrations`), independent review, PR merge verification, read-backs, tutor bridge messages, Slack reports, and owner requests (`bot:Aurora`).

- Never push directly to `main` or `staging` for ticket-keyed work: every ticket ships through a PR targeting `staging`.
- For UI changes, verify the rendered page or Vercel preview before approving/merging; never pass credentials in plain text to browser snapshot tools.
- On `worker_done`: verify the PR and git ancestry (`git fetch`, `git merge-base --is-ancestor`), release the worker, remove its worktree (`orca worktree rm` + `git worktree prune`), drop it from `active_runs`, and log the result in the day's journal.
