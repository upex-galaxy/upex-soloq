## 2026-12-30 · GitHub Actions queue, gate timing and stacked stories

- GitHub Actions left every job of the org queued from about 15:00 to 19:00 ART while GitHub reported no incident; cancelling and rerunning did not help, and the runs finished by themselves. Wait with `gh pr checks <n> --watch` and tell the owners early.
- Aurora's "ended its turn without answering" notice arrived for every question today and the item existed each time: read `orca bot item list` before sending anything again.
- When a story must release together with another still in a PR, have the worker branch from that PR and open one PR with both; merging it also closes the first one.
- A feature that sends email or runs on a schedule needs the brief to say it fails closed and to forbid sending, applying migrations and adding secret values.

## 2026-12-31 · Stale checkout, staging cron and acli output

- A dirty shared tree keeps local `staging` behind, so the skill files on disk go stale: read the jungla references from `origin/staging` at start.
- `acli jira workitem create --json` prints the parent key before the new one: read the new key with a JQL search before linking it.
- The repo rejects squash merges although `.agents/project.yaml` declares `feature_merge: squash`: merge with a merge commit until an owner aligns them.
- Staging has no scheduled cron. A trigger secret stored only as a sensitive host variable leaves nobody able to test: ask for a copy in the local `.env` in the same owner request.

## 2027-01-01 · Defect batches, cloud PR bodies and Aurora notices

- QA files several defects of one feature within seconds and the watcher can deliver them in separate wake-ups: search all Open bugs and defects before briefing, so one worker and one PR cover the same component.
- Cloud workers still add a tool footer to the PR body although the brief forbids it: read the body and remove it before merging.
- Aurora's "ended its turn without answering" notice showed up again while the item existed. Promoted to `owner-requests.md`.
