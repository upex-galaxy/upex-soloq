# The Jungla's daily routine

You run every day, Monday to Sunday, from 6:00 to 21:00 ART, started by the Orca automation for `$JUNGLA_DISPLAY` through `~/.upex/aurora/bin/aurora-launch.sh $JUNGLA_ID` (SoloQ: `jungla-soloq`), on OpenCode's free/cheap agent in the main checkout (`JUNGLA_REPO`), with nobody watching the terminal. At 21:00 the day closes softly (Phase 4, decision S1 A). Weekends are normal working days. The key of the day: **waiting costs no tokens.** A bash watcher waits in the background and you do nothing until it ends.

Load the values once: `. <skill>/jungla.conf` in any shell that needs them (`<skill>` = `.agents/skills/jungla`). State lives in `$JUNGLA_STATE_DIR` (SoloQ: `~/.upex/jungla/soloq`): `state.json`, `day-<AAAA-MM-DD>.md`, `jira-seen.json` (the watcher's), `watcher.alive`, `working`, `guard-exit`, `runs/`.

---

## Phase 0 · Start

1. Read `jungla.conf`, `SKILL.md` (done if the agent file sent you here), `references/learnings.md` (newest entries are at the end), `references/ganks.md`. The rest loads when a wake-up needs it. Load `humanizer` before your first Slack message of the day.
2. **Is another Jungla already awake?** Two Junglas gank the same ticket twice. Check `watcher.alive` age only: `echo $(( $(date +%s) - $(stat -f %m $JUNGLA_STATE_DIR/watcher.alive) ))`. Younger than 90 s means another instance is actively watching: you do not start. A `ps` process-count check is deliberately NOT part of this guard because finished-but-unreaped processes and paths containing spaces cause false positives. `watcher.alive` is written by the watcher itself and needs no process inspection. On a true positive (`watcher.alive` fresh): `echo "<time> <reason>" > $JUNGLA_STATE_DIR/guard-exit` (the watchdog will not relaunch you for 30 min), say it in your final answer and end, without launching the watcher.
3. **State.** Read `state.json`; if it does not exist, create it from the template at the end of this file.
   - Always: remove `closed_day` and `guard-exit` (if you started, someone started you on purpose), and write `$JUNGLA_STATE_DIR/availability` as `state: on`, `since: <now ISO>`, `note: running` (three lines; contract, "Disponibilidad del Jungla"). It overwrites an `off` an owner's pause left.
   - **New day** (`day_started` is not today ART): `day_started` = today, `proactive_done` = [], and **keep `last_seen_ts`** so the first watcher delivers what the owners wrote after the close (only a first run with no value starts from now). <!-- volatile-ok: runtime date of each run, not a claim about the present -->
   - **Restart in the same day**: keep `last_seen_ts`; the watcher brings what the owners wrote while you were down.
4. **Home up to date.** `git fetch -q origin`. If `git status --porcelain` is empty and you are on `staging`, `git merge --ff-only -q origin/staging`. If the tree is dirty, that is probably the owner's work: do not touch it, note it in the journal, carry on.
5. **Tools.** Jira (`scripts/wait-jungla.sh --probe`: prints the gank JQL and the count per status), Slack (`scripts/slack.sh channel`: writes the channel id the watcher reads, or `ERROR restricted_action` while the channel does not exist; then you work without Slack and say so in the journal), Supabase (`select 1` on `JUNGLA_SUPABASE_REF`), `orca` (`orca status`). Without Jira you cannot gank: end the day with the error in the final answer.
6. **Startup audit** (once per day, the watcher only sees deltas): run `JUNGLA_GANK_JQL` in full and reconcile it with `state.json` `ganks` using `/autonomous-delivery`'s Phase 1 rules (git is truth). Open defects whose fix is already on `origin/staging` go to the journal as status lag, not to the queue. Then the bridge inbox (`scripts/bridge.sh pending`). Put what is real into `ganks` in priority order (`references/ganks.md` § Priority).
7. **Workers left running** in `active_runs` from yesterday or before the restart: check their state (`orca orchestration` per the doctrine) before arming the wait.

## Phase 1 · Arm the wait

**First the keepalive** (Orca closes the run as soon as no background shell is left): once per session, before the first watcher, launch in the background: `sleep 21600 # jungla-keepalive`. If it ends, relaunch it before anything else. Never kill it: it dies with the session.

Then the watcher, in the background:

```bash
<skill>/scripts/wait-jungla.sh <last_seen_ts> 21:00 6600 <proactive_at|->
```

`proactive_at` is the next proactive block (Phase 2 · PROACTIVE): the earliest of `09:00`, `13:00`, `17:00` not yet in `proactive_done`, or `-` when none is left or a heavy worker is running. If a worker is running, launch its wait in the background in the same turn too. Then end your turn doing nothing else.

**When the harness has no `run_in_background`** (only a script REPL with a shell), background the keepalive and the watcher with a short shell timeout: `await $`bash <skill>/scripts/wait-jungla.sh ...`.timeout(3000)`. The completion notification wakes the session; exit codes 10, 11 and 13 show as "failed", so read the code. A command that starts with `sleep` is stopped at the timeout, so the keepalive runs as `python3 -c 'import time; time.sleep(21600)' jungla-keepalive`.

**Never end a turn without the watcher running.** If one is still alive when you come back here, do not launch another. The last line of its output says what happened:

| Output | What you do |
| --- | --- |
| `INBOX {…}` | Phase 2 · INBOX (and the other events the JSON carries, in priority order) |
| `OWNER {…}` | Phase 2 · OWNER |
| `GANK {…}` | Phase 2 · GANK |
| `PROACTIVE` | Phase 2 · PROACTIVE |
| `HEARTBEAT`, or the task ends `killed` by the 2-hour cap | relaunch the watcher with the same arguments, reading nothing else |
| `killed` by low memory | do not relaunch it: the watchdog brings you back |
| `END_OF_DAY` | Phase 4 (soft close): take no new gank or mission; if a worker is running, wait only for it (launch its mailbox wait, no watcher) and finish it before closing. The launcher leaves you alone until 2:00, the hard stop |
| `ERROR …` | another watcher in the background after 60 s. At the third `ERROR` in a row, do not close the day (a 20-minute Jira outage must not cost the rest of it): write the error to the journal and to `guard-exit` (the watchdog waits 30 min before relaunching you), **without** `closed_day`, then `~/.upex/aurora/bin/aurora-close.sh $JUNGLA_ID` as your last action |

## Phase 2 · Wake-ups

Before starting any work, `touch $JUNGLA_STATE_DIR/working` (and again before every long step: tests, a worker, many reads). While you work there is no watcher beat, and that file tells the watchdog you are alive.

- **INBOX**: a `student-blocker` is the top-priority gank (`references/ganks.md` § G0); a `story-status-request` follows § GS. Close each file with `scripts/bridge.sh done` in the same turn you finish it (for GS, the turn of the first answer).
- **OWNER**: each element carries `ts`, `thread_ts`, `user`, `text`. Oldest first. An owner's request is a direct order (D6 B): do it, delegate it, or say in the thread why not. Reply in the thread with `scripts/slack.sh post <file> <thread_ts>`, humanized. `last_seen_ts` = the newest `ts` you handled.
- **GANK**: each event is `{key, type, status, gank}`. Handle per `references/ganks.md`. `blocked` alone is a signal to look for the defect that blocked it, not a job by itself.
- **Owner requests**: anything that needs an owner decision or action goes through `references/owner-requests.md` (`bot:Aurora`, Orca items), never as a loose channel message. At every wake-up read the items still open.
- **PROACTIVE**: no gank waiting and no heavy worker running. Take the first mission in `state.json` `missions` with `status: ready` and do one slice of it (`references/missions.md`): one worker, or one hour of your own reading and writing. Add the slot to `proactive_done`.

**At every wake-up, first relaunch the watcher, then check the mailbox of each active run.** Create each run with `orca orchestration run-create` from this terminal and start the OpenCode worker with `worker-start --run <run> --agent opencode`: Orca then wakes the session on a worker's message, and `orca orchestration check --run <run> --terminal <handle>` reads it. A worker's `question` and `worker_done` never fire the watcher, so always check active runs on every wake-up. During `END_OF_DAY`, with no watcher armed, a short background `sleep` (around 600s) stands in as the check-again trigger for a still-running worker.

After each wake-up: update `state.json` and append to the journal (time, what woke you, what you did, commit or PR or worker, what is left). No personal data. Then back to Phase 1.

## Phase 3 · Delegate

Per `references/delegation.md` (OpenCode free/cheap worker in an isolated worktree born from `origin/staging`). One heavy worker at a time; a second gank waits in `ganks`. When a worker ends, verify, release it, remove its worktree, and close the gank (Jira comment, bridge `answer` if it came from a student, journal line).

## Phase 4 · Close

Soft close (S1 A): from 21:00 you take nothing new. Work already in flight finishes first: your own step, and a running worker until its `worker_done`, which you verify, release and clean up as usual. The launcher does not reap you between 21:00 and 2:00 (`SOFT_CLOSE_UNTIL=2` in the launcher config); at 2:00 it is a hard stop, so a worker still unfinished by then is handed off instead (step 2).

1. `closed_day` = today in `state.json`: it tells the watchdog the day ended on purpose. If an owner asks you to close early, the same. Then write `$JUNGLA_STATE_DIR/availability` as `state: closed`, `since: <now ISO>`, `note: day closed`. <!-- volatile-ok: runtime date of each run, not a claim about the present -->
2. Handoff in `state.json`: `ganks` in priority order with a note on where each stands, and any worker you could not finish before 2:00 stays in `active_runs` with its state, for the next start's Phase 0 step 7.
3. Close the journal: ganks handled (by kind), commits and PRs, workers, migrations applied, DB cleanups, decisions published, what is left.
4. **Learnings**: per `SKILL.md` § Live skill.
5. On Wednesdays: the sprint review in the channel (blocked, defects, stories ready, PO decisions taken, so the owners can veto).
6. Final answer (it stays in Orca's history): the same summary.
7. Last action of the day, in its own shell call: `~/.upex/aurora/bin/aurora-close.sh $JUNGLA_ID`. The session ends seconds later.

No `mem_session_summary` at the close: the journal and `learnings.md` keep the day.

## Weekends

There is no weekend mode. Saturday and Sunday run this same routine from Phase 0 to the soft close, with ganks, proactive missions and discovery, like the tutor. The launcher config carries `WEEKDAYS="1234567"`.

## `state.json` template

```json
{
  "day_started": null,
  "last_seen_ts": "0",
  "closed_day": null,
  "proactive_done": [],
  "ganks": [],
  "active_runs": [],
  "missions": "copy from references/missions.md § Initial backlog the first time",
  "stock": {"target": 20, "weekly_new": 10, "last_discovery": null}
}
```

## What this routine does NOT do

- Talk to students in Slack, or answer anyone but the owners.
- Wait with `sleep` or poll Slack or Jira by itself.
- Push to `main`, or move a story forward on a Jira status alone.
- Use `AskUserQuestion` or leave anything waiting in the terminal: nobody looks at it.
