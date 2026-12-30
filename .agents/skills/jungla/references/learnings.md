(eval):1: no matches found: repos/upex-galaxy/upex-soloq/contents/.agents/skills/jungla/references/learnings.md?ref=staging

## 2026-12-30 · GitHub Actions queue, gate timing and stacked stories

- GitHub Actions left every job of the org queued from about 15:00 to 19:00 ART while GitHub reported no incident; cancelling and rerunning did not help, and the runs finished by themselves. Wait with `gh pr checks <n> --watch` and tell the owners early.
- Aurora's "ended its turn without answering" notice arrived for every question today and the item existed each time: read `orca bot item list` before sending anything again.
- When a story must release together with another still in a PR, have the worker branch from that PR and open one PR with both; merging it also closes the first one.
- A feature that sends email or runs on a schedule needs the brief to say it fails closed and to forbid sending, applying migrations and adding secret values.
