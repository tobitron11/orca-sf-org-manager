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
