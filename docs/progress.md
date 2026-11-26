# SDD ledger — plan: /Users/tobias.plewka/orca-plugins/sf-org-manager/docs/plan.md
Pre-flight: T2->T3 (runSf/parseOrgList/OrgInfo) ok
Task 1: in progress; spike code written, awaiting user approval to load plugin
Ruling: worker is trusted-worker Node process -> run sf via child_process directly instead of terminal scraping — doc says full user-level access; removes the terminal-parsing risk — if wrong, fall back to terminal runner
Ruling: status bar click = command with action sidebar.right.toggle (no picker available) — declarative, documented
Task 1: complete (spike.md; verified sf via worker + statusBar.update screenshot)
Ruling: type detection = URL heuristics (orgfarm|trailsignup|trailblaze|storm-|dev-ed => devedition; isSandbox/isScratch flags; else production) — isSandbox false for demo orgs — misclassified demo as red = noisy, never as green
Ruling: Task 2 runSf = execFile wrapper, not terminal markers (spike) — simpler and robust; terminal/log capabilities not needed
Task 2: complete (orca plugin test 12/12)
Task 5a: buildAction complete (delete guard, no --global) 12/12
Task 3: complete (status bar verified by screenshot; live setDefault round-trip verified, default restored to capstone-final)
Task 4: complete (panel rendered via orca plugin shot; check ok)
Task 5: complete (actions tested; destructive actions NOT live-tested)
Task 6: README written

## Final review fix pass (suite 26/26 green)
- Final: fixed H1 refresh blocked by slow login — "H1" RED→GREEN, suite 26/26 (refresh coalesced, outside action queue)
- Final: fixed H2 timed-out config read shown as "No default org" — "H2" RED→GREEN
- Final: fixed H3 unmatched target-org shown as "no default" — "H3" RED→GREEN
- Final: fixed H4 unanchored dev-URL heuristic (production My Domains misclassified) — "H4" RED→GREEN
- Final: fixed M1/M2 stale/remote cwd — "M1/M2" RED→GREEN
- Final: fixed M3 logout/delete by username + actions refused when state not ok + re-list first — buildAction/delete tests RED→GREEN (the "refused while refresh failed" test was already green before, weak)
- Final: fixed M4 setDefault cwd mismatch — "M4" RED→GREEN
- Final: fixed M5 add on existing alias — "M5" RED→GREEN
- Final: fixed M6/low busy label survives refreshes and resets after failure (covered by H1 path, no dedicated test)
- Final: Ruling: timeout/bad-json/sf-missing from `config get` fail the whole refresh; sf-error counts as unset — a missing .sf/config.json is normal — wrong if sf-error also hides real failures
- Final: Ruling: dev/demo orgs recognised only by anchored hostnames (orgfarm|trailsignup|storm-*, *.trailblaze, *.develop, *-dev-ed); everything else is production — fails safe (loud red) — a new demo-org host pattern shows as PRODUCTION until added
- Final: minor (deferred): no confirm step when setting a production org as default
- Final: minor (deferred): scratch-org connectedStatus unverified against a real scratch org
- Final: minor (deferred): ENOENT/stderr error messages imprecise
- Final: minor (deferred): expired production org shown amber, not red
- Final: minor (deferred): removeExpired does N refreshes
- Final: minor (deferred): manifest leftovers (sf-org.spike command, placeholder description, no sf-org.refresh command)
- Final: minor (deferred): 20 s timeout on `org list` may be short for 16+ orgs
- UI pass: compact responsive panel, rename alias (sf alias set/unset, keeps project default), Open org, cloud panel icon; popup on status bar click NOT possible (no popover API); tests 29/29
- Global default: flagged in status bar '(global)' and panel (warning callout + 'Pin to this project'); verified live by blanking local configs (restored); tests 32/32
