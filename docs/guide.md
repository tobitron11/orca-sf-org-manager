# Org Manager for Salesforce: guide

This is the full reference. The [README](../README.md) covers install and the short version.

## Which folder it looks at

The plugin follows the worktree that has focus in Orca. It asks Orca for the focused workspace and uses its local path. Remote workspaces (over SSH) are not supported; for those the status bar says the org is unknown instead of showing the org of a different worktree.

When you switch worktrees, the status bar first says `Org: checking…` and then shows the new worktree's org once `sf` has answered.

## When it refreshes

- When the plugin starts
- When the focused worktree changes
- Every 60 seconds
- When you press the refresh button in the panel
- After every action you start from the panel

Only one refresh runs at a time. Requests that arrive while one is running trigger exactly one more.

## How the org type is detected

`sf org list` does not say "this is production". The plugin works it out from the fields `sf` reports, in this order:

1. The connection status contains an error: **Expired**.
2. `isScratch` is true, or the instance URL contains `.scratch.`: **Scratch**.
3. `isSandbox` is true, or the instance URL contains `.sandbox.`: **Sandbox**.
4. There is no instance URL, or `sf` does not report `isSandbox` at all: **Unknown**.
5. The host looks like a Developer Edition or demo org: **Dev/Demo**. That covers `*-dev-ed.*.salesforce.com`, `*.develop.my.salesforce.com`, `*.trailblaze.my.salesforce.com`, and hosts starting with `orgfarm-`, `trailsignup-` or `storm-`.
6. Anything else: **PRODUCTION**.

The last rule is deliberate. A non-sandbox org the plugin cannot place is shown as production, because a false red warning costs you a second look and a false green one can cost you a deploy. `isSandbox: false` alone is not enough to call something production, since demo and Developer Edition orgs report it too.

The host patterns are anchored at the start of the host name, so a real production My Domain such as `brainstorm-co.my.salesforce.com` is not mistaken for a `storm-` demo org.

## Status bar states

| Text | Color | When |
| --- | --- | --- |
| `alias · Sandbox` | green | The project's `target-org` is a sandbox |
| `alias · Scratch`, `alias · Dev/Demo` | accent | A scratch org, Developer Edition or demo org |
| `alias · PRODUCTION` with a warning icon | red | Production |
| `alias · Expired`, `alias · Unknown` | amber | The login has expired, or the type can't be worked out |
| `Org: unknown (target-org "x" not found)` | amber | `target-org` is set, but no login matches it (the login was removed, or the alias points somewhere else) |
| `Org: unknown` | amber | `sf` could not be run or returned an error. The tooltip asks whether `sf` is installed. |
| `No default org` | neutral | The project has no `target-org` |
| `Not a Salesforce project` | neutral | The folder has no `sfdx-project.json` |

A `(global)` suffix means the value comes from your global `sf` config, because the project has none of its own. The panel then offers to pin it to the project. Outside a Salesforce project the global default is never shown as the project's org.

The tooltip shows the username and instance URL, and says when the org is not connected.

Clicking the status bar item toggles Orca's right sidebar, where the panel lives. Orca's status bar cannot open a picker, so switching orgs happens in the panel.

## Panel actions

Actions run one at a time. Before each one the plugin reads the org list again, so it never acts on a stale list.

**Set default.** Runs `sf config set target-org <alias>` in the project folder. It never sets the global default. If you switched worktrees between opening the panel and pressing the button, it refuses and asks you to refresh.

**Add org.** Pick a sandbox (`test.salesforce.com`), production or Developer Edition (`login.salesforce.com`), or a custom `https://` My Domain URL. It runs `sf org login web` and waits up to five minutes for the browser login. You can cancel while it waits, which stops `sf` and frees its callback port. If the alias already exists, it asks you to use Re-login instead. With "set as project default" ticked, the new org also becomes the project's `target-org`.

**Re-login.** Runs `sf org login web` again for the same alias and instance URL. Same five-minute wait and cancel as Add org.

**Open.** Runs `sf org open` and opens the org in your browser. Only offered for connected orgs.

**Manage.** Shows the Org ID, read with `sf org display`. That command also prints an access token; the plugin reads the ID and discards the rest.

**Rename.** Sets the new alias with `sf alias set` and removes the old one with `sf alias unset`. If the org was the project default, the project's `target-org` is updated to the new alias. Other projects that point at the old alias show "unknown" until you set a new default there. An alias can't be empty, start with `-` or contain `=`.

**Remove login.** Runs `sf org logout --no-prompt` after a confirmation. It only forgets the login on your machine; the org itself is not touched. It targets the username, so an alias that changed in the meantime can't send it to the wrong org.

**Remove all expired.** The same logout for every expired login, after one confirmation. It reports how many it removed.

**Create project.** Shown outside a Salesforce project. Runs `sf template generate project --template standard` (optionally with `--manifest`) in a temporary folder and copies the result into the current folder. Files that already exist are kept as they are. The project name comes from the folder name.

## Permissions

The plugin is a `trusted-worker`: it starts `sf` as a child process with your user rights. The only Orca capability it asks for is `workspace:read`, to know which worktree has focus. Orca shows these permissions and a fingerprint when you install, and asks again if a new version changes them.

## Limits

- Remote (SSH) workspaces are not supported.
- The org type is inferred, as described above. An org with an unusual host can show as PRODUCTION when it isn't.
- The status bar item can't open a picker; it opens the sidebar.
- There is no check that blocks `sf project deploy` against production. The plugin shows you the target; stopping the command is up to you.
