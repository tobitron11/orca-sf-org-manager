# Salesforce Org Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Orca plugin that always shows the focused worktree's Salesforce default org in the status bar and lets Tobias select, add, re-login, remove and delete orgs from a panel.

**Architecture:** `worker-panel` plugin: a TypeScript worker owns a hidden terminal, runs `sf ... --json` wrapped in markers, parses the output, caches it in plugin storage, updates the status bar item and answers panel requests. The components panel renders the cached state and sends action requests to the worker.

**Tech Stack:** Orca plugin API 1 (`orca plugin create --template worker-panel`), TypeScript/TSX (no build step), `sf` CLI v2, `orca plugin test/check/dev`.

**Spec:** `/Users/tobias.plewka/orca-plugins/sf-org-manager/DESIGN.md`

## Global Constraints

- Plugin dir: `~/orca-plugins/sf-org-manager`; outside the Capstone repo.
- Needs `engines.orca >= 1.4.248` (status bar items); worker has `terminal` + `workspace:read` capabilities only.
- Plugin never runs `sf` against an org except read-only `org list` / `config get` and the explicit user actions below.
- Default is set only project-locally: `sf config set target-org <alias>` (never `--global`).
- Colors by type: Production red + text `PRODUCTION`; Sandbox green; Scratch/Dev Edition blue; Expired amber/grey; unknown = warning tone, text `Org: unknown`.
- "Remove login" (`sf org logout`) and "Delete org" (`sf org delete scratch|sandbox`) are separate actions; delete is never offered for Production and requires typing the alias.
- Refresh: on enable, on workspace focus change, every 60 s.

## Review Focus

- Alias with spaces/odd characters (e.g. `Data 360 Operational Excellence Hands-On Lab`): commands must quote it.
- Project with no `.sf/config.json` / no target-org: show "No default org", not an error.
- `sf` missing or prints non-JSON (update notices, warnings on stderr): parser must still find the marked JSON or report unknown.
- Terminal output wrapped/truncated (long JSON): no partial parse; result must be rejected, not guessed.
- Default org that is expired (`DomainNotFoundError`): indicator shows expired state, not a green sandbox.

---

### Task 1: Spike (throwaway, decides the design)

**Files:**
- Create: `~/orca-plugins/sf-org-manager` via `orca plugin create ~/orca-plugins/sf-org-manager --template worker-panel --name "Salesforce Org Manager"`

**Interfaces:**
- Produces: a written verdict in `docs/spike.md` answering the three questions below; no production code kept.

- [ ] **Step 1:** Scaffold the plugin and load it: `orca plugin dev load ~/orca-plugins/sf-org-manager --approve`.
- [ ] **Step 2:** In the worker, via a command, call `terminal.create` for the focused workspace, send `echo __B__; sf org list --json | jq -c .; echo __E__`, wait, `terminal.read` (maxLines 2000). Record in `docs/spike.md`: is the JSON on one intact line, are there ANSI codes, how long to wait.
- [ ] **Step 3:** Repeat with `base64` encoding (`sf org list --json | base64 | tr -d '\n'`) if Step 2 shows wrapping/corruption; record which encoding is reliable.
- [ ] **Step 4:** Add a static `statusBarItems` entry with a command and test whether the command can show any picker/menu; if not, record "click opens panel" (via the panel-opening mechanism the template supports).
- [ ] **Step 5:** Run `orca plugin dev reload` and `orca plugin logs`; confirm the status bar item updates through `statusBar.update`. Record results; tell Tobias the verdict before Task 2.

### Task 2: Terminal runner and org parsing (worker core)

**Files:**
- Create: `src/sf-runner.ts`, `src/org-model.ts`, `src/org-model.test.ts`

**Interfaces:**
- Produces:
  - `runSf(orca: OrcaWorkerApi, workspaceId: string, args: string[]): Promise<{ ok: true; json: unknown } | { ok: false; reason: 'timeout' | 'no-marker' | 'bad-json' | 'sf-missing' }>` (quotes each arg; uses the encoding the spike chose).
  - `type OrgType = 'production' | 'sandbox' | 'scratch' | 'devedition' | 'expired' | 'unknown'`
  - `type OrgInfo = { alias: string; username: string; instanceUrl: string; type: OrgType; connected: boolean; isProjectDefault: boolean }`
  - `parseOrgList(listJson: unknown, targetOrg: string | null): OrgInfo[]`

- [ ] **Step 1:** Write failing tests in `src/org-model.test.ts` using a fixture copied from a real `sf org list --json` (sanitized): `capstone-final` → `sandbox`, `isProjectDefault` true; `dev19` (`DomainNotFoundError`) → `expired`, `connected` false; `mindful-panda` (`.trailblaze.my.salesforce.com`) → `devedition`; `targetOrg: null` → no default; an org whose instance URL is not sandbox/scratch/dev edition → `production`.
- [ ] **Step 2:** Run `orca plugin test` → FAIL.
- [ ] **Step 3:** Implement `parseOrgList` in `src/org-model.ts` using the `sf` JSON fields (`isSandbox`, `isScratch`/scratch list, `connectedStatus`, `instanceUrl`); expired wins over type.
- [ ] **Step 4:** Implement `runSf` in `src/sf-runner.ts` with a 15 s timeout; add tests with a mocked host (`orca/testing`) for `no-marker`, `bad-json`, and an alias with spaces being quoted.
- [ ] **Step 5:** `orca plugin test` → PASS; commit `feat: sf runner and org parsing`.

