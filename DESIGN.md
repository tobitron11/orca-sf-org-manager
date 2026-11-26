# Salesforce Org Manager (Orca plugin) – Design

Status: DRAFT, waiting for approval. Date: 2026-11-26.

## Intent
Tobias works in Orca with several worktrees and 16 authenticated Salesforce orgs. He wants to
**never accidentally write to the wrong org**, so the org that the current project/worktree
targets must be visible at all times. He also wants to manage authenticated orgs from inside
Orca: add, re-login (refresh), remove/delete, select default.

## Goals
- Always-visible indicator of the active org for the focused worktree, colored by org type
  (Production red + "PRODUCTION", Sandbox green, Scratch/Dev Edition blue, expired grey/amber).
- Panel to list all orgs with status, set project default, add, re-login, remove, delete.
- Setting the default only ever changes the *project-local* default (`sf config set target-org`
  without `--global`).

## Non-goals (v1)
- No deploy/retrieve/data operations. The plugin never writes to an org itself.
- No publishing to a catalog.
- Production deploy guard (hook on `sf project deploy`) is NOT in v1 – candidate for v2.

## Anti-goals
- A state display that can be stale or wrong (worse than none). If unsure, show "unknown".
- Destructive action by accident: "Remove login" and "Delete org" are separate actions.

## Constraints (verified in Orca 1.4.x bundle)
- Plugins have no process-exec or network capability. `sf` can only be run through a terminal
  the worker creates (`terminal.create`/`terminal.send`) and read back (`terminal.read`).
- The row under the chat box (server/folder/branch chips) is built in and not extensible.
  Extension points used: `contributes.statusBarItems` (max 8, worker-updatable via
  `statusBar.update`, click runs a plugin command) and a sidebar panel (`sandboxed-ui` /
  components panel). Click-to-dropdown is not documented; spike must test whether a command can
  show a picker. Fallback: click opens the manage panel.

## Approaches considered
1. **Panel + status bar driving `sf` via a worker-owned terminal (chosen).**
2. Local helper script/HTTP server + thin panel: more robust reading, still needs terminal route
   for switching, extra moving part.
3. Claude Code skill only (existing `salesforce-development:org` / `set-default`): no persistent
   visual indicator.

## Design
- `orca-plugin.json`: `trusted-worker` (needs `terminal:*`, `workspace:read`), one panel, one
  status bar item `sf-org`, commands `sf-org.open`, `sf-org.refresh`.
- Worker:
  - On enable, on workspace focus change, and every ~60 s: run `sf org list --json` and
    `sf config get target-org --json` in the focused workspace's directory via a dedicated hidden
    terminal; parse JSON; cache in plugin storage.
  - Update status bar item: text `<alias> · <type>`, tone by type, tooltip with username and
    instance URL.
  - Parse failure/timeout → item shows `Org: unknown` in warning tone.
- Panel: current-org card, org list (type, status, `[Set default]`, `[⋯]`), "Expired" group with
  "Remove all expired", "Add org" (Production / Sandbox / Custom domain).
- Actions (all via terminal): set default `sf config set target-org <alias>`; add
  `sf org login web --alias <a> [--instance-url <u>]`; re-login = same on an existing alias;
  remove login `sf org logout --target-org <a> --no-prompt` (after confirm); delete
  `sf org delete scratch|sandbox` (never offered for production; user must type the alias).
- Org type derived from `sf org list --json` fields (`isSandbox`, `isScratch`, instance URL);
  production = anything not sandbox/scratch/dev-edition-trial.

## Plan of work
1. Spike (throwaway): can a worker create a terminal, run `sf org list --json`, and read clean
   output back? Can a status bar command show a picker?
2. Build worker + status bar item.
3. Build panel and actions.
4. Test with `orca plugin check`, `dev load`, `shot`; manual run against the real orgs
   (read-only actions first).

## Left to the builder
Terminal output parsing details, polling interval, exact colors/icons, panel layout.

## My calls (not discussed explicitly)
- Plugin lives in `~/orca-plugins/sf-org-manager`, outside the Capstone repo.
- 60 s refresh interval; project-local default only.
