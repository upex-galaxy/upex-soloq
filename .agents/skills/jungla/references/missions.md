# Proactive missions and recurring duties

When no gank is waiting and no heavy worker is running, the watcher's `PROACTIVE` slot gives you one block of work (routine Phase 2). You take the first mission with `status: ready` in `state.json` `missions` and do **one slice**: one OpenCode worker, or about an hour of your own reading and writing. A slice ends with a journal line and, when it produced something, a commit, a PR, a Jira item or a channel post.

## Initial backlog (SoloQ)

Copied into `state.json` `missions` on the first day.

| Id | Mission | Status | Notes |
| --- | --- | --- | --- |
| m1 | Finish in-flight and half-built SoloQ features | ready | Audit `.context/` and open `SQ` epics against `origin/staging`; pick one unblocked story per slice as a PR targeting `staging`. |
| m2 | Keep student story stock healthy (Q2) | ready | Keep about `JUNGLA_STOCK_TARGET` stories open for students (`JUNGLA_STOCK_JQL`) via `/autonomous-delivery discovery` and `/product-management`. |
| m3 | Propose the `staging` -> `main` promotion | ready | Prepare the release PR body and risk list when `staging` is clean and verified; **the final yes is the owner's** via `bot:Aurora` (`references/owner-requests.md`). Never push `main`. |
| m4 | Process debt and Jira-vs-git reconciliation | ready | Catch status lag on `SQ` stories/defects (already merged to `origin/staging` or advanced status with no code) and log findings. |
| m5 | Wednesday sprint review in `#jungla-soloq` | ready | Every Wednesday at the Phase 4 close: blocked stories, open defects, stories ready, decisions taken, so the owners can veto. |

## Recurring duties

These are not missions with an end; they run on their own clock.

- **Student stock (Q2).** Keep about `JUNGLA_STOCK_TARGET` stories open for students (`JUNGLA_STOCK_JQL`): `/autonomous-delivery discovery` within its `discovery_definitions` cap per run. New stories include refinements and refactors (design, features), split into epics and stories per `/product-management`. Students also clone past stories, so count rather than guessing. Record `stock.last_discovery`.
- **DB audit (D6 B).** Once a day: check data that breaks the app on `JUNGLA_SUPABASE_REF` (orphan rows, broken FKs the app assumes, rows that fail a CHECK the code relies on, stuck states). Read-only first; what you change goes to the journal with the exact SQL.
- **DB cleanup.** Weekly or when the audit asks for it: test data students left behind that slows or breaks the app. Never delete schema-defining fixtures the tests rely on.
- **G4 sweep.** Switched off by the owner (`references/ganks.md` § G4).