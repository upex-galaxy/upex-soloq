# `.context/ADR/` — Architecture Decision Records

Append-only log of the **important, hard-to-reverse** architectural decisions made on this project. One file per decision. Decisions are never deleted — they are **superseded** by newer ADRs that link back, so the history of _why the system is the way it is_ stays intact.

The point: a future human or AI session can read these instead of re-litigating a settled decision or silently violating an invariant it didn't know existed.

---

## What an ADR is (and is not)

An ADR captures a single decision: the context that forced it, the option chosen, the alternatives rejected, and the consequences the team accepted. It is a **source-of-truth document**, not a cache — nothing regenerates it, and it is committed to git like code.

It is the right artifact when an architectural decision (one that shapes system structure, a cross-cutting concern or a system-wide invariant) passes all three gates:

| Gate                               | Question                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| **1. Hard to reverse**             | Would changing it later mean touching many files, migrating data, or coordinating across the team? |
| **2. Surprising without context**  | Would a future reader ask why it was done this way?                                                |
| **3. A real trade-off**            | Were there genuine alternatives, with one picked for stated reasons?                               |

Examples that earn an ADR: auth/authorization model, data-access pattern, error/response contract, multi-tenancy model, state-management approach, API style (REST vs RPC vs GraphQL), a framework/library choice with real lock-in, deployment topology, a cross-cutting invariant every feature must uphold.

**NOT an ADR** (these have other homes):

- Bug fixes and their root causes → engram `mem_save` + the story's `bug-fix.md`.
- Local refactors, naming tweaks, formatting → just the commit.
- Single-use code or speculative abstraction → no record needed.
- **Story-local technical decisions** (which hook, which component, a one-file trade-off) → they stay in that story's `implementation-plan.md` under `## Technical Decisions`. Promote one to an ADR **only** when it passes all three gates above.

---

## Status lifecycle

```
Proposed ──→ Accepted ──→ Superseded   (by ADR-NNNN, which links back)
                   └────→ Deprecated   (no longer applies; nothing replaces it)
```

- **Proposed** — the decision is still open; the ADR names what is unresolved. An ADR that records a decision the human already approved starts as `Accepted`.
- **Accepted** — binding. Downstream work must honor it.
- **Superseded** — a newer ADR replaces it. Set `Superseded by: ADR-NNNN`; the new ADR sets `Supersedes: ADR-MMMM`. **Do not edit the old decision body** — leave it as the historical record.
- **Deprecated** — the decision no longer applies and nothing replaces it (e.g. the feature was removed).

**Append-only.** Never delete an ADR file. Never rewrite a decision after it is Accepted — supersede it with a new one. The only in-place edit allowed on an Accepted ADR is flipping its `Status` line and adding the `Superseded by` / `Deprecated` pointer.

---

## How to write one

1. Copy [`ADR-NNNN-template.md`](./ADR-NNNN-template.md) to `ADR-<NNNN>-<slug>.md`.
   - `<NNNN>` = next free 4-digit number, zero-padded (`0001`, `0002`, …). Numbers are never reused.
   - `<slug>` = short kebab-case summary (`unified-api-authentication`, `event-sourced-orders`).
2. Fill every section. If a decision is still open, set `Status: Proposed` and say what's unresolved.
3. Add a row to the **Index** below.
4. If it supersedes an existing ADR, wire both directions (`Supersedes` / `Superseded by`) and flip the old one's `Status`.

Who authors: a human architect directly, **or** an AI workflow that detected an ADR-worthy decision and drafted it for human approval — `/project-foundation` (SRS architecture phase, seeds the first batch) and `/sprint-development` (Stage 1 planning, promotes a story/feature decision that passes all three gates). Either way, `Status: Accepted` means a human approved the decision: an ADR that records a decision the human already took (a decision deck, a chat answer, an approved plan) is written `Accepted` from the start, naming the approval in `Deciders`; only a decision still open is `Proposed`. The detection + authoring procedure for AI workflows lives in `.agents/skills/agentic-dev-core/references/adr-doctrine.md`.

---

## Index

| ADR | Title | Status | Supersedes | Superseded by |
| --- | ----- | ------ | ---------- | ------------- |
| — | *(No project ADRs recorded yet — add `ADR-0001-<slug>.md` here.)* | — | — | — |

> Keep this table in sync whenever an ADR is added or its status changes. It is the fast index every session reads first.

---

## References

- Template: [`ADR-NNNN-template.md`](./ADR-NNNN-template.md)
- AI detection + authoring doctrine: `.agents/skills/agentic-dev-core/references/adr-doctrine.md`
- Where this folder sits in the bigger map: `.context/README.md` and root `CONTEXT.md` §6
- Decisions about _the framework itself_ (why the repo is structured this way) live in `CONTEXT.md` §6, not here. This folder is for decisions about **the product you are building** with the boilerplate.