### Task 3: Status bar indicator and refresh loop

**Files:**
- Modify: `orca-plugin.json` (`contributes.statusBarItems: [{ id: "sf-org", command: "sf-org.open" }]`, command `sf-org.open`), worker entry `src/worker.ts`
- Create: `src/status.ts`, `src/status.test.ts`

**Interfaces:**
- Consumes: `runSf`, `parseOrgList`, `OrgInfo`.
- Produces: `statusFor(orgs: OrgInfo[], hasProject: boolean): { text: string; tone: string; tooltip: string }`; storage key `orgs` holding the latest `OrgInfo[]` and `lastCheckedAt: number`.

- [ ] **Step 1:** Failing tests for `statusFor`: production → text contains `PRODUCTION`, error tone; sandbox default → `capstone-final · Sandbox`, success tone; no default → `No default org`; expired default → warning tone; empty/failed → `Org: unknown`.
- [ ] **Step 2:** Implement `statusFor`; run tests → PASS.
- [ ] **Step 3:** In `worker.ts` run `sf config get target-org --json` + `sf org list --json` on enable, on `workspace.changed`, and every 60 s; store the result; call `statusBar.update`. Project directory = focused workspace.
- [ ] **Step 4:** `orca plugin check`, `orca plugin dev reload`, `orca plugin shot <key> --status-bar`; confirm it shows `capstone-final · Sandbox`. Commit `feat: status bar org indicator`.

### Task 4: Panel (read-only view + set default)

**Files:**
- Create: `src/panel.tsx`, `src/protocol.ts` (requests: `getState`, `setDefault`), `src/panel.check.ts`
- Modify: `src/worker.ts`

**Interfaces:**
- Produces: worker handlers `getState(): { orgs: OrgInfo[]; checkedAt: number; branch: string }`, `setDefault({ alias: string }): { ok: boolean; message?: string }`; `setDefault` runs `sf config set target-org <alias>` then refreshes.

- [ ] **Step 1:** Failing worker test: `setDefault({alias:'Data 360 Operational Excellence Hands-On Lab'})` sends a correctly quoted command and never `--global`.
- [ ] **Step 2:** Implement handler and the panel: current-org card (colored by type), org list with `[Set default]`, "Expired" group, `⟳` refresh button.
- [ ] **Step 3:** Add panel check states (production default, expired default, no default) in `src/panel.check.ts`; `orca plugin check` passes; `orca plugin shot` the panel and review the image.
- [ ] **Step 4:** Manually set default to another connected org and back; verify `.sf/config.json` changes and the status bar follows within 5 s. Commit `feat: org panel and set default`.

### Task 5: Add, re-login, remove, delete

**Files:**
- Modify: `src/protocol.ts`, `src/worker.ts`, `src/panel.tsx`; Create: `src/actions.ts`, `src/actions.test.ts`

**Interfaces:**
- Produces: `buildAction(kind, org, opts): string[]` returning the `sf` args for `add` (`org login web --alias A [--instance-url U]`), `relogin`, `logout` (`org logout --target-org A --no-prompt`), `delete` (`org delete scratch|sandbox --target-org A --no-prompt`); throws for `delete` on `production`/`devedition`/`expired` orgs of unknown kind.

- [ ] **Step 1:** Failing tests: delete on production throws; delete requires the typed alias to equal the org alias; add with Sandbox uses `--instance-url https://test.salesforce.com`; relogin reuses the existing alias and instance URL.
- [ ] **Step 2:** Implement `buildAction` and worker handlers; login actions run in a visible terminal (the browser flow needs user attention), others hidden.
- [ ] **Step 3:** Panel UI: "Add org ▾", per-org `⋯` menu (Re-login, Remove login, Delete org), "Remove all expired" with a confirm listing the aliases; delete asks to type the alias.
- [ ] **Step 4:** Manual verification only against throwaway/expired orgs: re-login one `capstone-team7`-style org; remove one expired org; confirm production delete is not offered. Commit `feat: org management actions`.

### Task 6: Polish and handoff

**Files:**
- Modify: `orca-plugin.json` (description, icon), `README.md` (install: `orca plugin dev load`)

- [ ] **Step 1:** Run full `orca plugin test` and `orca plugin check`; both pass.
- [ ] **Step 2:** Walk through Review Focus items manually (alias with spaces, no `.sf/config.json`, `sf` missing via a temporarily renamed PATH entry, expired default); confirm each result matches Review Focus.
- [ ] **Step 3:** Write README with install steps and known limits (no picker on status bar click if the spike said so; v2 idea: production deploy guard). Commit `docs: readme`.

---

## Self-review

- Spec coverage: indicator (T3), panel/select (T4), add/re-login/remove/delete/stale cleanup (T5), project-local default (Global Constraints, T4), unknown state (T3), spike (T1). Production deploy guard intentionally absent (non-goal).
- Types consistent: `OrgInfo`, `OrgType`, `runSf`, `statusFor`, `buildAction` used identically across tasks.
- Task 1's result may change Task 2's encoding and Task 3's click behavior; those tasks follow `docs/spike.md`.
