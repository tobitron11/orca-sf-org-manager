# Salesforce Org Manager (Orca plugin)

Shows which Salesforce org the focused worktree targets (status bar + sidebar panel) and manages authenticated orgs.

- **Status bar:** `alias · Sandbox` (green), `Dev/Demo`/`Scratch` (accent), `⚠ alias · PRODUCTION` (red), expired/unknown (amber). Click toggles the right sidebar.
- **Panel:** set the project default (`sf config set target-org`, project-local only), add an org (browser login), re-login, remove login, delete scratch/sandbox orgs (type alias to confirm), remove all expired logins.
- Refreshes on enable, on workspace changes and every 60 s. Production is never deletable from here. The plugin only runs read-only `sf` commands on its own; writes happen only on button presses.

## Install (dev)
```
orca plugin dev load ~/orca-plugins/sf-org-manager        # prints a fingerprint
orca plugin dev load ~/orca-plugins/sf-org-manager --approve <fingerprint>
```
It is a `trusted-worker`: it runs `sf` as a child process with your user rights.

## Limits
- Org type is inferred (sandbox/scratch flags + instance URL pattern). `isSandbox: false` alone is not production: demo orgs (orgfarm/trailsignup/trailblaze/storm) are shown as Dev/Demo. An unrecognised non-sandbox org is shown as PRODUCTION (fails loud).
- The status bar cannot open a picker; click opens the sidebar.
- v2 idea: hook that warns/blocks `sf project deploy` against a production default.
