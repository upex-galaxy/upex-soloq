---
id: project
title: 'Project instructions'
load_when: 'anything specific to this project: its own rules, conventions, exceptions and its reading of shared doctrine'
triggers: []
paths: []
---

# Project instructions

> Section `project` of the project instructions: the project-owned overlay. Every other file in `.agents/instructions/` is shared doctrine that `bun sync` keeps in step with the boilerplate; this one holds what is true only for this repository, and no sync ever touches it. A rule here may narrow a shared rule for this project and must say which one; it never silently contradicts a Critical Rule.

## Product & Domain Context

**SoloQ** is an invoicing platform for LATAM freelancers. Users create professional invoices, manage clients, generate and email PDF invoices (via `@react-pdf/renderer` and `resend`), and track payments and reminders.

### Core Database Entities

- `profiles` — user profile (`user_id`, `email_verified`, `last_login_at`)
- `business_profiles` — freelancer business identity (`business_name`, `logo_url`, `tax_id`, `contact_email`, `payment_methods`)
- `clients` — billable clients (`user_id`, `name`, `email`, `company`, tax info)
- `invoices` — invoice header (`user_id`, `client_id`, `invoice_number`, `status`, `issue_date`, `due_date`, `subtotal`, `tax_amount`, `total`)
- `invoice_items` — line items (`invoice_id`, `description`, `quantity`, `unit_price`, `subtotal`)
- `payments` — recorded payments (`invoice_id`, `amount_received`, `payment_date`, `payment_method`)

### Invoice Lifecycle & Domain Enums

- **Invoice status flow:** `draft -> sent -> paid`, `sent -> overdue -> paid`, `sent -> cancelled`
- **`invoice_status`:** `draft`, `sent`, `paid`, `overdue`, `cancelled`
- **`discount_type`:** `percentage`, `fixed`
- **`payment_method_type`:** `bank_transfer`, `paypal`, `mercado_pago`, `cash`, `other`
- **`subscription_plan`:** `free`, `pro`
- **`subscription_status`:** `active`, `canceled`, `past_due`, `incomplete`
- **`invoice_event_type`:** `created`, `updated`, `sent`, `reminder_sent`, `viewed`, `paid`, `cancelled`

## Application Layout & QA Suite

- `src/app/(auth)/` — public auth routes (`login`, `signup`) and `src/app/auth/callback/`
- `src/app/(app)/` — authenticated routes (`dashboard`, `invoices`, `clients`, `settings`)
- `src/lib/supabase/` — Supabase clients (`client.ts`, `server.ts`, `admin.ts`)
- `src/types/supabase.ts` — generated database types
- `supabase/migrations/` — SQL migrations (schema source of truth)
- `qa/` — KATA Playwright test automation suite (own `package.json`, `qa:test*` scripts in root `package.json`)
- `scripts/seed-data.sql` — product seed data
- `cli/resend.ts`, `cli/sync-openapi.ts`, `cli/xray/` — project-specific CLIs kept alongside the boilerplate updater

## Git Strategy (this repository)

SoloQ uses `main-integration` as declared in `.agents/project.yaml`:

- **`staging`** is the integration branch: create feature/fix/chore branches from `origin/staging` and target `staging` for all PRs (auto-deploys to staging).
- **`main`** is reserved for production releases promoted from `staging`. Never branch from or open regular PRs against `main`.

## Project context skills

The `<aspect>-context` skills this project created (`/project-context context-skill`), one row each. The prompt hook routes a prompt that matches a row's Triggers to that skill's `SKILL.md`, and `bun run docs:check` counts a skill listed here as rostered. This file survives `bun sync`, so a row here keeps routing after every update; the shared skills section does not. Triggers are backticked, case-insensitive regexes separated by commas; write a `|` inside one as `\|`. The optional `Unless` column lists backticked section ids or project-skill slugs: when one of those rows fires on the same prompt, this row does not route, unless the prompt names this skill or a `ROUTE-SCOPE:` line names its id. Use it for a broad row, such as a persona skill, that must stay off coding prompts. Add the column to the header too, or no reader sees it.

<!-- project-skills:start -->

| Skill    | Load when                                                                                                                                                                                                           | Triggers                              | Loaded by                | Unless |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------ | ------ |
| `jungla` | running as El Jungla, SoloQ's Forward-Deployed Engineer conductor session that watches Jira (`SQ`) and the Aurora tutor bridge and dispatches ganks; per-project values live in `.agents/skills/jungla/jungla.conf` | `el jungla`, `jungla-soloq`, `\bgank` | Aurora / Orca automation |        |

<!-- project-skills:end -->
