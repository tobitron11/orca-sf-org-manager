<p align="center">
  <img src="media/icon.png" width="128" height="128" alt="Org Manager for Salesforce icon">
</p>

<h1 align="center">Org Manager for Salesforce</h1>

<p align="center">
  Salesforce org management for <a href="https://github.com/stablyai/orca">Orca</a>: connect orgs, pick each project's default org, and always see which org the focused worktree retrieves from and deploys to.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Orca-1.4.248%2B-black" alt="Orca 1.4.248 or later">
  <img src="https://img.shields.io/badge/needs-sf%20CLI-00A1E0" alt="Needs the Salesforce CLI">
</p>

<p align="center">
  <img src="media/cover.png" alt="Orca's status bar showing acme-uat · Sandbox in green and acme-prod · PRODUCTION in red, next to the Org Manager panel with the project default org on top and the other logged-in orgs below">
</p>

---

In VS Code, Salesforce's extensions handle the org side of your work: they show the default org in the status bar, authorize new orgs and create projects, all on top of the `sf` CLI. Orca had nothing like that. You had to remember the right `sf` commands, and the project's target org sat in a config file you never look at.

This plugin adds that to Orca. Connect orgs through the browser login, re-login expired ones, clean up old logins, and set each project's default org. That default is the org every `sf project retrieve start` and `sf project deploy start` in the project uses, whether you run it in the terminal or an agent runs it for you.

The focused worktree's org sits in Orca's status bar, colored by org type, and switches the moment you switch worktrees. When you work in several worktrees at once, each can point at a different org, and you always see which one. Production is red and says PRODUCTION. In a folder that isn't a Salesforce project yet, the panel creates the standard project for you.

The plugin runs the `sf` CLI you already have. It doesn't run retrieves or deploys itself, never changes anything inside an org, and only runs commands that change local state when you press a button.

## The status bar

The item shows the alias and the org type of the project's `target-org`:

| Status bar | Meaning |
| --- | --- |
| `acme-uat · Sandbox` in green | A sandbox |
| `feature-login · Scratch` or `demo-org · Dev/Demo` in the accent color | A scratch org, Developer Edition or demo org |
| `⚠ acme-prod · PRODUCTION` in red | Production |
| Amber | Expired login, unknown org type, or the target org matches no login |
| `No default org` | The project has no `target-org` |
| `Not a Salesforce project` | The folder has no `sfdx-project.json` |

A `(global)` suffix means the project has no default of its own and inherits your global one. Clicking the item opens the panel. While a new worktree is being read, the item says `Org: checking…`, so you never see the previous worktree's org.

## The panel

<p align="center">
  <img src="media/screenshot-production.png" alt="The panel with a red PRODUCTION project default card for acme-prod">
</p>

The project's default org sits on top. Every other login is below it with **Set default**, **Open** (opens the org in your browser) and **Re-login**. Under **Manage** you find the Org ID, a rename field for the alias and **Remove login**. Expired logins are grouped at the bottom, and **Remove all expired** clears them after a confirmation.

**Add org** starts the browser login for a sandbox, production or a custom My Domain URL, and can make the new org the project default in the same step. A login waits up to five minutes for you and can be cancelled.

In a folder without `sfdx-project.json`, the panel says so and offers **Create project** (with or without a manifest). It generates the standard project with `sf template generate project` in a temporary folder and copies it in without overwriting any file that is already there.

## Privacy

The plugin makes no network calls of its own and has no telemetry. Everything goes through the `sf` CLI on your machine, with your user rights (it is a `trusted-worker` plugin).

On its own it runs two read-only commands: `sf config get target-org` and `sf org list`. It runs them when it starts, when you switch worktrees, every 60 seconds and when you press refresh. Opening **Manage** runs `sf org display` and keeps only the Org ID; the access token in that output is dropped.

Everything else runs only when you press a button:

- **Set default** runs `sf config set target-org` in the project. It never uses `--global`.
- **Add org** and **Re-login** run `sf org login web`.
- **Open** runs `sf org open`.
- **Rename** runs `sf alias set` and `sf alias unset`.
- **Remove login** and **Remove all expired** run `sf org logout`. This only forgets the login on your machine; the org is not touched.
- **Create project** runs `sf template generate project`.

There is no button that deletes an org.

## Requirements

- [Orca](https://github.com/stablyai/orca) 1.4.248 or later
- The [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli) (`sf`) on your `PATH`. On Windows the plugin also finds the `sf.cmd` installs from npm and the Salesforce installer.

## Install

```sh
orca plugin install tobitron11/orca-sf-org-manager
# Orca prints a fingerprint for the plugin's permissions. Check it, then:
orca plugin install tobitron11/orca-sf-org-manager --approve <fingerprint>
```

This installs the newest tagged release. The plugin is also listed in the [Orca plugin directory](https://orca.dev/plugins) as `tobitron11.sf-org-manager`.

## Build from source

There are no dependencies to install; Orca builds the TypeScript itself.

```sh
git clone https://github.com/tobitron11/orca-sf-org-manager.git
cd orca-sf-org-manager
orca plugin test .                       # unit tests
orca plugin check .                      # renders the panel scenarios
orca plugin dev load .                   # prints a fingerprint
orca plugin dev load . --approve <fingerprint>
```

After a change, `orca plugin dev reload .` picks it up.

## Documentation

[docs/guide.md](docs/guide.md) has the full reference: how org types are detected, every status bar state, what each panel action does, and the known limits.

## Author

Made by Tobias Plewka. Find me on [LinkedIn](https://www.linkedin.com/in/tobias-plewka).

If the plugin saves you from one deploy to the wrong org, you can [buy me a coffee](https://buymeacoffee.com/tobitron).

## Status and license

Version 0.2.1. Issues and pull requests are welcome. MIT licensed, see [LICENSE](LICENSE).

This is an independent project and is not affiliated with or endorsed by Salesforce.
