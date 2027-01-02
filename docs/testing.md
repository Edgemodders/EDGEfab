---
title: Tests
---

# Tests

Every test of EDGEfab, with the steps to run it again, what should happen, and each run's result. Add a test here when it is first run. **Release gate (the owner's rule):** no release until every test of the builds since the last release has passed. Untested or failed stops it.

In-game steps use REDnode's **Test timer** (Start, then Mark after each numbered step) only when a test says it needs it, to tie log lines to steps. The owner's word on what they saw is the record otherwise (owner, 2026-11-17).

F1's tests come first, then F0's checks.

## At a glance

Last updated 2027-01-01. Each row links to its test. **Still open of what the next release needs:** nothing. Connect an Assistant's part C (EF21, the owner's own Claude Desktop) waits until after the release, by the owner's word of 2027-01-02. Linux's part B waits for the Linux builds and holds nothing up, since nothing is published for Linux.

Earlier: **FM started 2026-12-06** (the owner's go): three of its four checks ran offline through REDbridge. A prop's decals are submeshes of its own mesh, EDGEfab's own mask goes into an `.mlmask` and back, and REDcode's 3D view draws layered materials through EDGEmat. One round in the game waits for FMe. **FMa Weathering on a part built the same day:** part A passed offline (34 checks), its six VS Code steps wait (by script or the owner); the game material waits for EDGEmat #22. **A model without normals comes out smooth, and a dense one is simplified, not refused** (2026-12-02): its own offline check passed, with the smoke test, and its three VS Code steps passed by script the same night (EDGEweb, on `7e67fde`). **F3c's steps 3 and 4 and F3d's save warning seen in VS Code 2026-11-30** (EDGEweb, by script), as expected; two small findings fixed 2026-12-01 with a new offline check, `names-check.mjs`, and seen fixed in VS Code the same day (EDGEweb, on `266349b`). **F3d Assistants in Blender built 2026-11-30** (the owner's go the same day): part A passed offline (24 checks, a stand-in assistant in Blender's window); part B needs a Blender MCP server, installed by the owner. F3c's check 53 of 53 with it. **F3c Edit in Blender built 2026-11-29:** part A passed offline (51 checks, and Blender's window by timer; 52 since 2026-11-30). Its VS Code steps 1 to 5 ran by script on 2026-11-29, as expected, with two small findings fixed on 2026-11-30; step 6 is the owner's. **F3b Fix Mesh built 2026-11-28:** part A passed offline (35 checks since 2026-11-29). Its VS Code steps 1 to 4 ran by script, as expected (step 1's per-level message on 2026-11-29); step 5 is the owner's. **F3a:** step 2 seen again on 2026-11-28 with the part names and the turn forward, as expected; only step 5, the owner's, is left. **F3 started 2026-11-26:** F3a (Blender files onto the Desk) passed part A offline. Its VS Code steps 1 to 4 ran by script on 2026-11-27 and found the parts unnamed, fixed on 2026-11-28 (part A 37 checks, the smoke test passed). The same day, at the owner's word, Blender models and GLBs from anywhere are turned to face forward (part A 47 checks with `--add`, the facing check 3 of 3, the smoke test passed). **0.2.1, 2026-11-25:** the release tests passed on its build (the core package, the smoke test, the typecheck, both keys checks, the bridge check and the package check: 11 files, no PowerShell, the fix in the bundled server), and the one test since 0.2.0 passed (EDGEFAB_REDBRIDGE reaches the game bridge). **0.2.0, 2026-11-22:** the release tests passed on its build (the core package, the smoke test, the typecheck, both keys checks and the package check: 11 files, no PowerShell), and every test since 0.1.0 has passed (the keys test, all 6 steps). **Every test for 0.1.0 has passed; the release waits for part materials in EDGEmat's UI** (EDGEmat #12; the owner, 2026-11-18). The Pictures tab passed (offline, and the owner's 11 VS Code steps), and the three release tests (the smoke test, the core package, the keys test's package check) passed again on main `af59fb8` on 2026-11-18 (after Add to Project learned to keep what didn't change), with that change's own check, Rename's check and the Pictures tab's offline check. They run once more on the build that is released. A failed rename's message naming another window's 3D view, and its closed tabs put back, was seen in VS Code on 2026-11-25 (the Pictures tab's Run 3, scripted by the EDGEweb session on 0.2.1): passed.

**Lip sync's six tests moved to REDcode on 2026-11-22**, with the Lip Sync editor (the owner: EDGEfab covers props and clothing only): FL1, the spikes LS1, LS2 and A2F, the head in the tab, and Add a Line, each with every run, are in REDcode's branch `lipsync`, `lipsync/docs/testing.md`. None of them counts for EDGEfab's release gate now.

| Test | Kind | Phase | Last run | Result |
|---|---|---|---|---|
| [FW1: Fit on Body](#fw1-fit-on-body) | Offline by Claude (the game's files, not the game; the MCP server); VS Code by Claude in a test window, then EDGEweb's script | FW | 2026-12-31 | Part A **pass** (33 checks). Part B **pass**, all 8 steps (EDGEweb by script, step 3 after a fix) |
| [FW2: The item](#fw2-the-item) | Offline by Claude (the game's files, not the game; the MCP server); VS Code by EDGEweb's script | FW | 2026-12-31 | Part A **pass** (93 checks). Part B **pass**, all 7 steps (EDGEweb by script) |
| [FW3: Worn in the game](#fw3-worn-in-the-game) | In the game, by the owner or EDGEweb | FW | 2027-01-01 | **Passed**, all 9 steps. Run 1 failed: nothing was drawn on V. Mended, and V wears all five, on both bodies, in first person too, after a restart of the game and in a stride. **Found since:** in first person the ring and the watch weren't drawn any more once V changed glasses, until a load. Mended, and seen right in run 15 |
| [The Shadow Box, installed by EDGEfab](#the-shadow-box-installed-by-edgefab) | Offline by Claude (a stand-in for the game's folder); VS Code and the game by EDGEweb | SB | 2027-01-01 | **Passed**: part A (13 checks), and part B's five steps in VS Code and the game |
| [FW: Worn things given to V](#fw-worn-things-given-to-v) | Offline by Claude (the game's script compiler in a scratch copy); in the game by EDGEweb or the owner | FW | 2027-01-01 | **Passed**: part A, and part B's four steps in the game |
| [FSd: A building into the city](#fsd-a-building-into-the-city) | Offline by Claude (the game's files, not the game); VS Code by EDGEweb's script; the game | FS | 2026-12-31 | Part A **pass** (38 checks). Part B **pass** (6 steps, step 3 again after its wait was mended). Part C: **pass**, all 6 steps (step 2 after a fix: the solid broke once) |
| [FSc: A building's looks and weathering](#fsc-a-buildings-looks-and-weathering) | Offline by Claude (the game's files, not the game); VS Code by EDGEweb's script | FS | 2026-12-30 | Part A **pass** (37 checks). Part B **pass**, all 6 steps (EDGEweb by script, 2026-12-30), step 6 after a fix |
| [FSb: A building from words](#fsb-a-building-from-words) | Offline by Claude (the game's files, not the game); VS Code by EDGEweb's script | FS | 2026-12-30 | Part A **pass** (83 checks, all 22 styles). Part B **pass**, all 6 steps (EDGEweb by script, 2026-12-30), step 6 after a fix. Three seen in the game the same night, right, with no collision yet |
| [FSa: A kit read](#fsa-a-kit-read) | Offline by Claude (the game's files, not the game); VS Code by EDGEweb's script | FS | 2026-12-30 | Part A **pass** (30 checks). Part B **pass**, all 4 steps (EDGEweb by script), its findings mended and seen again the same day |
| [Connect an Assistant](#connect-an-assistant) | Offline by Claude (a scratch home folder, stand-in commands); VS Code by EDGEweb's script; the owner's own assistants (EF21) | The EDGE tools' convention | 2026-12-28 | Part A **pass** (12 tests, one skipped where Windows makes no links). Part B **pass** (EDGEweb by script, 2026-12-28, all 7 steps; the app rows' words shortened after). Part C (the owner's, EF21) not run: Claude Desktop, 3 steps; the other apps skipped, not tried (the owner has none) |
| [EDGEfab on Linux](#edgefab-on-linux) | Offline by Claude (WSL's Ubuntu, REDbridge's first Linux build, the game's files); by hand on the owner's Linux laptop | #14, with EDGEkit #11 | 2026-12-24 | Part A **pass** but for pictures, which that REDbridge can't make on Linux. Part B (L1 to L6) **not run**: needs REDbridge's `linux-native` build, REDcode's and EDGEmat's Linux packages and a build-only run of EDGEfab's Release workflow |
| [F3 and FM: the phase tests](#f3-and-fm-the-phase-tests) | The mod made offline by Claude (`scripts/phase-mod.mjs`); in the game, with EDGEbuilder: EDGEweb's run, or the owner | F3, FM | 2026-12-30 | **Pass**, all 5 steps in the game (EDGEweb's run). **F3 is done** |
| [Open in EDGEfab on REDcode's 3D view](#open-in-edgefab-on-redcodes-3d-view) | In VS Code | F1 | 2026-12-28 | **Pass**, all 5 steps (step 5 by EDGEweb's script, 2026-12-28) |
| [A model split into parts keeps them](#a-model-split-into-parts-keeps-them) | Automated; REDbridge for step 2; step 3 in the game | F1 | 2026-12-23 | **Pass**, all 3 steps; step 3 in the game with the phase tests, 2026-12-30 |
| [Search and Filter in the side bar views](#search-and-filter-in-the-side-bar-views) | Offline by Claude (an adversarial review in five rounds; `scripts/viewquery-check.mjs`); on screen by EDGEweb's script | The EDGE tools' convention | 2026-12-28 | Part A **pass**: the review's 17 findings over five rounds all fixed (the fifth found nothing against the rule), the helper's check 22 of 22. Part B **pass** (EDGEweb, on screen): run 1 found 5, fixed the same night; run 2 on `ffbeca0` all 18 as expected. The Pictures tab's buttons answer as the rest of EDGEfab's do: "Yes" (the owner, 2026-12-26). Since then: rows keep their open state across a filter (helper's check 27 of 27), and one Clear button (2026-12-23, seen on the Desk by Claude, run 3), and a filled funnel with folded rows staying folded (2026-12-25, helper's check 46 of 46), all **as expected** on screen on `ea2165b` (EDGEweb by script, 2026-12-28); the palette's Clear commands named by their view after it. The filled magnifier (2026-12-28): offline **pass**; on screen all 4 steps **as expected** on `7fa938f` (EDGEweb by script, the same day) |
| [MOc: Motion in the 3D view](#moc-motion-in-the-3d-view) | Offline by Claude (REDbridge, REDcode's checkout); VS Code by script or the owner | MO | 2026-12-30 | Part A **pass** (the 7 new checks of `propmotion-check.mjs`, 40 in all). Part B **pass**, all 8 steps (EDGEweb by script, 2026-12-30, on `0513cb2`); a spin turns the same way in the game |
| [MOb: Add Motion](#mob-add-motion) | Offline by Claude (REDbridge, props made here, the MCP server); VS Code by script or the owner; in the game by EDGEweb's run through REDnode; the test project `Projects\EDGEfab_PropMotion` | MO | 2026-12-29 | Part A **pass** (33 checks). Part B **pass** (EDGEweb by script, 2026-12-29: steps 1 to 4 on `9acd6b0`, 5 on `bcac1fc` after its message was mended). Part C, in the game, **pass** (EDGEweb, 2026-12-29, all 7 steps; it moves in the Shadow Box too, time stopped) |
| [MOa: Simple motion](#moa-simple-motion) | Offline by Claude (REDbridge, shapes made here); in the game by EDGEweb's run through REDnode; the test project `Projects\EDGEfab_Motion` | MO | 2026-12-29 | Offline **pass** (10 checks). In the game **pass**, all 7 steps by EDGEweb's run (3, 4 and 6 on the mended `edgefab-simple-motion-test-2`) |
| [GM6: Match Materials](#gm6-match-materials) | Offline by Claude (REDbridge, a scratch Desk and project, EDGEmat's core from its checkout); VS Code steps by the owner or by script | FM (game materials) | 2026-12-29 | Part A **pass** (26 checks, and a copy of the owner's vending machine: the first part at 21 s, done in 37). GM6b in REDcode's 3D view (REDcode main `1a7af75`): offline **pass** (13 checks), and driven by Claude in a test window, as expected, Replace All and Lock too. Part B **pass** (13 steps, 2026-12-30): steps 1 to 9 pass (the owner, 2026-12-25), 11 to 13 as expected (EDGEweb by script, 2026-12-28, 13 after a mending, in full since EDGEmat closed its #35); 10, in the game, passes (EDGEweb's run, 2026-12-29; the owner's "Yes" from its pictures, 2026-12-30) |
| [GM7: Edit a part's material](#gm7-edit-a-parts-material) | Offline by Claude (REDbridge, a scratch Desk); VS Code by Claude, then the owner | FM (game materials) | 2026-12-28 | Part A **pass** (28 checks), and driven by Claude in a test window, as expected. Part B is GM6's steps 11 to 13: **as expected** (EDGEweb by script, 2026-12-28), an edit made while a save is being written too, since EDGEmat closed its #35 |
| [GM8d: Keep as Painted](#gm8d-keep-as-painted) | Offline by Claude (REDbridge, a scratch Desk and project, EDGEmat's core from its checkout, the MCP server); VS Code by EDGEweb's script; the game by EDGEweb | GM (game materials) | 2027-01-01 | **Pass**, 2027-01-01: part A (29 checks), part B (EDGEweb by script, its three findings mended and seen again) and part C in the game. Hairlines at the texture's joins, seen there from under a metre, mended since: to see again, holding nothing up |
| [GM8: What's painted on a part](#gm8-whats-painted-on-a-part) | Offline by Claude (REDbridge, a scratch Desk and projects, EDGEmat's core from its checkout); VS Code and the game by the owner | GM (game materials) | 2026-12-29 | Part A **pass** (42 checks, 26 for swapping a drawing for a game decal, and 28 and 14 for a clean object weathered after), looked at on two real Tripo models, the Drawings tab driven by Claude in a test window. Part B **pass** (12 steps, 2026-12-29): 1 passes (the owner), 3, 4, 6, 7 and 11 as expected (EDGEweb by script, 2026-12-28). Step 2 not as expected in three runs by EDGEweb (2026-12-28, the last on `7fa938f`: the green wall and the beige one came out as one grey-brown), mended 2026-12-29 in `383d8a3`: much better in EDGEweb's fourth run, the walls as expected, and **passes by the owner's look** (2026-12-29: "It looks really good to me"); a few small things are not whole. **5, 8 and 12 as expected in the game** (EDGEweb, 2026-12-29). **9 as expected; 10 passes on `d860e18`** (EDGEweb, 2026-12-29, its third run: red shards, then a black wedge, both mended the same day). Known limits: the Kowloon sign's cream lettering, and thin seams and a small screw on a matched clean object |
| [GM1 and GM4: Game materials on a Desk prop](#gm1-and-gm4-game-materials-on-a-desk-prop) | Offline by Claude (REDbridge, a scratch Desk and project, EDGEmat's core 0.4.0 from npm, the MCP server); VS Code steps by script or the owner; the game by EDGEweb's runs and the owner | FM (game materials) | 2027-01-01 | Part A **pass** (46 checks, with GM2's side by side and GM3's part rows since run 2, exact colors and worn materials since run 3), and an assistant's pass on a copy of the owner's vending machine. Part B **pass** (EDGEweb by script, 2026-12-19: steps 1 to 5 and 7 as expected; step 6 failed with its 3D tab open, fixed; step 8 to the warning; step 3's Look the owner's; steps 9 and 10, exact colors and worn materials, added 2026-12-20; run 2 on 2026-12-21 as expected; step 11, a right-click on a part in 3D with REDcode #57, and step 8 as expected 2026-12-28; step 3's Look 2026-12-29). Part C (the game, 4 steps) **pass**: 1 as expected (EDGEweb, 2026-12-29); 2 on the 0.2.2 build (EDGEweb, 2027-01-01); 3 and 4 pass (the owner's "Yes" from EDGEweb's pictures, 2026-12-30) |
| [Wiki buttons (EDGEfab #13)](#wiki-buttons-edgefab-13) | Offline by Claude (package.json, the live wiki); VS Code steps by script or the owner | Tools' convention | 2026-12-28 | **Pass**: part A; part B on `689132d`, and again on `ea2165b` with the books in the integrated browser (EDGEweb by script, 2026-12-28) |
| [FVa4: A car look in the game](#fva4-a-car-look-in-the-game) | In the game by the owner, Claude driving REDnode; the test project `Projects\EDGEfab_CarLook` | FVa | 2026-12-15 | **Pass** (the owner, 2026-12-15, 3 runs: the patches, the look, the record, driving, the decal on its door and the call from the phone; blurry rust, white dust and the roof flag found, fixed and seen right in the first sitting, swapped in live) |
| [SB2: A Desk prop in the Shadow Box](#sb2-a-desk-prop-in-the-shadow-box) | Offline by Claude (REDbridge, EDGEmat's core from its checkout, the MCP server, a stand-in for REDnode); in the game by the owner | FM (the Shadow Box) | 2026-12-29 | Part A **pass** (21 checks). Part B **pass** (EDGEweb, 2026-12-29: 1 and 2 on `383d8a3`; 3 lost the view, mended the same night, as expected on `2c962bc`) |
| [SB1: The Shadow Box](#sb1-the-shadow-box) | Offline by Claude (a stand-in for REDnode, the PC client, REDnode's reader, REDbridge); in the game by the owner, with Claude | FM (the Shadow Box) | 2026-12-21 | Part A **pass** (61 checks, and 24 of its page). Part B **pass** (13 of 14 on 0.1.2, 2026-12-17; the rest on 0.1.6 with REDnode 0.102.1, 2026-12-21, the owner: "it all worked": the world silent, the box taking the mouse with no F10, Esc closing it with no pause menu). Part C **pass** (5 VS Code steps with the game closed, EDGEweb's script). In place of SB0, never run |
| [FVa4: The unlock script](#fva4-the-unlock-script) | Offline by Claude (the game's script compiler in a scratch copy); in the game by the owner | FVa | 2026-12-15 | **Pass**: part A (5 checks: compiles alone, for two mods, beside the mods in the game; a broken one seen to fail) and part B (5 steps in the game, the owner) |
| [FVa3: A car look into a project](#fva3-a-car-look-into-a-project) | Offline by Claude (REDbridge, the game's Type-66, a scratch Desk and project, EDGEmat's core from npm, the MCP server); VS Code steps by script or the owner; the game is FVa4 | FVa | 2026-12-14 | Part A **pass** (31 checks: the look's own `.app` with its parts as the look shows them and the decal bound to its door, compiledData rebuilt; the `.mlsetup`; the `.mlmask`, every layer at 1024², the dust as baked; 11 patch meshes on new materials; the decal's mesh in its door's space; the `.ent` patch, `.xl`, YAML and texts; a second look joins, again replaces, out leaves nothing; `fab_vehicle_look` `project` and `unproject` through the MCP server). Part B **pass** (EDGEweb by script on `b2f7a54`, 2026-12-14: all 6 as expected, REDcode's Pack put the `.xl` beside the archive; step 3's Look "Yes" by the owner, 2026-12-26) |
| [FVa2: Decals on a car](#fva2-decals-on-a-car) | Offline by Claude (REDbridge, the game's Type-66, a scratch Desk, the MCP server, Blender renders); VS Code steps by script or the owner | FVa | 2026-12-14 | Part A **pass** (23 checks: the car's own left and right, the top for the hood, the body's opening naming the door there, a tire named in front, drawn in the look only, a part off hides its decal, a look from it, off by id and all, Start Over; `fab_vehicle_look` `decal` and `undecal` through the MCP server). Part B **pass** (EDGEweb by script on `b2f7a54`, 2026-12-14: all 7 as expected; step 3's Look "Yes" by the owner, 2026-12-26) |
| [FVa2: Weathering on a car](#fva2-weathering-on-a-car) | Offline by Claude (REDbridge, the game's Type-66, a scratch Desk, EDGEmat's core from npm, the MCP server, Blender renders); VS Code steps by script or the owner | FVa | 2026-12-14 | Part A **pass** (32 checks: the body paint's room, two dust layers; Rusty edges and Dust on top baked over every panel on its mask set, 1024², the body's and doors' setups changed, drawn weathered with the Jen Rowley clean; a recipe cut to the room; Paint after keeps the main color; a look from it, off, Paint Back, Start Over; `fab_vehicle_look` through the MCP server). Part B **pass** (EDGEweb by script on `b2f7a54`, 2026-12-14: all 7 as expected; step 3's Look "Yes" by the owner, 2026-12-26) |
| [FVa2: Change a look](#fva2-change-a-look) | Offline by Claude (REDbridge, the game's Type-66, a scratch Desk, EDGEmat's core from npm, the MCP server); VS Code steps by script or the owner | FVa | 2026-12-14 | Part A **pass** (49 checks since 2026-12-14: a look of the modder's own, its paint blue by words on the body and the doors with the game's look still red, stickers off on a part or the whole car, a part off with what hangs on it, an appearance, like another look, reset, delete; `fab_vehicle_look` through the MCP server). Part B **pass** (EDGEweb by script: run 1 on `c72b37d`, all 8 steps as written, three faults fixed 2026-12-14; run 2 on `b2f7a54`, steps 5 and 6 as expected, step 3's doors still red, fixed; run 3 on `a79c44d`, 2026-12-15, steps 2 and 3 as expected) |
| [FVa1: Open a Car](#fva1-open-a-car) | Offline by Claude (REDbridge, the game's Type-66 and Galena, a scratch Desk, EDGEmat's core from npm, Blender renders); VS Code steps by script or the owner | FVa | 2026-12-13 | Part A **pass** (30 checks on the Type-66 Jen Rowley with no material library, 28 with it; 17 on the Galena "Gecko"; again 2026-12-13 after FVa2's change to the view). Part B **pass** (EDGEweb by script: run 2 2026-12-12 on `e67ac53`, steps 1, 4, 5; run 3 2026-12-13 on `c0d17dd`, steps 2, 3, 6 on a fresh `LOCALAPPDATA`, the library built by EDGEfab, the car red at the first open) |
| [FMd: A game prop in EDGEfab](#fmd-a-game-prop-in-edgefab) | Offline by Claude (REDbridge, the game's air conditioner, a scratch Desk, the MCP server); VS Code steps by script or the owner | FM | 2026-12-11 | Part A **pass** (67 checks, with Add to Project through EDGEmat's main `ee488e4`). Part B **pass** (EDGEweb by script: run 1 on `d55469d` found six things, fixed; run 2 on `2980df4`, all 7 steps as written; the Looks of steps 5 and 7 a yes from the owner 2026-12-11) |
| [MCP tool annotations (EDGEfab #12)](#mcp-tool-annotations-edgefab-12) | Offline by Claude, the built MCP server | After 0.2.1 | 2026-12-13 | **Pass** (17 checks; 18 with `fab_open`; 19 with `fab_vehicle`; 20 with `fab_vehicle_look`, 2026-12-13) |
| [FMc: Weathering recipes](#fmc-weathering-recipes) | Offline by Claude (two props made here, a scratch Library, the MCP server); VS Code steps by script or the owner; the game by the owner | FM | 2026-12-29 | Part A **pass** (29 checks). Part B **pass** (EDGEweb by script: steps 1, 3, 4, 5 on `43d8924`; step 2's button fixed and steps 1 to 3 again on `84c116a`). Part C **pass** (EDGEweb in the game, 2026-12-29) |
| [FMb: Decals on a part](#fmb-decals-on-a-part) | Offline by Claude (a crate made here, REDbridge, EDGEmat's core from its checkout, the MCP server); VS Code steps by script or the owner; the game by the owner | FM | 2026-12-29 | Part A **pass** (36 checks since 2026-12-29, with the warnings for a spot hidden or in a recess). Part B **pass** (EDGEweb by script on `eb931a1`: steps 1, 3, 4, 5 as expected; step 2's Look a yes from the owner 2026-12-09; one finding fixed 2026-12-09). The logo in the recess, seen 2026-12-10: the owner, 2026-12-11, sees it on the back but cut by the seams between the rear panels. The cause was a shelf, built 2026-12-11: a warning when the part's own surface hides some of the decal, and a decal bridging real seams (`decal-seam-check.mjs` 10 of 10, `decal-check` 35 again); step 4's new warning seen in VS Code, as expected (2026-12-11). Part C **pass** (EDGEweb in the game, 2026-12-29, on `c4d37ad`, after a fix the same night: a white plate in the decal's place in every other look) |
| [FMa: a weathered look into the project](#fma-a-weathered-look-into-the-project) | Offline by Claude (REDbridge, EDGEmat's core from its checkout); VS Code steps by script or the owner; the game by the owner | FM | 2026-12-29 | Part A **pass** (28 checks since 2026-12-09, with Add to Library). Part B **pass** (EDGEweb by script: steps 1, 2, 4 and 5 as expected, again on `eb931a1`; two findings fixed 2026-12-09; step 3's Look "Yes" from the owner, 2026-12-12). Part C **pass** (EDGEweb in the game, 2026-12-29: the looks as expected, the clean one unchanged, both solid) |
| [The Project view, and Game Assets](#the-project-view) | Offline by Claude (a scratch project, package.json); VS Code steps by script or the owner | Tools' convention | 2026-12-16 | **Pass.** Part A (23 checks since 2026-12-15); part B by EDGEweb's script, all 7 steps, step 6 again after its fix (`9ac30c5`). The project's other meshes, Game Assets and a game prop's click seen in VS Code by Claude (run 4); part C by EDGEweb's script, all 7 steps, steps 1 and 6 again after their fixes (`c320c92`) |
| [FMa: Weathering on a part](#fma-weathering-on-a-part) | Offline by Claude (a crate made here, a Tripo prop's copy, REDbridge, the MCP server); VS Code steps by script or the owner | FM | 2026-12-12 | **Pass**: part A (36 checks since 2026-12-07, after two fixes: the surface's bend instead of mesh edges, occlusion per texel) and part B (6 VS Code steps, EDGEweb by script, 2026-12-06; two findings fixed 2026-12-07; the Looks of steps 2 and 4 "Yes" and "Seems so yes" from the owner, 2026-12-12). The game is "FMa: a weathered look into the project", part C (EF8) |
| [Check: FM's checks](#fm-checks) | Offline by Claude, through REDbridge and the sibling repos; one round's time in the game | FM | 2026-12-06 | **Done** for decals on props (the game's way read), masks (a new `.mlmask` round trip, within 1/255) and the 3D view (EDGEmat draws layers). One round's time was for FMe, which became the Shadow Box: 28 s for a prop packed before (GM1 part C, 2026-12-29) |
| [F3d: Assistants in Blender](#f3d-assistants-in-blender) | Offline by Claude, in Blender's window with a stand-in assistant, and the MCP server; with a real assistant and Blender MCP server by the owner | F3 | 2026-12-15 | Part A **pass** (24 checks, after a fix: a part too fine for the game refused in plain words). Part B **pass** (the owner, all 6 steps: step 1, the setup, 2026-12-12; steps 2 to 6 as expected 2026-12-15) |
| [F3c: Edit in Blender](#f3c-edit-in-blender) | Offline by Claude, Blender in the background, in its window by timer, and REDbridge; VS Code steps by the owner (or scripted) | F3 | 2026-12-29 | Part A **pass** (53 checks with `--add` and a Tripo prop since F3d, 2026-11-30; Blender's window check; `fab_edit` through the MCP server). Part B **pass**: steps 1 to 5 as expected on `9bd95a9` (EDGEweb, 2026-11-29), two small findings fixed after (the status bar's save count, the notes after a save); steps 3 and 4 again and the save warning as expected on `2336986` (EDGEweb, 2026-11-30), two small findings fixed 2026-12-01 (a floor box named `base_2`, the simplify note; `names-check.mjs` passed), both seen fixed on `266349b` (EDGEweb, 2026-12-01); step 6 as expected in the game too (EDGEweb, 2026-12-29). **Every step has passed** |
| [F3b: Fix Mesh](#f3b-fix-mesh) | Offline by Claude, Blender in the background and REDbridge; VS Code steps by the owner (or scripted) | F3 | 2026-12-29 | Part A **pass** (35 checks with `--library` and a Tripo prop; normals kept; `fab_fix` through the MCP server). Part B **pass**: steps 1 to 4 as expected on `903b317` (EDGEweb, 2026-11-28), step 1's per-level message as expected on `9bd95a9` (EDGEweb, 2026-11-29); step 5 as expected in the game too (EDGEweb, 2026-12-29). **Every step has passed** |
| [F3a: Blender files onto the Desk](#f3a-blender-files-onto-the-desk) | Offline by Claude, Blender in the background and REDbridge; VS Code steps 1 to 4 by script (EDGEweb), step 5 by the owner | F3 | 2026-12-29 | Part A **pass** (47 checks with `--add`, after a fix: part names; the facing check 3 of 3, after the turn forward). Part B **pass**: steps 1 to 4 as expected (EDGEweb: `e38806c` on 2026-11-27, the parts unnamed and fixed after; step 2 again on `903b317` on 2026-11-28, named and facing forward); step 5 as expected in the game too, solid with it (EDGEweb, 2026-12-29). **Every step has passed** |
| [Normals made for a model without them](#normals-made-for-a-model-without-them) | Offline by Claude; a look in VS Code (by script or the owner) | After 0.2.1 | 2026-12-02 | **Pass**: part A (3 checks; the smoke test and the names check again) and part B (3 steps in VS Code, EDGEweb by script on `7e67fde`) |
| [REDbridge ends when idle (EDGEfab #15)](#redbridge-ends-when-idle-edgefab-15) | Offline by Claude, with a stand-in and a real REDbridge | After 0.2.1 | 2026-12-31 | **Pass** (18 checks) |
| [EDGEFAB_REDBRIDGE reaches the game bridge (EDGEchat #5)](#edgefab_redbridge-reaches-the-game-bridge-edgechat-5) | Offline by Claude, against the real REDbridge | After 0.2.0 | 2026-11-25 | **Pass** (3 checks) |
| [Keys in REDcode's Keys (EDGEfab #10)](#keys-in-redcodes-keys-edgefab-10) | Offline and against the real store by Claude; VS Code steps by the owner | Keys (K4d) | 2026-11-22 | Part A **pass** (13 checks, the real store, and 8 checks of the no-key reasons). **Pass**: part A (13 checks, the real store, 8 checks of the no-key reasons) and part B (6 steps, the owner, step 6 Don't Allow included) |
| [The Pictures tab](#f1-the-pictures-tab) | Offline by Claude (stand-ins for OpenAI and Tripo); VS Code steps by the owner | F1 | 2026-11-25 | **Pass**: part A (23 checks), part B (11 steps, the owner), and the failed rename with a second window, by script on 0.2.1 |
| [Check: Game materials on a prop's parts](#f1-check-game-materials-on-a-props-parts) | Prepared by Claude through MCP; in the game by the owner | F1 (may join 0.1.0) | 2026-11-17 | **Passed** (owner, in the game) |
| [The extension in VS Code (the owner's pass)](#f1-the-extension-in-vs-code-the-owners-pass) | By hand in VS Code: scripted by the EDGEweb session, then the owner | F1 | 2026-11-15 | **Pass** (with fixes) |
| [The phase test, props placed with EDGEbuilder (EDGEfab #2)](#f1-the-phase-test-props-placed-with-edgebuilder-edgefab-2) | In the game, with EDGEbuilder: scripted, then the owner | F1 | 2026-11-15 | **Pass**. The phase test; EDGEfab #2 closed |
| [Prepare a model (smoke test, without VS Code)](#f1-prepare-a-model-smoke-test-without-vs-code) | Automated, with REDbridge | F1 | 2027-01-01 | **Pass** on the build for 0.2.2 (Run 12) |
| [Add to Project (without the game)](#f1-add-to-project-without-the-game) | Automated, with REDbridge | F1 | 2026-11-15 | Pass (normal maps' green flipped) |
| [Add to Project again (without the game)](#f1-add-to-project-again-without-the-game) | Automated, with REDbridge | F1 | 2026-11-18 | **Pass**, again 2026-12-30: unchanged materials, textures and swapped parts kept |
| [Add to Project again, with EDGEmat's parts (without the game)](#f1-add-to-project-again-with-edgemats-parts-without-the-game) | Automated, with REDbridge and EDGEmat's build | F1 | 2027-01-01 | **Pass**: parts swapped by EDGEmat's own tools kept, and back again (17 checks; on the build for 0.2.2 after the check itself was mended) |
| [Add to Project again and Open in EDGEmat, in VS Code](#f1-add-to-project-again-and-open-in-edgemat-in-vs-code-the-owner) | By hand in VS Code, both tools' builds: the owner | F1 | 2026-11-18 | **Pass** (owner), after Open in EDGEmat and Reveal in REDcode were added; step 8 **pass** (EDGEweb by script, 2026-12-30) |
| [The Library (without the game)](#f1-the-library-without-the-game) | Automated, a scratch Library | F1 | 2026-11-13 | Pass, after a fix |
| [An item's record, asset.json's from](#an-items-record-assetjsons-from) | Automated, nothing needed | F1 | 2026-12-30 | **Pass**: a game path or nothing, older items read and put right |
| [Rename, and copied items (without the game)](#f1-rename-and-copied-items-without-the-game) | Automated, with REDbridge for `--add` | F1 | 2026-11-17 | **Pass**: the files inside take the name too |
| [The core package (EDGEfab #5)](#f1-the-core-package-edgefab-5) | By Claude, a scratch project | F1 | 2027-01-01 | **Pass** on the build for 0.2.2, after a fix |
| [Keys in VS Code's secret storage (EDGEfab #4)](#f1-keys-in-vs-codes-secret-storage-edgefab-4) | Package check by Claude; VS Code steps by the owner | F1 | 2027-01-01 | **Pass**; step 1 on the build for 0.2.2. Step 1 reruns before each release |
| [Picture first and parts (without the game)](#f1-picture-first-and-parts-without-the-game) | Automated, with OpenAI and Tripo keys | F1 | 2026-11-10 | Pass, after a fix |
| [The glow on a Desk item (without the game)](#f1-the-glow-on-a-desk-item-without-the-game) | Automated | F1 | 2026-11-05 | Pass |
| [Check: An added prop in the game](#f1-check-an-added-prop-in-the-game) | In the game | F1 | 2026-11-09 | Pass: both collisions solid, the facing right, glow strength 3 |
| [Check: The normal maps' green (offline)](#f1-check-the-normal-maps-green-offline) | Offline; confirmed in the game by EDGEmat's check | F1 | 2026-11-15 | **Pass: flip** (the game reads green down) |
| [Check: Tripo's quality settings in the game](#f1-check-tripos-quality-settings-in-the-game) | In the game, with a Tripo key | F1 | 2026-11-09 | Done: detailed texture the default, High detail a choice |
| [Check: Parts from Tripo](#f1-check-parts-from-tripo) | With a Tripo key | F1 | 2026-11-09 | Done: parts from `generate_parts`, grouped |
| [Check: Shape cleanup in Blender](#f1-check-shape-cleanup-in-blender) | Offline, Blender in the background | F1 | 2026-11-09 | Done: ripples gone at 15°; left for later (F3) |
| [Check: Picture first](#f1-check-picture-first) | With OpenAI and Tripo keys | F1 | 2026-11-09 | Done: four views, then Tripo's multiview |
| [Check: Tripo's model and its front](#f1-check-tripos-model-and-its-front) | With a Tripo key | F1 | 2026-11-04 | Pass: the +X front turned |
| [Check: Tripo text to model](#f0-check-tripo-text-to-model) | With a Tripo key | F0 | 2026-10-31 | Pass |
| [Check: A GLB imported over a game prop](#f0-check-a-glb-imported-over-a-game-prop) | With REDbridge | F0 | 2026-11-01 | Pass |
| [Check: Which collision is solid in the game](#f0-check-which-collision-is-solid-in-the-game) | In the game | F0 | 2026-11-09 | Settled by the vending machines: both solid |
| [Check: A game animation through REDbridge](#f5a-check-a-game-animation-through-redbridge) | With REDbridge | F5a | 2026-11-04 | Export passed; import refused (REDbridge #14). Not a release test |

## FSa: A kit read

The first stage of Buildings ([plan](plan.html#buildings-the-owner-2026-12-07)), built 2026-12-30 on the owner's yes the same day. **Building Kits...** on the Desk's **...** menu, core `kit.ts` and `placed.ts`, MCP `fab_building`.

| Question | How it is answered |
|---|---|
| Which meshes are a style's | Its name starts them (`wat_kab_building_f_...`); far stand-ins, merged blocks and helpers are left out |
| What each is | Its name's words and its box: kind, storey, corner, size. A few it can't tell (a barrier, a sheet) are "other" |
| What goes in it, and what is used | The city: each style names 2 to 4 squares of 120 m where it stands, and the most detailed sectors there are read (by map cell, 64 m, not by how far they stream in) |
| Where it is kept | `kits\` in EDGEfab's data folder, read again when the game's files change. Nothing of it is in this repo |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat`: `node scripts/kit-check.mjs` (about a minute); with `--draw`, the sheet in the game's materials (about three). It reads the game's files on a scratch data folder.

**Expected:** names sorted into kinds; Kabuki F's pieces read, none unsorted, its windows with their pane 1.1 m up, everything a two-storey shell needs, every straight piece placed by the one rule; the kept kit at once; a sheet with its pieces and glass.

**Part B, in VS Code** (EDGEweb's script; REDcode's build with `openModel`; no game running):

| Step | Do | Should see |
|---|---|---|
| 1 | The Desk's **...**, **Building Kits...** | 22 styles, each with a few words on what it looks like |
| 2 | Pick **Kabuki F** | A progress line for about two minutes the first time, then a 3D tab named **Kabuki F**: teal walls, louvred windows, cream ground-floor pieces, balconies and tiled roofs, kind after kind, on about 45 by 50 m, their outsides to the front. A message counts its pieces by kind. A click on a piece picks its row under Submeshes, which says its name (`window_w300_aa`) |
| 3 | On the message, **One Kind...**, **Window** | A second tab, **Kabuki F: window**, with windows only, glass in them. The message counts the windows alone ("33 windows"), and says nothing of the most used when all are shown |
| 4 | On its message, **Another Look...**, **Tiles green** | A third tab: the pieces that have the look are tiled green, the others as before. **Look:** can you tell what each piece is for? |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-30 | main, as built | **Pass**: 25 checks in 37 s, 26 with `--draw` in 2 min 49 s (Kabuki F: 153 pieces read in 27 s, 48 on the sheet in 53 materials of the game's, 2 plain; a kept kit comes back in 3 ms). All 22 styles read and drawn once the same day, nothing left out of any sheet; the words for each are written from its picture. `fab_building` tried through the built server, `annotations-check.mjs` passes with it |
| 1, part B | 2026-12-30 | `6f800be`, REDcode `d24fe5a`, REDbridge 0.25.0, EDGEkit; EDGEweb's script | **Pass**, all 4 steps as expected. Kabuki F took about 2 minutes, its windows 77 s, in Tiles green 79 s. The Look: yes for walls, windows, doors, shopfronts, balconies, pillars, roofs, floors and ceilings; bands and awnings not without a name. Found: the full sheet 110 by 35 m, so its pieces start tiny; "the 33 the city uses most" with all 33 shown; no names; two flat panels looked bluer in Tiles green |
| 2, part A | 2026-12-30 | after run 1 | **Pass**: 30 checks, 30 with `--draw`, the car check with them, all 22 styles laid out again. **Mended:** the sheet about square (Kabuki F 45 by 49 m), each piece's name on its rows, the message. The two panels didn't change (the same picture in both files, the same pixels in both screenshots): they have no green look, and seem bluer beside green. The cream ground floor has one of its own, white with green tiles. Found on the way: a quarter of the pieces keep their materials in the game's older lists, which weren't read (`meshInfo`, cars too) |
| 2, part B | 2026-12-30 | `c9c18e2`, REDbridge 0.25.0, EDGEkit; EDGEweb's script | **Pass**: steps 2 and 3 seen again, run 1's findings mended (the sheet 45 by 49 m, each row with its piece's name, "Kabuki F: 33 windows") |

## FW1: Fit on Body

The first stage of Wearables ([plan](plan.html#wearables-the-owner-2026-12-07)), built 2026-12-31 on the owner's yes the same day. **Fit on Body...** on a Desk prop opens a tab with V's female and male body, made from the game's files, and the prop where it is worn. Core `doll.ts` (the two dolls) and `wear.ts` (the spots and places); `src/fitTab.ts`, `webview/fit.ts` (three.js); MCP `fab_wear`.

| Question | How it is answered |
|---|---|
| The dolls | V's own torso, arms and head of each body, on the 71 bones the game's inventory clips move, with six of those clips. Made through REDbridge the first time (about 15 seconds for both) and kept in EDGEfab's data folder (`dolls\`), never here. They stand as the game stores worn things, so a place on the doll is the place in the worn mesh (FW2) |
| Spots | Both wrists, hips, ears, upper arms, thighs and ring fingers; the belt's front and back, eyes, top of the head, neck, chest, back. A prop whose name says it ("wristwatch", "shades") starts there |
| Round a limb | The hole is found through the prop's middle and put round the arm, finger or neck, in the limb's own middle; its size is made to clear the skin by a millimetre. What stands out of the band, such as a dial or a stone, faces outwards, whichever way the model lies |
| On the skin | Upright, its front outwards, its back on what stands out most behind it. Glasses go before the eyes; a hat, open underneath, goes over the head |
| Each body | A place of its own. **Match on Male** or **Match on Female** carries one to the other, as near to the skin |
| Moving | The prop follows the bone its spot is on. The wrist's twist bones, which the game's watch hangs on, aren't moved by the clips, so a twist of the hand is for FW3, in the game |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat` and `npm run build` in `packages/edgefab-mcp`: `node scripts/wear-check.mjs`, with `--pictures <folder>` for a picture of each prop on each body, `--dolls <folder>` to take dolls made already, `--keep <folder>` to leave the scratch Desk for a test window.

**Expected:** two dolls of V's height with their bones and clips; a watch too small for the wrist sized to it on both bodies, its dial on the back of the wrist, and again when the model lies on its back; a pouch upright against the hip; moved, turned round the waist, sized, mirrored, matched on the other body, sized again further up the arm; glasses, a hat and a ring in their places; kept by Rename, taken off; the same through `fab_wear`, with pictures.

**Part B, in VS Code** (EDGEweb's script; a scratch Desk, such as `wear-check.mjs --keep` leaves, with `dolls\` deleted from it; REDcode's build; no game running):

| Step | Do | Should see |
|---|---|---|
| 1 | Right-click the watch, **Fit on Body...** | "Making V's female doll..." for some seconds, then V with the watch on a wrist, seen close, and a line saying how it meets the skin |
| 2 | **Male**, then **All of V**, **Look Close** | The male body with the watch at a size of its own; the whole of V; back close |
| 3 | **Try it moving**: **Shows a hand**, then **Inventory idle**, **Pause**, **Standing still** | The watch stays on the wrist through each; when V stands still the handles are back and the view is as it was before |
| 4 | Drag an arrow; **Turn** and drag a ring; type a number in **Up**; **+** at **Around**; then **Undo** for each | Each moves it, the numbers follow, and each Undo takes one back |
| 5 | **Along** **−** eight times, then **Fit Size** | It goes up the arm and into it; then it is sized to the arm there |
| 6 | **Mirror**; then **Match on Female** from the male body | On the other wrist, on both bodies; the female one in the same place |
| 7 | The pouch, **Fit on Body...**, **Worn on**: **Left hip**, **Start Over** after moving it | Upright against the left hip, as if on a belt. **Look:** do the watch and the pouch look worn, on both bodies? |
| 8 | With the watch's tab open: ask an assistant (or `fab_wear`) to move it 2 cm up the arm; **Developer: Reload Window**; **Rename...** the watch | The tab follows; comes back as it was; opens again under the new name. The Desk row says "Worn on the ... wrist" when opened |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-31 | main, as built | **Pass**: 33 checks, in 27 s with the dolls made and 9 s without. Both dolls and every prop looked at in pictures. Found on the way: a wrist bone isn't in the wrist's middle, so a ring sat off to one side; a hat's front went through the forehead; a dial was missed when it stood out only a little; the three-quarter pictures EDGEfab draws for assistants (`fab_material` too) were seen from below, not above as they said, now mended (`partmaterials-check.mjs` passes again) |
| 1, in a test window | 2026-12-31 | main, as built; REDcode's main, REDbridge 0.25.0 (driven by Claude) | Steps 1 to 4 and 8 tried on the way, **as expected**; 5 and 6 by their core functions. To be run as a whole |
| 1, part B | 2026-12-31 | `d642cda`, the test package; REDcode's main; EDGEweb by script | Steps 1, 2 and 4 to 8 **as expected**; step 7's Look "yes", judged by EDGEweb from its pictures: both look worn on both bodies. **Step 3: the watch stays on the wrist, but the view doesn't come back with it when V stands still again**, so the watch and the handles were out of the picture. Also: the Desk's "Worn on the left wrist" stood under nine other lines |
| 2, step 3, in a test window | 2026-12-31 | main, after `d642cda` (driven by Claude) | Mended: after each of the six movements, on both bodies, the view comes back to the same picture (0.00% of it differs), also when the movement starts while the view is still on its way (0.4% at most). "Worn on..." now stands second, under the prop's size. EDGEweb to see step 3 again |
| 2, step 3 | 2026-12-31 | `5c2498b`, the test package; EDGEweb by script | **Pass**: all six movements on both bodies, and the picture after each is the same as before; the handles are back. Part B passes, all 8 steps |

## FW2: The item

The second stage of Wearables ([plan](plan.html#wearables-the-owner-2026-12-07)), built 2026-12-31 on the owner's yes the same day. **Add to Project** on a prop that V wears (Fit on Body) makes it an item V equips too. Core `wornItem.ts`; the item's name, description and slot in the Fit on Body tab and MCP `fab_wear` `item`; `fab_add`'s `worn`.

| Question | How it is answered |
|---|---|
| How it is made | As the game's own glasses are: a TweakXL record, a row in a factory of the mod's own, an `.ent` with an appearance for each body and camera, an `.app`, and a mesh for each body (`<mod>\props\<name>\worn\`). The mesh is the prop's model where Fit on Body put it, every point on the bones its spot names |
| Its materials | Copied from the prop's own mesh once that is made, so game materials, weathering and decals come along. Each look is an item of its own, named after it |
| The slot | Two in each record. One of the game's own comes first, so the item works by itself: it takes the place of glasses, or of a hat on the head. Equipment-EX's comes last, which is the one Equipment-EX goes by: wrists, waist, fingers, ears and the rest. Equipment-EX is supported without a setting (the owner, 2026-12-31) and isn't needed |
| First person | The same mesh. What sits on the eyes, head, ears or neck isn't drawn there, as the game's glasses aren't |
| What a project's items share | One `.xl` for ArchiveXL, and for each mod a factory, the texts and a YAML file, made again from every prop's record each time. A prop taken off V and added again leaves nothing of its item |
| The icon | The prop drawn by itself, each look in its own colors |
| Not in it | A prop's motion (it stands still on V); an item in the Library (a prop there keeps its place on V, and the item is made from the Desk) |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat` and `npm run build` in `packages/edgefab-mcp`: `node scripts/wear-check.mjs --keep <folder>`, then `node scripts/worn-check.mjs --data <folder>`.

**Expected:** a watch with a decal look, a pouch and glasses go into a project as props and as items; each mesh read back where it was put, on its spot's bones and weights, with the prop's own materials and looks; record, factory, `.ent`, `.app`, texts and icon name each other, for both bodies, third and first person; the slots; added again with no file left over; another slot by words; packed; taken off V and gone from every file; the same through `fab_wear` and `fab_add`.

**Part B, in VS Code** (EDGEweb's script; a scratch Desk as FW1's, a REDcode project open; no game running):

| Step | Do | Should see |
|---|---|---|
| 1 | The watch, **Fit on Body...**, scroll to **In the game**; give it a name and a description | The prop's own name greyed until then; the slot **Left wrist**; a line saying what it takes the place of without Equipment-EX |
| 2 | **Equipment-EX slot**: **Left hand**; **Undo** | The slot changes, and is back |
| 3 | **Worn on**: **Right wrist** | The slot follows: **Right wrist**. The name and description stay |
| 4 | **Add to Project** on the watch | The message also says V can wear it and where, with **Copy Item Command** |
| 5 | Press **Copy Item Command** | The clipboard holds `Game.AddToInventory("Items.<mod>_watch", 1)` |
| 6 | The Project view | The watch's row says "V can wear it"; its tooltip names the item; **Copy Item Command** in its menu and not in the menu of a prop V doesn't wear. Its worn meshes aren't listed under Meshes |
| 7 | **Take Off** in the tab, then **Add to Project** again | The prop stays; the row no longer says "V can wear it"; no `worn` files in the project |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-31 | main, as built; REDbridge 0.26.0 | **Pass**: 72 checks in about 30 s. Found on the way: a look's icon came out without its decal, and the front of a prop was dark in its icon; both mended. FW1's 33 checks, and the Project view's, rename, looks, game props' and motion's pass again |
| 1, in a test window | 2026-12-31 | main, as built (driven by Claude) | Steps 1 and 2 **as expected**. To be run as a whole |
| 1, part B | 2026-12-31 | `5b5227c`, the test package; REDbridge 0.25.0; EDGEweb by script | **Pass**, all 7 steps. Small: after step 7 four empty folders stayed behind (`worn` twice, `<mod>\edgefab`, `r6\tweaks\<mod>`) |
| 2, part A | 2026-12-31 | main, after `5b5227c` | **Pass**: 73 checks. The empty folders go too, only when nothing else is in them |
| 3, part A | 2026-12-31 | main, after FW3's run 1 | **Pass**: 85 checks. New: each look is built from a part entity holding its mesh, and an icon is no larger than the game's own |
| 4, part A | 2026-12-31 | main, after FW3's run 3 | **Pass**: 93 checks. New: what is on V's arm is in the arm's layer in first person |
| 5, part A | 2027-01-01 | main, after FW3's run 5 | **Pass**: 93 checks, the layer now the sleeves' |
| 6, part A | 2027-01-01 | main, with the script that gives V the items | **Pass**: 96 checks. `wear-check.mjs --keep` left the glasses renamed and the watch on the other wrist, so the two checks didn't run one after the other as written here; it puts both back now |

## FW3: Worn in the game

The third stage of Wearables and FW's phase test: what was fitted in the editor is worn by V in the game. The test mod is EDGEdeck's `edgefab-worn-things-test-3` since run 7, which gives V the items by itself (test 2 is the build before its script; the project `Projects\EDGEfab_Worn`, made by `scripts/worn-mod.mjs`): a watch and the same with a rusty face, a pouch, glasses, a hat and a ring, in plain shapes. It needs ArchiveXL and TweakXL, and Equipment-EX for steps 3 to 7.

**Before:** deploy it with the game closed, then start the game. To have all six, in Cyber Engine Tweaks' console:

```lua
for _, n in ipairs({"watch", "watch_rusty", "pouch", "night_shades", "hat", "ring"}) do Game.AddToInventory("Items.edgefab_worn_" .. n, 1) end
```

| Step | Do | Should see |
|---|---|---|
| 1 | Give V the six items, open the inventory, the face slot | The watch, pouch, glasses and ring are there with their names ("EDGEfab Test Watch"), descriptions and pictures; the hat is under the head slot |
| 2 | Equip the glasses there, then the watch | The glasses on V's nose; then the watch on V's left wrist, in their place |
| 3 | Equipment-EX's wardrobe: the watch, the pouch, the glasses, the hat and the ring, all at once | Each has a slot of its own (left wrist, waist, glasses, head, left fingers), and V wears all five |
| 4 | Turn V in the inventory, then walk, run and crouch in third person (photo mode, or a third person mod) | **Look:** does each sit where it sat in Fit on Body, and stay there as V moves? |
| 5 | In first person, raise the hands (draw a weapon, **inspect**) | The watch and the ring are on V's hand; nothing of the glasses or the hat is in the way |
| 6 | The rusty watch in place of the watch | The same watch with a rusty steel face |
| 7 | A jacket with long sleeves, with the watch on | Said in Notes: is the watch under the sleeve, through it, or on it? |
| 8 | Save, load | V still wears them |
| 9 | Steps 3 to 5 with a V of the other body | The same, at the other body's places |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-31 | `abc828c`'s test mod, REDnode 0.107.4, a female V; EDGEweb through REDnode | **Fail.** Step 1 as expected but for the pictures, which are larger than their tiles. Steps 2 and 3: the slots and Equipment-EX take all of them, and V's hair hides under the hat, but nothing is drawn on V. ArchiveXL's log has no error. **Causes, by comparing with the game's glasses:** the game builds what V wears from the parts a look names (`partsValues`, an `.ent` holding the mesh), and ours named none; and it draws an icon at its own pixels, at most 160 in the game's atlases, where ours were 256. Both mended |
| 2 | 2026-12-31 | `fd38847`'s archive, swapped into the running game; the same female V; EDGEweb through REDnode | **Everything is drawn.** Steps 2, 3, 6 and 7 as expected: all five at once through Equipment-EX, and the watch shows over a long sleeve with no clipping. Step 4: the watch, ring, pouch and hat sit right; the shades sat on the forehead. **Not EDGEfab's placing:** the Desk the test mod was made from held places a check had left, the shades 5 cm over the eyes; `worn-mod.mjs` puts each thing on anew now (the shades' middle at 1.69 m, the game's own glasses at 1.68 to 1.70). Step 1: the pictures were still the old size, by their measure the old atlas held in memory. Step 5 says nothing yet: the hand came into view once, bare |
| 3 | 2026-12-31 | `ae75d21`'s archive, swapped in; a male V with Gorilla Arms; EDGEweb through REDnode | **Steps 4 and 9 as expected in third person:** the shades across the eyes, the pouch at the hip, the watch over the sleeve's end, standing and in a crouch (walking not seen from outside). **Step 5 fails:** a reload filmed shows no watch, and the ring's stone only past the hand's outline. **Cause:** in first person the game draws V's arms in a layer over the world, and its sleeves are marked for it (`renderingPlaneAnimationParam`: `renderPlane`, the left arm's `renderPlaneLeftArm`); ours weren't, so they were drawn behind the arm. Mended, to see in the game. Also: the hat looked open on top and had a brim only from below. The test shape was inside out (the game draws one side of a face); turned |
| 4 | 2027-01-01 | `2f707bb`'s archive (the left arm's layer, `renderPlaneLeftArm`); the same male V, a save loaded after the swap | The hat, shades, pouch and watch right in third person. **Step 5 fails still:** no watch, no ring |
| 5 | 2027-01-01 | A test archive with a variant per item, all on the left wrist (not a build of EDGEfab's); the same V; a reload filmed for each | **The cause.** Our watch and ring on `renderPlane`: seen, in front of the arm, right place and size. On no layer: not seen. On `renderPlaneLeftArm`: our watch not seen, but the game's own watch is, and so is ours with the game's multilayered material, so a part on `metal_base` isn't drawn in that layer. Both arms take `renderPlane` now, as the game's sleeves do |
| 6 | 2027-01-01 | `bab8d4b`'s archive, swapped in; the male V with Gorilla Arms, then the female V with a pistol; EDGEweb through REDnode | **Step 5 passes on both bodies:** the watch and the ring are seen in front of the arm, in their places, with no clipping. In the inventory the watch is over the sleeve on both. Not looked at: V walking, and the female V's ring from outside |
| 7 | 2027-01-01 | EDGEdeck's `edgefab-worn-things-test-3`, deployed, the game started new; EDGEweb through REDnode | **Steps 1 and 8 pass.** 1: the pictures fit their tiles, with the names and descriptions. 8: saved (ManualSave-1611, a new save) and loaded with the watch, ring, pouch and shades on through Equipment-EX: all four still on V, in their places; the ring in front of the hand in first person too. Left: V walking, seen from outside |
| 8 | 2027-01-01 | The same mod; EDGEweb, V seen from outside through an EDGEdirector camera | **Step 4, moving, as expected:** the watch on the left wrist, the ring on the left middle finger and the pouch on the right hip follow V as they reach to the neck, bend down and straighten; nothing stays behind or floats. In V's own view the watch and the ring both show in a revolver's reload. V's head isn't drawn from that camera, so the hat and shades are seen in the inventory only. **Step 4 passes on this, by Claude's judgement:** a walk itself wasn't seen from outside (EDGEdirector has none for V), but each thing follows its bone through crouching, bending and reaching. **Found:** after REDnode swaps an archive in the running game, the three are gone from V's body in the world, though still equipped and in the inventory's preview; a load brings them back, and the game's own clothes stay. Their `.app` is built as the game's glasses are, and it isn't the swap or one item's reset: with no swap, or with `archives_reload` and `refresh: false`, a `ResetItemAppearance` on the watch keeps it. Only REDnode's whole refresh (all nine worn items and the preview's copies in one go) loses them, with the right appearance names. REDnode's main now leaves them alone unless their own archive is swapped; for that case one more split is asked of EDGEweb |
| 9 | 2027-01-01 | The same mod, the game closed and started again, ManualSave-1611 loaded, REDnode 0.107.5; EDGEweb through REDnode | **Step 8 passes after a restart too:** the watch, ring, pouch and shades are still worn and seen on V in the inventory, in their places. In first person the ring is on the finger, band and stone; the watch stays below the picture's edge in this weapon's animation, so run 6 stands for it there. **Step 4 is counted as open again:** run 8 passed it on V reaching, bending and crouching, but the step asks for walking, and no one has seen that from outside. Also: after `edgefab_worn.archive` is swapped into the running game, the ring is gone in first person until a save is loaded, while the inventory shows it. EDGEweb's finding is that REDnode's refresh does it, not the file, and REDnode's session has the films. So after a swap, look in the inventory, or load first |
| 10 | 2027-01-01 | The same mod and save, a female V, in photo mode; EDGEweb through REDnode | **Step 4 passes.** In a walking stride, seen from the front and both sides: the watch on the left wrist over the sleeve's end, the ring on its finger with the stone outwards, the shades across the eyes, the pouch flat on the right hip and turned with it. In a run, from the left: the watch and the shades the same, the ring and the pouch turned away. Ten more poses (a crouch, a kick, a handstand, lying): nothing left behind, floating or bent. **Its limits:** these are photo mode's still poses, with V's live moving seen in run 8; and the hat isn't in this save, so it was not seen in a stride (it hangs on the head's bone, as the shades do). **Found, EDGEweb and REDnode:** resetting the look of the item in the Glasses slot, the shades, is enough to drop the ring in first person. **A likely cause in EDGEfab's file:** each item's part was made from one of the game's glasses and kept its component id, so all five shared one, the glasses too. Each has its own now (`worn-check.mjs`, 97 checks, one of them new); whether the ring stays is to see in the game |
| 11 | 2027-01-01 | Run 10's archive with a mesh component id per item (sha256 `08f05ea0`), swapped in, each step on a fresh load of ManualSave-1611; EDGEweb | **The ring still goes** when the shades' look is reset, in REDnode's whole refresh, and (with the older file) when the game's own glasses are put on in their place, with no reset at all. Resetting one of the game's vests leaves it. So it goes whenever the shades leave V, as it would for a player. **The second thing shared:** each part also holds the helper its mesh hangs on (an `entExternalComponent`), and all kept the id of the aviators they were made from; the game's own clothes each have one of their own (about 36 read). Each has its own now (archive `5b637e10`), to see in the game. Note: for 10 to 20 seconds after a load the outfit slots are empty and a reset does nothing, so the "ring stays" results from before this run don't count |
| 12 | 2027-01-01 | `78067d5`'s archive (`5b637e10`), each step on a fresh load of ManualSave-1611; EDGEweb | **The ring still goes, and the ids aren't the cause.** With the shades reset alone it is not drawn, but V still has its component, whole: the new file's id, enabled, every chunk on, its look right. The ring reset alone stays drawn. With the game's own glasses on in the shades' place it isn't drawn either, and taking the ring off and on doesn't bring it back; a load does. **What fits all of it:** what hides the ring has an empty first person look (the shades, the game's glasses), what doesn't has a part in its own (the ring, the game's vest). A test archive with a part in the shades' first person look, all of it hidden, is with EDGEweb |
| 13 | 2027-01-01 | The test archive from run 12 (`1f6b7d08`), the same way; EDGEweb | **The ring still goes, so the empty look isn't the cause.** The game crashed at the next load of the save, in its own code, after 75 minutes, about 15 swaps and 25 loads; the cause isn't known. **Left to tell apart,** in `dist/test/edgefab-worn-things-test-4.zip`, one difference each: a ring whose record isn't built on face clothing, a watch whose mesh is the garment kind, a watch whose record names no game slot, and the ring as it is |
| 14 | 2027-01-01 | EDGEdeck's `edgefab-worn-things-test-4`, deployed, the game started new, REDnode 0.107.6; EDGEweb, V looked at through V's own camera moved in front of them | **The cause is the record.** Putting on or resetting any item built on the game's face clothing leaves the others built on it undrawn in first person. The ring built on outer chest clothing stays drawn through all of it; the garment kind of mesh and a record with no game slot make no difference, and `Toggle` doesn't bring one back. **Read in TweakDB after it:** of what sets face and head clothing apart from chest clothing, one field is about drawing, `useHeadgearGarmentAggregator`: the game keeps headgear in a group of its own. Worn things that aren't on the head (eyes, head, ears) leave that group now, and keep the game's glasses slot, so none takes V's jacket place. `worn-check.mjs` 101 of 101. To see in the game with `dist/test/edgefab-worn-things-test-5.zip`, which is the build itself. Also found: with one entry in `placementSlots` Equipment-EX adds its own guess from the equipment area, so a record needs the game's slot first, as EDGEfab writes it |
| 15 | 2027-01-01 | `5b6c826`'s build (EDGEdeck's `edgefab-worn-things-test-5`), deployed, the game started new, REDnode 0.107.6, a female V, ManualSave-1611; EDGEweb | **The mend holds: the ring, the watch and the pouch stay drawn in first person** after the load, with the shades' look reset, with the shades taken off and put on through Equipment-EX, with the game's own glasses in their place, through REDnode's refresh after an archive swap, and with the hat put on and taken off. From outside everything else is as before. With the hat on V's hair is hidden whole, and comes back after: a hat of EDGEfab's has no hair cut to go under it, as some of the game's have. Not looked at on a male V: the mend is in the record, which both bodies share |

**A helmet hides the Face slot:** with one of the game's visored helmets on, nothing in the game's Face slot is drawn, so a watch or a ring worn there goes too. Equipment-EX's slots don't have this.

## FW: Worn things given to V

Built 2027-01-01 (the owner took the recommendation the same day; core `wornGive.ts`, `giveScript`). An item in a mod is only there to be had: without this a player's one way to it is the console.

- **Add to Project** on a worn prop writes `source\resources\r6\scripts\<mod>\edgefab_items.reds`, one script per mod folder with every worn item in it, made again with each one added or taken out. Three seconds after V arrives in a save it gives V each item that save wasn't given yet, and the save remembers it, so one V sold or threw away doesn't come back. Not while V is someone else (Johnny). Needs redscript.
- **Off** with the setting `edgefab.giveWornItems`, or `fab_add` `give: false`, for a mod that gives the item some other way. Adding it again through the MCP server without saying keeps its choice.

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat`: `node scripts/carunlock-check.mjs` compiles the script with the game's own compiler, in a scratch copy: alone, beside a car's script in the same mod and beside another mod's, and a broken one is seen to fail. `worn-check.mjs` has the rest: every item named in it, one given some other way left out and remembered, nothing left when the last is taken off.

**Part B, in the game.** **Before:** the game closed; EDGEdeck's `edgefab-worn-things-test-3` deployed in place of `edgefab-worn-things-test-2` (the same six things, with the script). Two saves from before, where V has none of the six.

| Step | Do | Should see |
|---|---|---|
| 1 | Start the game, load the first save, wait five seconds, open the inventory | No message about scripts at the start. All six items are there, one of each, with nothing typed |
| 2 | Drop the hat, make one new save, load it, wait five seconds | No hat comes back; the other five are there once each |
| 3 | Load the second older save, wait five seconds | All six are there again: this save never had them |
| 4 | Leave the game, start it again, load the new save | As step 2 |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2027-01-01 | main, as built; game 2.51's scripts | **Pass**: both checks. Beside the mods in the game it couldn't be tried: one of them doesn't compile in the scratch copy by itself |
| 1, part B | 2027-01-01 | EDGEdeck's `edgefab-worn-things-test-3`; EDGEweb through REDnode | **Steps 1 to 3 pass.** All six given in a save that had none, one of each, with no message at the start; the hat dropped and saved (ManualSave-1611), none back after the load, the other five once each; all six again in an older save that never had them. Step 4 comes with the game's next start |
| 2, part B | 2027-01-01 | The same, the game started again, REDnode 0.107.5; EDGEweb through REDnode | **Step 4 passes, and the test with it.** ManualSave-1611 loaded: the dropped hat stayed away, the other five are there once each. REDnode counts 2 of a worn one: the second is Equipment-EX's own copy for display |

## FSd: A building into the city

The fourth stage of Buildings ([plan](plan.html#buildings-the-owner-2026-12-07)), started 2026-12-31 on the owner's yes. **Place in the City...** on a building on the Desk (its pin, its menu, **Change Building...**, the message after making one) and on its row in the Project view; MCP `fab_building` `place` and `take_out`. Core `buildingPlace.ts`.

| Question | How it is answered |
|---|---|
| What goes into the project | An EDGEbuilder scene, format 1 (`source\scenes\<name>.scene.json`), its objects in one group; the building's own meshes and materials under `<mod>\buildings\<name>\`; the bake where EDGEbuilder's Bake tab puts it (a sector, a streaming block, an `.xl` for ArchiveXL); a record, `<name>.edgefab.json` |
| Where | The foot of its front wall's middle, x, y and z, and which way the front faces. Typed or pasted (a place on the clipboard is filled in), or an assistant's, from where V stands |
| Slopes | A row of the style's own plain wall under the ground, a storey deep. MCP `base`: 0 to 4 rows |
| Solid | One unseen box from under the ground to the roof: the game's own static collision (`worldCollisionNode`), which REDbridge 0.25 or later fits to an unseen mesh of the building's size (`props.collision: "box"`), in EDGEbuilder's bake too. Not EDGEbuilder's Solid (a destructible node): the game broke that one in run 1. Balconies and roof edges aren't solid, and a door's or shop's recess is closed by it |
| Traffic | With REDbridge 0.26 or later, a building on a road's lane is said: cars drive into its wall |
| Weathering | Copies of the game's meshes, one look for each place a piece stands in, with layered materials and masks of their own. What the 3D view baked is used again, and what stands in the project as it should be stays |
| Placed again | It takes its changes and stays where it stands, moved as a whole in EDGEbuilder or not. Pieces changed one by one stop it until the modder says so. What the modder added to the scene stays |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat` and `npm run build` in `packages/edgefab-mcp`: `node scripts/building-place-check.mjs`, with `--data <a scratch folder>` to keep what it reads and `--edgebuilder <its checkout>` for EDGEbuilder's word on the scene. `--fresh` bakes the weathering anew.

**Expected:** a two-storey Kabuki F building placed, turned a quarter, weathered and baked; read back: its front at the place, a row under the ground on every side, one static box of the building's size and nothing breakable, a building on a traffic lane known, a mask for every layer, a node for every piece; EDGEbuilder's `check` with no warnings, and its hash the same as the bake record's; moved as a whole it stays, changed by hand it asks, placed anew nothing old is left, taken out only the modder's own is left; the same through `fab_building`.

**Part B, in VS Code** (EDGEweb's script; a scratch Desk with a weathered building on it; a scratch REDcode project open; no game running):

| Step | Do | Should see |
|---|---|---|
| 1 | The pin on the building's row; `-1450.2, 1210.5, 19.8`; **East** | Its progress, then "stands in <project> at -1450.2, 1210.5, 19.8, facing east, solid and seen from ... m", with **Pack and Play** and **Reveal in REDcode** |
| 2 | The Project view | **Buildings (1)** with its place beside its name; no **Meshes** group from the building's own meshes |
| 3 | Its pencil, **In Words...**, "one more floor"; then the pin, **Where It Stands** | The same place; the message comes quickly |
| 4 | In the scene file, move one piece's position by a metre; the pin, **Where It Stands** | It asks first: "1 piece of ... was changed by hand". Cancel leaves the file; **Place It Anew** puts the piece back |
| 5 | The pin, **Another Spot...** | The place it has now filled in (or one copied), then the four ways to face with "as now" on one |
| 6 | The Project view's row, **Take Out of the City...** | It asks, then the row and its files are gone; the building is still on the Desk |

**Part C, in the game** (the test mod deployed, the game started after it). The mod is `Projects\EDGEfab_City` (packed in its `tests\edgefab_city`, made 2026-12-31): **Plaza Block**, two storeys, 12 by 12 m, Kabuki F, pink plaster over green tiles, a shop, left to rot, on the City Center plaza where three plain buildings stood on 2026-12-30. Its front's foot is at -1527.6, 681.9, 8.85, turned 135 degrees, so the front faces northeast; its middle is at -1532, 677.5. The plaza is flat: step 3 there only says that nothing floats, and a slope comes with a second spot.

| Step | Do | Should see |
|---|---|---|
| 1 | Go to the building | It stands at its spot, whole, facing the way asked |
| 2 | Walk and run into each side, and into its door; then stay near for ten minutes, where cars drive into its back | V stops at the wall everywhere, and still does at the end |
| 3 | Look along its foot where the ground slopes | Its wall goes on into the ground, no gap |
| 4 | Look at its walls from near and far, by day and at night | **Look:** does the weathering look as in the 3D view, and as the city's own? |
| 5 | Walk away to about 300 m and back | It is there from far off, and nothing flickers or comes in late when near |
| 6 | In EDGEbuilder, open its scene, move the group a few metres, bake, start the game again | It stands at the new spot, solid there |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-31 | main, as built | **Pass**: 35 checks in 68 s. 42 pieces, 8 meshes of its own, 245 files (4.3 MB of them packed). The first placing takes 69 s when nothing was baked before, 36 s after the building was drawn, 3 s for a clean one. Found on the way: rounding took a building moved as a whole for one changed by hand; a project renamed since lost track of its building |
| 1, part C | 2026-12-31 | `e486ef3`'s Plaza Block, REDnode 0.107.4, game 2.51; EDGEweb | Steps 1, 3, 4 and 5 **as expected**: whole, the right way round, the wall going on into the ground where the road lies 18 cm lower, its weathering right by day and night and like the city's own, back whole from 360 m. **Step 2 not:** solid on all four sides after a fresh load, but once, in the first visit, the whole solid was gone while the building still showed, until a save was loaded. Waiting, weather, the clock, shots and a grenade didn't do it. Its back stands on a traffic lane, and wrecks lay there. Step 6 not run |
| 2, part A | 2026-12-31 | after part C | **Pass**: 36 checks. The solid is the game's own static collision now, with nothing to break, and a building on a traffic lane is said (Plaza Block's back is on one). Step 2 to see again on a new Plaza Block in the same spot |
| 1, part B | 2026-12-31 | `dbc9c31` in EDGEkit; EDGEweb by script | **Steps 1 to 6 as expected.** One thing not as asked: step 3's message came after 23 s, not quickly, and again after 22 s with nothing changed, since every weathered piece was made again each time |
| 3, part A | 2026-12-31 | after part B | **Pass**: 38 checks. A placing makes only the weathered pieces that changed, were changed by hand or are gone; with nothing changed the check's building took 1 s, where the first placing took 34 s (7 s and 61 s on a busier PC). Step 3's wait to see again in VS Code |
| 2, part B | 2026-12-31 | `62c0eb0`; EDGEweb by script | **Pass**: step 3 again. The first placing 25.6 s, with nothing changed 1.6 s, one more floor 5.0 s, making only the two pieces that changed |
| 2, part C | 2026-12-31 | `dbc9c31`'s Plaza Block, REDnode 0.107.4; EDGEweb | **Step 2 as expected.** A car driven by traffic hit the back wall at speed, blew up and burned there; nothing of the building moved or went. All four sides solid by rays before it and 9 minutes after, by the one collision node. Limits: one crash, at the back; the other sides measured, not driven into. Step 6 not run: it needs the game started again |
| 3, part C | 2026-12-31 | The same Plaza Block, moved 3 m along x and y and baked in EDGEbuilder 0.14.2; REDnode 0.107.4; EDGEweb | **Step 6 as expected.** All 51 parts moved as one. In the game it stands at the new spot, square on the floor and facing northeast, and is solid there (rays stop at its front and on its roof, on its own collision node); where only the old block stood, a ray reaches the plaza's floor. Part C passes, all 6 steps. The plaza is flat: the base has closed an 18 cm step, a real slope is still to see on a second building |

## FSc: A building's looks and weathering

The third stage of Buildings ([plan](plan.html#buildings-the-owner-2026-12-07)), started 2026-12-30 on the owner's yes. In **Change Building...**: **Another Look...** for the whole building or a part of it, and **Weather It...**; both in words too, and in MCP `fab_building` (`plan.look`, `plan.looks`, `plan.weathering`). Core `buildingWear.ts` (the kinds, the mixes, the words), `buildingWeather.ts` (where the weathering goes, from the building's shape).

| Question | How it is answered |
|---|---|
| Looks | The style's own, those that change this building's pieces, with how many. The ground floor, the upper floors, the balconies and the roof can each have their own |
| Weathering | Eight kinds: peeling walls, worn edges, rust all over, rusty edges, rust streaks, grime, street dirt, dust on top. Three mixes for buildings (Street-worn, Rust belt, Left to rot), and FM's recipes, the modder's own from the Library too |
| Where it goes | Baked for each piece from its place in the building: under the ledge above it, up from the street, in its recesses. A piece that stands in ten like places is baked once |
| What it is made of | The game's surfaces, worn at the scale the kits wear them, on top of the piece's own layers. A game material holds 20 layers, so a style that is nearly full (Rancho) takes fewer kinds, and the message says so |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat` and `npm run build` in `packages/edgefab-mcp`: `node scripts/building-weather-check.mjs`, with `--data <a scratch folder>` to keep what it reads, `--words` for the words alone.

**Expected:** words read into looks and weathering, and changed; a small Kabuki F building drawn clean and weathered, the street dirt at the walls' foot by measure and the glass clean; undone and put back with the same picture; a look on the ground floor only; what isn't known refused with what is; the same through `fab_building`. The prop and car weathering checks pass as before, since they share the code.

**Part B, in VS Code** (EDGEweb's script; REDcode's build with `openModel`; a scratch Desk; no game running). Best after FSb's part B, on the same Desk:

| Step | Do | Should see |
|---|---|---|
| 1 | **Make a Building...**, "an abandoned four-storey Kabuki corner block with a shop on the ground floor" | Up to five minutes the first time, with its progress said ("weathering its pieces, 3 of 13"), then the 3D tab: plaster coming off in patches, rust and dark runs under the ledges, dirt at the foot. The message says "weathered (Left to rot, heavy)" |
| 2 | Its pencil, **Weather It...**, **Less of It** | The same places, less of it. The first lines of the list are More of It, Less of It, Another Version of It and Take It Off |
| 3 | **Weather It...**, **Pick the Kinds...**, **Street dirt** alone, **Heavy** | Dirt up the foot of the walls, the storeys above clean |
| 4 | **Weather It...**, **Take It Off**, then **Undo** on the message | Clean, then the dirt back in seconds |
| 5 | The pencil, **Another Look...**, **Its ground floor**, the first look in the list | Each look says how many pieces it changes. Only the ground floor changes. In the list again, **As the rest** puts it back |
| 6 | The pencil, **In Words...**, "pink with a green ground floor, rusty" | Pink plaster above (the message says "pink plaster"), green tiles below, rust under the ledges. **Look:** does the weathering lie where weather would put it, and does it look like the city's own old buildings? |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-30 | main, as built | **Pass**: 36 checks, in 19 s with its pieces kept. One street-dirt layer changed the front by 57 (of 442) under 0.8 m and by 0 from 1.5 to 3 m; Left to rot by 72 and 55. A piece takes 7 to 10 s the first time with the game running on the same PC, so a building of 9 to 17 pieces one and a half to two minutes, then 1 to 2 s. Eleven buildings in nine styles looked at from Blender. Found on the way: the added surfaces drew white until their textures were loaded (EDGEmat's preview doesn't load them by itself); lapped boards took every board for a ledge; a building 12 m wide got none of the balconies it was asked for (now it does, or the message says why; in `building-check.mjs`, 83 again). The prop, recipe, decal, look, game prop, car and kit checks pass again with the shared code |
| 1, part B | 2026-12-30 | `c9c18e2`, REDbridge 0.25.0, EDGEkit; EDGEweb's script | Steps 1 to 5 as expected (a weathering takes about two minutes, taking it off and Undo 2 to 3 s). **Step 6 not:** "pink" came out crimson. The rest of the words came out right, and the rust lies where weather would put it |
| 2, part A | 2026-12-30 | after run 1 | **Pass**: 37 checks. The game's own look called pink is a deep red on Kabuki C, E and F (`#b6484e` on F) and a dusty red on Little China C. **Mended:** "pink" is Kabuki F's pink plaster (`#b88082`), and a building takes walls, windows, doors and corners that come in the look asked for where it can; where a name misleads, the lists and messages say what the paint is ("pink (a deep red)"). Kabuki C and E have no true pink to give |
| 2, part B | 2026-12-30 | `e61f43f`; EDGEweb's script | **Pass**: step 6 seen again. Dusty pink plaster above, green tiles below, rust under the ledges; the message says "the look pink plaster", and Another Look... "pink, a deep red" |

## FSb: A building from words

The second stage of Buildings ([plan](plan.html#buildings-the-owner-2026-12-07)), built 2026-12-30 on the owner's yes the same day. **Make a Building...** and **Change Building...** on the Desk, **Swap This Piece...** in the 3D view; core `building.ts` (words to a plan, the plan to pieces), `kitFaces.ts` (what is window and what is hole in each piece, measured), `buildingItem.ts` (the Desk item); MCP `fab_building` `make`, `change`, `describe`, `undo`.

| Question | How it is answered |
|---|---|
| What the words set | Style, width, depth, storeys, which sides face a street, shops, windows, balconies, the roof's edge, the look. Simple rules, no AI service; an assistant can give the plan itself |
| Which piece goes where | The style's own pieces that fit the bay, those the city uses most picked most often; the same bays on every storey. "Another version" picks again |
| A style with no such piece | Said in the message: windows stand in for shop fronts, the roof is Kabuki C's, balconies are left out |
| An opening with no pane or door in it | A plain wall stands behind it, so nobody sees into an empty shell |

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat` and `npm run build` in `packages/edgefab-mcp`: `node scripts/building-check.mjs` (three styles), with `--all` every style. `--data <a scratch folder>` keeps what it reads between runs, and `--part 0/4` to `3/4` split the styles between four runs at once.

**Expected:** words read into plans and changes; in every style two buildings with no hole over 0.4% in any side or the roof, and each row filled end to end; on a scratch Desk a building made, changed, one piece swapped, a piece that doesn't fit refused, the change undone; the same through `fab_building`.

**Part B, in VS Code** (EDGEweb's script; REDcode's build with `openModel`; a scratch Desk; no game running):

| Step | Do | Should see |
|---|---|---|
| 1 | The Desk's **...**, **Make a Building...**, type "a four-storey Kabuki corner block with a shop on the ground floor" | About three minutes the first time, with its progress said, then a 3D tab named **Kabuki F building**: a teal four-storey block, 18 by 18 m, windows on every storey, a shop front and a door on the front, a flat roof with an edge round it (corrugated sheet or tiles, by its version). The message says what it read from the words |
| 2 | Look at its Desk row, opened | A house icon; its size and storeys, its style, its pieces counted |
| 3 | The row's pencil, **In Words...**, "two more floors and many balconies" | The tab opens again with six storeys and balconies. The storeys it had keep their windows and walls. **Undo** on the message brings the four storeys back |
| 4 | Click a window on the front in the 3D view, right-click it, **Swap This Piece...**, pick another | Only that piece changes. On the roof, a message says the roof changes with the building |
| 5 | The pencil, **Another Look...**, **Tiles green**, then **Another Style...**, **Northside C** | Green tiles; then a brown brick building of about the same size (16 by 16 m), with what Northside C has no piece for in the message |
| 6 | **Make a Building...**, "two floors, 30 by 12 m" | It asks which style, since the words name none. Pick **Little China E**: a long two-storey block, its roof level with the top of its heavy ledge, nothing open from above. **Look:** do the buildings look like Night City's, with nothing floating, missing or doubled? |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-30 | main, as built | **Pass**: 83 checks in 15 s as four runs at once, all 22 styles closed, the kits already read. Found by it: a Badlands roof tile with holes and slits beside Charter Hill C's windows (tiles are measured now too, and a slit gets its wall). From an empty data folder: the first building 2 min 39 s (the style 38 s, its materials 92 s), a change 28 s, another style 87 s. Three drawn in the game's materials and looked at from Blender. The kit, car and annotation checks pass again |
| 1, part B | 2026-12-30 | `c9c18e2`, REDbridge 0.25.0, EDGEkit; EDGEweb's script | Steps 1 to 5 as expected. **Step 6 not:** Little China E's roof stopped short of its ledge on all four sides, open to the ground, and the ledge had no back. Said beside it: the first building's edge is corrugated sheet, not tiles (one of the style's edges; the step's words changed); the shop's openings show the plain wall behind them; a building keeps its name when its style changes (meant: the name is the modder's, Rename changes it) |
| 2, part A | 2026-12-30 | after run 1 | **Pass**: 83 checks, all 22 styles, with a stricter measure: only what faces the eye counts, as the game draws it, with the rim round the roof and the roof's edge seen from the roof. **Mended:** a deep ledge with a lid and no back has the roof level with its top (Little China E); a low wall with no back, on seven styles, gets one facing in; the roof goes out to the walls' tops. Found by the new measure and mended: Little China D's roof was a ceiling, which can't be seen from above, and Vista del Rey B's corners stood inside out. Looked at from above in Blender with back faces hidden |
| 2, part B | 2026-12-30 | `e61f43f`; EDGEweb's script | **Pass**: step 6 seen again. Little China E's roof is level with its ledge on all four sides, Little China D's roof shows from above, Vista del Rey B's corners are closed and the right way round. Said beside it, no fault of the step: Little China D's glass walls show an empty inside, and Little China D and E have no door piece (the message says so) |

**A look in the game** (2026-12-30, EDGEweb's test session, REDnode 0.107.0; no gate). An unweathered building is only the game's own meshes, so it needs no mod and no deploy: the pieces of three small buildings were written as an EDGEbuilder scene file (format 1) and loaded with REDnode's `world_load` on the City Center plaza, then taken away again.

| Building | Seen |
|---|---|
| Kabuki F, 12 by 12 m, pink over a green ground floor, a shop | **Right**, by day and at 23:00. All four sides closed, no gap at a corner or between storeys, glass in every window, the roof closed from above and its edge meeting at the corners. The plaster is pink-red by day, orange in the street's light at night |
| Little China E, 18 by 12 m | **Right**, front and back by day: closed, straight, lit rooms behind the glass (the game's own) |
| Little China D, 18 by 12 m | **Right**, front and back, day and night: closed, its glass wall with rooms behind it |

Not looked at: the short sides and roofs of the two Little China ones. As expected: no collision (people and cars pass through), a plain wall in the shop's opening, no door on the Little China ones. **For FSd:** where the ground slopes, a gap shows under the walls, so a building needs a base that goes below the ground. Our turns are the game's, nothing negated.

## EDGEfab on Linux

Added 2026-12-24 ([#14](https://github.com/Edgemodders/EDGEfab/issues/14), for EDGEkit's Linux test, [EDGEkit #11](https://github.com/Edgemodders/EDGEkit/issues/11)). The first stage, as REDcode's and EDGEmat's: a game path has backslashes on every system, and Linux takes `base\props\crate.mesh` for one long file name. Every game path now goes onto disk through `onDisk` (core `gamePath.ts`) and is taken apart with `path.win32`; REDbridge is found as `REDbridge` (core `bridge.ts`, `src/keyStore.ts`, EDGEwave's). The release workflow also packages a `linux-x64` VSIX, EDGEkit's copy, kept in the run's artifact (`dist/open-vsx`). Nothing publishes it until the owner says so.

### Part A: without a Linux desktop

| Step | Do | Expected |
|---|---|---|
| 1 | On Windows, any check with `scripts/pathwatch.cjs` loaded (its first lines say how) | No `join`, `basename` or `dirname` line in EDGEfab's own source with a game path. `relative` lines are only answers to look at |
| 2 | On Linux, the checks that need no game: `recipe`, `names`, `parts`, `normals`, `weather`, `front`, `gameassets-search`, `project-view`, `pictures` | All pass |
| 3 | On Linux with REDbridge's Linux build (`EDGEFAB_REDBRIDGE` its folder) and the game's files: `gameprop-check`, `vehicle-check --plain`, `decal-check`, `motion-check` | Pass. With a REDbridge that makes no pictures there: every check but those on masks and drawn materials |
| 4 | `node tools/package-extension.mjs --target linux-x64 --out <file>` | The same files as the Windows package, the manifest's platform `linux-x64`, no Windows program inside |

**Run 1, 2026-12-24** (Claude; Ubuntu in WSL 2 with Node 18, so each script was bundled into one file first; REDbridge 0.12.0's Linux build of 2026-11-06, reading the game 2.5 install on the Windows drive):

- Step 1 found the places: 8 in `gameProp.ts` before the change, and the car files by reading.
- Step 2: all pass (29, 4, 9, 3, 30, 3, 6, 23 and 23 checks).
- Step 3: the car opened whole, every check (39 of 40 parts; REDbridge exports no model for the roof sticker, on Windows neither). Motion 9 of 9: made, packed, read back. Decals 31 of 33, both failures the decal's picture. The game prop: opened at three levels of detail with its parts, looks and names, through the MCP server too; its own masks and the drawn preview fail.
- **That REDbridge makes no pictures on Linux** (`DirectXTexNet` is Windows only), so masks, the drawn materials, matching and Add to Project's textures are not tested on Linux. REDbridge's branch `linux-native` makes them, by its own notes; its build is the one for part B.
- Found on the way and fixed: a game part whose own masks couldn't be read lost its layers under the weathering without a word. Weather a Part now stops and offers a base surface.
- Step 4 as expected (12 files, 1.14 MB).
- The Windows checks of the changed files, the same evening, all pass: `gameprop-check` (78; its first run timed out once on the MCP server while other checks loaded the PC), `vehicle-check` (27), `carlook-check` (49), `carweather-check` (30), `cardecal-check` (20), `carproject-check` (34), `partedit-check`, `weather-check`, the two keys checks, `annotations`, `wiki`, `recipe` and `project-view`.

### Part B: on the Linux laptop

Before: the owner's Linux laptop (Pop!_OS 22.04, Flatpak Steam, game 2.51 under Proton); EDGEkit's Linux build, or VS Code; REDbridge's `linux-native` build, unpacked, with `chmod +x REDbridge`; the Linux packages of REDcode, EDGEmat and EDGEfab (EDGEfab's from a build-only run of its Release workflow, the artifact **EDGEfab-build**, `open-vsx/edgefab-<version>-linux-x64.vsix`).

| Step | Do | Expected |
|---|---|---|
| L1 | Install the three packages. In the settings, **REDcode: Bridge Path** = the folder holding `REDbridge` | The EDGEfab icon in the side bar, its Desk, Project, Library and Game Assets views |
| L2 | Desk: **Open a Game Prop...**, `air conditioner`, pick `rich_airconditioner_a` | A prop on the Desk; clicked, it shows in 3D in the game's materials |
| L3 | **Weather a Part...**, body, Rusty edges, keep its own game surfaces | A look `weathered` under the prop, rust on its edges in 3D |
| L4 | **Import a Model...**, a GLB of your own | A prop on the Desk, its textures in 3D |
| L5 | With a REDcode project open, **Add to Project** on that prop | The mesh, materials and textures under `source/archive/<mod>/props/<name>/`, in real folders (no backslash in a file name) |
| L6 | **Open a Game Car...**, `Type-66 Jen Rowley` | The car on the Desk, whole in 3D |

Not expected to work yet: anything through Blender unless `blender` is on the PATH or named in **Blender Path** (not tried), and the Shadow Box (REDnode runs under Proton; unverified).

## Test files in the game

Checked 2026-12-12, after the REDnode session asked (it had moved REDcode's leftover test archives out). Everything of EDGEfab's in the game folder (`E:\SteamLibrary\steamapps\common\Cyberpunk 2077`), searched by name:

| File | From | Replaces a game file? | State |
|---|---|---|---|
| `archive\pc\mod\edgefab_collision_test.archive` (4 files, 0.8 MB, 2026-11-04) | F0's collision check (`Projects\EDGEfab_Collision`) | No: only `edgefab_test\collision\drum_{a,b}.{ent,mesh}` | Test passed 2026-11-09; moved out 2026-12-12 |
| `archive\pc\mod\edgefab_f1_test.archive` (64 files, 149 MB, 2026-11-09) | F1's glow and quality checks (`Projects\EDGEfab_F1`) | No: only `edgefab_f1\props\vending_*\...` (eight vending machines) | Tests passed 2026-11-09; moved out 2026-12-12 |
| `red4ext\plugins\REDnode\apps\edgefab-pins\` (2026-11-09) | The world-pin test package (REDnode's `world.pin`) | No (a REDnode app, no archive) | Moved out 2026-12-12 |
| `red4ext\plugins\REDnode\apps\edgefab-ls2-shapes\` (2026-11-20) | Lip sync's LS2 spike, which moved to REDcode's branch `lipsync` on 2026-11-22 | No (a REDnode app, no archive) | Moved out 2026-12-12 (REDcode's `lipsync/README.md` lists it as left on the owner's PC) |

None of them changed the game's own files; the archives only added paths of their own, and the apps ran only inside REDnode. **Moved out 2026-12-12 at the owner's word** (the game closed), to `E:\Modding\Cyberpunk 2077\Projects\Removed from game\2026-12-12\`, under the same folders as in the game (`archive\pc\mod\`, `red4ext\plugins\REDnode\apps\`). Nothing of EDGEfab's is left in the game folder. To put one back, move it to the same folder in the game.

**From now on:** an in-game test that installs an archive or an app into the game ends with a step that removes it (REDcode's rule, the same here).

## A model split into parts keeps them

The owner, 2026-12-23: a building split into parts on Tripo's site and exported as a GLB came onto the Desk with 2 parts. The file had 27 meshes, each with a material and three textures. The cause: `groupParts` made a part only of a piece with 4% or more of the surface, and the shell had 76%. Now a model of up to 32 pieces (`KeptPieces`) with materials of their own keeps each. Two more faults showed with it: a file from Tripo's site has its front at glTF's +Z (the API's is +X), told by its `ParentNode`; and whether a part is open was judged after simplifying, so the closed shell (0.9% open edges) got back faces and went over the vertex limit.

| Step | Do | Expected |
|---|---|---|
| 1 | `node scripts/parts-check.mjs` (offline) | 9 checks pass |
| 2 | `npm run smoke -- <the GLB> <scratch>`, then `node scripts/keep-check.mjs <the item>` (REDbridge) | 27 parts at three levels, facing forward; added with 27 materials, all kept on a second add |
| 3 | In the game: the added prop beside the 3D view | Every part shows, at each distance (81 submeshes in one mesh; unverified in the game) |

| Run | Date | Result |
|---|---|---|
| 1 | 2026-12-23 | Steps 1 and 2 pass. The owner's building: 27 parts, the shell 170,411 to 55,665 triangles; rendered in Blender, part colors and textures as in the original, the sign in front. First add 144 s, second 13 s. The names, front, normals, fix, edit, match, game materials, 3D view section and Rename checks pass with it. Step 3 not run |
| 2 | 2026-12-30 | **Step 3 as expected**, on a made prop of 27 parts (`board27`, 81 submeshes): every part at 3, 15 and 40 m ([the phase tests](#f3-and-fm-the-phase-tests)) |

## F3 and FM: the phase tests

The build plan gives each phase a test of its own. F3's: a prop from a `.blend` and one from an FBX end up in an EDGEbuilder scene. FM's: a game prop and a Desk prop each get rust as a new appearance, seen in the game beside their clean look (a decal on a Desk prop was seen in FMb's part C; a game prop's decals stay on the Desk). F3a to F3d and FMa to FMd passed one by one, mostly through previews, so these two, on props added to a project and packed as a modder does it, are left. A model split into parts has its last step in the same sitting.

**The mod, offline:** in `extensions/edgefab`, after `npm run build:edgemat`: `node scripts/phase-mod.mjs --edgemat <EDGEmat's core, bundled> --project <folder>` (under two minutes; Blender, REDbridge and the game's files, not the game running). It makes the props, adds them to one project as a modder does, checks what went in and packs it. Made 2026-12-30 in `Projects\EDGEfab_Phase` (outside this repo), packed in its `tests\edgefab_phase\`. Under `edgefab_phase\props\`:

| Prop | Entities |
|---|---|
| From the `.blend` | `crate_blend\crate_blend.ent`, `crate_blend_rusty.ent` in the same folder |
| From the FBX | `crate_fbx\crate_fbx.ent` |
| The game's air conditioner, a copy | `rich_airconditioner_a\rich_airconditioner_a.ent`, `rich_airconditioner_a_rusty.ent` in the same folder. The game's own mesh to put beside it: `base\environment\decoration\electronics\appliances\rich_airconditioner\rich_airconditioner_a.mesh` |
| 27 parts: a dark wall with 26 balls, each its own color round the color wheel, in rows of 7, 6, 7 and 6 | `board27\board27.ent` |

**Before:** the mod in the game (added to EDGEdeck's library, then the owner's yes to deploy it), V outdoors on open, level ground, REDnode and EDGEbuilder running.

| Step | Do | Should see |
|---|---|---|
| 1 | In EDGEbuilder's Mods tab, find the prop from the `.blend` and the one from the FBX, drop both, save the scene | Both stand on the ground at their size, their front as in the 3D view, their colors right |
| 2 | Walk V into each | V stops at each |
| 3 | Leave the scene, load a save, open the scene again | Both are back where they were |
| 4 | Put the game's air conditioner, its copy and its rusty look side by side; the same with the Desk prop, clean and rusty | Rust on the rusty ones only; the copy looks like the game's own |
| 5 | Put the prop of 27 parts down; look from 3, 15 and 40 m | All 26 balls and the wall there each time, none missing, doubled or black |

| Run | Date | Build | Result |
|---|---|---|---|
| The mod | 2026-12-30 | `bd08732`, EDGEmat's core from its checkout (`d4522ca`), Blender 5.3 | **Pass, 11 of 11**: six entities; each rusty look one weathered part, its clean look kept; the 27 parts at three levels of detail (47,852, 23,932 and 10,168 triangles) |
| 1 | 2026-12-30, 13:59 to 14:03 | The packed mod, EDGEbuilder 0.14.1 (test 45), REDnode 0.106.3, on Dogtown's plaza; EDGEweb's run, every picture looked at | **Pass, 5 of 5.** Both crates on the ground at 0.92 x 0.72 x 0.88 m, the front mark toward V, the colors as made; V stops at each; 7 of 7 back in their places after a load; the air conditioner's copy looks like the game's own beside it, rust on the rusty ones only; 26 balls and the wall from 3, 15 and 40 m. Noted: the crate's rusty body has lost its checker, the air conditioner's paint shows between its rust. As meant: a painted picture can't take layers, so the crate's body was given a game surface (painted metal) under the rust in that look, while the air conditioner keeps its own surfaces. Weather a Part says so when it asks for the surface |

## Open in EDGEfab on REDcode's 3D view

The owner's request through the REDcode session, 2026-12-23: a button on REDcode's 3D view tab, shown only with EDGEfab installed. An `editor/title` entry on `redcode.mesh` (GLB, glTF) and `redcode.cr2w` with a `.mesh`; command `edgefab.openFromEditor`.

| Step | Do | Expected |
|---|---|---|
| 1 | No folder open: open a GLB in many parts from Downloads, press the cube at the top right | The Desk opens; the prop is made, all its parts kept |
| 2 | Open that prop's own `view.glb` (as REDcode 0.10.20 shows a Desk prop), press it | "on your Desk already"; no second prop |
| 3 | Open a project's `.mesh`, press it | On the Desk, "from your project's copy" |
| 4 | Click a mesh in Game Assets, press it | On the Desk, "from the game" |
| 5 | Open an `.ent` in REDcode | No button |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-23 | after `6578e2b`, REDcode 0.10.20 as released, REDbridge 0.25.0 | Claude, in a test window: **steps 1 to 4 as expected** (27 parts; `vending_clean.mesh`; `rich_airconditioner_a.mesh`). Step 5 not run; a prop in the Library not tried |
| 2 | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb by script: **step 5 as expected**, no button on an `.ent` |

## Search and Filter in the side bar views

Built 2026-12-20 (the owner's word to EDGEweb the same day: "let's have the tools build it this way tonight so everything is brought to consistency by the morning"; the rule is EDGEweb's CLAUDE.md, Conventions, "Search and Filter in the tools' side bar views"). **Filter...** (the funnel) narrows what a view shows, in place, keeping its tree: every typed word in one of a row's names or paths, in any order, or a pattern with `*` and `?`; it never adds rows and stays on, marked in the header, until **Clear the Filter**. **Search...** (the magnifier) takes loose words over more than names; its hits land in the view and stay until **Clear the Search**, and the Filter narrows them. Both marks show in the header at once (`Search: "..." · Filter: ... (n of m)`), each with its own Clear, and an empty list says which of the two emptied it. One helper for every view: `src/viewQuery.ts`.

| View | Filter (names and paths) | Search (more than names) |
|---|---|---|
| Desk | a prop's or car's name | the words it was made from, its file's name, its parts, looks and game materials, its source; a car's looks |
| Project | a prop's name and title, its entity and mesh paths; a car look's title, car and `.app`; a mesh's game path | none: it holds only names |
| Library | an item's path (its folders and `<name>.<kind>.asset`), title and kind; a file's path. Each row is tested by itself: a folder shows while something under it shows, and opens by itself when 40 rows or fewer show in it | an item's title, kind, the words it was made from, its pictures' words, parts, looks, license source, a recipe's weathering |
| Game Assets | a mesh's path (as before) | none: it holds only paths |

**Part A, offline (Claude):** an adversarial review of the change against the rule and for bugs, each finding checked by a second agent, round after round until it finds little; and `node scripts/viewquery-check.mjs` (in `extensions/edgefab`), the shared helper run with a stand-in for VS Code. **Round 1, 2026-12-20, six findings, all confirmed and fixed:** a row could pass on words split between its name and its path, or a `*` pattern spanning both (now each name or path is tested on its own); the Library's mark went stale with its folder missing; the Library held more than names (a prop's words, parts, looks), so it has a Search too; under a folder that passed by its own path, a deeper folder showed empty (the pass is now carried down); the Desk's Search read machine values in a prop's source (file paths, Tripo's task ids, quality settings; now only words a person would search by, and file names without their folders); a car was tagged "game prop". **Round 2, four, all confirmed and fixed:** a folder passing by its own path let rows through that didn't match a `*` pattern (each row is now tested by itself, as in Game Assets, which reverses round 1's carrying down); a search of one-letter words cleared itself (every word typed counts now); with an empty list the header mark hid the view's welcome buttons (no mark when nothing is listed at all); a filter matching a top Library folder opened its whole subtree (a folder opens by itself only with 40 rows or fewer). **Round 3, four, all confirmed and fixed:** an empty Library lost its mark though it shows a row (always marked there); any one word was a hit, so "a rusty barrel" found everything (every meaningful word must be there now, each matched loosely; words such as "a" or "the" only rank); a word with `-`, `.` or `/` never matched ("neon-sign" finds "Neon sign" now); this table still told round 1's Library rule (put right). **Round 4, two, both confirmed and fixed:** with nothing listed, a filter or search still on lost its mark (round 2 had cleared it so the welcome buttons show; the mark is now the view's description, beside its title in the header, which leaves the welcome alone, in all four views); the Library counted a folder over 12 levels deep as empty, whichever folder asked first (each folder's depth is now its own, to the Library's 16). **Round 5:** nothing against the rule; one bug, confirmed and fixed: a search word kept quotes, brackets and other punctuation, so `"neon sign"` in quotes found nothing (words are now the letters and digits between anything else). The helper's check, 19 of 19: a filter's words and `*` patterns never spanning two names, its context key, every meaningful search word required, loose matching, short words ranking, "neon-sign", quotes and brackets, a one-letter search kept, both marks at once, each Clear keeping the other, the empty notes, the mark kept on an empty list. project-view, wiki and annotations checks passed again.

**Part B, on screen (EDGEweb's script):** each view in the F5 window (a scratch Desk with props, a REDcode project, a scratch Library): its header buttons in order (Search..., Filter..., then one Clear button while either is on: see below), a filter and a search together, the mark beside the title and on a line above the rows, each Clear keeping the other, an empty list saying which emptied it (its full sentence on hover), the header at the side bar's default width. **Since 2026-12-21, after run 2:** a folder (or a prop, a parts row, a Library item, a Project group) left open, then hidden by a filter or search, comes back open once it is cleared, and one left closed comes back closed (EDGEfx's finding, its efccda6: VS Code forgets a row's state once a filter has hidden it; `OpenRows` in `src/viewQuery.ts` keeps it). For the next run: open a Library folder and a Desk prop, filter them away, Clear the Filter: both open again; the same with a search; in Game Assets, open a folder, filter, clear.

**Since 2026-12-21, Game Assets has a Search too** (the owner: EDGEfab's Game Assets behaves as REDcode's and every Game Assets view across the tools; it was left out on the reading that its rows hold only names, but REDcode's searches item names beyond them). As REDcode's (its assetBrowser.ts, assetHits.ts): **Search...** first in the header, then **Filter...** and the one Clear button; the meshes whose path holds every word (any order, a part of a name, at least 3 letters) as **Meshes (n)** with their folders, and up to 20 clothing items whose in-game name, record or slot holds them (edgemat-core's `searchItems`, its item cache in EDGEmat's folder shared with REDcode and EDGEmat; about 15 s the first time) as **Items (n)**, each opening to the meshes it wears per body (`itemMaterials`), each a mesh row with + and a click like any other. The Filter narrows the hits (meshes by path, items by name or record); clearing the Search keeps the Filter on the whole game. Checked offline: `node scripts/gameassets-search-check.mjs` (the words; "drum barrel" in the kept list finds the oil drum, 26 of 48,366; "aramid jacket" finds three aramid jackets by their names), typecheck and the other views' checks. **Also:** a mesh already open in a tab (a Game Assets click, or Open in 3D on a Desk prop) comes forward in its own pane, where before VS Code opened it in the pane in use and closed the other (the owner, the same day, with a tab left from the last session). For the next run: Search `drum barrel`, then `aramid jacket` (open an item, then a body); a Filter on the hits; each Clear keeping the other; a mesh left open in another pane, clicked again.

**Since 2026-12-23, one Clear button** (the owner's word to EDGEweb: every tool uses the same one). Clear the Search and Clear the Filter wear one icon (`$(clear-all)`) in one place, after Filter..., and one shows at a time. The helper's check reads this from package.json (33 checks). On screen, on the Desk, the Library and Game Assets:

| Step | Do | Should see |
|---|---|---|
| 1 | Search for something | One Clear button, **Clear the Search**, after Filter... |
| 2 | Filter the hits | Still one button, in the same place, now **Clear the Filter** |
| 3 | Press it | The search's hits are back; the button is **Clear the Search** |
| 4 | Filter again, then run **EDGEfab Desk: Clear the Search** from the command palette | The search is gone and the filter stays |
| 5 | Press the button | Everything is back, and no Clear button |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-21 | `43e5124` (dist built 00:14), EDGEmat 0.5.0, REDcode 0.10.13, REDbridge 0.24.0 | EDGEweb by script. **As the rule asks:** Desk's buttons and their order, a filter (two words in either order, `t*box`, capitals), a loose search ("noodle neon" by a picture's words, "game prop", "rust patches" by its game materials), a filter on the hits with both marks, each Clear keeping the other, the empty notes; the Library keeping and opening its tree, folder words, a search then a filter; the Project view's filter with its groups and counts; Game Assets' filter keeping and opening its tree. **Not as expected, five:** (1) the Desk's Search read only the newest picture's words, so a prop wasn't found by an older picture's (the Library found it); (2) at the side bar's default width the Desk's 11 buttons pushed its title to "D...", its mark out of sight and the "..." menu off the end; (3) the Library's mark was cut short while the pointer was over the view; (4) the Pictures tab's History card turned a grey border when pointed at; (5) a card's click flash was lost, the list redrawn 11 ms after. Smaller: a second magnifier in the Desk's header (Open a Game Prop...), the Library's mark had no counts, Game Assets' box lacked "EDGEfab:" and said "(282 meshes)", a one-letter search marked "(4)", the empty notes were cut at the default width. **Fixed the same night:** every picture's words in the Desk's Search; Open a Game Prop... and Open a Game Car... into the Desk's "..." menu (no second magnifier; nine buttons at most); the whole state also on a line above the rows (cleared when nothing is listed, so the welcome shows); always "(n of m)", the Library's included; short empty notes ("The search found nothing", "Nothing passes the filter") with the sentence on hover; Game Assets in the same words; the History card's border yellow when pointed at, its flash kept on the redrawn card. **Review round 6** on these fixes: nothing against the rule; two bugs, fixed: the card's own hover fill outweighed the flash (the card's hover and press are now buttons.css's alone), and Game Assets' Clear the Filter read the whole list for a count it didn't need, so a failed read left the old mark (read only with a filter on). The helper's check 22 of 22 |
| 2 | 2026-12-21 | `ffbeca0` (dist 01:35), EDGEmat's dist of 01:16, EDGEkit, a scratch profile, the side bar at 300 px | EDGEweb by script, **all 18 as expected:** the Desk with both on shows nine buttons, all on screen, one magnifier, "..." holding Open a Game Prop..., Open a Game Car... and Connect an Assistant (MCP)...; the line above the rows reads whole while pointed at ('Search: "re" · Filter: vending (1 of 4)'), the mark beside the title cut then and whole with the pointer away; the Desk's Search finds a prop by its first picture's words ("battered", "vending cyberpunk"); the Library's line over its kept tree, always (n of m), each Clear keeping the other, both cleared folding the folders; the short empty notes whole at 300 px with their sentences on hover; Game Assets "EDGEfab: Filter the Game Assets" and "(282 of 48,366)"; a History card's border yellow when pointed at, and its flash on the redrawn card from 1.2 to 100.9 ms after the click. Not rerun, as they passed in run 1: the empty note with both on, the Project view, each Clear keeping the other on the Desk. Seen, not a step: a pointer leaving the page in one jump (a script's, not a hand's) left the card in its pointed-at look until the pointer moved again. **Search and Filter's part B passes.** The Look for the owner: "Do the Pictures tab's buttons answer as the rest of EDGEfab's do?" (EDGEweb's results page) |
| 3 | 2026-12-23 | main with the one Clear button, REDcode 0.10.20, a scratch Desk of 3 props | Claude by script, on the Desk only: **all 5 steps as expected** (3 rows, 2 with the search, 1 with both, and back). The Library and Game Assets not run on screen |

**Since 2026-12-25, a filled funnel and rows that stay folded** (the owner's answers on EDGEweb's results page the same day: the icon filled in while a filter is on, in every tool; "It stays as I left it: folded stays folded, in every tool"). The four views' **Filter...** button is `$(filter-filled)` while a filter is on and `$(filter)` otherwise (a second command, `edgefab.<view>.filterChange`, as EDGEdeck's). While a filter or search is on, a row folded or opened by hand stays so when the view is drawn again, through other words in the filter or search too; one folded then stays folded after Clear, and one opened then comes back as it was before the filter; a filter or search set once both are off starts afresh, opening what it finds (settled by the owner the same evening; until then other words started afresh). `node scripts/viewquery-check.mjs`, 51 checks. On screen (EDGEweb's script), on the Library with a folder holding a few items, then Game Assets:

| Step | Do | Should see |
|---|---|---|
| 1 | Filter for a word that some items in a closed folder hold | The funnel is filled, in the same place; the folder is open |
| 2 | Fold the folder, then press the view's **Refresh** | The folder stays folded |
| 3 | Press the filled funnel | The filter's box, with the words in it |
| 4 | Type another word that the folder's items hold | The folder stays folded, with the new words' items in it |
| 5 | **Clear the Filter** | The funnel is an outline again and the folder is folded |
| 6 | Filter again for a word the folder's items hold | The folder is open |
| 7 | Look at the Desk's and the Project view's funnel with a filter on, and off | Filled, and an outline |

| Run | Date | Build | Result |
|---|---|---|---|
| 4 | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb by script, **as expected:** these 7 steps, the open rows kept, the one Clear button's 5 steps, Game Assets' search, the empty notes, the Desk's **...** menu. **Found:** the palette listed several rows all reading "EDGEfab: Clear the Search" or "Clear the Filter". Mended the same night: each names its view ("EDGEfab Desk: Clear the Search") |

**Since 2026-12-28, a filled magnifier** (the owner's word, to EDGEweb): **Search...** on the Desk, the Library and Game Assets is filled while a search is on, as the funnel is for a filter: the same place and words, a second command (`edgefab.<view>.searchChange`) kept out of the command palette. VS Code has no filled magnifier, so it comes from EDGEweb's small font (`media/edge-search-filled.ttf`). `node scripts/viewquery-check.mjs` checks the buttons and the font. On screen (EDGEweb by script, 2026-12-28, `7fa938f`), **all 4 as expected** on the Desk, the Library and Game Assets:

| Step | Do | Should see |
|---|---|---|
| 1 | Search the Desk for a word one prop holds | The magnifier is filled, in the same place, in the theme's color |
| 2 | Press the filled magnifier | The search's box, with the words in it |
| 3 | **Clear the Search** | The magnifier is an outline again |
| 4 | The same on the Library and Game Assets | The same |

## MOc: Motion in the 3D view

A Desk prop's 3D view plays what **Add Motion...** set on it, and each choice while it is picked (plan.md, "Simple motion"). Core `propMotion.ts` (`viewMotions`), `src/motionPick.ts`, `extension.ts` (`showMotions`, `followMotions`). Needs a REDcode with `setModelMotions` ([REDcode #68](https://github.com/Edgemodders/REDcode/issues/68), its main from `3fc4c0a`); with an older one the view stands still, and EDGEfab says so.

**Part A, offline (Claude):** `node scripts/propmotion-check.mjs`, as MOb's (REDcode's checkout beside this one, built).

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-30 | main with `viewMotions` | **Pass, 40 of 40**, 7 of them new: REDcode takes the motions as they are; the rotor's axis and hub in the file, where a third of a turn puts each blade on the next one's place (0.0 mm off); the sign's hinge on its top edge; a look's decal swings with its part; a motion being picked shows and isn't saved; a prop over 64 pieces stands still by its parts, as in the game. Again with it: motion (10), matchlive, decal, game prop (78), looks (30), Shadow Box (22), rename, Project view (23), the MCP tools' annotations |

**Part B, in VS Code (by script or the owner; no game).** **Before:** REDcode's main (or newer than 0.10.20), a scratch Desk with `Projects\EDGEfab_PropMotion\models\windmill.glb` imported.

| Step | Do | Should see |
|---|---|---|
| 1 | Click the windmill, so its 3D view is open. Right-click it, **Add Motion...**, the rotor, and go down the list with the arrow keys | The rotor spins about its hub, then swings, bobs and slides, each as its row is gone over |
| 2 | **Spin**, **Speed...**, go over the rows, take **Fast**, **Add it** | The speed changes with each row. It goes on turning after, and REDcode's **Pause** button is above the view |
| 3 | **Add Motion...** on the sign, **Swing**, then Esc | The sign swings from its top edge while the list is open, and stands still after Esc. The rotor turns on |
| 4 | With the view still open, ask an assistant (or `fab_motion`) to swing the sign 60°, then `fab_size` to half the height | The view follows both within a few seconds; the blades still turn about the tower's top |
| 5 | Reload the window | The tab comes back moving |
| 6 | Close the tab. **Add Motion...**, the whole prop, **Bob**, **See it in 3D** | The view opens with the prop bobbing, and the list is there again without that row. **Add it** says Open in 3D and View in Shadow Box show it moving |
| 7 | Put a decal on the sign (**Put a Decal On...**) and open that look in 3D | The decal swings with the sign |
| 8 | Look at the rotor from its front (the side with the sign), in the view and then in the game or its Shadow Box | It turns the same way in both: counterclockwise |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-30 | main with `viewMotions`, REDcode main `5abed1c`, VS Code (driven by Claude in a test window, a scratch Desk, no project open; in step 4 the two calls `fab_motion` and `fab_size` make, from another process) | **Steps 1 to 6 as expected.** 7 and 8 not run: the game's direction of turn is read from its field names, not yet compared |
| 2 | 2026-12-30 | `0513cb2`, REDcode `3fc4c0a`, REDbridge 0.25.0, a scratch Desk (EDGEweb by script) | **All 8 steps as expected, so part B passes.** 4: the view followed `fab_motion` and `fab_size` within about 2 seconds; after the new size it is back at its first angle, since REDcode reads the changed model again. 7: the decal swings with the sign, six pictures over 2 seconds (offered at 30 cm on a sign then 25 cm wide, so its edges are cut off). 8: counterclockwise from the front in both. In the game by six timed pictures of 2026-12-29, 2.81 s at a turn every 4 s: the blades ended 13.5° counterclockwise of where they began, by thirds of a turn, where counterclockwise gives 13.3° and clockwise 106.7° |

## MOb: Add Motion

**Add Motion...** on a Desk prop or one of its parts (a right-click): it spins, swings, bobs or slides by itself in the game (plan.md, "Simple motion"). Core `propMotion.ts`, `motion.ts`, `addToProject.ts` and `gameAdd.ts`; `src/motionPick.ts`; MCP `fab_motion`.

| What | How it is |
|---|---|
| What is proposed | From the part's shape: a flat round part spins about its thin side, about the middle of its shape (its hub, which isn't always the middle of its box); a sign swings from its top edge; bob and slide by a part of its size |
| Where it is kept | `motion.json` beside the prop's other records. Rename, Set Size, the Library and the Shadow Box carry it |
| In the project | The prop stays one mesh. The still parts and each moving part are components on it, each showing its own submeshes through its chunk mask, at every level of detail (the game's cars hide their stripes so). So its materials, looks and decals stay as they are |
| Collision | Round what stands still. What moves isn't solid, as the blades of the game's own fans |
| A limit | A chunk mask holds 64 submeshes: a prop with more (parts times levels of detail, and decals) can move whole, not by its parts, and EDGEfab says so |

**Part A, offline (Claude):** `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`, then `node scripts/propmotion-check.mjs` in `extensions/edgefab` (REDbridge and the game's files, not the game running; about half a minute). It makes three props on a scratch Desk and reads their entities back. `--project <folder>` keeps and packs them for part C.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-29 | main with `propMotion.ts` | **Pass, 29 of 29.** Again with it, since the change touches Add to Project: motion (10), decal (36), game prop (78), looks (30), rename (32), Shadow Box (22), weathering over a material (14), drawings (26), game materials (46), Edit a part (28), Project view (23), add again (keep), the MCP tools' annotations, and the smoke test |
| 2 | 2026-12-29 | main with the message mended | **Pass, 33 of 33** (new: the answer says what isn't solid, a prop that moves whole is not solid, a motion whose part is gone, from the Library). Again with it: motion (10), decal (36), game prop (78), looks (30), Shadow Box (22) |

**Part B, in VS Code (by script or the owner; no game).** A build with EDGEmat's and REDcode's main, or the test package. **Before:** a scratch Desk with a model in two or more named parts, one of them a rotor or fan, one of them hanging. `Projects\EDGEfab_PropMotion\models\windmill.glb` will do: **Import a Model**. A REDcode project open.

| Step | Do | Should see |
|---|---|---|
| 1 | Right-click the prop, **Add Motion...**, the rotor, **Spin**, **Speed...** Fast, **Add it** | The list first says what it will do in plain words. After: the rotor's row says "spins", the prop has a **Moves by itself** line, and a message offers **Add to Project...** |
| 2 | Right-click the sign's own row, **Add Motion...**, **Swing**, **How far...** 20°, **Turns about...** A point (any three numbers), **Add it** | It doesn't ask which part. The row says "swings", the line says 2 things |
| 3 | The same on the sign, **Swing** again | The list starts from what it has now, the point too |
| 4 | **Add Motion...** on the sign, **Take its motion off** | Its row says nothing of motion; the rotor still spins |
| 5 | **Add to Project...** from the message, then open the `.ent` in REDcode | The message says what moves and that it isn't solid. The entity has a placeholder first, the prop, the rotor and its animator, all on one mesh |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-29 | main with `motionPick.ts` (driven by Claude in a test window) | Steps 1, 2 and 4 as expected. 3 and 5 not run |
| 2 | 2026-12-29 | `9acd6b0`, EDGEkit, a scratch Desk (EDGEweb by script) | **Steps 1 to 4 as expected; step 5 as expected in the file, not in the message.** The entity: the placeholder first, the prop, then for each moving part its animator and a mesh component, all on one `windmill.mesh`. The message said nothing of what moves or that it isn't solid. **Mended the same day:** it says both, for the Library's Add to Project too; a prop that moves whole is no longer called solid; and a motion whose part is gone is said also when nothing else moves (it was dropped). Step 5's message to see again |
| 3 | 2026-12-29 | `bcac1fc`, EDGEkit, a scratch Desk and Library (EDGEweb by script) | **Step 5 as expected, so part B passes.** The message says what the rotor and the sign do, and "What moves isn't solid: V walks through it. The rest is." From the Library the same. The whole prop bobbing: "not solid, since it moves", and that it dips 15 cm below where it is placed |
| 4 | 2026-12-30 | `bd08732`, EDGEmat `e1e5afa`, REDcode `3fc4c0a`, EDGEkit (EDGEweb by script) | **Step 1 as expected:** the new message, with the Shadow Box and **Add to Project...** on it |

**Part C, in the game (EDGEweb's run through REDnode, or the owner).** The mod is `edgefab-add-motion-test` in EDGEdeck's library (turned off and out of the game since 2026-12-30: turn it on to run this again). **Before:** the game closed, the owner's yes to deploy that mod. Then V outdoors on open, level ground, REDnode connected. The session spawns `edgefab_propmotion\props\old_windmill\old_windmill.ent`, `old_windmill_tagged.ent` in the same folder, `...\idol\idol.ent` and `...\ventbox\ventbox.ent`, side by side, a pin on each.

| Step | Do | Should see |
|---|---|---|
| 1 | Look at the windmill | The red blades turn about their hub, once every 4 seconds; the green sign on its front swings about 20° each way from its top edge; the grey tower stands still. Each part is there once |
| 2 | Look at the tagged windmill | The same, with a decal on the sign that swings with it |
| 3 | Walk into the tower, then through the blades' path | The tower stops V; the blades and the sign don't |
| 4 | Look at the idol | The whole floats 15 cm up and down, dipping into the ground (it stands where it was put); its blue head turns level at the same time |
| 5 | Look at the vent box | The fan on its front turns about its middle, once every 2 seconds; the box is solid |
| 6 | Walk away until the windmill is small, looking at it, and back | The blades turn at every distance, and no part shows twice or goes missing as the levels of detail change |
| 7 | Put `old_windmill.ent` in the Shadow Box, time stopped | It moves there too, though the box's time is stopped (seen 2026-12-29) |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-29 | `edgefab-add-motion-test` (deployed that day with the owner's yes), REDnode 0.106.3, game 2.51 (EDGEweb's run) | **Steps 1 to 6 as expected; 7 not run.** 1: the blades turn about 51° in 0.57 s (once in 4 s), the sign swings about 20° each way from its top edge, the tower stands still, each part once. 2: the same, the decal swinging with the sign. 3: the tower stops V dead centre, and V walks through the blades' and the sign's path. 4: the idol floats and dips into the ground, its head turning level. 5: the fan turns once in 2 s, the box stops V. 6: seen from 3, 9, 11, 19, 26 and 31 m and back, everything moves at every distance and no part is there twice or missing. 7: showing something in the Shadow Box asks the owner first in Claude Code; either answer is fine, so it holds nothing up. **The decal's worn letters are the game's own:** its picture (`poor_fly_killer_a_decal_d.xbm`, "Insect-O Zapper") has the scratches in it |
| 2 | 2026-12-29 | The same, step 7 (EDGEweb's run, with the owner's one Allow) | **It moves in the Shadow Box with time stopped, so part C passes.** The blades and the sign stand in different places in three pictures over about 2 seconds, while the box said its time was stopped (Claude looked at the pictures too) |

## MOa: Simple motion

Whether an object EDGEfab makes spins, bobs, slides and swings by itself in the game, with no skeleton and no clip, as the game's own fans and holograms do (plan.md, "Simple motion"). Core `motion.ts`, `movingEntityJson` in `addToProject.ts`.

**Offline (Claude):** `npm run build`, then `node scripts/motion-check.mjs` in `extensions/edgefab` (10 checks, under a minute; `--project <folder>` keeps the project). It makes six simple shapes, writes and packs an entity per motion, and reads each back: the motions start by themselves and loop, the pivots, the binding, and the same fields as the game's spinning casino chip.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-23 | main with `motion.ts` | **Pass, 9 of 9.** Found on the way: `ROT_Dynamic` isn't one of the game's render types; its moving meshes are `ROT_Static` |
| 2 | 2026-12-28 | main with the still root | **Pass, 10 of 10.** The new check: each entity starts with a still root that has no place of its own, everything hangs from it, and each shape keeps its height |

**In the game (EDGEweb's run, through REDnode; or the owner, Claude driving REDnode).** The mod is `edgefab-simple-motion-test-2` in EDGEdeck's library (turned off and out of the game since 2026-12-30: turn it on to run this again; the first one, without the 2, stays off).

**Before:** the game closed, the owner's yes to deploy that mod. Then start the game, load a save with V outdoors on open, level ground, REDnode connected. The session spawns `edgefab_motion\motion\<name>.ent`, side by side in front of V, each with a pin naming it.

| Step | Do | Should see |
|---|---|---|
| 1 | Look at the windmill | The red blades turn about their middle, once every 8 seconds; the grey tower stands still |
| 2 | Look at the blue cube | It turns level, once every 6 seconds, without a jump at the end of a turn |
| 3 | Look at the first cyan gem | It floats up and down, 30 cm each way, slowing at the top and bottom |
| 4 | Look at the second gem | It turns while it floats |
| 5 | Look at the yellow block | It slides side to side, 60 cm each way |
| 6 | Look at the green sign | It swings from its top edge, 30 degrees to each side, without a jump. **This one is a guess:** no game file read does it |
| 7 | Walk about 50 m away and back; then the session removes them and takes the mod out | They still move when V is back; nothing of the test is left |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-28 | `edgefab-simple-motion-test`, REDnode 0.105.3, game 2.51 (EDGEweb's run) | **Partly: every motion works; 3 of 7 steps too low.** As expected: 1 (the windmill, at its height), 2 (the cube, level and even), 5 (the block), 7 (V went to Watson and back, all six still moved; all removed; the mod stays in until the game is closed). Not as expected: 3, 4 and 6, for their height only: the gems floated round the ground's height instead of 1.2 m up, the sign swung with its top edge on the ground instead of 2 m up. The cube and the block stood half in the ground too. Spawned higher by hand, all were right. The swing, a guess until now, is right: about 30° each way, no jump |
| 2 | 2026-12-29 | `edgefab-simple-motion-test-2`, REDnode 0.106.1 (EDGEweb's run) | **Pass: 3, 4 and 6 as expected, so every step has passed.** Both gems float with their middle about 1.2 m up, clear of the ground, the second turning too; the sign swings about 30° each way from its top edge, about 2 m up, no jump |

**Why they stood low:** the game puts an entity's first component where the entity is and drops that component's own place. The windmill starts with its still tower, so it was right; the other five started with the moving piece, whose place is its height. The game's own holograms (such as `q005_hologram_cube.ent`) start with an empty `entPlaceholderComponent` and hang the moving pieces from it. **Mended 2026-12-28:** `movingEntityJson` does the same. Seen right in the game 2026-12-29 (run 2).

## GM6: Match Materials

The owner's demo (2026-12-22; docs/plan.md, "GM6 Match Materials, the demo"), its first stage GM6a: one press gives every part of a made prop a game material matched to its own painted picture, through EDGEmat's Match a picture (`buildFromPicture`, EDGEmat main; edgemat-core 0.6, not on npm yet). Core `matchMaterials.ts` (the pass) and `matchBuild.ts` (one part), the Desk's **Match Materials** and **Undo Match Materials**, MCP `fab_material` `match` and `undo_match`.

| What | How it is |
|---|---|
| The wait | The parts are built on a bench with the mesh only: Tripo's 4096² textures aren't made into game files, which took most of the 648 s before. **Use a Game Material's** drawing uses the bench too |
| Kept as they are | Parts whose painting varies over 0.35 (measured on one prop: plain panels 0.22 to 0.26, screens and goods 0.43 to 0.51), parts more than 1% lit (EDGEmat's layered materials don't glow), plain colors, and a material chosen by hand. A part named is matched all the same |
| What it is made of | The part's name, else the prop's own words, name EDGEmat's kinds of surface; else metal, paint and plastic. Without that, the vending machine's body came out in knitted polyester |
| Its shapes | The part's own normal map goes under the surface (`GlobalNormal`), so seams, bolts and vents stay |
| What is kept | A recipe (each region's surface and color), built again by Add to Project, the Library and the Shadow Box. **Unverified:** that a later EDGEmat splits a picture into the same regions |

**Part A, offline (Claude):** `npm run build:edgemat` then `node scripts/match-check.mjs` in `extensions/edgefab` (26 checks, about a minute; with the npm build it checks the words and says what the rest needs).

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-22 | main with GM6a, EDGEmat's core from `88af532` | **Pass, 17 of 17.** On a copy of the owner's vending machine: body in enameled metal, back and base in tech plastic, all dark grey; front, middle and details kept (glow, glow, a picture). First part at 21 s, all at 37 s. Drawn in Blender beside the original: the vents, bolts, handle and seams there, the grey a little warmer. `partmaterials-check.mjs` passed again (46) |

**GM6b, watched in REDcode's 3D view** (REDcode #62, its main `1a7af75`, not released; `src/matchLive.ts`): a **Match Materials** section beside a made prop, a row per part with what it wears and why, its colors, **Own Picture** or **Match**, and **Lock**; a bar, the part worked on outlined, each material put on in place (the camera stays), Before and After. The view shows the prop's own model with its game materials put on it (`wornMaterials`), so a pass writes over nothing it shows. With a REDcode without the calls, all works as in GM6a. A part drawn before is not drawn again at the end of a pass or on Undo. **Since 2026-12-24 the section and Submeshes are tabs** (REDcode #63, its main `86a4828`, asked by the owner; no change here): the section's tab shows first, then only the modder switches. Seen by REDcode's session in Chrome with a stand-in, not yet in VS Code (its RC53).

**Its offline check (Claude):** `node scripts/matchlive-check.mjs` (13 checks: every call through REDcode's own validation, read from its checkout).

**Driven in VS Code by Claude, 2026-12-22** (a separate window with a scratch Desk, a copy of the owner's vending machine, REDcode's `1a7af75` and EDGEmat's core from its checkout): Match Materials from the section (body, back and base matched, first part done after 44 s from the press in a new window, the rest in 28 s), Its Own Picture, Match on the front although it glows (cans and frame in three materials, the screen kept), Undo, Stop (says "Stopping once body is done", then stops), the prop opened again in its game materials after a window reload, and the tab closed half way (the pass goes on, Open in 3D offered at its end). Two findings fixed on the way: parts drawn a second time at the end, and no word after pressing Stop. Not tried: right-click Use a Game Material with the section open, the Shadow Box button.

**A window reload, driven by Claude, 2026-12-25** (the owner's finding: a Desk prop's tab doesn't survive a reload; REDcode #66, its main `4c82ad2` built in a scratch copy; a separate window, a copy of the vending machine with 3 of 6 parts in game materials): **as expected.** To rerun: open the prop from the Desk, show the Explorer, **Developer: Reload Window**. The tab comes back in about 10 s with its game materials and its Match Materials section, **Before** and **After** switch, and a right-click on a part offers **Use a Game Material...**. With another file in front at the reload, that file stays in front and the prop's tab comes back when it is clicked. Not run: VS Code closed and opened again.

**Replace All and Lock, built 2026-12-23** (the owner's ask): by default a part that has a game material keeps it. With **Replace All** ticked, those parts are matched again too, a material chosen by hand included. A picture, screen or light still on its own picture is kept either way. **Lock** on a part keeps what it wears now, whatever is pressed (Match Materials, Replace All, Undo, Use a Game Material), until **Unlock**. Locks are kept with the prop and follow Rename. Also on the Desk's part rows, the setting **Replace All Materials**, and `fab_material` `lock`, `unlock` and `replace_all`.

| Run | Date | Build | Result |
|---|---|---|---|
| Offline | 2026-12-23 | main with Replace All and Lock, EDGEmat's core from its checkout | **Pass:** `match-check.mjs` (26), `matchlive-check.mjs` (13), `partmaterials-check.mjs`, `annotations-check.mjs` |
| In VS Code, by Claude | 2026-12-23 | the same, REDcode's checkout, the scratch vending machine | **As expected:** the back locked, Replace All: body and base matched again, the back left; Replace All off: nothing matched, and the message says why and offers Replace All; the lock there after a restart; unlocked from the Desk row, the section follows at once. "Its Own Picture" is now **Own Picture**, so it fits beside Lock. Not seen: the Desk's right-click menu (a Windows menu, which the script can't picture) |

**Part B, in VS Code (the owner, or by script):** built with `npm run build:edgemat`, F5 **Run EDGEfab with EDGEmat's and REDcode's builds**, REDbridge.

| Step | Do | Should see |
|---|---|---|
| 1 | Click a prop made in parts on the Desk | Its 3D view, with a **Match Materials** tab at the right, beside **Submeshes**, already showing: a row per part |
| 2 | Turn the model as you like, then press the **Match Materials** button in that tab | A bar; the part being worked on outlined; within about a minute the first part changes on the model, and the view stays where you turned it |
| 3 | Wait for the end, then press **Before** and **After** | Each matched row names its game surfaces and colors, each kept one says why. **Look:** do the matched parts look right, with their seams and bolts? |
| 4 | **Own Picture** on a matched row | That part alone goes back to its painted picture |
| 5 | **Match** on a kept row (a screen or lights) | That part is matched all the same |
| 6 | **Undo** | The parts are as they were before that last match |
| 7 | **Lock** on one matched row, then **Match Materials** | The row says "Locked: ..." and has only **Unlock**. Parts that have a game material keep it; the message offers **Replace All** |
| 8 | Tick **Replace All**, then **Match Materials** | Every part with a game material is matched again except the locked one |
| 9 | **Match Materials** again, then **Stop** | "Stopping once ... is done", then "Stopped", that part kept |
| 10 | With the game running, **Compare in Shadow Box**, **With and without its game materials** | **Look:** the matched one beside the original: which looks better in the game? |
| 11 | **Edit** on a matched row | Within about 20 seconds that part's material opens in EDGEmat, beside the 3D view |
| 12 | In EDGEmat, click the first layer and pick another color; look at the model; then **Ctrl+S** | The part on the model takes the color within a few seconds, before the save. After the save (up to half a minute) its row says "(edited)" |
| 13 | Pick a third color, then close EDGEmat's tab and choose **Don't Save** | The part takes the third color, then goes back to the color you saved |

| Run of part B by script | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb, a copy of Neon vending Box2; Match Materials not run again. **Steps 11 (about 9 s) and 12 as expected. Step 13 failed, 4 saves of 4:** the first color picked after a save did not show on the model; the next one did. **Why:** EDGEmat tells of a change before VS Code marks its tab as changed, so EDGEfab took it for nothing to draw. **Mended the same night** (`partEdits.ts` draws when the tab is marked too, and again after a save is taken if something changed meanwhile). Seen by Claude in a test window: the first color after each of 3 saves within 1.0 s, and a color picked while a save was being taken ends the same in EDGEmat and on the model. To run again. Also mended: a row's small picture was mostly white where a part fills little of its texture (now the part of the texture it uses), and a 3D view button pressed while the prop is being drawn did nothing (now it says so) |
| 2 | 2026-12-28 | `1544f2f`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4 | EDGEweb by script. **Step 13 as expected:** the first color after a save on the model in 0.6 to 1.4 s, 7 of 7, and Don't Save puts it back at once. The rows' small pictures too, 5 of 5. **Found, 3 of 3:** a color picked 0.1 to 0.3 s after Ctrl+S shows for about 4 s, then EDGEmat and the model both go back to the saved one, with no unsaved mark. **Why:** EDGEmat's save writes the setup, waits for REDbridge, then takes whatever the editor holds by then as saved, and its watch on the file puts the older one back. EDGEmat's code: asked as EDGEmat #35. **Seen once, of 2:** right after a tab opened, the Desk's Search opened no box on the first press |
| 3 | 2026-12-28 | `7fa938f`, EDGEmat main `5d1f452`, REDcode `f75fabf` | EDGEweb by script. **Step 13 passes in full.** A color picked 0.11 to 0.30 s after Ctrl+S stays in EDGEmat and on the model, 6 of 6; the tab has its unsaved mark, closing it asks, and Don't Save puts the saved color back, 5 of 5. The file keeps the saved color each time. **Found, 5 of 5:** the model alone goes back to the saved color for 0.4 to 0.9 s, 8 to 10 s after the save. **Why:** once a save was taken, EDGEfab put every part's saved material on the model, then drew the unsaved edits again. Mended the same night: a part with edits not saved yet is left as it shows. Seen in run 4 |
| 4 | 2026-12-29 | `383d8a3`, EDGEmat core `50ae983`, EDGEmat extension main `08f2a1e`, REDcode `01402c9`, REDbridge 0.25.0, EDGEkit 1.143.4 | EDGEweb by script. **The flash is gone:** in 4 rounds, pictures every 0.27 s for 16 s after Ctrl+S, the model never went back to the saved color. EDGEmat's page keeps its place after a save, 5 of 5 |
| 5 | 2026-12-29 | EDGEweb's run in the game | **Step 10 works:** the matched machine beside the one as made, from the front and back, lit and dark (GM1's part C, run 2, has what the pictures show). Which looks better is the owner's to say, on EDGEweb's Overnight Results page |
| 6 | 2026-12-30 | `bd08732`, EDGEmat `e1e5afa`, REDcode `3fc4c0a`, EDGEkit | EDGEweb by script. **Step 13's scroll as expected:** Edit opened in 13.7 s; EDGEmat's color list and page kept their place after a pick, two saves and Ctrl+Z. The color picked right after a save, and Don't Save, not run again (5 of 5 on 2026-12-28) |
| 7 | 2026-12-30 | The owner, on EDGEweb's Overnight Results page, from run 5's pictures | **Step 10 passes, and the test with it.** "Does the vending machine with the game's materials (yellow label) look as good as, or better than, the one as made (blue label)?": **"Yes"**. The page asked it for GM1's part C, whose question is this one, on the same pictures |

**What the owner found, 2026-12-25 (part B under way, `985c11d`):** the vending machine's matched top is close from a distance, but warmer than the original and bumpy where the original is smooth. **The owner's rule for a match:** "the texture of the surface is most important, so if it's flat it stays flat and if no matching color is found then the color is easier to create and make a new material from rather than picking a bumpy surface that is close in color. Both need to be exact as the goal, but in some cases close-enough is good enough." Measured the same day on a scratch copy (tilt: how far the drawn normal map leans, where the original is flat):

| The body | Color | Color's distance (OKLab) | Tilt, median / 99% |
|---|---|---|---|
| Original | `#31363b`, cool | | 0.72° / 1.33° |
| Matched today (enameled, its own bumps at full strength, the closest preset) | `#363434`, warm | 0.014 | 1.15° / 2.93° |
| Trial: the same surface with its bumps preset at 0 and the exact color made new | `#31363a` | 0.002 | 0.71° / 1.71° |
| Matched with EDGEmat #31 (its main `c54493d`), the same evening | `#31363a` | 0.002 | 0.71° / 1.71° |

Three causes, all in EDGEmat's Match a picture: a surface's bumps are never matched; a preset 0.014 away counts as close (its limit is 0.03); a part that reads as one region is never compared with its picture, so no other surface is tried. Asked as [EDGEmat #31](https://github.com/Edgemodders/EDGEmat/issues/31). EDGEfab's half is built: it passes the part's own normal map, and keeps a match's bumps preset so the match is built again the same (`matchBuild.ts`; older EDGEmat cores ignore both; `match-check.mjs` passes). **Built by EDGEmat the same evening** (`c54493d`, not released) and checked on a scratch copy: body and back in enameled metal with no bumps, base in tempered steel, each in its own new blue-grey, the top smooth and cool beside the original in Blender; the three parts in 31 s. `match-check.mjs`, `partmaterials-check.mjs`, `partedit-check.mjs` and `matchlive-check.mjs` pass with it. **The owner matched the machine again the same evening: "The top looked great!"** Step 3's Look passes for the top. Step 10, in the game, is still to run.

## GM7: Edit a part's material

The owner, 2026-12-24: "We need a way to open the matched material shown in "Match Materials" tab in EDGEmat for further editing." **Edit** on a matched part's row in the 3D view (and the pencil on the part's Desk row, **Edit in EDGEmat**) opens the part's material in EDGEmat's setup editor. Core `editPart.ts` and `editedFiles.ts`, `src/partEdits.ts`, MCP `fab_material` `layers` and `edit`. It works with EDGEmat as it is.

| What | How it is |
|---|---|
| Where it is edited | A small project of the part's own in EDGEfab's data folder (`editing\`), gone when the tab closes |
| Before a save | The model shows the edits as they are made |
| A save (Ctrl+S) | Taken back to the Desk: the part's files are kept in `source\raw\<name>\edited_materials\`, since no choices build an edited material again. Add to Project, Add to Library, the Shadow Box and Rename carry it |
| Closing without a save | The model goes back to what was saved |
| No Edit | A part on its own picture (match it first), and one of the game's materials used as it is |
| Refused | A locked part; Rename and Delete while a part is open in EDGEmat |
| Match Materials after | An edited part is kept, as any with a game material. Replace All matches it again; Undo Match Materials brings the edits back |

The rest of the owner's ask (one selection shared by Match Materials, Submeshes and the model, the checkbox that reacts only to itself, Select All and De-select All) is REDcode's 3D view: [REDcode #64](https://github.com/Edgemodders/REDcode/issues/64).

**Part A, offline (Claude):** `npm run build:edgemat` then `node scripts/partedit-check.mjs` in `extensions/edgefab` (33 checks, about a minute; needs REDbridge and the game's files, not the game running).

| Run | Date | Build | Result |
|---|---|---|---|
| A surface made from a picture | 2027-01-01 | main, EDGEmat's core from its checkout (`babc7c9`) | **Pass, 33 of 33** (five of them new). EDGEmat can now make a surface from a picture, with three textures of its own; an edit kept the surface and would have left its textures behind, so the game would have had nothing to draw. They are kept with the edit now, and go into a project and the Library's copy. `match-check`, `painted-check` and `keep-painted-check` pass on the same EDGEmat build (before this change) |
| The small picture after an edit | 2026-12-25 | main with the fix | **Pass, 28 of 28** (two of them new). The owner found that a row lost its small picture when its material was saved in EDGEmat. It is now made from what the part wears (core `partPictures.ts`), so it follows an edit, a decal swapped and a material chosen by hand, and is there after a window reload (seen in a test window) |
| 1 | 2026-12-24 | main with GM7, EDGEmat's core from its checkout | **Pass, 28 of 28.** The earlier checks on the same build: `partmaterials-check.mjs`, `match-check.mjs`, `matchlive-check.mjs`, `annotations-check.mjs`, `rename-check.mjs` and the smoke test all passed; `keep-check.mjs` too on a copy with no game materials (it expects every part on its own texture: with three parts matched, its three checks of that say so). `fab_material` `layers` and `edit` through the MCP server on a copy of the vending machine: the base read, made dark blue and rougher, and refused on a part with its own picture |
| In VS Code, by Claude | 2026-12-24 | the same, REDcode's checkout with #63, a copy of the owner's vending machine | **As expected:** Edit opened body beside the 3D view in 12 to 18 s; a red picked there showed on the model unsaved; Ctrl+S taken after about 25 s, the row "enameled, red (edited)"; a tab restored by a window reload still saved back; closed without saving, the model went back to the saved green and the editing folder went; the Desk row's pencil; Rename refused with the part named. Found by it and fixed: a one-layer material opened without its map, since its mask is a game file. Noticed: a prop's 3D view isn't reopened by a window reload |
| The selection (REDcode #64, its main `6db4eb0`), by Claude | 2026-12-24 | main `ec84eeb` | **As expected:** a Match Materials row, a Submeshes row and a real click on the model each select all three; the checkbox hides its part and leaves the selection; Select All and De-select All; the selection stays while EDGEmat is open. Its own steps are REDcode's (RC53, MS-12 to MS-16) |
| The selection again (REDcode `948abb8`), by Claude | 2026-12-24 | main with the fix below | **As expected:** the selected part outlined along its own edges, fainter where other parts hide it; Submeshes names the parts `front`, `body`, `back`; Edit selects its row. Found and fixed in EDGEfab: with the material's tab in the 3D view's own pane (a tab restored with the window), Edit brought it over the model; it goes beside it now |

**Part B, in VS Code (the owner):** steps 11 to 13 of [GM6](#gm6-match-materials).

## Connect an Assistant

**Connect an Assistant (MCP)...** has a row for each assistant found on the PC, as every EDGE tool's will (the owner, 2026-12-26: "Yes, build it so, in EDGEfx first as the pattern, then the others"; the five apps, the owner's yes of 2026-12-27). Core of it: `src/connect.ts`, EDGEfx's file (`e7bebd5`) with the names changed; the list is in `src/mcp.ts`.

| What | How it is |
|---|---|
| Rows | A Connect row for each one found, its state beside it: Claude Code and Codex (through their own commands), Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode (an entry in the app's own settings file). A Copy row for each; Copy a JSON entry; Reveal the server file |
| An app's settings file | Written only when its Connect row is picked. A copy is kept beside it first (`<file>.<date and time>.edgefab-backup`) and every other entry stays. One that isn't plain JSON, or can't be written, is left as it was, with **Copy the Entry** |
| The EDGE plugin has EDGEfab already | Claude Code's row says so and picking it changes nothing |
| Connected twice, by the plugin and by an entry of its own | It says so, changes nothing, and offers **Copy the Remove Command** |
| `claude` or `codex` not on the PATH | Found where their installers put them, and run from there |
| Keys | None is written, copied, shown or logged: the server reads REDcode's Keys, and the message says so. What the modder put in EDGEfab's entry themselves (`env`) stays when an app is connected again (EDGEfab's own addition to the pattern) |
| The server file | Put in place only by a pick that uses it, so looking at the list from a development build leaves the assistant's EDGEfab alone |

**Part A, offline (Claude):** `node scripts/connect-check.mjs` in `extensions/edgefab` (12 tests, 2 seconds). It uses a scratch home folder and stand-in `claude` and `codex` commands. **Never pick a Connect row in a test on the real settings.** With a scratch home folder, never pick **Connect Codex**, nor **Connect Claude Code** unless its row names the plugin: they run the real commands, which write the real settings.

**Part B, in VS Code (EDGEweb's script), with `EDGEFAB_CONNECT_HOME` on a scratch home folder:**

| Step | Do | Should see |
|---|---|---|
| 1 | A home with an empty `.claude.json` and a `.codex` folder; open the list | Both Connect rows, no state beside them (or "its claude command is not on the PATH"); a copy row each; the JSON entry and the server file last |
| 2 | An `edgefab` entry in its `.claude.json`; open the list | Claude Code's row says "connected" |
| 3 | The EDGE plugin installed and enabled there too | It says "connected twice", with no copy row for Claude Code; picking it changes nothing and offers Copy the Remove Command. The message names EDGEfab once at its start |
| 4 | Take the entry out of `.claude.json` | It says "connected by the EDGE plugin (plugin:edge:edgefab)"; picking it says so and changes nothing |
| 5 | Add `AppData\Roaming\Claude\claude_desktop_config.json` with another server and a setting in it, `.gemini\settings.json`, an empty `.cursor`, `.codeium\windsurf\mcp_config.json` with an old `edgefab` entry, and `.config\opencode\opencode.jsonc` with a comment and an empty `mcp`; open the list | Five more Connect rows, each naming its file under the scratch home after what it does ("Close Claude Desktop first. Adds EDGEfab to its settings file, after a copy. Nothing else changes."; Cursor's "Makes mcp.json with EDGEfab's entry in it."); Windsurf's says "connected"; a "Copy the ... entry" row for each |
| 6 | **Connect Claude Desktop**, then **Connect Cursor**, then **Connect Windsurf** | Each says where its entry went; Claude Desktop's and Windsurf's name the copy kept. In the files: EDGEfab's entry, everything else as it was, no key. Cursor's `mcp.json` is new, with no copy |
| 7 | **Connect OpenCode** | It says the file is not plain JSON and was left as it is, and offers **Copy the Entry**. The file is as it was, with no copy or temporary file beside it |

**Part C, by the owner (EF21), on their own PC**, since these steps write real settings. The F5 window (**Run EDGEfab with EDGEmat's and REDcode's builds**); no game. A pick puts this build's server in place of the installed EDGEfab's; the installed one puts its own back at its next start.

| Step | Do | Should see |
|---|---|---|
| 1 | EDGEfab's side bar, **...** on the Desk, **Connect an Assistant (MCP)...** | A Connect row for each of your assistants. Claude Code says it is connected by the EDGE plugin; leave it |
| 2 | Quit Claude Desktop from its icon by the clock, then **Connect Claude Desktop** | It says where the entry went and names the copy of the file it kept |
| 3 | Start Claude Desktop again and ask it "What is on my EDGEfab Desk?" | **Look:** does it list your props? |
| 4 | Any other one you use (Codex, Gemini CLI, Cursor, Windsurf, OpenCode): its **Connect** row, then the same question in a new session there | **Skipped, not tried** (2026-12-30): the owner has none of them. Their entries were only checked offline and on a scratch home (parts A and B) |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2026-12-26 | `b90ce1d`, Claude Code and Codex only | **Pass, 4 of 4.** Seen by Claude in a test window on a scratch home: "connected twice" on Claude Code's row, Codex's rows, the JSON entry and the server file last |
| 2, part A | 2026-12-27 | The five apps | **Pass, 10 of 10.** Seen by Claude in a test window on a scratch home: all seven rows; Claude Desktop and Windsurf connected, each file's other entries kept and a copy beside it; OpenCode's file with a comment left as it was, said so |
| 3, part B | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb by script on a scratch home: **all 7 as expected** (Copy the Remove Command offered, not pressed). **Found:** Cursor's row promised a copy of a file that isn't there yet |
| 4, part A | 2026-12-28 | main after it | **Pass, 11 of 11, 1 skipped** (a settings file that is a link: Windows makes no links here). EDGEfx's file at `416aac4` taken: Claude Desktop's package folder, close it first, a link written where it points, an empty servers entry left alone. The rows say in short words what will happen, and Cursor's that its file is made. Part B's steps 5 and 6 to see again |
| 5, part B | 2026-12-28 | `1544f2f`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4 | EDGEweb by script on a scratch home: **steps 5 and 6 as expected** with the new words (Claude Desktop, Cursor, Windsurf) |

## GM8d: Keep as Painted

The owner, 2027-01-01 ("Go with your recommendations on all"): one thing on a part, such as a paper notice, keeps its painted look while the part round it wears a game material. Core `keepSpot.ts` (finds what was clicked, in every size it may be meant) and `keepPainted.ts` (keeps it, gives it back); **Keep as Painted** on a part clicked in REDcode's 3D view; **Painted On** lists what is kept; MCP `fab_material` `keep` and `unkeep`. What is kept goes the way of a drawing of GM8: the part's own picture as a decal.

### Part A: offline

`npm run build:edgemat`, then `node scripts/keep-painted-check.mjs` in `extensions/edgefab` (about a minute; REDbridge and the game's files, not the game running). A crate in green paint with a paper notice and a small tin plate on its front. The notice lies over a seam of the texture, one half of it turned on its side there.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2027-01-01 | main with GM8d, EDGEmat's core from its checkout | **Pass, 22 of 22**: the notice found whole over the seam (97% of it, 2% past it), told as 23 by 33 cm (24 by 32 painted); shown at once on a matched part; Bigger and Smaller; kept through a second match, a rename and into a project; given back. `painted-check`, `swap-decal-check`, `matchlive-check`, `partedit-check`, `weather-over-check`, `wiki-check` and `annotations-check` pass on it. Tried on two real Tripo models' textures: a no smoking sign, a window, a shutter, a roof and a keypad come out whole at the first click or after one Bigger or Smaller; over graffiti it takes a part of the panel first |
| 2 | 2027-01-01 | main with part B's findings mended | **Pass, 28 of 28**: also each thing's own gloss and metal (dull paper, shiny tin) in the 3D view's two drawings and in the decal's material in a project; Bigger and Smaller name only sizes that look different; a kept thing made larger or smaller later from its own place. `painted-check`, `swap-decal-check`, `matchlive-check` and `partedit-check` pass on it |
| 3 | 2027-01-01 | main with part C's finding mended | **Pass, 29 of 29**: also the decal's picture, which goes on past the edge of a piece of the texture. The same four checks pass on it |

### Part B: in VS Code

EDGEfab, EDGEmat and REDcode from main (F5, **Run EDGEfab with EDGEmat's and REDcode's builds**). A scratch Desk with a copy of a Tripo prop in parts (the vending machine or the building). No game, no key.

| # | Do | Should see |
|---|---|---|
| 1 | Open the prop in 3D from the Desk and press **Match** on the row of a large part | The part wears a game material |
| 2 | Click something small painted on that part that the match covered (a keypad, a window, a notice), and choose **Keep as Painted** | A message: "kept on ... as painted, ... × ... cm." with **Bigger**, **Smaller** and **Undo**. Its painted look is back in the 3D view, the material round it as before |
| 3 | Press **Bigger**, then **Smaller** | What is kept grows, then is as it was. Each takes a few seconds. A button is missing when there is no other size that way |
| 4 | Keep a second thing the same way, close its message, then press **Painted On** on the part's row | Both are listed as **Kept as Painted**, each with its size |
| 5 | Pick one of them | A short list: **Bigger** and **Smaller** where there are such sizes, and **Give Back**. Bigger and Smaller change it and ask again; **Give Back** puts it under the game material, and the other stays |
| 6 | Press **Own Picture**, then **Match** on the part's row | The other one is still kept |

### Part C: in the game

| # | Do | Should see |
|---|---|---|
| 1 | With something kept on a matched part, **View in Shadow Box** | **Look:** does it lie flat on the part, in its painted colors, with no pale edge or flicker? |

### Runs of parts B and C

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2027-01-01 | EDGEfab `d3f6ab0`, EDGEmat `556e681`, REDcode `c44dfc9`; EDGEweb by script, the street vending machine on a scratch Desk | **Part B pass, all 6 steps.** The front matched in 48 s; a water bottle kept in 7 s (15 by 21 cm), a tray (52 by 14 cm, Bigger 54 by 16), 3.7 s each; given back in 2.5 s; the tray kept through Own Picture and Match. Three findings, none a fail, all mended the same day: **Bigger** on the bottle changed nothing (a size that looks the same is passed over now, and the button left out when there is no other); the message goes away by itself and took Bigger and Smaller with it (**Painted On** has them too); the kept bottle was paler and flatter than its picture (only its color was carried: its gloss and metal go along now, in the 3D view and in the game's decal). Steps 2, 3, 4 and 5 to see again on the mended build |
| 2 | 2027-01-01 | EDGEfab `7d1e75e`, EDGEmat `556e681`, REDcode `9081db6`; EDGEweb by script | **Part B steps 2 to 5 pass**, the findings mended: the bottle has its own dark blue, gloss and highlights, and can't be told from its own picture, after a reload too; no Bigger where there is none; a second bottle 20 by 21 cm, Smaller 13 by 14 in about 4 s and back; Painted On's short list changes a kept thing and asks again, Give Back takes 3 s. Step 6 passed in run 1 |

| 1, part C | 2027-01-01 | EDGEfab `7d1e75e`, EDGEmat `556e681`, REDcode `9081db6`, REDnode 0.107.4, game 2.51; EDGEweb in the Shadow Box | **Pass.** The tray and the bottle lie flat from the front, from 55 and 110 degrees and at 0.7 m, with no flicker through a turn in steps of 6 degrees; in their painted colors, the bottle darker in the black box, where a glossy thing has nothing to mirror, and blue again under a strong lamp; no pale edge; the bottle's shine stops at its outline. Shown after 2 min 25 s the first time. **Found:** from under a metre, thin dark and red lines at the joins of the texture's pieces inside the tray. **Cause, measured on two models:** the masks give about one in seven of the outermost pixels of a piece to nothing, so the red under it came through, and a Tripo picture is black from 8 pixels off a piece, which the game's smaller copies mix in. Mended: each such place goes with the nearest one that has it, in what is matched and worn and in what is drawn over it |

## GM8: What's painted on a part

The owner, 2026-12-25: rust, mold and graffiti are baked into a model's flat textures; tell them from the material under them, match that by itself, and put each back as the game would. Core `paintSort.ts` (the sorting), `paintedOn.ts` (what is kept with the item), `drawings.ts` (the decals); Match Materials uses them; **Painted On** on a part; MCP `fab_material` `painted`.

| What | How it is |
|---|---|
| What is told apart | The main surface, other paints, rust, grime, mold, chipped paint, drawings. A shadow or light painted in counts as the paint under it |
| How | By color as light falls on it (hue and strength whatever the light), by how sharp and how ragged its edge is, and by its share. No AI service |
| Where it is kept | `source\raw\<name>\painted_on\`: a record per part and its masks. A match keeps the masks it was built from in `game_materials\masks\` |
| The match | The main surface from its own pixels; wear as layers cut by their masks; drawings left out, then laid over as a decal |
| A part that varies like a picture | Matched when one plain surface is under wear or drawings; kept when it is many colors all over (a screen, a sign, goods behind glass) |
| In a project | The drawing is a submesh of its own per level of detail, on `mesh_decal.mt`, 2 mm off the surface, in every look |
| Swapped for a game decal | Core `drawnDecals.ts` (the game's own: read once, about 20 s, a minute in VS Code, then kept in EDGEfab's data folder), `drawnSpots.ts` (where each drawing lies on the model), `decalSwap.ts`. A world decal is made into one for a mesh by EDGEmat's `meshDecal` (a stencil too, its #33); a mesh decal is worn as it is |
| A clean object, weathered after (GM8c) | **Clean** at Generate asks for no rust, dirt, stickers or lettering (core `picture.ts`, `tripo.ts`); the picture remembers it. Weathering on a matched part goes on top of its game material: core `weatherOver.ts` puts the part's own masks and normal map under the weathering's |

**Part A, offline (Claude):** `npm run build:edgemat` then `node scripts/painted-check.mjs` in `extensions/edgefab` (42 checks, about a minute and a half; needs REDbridge and the game's files, not the game running; `--sort` for the sorting's own, without them). For the swap: `node scripts/swap-decal-check.mjs` (26 checks, about a minute). For a clean object: `node scripts/pictures-check.mjs` (28 checks, no AI service called) and `node scripts/weather-over-check.mjs` (14 checks).

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-25 | main with GM8, EDGEmat's core from its checkout (`3136f52`, its #32) | **Pass, 20 of 20**; `match-check`, `partmaterials-check`, `partedit-check`, `matchlive-check`, `decal-check`, `wiki-check` and `annotations-check` pass on it |
| Real textures | 2026-12-25 | the same, scratch copies | **The vending machine's body with rust and pink lettering painted in by script:** before GM8 one brownish steel (new `#3a3638`) with both lost; now the clean body's own match (`enameled_hq_01_30`, flat, new `#31363a`), `rust_thick_rough_01_300` where the rust was, and the lettering over it. In a project: the decal's submesh at all 3 levels of detail. **A building made in Tripo (27 parts, its walls 76% of it):** plaster in one painted concrete, grime and rust as layers where they were, its signs, screens and leaflets kept sharp as a decal, 30 s. Limits seen: of a small no smoking sign only the red is kept, not its white card; the walls' pale streaks are lost |
| The other checks | 2026-12-25 | `8c05de4`, EDGEmat's core from its checkout (`d6f9f70`) | `keep-check` (19 of 19, on the vending machine with and without game materials), `rename-check --add`, `look-add-check`, `match-check` and `matchlive-check` pass. `keep-check` first failed 3 lines on the prop with game materials: it expected every part on its own picture's material, so the check now knows a part's chosen game material. The Kowloon building's yellow sign, matched when asked for: its black lettering `#151e27` (`#403c35` before EDGEmat's `d6f9f70`; the picture's `#131b24`) |
| Swapping a drawing for a game decal | 2026-12-25 | main with the swap, EDGEmat's core from its checkout (its #33) | **Pass, 24 of 24**: the same lettering on six sides of a crate found as one drawing, a game decal put on all six at its size, seen in the 3D view and in a project (3 levels of detail, 2 mm off), kept by a match, left out, put back, refused on a locked part, carried by Rename. The other checks this touches pass on the same build (painted, match, matchlive, partedit, partmaterials, look-add, decal, weather, recipe, parts, annotations). Found and fixed: decals dropped by chance while the game's were read (323 to 330 of 331), and a glowing twin offered in place of the plain one |
| The Drawings tab, by Claude | 2026-12-25 | the same, REDcode's checkout, a copy of the Kowloon building | **As expected:** the part's 5 drawings at once, the game's after about a minute (kept from then on); a decal clicked, Larger, Leave Out, Own Picture and a search each did what it says, the row's small picture following; 5 to 10 s a change on this large model |
| A clean object, weathered after | 2026-12-25 | main with GM8c, EDGEmat's core from its checkout | **Pass**: `pictures-check` 28 of 28 (the words sent, not what the AI services make of them), `weather-over-check` 14 of 14 (a matched part in a project keeps all its layers, masks and normal map under the rust). The other checks this touches pass on the same build (weather, look-add, gameprop, decal, recipe, painted, shadowbox, annotations). **In a test window, by Claude:** Harbour rust on the matched walls of a copy of the building: the concrete and its seams kept, rust on the edges and running down from the roof and windows. Found and fixed: its message had a warning's icon, and the look's tab the prop's own name |
| Windows, signs and wear, the first mending | 2026-12-28 | main after `ea2165b`, EDGEmat's core from its checkout (`9ec1c08`) | **Not enough: see Part B's run 3.** The checks passed, 27 of 27 (new: a window that fades into the wall, a sign's plate, streaks that thin out, a part sorted by an older EDGEfab sorted again on its next match). From step 2's before and after pictures: a window was cut where its painted frame got dirty, the no smoking sign lost its white card, and rust ended in a hard edge, since the game cuts a layer's mask at half. Drawings now take in their faded edge and a sign's plate, and wear is scattered into specks that thin out. This row first said the windows were whole and the rust thinned out; the pictures of the other sides showed otherwise. **Limits:** some faint streaks are still less than painted, and a sign board matched on purpose (**base_front**; Match Materials keeps it) loses its white letters. `match` (25), `partedit` (28), `swap-decal` (26), `weather-over` (14), `pictures` (28), `matchlive` (15), `viewquery` (51), `keep-check` and `annotations` pass on the same build |
| Windows, signs and wear, the second mending | 2026-12-28 | main after `1544f2f`, EDGEmat's core from its checkout (`9ec1c08`) | **Pass, 31 of 31** (new: a pane in a wall with its frame, a dark floor as a paint of its own, a soft shadow left alone, such a wall still matched and a camouflage still not, the rust's layer cut by a grain). **Why it came out torn:** the panes and floors are dark, so they were sorted as grime; and EDGEmat gives wear a plain microblend, which cuts any soft mask to a smooth, hard line, while its preview is too coarse for the specks. **Now:** something dark, solid and ending at once is a drawing with its frame when small, a second paint when large; wear keeps a soft mask and wears the game's `stone_quartz_01` microblend, which breaks its edge up. **Seen by Claude on a copy of the building, all four sides:** every window whole with its frame, the no smoking sign whole, the rust broken up at its edges. **Not right yet:** the walls came out in `concrete new dirty`, blotchier than the painted ones, on the last build and in `concrete smooth old`, close to them, on one just before; EDGEmat ranks the first far ahead (asked as EDGEmat #36). The palest rust is still less than painted, and a sign board matched on purpose (**base_front**; Match Materials keeps it) loses its white letters. `match` 25, `partmaterials` 46, `partedit` 28, `swap-decal` 26, `weather-over` 14, `pictures` 28, `matchlive` 15 and `keep-check` 19 pass on the same build |
| The walls' own paints, the third mending | 2026-12-29 | main after `7fa938f`, EDGEmat's core from its checkout (`50ae983`) | **Pass, 39 of 39** (new: a wall in several paints, each its own and fading into the next; a curtain and plain plaster kept whole; a paler square cut from the middle of a wall goes with its wall; light and shade on one thing, two paints no one could tell apart, and a small part of a prop stay one paint; a rack of magazines kept as its picture). **Why it was one grey-brown:** the most common color became the whole surface. **Now** a part that is a fifth of the prop or more may have up to three main paints, each matched in its own color; what is small and none of them stays as painted, whole. A place's paint is asked of the lighter half of what is round it on the model (a stain only darkens; a texture's pieces lie by strangers), so a paint stops at the building's corner. **Seen by Claude on a copy of the building, from six sides:** the rust side pale green from corner to corner with its rust thinning out, the other walls their olive, the windows, shutters, washing, signs, screen and magazines whole. **Limits:** the pink curtain on the left comes out brown (it is a part of its own, and its plain back is most of its texture: **Own Picture** puts it back); the walls' fine mottling and the rust's soft brown run-off are less than painted; two paints that are both not the main one meet in a line. `match` 25, `partmaterials` 46, `partedit` 28, `swap-decal` 26, `keep-check` 19, `rename-check` 32, `recipe` 29, `weather` 33, `matchlive` 15, `parts` 9, `weather-over`, `viewquery`, `pictures` and `annotations` pass on the same build |
| A clean object in small pieces | 2026-12-29 | main after `6019f24`, EDGEmat's core from its checkout (`d4522ca`) | **Pass, 41 of 41** (new: another plain color is a paint of the same surface; pieces too thin to be sorted stay as painted); `match`, `matchlive`, `partmaterials`, `partedit`, `swap-decal`, `weather-over`, `shadowbox`, `pictures` and `annotations` pass too. **Why there were red shards** (EDGEweb's step 10 the same day, a red vending machine made Clean): Tripo cuts a texture into hundreds of pieces, many thinner than a pixel of the mask EDGEfab sorted by. Those, and colors under 0.6% of the part, were in no layer, so the main surface showed on them. **Now** every piece the model has is looked at in its own color and stays as painted unless it looks like the main surface. **Why its colors were called drawings:** each small piece in another color was taken for a thing on the surface. **Now** whole pieces in one plain color, 4% of the part or more together, are a second paint, made of the main surface in that color (the panels had come out as a plastic sheet). Seen by Claude in an offline render of a copy of that machine, beside its painted original: the keypad, card slot, coin slot and feet whole. **Limit seen:** a red line a few millimetres high at the keypad's top left. The Kowloon building's walls sort as before |
| The edges of the pieces | 2026-12-29 | main after `c8da067`, EDGEmat's core from its checkout (`d4522ca`) | **Pass, 42 of 42** (new: a red piece's thin tail beside a dark piece stays red; it fails on `c8da067`); `match`, `matchlive`, `partmaterials`, `partedit`, `swap-decal`, `weather-over`, `shadowbox`, `pictures` and `annotations` pass too. **Why there was a black wedge** (EDGEweb's second run of step 10): on the machine's side a red piece of the texture ends in a tail two pixels wide, with a dark piece from elsewhere on the model right beside it. Colors were smoothed and masks run past their edges without asking which piece a pixel belongs to, so the dark paint lay on the tail. **Now** a pixel at the edge of its piece, or in no layer, is the paint its own color says when that is clear, and as it is painted when it is none of them; a mask runs out over its own piece first. By triangle, the area showing a color far from the painted one went from 971 to about 600 cm² on the machine's red part (of 110,518) and fell or stayed on nearly every part of the neon machine and the building. Rendered whole offline, front, back and side: the wedge and the red line over the keys are gone and the dark seam is back. An earlier try had pale scuffs on the front right panel, between its two reds; mended before the commit. Not seen in VS Code or the game |

**Part B, in VS Code and the game (the owner):** open the folder `extensions/edgefab` in VS Code and run **Run EDGEfab with EDGEmat's and REDcode's builds** (F5). Use a prop with rust, dirt, lettering or signs painted on it, such as the Kowloon building already on the owner's Desk.

| Step | Do | Should see |
|---|---|---|
| 1 | On the Desk, click the building to open it in 3D and press **Match** on the row of its largest part, **body** (about half a minute; **Match Materials** does every part, a few minutes) | The row ends with what was painted on it, such as "Painted on it: Drawing 9%, Grime 8%, Rust 3%". On the model the walls are one even material, the rust and grime are where they were, and the television and leaflets are still sharp |
| 2 | On **body**'s row press **Own Picture**, then **Match** (about 40 s; a matched row has no Match button), then **Before** and **After** | **Look:** do the walls look like the same walls, made of a real material? Every window has its frame and dark panes, the no smoking sign is whole, and the rust breaks up at its edges |
| 3 | Press **Painted On** on such a row, pick one thing, call it something else (**Drawing** to **Part of the main surface**), then **Match It Again** | Only that part is matched again, and that thing is gone from it |
| 4 | **Painted On** again, put it back as it was found, **Match It Again** | It is back |
| 5 | With the game running, **View in Shadow Box**, and turn the prop round | The first time can take several minutes. **Look:** do the drawings lie flat on the walls, without flicker or a pale edge, near and far? |
| 6 | **Painted On** on the yellow sign (**base_front**; press **Match** on its row first), then **Swap for Game Decals...** | The **Drawings** tab opens beside the model with each drawing on the part; the game's own fill in below (about a minute, the first time only) |
| 7 | Click a drawing, then one of the game's; try **Larger**, **Leave Out**, **Own Picture**, and a word in the search box | The model shows each change after a few seconds |
| 8 | With a game decal in place, **View in Shadow Box** again | **Look:** does the game's decal show in its right colors, flat on the sign? |
| 9 | On the Desk, **Generate from Words**, describe something that is often worn, such as `an old street vending machine`, then pick **Clean** (the picture costs a few cents of OpenAI credit) | The picture shows it new. **Look:** is it free of rust, dirt, stickers and lettering? |
| 10 | **Generate 3D Model** (Tripo credits; it says how many first), then open it in 3D and press **Match Materials** | Its parts get plain game materials, with little or nothing painted on them |
| 11 | Right-click it on the Desk, **Weather a Part...**, its largest part, **Harbour rust**, **Keep its game material**, then **Open in 3D** | The same material with rust on its edges and streaks running down, in a tab named by the prop and the look |
| 12 | **View in Shadow Box** and pick the weathered look | **Look:** does the rust look like part of the metal, with its seams and bolts still there? |

| Run of part B | Date | Result |
|---|---|---|
| 1 | 2026-12-25 | **Partly run** (the owner, on the Kowloon building, 4 m tall): step 1 passes. Step 2 noted: the concrete "looks flat and blurry in the REDcode viewer". Found the same evening: the concrete does have its bumps and is laid at the building's scale, but the 3D view's picture of it is 1024 pixels for the whole wall, 8.8 mm each (the painted picture has 4.4 mm). EDGEmat #34 asked for a sharper one, and EDGEmat pointed out the real cause. **Fixed the same night:** EDGEmat also makes a live material, a shader that is sharp at any size, which EDGEfab showed during a match and then replaced with the 1024 picture. It is now kept with the prop, with the painted drawings and swapped decals laid into it. Seen by Claude on a copy of the building in a test window: the concrete's grain, the window's edges and the sign's lettering are sharp, after a reload too. A prop matched before is drawn once more by itself when its 3D view opens (about a minute for the building). Step 2 is to be looked at again |
| 2 | 2026-12-28 | EDGEweb by script, on a copy of the building, `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1: the first opening, **steps 3, 4, 6, 7 and 11 as expected**. 5, 8, 9, 10 and 12 not run (the game, or AI credits). Step 2's pictures on the owner's results page, made before the first mending in Part A |
| 3 | 2026-12-28 | EDGEweb by script, on a copy of the building, `1544f2f`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4: **step 2 only in part.** The no smoking sign is whole. A side window is not (concrete in its panes, its frame gone), rust and grime end in hard, smooth edges, and the walls are another, darker and grainier concrete than before. The same twice. Mended the same day (Part A's second mending), to run again. The owner's Look, given on Overnight Results on the pictures from before `269952b`: "Do the walls look like the same walls, made of a real material?" **"Yes"**. Step 2 stays open until the owner has seen the pictures of `269952b` |
| 4 | 2026-12-28 | EDGEweb by script, on a copy of the building, `7fa938f`, EDGEmat main `50c7b03`: **step 2 not as expected**, the same in two full passes (366 s, 17 of 27 parts matched, 10 kept as pictures). Real material, yes; the same walls, no, on the front and the rust side: the pale green paint gone and the whole wall one grey-brown, the rust in place but with hard, grainy edges and without its paler streaks; a curtain and a pale counter half concrete, a paper notice gone. The no smoking sign, the TV, the leaflets and the yellow sign whole; the open corner and the back as expected. Mended 2026-12-29 (Part A, "The walls' own paints"): to run again after **Own Picture**, then **Match** |
| 5 | 2026-12-29 | EDGEweb by script, on two copies of the building, `383d8a3` (EDGEmat core `50ae983`), REDcode `01402c9`, REDbridge 0.25.0, EDGEkit 1.143.4: **step 2 unsure**, much better, the look left to the owner. The body alone 31 s; the whole building 274 s, 17 of 27 parts matched. **As expected:** the rust side pale green corner to corner, the rust broken up at its edges, the other walls olive-grey, both side windows, the shutters' shapes, the no smoking sign, the TV, the magazines and the yellow sign whole. **Not whole:** the paper notice on the left pillar lost its writing (what keeps it from a pass); the back door's round shape barely shows; pieces of the old wall with hard edges over the awning, under side 3's low window and at side 1's lower right corner; that window's panels blotchy (only when the whole building is matched); pale green patches in the upper room, behind the TV and on the tray under it; the left pillar's dark weathering gone, a torn dark shard at its top; the front band's dark spots gone or turned to rust; parts of the outer window frames in the wall's color. The left curtain is brown, as known, and **Own Picture** puts it back within 6 s. **Tried the same night and not kept:** what stands off its paint by light as well as hue left as painted (the front's dark spots and cream paint back, but more of the old picture on that wall), and a piece of the texture moved to the paint it is nearest (pale patches on a wall that was right). Neither brought the notice back: its print is in rust's color and its pillar in none of the three paints. The sort stays as in `383d8a3`. **The owner's Look, 2026-12-29** (Overnight Results, 01:18), "Do the walls look like the same walls, made of a real material?": **"It looks really good to me"**. Step 2 passes |
| 6 | 2026-12-29 | EDGEweb by script in the game, `383d8a3`, EDGEmat main `08f2a1e`, REDcode `01402c9`, REDnode 0.105.3, Shadow Box 0.1.11, on copies of the owner's props: **steps 5, 8 and 12 as expected.** The drawings lie flat, no pale edge or flicker near or far, the concrete sharp up close (the building about 5 minutes the first time). Two drawings on the sign swapped for the game's decals (a notice, a logo at 125%): flat, sharp, in their right colors, in the box and in the street by day; the old drawing never came back with the box left open. Harbour rust on the vending machine's body has grain, its vents, bolts and panel lines still there; its edge is hard, and a streak or two is cut straight where the texture's pieces meet. **Found:** matching the yellow sign (**base_front**, which Match Materials leaves as a picture) loses the cream of KOWLOON WALLED CITY. **A known limit:** the letters' cream is taken for the soft edge between the sign's yellow and its black band, and goes with the black. Looked into the same night: kept from the black, it goes to the yellow, and the sign is then taken for a painted wall, which is worse, so the sort stays as it is. A sign of many colors is best left a picture, as Match Materials does by itself; **Own Picture** puts it back. Seen very near only: small paler slivers along some slab edges. Left: 9 and 10, the owner's credits |
| 7 | 2026-12-29 | EDGEweb by script, `ab3ab03`, on the owner's yes to one picture and one model: **step 9 as expected** (an old street vending machine, Clean: no rust, dirt or stickers, only the keypad's digits and the shelf tags). **Step 10 not as expected** (4 parts, 1.80 m, 60 Tripo credits): **body** and **front** kept their pictures, rightly; **middle** and **details** got red shards on the black keypad panel, the card slot and the coin slot, and their dark and red panels were called drawings. Mended the same day (part A, "A clean object in small pieces"); to run again on the same model, at no cost |
| 8 | 2026-12-29 | EDGEweb by script, `c8da067`, the same model, no keys in the window: **step 10 unsure, not passed.** The red shards are gone; the keypad, card slot, coin slot and coin return look as before the match from the front, and the words are as expected (middle: enameled metal in red and very dark brown, Drawing 16%, Second paint 10%, 39 s; details: scraped plastic in two reds, 14% and 8%, 21 s). **A black wedge** beside a seam on the machine's side, seen at normal distance; close up only, a hair-thin red line over the keys and the keypad's right edge ragged. Mended the same day (part A, "The edges of the pieces"); to run again on the same model, at no cost |
| 9 | 2026-12-29 | EDGEweb by script, `d860e18`, the same model, Replace All on, no keys in the window: **step 10 passes, and part B with it.** Middle: Drawing 16%, Second paint 11%, no Grime (40 s); details: 15% and 9% (20 s); body and front kept their pictures. No wedge, the side's seam from top to bottom (a little broken close up), no pale scuffs from three angles, the red line over the keys gone. **Two small losses on the back**, seen only beside the painted one: the thin dark seams down its corners are mostly gone (one left as short dashes), and the left screw at mid height turned red |

## GM1 and GM4: Game materials on a Desk prop

With GM2 (the prop with and without its game materials, side by side in the Shadow Box) and GM3's first step (each part a row on the Desk) since run 2.

Built 2026-12-18 (the owner: "You can work on that stuff now while I'm away"; docs/plan.md, "Game materials for a made prop"). **GM1:** **Use a Game Material...** on a made Desk prop gives a part one of the game's own surfaces (an `.mltemplate` in a one-layer setup, in a color of its own, the closest to the part's paint offered first) or one of the game's materials (`.mi`) as it is, or puts it back on its own texture. The choice is kept on the Desk (`source\raw\<name>\game_materials\game_materials.json`); the Desk shows it as a line, and its 3D view is drawn in the game's materials (`game_materials\view.glb`) from the prop's preview project, as EDGEmat renders them. Add to Project puts it on through EDGEmat's core (`useSurface`, `useGameMaterial`) and records it; a part given a material in the project keeps it unless the Desk chooses one for it; taken off on the Desk, the part goes back on the model's texture. Add to Library and the Shadow Box build through Add to Project, so they carry it; Rename carries it. Not for game props (their parts wear game materials already). **GM4, the assistant's side:** MCP `fab_material` (`parts` with a picture of each part drawn from its model and texture, its size, its painted color and how busy it is, Tripo's metal and roughness; `find` surfaces and materials by words, each surface with its closest colors to the part's (`near`); `set` with `why`; `clear`; `draw`, with a picture of the whole prop in them) and a procedure in the tool's description. EDGEfab moved to `@edgemodders/edgemat-core` 0.4.0 the same day (its live preview hook takes an opened setup now; car paint previews checked).

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build` and `npm run mcp:build`: `node scripts/partmaterials-check.mjs`. A crate made here: surfaces and materials found, a surface and a material chosen, refusals, Add to Project and again, one taken off, one given in the project kept and then replaced from the Desk, the Desk's view drawn, Rename, the Shadow Box's preview, the parts described and drawn, closest colors, a #rrggbb kept as a preset, then `fab_material` through the MCP server. Reads (and builds once if missing) EDGEmat's library and its list of game materials in EDGEmat's own cache.

| Run | Date | Build | Result |
|---|---|---|---|
| 3 | 2026-12-20 | main, on edgemat-core 0.5.0 (exact colors, worn materials) | **Pass, 46 of 46**: a #rrggbb the surface has nothing close to kept to be made on a copy, one it has close kept as its preset; a worn material (painted metal with rust in patches) chosen, a coverage EDGEmat doesn't know and one with no wear refused; Add to Project writes the surface copy (in the files to pack) and the worn lid's own setup of two layers and its mask on its entry, nothing in source\raw; the Desk's view draws both; the worn lid taken off goes back on the model's texture with its compose files gone. Found by it and fixed: EDGEmat places wear short of all with a microblend, so each coverage has a default (patches: dirt_stains, light wear: edgewear_01, scratches: scratches_random_01, specks: spots_small) and a layer may name another. The older checks on 0.5.0 all passed: look-add, gameprop and shadowbox with its core, weather, decal, project-view, annotations, wiki, vehicle, carlook, carweather, carproject |
| 2 | 2026-12-18 | main, with GM2 and GM3's part rows | **Pass, 36 of 36**: the prop as made beside it in the same archive, its parts on the model's own textures, refused for a prop with no game materials; project-view, wiki and annotations checks passed again |
| 1 | 2026-12-18 | main, after the change; edgemat-core 0.4.0 | **Pass, 33 of 33.** Also the older checks on 0.4.0: carlook (car paint previews through the changed hook), vehicle, gameprop, look-add, shadowbox, weather, decal, project-view, annotations, wiki, all passed |

**An assistant's pass (Claude, 2026-12-18), on a copy of the owner's Neon vending Box2 in a scratch Desk** (the owner's own Desk untouched), through the built MCP server: `parts` drew its six parts (front: glass and cans on shelves; body and back: dark painted metal panels with vents; middle: the frame with a lit blue screen; details: keypad and coin slot; base: lit panels). Body and back took the game's `iron_cast_painted_01_300` in its closest dark greys (cool dark grey #30323d, dark grey #30342e, to the parts' #2e3337 and #32383c); the others kept their textures, being pictures (products, a screen, lights). `draw` built its game files in 648 s the first time (its 4096² Tripo textures), then drew it: the sides came out a lighter grey than asked in EDGEmat's preview; to judge in the game.

**Part B, in VS Code (the owner, or EDGEweb by script):** the F5 window (**Run EDGEfab with EDGEmat's build**), REDcode and REDbridge, any made prop on the Desk (the crate is quick; the vending machine takes about 10 minutes the first time).

| Step | Do | Should see |
|---|---|---|
| 1 | Right-click a made prop on the Desk, **Use a Game Material...** | Each part listed with what it wears ("its own texture") and its painted color |
| 2 | Pick a part, **A game surface...**, type `painted metal`, pick a surface | Each surface says its closest color to the part's paint; then the colors list, closest first, then its own color and "Other words or #rrggbb..." |
| 3 | Pick the closest color | A progress note while it is drawn (minutes the first time for a big Tripo prop), then "… wears … on the Desk", with **Open in 3D** and **View in Shadow Box**. **Look:** in 3D, does that part wear the game's surface and the rest their own textures? |
| 4 | Look under the prop on the Desk | A line **Game materials on 1 part**, the part and its surface beside it; a click opens the 3D view |
| 5 | **Use a Game Material...** again, the same part, **One of the game's materials...**, type `concrete`, pick one | The part takes it; the Desk line names it |
| 6 | **Use a Game Material...**, the same part, **Back to its own texture** | The line goes; the part wears its own texture again. On a game prop (Open a Game Prop...), **Use a Game Material...** isn't in its menu |
| 7 | Under the prop, open **N parts, a material each** | One row per part, each saying what it wears and its share of the surface; a palette icon at its end. A click on a row, or the icon, goes straight to step 2's choices for that part. A right-click shows only **Use a Game Material...**, none of the prop's own commands |
| 9 | **Use a Game Material...** on a part, **A game surface...**, `painted metal`, a surface; in the colors | When the part's paint is far from every color the surface has: **Exactly its paint** first, with its #rrggbb, saying it is made on a copy of the surface. Pick it: the Desk line says the color and "exact" |
| 10 | **Use a Game Material...** on another part, **A worn material...**: base `painted metal` and a color; wear `rust`, **patches**, its pattern (stains first); **Done** | The Desk line reads "…, with rust … (patches, stains)"; its 3D view shows the rust over the paint |
| 8 | With a game material on a part, right-click the prop, **View in Shadow Box** | With no game EDGEfab can see: at once the warning that the game isn't there, nothing packed. With the game running (the owner's, in part C step 4): the first choice is **As it is**, then **With and without its game materials**; Esc picks nothing |
| 11 | With REDcode's main build after 0.10.20 (REDcode #57, its PA steps): click a made prop on the Desk, then right-click one of its parts in the 3D view without dragging | The tab is named by the prop, not `view.glb`. A small menu at the cursor: the part's material name (`<prop>_<part>`), then **Use a Game Material...**; the part outlined. Pick it: step 2's choices for that part, no part list first. After it is drawn, the 3D view shows it, and a right-click offers the action again. With an older REDcode: the tab says `view.glb` and a right-click pans as before. On a game prop or a car: no menu |

| Run | Date | Build | Result |
|---|---|---|---|
| 3 | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb by script, the game closed: **steps 8 and 11 as expected** |
| 2 | 2026-12-21 | `43e5124`, EDGEmat 0.5.0 (its dist of 00:14), REDcode 0.10.13, REDbridge 0.24.0 | EDGEweb by script. **Steps 4, 5, 6, 7, 9 and 10 as expected:** step 6 with its 3D tab open now has no error, the tab closes by itself, the line goes and the row reads "its own texture, 95%" at once; Exactly its paint (#dcdee1, "made on a copy of the surface"); a worn material (rust thick flaky in patches, stains; brown rust patches over pale paint in 3D). Step 8 not run (the game). With run 1's steps 1 to 5 and 7, every VS Code step has run as expected; step 3's Look is the owner's own hand test (EF15) |
| 1 | 2026-12-19 | `36c4a75`, REDcode 0.10.19, EDGEmat main `1d1c218`, REDbridge 0.24.0 | EDGEweb by script, a scratch Desk with a made three-part crate, no key, nothing sent to the game. **Steps 1 to 5 and 7 as expected** (the parts with their paint colors; "painted metal" five surfaces, each with its closest color; drawn in about 15 s; the Desk line; concrete leak on a part, drawn plain with the note that it couldn't be drawn; one row per part, a click and the icon going to the part's choices, the right-click showing only Use a Game Material). **Step 6 failed with the 3D tab open:** Back to its own texture took the choice off but ended in "EPERM: operation not permitted" on the view, and the part's row kept the old material until Refresh. **Fixed the same day:** the tab showing the view is closed before the view is drawn again or taken away, the Desk refreshes after a failure too, and a view held open is left in place without failing. **Step 8 run to the warning:** the script's scratch LOCALAPPDATA can't see the running game, so the not-running warning came at once, nothing packed. Also seen: the Desk's "..." menu has Connect an Assistant (MCP)...; the Pictures tab's button states not seen (no prop with pictures). Step 3's Look is the owner's (the picture on EDGEweb's results page). **The owner, 2026-12-20, on that picture:** "I'm not quite sure based on this image. I will have to do the hand test myself to be sure." So step 3 is the owner's own hand test (EF15). Step 5's note now reads "One part's game material couldn't be drawn, so the 3D view shows its own texture there; in the game it wears the game material." |

**Part C, in the game (the owner):** with the Shadow Box (SB1) installed, a prop with a game surface on a part from part B.

| Step | Do | Should see |
|---|---|---|
| 1 | From step 3's message (or right-click the prop), **View in Shadow Box** | **Look:** does the part wear the game's surface under the lamp, the rest their own textures? |
| 2 | **Add to Project** with a REDcode project open, then **Pack and Play**, and spawn the prop | **Look:** the same as in the box? |
| 3 | Ask the EDGEfab session to match all of the vending machine's parts (GM4) | Claude says what it chose for each part and why, and shows it in the box. **Look:** does it look better in the game than Tripo's textures did? |
| 4 | **View in Shadow Box**, **With and without its game materials** (GM2) | Two of it side by side, the panel naming one "game materials" and the other "as made". **Look:** can you tell which parts changed, and is the game material the better one? |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-29 | EDGEweb's run in the game | Step 1 as expected |
| 2 | 2026-12-29 | EDGEweb's run in the game, on the vending machine Claude matched ("Vending by Claude") | **Steps 3 and 4: it works; which looks better is the owner's to say.** The first build of the pair took about 9 minutes, the second time 28 s. Both machines came whole, the panel naming one "game materials" and the other "as made". From the front nearly the same: the matched side smoother with light wear, the one as made a little darker. On the back the panel outlines are fainter with game materials. In the dark both glow the same. The pictures and the question are on EDGEweb's Overnight Results page. **Step 2 half done:** Add to Project took about 3.5 minutes with its progress shown, Pack and Play packed it, but REDcode's request in the game lapsed unanswered at 13:19 and the archive was taken out of the game again. It needs Pack and Play once more and one Allow, with the owner at the game. **Found:** a first try during a fight in the game built everything and swapped the archives, then no box showed and no message was found. The box writes down why it closed itself (a menu, a death, a save loaded), and EDGEfab never read it. Since 2026-12-29 EDGEfab looks again 5 seconds after the box opens and says why if it closed itself, and each outcome is in EDGEfab's log. **Not reproduced:** that this was the cause |
| 3 | 2026-12-30 | The owner, on EDGEweb's Overnight Results page, from run 2's pictures | **Steps 3 and 4 pass.** "Does the vending machine with the game's materials (yellow label) look as good as, or better than, the one as made (blue label)?": **"Yes"**. Step 2 is left |
| 4 | 2027-01-01 | The 0.2.2 build (`edgefab-0.2.2.vsix` of 19:47) with EDGEmat's 0.6.0, REDcode `82d1c77`, REDbridge 0.25.0, REDnode 0.107.6, game 2.51 | EDGEweb's run in the game. **Step 2 passes, and the test with it.** "Vending by Claude" added to a scratch project (37 s, solid), packed with REDcode (104 files), swapped into the running game by EDGEweb's own session in place of Pack and Play, and spawned on level ground at 12:30 in the sun. Whole, nothing grey, missing or flickering. Body, back and base wear the game's dark enamelled metal: smooth, a soft sheen that follows the light, light wear, screws and vents sharp. The front keeps its own picture (cans, the lit blue screen, the cyan glow). As in the Shadow Box on 2026-12-29. The EDGEfab session looked at the front and back pictures and agrees |

## Wiki buttons (EDGEfab #13)

Asked by REDcode for the owner (EDGEfab #13, 2026-12-11), as REDcode built it (its `5d9e87e`, `f102b6a`). Built 2026-12-11: `src/wiki.ts` (the commands; VS Code's Simple Browser, else the browser), `src/wikiPages.ts` (the map, no VS Code imports), `scripts/wiki-check.mjs` (`npm run check:wiki`). A `$(book)` button at the right end of each view's title (`navigation@9`): Desk → `edgefab/desk.html`, Project → `edgefab/add-to-project.html` (the Project view isn't released, so the wiki has no section for it yet; told EDGEweb), Library → `edgefab/library.html#the-library-view`. On the Pictures tab (`editor/title`, `navigation@99`) → `edgefab/pictures.html#the-pictures-tab`. **EDGEfab: Open the Wiki** in the palette → `edgefab/index.html`. The view buttons' commands are hidden from the palette.

**A book in EDGEfab's top side bar header, in EDGEkit only** (the owner's idea and yes, 2026-12-22; changed 2026-12-25 at the owner's word, relayed by EDGEweb): `viewContainer/title` with `edgefab.wiki` (the front page), on EDGEfab's own container. Only EDGEkit offers that menu (its `6b5845e`); VS Code showed an error for it at every F5. So it is no longer in package.json: `tools/package-extension.mjs` puts it into the copy for EDGEkit (`npm run edgefab:package`, and Open VSX in the release workflow), and the Marketplace, GitHub and Nexus get the plain copy (`npm run edgefab:package:plain`, into `dist/plain/`: EDGEkit's local build takes `dist/edgefab-<version>.vsix`). **Not run:** needs the packaged copy in EDGEkit, since F5 no longer shows it. To see: install the `.vsix` from `npm run edgefab:package` in EDGEkit; the book at the top of EDGEfab's side bar opens EDGEfab's wiki front page, and each view's own book still opens its page. The release workflow's new step, "Package it for EDGEkit", has not run yet: look at it at the next run.

**Since 2026-12-22, every book opens in the integrated browser, in a tab** (the owner's word to EDGEkit, relayed by EDGEweb): `workbench.action.browser.open` with the address, then the Simple Browser, then the system browser. Run 1 below was with the Simple Browser. The Desk's book seen by Claude the same day in VS Code 1.151.1: a tab of the integrated browser with `wiki/edgefab/desk.html` (while a notification shows, VS Code pauses the page: "Paused due to Notification"). **Not run:** the other books (part B, steps 2 to 4).

### Part A: offline (Claude)

**Steps:** from `extensions/edgefab`, `npm run check:wiki`. It bundles `wikiPages.ts`, checks the page for each kind of tab, checks every view in package.json has its page, command and button, then fetches each page from the live wiki and looks for each heading id.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-11 | main, after the change | **Pass, 13 of 13**: 4 tab cases, 3 views with their buttons, 5 pages and headings on the live wiki. Typecheck clean |

### Part B: in VS Code (by script or the owner)

| Step | Do | Expected |
|---|---|---|
| 1 | Point at the Desk view's title bar | A book button at the right end, "Open the Desk in the Wiki"; click it: an editor tab with the wiki's Desk page |
| 2 | The same on the Project view and the Library view | Project: the Add to Project page; Library: the Library page at "The Library view" |
| 3 | Open a Pictures tab (Generate from Words, or a Desk item's pictures), then the book button on the tab's title bar | The wiki's Pictures page at "The Pictures tab" |
| 4 | The command palette: **EDGEfab: Open the Wiki** | EDGEfab's front page in an editor tab. The view buttons' commands are not in the palette |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-11 | `dist/edgefab-0.2.1-689132d.vsix`, REDcode `f102b6a`, scratch data (EDGEweb by script) | **All 4 as expected:** Desk → `wiki/edgefab/desk.html` ("The Desk"), Project → `edgefab/add-to-project.html`, Library → `edgefab/library.html#the-library-view`, the Pictures tab ("Open This in the Wiki") → `edgefab/pictures.html#the-pictures-tab`, EDGEfab: Open the Wiki → `edgefab/index.html`; no view-button commands in the palette. **Pass** |
| 2 | 2026-12-28 | `ea2165b`, EDGEmat main `50c7b03`, REDcode `9616ed3`, REDbridge 0.25.0, EDGEkit 1.143.4, Blender 5.3.1 | EDGEweb by script, the books in the integrated browser, the header's book too: **as expected. Pass.** Game Assets' book opens the Desk's page on purpose until the wiki has its section |

## FVa4: A car look in the game

FVa4 started 2026-12-15 (the owner: "start FVa4"; plan.md, "FVa in stages"). The first time EDGEfab's way of writing a car look (FVa3) meets the game: ArchiveXL's patches on a car's meshes and `.ent`, the look's own `.app`, the TweakXL record.
- **The test project** `Projects\EDGEfab_CarLook` (its own Desk in `desk\`, never the modder's): the Type-66 Jen Rowley with a look **Night Rider**, made by script: the body and doors dark blue, Rusty edges and Dust on top over the paint, militech 01 on the front left door, the roof's flag sticker off. Added with Add to Project (41 files: 11 patch meshes, the `.ent` patch, the look's `.app`, 4 `.mlsetup`, the `.mlmask`, the decal's mesh), then packed into `tests\edgefab_carlook\` laid out as the game's folders: `archive\pc\mod\edgefab_carlook.archive` (20 files, 1.5 MB, all at EDGEfab's own paths, none replacing a game file) with `edgefab_carlook.edgefab.archive.xl` beside it, and `r6\tweaks\edgefab_carlook\edgefab_cars.yaml`.
- **In EDGEdeck's library** as `edgefab-fva4-car-look-test` (on); **deployed by the owner 2026-12-15** (3 files, no conflicts). The game's frameworks there (2026-12-15): ArchiveXL and TweakXL as 2.51 fork builds (`23e36c4`, `71187ec`), RED4ext 1.32.0, Codeware's 2.51 fork, redscript 0.5.32; the official ArchiveXL 1.28.13 is in the library, off.
- **The car in the game:** `Vehicle.v_sport2_quadra_type66_player_edgefab_carlook_night_rider` ("Type-66 "Night Rider""), its look `quadra_type66__basic_night_rider`. REDnode spawns it from the record (`world_spawn`); the game's `VehicleSystem.EnablePlayerVehicle(record, true)` (REDnode `api_call`) makes it V's, to call from the phone.

### In the game (the owner, with Claude driving REDnode)

**Before:** the owner's yes to deploy `edgefab-fva4-car-look-test` with EDGEdeck. The game started after the deploy (TweakXL and ArchiveXL read their files at start), a save loaded with V outside on a street, REDnode's MCP server connected.

| Step | Do | Should see |
|---|---|---|
| 1 | Claude spawns the record 6 m in front of V (`world_spawn`, `record: Vehicle.v_sport2_quadra_type66_player_edgefab_carlook_night_rider`) | A Type-66 appears. **Look:** is it dark blue, body and doors alike, rusty along the panels' edges, dusty on top, with the Militech logo on the driver's door and no flag on the roof? |
| 2 | Walk round it; open the driver's door | The logo stays on the door as it opens; nothing floats in the air |
| 3 | Claude spawns the game's own `Vehicle.v_sport2_quadra_type66_player` beside it | The Jen Rowley as the game has it: red, its flag on the roof, no logo |
| 4 | Get in the Night Rider, drive 200 m, look back at the Jen Rowley and walk back | Both draw; far away the Night Rider may show the Jen Rowley's red stand-in (expected: its proxy mesh is the game look's), and blue again close up |
| 5 | Claude makes it V's (`api_call` `VehicleSystem.EnablePlayerVehicle`, the record, true). Open the phone's vehicle list | "Type-66 "Night Rider"" listed. Call it: it arrives as the Night Rider |
| 6 | Claude removes the spawned cars (`world_remove`) | Gone |

**After:** EDGEdeck can turn the test off (`edgefab-fva4-car-look-test`) and deploy, with the owner's yes. A car called from the phone stays V's in that save.

**Unverified, which this settles:** ArchiveXL's mesh patches with new material names on a car (the paint), its `.ent` patch (the look found by name), a look's own `.app` beside the car's, the TweakXL record and its name, the decal's mesh bound to the door, a part off (the flag: a mesh that only draws, disabled). Not in this test: the paint shop, a part off that has collision.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-15 | The test project from main `954156f`; game 2.51, ArchiveXL and TweakXL 2.51 fork builds (`23e36c4`, `71187ec`), REDnode 0.98.1; the owner in the game at 4K, Claude driving REDnode | **ArchiveXL's patches, the look's own `.app`, the `.ent` patch and the TweakXL record all work on a car:** spawned from its record as `quadra_type66__basic_night_rider`, the body and both doors blue, the Militech logo upright on the driver's door. The game's Jen Rowley beside it, red as ever. Driven about 190 m: no flicker. `EnablePlayerVehicle` answered true, and the car is then in the phone's vehicle list (driving a spawned car doesn't add it). **Three faults:** (a) the rust blurry: it took over a dust layer the game stretches flat (`matTile` 0.01) and kept that, so one patch of rust covered the car; its mask was also baked at 512². (b) The hood and roof near white: EDGEfab chose a 0.5 grey for the dust at 0.6, where the game's cars use a 0.05 to 0.3 tan; EDGEmat's preview had drawn the game's own color almost black. (c) The roof flag still drawn: disabled in the file, but `IsEnabled` true in the running game. Also seen: the front end and hood scoop stay red (parts with paints of their own), "dark blue" is a brighter blue than the words |
| 2 | 2026-12-15 | The same sitting, with the fixes: each surface worn as the game's own cars wear it (`CarWear` in `carWeather.ts`, read from its vehicle setups: rust at tile 27.69 under `dust_fine`, dust at 0.56 in `ce29f1_48e702`), masks baked at the set's largest size, a part off hidden by its chunk mask | **Swapped into the running game** with `archives_reload` (0.1 s, no restart): the spawned car came back with the new look by itself. The owner, up close: the rust sharp, the hood dusty, the flag gone, "Type-66 "Night Rider"" in the phone's list. A car just spawned shows coarse masks for a few seconds, then the sharp ones. Both cars removed (step 6). The offline checks on the fixes: `carweather-check.mjs` 33 of 33 (one new: tiled and colored as the game's cars; weathered in 43 s at 1024² with the game running), `carproject-check.mjs` 31 of 31, `carlook-check.mjs` 49 of 49. Left: the logo staying on the door as it opens (step 2), and the car arriving when called (step 5) |
| 3 | 2026-12-15 | `edgefab-fva4-car-look-test-2` (main `b7335c4`), with the unlock script's part B, which holds steps 2 and 5 (its steps 4 and 3) | **Pass** (the owner: "FVa4 passes"). With runs 1 and 2, every step has passed |

## SB1: The Shadow Box

Built 2026-12-16 (the owner: "yes, build the Shadow Box next", with a convenient way for all tools to use it and place objects in it). One REDnode package, `shadow-box` (`packages/shadow-box/app`): `box.mjs` the box and what it changes in the game, `service.mjs` what any package, tool or assistant can call, `index.html` the mouse and the panel. A client file for tools on the PC (`packages/shadow-box/client/shadowBox.ts`). The contract: [The Shadow Box](shadow-box.html). EDGEfab is its first user: **View in Shadow Box** on a mesh in Game Assets, on the Project view's meshes and props (once packed), and on a game prop or a game car on the Desk.

It takes the place of SB0, a test app with a button per question (built 2026-12-15, never run; in the history at `48f201a`): this test asks the same questions with the real box.

**Part A, offline (Claude):** from `packages/shadow-box`: `node tools/app-check.mjs --rednode <REDnode's checkout>` runs the real service and box against a stand-in for REDnode: called as a package, as an assistant and as a tool on the PC (the real client, through a stand-in editor channel), the page's mouse messages, and every way it ends (Esc, the game's menu, a save loading, a crash, a missing permission), each giving the view, time and the HUD back. REDnode's own reader reads the service's descriptions and checks its arguments. `node tools/make-assets.mjs` makes the room and the lamp and lays the package out for EDGEdeck in `dist/game`, its archive in its own folder.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-16 | main, after the change; REDnode's reader from `3644988` | **Pass, 50 of 50**, after a fix it found: the view was kept only when the same tool showed an object again; now by the object's file, whoever asks |
| 2 | 2026-12-17 | Shadow Box 0.1.1 | **Pass, 55 of 55** (the page while it opens, `mouse`, Esc after opening with F10 on, an object the game hasn't got) |
| 3 | 2026-12-17 | Shadow Box 0.1.2, its page for the first time | **Pass, 23 of 23**, with `tools/page-check.cjs`: `<REDnode>/node_modules/electron/dist/electron.exe tools/page-check.cjs --rednode <REDnode>` (`ELECTRON_RUN_AS_NODE` unset) runs the real page in REDnode's Electron with its preload script and UI kit: the pixels that take the mouse, every drag, the wheel, and every control on the panel. On 0.1.1 it fails with the game's own error |

**Part B, in the game (the owner, with Claude for step 12):**

**Before:** EDGEdeck's `edge-shadow-box` deployed (done 2026-12-17). Open the EDGEfab folder in VS Code. In **Run and Debug**, pick **Run EDGEfab with EDGEmat's build** and press F5; use the window that opens. Start the game and load a save with V outside, standing somewhere safe.

| Step | Do | Should see |
|---|---|---|
| 1 | In the game, press F10 and open REDnode's **Mod Manager**. On **Shadow Box**, allow **Archives** and **Solo**. | Both are allowed, and Shadow Box says it is running. |
| 2 | Still in F10, click another REDnode window, then click empty screen. | Everything works as always: the closed Shadow Box shows nothing and takes no clicks. |
| 3 | In VS Code's F5 window, open EDGEfab's **Game Assets**, press **Filter...** and type `barrel_drum_a`. Right-click `barrel_drum_a.mesh` and choose **View in Shadow Box**. Go to the game, press F10 and **Allow** EDGEfab, then wait without clicking until the drum is there. | **Look:** is there a black room with the oil drum lit in it? |
| 4 | Press F10 **once** if the **Shadow Box** panel isn't at the right yet (a second press closes the box). Drag the drum left and right. | **Look:** does it turn smoothly? |
| 5 | Roll the wheel in as far as it goes. | **Look:** is the close-up sharp? |
| 6 | Drag with the right button, then the middle button, then with Shift held. Then double-click. | Right looks around it, middle slides the view, Shift moves the lamp, and a double click goes back to the start. |
| 7 | Drag the **Lamp** slider to 0. | **Look:** is it pitch black? |
| 8 | Drag the **Lamp** slider back up to about 4,000 and wait a moment. | **Look:** does the brightness stay put, without drifting lighter or darker by itself? |
| 9 | Listen for a few seconds. | The world is silent: no traffic, no voices. |
| 10 | Press Esc. | V's view, the HUD and the sound come back as they were, and the world moves again. |
| 11 | Skip time to **noon** in the game's menu. View any mesh in the box again, then type `Vehicle.v_sport2_quadra_type66_player` in **Show something else** and press Enter. Esc, skip time to **midnight**, and do it again. | **Look:** does the car look the same at noon and at midnight? |
| 12 | Leave the car in the box and tell the EDGEfab session "add the drum and a person". **Allow** it in the game if it asks. | Both come in beside the car while time stands still. |
| 13 | Look at the person. | **Look:** do they stand naturally? If not, switch on **Let time run** and say whether that fixes it. |
| 14 | With the box open, press Esc, open it again from VS Code, and load a save while it is open. | The box closes, and after the load nothing is left changed: V's view, the HUD, time and sound. |
| 15 | Open the game's **Settings**, **Sound**. | The volumes are where you had them, none left at 0. |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-17 | Shadow Box 0.1.0, EDGEfab main through F5, REDnode 0.101.0 | Steps 1 to 3 as expected (the owner). Step 4: no turning or zooming, the mouse still controlled V. Read first as a click too early and F10 pressed twice, which was not the cause (run 2). **Changed in 0.1.1:** the page takes the mouse from the moment it starts opening and says so, Esc closes the box also when it opened with the cursor already there, a box opened for something the game hasn't got closes again, and EDGEfab's message says to press F10 once. A box that takes the mouse by itself needs REDnode ([REDnode #73](https://github.com/Edgemodders/REDnode/issues/73)) |
| 2 | 2026-12-17 | Shadow Box 0.1.1 | **Step 4 fails** (the owner): REDnode's cursor after F10, but no panel and no turning. **The cause:** the box's page had no import map, so its script stopped at its first line (`Failed to resolve module specifier "rednode"` in `rednode-overlay.log`) and the page stayed clear; a click went through it to the game. No test had loaded the page. **Fixed in 0.1.2**, with a check that runs it (part A, run 3) |
| 3 | 2026-12-17 | Shadow Box 0.1.2 (deployed), EDGEfab main through F5, REDnode 0.101.0 | **13 of 14 passed** (the owner, with Claude adding the drum and a person in step 12): the mouse, the close-up, the lamp's dark and its steady brightness, everything given back on Esc and on a save load, the car the same at noon and midnight, the drum and a person beside it while time stood still. **Step 9 failed:** the world outside could still be heard. Stopping time doesn't stop the game's sound. **Changed in 0.1.3:** while the box is open the game's effects, dialogue and both radio volumes are set to 0 (the Settings menu's own values, recorded first so a crash gives them back), music stays; step 15 checks they come back. Steps 9, 10 and 15 again on 0.1.3. So REDnode #71 isn't needed: the room is dark and steady without it |
| 4 | 2026-12-21 | Shadow Box 0.1.3 (deployed), EDGEfab main through F5, REDnode 0.101.5, the game folder just repaired | Step 3 with V **indoors** (a market under a roof): no drum, a pale wall lit in a corner, and the box closing by itself after a second F10. Read in the game by Claude: the drum was spawned with its mesh, but 40 m above V the box sat among the building's upper floors, so the camera saw the building's plaster and concrete, not the box's black room, and the lamp lit a wall. The box closes when the overlay leaves interactive mode, and the F10 after **Allow** did that. With V **outdoors** the drum shows. **Step 4 then:** the mouse fired V's gun (sparks behind the drum; no sound, the box mutes it), since after Allow REDnode gives the mouse back to the game until F10 is pressed once. **Changed in 0.1.4:** while the box is open V carries the game's own `GameplayRestriction.NoCombat` and `NoMovement`, noted first so a crash or a load takes them off too (part A 57 checks). Open, the owner's idea to come: what to do when something is over V |
| 5 | 2026-12-21 | Shadow Box 0.1.4 (deployed), EDGEfab `8da2683` through F5, REDnode 0.101.5 | The owner: no shots now. Still: (1) the box shows with the overlay hidden, so no control of the drum until F10; (2) F10 twice (out), then View again: it showed and went, and a third View worked; (3) Esc closed it and opened the game's pause menu; (4) rename the menu item to **View in Shadow Box**. **(2), the cause:** the box remembered that the last box had the mouse, and the first change of the game's state while the new one was still being built closed it. **Changed in 0.1.5:** forgotten at each open and close (part A 58 checks; the new one fails on 0.1.4). **(4)** renamed everywhere. **(1) and (3)** wait on REDnode #73 (asked again with the shape the box needs, the owner asking REDnode to build it now): without F10 the keys are the game's, so Esc opens its menu; with the mouse taken at once, Esc goes to the page by REDnode's Keyboard Lock. **Built in 0.1.6 the same day,** on REDnode 0.102.0's `ui.takeMouse` (#73, passed in REDnode's own test RN48 with this box): the box takes the mouse as the room is ready (only its window shown, Esc held for its page), its page closes the box on Esc, closing gives the mouse and the overlay's mode back, F10 during the take still closes it; `takes` in its state, and EDGEfab's message no longer says F10 then. Part A 61 checks (the take, Esc and F10 during it, against a stand-in with and without `takeMouse`), the page in REDnode's Electron 24 (Esc on the page) |
| 6 | 2026-12-21 | Shadow Box 0.1.6 (deployed), REDnode 0.102.1, EDGEfab main through F5 | **Pass** (the owner: "I'm pretty sure I tested SB1 earlier and it all worked", with REDnode's own test of #73, RN48, run on this box the same day: opened from VS Code it takes the mouse at once with no F10, Esc closes it with no pause menu, closing gives the overlay back, F10 during the take wins). With run 3's 13 steps, **every step of part B has passed**: SB1 passes |
| 7 | 2026-12-31 | Shadow Box 0.1.15 (deployed), REDnode 0.107.4; EDGEweb through REDnode | Cars, a truck and a bike stand on their tyres, an AV lies right. **A wheeled vehicle doesn't turn**, time stopped or running: the box says the new angle, the picture stays. An AV turns. The truck and the AV don't fit in the picture. **Changed in 0.1.16:** the view and the lamp go round instead of the objects, and the room is 32 m wide (part A 85 checks). To see in the game: turn a car, a truck and a bike with time stopped and running; the truck and the AV whole in the picture; the drum and a car as bright as before |
| 8 | 2026-12-31 | Shadow Box 0.1.16 (deployed); EDGEweb through REDnode | **Turning passes:** a car, a truck and a bike, time stopped and running. **The room passes:** the Behemoth and the Surveyor whole at 14.6 m. The drum as bright as before, at noon and at night. Found: at noon the Type-66's upward paint and glass glow white even with the lamp at 0 (fine at 23:30); the Behemoth's nose and half the Surveyor dark with the lamp at 6 m (8 m and 16,000 lm lights the truck, not all of the AV); a bike is looked at from as far as a car. **Changed in 0.1.17** (part A 86 checks): a dark reflection probe in the room, the lamp at 11.5 m and about 19,000 lm for a truck or an AV, a bike taken as 2.3 m. To see in the game: the Type-66 at noon with the lamp at 0 and at its own brightness, as dark as at 23:30; the Behemoth and the Surveyor lit from end to end; the Type-66 and the drum as bright at night as before; a bike filling the picture |
| 9 | 2026-12-31 | Shadow Box 0.1.17; EDGEweb through REDnode | **Pass.** At noon with the lamp at 0 the Type-66's roof, hood and glass are dark, so the reflection probe works; at its own brightness it is plain orange, as at night. The Behemoth is lit from end to end, the Surveyor but for the tip of its nose. The Type-66 and the drum are right at night. The Kusanagi fills half the picture, a little dark at 830 lm. Left, no gate: at noon a few burnt glints by the windshield and on the door pillar (the sun's own shine, by its look); at night two dark spots on the floor in front of the car, not seen at noon or under the drum |

**Since then, 0.1.7 (2026-12-21, the owner's idea):** the room stands over V at 1,500 m in the world, above every building, in place of 40 m above V, so V indoors no longer puts it among a building's floors (run 4); the box's camera goes up and comes back to V on close, as EDGEbuilder's editor camera does (EDGEbuilder's B2b found the world stays loaded with the camera far from V). Part A 61 checks. **To see in the game (a step to add to the owner's next sitting):** with V **indoors** (the market at Nocturne, as in run 4), View in Shadow Box on the drum: the black room with the drum, nothing of the building; Esc back to V, the world as it was around V. **SB1b passed 2026-12-21** (the owner, 0.1.7 deployed, V indoors). Seen beside it: a Desk prop shown in the box came up without the mouse, so F10 was needed again. REDnode's log said why at each try: `shadow-box may not take the mouse: it needs the "solo" permission` (granted that afternoon, reset since, cause unread). **Changed in 0.1.8:** a refused take is said in the box's `note` and in EDGEfab's message (allow Solo for Shadow Box in REDnode's Mod Manager; F10 meanwhile); part A 62 checks. **0.1.9 (2026-12-22, EDGEmat's ask with the owner's ok, for measuring materials in the box):** `light({ beam })` widens the lamp (the light's `SetAngles`, inner 20° under outer), the view and the lamp go to `above` 90 (straight down; the heading taken from `around` there), `look({ object })` aims at one object, `keepView` keeps the view through `add()` and `show()`; part A 67 checks. Not yet seen in the game: how even a 150° beam from overhead lights the floor (EDGEmat measures it with its panels). **0.1.9 deployed 2026-12-22** (the owner's go; through EDGEdeck's command line, its MCP connection down): EDGEmat's shine check passed with it. Its one finding: `show()` moved a lamp the caller had placed in to 2.2 m for a small object. **Changed in 0.1.10:** once a caller sets the lamp's `distance`, framing leaves it until the box closes; part A 68 checks. Also seen by the owner on 0.1.9: REDnode's world pins show inside the box. A package can hide only its own pins, so asked of REDnode as [REDnode #75](https://github.com/Edgemodders/REDnode/issues/75) (pins hidden while a package holds solo, which the box already does); meanwhile the Pins window's own switch hides them. **0.1.11 (2026-12-23):** REDnode built it (`ui.hidePins`, 0.102.2, not released yet), and the box hides them as it opens; they come back as it closes. On an older REDnode they still show. Part A 70 checks. Not yet seen in the game: open the box with a pin nearby, no pin in the room; close it, the pin is back. **0.1.12 (2026-12-30, EDGEweb's finding in the game):** `show()` within a second or two of an `archives_reload` with `refresh: true` left two copies of the object in one place (see-through parts drawn twice, such as thick eyebrows), since REDnode's respawn of the old one came after the box had replaced it. The box now takes out REDnode's copy of anything it let go of. REDnode mended its side too, in 0.107.1. Part A 73 checks (the new one fails on 0.1.11). In the game folder since 2026-12-31, with REDnode 0.107.1 (EDGEweb, the owner's yes). **Passed in the game 2026-12-31** (EDGEweb, twice, with the vending machine and its as-made copy: five entities for a moment, then four within 6 s, one object in the picture, all gone on close). The check: an object in the box, `archives_reload` with `refresh: true`, `show()` with the same key at once, then `world_spawned` lists 4 entities (room, lamp, camera, one object), not 5. **0.1.13 (2026-12-31, EDGEfactory's and EDGEweb's finding):** a small object burnt out at the lamp's fixed 4000 lm; the brightness follows the lamp's distance now, the slider is finer at the low end, and an opening no longer starts with the lamp as the last one left it. Part A 79 checks and the page check pass. **In the game 2026-12-31** (EDGEweb, REDnode 0.107.2): the drum by itself at 360 lm right, the slider and its words right, the lamp as at first after a close; **a car at 2700 lm too dark** (its wheels and front nearly black). **0.1.14 (the same day):** a car has its 4000 lm back, small objects keep 0.1.13's; the note asking for F10 no longer stays once F10 is on (EDGEweb's finding). Part A 80 checks. **Passed in the game 2026-12-31** (EDGEweb, 17:17): a car with the light untouched, its wheels and front readable, nothing burnt out; the panel's note right with F10 on. Found beside it, no gate: the car stands in the floor. **0.1.15 (the same day):** a vehicle is raised to stand on its tyres, by its own wheels' size (docs/shadow-box.md, Not settled). Part A 82 checks. Not deployed. To see in the game: the Type-66, the Behemoth and a bike each stand on their tyres, neither in the floor nor over it; an AV stands as before; the car turned before time has run, and after it has run and stopped.

**What it decides:** whether REDnode's environment call ([REDnode #71](https://github.com/Edgemodders/REDnode/issues/71)) is needed (steps 7, 8 and 11), and whether the box can stop time for every object (steps 12 and 13).

**Part C, in VS Code with the game closed (by script, or the owner):** where **View in Shadow Box** is offered and what it says when it can't. No game, no key, no Look step. Needs REDcode and REDbridge; a scratch `EDGEFAB_DATA` and a scratch REDcode project with one game mesh under `source\archive`. If a game is running, skip it: a press would open the box in it.

| Step | Do | Should see |
|---|---|---|
| 1 | **Game Assets**, filter `barrel_drum_a`, right-click the mesh | **View in Shadow Box** in the menu, beside View in REDcode. Press it: a warning, "EDGEfab: Start the game with REDnode and load a save to use the Shadow Box." with no other button |
| 2 | Right-click the mesh under **Meshes** in the Project view; press it there too | The same, and no **Pack and Play** button (that is for a file the game hasn't got) |
| 3 | **Add to Desk** on the drum, then right-click it on the Desk | The same |
| 4 | On the Desk, **Import a Model...** with any GLB, then right-click it; press **View in Shadow Box** | Offered (SB2 packs a made prop as a preview). Pressed: the same warning at once, and nothing packed (no progress notification, no `%LOCALAPPDATA%\EDGEfab\preview` folder made) |
| 5 | **Open a Game Car...**, a Type-66, then right-click it; press it | Offered; the same warning |

| Run | Date | Part | Build | Result |
|---|---|---|---|---|
| 1 | 2026-12-16 | C | `edgefab-0.2.1-cef99bf.vsix`, REDcode `cd3ccb2`, EDGEmat `a7c9ee2`, REDbridge 0.24.0 | **As expected, all 5 steps** (EDGEweb, by script; the game not running). Seen beside it: a second notification for under a second on every press, "... into the Shadow Box. The first time, the game asks you to allow EDGEfab (F10)", which with no game promises what can't happen. **Fixed the same day:** whether a game is there is asked first. Step 4 has changed since: SB2 offers it on a made prop |

## The Shadow Box, installed by EDGEfab

Built 2027-01-01 (settled the same day: EDGEfab offers it when it is first needed; core `shadowBoxInstall.ts`, `shadowBoxAssets.ts`). **View in Shadow Box** asks to install the box when it isn't in the game; an assistant has `fab_shadowbox` `install`, after asking. EDGEfab carries the app as text and makes the room's archive on this PC through REDbridge, so nothing packed is shipped. It goes into `red4ext\plugins\REDnode\apps\shadow-box`. EDGEfab brings its own install up to date later, and leaves one put there any other way (EDGEdeck, by hand) alone.

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build:edgemat`: `node scripts/boxinstall-check.mjs`. **Expected:** refused with no REDnode; every file in place, the archive read back; an older install of its own updated; another's left alone; nothing left behind after a failure.

**Part B, in VS Code and the game.** **Before:** the game closed, the box out of it (EDGEdeck's `edge-shadow-box` off and deployed, and no `shadow-box` folder in REDnode's apps).

| Step | Do | Should see |
|---|---|---|
| 1 | With the game closed, **View in Shadow Box** on a Desk prop | A question: the box isn't in the game yet, install it, with the folder it goes to. **Cancel**: nothing is made there |
| 2 | Start the game and load a save. **View in Shadow Box** again, allow EDGEfab in the game, **Install** | Seconds for the install, then it waits for the game to start the box |
| 3 | Allow what the box asks for in the game | The prop is in the box, with nothing pressed twice. If it has to be viewed once more, say so in Notes |
| 4 | Close the box, leave the game. In the folder's `rednode-app.json`, change the version to 0.1.9, then **View in Shadow Box** | A question to update from 0.1.9. **Update**: the file says the new version again, then the warning that the game isn't there |
| 5 | Delete the folder, turn EDGEdeck's `edge-shadow-box` on again and deploy; **View in Shadow Box** | No question, only the warning that the game isn't there |

| Run | Date | Build | Result |
|---|---|---|---|
| 1, part A | 2027-01-01 | main, as built; REDbridge 0.26.0 | **Pass**, 12 checks; the install takes 3 seconds. The room, its entity and the lamp are byte for byte what `make-assets.mjs` made before its work moved into the core |
| 1, part B | 2027-01-01 | `ef8387c` in a test VS Code 1.151, REDnode 0.107.6; EDGEweb | **Pass, all 5 steps.** 1: the question names the folder, Cancel makes nothing (run with the game open; closed is steps 4 and 5). 2: a few seconds, then it waited for the game to start the box. 3: the prop was in the box after one press; what the game asks wasn't seen, since it had been allowed before. 4: updated from 0.1.9 to 0.1.17 in 2 seconds, then the warning that the game isn't there. 5: EDGEdeck's own left untouched, with no question. **Found:** with no game folder in the settings, it said to install the box without saying how |
| 2, part A | 2027-01-01 | main with that mended | **Pass**, 13 checks. With no game folder known it names the setting, with **Open Settings**; the message itself not yet seen in VS Code |

## SB2: A Desk prop in the Shadow Box

Built 2026-12-16. **View in Shadow Box** on a prop made in EDGEfab, and on a weathered look of any prop, with no project needed: core `boxPreview.ts` builds its game files as Add to Project does, into a preview project of EDGEfab's own (`%LOCALAPPDATA%\EDGEfab\preview`, the last six kept), packs them as one archive, `edgefab_preview.archive`, and hands it to the box, which swaps it into the running game. The second time only a changed material is made again. With looks, VS Code asks which. MCP `fab_shadowbox`: `show` (a Desk prop, its look, or anything the game has; `beside` to compare), `view`, `state`, `close`. A car look of the modder's own isn't in it yet: its look file reaches the car through ArchiveXL, and whether that can be swapped in live isn't known.

**Part A, offline (Claude):** in `extensions/edgefab`, after `npm run build` and `npm run mcp:build`: `node scripts/shadowbox-check.mjs --edgemat <a bundle of EDGEmat's core>`. A crate made by the script is packed, packed again, renamed and weathered, and each archive is read back through REDbridge; then `fab_shadowbox` against a stand-in for REDnode's editor channel.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-16 | main, after the change; EDGEmat's core from `630958f` | **Pass, 18 of 18.** The crate (two plain colors) 1.1 s the first time, 0.1 s the second; a Tripo prop's textures take minutes the first time, as in Add to Project |
| 2 | 2026-12-29 | main after `c767a5c`; EDGEmat's core from its checkout (`50ae983`) | **Pass, 21 of 21**, and the box's own check 71 (another file under the same key takes its place and keeps the view) |

**Part B, in the game (the owner):**

**Before:** straight after the box's test, with the same F5 window and the game still running.

| Step | Do | Should see |
|---|---|---|
| 1 | On EDGEfab's Desk, right-click **crate** (the one with the handles) and choose **View in Shadow Box**. | **Look:** is it your crate, with its wood, frame and handles? |
| 2 | Now the same with **Neon vending Box2**. The first time takes a few minutes; VS Code shows how far it is. | **Look:** is it the vending machine, with its textures? |
| 3 | Zoom in on it and leave the box open. In VS Code, **Weather a Part...** on its body: **Rusty edges**, **Painted metal**. Then **View in Shadow Box** again and pick that look. | **Look:** is it the same view as before, now with rust on it? |

| Run of part B | Date | Result |
|---|---|---|
| 1 | 2026-12-29 | EDGEweb by script in the game, `383d8a3`, EDGEmat main `08f2a1e`, REDcode `01402c9`, REDnode 0.105.3, Shadow Box 0.1.11, on copies of the owner's props: **steps 1 and 2 as expected** (the vending machine about 4.5 minutes the first time). **Step 3 not as expected:** the rust is right, but the view went back to its start. Each look is an entity of its own, and the box knew the prop by its entity. Mended the same night: a Desk prop has one name in the box whatever look it shows (`boxKey`). To run again |
| 2 | 2026-12-29 | EDGEweb by script in the game, `2c962bc`: **step 3 as expected**, both ways (Harbour rust, then As it is) with the box left open. The box's own state said the same turn and distance each time (yaw 104, distance 2.508), and the pictures agree. **Every step has passed** |


## FVa4: The unlock script

Built 2026-12-15 (the owner: "yes, start on the unlock script"; core `carProject.ts`, `unlockScript`). The list in TweakDB only says which cars V can own: FVa4's first run had Claude make the car V's through REDnode, so a player of a released mod would have had no way to it.
- **Add to Project** writes `source\resources\r6\scripts\<mod>\edgefab_cars.reds`, one script per mod folder with every car look in it, made again with each look added or taken out. As a save's V arrives it makes each car V's that V hasn't got (`VehicleSystem.EnablePlayerVehicle`), so once per save; a car whose record isn't there (no TweakXL) is left alone. Needs redscript.
- **Off** with the setting `edgefab.unlockCars`, or `fab_vehicle_look` `unlock: false`, for a mod that gives the car some other way. Adding a look again through the MCP server without saying keeps its choice.
- Only what the game's own scripts have: one script that doesn't compile stops every mod's.

### Part A: offline (Claude)

**Steps:** from `extensions/edgefab`, after `npm run build`: `node scripts/carunlock-check.mjs` (`--game <folder>`, `--keep`, `--verbose`). It copies redscript's compiler and the game's script cache into a scratch folder and compiles there; the game folder is only read, and the copies go at the end.

**Expected:** the script compiles with the game's scripts alone, for two mods side by side (one named with a digit first, with awkward titles), and beside the scripts of the mods in the game; a script with a wrong name in it is seen to fail. `carproject-check.mjs` has the rest: the car named in the script, a look added without the unlock left out of it, nothing left when every look is out.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-15 | main, after the change; redscript 0.5.32, game 2.51 | **Pass, 5 of 5** (beside `r6\scripts`, ArchiveXL, Codeware, REDnode and TweakXL). The first version didn't compile: `GameInstance.GetSystemRequestsHandler`, for a main menu test, isn't in the game's own scripts. `carproject-check.mjs` 34 of 34, `annotations-check.mjs` passed, typecheck clean (extension and MCP server) |

### Part B: in the game (the owner)

**Before:** the game closed; EDGEdeck's `edgefab-fva4-car-look-test-2` deployed (the first one off). A save from before 2026-12-15, where V doesn't have the car. No REDnode call is needed.

| Step | Do | Should see |
|---|---|---|
| 1 | Start the game, stay a moment in the main menu, then load the older save | It starts and loads as usual, with no message about scripts |
| 2 | Open the phone's vehicle list | Type-66 "Night Rider" is there, with nothing else done |
| 3 | Call it | It arrives blue, rusty and dusty, with no flag on the roof |
| 4 | Get in and out on the driver's side, watching the door | **Look:** does the Militech logo stay on the door as it opens, with nothing floating in the air? (FVa4's step 2) |
| 5 | Save, load that save, open the list again | The car is there once |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-15 | main `b7335c4`, EDGEdeck's `edgefab-fva4-car-look-test-2`; game 2.51, redscript 0.5.32 | **Pass** (the owner, in the game: "FVa4 passes") |

## FVa3: A car look into a project

FVa3 built 2026-12-14 (core `carProject.ts`; plan.md, "FVa in stages"):
- **Add to Project...** in Change Look... on a look of the modder's own (REDcode's open project, else one picked; the car's name in the game asked, default the car's and the look's: `Type-66 "Night Rider"`), and MCP `fab_vehicle_look` `project`, `unproject`. **Add to Project Again...** and **Take Out of the Project...** when the look is in REDcode's open project.
- **The game's files stay as they are.** The look gets an `.app` of its own (`<mod>\vehicles\<car>\<look>\<look>.app`): a copy of the game look it was made from, each part showing what the modder's look shows (its mesh appearance, its chunk mask), a part turned off hidden by its chunk mask, its collision kept, each decal a component on a mesh of its own bound to its part. REDbridge rebuilds the look's `compiledData` from its components on write.
- **The paint:** each changed setup an `.mlsetup` of the look's own; a weathered mask set an `.mlmask` with every layer at the set's largest size (layers named `_0`, `_1`, ...: WolvenKit adds a white layer 0 of its own when the first name doesn't end in `_0`, found by the check).
- **The meshes:** a patch per game mesh whose paint changed (11 on the Type-66: body, doors, hood, trunk, mirrors, back bumper, fuel cap), holding a new appearance (`<mod>_<look>__<appearance>`) whose paint entries are new materials (copies of the game's, on the look's setup and mask), no shape. ArchiveXL's resource patching adds it to the game's mesh (the RedModding wiki: appearances only, new material names, ArchiveXL 1.14).
- **The decals:** each a mesh imported over F1's template, on the decal's `.mi`, its patch moved from the car's space into its part's, so it moves with a door.
- **The car:** an `.ent` patch holding the looks' entries (no components); the `.xl` (`source\resources\<project>.edgefab.archive.xl`) naming every patch and EDGEfab's texts file; a TweakXL YAML (`r6\tweaks\<mod>\edgefab_cars.yaml`) with a `Vehicle` record per look copied from the car's (`$base`), its `appearanceName` and `displayName` (`LocKey#` of EDGEfab's own text, as EDGEhack writes them), and `!append-once` on `Vehicle.vehicle_list.list`. All of EDGEfab's own: no other tool's `.xl`, texts or YAML is touched.
- A second look or car joins the first; adding again replaces; taking out leaves no file or folder behind.
- **Seen in the game 2026-12-15 (FVa4):** the patches, the look's `.app`, the record and the phone's list. Since then a part turned off is always hidden by its chunk mask (the game switches a disabled one back on). **Not yet:** a part off that has collision, the far stand-in and the far levels' dust masks looked at closely, the paint shop with a look it doesn't know.

### Part A: offline (Claude)

**Steps:**
1. `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`.
2. From `extensions/edgefab`: `node scripts/carproject-check.mjs` (`--keep`, `--verbose`, `--no-mcp`).

It needs the game's files, not the game running. A scratch Desk (`EDGEFAB_DATA`) and a scratch project, never the modder's. About 2 minutes.

**Expected (the Type-66 Jen Rowley, a look "Night Rider": dark blue by words, Dust over the paint, Militech 01 on the front left door, the roof's flag sticker off; added to a scratch project `carcheck`):**
- A game look refused. Names: `quadra_type66__basic_night_rider`, `Vehicle.v_sport2_quadra_type66_player_carcheck_night_rider`, `Type-66 "Night Rider"`.
- **The .app** read back: one look, `night_rider`; the body and doors on their patches' appearances in components and compiledData; the flag sticker hidden by its chunk mask; the decal bound to `door_fl_a` on its own mesh; 93 components (the game look's 92 and the decal).
- **The paint's `.mlsetup`** reads back as a setup; **the `.mlmask`** exports back with every layer (20) at one size (1024²), the dust layer as baked (mean difference under 1.5/255; the format's compression moves single pixels).
- **The patches:** the body's and the doors'; the body's has one appearance on new materials, its paint on the look's setup and mask, its other submeshes on the game's materials, no shape.
- **The decal's mesh** on the decal's `.mi`, in the door's space where the patch was (within 5 cm).
- **The `.ent` patch** holds the look's entry only; **the `.xl`** names each patch into its game file and the texts; **the YAML** copies the record with the look, its name and the list; **the texts** hold the name.
- A second look (from urban 01, unchanged: no patches) joins the first in the `.ent` patch and the YAML, the `.ent` patch named once in the `.xl`; Night Rider again replaces itself with the same files; one taken out leaves the other; both out leave no file or folder.
- **Through the MCP server:** `project` and `unproject`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | main, after the change | **Pass, 31 of 31.** Opened in 35 s, added in 5 s (41 files: the `.app`, 11 patch meshes, the `.mlsetup`, the `.mlmask` and its 20 layers, the decal's mesh; and the four shared files). The dust layer back with a mean difference of 0.40/255 (worst 25, the format's compression). Earlier runs found the `.mlmask` with 21 layers (zero-padded names made WolvenKit add a white layer 0), fixed. Before the build, REDbridge was checked to write a patch mesh with only new materials (3.5 KB), an `.app` with one look (its `compiledData` rebuilt from the components) and an `.ent` patch with one entry (835 bytes), each read back. Also on this build: `carlook-check.mjs` 49 of 49, `vehicle-check.mjs` 27 of 27, `carweather-check.mjs` 32 of 32, `cardecal-check.mjs` 23 of 23, `annotations-check.mjs` passed, typecheck clean (extension and MCP server) |

### Part B: in VS Code (by script or the owner)

With a build of main (`dist/edgefab-0.2.1-b2f7a54.vsix` or later) and REDcode main (its Pack and Reveal in REDcode), a new empty scratch REDcode project open, and the Type-66 Jen Rowley on the Desk. FVa2's tests end by taking their changes off, so first make a look **Showroom** from jen rowley with all three: **Paint...** the body dark blue, **Weather the Paint...** with **Dust on top** only, **Put a Decal On...** militech 01 on the front left door from the left (or through the MCP server: `fab_vehicle_look` `new`, `paint`, `weather`, `decal` with `draw: false`). No EDGEmat needed (EDGEfab carries EDGEmat's core); REDbridge is REDcode's. A scratch `EDGEFAB_DATA` or the modder's own Desk. Step 3's question is the one Look.

| Step | Do | Expected |
|---|---|---|
| 1 | **Change Look...** on the car, pick **Showroom** | The list starts with **Add to Project...** ("a car of its own in the game, the game's files left as they are") |
| 2 | **Add to Project...**; keep the name it offers | Progress, then a message: the look "is in <project> as the car Vehicle.v_sport2_quadra_type66_player_<project>_<look> ("Type-66 "<look>"")", how many game meshes take its paint through ArchiveXL, "needs ArchiveXL and TweakXL"; buttons **Pack and Play** and **Reveal in REDcode** |
| 3 | **Reveal in REDcode** | REDcode's project view shows the look's `.app` under `<project>\vehicles\v_sport2_quadra_type66_basic_01\<look>\`, beside its `.mlsetup`, `.mlmask`, patch meshes and a `decals` folder. **Look:** are the `.xl` and `r6\tweaks\<project>\edgefab_cars.yaml` under the project's resources? |
| 4 | REDcode's **Pack** (not Play) | Packs without errors; the packed folder has the project's archive with `<project>.edgefab.archive.xl` beside it in `archive\pc\mod`, and `r6\tweaks\<project>\edgefab_cars.yaml` |
| 5 | **Change Look...**, the same look | The list starts with **Add to Project Again...** ("in <project>: carry the changes over") and **Take Out of the Project...** |
| 6 | **Take Out of the Project...**, **Take Out** | "... is out of <project>: N files gone. It stays on the Desk."; the project has no `vehicles` folder, `.xl` or `edgefab_cars.yaml` left |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | `dist/edgefab-0.2.1-b2f7a54.vsix` (EDGEweb by script: REDcode main `cd3ccb2`, REDbridge 0.24.0, EDGEmat off, a scratch profile and Desk, a scratch project `carshow`, no key, no game) | **All 6 as expected.** The look Showroom made through the menus (its doors stayed red: Change a look's step 3 fault, fixed 2026-12-15). Step 2: "Showroom is in carshow as the car Vehicle.v_sport2_quadra_type66_player_carshow_showroom ("Type-66 "Showroom""). 11 game meshes take its paint through ArchiveXL; ..." Step 3: `showroom.app` revealed beside four `.mlsetup`, the `.mlmask`, 11 patch meshes and `decals`; the project's resources hold `carshow.edgefab.archive.xl` and `r6\tweaks\carshow\edgefab_cars.yaml` (the picture shows both); its **Look** goes to the owner (EF11). Step 4: "packed carshow: 20 file(s) into carshow.archive, with 1 ArchiveXL file and 1 resource file", the `.xl` beside the archive. Step 6: 41 files gone, `source` left with its empty `archive` and `raw`. The owner answered step 3's Look on 2026-12-26: "Yes" (the `.xl` and `edgefab_cars.yaml` under the project's resources). **Pass** |

## FVa2: Decals on a car

FVa2's second step, decals, built 2026-12-14 (core `carDecal.ts`, FMb's `makePatch` and `decalPicture`, `vehicle.ts`'s `showLook`; plan.md, "FVa in stages"):
- **Put a Decal On...** in Change Look... on a look of the modder's own, and MCP `fab_vehicle_look` `decal`, `undecal`. A part (body, doors, hood, trunk, extras, glass, lights, wheels), one of the game's 99 mesh decals (FMb's list), the side, the spot as you look at that side, the size (20, 40 or 80 cm, or another width).
- **The car's own left and right**: a car's left is the driver's, as its parts are named (front left door); FMb's "as you face its front" put the first decal for the left door's outside on its inside, coming in from the right. The top (default for the hood, roof and trunk) as seen from in front of the car, where a hood's picture reads upright.
- A patch of the part's surface, lifted 2 mm, in the car's space (FMb's), kept in `looks\<look>\decals\` with its preview picture; drawn in the look's view (each a node, `decal_N`), not in the game's looks; a part off hides its decals. Unlike weathering it adds no layer to the paint.
- **The body has openings** where the doors, hood and trunk sit: a spot where the part isn't is refused naming the part that is there ("the front left door is"), from the model's triangles, which now remember the node they came from (`Model.nodeOf`). A spot behind another part (a tire), in a recess, or partly behind the part's own surface is placed with a note naming it.
- **Take a Decal Off...** (one, or all); a look made from it keeps its decals; Start Over takes them off.
- **Also:** a car's view is drawn again before placing or weathering when the look changed since it was drawn (`shownKey`): the check found a decal placed against a view drawn with the door off.
- **Not yet:** placing by a click in the 3D view; the modder's own pictures (EDGEmat #23). Into a project: FVa3 (each patch a mesh of its own bound to its part), built 2026-12-14.

### Part A: offline (Claude)

**Steps:**
1. `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`.
2. From `extensions/edgefab`: `node scripts/cardecal-check.mjs` (`--keep`, `--verbose`, `--no-mcp`).

It needs the game's files, not the game running. A scratch Desk (`EDGEFAB_DATA`), never the modder's. About 2 minutes.

**Expected (the Type-66 Jen Rowley, a look "Tagged" made from it):**
- The game's decals read (99). A game look refused; a part the car hasn't refused; the body's left where the door sits refused, naming the front left door.
- Militech 01 on the front left door from the left, 40 cm: on its outside (the patch's middle at X below -0.7, the car's own left), nothing in front, its picture kept; on the front right door from the right, at X above 0.7. Arasaka 01 on the hood with no side given: from the top, near the hood's front. On the body by the front wheel: placed, the front left tire named in front of it.
- Said in plain words ("Decal militech 01 on the front left door (left, 40 × 40 cm)"); drawn in the look, a node per decal, none in the Jen Rowley; the door off hides its decal and refuses a new one; a look from it copies them; off by id, an unknown id said, all off; Start Over takes them off.
- **Through the MCP server:** `decal` on the trunk (from the top by default), `decal` where the door is (the door named), `undecal`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | main, after the change | **Pass, 23 of 23** (second run: the first found the MCP call placing against a view drawn with the door off, so a view is now drawn again when its look changed). Opened in 40 s; each decal placed in 0.2 s. Before the check, a probe on a kept car found the sides mirrored (FMb's "as you face its front"), fixed for cars; rendered in Blender and looked at from the left and above: the decal on the front left door's outside, the hood's label flat on the hood. Also on this build: `carweather-check.mjs` 32 of 32, `carlook-check.mjs` 49 of 49, `decal-check.mjs` (FMb, without `--edgemat`) passed, `weather-check.mjs` (FMa) passed, `annotations-check.mjs` passed, typecheck clean (extension and MCP server) |

### Part B: in VS Code (by script or the owner)

With a build of main and REDcode, and the Type-66 Jen Rowley on the Desk. A scratch `EDGEFAB_DATA` or the modder's own Desk.

| Step | Do | Expected |
|---|---|---|
| 1 | **Change Look...** on the car; make a look **Tagged** from jen rowley (or pick it) | The list has **Put a Decal On...** ("one of the game's decals on a part") |
| 2 | **Put a Decal On...**, **body**, type `militech`, pick **militech 01**, **Left side**, **Middle**, **Medium** | Refused in plain words: "The body isn't there from the left at that spot: the front left door is. ..." |
| 3 | **Change Look...**, **Tagged**, **Put a Decal On...**, **front left door**, **militech 01**, **Left side**, **Middle**, **Medium** | Drawn again; the message names "militech 01 on the front left door (left, 40 × 40 cm)". **Look:** is the Militech logo on the outside of the driver's door (the car's left), upright? |
| 4 | **Change Again...**, **Put a Decal On...**, **hood** | The sides list **Top** first. Pick **Top**, **Lower middle**, **Small**: drawn on the front of the hood |
| 5 | Expand the car on the Desk | Tagged's line names both decals |
| 6 | **Switch Look...** to **jen rowley** | No decals |
| 7 | **Change Look...**, **Tagged**, **Take a Decal Off...**, **All of them** | Drawn without them; the menu no longer offers Take a Decal Off |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | `dist/edgefab-0.2.1-b2f7a54.vsix` (EDGEweb by script: REDcode main `cd3ccb2`, REDbridge 0.24.0, EDGEmat off, a scratch profile and Desk, no key, no game) | **All 7 as expected.** Step 2 refused, naming the front left door. Step 3: "militech 01 on the front left door (left, 40 × 40 cm)"; the script saw the logo upright on the driver's door, its left edge under the door's "01"; its **Look** goes to the owner (EF11). Step 4: Top first, placed with the recess note (6 cm back from the top of the hood). Steps 5 to 7 as written. The owner answered step 3's Look on 2026-12-26: "Yes" (the logo on the outside of the driver's door, upright). **Pass** |

## FVa2: Weathering on a car

FVa2's second step, built 2026-12-14 (core `carWeather.ts`, `vehicle.ts`'s `weatheredMasks`, weather.ts's bake; plan.md, "FVa in stages"):
- **Weather the Paint...** in Change Look... on a look of the modder's own, and MCP `fab_vehicle_look` `weathering`, `weather`, `unweather`. Which paint (the body's first: the paints worn on the outside, by the mask set they read), the kinds or a recipe (as Weather a Part asks), how much.
- **A car's paint has no room for new layers**: the Type-66's setups and its mask set hold 20, the most the layered material takes. So each kind takes over one of the paint's own dust or grime layers (a layer that is dust or grime in every setup reading the mask set; the Type-66's 17 and 18, "dust light"), and the paint takes as many kinds as it has such layers. More kinds than that are refused, naming the room; a recipe is cut to it, and the message says what was left out.
- Each kind's mask is baked from the car's shape (the look's view, drawn first if another look is shown) over every panel that reads the mask set (body, hood, trunk, back bumper, mirrors, fuel cap, the doors), at the set's largest layer size (1024² on the Type-66; baked at 512² and scaled up until 2026-12-15, soft in the game), so FVa3 can write the set at one size (REDbridge #29). The taken layers get the kind's surface, **worn as the game's own cars wear it** (since 2026-12-15, FVa4's first run: tiling, color, strength and microblend read from its vehicle setups; before, the dust layer's flat 0.01 tiling was kept and the colors were guesses from EDGEmat's preview, so the game showed blurred rust and white dust), in every setup on the set (the body's, the doors' twin, the inner door panels'), kept as paint edits beside the paint's; painting by words after keeps them. A far level of detail's mask set (`type66_ext01_masksset_lod.mlmask`, with the same setups) is folded into the main one and recorded (`lods`): until FVa3 writes it, those levels would show the weathered surfaces through the game's dust masks.
- The view draws the weathered masks through EDGEmat's `compositeSetup` (a copy of the game's mask set with the taken layers replaced); the game's looks stay clean. **Take the Weathering Off** puts the layers back as the game has them; a setup only the weathering changed goes back whole. Paint Back as the Game Has It takes the paint's weathering with it; Start Over takes it off; a look made from a weathered look keeps its masks.
- **Paint** after weathering: the paint's layers are read through the weathered masks, the weathered layers listed last and marked ("Weathering, Rusty edges: ..."), and Paint's main color skips them (found by the check: a rust layer fully on through the game's dust mask looked biggest, and "dark blue" went onto it).
- **Also changed:** weather.ts's streaks find the edge above each texel by columns (x and z, sorted by height), about four times faster on the car with the same masks; FMa's check passes on it.
- **Not yet:** a paint with no dust layers of its own, a look into a project (FVa3). Decals: their own section above.

### Part A: offline (Claude)

**Steps:**
1. `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`.
2. From `extensions/edgefab`: `node scripts/carweather-check.mjs` (`--keep` keeps the scratch Desk, `--verbose` the log, `--no-mcp` skips the MCP server).

It needs the game's files, not the game running, and EDGEmat's core from npm. A scratch Desk (`EDGEFAB_DATA`), never the modder's.

**Expected (the Type-66 Jen Rowley, a look "Barn Find" made from it):**
- **The paints:** the body's first, on `type66__ext01.mlmask`, read by `special_ext_01` and `special_ext_01b` (and the inner door panels'), its room layers 17 and 18 ("dust light 01 50"); the deathrace bumper's paint its own (`type66_sampson__ext01`). A game look refused; more kinds than the room refused, naming it.
- **Weathered** with Rusty edges and Dust on top: on layers 17 and 18, masks 1024², each covering somewhere but not everywhere; both setups changed, the taken layers on the kinds' surfaces (`rust_thick_rough` at 1, tiled 27.69; `dust_light` at 0.56, tiled 103.39), in the colors the game's cars give them, the edits weathering's alone; said in plain words ("Weathering on type66__ext01 ...: Rusty edges (layer 17, was dust light 01 50), ...").
- **Drawn:** the body's paint picture changes in places, not everywhere; the Jen Rowley drawn again unchanged.
- **A recipe** (Harbour rust, three kinds): cut to two, said; one weathering on the paint, the recipe named. **Painting** dark blue after goes to the main color (layer 0) and keeps the rust layer; the paint's layers list the weathered ones last, marked. **A look from it** keeps the weathering, its masks copied.
- **Off:** layers back to dust, the body keeps its blue edit, the doors' weathering-only edit goes, the masks go; off again says it isn't weathered. Paint Back on the copy takes its weathering; Start Over takes it off.
- **Through the MCP server:** `fab_vehicle_look` `weathering` (the room), `weather` dust, `unweather`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | main, after the change | **Pass, 32 of 32** (fifth run: the first, on a 3D search for streaks, baked for minutes and was stopped, the search changed to columns; the second found the far-detail `_lod` mask sets listed as paints of their own, folded in, and the check's MCP server path wrong; the third found Paint after weathering painting the rust layer, fixed, with a check for it; the fourth, the check's color words too strict, made a check on the colors' values). Opened in 41 s; weathered in 16 s (Rusty edges 31.7% of the paint, Dust on top 13.2%, baked at 512², written at 1024²); drawn in 20 s, the body's paint picture 82,34,24 → 97,52,42; the Jen Rowley drawn again unchanged. Rendered in Blender (Workbench) and looked at: red with brown rust along panel edges and lower sides, light dust on the roof, hood and trunk; before the colors fix the top was black. Also on this build: `carlook-check.mjs` 49 of 49, `vehicle-check.mjs` passed, `weather-check.mjs` (FMa) passed, `annotations-check.mjs` passed, typecheck clean (extension and MCP server) |

### Part B: in VS Code (by script or the owner)

With a build of main and REDcode (for REDbridge and the 3D view), and the Type-66 Jen Rowley on the Desk. A scratch `EDGEFAB_DATA` or the modder's own Desk; the game's files are only read.

| Step | Do | Expected |
|---|---|---|
| 1 | **Change Look...** on the car; make a look **Barn Find** from jen rowley (or pick it if made) | The list has **Weather the Paint...** ("rust, grime and dust, in place of the paint's own dust") |
| 2 | **Weather the Paint...** | If the car has several paints to weather, a list with the body's first ("special ext 01 (fuel cap, body, ...)", "room for 2"). Then "how to weather": **Pick the kinds...** ("up to 2, one in place of each of the paint's own dust light 01 50 and dust light 01 50"), your recipes, starter recipes (those with three kinds say "its first 2 kinds only") |
| 3 | **Pick the kinds...**: tick **Rusty edges** and **Dust on top** (two are ticked to start), **Medium** | "EDGEfab: weathering the paint (a minute or two)", then the car in 3D. **Look:** is the red paint rusty along the panels' edges and dusty on the hood, roof and trunk lid, on the doors as on the body? The message names both setups and the two layers |
| 4 | **Change Again...**, **Weather the Paint...**, **Pick the kinds...**, tick three | "This paint has room for 2 kinds of weathering ...: pick 2 or fewer." Nothing changes |
| 5 | **Change Again...**, **Weather the Paint...**, the starter **Harbour rust** | Drawn again; the message says Grime in the corners was left out. Expand the car on the Desk: Barn Find's tooltip names "Weathering on type66__ext01 ..., Harbour rust" |
| 6 | **Switch Look...** to **jen rowley** | Red and clean, as the game has it |
| 7 | **Change Look...**, **Barn Find**, **Take the Weathering Off** | Drawn clean red again; the menu no longer offers Take the Weathering Off |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-14 | `dist/edgefab-0.2.1-b2f7a54.vsix` (EDGEweb by script: REDcode main `cd3ccb2`, REDbridge 0.24.0, EDGEmat off, a scratch profile and Desk, no key, no game) | **All 7 as expected.** Step 2's list read "special_ext_01 (fuel cap, body, back bumper, front left door, ...), room for 2", with underscores (spaces since 2026-12-15). Step 3 weathered in 33 s; the message names special_ext_01, special_ext_01b, suburban_ext01 and suburban_ext02, each "layer 17 Rusty edges, layer 18 Dust on top"; its **Look** goes to the owner (EF11). Step 4 refused, naming the room; step 5 left out Grime in the corners, the tooltip names Harbour rust (a starter asks no amount: its own); step 7 back to dust light. The owner answered step 3's Look on 2026-12-26: "Yes" (rusty along the panels' edges, dusty on the hood, roof and trunk lid, the doors as the body). **Pass** |

## FVa2: Change a look

FVa2, built 2026-12-13 (core `carLook.ts`, `vehicle.ts`'s `showLook`; plan.md, "FVa in stages"):
- **Change Look...** on a car on the Desk (the pencil, and its menu) works on looks of the modder's own. The game's looks stay as they are: the first time, it makes one, **New Look from** the look shown (or another look), named in plain words ("Night Rider") and in the game as the car names its own (`quadra_type66__basic_night_rider`). It is kept in `vehicle.json` beside the game's looks.
- **Paint...**: the layered paints the look's parts wear (each an `.mlsetup` shared by the parts that wear it, the body's first), a layer (biggest first: the first is the main color), then a color in words or #rrggbb, or a surface in words, through EDGEmat's core (`patchFromWords`, `applyLayerEdit`: the surface's closest color preset, as `mat_edit`). The edited setup is kept as WolvenKit JSON in `looks\<look>\`; the game's is only read. The view draws it through `renderMaterials`'s `live` hook (the edited setup's color map in place of the game's); kept renders name the paint they were drawn with.
- A paint's twin setups change with it (2026-12-14): the same name but a last letter (`special_ext_01b`, the doors', beside `special_ext_01`), on their layer of the same surface, however the paint was named (since 2026-12-15: Paint's menu names the setup, and part B run 2 found the doors red); the menu lists them as one paint ("with special ext 01b"); only MCP `alone` changes one setup alone.
- **Paint Like Another Look...** (every part shows what it shows in that look), **Another Appearance on a Part...** (other parts on the same mesh follow), **Stickers, Stripes and Decals...** (ticked pieces show; the part's chunk mask, as the game hides them per look; **The Whole Car** first, since 2026-12-14: every part's, and parts that are stickers themselves, turned off as parts), **Parts On or Off...** (since 2026-12-14 what hangs on the part follows: parts bound to it, and parts on its slot but the shared `Base`; `bind` recorded per part when a car is opened, so a car opened before needs opening again), **Paint Back as the Game Has It**, **Start Over from** the look it was made from.
- After each change the look is drawn again and opens in 3D, with **Change Again...**. The Desk lists "Your look: ..." with its changes in plain words; **Switch Look...** marks them "yours"; **Delete a Look...** deletes one (the game's can't be).
- MCP `fab_vehicle_look` (`new`, `paints`, `paint`, `unpaint`, `pieces`, `change` with `appearance`, `part`, `pieces`, `like`, `reset`, `delete`); `fab_vehicle` `describe` marks the modder's looks with their changes.
- **Not yet:** a look into a project (FVa3). Weathering and decals, built 2026-12-14, have their own sections above.

**What was read first** (2026-12-13, game 2.5, the Type-66): each look's body paint is its own `.mlsetup` on `vehicle_destr_blendshape.mt` (`special_ext_01`, `urban_ext01`, `rogue_ext01`, ...), all through one mask set (`type66__ext01.mlmask`); stickers, stripes (`stripes_black`, `stripes_gold`), decals and branding are their own materials on their own submeshes (`vehicle_mesh_decal.mt`, `metal_base`). The Jen Rowley's main paint is layer 0 (`plastic tech hq 01 30`, 34% of the mask), with dust layers over it. The Type-66 Jen Rowley wears 15 layered setups (body, interior, tires, rims, engine, chassis, pedals, ...).

### Part A: offline (Claude)

**Steps:**
1. `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`.
2. From `extensions/edgefab`: `node scripts/carlook-check.mjs` (`--keep` keeps the scratch Desk, `--verbose` the log and each body material's color).

It needs the game's files, not the game running, and EDGEmat's core from npm. A scratch Desk (`EDGEFAB_DATA`), never the modder's. About 5 minutes.

**Expected (the Type-66 Jen Rowley):**
- **A new look** "Night Rider" from jen rowley: named `quadra_type66__basic_night_rider`, its parts the Jen Rowley's, kept beside the game's looks, found by its plain name. The same name again is refused; a game look can't be changed or deleted.
- **Its paints:** the body's first (`special_ext_01.mlsetup`, on 7 parts), its layers biggest first.
- **Paint:** before any change it draws as the Jen Rowley (red, about 82,34,24). Color "blue" goes to the main layer (layer 0), kept in `looks\night_rider\`; drawn, the body's paint is blue; the Jen Rowley drawn again is still red. The doors' twin setup (`special_ext_01b`) painted with it: the front left door drawn blue, the Jen Rowley's still red.
- **Pieces:** the body's appearances listed (it shows `special_01`), decals among its pieces; decals off changes the body's chunk mask and draws fewer pieces; off twice says so; a piece it hasn't is refused. **The whole car:** stickers on 21 parts, the door number stickers among them; off on the whole car (the doors' too, the number stickers as parts), and back on with every mask as the Jen Rowley has it; a piece no part has is refused.
- **What hangs on a part:** on the front left door its mirror and number sticker; nothing on the shared `Base` slot follows the body (the engine, interior, windscreen). The hood off takes the deathrace piece with it, and back on.
- **Parts and appearances:** the hood off is not drawn; the body shows `urban_01`; an appearance the mesh hasn't is refused; painted like the Rogue, the body shows `rogue_01`; the changes listed in plain words.
- **From a look, reset, delete:** a look made from the Night Rider keeps its paint as its own copy; reset puts the Night Rider back as the Jen Rowley with its paint gone; Paint Back works; a deleted look's folder goes, the view back on the look it came from.
- **Through the MCP server:** `fab_vehicle_look` `new` (from urban_01, "From MCP"), `paints` (`urban_ext01.mlsetup` first), `paint` color "dark green" (drawn, the body green), `pieces`, `change` stickers off, `pieces` and `change` decals off with no part (the whole car), a game look refused, `delete`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-13 | main, after the change | **Pass, 35 of 35** (after one fix to the check itself: it first measured the body's biggest picture, the stickers' sheet, not its paint). Opened in 63 s; the paints read in 24 s; the Night Rider drawn blue in 36 s (body paint 31,53,89, the Jen Rowley still 82,34,24); "blue" went to the surface's closest preset `7c4101_null`; decals off: 10 pieces drawn on the body against 12; "From MCP" painted dark green through the MCP server, 30,60,29. Also on this build: `vehicle-check.mjs` (FVa1, after `showLook`'s change), `annotations-check.mjs` 20 checks (19 tools), typecheck clean (extension and MCP server) |
| 2 | 2026-12-14 | main, with part B run 1's three fixes | **Pass, 49 of 49** (third try: the first found turning stickers back on left the door number stickers hidden, their own sticker submesh masked as well as the part off, fixed; the second, the check expecting no masks where the Jen Rowley's own door has one, the check fixed). Blue on the body and on the doors (front left door 27,44,73), both still red on the Jen Rowley (82,34,24; door 69,29,21); stickers off and on over the whole car, 21 changes each way; the hood off with its deathrace piece. Opened in 40 s, the paint drawn in 20 s. Typecheck clean (extension and MCP server) |

### Part B: in VS Code (by script or the owner)

With a build of main and REDcode (for REDbridge and the 3D view), and the Type-66 Jen Rowley on the Desk (FVa1's part B, or Open a Game Car...). A scratch `EDGEFAB_DATA` or the modder's own Desk; the game's files are only read.

| Step | Do | Expected |
|---|---|---|
| 1 | Right-click the car on the Desk | **Change Look...** and **Delete a Look...** beside Switch Look...; inline, a pencil beside the eye and the paint can |
| 2 | The car shows jen rowley (**Switch Look...** to it first if not). **Change Look...** (no looks of yours yet) | Asks the new look's name, "A new look of Type-66 "Jen Rowley", from jen rowley". Type `Night Rider`. Then a list: Add to Project..., Paint..., Paint Like Another Look..., Another Appearance on a Part..., Stickers, Stripes and Decals..., Parts On or Off..., Weather the Paint..., Put a Decal On..., Start Over from jen rowley |
| 3 | **Paint...**; pick the first paint, then the first layer, **Color...**, type `blue` | The paints listed, the body's first (special ext 01, "9 parts, with special ext 01b", the parts named under it, the doors among them); its layers, "The main color: red plastic tech hq 01 30" first. Then about a minute, then the 3D view opens on the car with a blue body **and blue doors** (the doors wear the same paint as their own setup, special ext 01b, painted with it; the stickers, rims and lights as before). The message names both changes ("special_ext_01, layer 0: color blue"; "special_ext_01b (front left door, front right door), layer 0: color blue") and the preset it chose, with **Change Again...** |
| 4 | Expand the car on the Desk | "Look shown: Night Rider", "27 looks in the game" (the game's only), "Your look: Night Rider, 1 change from jen rowley" (its tooltip names the change) |
| 5 | **Change Again...**, **Stickers, Stripes and Decals...**, pick **The Whole Car** (first in the list) | The car's pieces, ticked, each with the parts that have them: stickers, branding, stripes, decals. Untick **decals** and **stickers**, OK. Drawn again: the white roundels on the trunk, the white door numbers and the other stickers gone, the paint still blue. (Picking one part, such as **body**, changes only that part, as before) |
| 6 | **Change Look...**, pick **Night Rider**, **Parts On or Off...**, untick **hood** | "hood off, with hood deathrace". Drawn without its hood and without the red deathrace piece that sits on it |
| 7 | **Switch Look...** | The looks in words, Night Rider marked "yours, shown now". Pick **jen rowley**: red, its door number and stickers back |
| 8 | **Change Look...**, **Night Rider**, **Start Over from jen rowley**, confirm | Drawn red again, as the Jen Rowley. Then **Delete a Look...**, **Night Rider**, confirm: gone from the Desk's lines and Switch Look |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-13 | `c72b37d` (EDGEweb by script, with EDGEmat main `093232b`, a scratch profile and Desk, no key, the game not running) | **All 8 steps as written.** Step 2 started from a list "Start the new look from" (the scratch Desk's car showed urban 01, left so by FVa1's run); jen rowley picked, then as expected. Step 3 drawn in 36 s. **Three things a modder would read as faults, fixed 2026-12-14:** (a) step 3, the doors stayed red: they wear the body's paint as their own setup, `special_ext_01b`, which Paint left alone; now a paint's twin setups (the same name but a last letter) change with it, on their layer of the same surface. (b) Step 5, the white marks on the door stayed: they are on the door, not the body (its own stickers, and the door number stickers, parts of their own); now **The Whole Car** comes first, every part's pieces and the parts that are stickers. (c) Step 6, the red "hood deathrace" piece stayed: it is a part of its own on the hood's slot (`vehicle_slots/hood_a`); now a part off takes what hangs on it (bound to it, or on its slot; not the shared `Base` slot). Steps 2, 3, 5 and 6 rewritten for them; 3, 5 and 6 to run again. Pictures of steps 3 and 7 to the owner |
| 2 | 2026-12-14 | `dist/edgefab-0.2.1-b2f7a54.vsix` (EDGEweb by script: REDcode main `cd3ccb2`, REDbridge 0.24.0, EDGEmat off, a scratch profile and Desk, no key, no game) | Steps 3, 5 and 6. **Step 3 failed:** the body blue, the doors red; one change named (`special_ext_01`). The cause: Paint's menu names the paint by its setup, and a paint named by its setup skipped its twins (meant for MCP callers naming one setup). **Fixed 2026-12-15:** twins always follow, only MCP `alone` changes one setup alone; the menu lists a paint with its twins as one row; part A paints by the setup's name now (49 of 49, the doors blue). Also seen: with no look of the modder's yet, step 2 asked "Start the new look from" first (the shortcut picked the wrong item), fixed. **Step 5 as expected** (The Whole Car first; decals and stickers off: the door numbers and small stickers gone, the trunk's roundels plain grey discs, the paint still blue). **Step 6 as expected** ("hood off, with hood deathrace", drawn without both). Step 3 to run again |
| 3 | 2026-12-15 | `dist/edgefab-0.2.1-a79c44d.vsix` (EDGEweb by script, a fresh scratch Desk with no look of its own) | Steps 2 and 3. **Step 2 as expected:** straight to the name box ("A new look of Type-66 "Jen Rowley", from jen rowley"), no "Start the new look from"; the list then had Add to Project..., Weather the Paint... and Put a Decal On... beside the six written (step 2 rewritten to name them). **Step 3 as expected:** the first paint row "special ext 01, 9 parts, with special ext 01b", no row of its own for special ext 01b; the main color "red plastic tech hq 01 30, layer 0, 34% of it"; drawn in 36 s, the body and both doors blue; the message names special_ext_01 and special_ext_01b (front left door, front right door). With run 1's steps 1, 4, 7, 8 and run 2's 5 and 6, every step has passed: **part B passes** |

## FVa1: Open a Car

FVa1, built 2026-12-11 (core `vehicle.ts`; plan.md, "FVa in stages"):
- **Open a Game Car...** on the Desk finds a car by its name in the game (TweakDB's Vehicle records, their names resolved) and puts it on the Desk as a `<name>.vehicle.asset` item with every look its `.ent` lists.
- Each look's parts (the `.app` look's mesh components and the `.ent`'s own) are placed in the car's space: up each part's binding to a slot of `vehicle_slots`, its bone in the deformation rig, then its own `localTransform`; or to another part.
- One look is drawn whole in `view.glb`: each mesh exported once (its most detailed level, kept in `meshes\`), its submeshes as the part's chunk mask shows them, each with its material from the part's mesh appearance, rendered by EDGEmat's core `renderMaterials` (kept once each by their content in `textures\`), else a plain color by kind. Shadow meshes, the far proxy and `fx_cutout` are left out.
- **Switch Look...** draws another look; meshes and renders already made are kept.
- The parts are listed by group in plain words (body, glass, wheels, lights, interior, stickers and extras).
- The game's files are only read. MCP `fab_vehicle` (`find`, `open`, `look`, `describe`); `fab_desk` lists the cars.

**What was read first** (2026-12-11, game 2.5, through REDbridge; the full table is plan.md's "FVa in stages"): the Type-66's record `Vehicle.v_sport2_quadra_type66_player`, its `.ent` (27 looks, `vehicle_slots` with 50 slots, `deformation_rig` and `vehicle_rig`), its `.app` (22 looks, 92 components in `jen_rowley`), the deformation rig (48 bones), the bounding boxes of the door, hood, wheel and body meshes (each in its bone's space), and the body's appearances (the paint a layered material per look). The record's `excludedComponentsGeneric` names every rim, the deathrace bumpers and hood; applying it took the rims off a car that has them in the game, so it is kept in the record and not applied (what the game uses it for is unverified).

### Part A: offline (Claude)

**Steps:**
1. `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`.
2. From `extensions/edgefab`: `node scripts/vehicle-check.mjs`. `--words "<car>"` tries another car (its second look is shown next), `--look <look>` picks the second look, `--plain` skips the rendering, `--keep` keeps the scratch Desk, `--no-library` uses a scratch `LOCALAPPDATA` with no EDGEmat material library (EDGEfab must build it).
3. To look at it: render `view.glb` in Blender's background (Workbench, the base color node made active), as for FM's previews.

It needs the game's files, not the game running, and EDGEmat's core from npm (`renderMaterials`). It uses a scratch Desk (`EDGEFAB_DATA`), never the modder's.

**Expected (the Type-66 Jen Rowley):**
- **Found:** "type 66 jen rowley" finds one car, `Vehicle.v_sport2_quadra_type66_player`, look `quadra_type66__basic_jen_rowley`. Words that are no car find none.
- **On the Desk:** a `.vehicle.asset` folder with `asset.json` (kind `vehicle`, from the game, license `game`) and `vehicle.json`: 27 looks, the record's shown first.
- **Placed:** the front left door at its bone (-1.032, -0.796, 0.189), the hood at its bone, the body on `Base` 0.44 m up, the back right wheel turned half round and 0.11 m in from its bone, the door's sticker on the door, no shadow meshes. The record's excluded components marked, none turned off. The body's chunk mask kept, its appearance `special_01`.
- **The view:** over 10 parts, textures in it, car-sized (1.6 to 2.4 m wide, 1 to 2 m tall, 3.5 to 6 m long), the body red (its reddest picture's red over 1.5 times its green and blue).
- **The paint's library:** EDGEmat's material library there (`library` "ready"), or with `--no-library` built during the open ("built", `EDGEmat\library.json` in the scratch `LOCALAPPDATA`) and every part painted. Each kept render names the library; renders kept without one (as before 2026-12-12) are drawn again.
- **Another look** (`urban_01`): drawn faster than the first (the meshes kept); a look it hasn't is refused in words.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-11 | main, after the change | **Pass, 23 of 23** after two fixes found on the way. The record's exclusions were applied at first and took the rims off (a Blender render of `urban_01` showed bare tires), so they are no longer applied. The view was 45 MB with each mesh's renders kept apart; kept once each by their content it is 11.5 MB. Opened in 45 s (40 meshes exported and 39 rendered: the roof sticker's mesh exports nothing, said in a note); `urban_01` 25 s after; a look already drawn 0.4 s. Blender renders: the Jen Rowley red with its white door number, hood scoop, push bar and rims; `urban_01` dark blue with black hood and silver stripes. Also on this build: `annotations-check.mjs` (19 checks, 18 tools with `fab_vehicle`); typecheck clean (extension and MCP server) |
| 2 | 2026-12-11 | the same, `--words galena` | **Pass, 14 of 14** (the Type-66's own checks skipped). 20 cars found; the first, Galena "Gecko" (`Vehicle.v_standard2_thorton_galena_nomad_player`), 20 looks, 65 parts in `player_01`, 57 of 64 drawn with the game's materials (7 plain), 19.1 MB, opened in 51 s; `wraiths_02` 38 s after. The Blender render: the Gecko in its Wraiths livery, green and black, whitewall tires, roof lights, every part in place |
| 3 | 2026-12-12 | main, EDGEfab builds the material library | **Pass, 30 of 30** with `--no-library` (a scratch `LOCALAPPDATA` with no EDGEmat library): the library built during the open (50 s in all, 26 s of it the library), 39 of 39 parts painted, the body's reddest picture 82,34,24 (red), 35 kept renders each naming the library, 33 old-style ones (no library named) drawn again and kept with it |
| 4 | 2026-12-12 | the same, with the library on this PC | **Pass, 28 of 28**: `library` "ready", opened in 26 s, the body red |
| 5 | 2026-12-12 | the same, `--words "galena gecko"` | **Pass, 17 of 17** |
| 6 | 2026-12-13 | main, with FVa2's change to `showLook` (the library helper shared, the `live` hook) | **Pass, 28 of 28**: opened in 48 s, 39 parts all rendered, the body red (82,34,24), urban 01 in 26 s, 33 old-style renders drawn again |

### Part B: in VS Code (by script or the owner)

With a build of main and REDcode (for REDbridge and the 3D view). A scratch `EDGEFAB_DATA` or the modder's own Desk; the game's files are only read.

| Step | Do | Expected |
|---|---|---|
| 1 | On the Desk's title bar, **Open a Game Car...** (the speedometer icon). Type `type 66` | A list of the game's Type-66 cars by their names in the game ("Type-66 \"Jen Rowley\"", "Type-66 Avenger", "Type-66 \"Javelina\"", ...), each with its look and record; the player's own first |
| 2 | Pick **Type-66 "Jen Rowley"** | A progress note (reading, exporting, rendering), about a minute. Then "EDGEfab put Type-66 "Jen Rowley" on the Desk: 27 looks, jen rowley shown (about 40 parts)..." with **Open in 3D** and **Switch Look...**. On a PC where EDGEmat's material library was never built (a fresh `LOCALAPPDATA`), about half a minute more, and the message ends "It built EDGEmat's material library first, once, for the paint." |
| 3 | **Open in 3D** | The whole car in REDcode's 3D view, red, with its rims, white door number and push bar, every part in its place (doors, hood, trunk, mirrors, wheels, windows, interior) |
| 4 | Expand it on the Desk | A speedometer icon on the row. Lines: "Look shown: jen rowley" (about 40 parts, the look it spawns with), "27 looks in the game", Body, Glass, Wheels, Lights, Interior, Stickers and extras, each naming its parts in plain words ("front left door", "hood", "back right tire"), "From the game: Type-66 "Jen Rowley"", and "From the game: for mods of the game only" |
| 5 | Right-click it | Open in 3D, Switch Look..., Reveal in File Explorer, Delete; none of a prop's commands (Add to Project, Weather a Part, Rename, ...). Inline: the eye and the paint can |
| 6 | **Switch Look...** (the paint can), pick **urban 01** | The list names each look in words, "shown now" and "the look it spawns with" beside theirs. The 3D tab closes, then opens again on the car in urban 01: dark blue, black hood, silver stripes. The Desk's line says "Look shown: urban 01". Switch Look again to **jen rowley**: back in a second or two |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-11 | `dist/edgefab-0.2.1-71fe6d0.vsix`, REDcode `f102b6a`, EDGEmat main `d81d3a1`, scratch data (EDGEweb by script); steps 3 and 6 again on `689132d` with EDGEmat `b9514c8`, the car opened afresh | Steps 1, 2 and 5 as expected (2: 43 s, "40 parts"; the step said 39, now "about 40"). **3 and 6 differed on `71fe6d0`:** every part in place (146 submeshes, 2.39 × 1.44 × 5.77 m), but the body plain grey: its materials and the chassis's shared one 1.9 KB picture (17 pictures in all). **As expected on `689132d`:** 33 pictures, red, white door number, push bar, hood scoop; urban 01 dark blue-purple with a black hood and silver stripes in about 25 s, back to jen rowley in 1 to 2 s. The cause is not found: nothing that renders changed between the two builds; EDGEfab bundles its own copy of EDGEmat's core, so EDGEmat's extension shouldn't matter; EDGEmat's material library on this PC was written 2026-12-09 and still matches the 2.51 game. **Made sturdier 2026-12-12:** a render EDGEmat's core reports problems with is drawn but not kept (it used to be kept until the car was reopened), a note says so, and the log names each mesh's renders; a missing material library is said in plain words. `vehicle-check.mjs` 23 of 23 again, no render problems on a normal run. **4 differed:** no icon; the `car` codicon doesn't exist in that VS Code (a blank gap on the title bar). Now `dashboard` (a speedometer). Steps 1, 3, 4 and 6 to see again |
| 2 | 2026-12-12 | `dist/edgefab-0.2.1-e67ac53.vsix`, EDGEmat `093232b`, REDcode `957102f`, a fresh scratch Desk and a fresh scratch `LOCALAPPDATA` (EDGEweb by script) | Steps 1, 2 and 4 as expected (1: 21 cars, the speedometer icon; 2: 25 s, 40 parts). **3 grey again, and the cause found:** the log's note said EDGEmat's material library wasn't on the PC (the scratch `LOCALAPPDATA` had no `EDGEmat\library.json`); run 1 had none either, and by its rerun EDGEmat's tests had built it. Without the library layered paint renders plain, yet each mesh's line said "N materials rendered", and the plain renders were kept. **Two findings:** (a) the note's advice didn't hold: after EDGEmat built its library, Switch Look to jen rowley or urban 01 stayed grey (their plain renders kept); only a look never drawn, or the car opened again, came out painted; (b) only the log said the library was missing, not the message. Step 3 with the library as expected (red, white door number, rims, push bar, hood scoop); step 6 as expected (urban 01 in about 20 s, back to jen rowley in under a second). **Fixed 2026-12-12:** EDGEfab builds EDGEmat's material library itself when it is missing or from another game version (edgemat-core's `buildLibrary`, about 26 s once, in the same place EDGEmat keeps it); a render is kept with the library's key, so one drawn without it, or before this fix, is drawn again; the result's `library` (`ready`, `built`, `missing`) reaches the message after Open a Game Car and a warning after Switch Look when it couldn't be built; each mesh's log line says when it rendered without the library. `vehicle-check.mjs` gains `--no-library` (a scratch `LOCALAPPDATA`) and checks the body comes out red by its pictures' color; part A runs 3 to 5. Steps 2, 3 and 6 to see again on a fresh `LOCALAPPDATA` |
| 3 | 2026-12-13 | `dist/edgefab-0.2.1-c0d17dd.vsix`, a fresh scratch Desk and a fresh scratch `LOCALAPPDATA` with no `EDGEmat\library.json`, EDGEmat's side bar never opened (EDGEweb by script) | **Steps 2, 3 and 6 as expected; with run 2's steps 1, 4 and 5, part B passes.** Step 2: 53 s, "...27 looks, jen rowley shown (39 parts)... It built EDGEmat's material library first, once, for the paint.", Open in 3D and Switch Look...; the log: the library built in 25 s (386 surfaces, 131 microblends, 11.3 MB). Step 3: red at the first open. Step 6: urban 01 in 15.8 s, dark blue-purple with a black roof. 39 parts where runs 1 and 2 read 40: the roof sticker's mesh exports nothing (the log's note), as the step's "about 40" allows. Not tried: a render kept from before the library was built (this build builds it first) |

## FMd: A game prop in EDGEfab

FMd, built 2026-12-10 and 11 (core `gameProp.ts`, `gameRecord.ts`, `gameAdd.ts`; plan.md, "FM in stages"):
- **Open in EDGEfab** puts one of the game's own props on the Desk.
- **Weather a Part** works on it. A layered part (most game props' bodies) keeps its own layers, with the weathering on top.
- **Add to Project** puts a copy of the game's mesh into the project, at the prop's own path. The game's appearances are kept and each look becomes a new one. Layered parts go through EDGEmat's `layerPart` with `keep` (EDGEmat #25, on EDGEmat's main `ee488e4`, in edgemat-core 0.4.0).
- The game's file is only read.
- Decals placed on a game prop stay on the Desk for now.

**Found 2026-12-11, REDbridge's `.mlmask` import with layers of different sizes:**
- The air conditioner's own 4 masks (64², 64², 128², 64²) with one 512² layer added: the 128² layer came back 64², and wrong (a difference of 255).
- With every layer at one size (128² or 512²), each came back at its size.
- The format is compressed: the game's own masks alone, round tripped, differ by up to 13/255 at their sizes and 19 at 512².
- So Weather a Part scales a game part's own masks to the weathering's 512², bilinear with texel centres aligned, as the game samples a mask.
- Filed by EDGEmat as [REDbridge #29](https://github.com/Edgemodders/REDbridge/issues/29), 2026-12-11. EDGEmat's own check imports a 4×4 white layer 0 beside 512² layers and gets it back right, as FMa's masks do, so it may depend on the sizes or the content (unverified).
- Script: the session's scratchpad `fmd/masksize.mjs`, not kept.

**What was read first** (2026-12-10, game 2.5, through REDbridge): `base\environment\decoration\electronics\appliances\rich_airconditioner\rich_airconditioner_a.mesh`. Its 5 material entries: the body `rich_airconditioner_a_material_masksset` on `multilayered.mt`, whose setup has 4 layers (`plastic_pattern_smooth_01_30`, `polyester_knit_metallic_01_30`, `steel_dented_annodised_01_100`, `dust_light_01_50`) and whose `.mlmask` exports as 4 PNGs (64², 64², 128², 64²); and 4 decals (`mesh_decal.mt` and decal normals), 3 of them in the `default` appearance and 1 in `device`. It has 3 levels of detail (submeshes `submesh_00_LOD_1` to `submesh_08_LOD_4`). WolvenKit's export with materials off names every material `Default`, so each submesh's entry is read from `chunkMaterials`. UV0 covers the body once, 0 to 1. The mesh carries its own collision, a box in `parameters` (`physicsData`).

### Part A: offline (Claude)

**Steps:**
1. `npm run build`.
2. `npm run build` in `packages/edgefab-mcp`.
3. To check Add to Project too, bundle EDGEmat's core from its checkout into a scratch folder (a one-file esbuild of `extensions/edgemat/src/core/index.ts`; edgemat-core 0.4.0 once it is on npm).
4. From `extensions/edgefab`: `node scripts/gameprop-check.mjs [--edgemat <the bundle>]`.

It needs the game's files, not the game running. It uses a scratch Desk (`EDGEFAB_DATA`), never the modder's. `--mesh <game path>` and `--part <name>` try another prop.

**Expected:**
- **On the Desk:**
  - The item with `asset.json` (from the game, license `game`) and `game.json`: 2 appearances, levels 1, 2 and 4.
  - One part, `body`: layered, 4 layers, its 4 own masks beside it. The 3 decals of the default look are left out of the shape.
  - The model's only material is the body's entry, and it keeps UV0. About 0.55 m tall and 1.84 m wide.
  - No vertex colors in either model.
- **Weathered** with Rusty edges and Dust:
  - The look has `own: 4`, and the `.masklist` has 6 lines: the 4 own masks first, then the 2 weathering masks, every layer 512².
  - The own masks are scaled as the game samples them: within 1/255 of a centre-aligned bilinear scale.
  - Each kind covers between 1% and 90% of the body, and a preview is drawn.
- **With a base** (steel): no own layers, 2 lines.
- **Refused in plain words** ("is from the game"): Set Size, Fix Mesh, Add to Library. A decal as a part and a mesh that isn't there are refused too, and nothing is left on the Desk.
- **Found by words:** "air conditioner" finds the mesh, with no world proxies (`sectors`, `_mproxy`, `_proxyhelper`).
- **Other cases:**
  - `rich_airconditioner_b`, whose body entry names variant a, has its part called `body`.
  - A mesh read from a project's copy records the file and says so.
- **Rename:** the model file and the looks' appearances take the new name; the parts keep the game's entry names; weathering works after.
- **With `--edgemat`, Add to Project:**
  - Without layerPart, the prop goes in and each look says why it stays out.
  - With it, every look's body is layered. The mesh copy is at `<mod>\props\<name>\<name>.mesh`.
  - Its appearances are the game's `default` and `device` plus one per look, with `default`'s chunks as the game's.
  - `rusty` has the game's 4 surfaces as they are, then 2; `dusty` has 4 then 1; `grimy` (a base) has steel then grime.
  - The look's `.mlmask` exports back as 6 layers of 512², within 32/255 of what was written (the format's compression).
  - There is an entity per look. The record names the game's mesh, and the game's own path isn't in the project.
  - A second add replaces it, with no appearance doubled.
  - The Project view lists it.
- **Through the MCP server:** `fab_open` `find` and `open`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-10 | main, after the change | **Pass, 42 of 42.** Opened in 2.0 s, weathered in 8.7 s. Rusty edges covered 30% of the body, Dust on top 22%. The first run failed 1, which was the check's own expectation: the default look uses 3 of the mesh's 4 decals. Also on this build: `weather-check.mjs` (30), `recipe-check.mjs` (29), `rename-check.mjs` on a copy of `vending_small` (the original unchanged), `annotations-check.mjs` (18, with `fab_open`); typecheck clean (extension and MCP server) |
| 2 | 2026-12-11 | main, with Add to Project and part B's fixes; EDGEmat's core bundled from its main `ee488e4` | **Pass, 67 of 67.** Add to Project took 1.6 s with the three looks. It first found the mask sizes (above): a 128² own mask came back 64², fixed by scaling to 512². Part B run 1's findings, fixed: the vertex colors (all 0) left out, so the preview isn't black; `proxy` paths left out of the search; the variant's part named `body`; a project's copy recorded. A Blender render of the `rusty` preview shows dust on the top faces and rust on the edges, running down the front |

### Part B: in VS Code (by script or the owner)

With a build of main and REDcode (for REDbridge and the 3D view). Use a scratch `EDGEFAB_DATA` or the modder's own Desk; the game's files are only read.

| Step | Do | Expected |
|---|---|---|
| 1 | On the Desk's title bar, **Open a Game Prop...** (the search icon). Type `air conditioner` | A list of game meshes, names first, folders beside them. No `sectors` or `proxy` paths (typing `proxy` in the list finds nothing) |
| 2 | Pick `rich_airconditioner_a` | "EDGEfab put rich_airconditioner_a on the Desk, from the game: 1 part to weather (body), 0.55 m tall..." with **Weather a Part...** and **Open in 3D**. On the Desk: "1 part", its notes (from the game; 3 decals left out; body layered, 4 game surfaces) and "From the game: for mods of the game only" |
| 3 | **Open in 3D** | The air conditioner in REDcode's 3D view, plain-colored (not black), without decals |
| 4 | Right-click it on the Desk | Add to Project and Open in EDGEmat are there; Add to Library, Set Size, Fix Mesh, Edit in Blender and Make the Painted Lights Glow aren't. Weather a Part..., Put a Decal On..., Rename, Delete are there |
| 5 | **Weather a Part...** on it: Pick the kinds..., Rusty edges and Dust on top, Medium, then the first choice, **Keep its own game surfaces**, look `rusty` | The look on the Desk, its line naming `body` (not `material_masksset`); the message says the body keeps its own 4 game layers. **Look:** the preview (the look's line, in 3D): rust tint on the edges and running down the front, dust on the top faces |
| 6 | In a project's Explorer, right-click a `.mesh` under `source\archive` (add a game mesh to the project first from REDcode's Game Assets view) and pick **Open in EDGEfab** | The same as step 2, for that mesh; its first note says it was read from the project's copy. On `rich_airconditioner_b` the part is called `body` |
| 7 | With EDGEmat built from its main (`ee488e4` or later), **Add to Project** on `rich_airconditioner_a` into a scratch project | "EDGEfab added rich_airconditioner_a to ..., solid...", "The look rusty is rich_airconditioner_a_rusty.ent", and "A copy of the game's rich_airconditioner_a.mesh: the game's own file stays as it is...". In REDcode's Explorer: `<mod>\props\rich_airconditioner_a\` with the mesh, both entities, `materials\` and `weathering\rusty\`. **Look:** the mesh in REDcode's 3D view, appearance `rich_airconditioner_a_rusty` beside `default` (EDGEmat draws layers approximately) |

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-10 | `dist/edgefab-0.2.1-d55469d.vsix`, REDcode main `4ffac3e`, scratch data (EDGEweb by script) | Steps 2 to 4 as expected; 1, 5 and 6 differed. **1:** 33 meshes, but `proxy` gave 2 (`..._mproxy` in `_proxyhelper` folders). **2:** "1 parts" on the Desk. **5:** the base list had no "no base": "The game surface it has in my project" was taken; the look's line said `material_masksset`, not `body`; the preview was near black at Light 1× and even dark grey at 2.5×, with no rust or dust to see (the game's vertex colors, all 0, multiplied in). **6:** on `rich_airconditioner_b` the part was named `rich_airconditioner_a`; nothing said it was read from the project's copy. All fixed 2026-12-11 (Run 2 of part A), steps 1, 2, 5 and 6 to run again, with 7 new |
| 2 | 2026-12-11 | `dist/edgefab-0.2.1-2980df4.vsix`, REDcode `37e5956`, EDGEmat main `d81d3a1` (has `ee488e4`) built in a scratch clone, fresh scratch Desk and project (EDGEweb by script) | **All 7 steps as written.** **1:** 31 meshes, `proxy` and `sectors` 0 rows. **2:** "1 part", body. **3:** pale pink-grey, not black. **4:** the menu as expected. **5:** the base list's first row "Keep its own game surfaces, its 4 layers as the game has them, the weathering on top"; "body keeps its own 4 game layers"; the Desk line "body: rusty edges, dust on top". The preview: a pale grey body, red-brown bands along every edge and the base, brown runs down from the top edge on the front and the end, a sandy beige top. **6:** `rich_airconditioner_b`, part body, the first note "Read from your project's copy...". **7:** added in under 6 s: "...The look rusty is rich_airconditioner_a_rusty.ent. A copy of the game's rich_airconditioner_a.mesh: the game's own file stays as it is...". The project holds the mesh, both entities, `materials\` (the rusty look's `.mi` and `.mlsetup`) and `weathering\rusty\` (the `.mlmask`). REDcode's 3D view: appearances default, device, rich_airconditioner_a_rusty; the rusty look shows orange-brown rust along the edges and base, runs down both long sides, a paler top, the decals still there. **The Looks of steps 5 and 7 go to the owner** (EF9): "Does the preview show rust tint on the edges and running down the front, and dust on the top faces?" and "In REDcode's 3D view, does the rusty look keep the air conditioner's own surfaces and decals, with rust on the edges and running down the sides and dust on top, beside the plain default?" **Pass:** the owner, 2026-12-11, on EDGEweb's Overnight Results page: step 5 "yes", step 7 "Yes". Part B passes, all 7 steps |

## MCP tool annotations (EDGEfab #12)

Asked by EDGEchat for its Codex version (EDGEfab #12, 2026-12-09). Codex decides whether to ask before a tool call from the tool's MCP annotations: `readOnlyHint: true`, or `destructiveHint: false` with `openWorldHint: false`, runs without asking, and anything else asks. Built 2026-12-10 in `packages/edgefab-mcp/src/server.ts`, in three groups:

| Group | Annotations | Tools |
|---|---|---|
| Reads | `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false` | `fab_desk`, `fab_library` |
| Work on this PC (the Desk, a project, the EDGE Library) | `readOnlyHint: false`, `destructiveHint: false`, `openWorldHint: false` | `fab_open` (since FMd), `fab_vehicle` (since FVa1), `fab_vehicle_look` (since FVa2), `fab_size`, `fab_fix`, `fab_edit`, `fab_glow`, `fab_weather`, `fab_decal`, `fab_add`, `fab_library_add`, `fab_library_edit`, `fab_refresh`, `fab_rename` |
| Can call an outside service billed to the modder's key | `readOnlyHint: false`, `destructiveHint: false`, `openWorldHint: true` | `fab_picture` (OpenAI), `fab_make` (Tripo, from words or a picture), `fab_tripo` (Tripo's balance) |

**Steps:**

1. `npm run build` in `packages/edgefab-mcp`.
2. `node extensions/edgefab/scripts/annotations-check.mjs`. It starts the built server, lists its tools, and checks each tool's annotations against its group.

**Expected:** every tool listed with its group's annotations; Codex would run 13 of them without asking and ask before `fab_picture`, `fab_make` and `fab_tripo`.

| Run | Date | Build | Result |
|---|---|---|---|
| 1 | 2026-12-10 | main, after the change | **Pass**: 16 tools listed, each with its group's annotations (17 checks). Codex runs 13 without asking and asks before the 3 that can reach a paid service |
| 2 | 2026-12-10 | main, with FMd's `fab_open` (work on this PC) | **Pass**: 17 tools, 18 checks |
| 3 | 2026-12-11 | main, with FVa1's `fab_vehicle` (work on this PC) | **Pass**: 18 tools, 19 checks |
| 4 | 2026-12-13 | main, with FVa2's `fab_vehicle_look` (work on this PC) | **Pass**: 19 tools, 20 checks |

## FMc: Weathering recipes

FMc, built 2026-12-09 (core `recipe.ts`). A recipe is one part's weathering kept to use again: its kinds in layer order, the amount, the seed and the surface under it. It holds no masks: those are made from each part's own shape when the recipe is put on it.

- **The modder's own** live in the EDGE Library as `<name>.weathering.asset`: `asset.json` (the shared fields, kind `weathering`) and `weathering.json` (the recipe, and where it was taken from). The kind is in the shared rules as draft 5 (EDGEbuilder #13, written 2026-12-09) and asked of REDcode's Library (REDcode #47).
- **Five starters** come with EDGEfab: Harbour rust, Abandoned, Chipped paint, Lived-in, Storage dust.
- **On the Desk:** Weather a Part asks first "how to weather?": Pick the kinds..., the Library's recipes, or a starter. A recipe skips the kinds and the amount; its surface comes first in the base question. **Save Weathering as a Recipe...** on a weathered prop (and a button after Weather a Part). The look line names a part's recipe. The Library view shows a recipe with a beaker, its kinds in words, its version and where it came from.
- **MCP:** `fab_weather` `recipe` (in place of kinds), action `recipes`, action `save_recipe` (prop, look, part, name, folder).

### Part A, offline

**Steps.** `npm run build` in both packages, then `node scripts/recipe-check.mjs`. A crate (a body, a box on its top) and a locker (a cabinet, a plinth) on a scratch Desk; a scratch Library through `EDGE_LIBRARY_CONFIG`. No REDbridge.

**Expected.**
- **Starters:** five, each of known kinds, in words ("Rusty edges, Rust streaks, Grime in the corners; heavy; over Painted metal"), found by title or id; an unknown recipe refused, naming those there are.
- **From a starter:** the body weathered from Harbour rust takes its three kinds, heavy, over paint; the part and the history name the recipe.
- **Read back:** a part's weathering reads back as a recipe's contents; a part not weathered in that look is refused in words.
- **Saved:** `Weathering/Mine/garage_dust.weathering.asset` with the shared fields, version 1, and `weathering.json` without masks; the Library's own reader sees a `weathering` item; listed before the starters; found by name and path. Saved again by the same name in other letters: updated in place, version 2, the same id, the first name kept. A starter's name refused.
- **Used again:** on the crate's box on top and on the locker's cabinet, each with its own masks and the recipe recorded; the two dust masks differ.
- **Through the MCP server:** `recipes` lists the Library's first; `weather` with `recipe: "Abandoned"` takes its kinds, amount and base; `save_recipe` makes `Weathering/old_plinth.weathering.asset`; without a part it says what to pass.

### Run 1, 2026-12-09: part A passed, after two fixes

**28 of 28** (29 since part B's fixes: `main` names `weathering.json`; the part saved from goes by the recipe's name). The first run failed 3: saving again by the same name in lower case renamed the recipe (an update now keeps the name as first given), and a check of mine expected more dust on a low box than on a tall cabinet, but the amount sets how much of a part is covered and the shape where (now: the masks differ). On the same build: `weather-check.mjs --bridge` and `look-add-check.mjs --edgemat` (28) passed; typecheck clean, extension and MCP server.

### Part B, in VS Code (by script, or the owner)

No game and no key. REDcode for the 3D view; a scratch Desk with a copy of the vending machine (never the owner's), a scratch Library.

1. **Weather a Part...** on the vending machine's body: the first question lists **Pick the kinds...**, then **Starter recipes** (five, each with its kinds in words). Pick **Harbour rust**: no kinds or amount asked; the base question has **Painted metal** first, "the recipe's". Look name `harbour`. The message says "with Harbour rust"; the Desk's look line reads "body: Harbour rust (rusty edges, rust streaks, grime in the corners)".
2. **Weather a Part...** on the back with **Pick the kinds...**: Worn edges and Dust on top, Light, Bare steel, into `harbour`. The message offers **Save as a Recipe...**: press it; no look or part is asked (it saves the back, just weathered); the name is filled in, the kinds in layer order ("Dust on top and worn edges"); type `Garage dust`; pick a Library folder (New folder... `Weathering`). The message: "EDGEfab saved the recipe Garage dust in the Library: Dust on top, Worn edges; light; over Bare steel. ..." The Desk's look line now reads "back: Garage dust (dust on top, worn edges)".
3. The Library view: `Weathering` holds **Garage dust**, a beaker, "weathering recipe"; opened, its lines say the kinds in words, "Version 1" and "From Neon vending Box2's back, the look harbour".
4. **Weather a Part...** on the front: the first question lists **Your recipes** with Garage dust above the starters. Pick it, keep Bare steel, a new look `garage`. The look line names Garage dust.
5. **Save Weathering as a Recipe...** from the prop's menu: look `harbour`, part back, name `garage dust` (lower case): asked to update the recipe called Garage dust; **Update**. The message says version 2; the Library view's line "Version 2", the name still "Garage dust".

### Run 2, 2026-12-09: part B by script (EDGEweb), step 2's button failed, fixed

On `edgefab-0.2.1-43d8924.vsix` (installed files equal to it), a fresh copy of `neon_vending_box2`, an empty scratch Library, project FabE1, no key.

| Step | Result |
|---|---|
| 1 | As expected: Pick the kinds..., then five starters; Harbour rust asks no kinds or amount, "Painted metal · the recipe's" first; after 9 s "... with Harbour rust as the look harbour: Rusty edges on 34%, Rust streaks on 19%, Grime in the corners on 14% of it. ..."; the Desk line "body: Harbour rust (rusty edges, rust streaks, grime in the corners)" |
| 2 | **Failed:** the weathering as expected ("Dust on top on 4%, Worn edges on 31%"), but the message's **Save as a Recipe...** asked which part and listed only the body: it read the prop as it was before this weathering (reproduced with a third part). Saved from the prop's menu instead: named "Dust on top and worn edges" (layer order; the step said the other), saved as Garage dust as expected |
| 3 | As expected: "Garage dust · weathering recipe", a beaker; "Dust on top, Worn edges; light; over Bare steel", "Version 1", "From Neon vending Box2's back · the look harbour" |
| 4 | As expected: Garage dust under Your recipes, above the starters; "Bare steel · the recipe's" first; "Dust on top on 1%, Worn edges on 34%"; the Desk line names Garage dust |
| 5 | As expected: asked to update Garage dust; version 2, the name kept, the same id, two history lines; no folder asked |

**Fixed 2026-12-09:** Save as a Recipe reads the prop's looks from its folder, not the Desk's copy from before the weathering, so the button saves the part just weathered without asking. Also from the run: the part a recipe is saved from now goes by its name on the Desk (`markRecipe`; the back in `harbour` reads "Garage dust" after step 2), and `asset.json`'s `main` names `weathering.json`, as EDGEbuilder's answer on #13 expects (was `null`). Step 2 now says the kinds come in layer order. Part A 29 of 29 (one check new, one changed for `main`).

### Run 3, 2026-12-09: steps 1 to 3 again by script (EDGEweb), as expected: part B passed

On `edgefab-0.2.1-84c116a.vsix`, a fresh copy, an empty Library, project FabF1. Step 2's **Save as a Recipe...** asked no look or part, went straight to the name ("Dust on top and worn edges", under it "Dust on top, Worn edges; light; over Bare steel. ..."), then the folder; saved; the Desk line "body: Harbour rust (...); back: Garage dust (dust on top, worn edges)"; `asset.json` `"main": "weathering.json"`, version 1, the item only `asset.json` and `weathering.json`. Steps 1 and 3 as before; steps 4 and 5 passed on `43d8924` and weren't run again. **Part B passed.**

### Part C, in the game (the owner)

With FMa's part C (EF8): Add to Project the prop from part B, Pack and Play, place `neon_vending_box2_harbour.ent` and `neon_vending_box2_garage.ent`. **Look:** "Does Harbour rust read as rusted paint, and Garage dust as dusty worn steel?"

**Pass**, 2026-12-29 (EDGEweb in the game, with FMa's part C, run 1): both read as they should; the dust is seen mostly on the lid.

## FMb: Decals on a part

FM's second stage, built 2026-12-08. **Put a Decal On...** on a Desk prop (MCP `fab_decal`) puts one of the game's own mesh decals on a part, in a look, as the game's props carry theirs:

- **The decals:** the game's `.mi` files on a `mesh_decal` shader (99 on game 2.5), read by name through REDbridge in about 5 s, then kept in EDGEfab's data folder (`decals.json`): each one's title, group, kind (a picture, one the game colors by a gradient, dents and edges only, with depth, glowing) and its picture's size. `chunk_invisible.mi` is left out. The game's world decals (about 1,700 on `decal*.mt`) and the modder's own pictures need a mesh decal material made for them: EDGEmat's to make, asked as EDGEmat #23.
- **The patch:** a ray from the chosen side (front, back, left, right as you face its front, top) at a spot on the part finds its surface. The part's triangles facing that way inside the decal's box are cut to the box and lifted 2 mm along the surface (the dumpster's decals sit 1.5 to 1.8 mm off, measured 2026-12-08). UVs span the picture, its top up on that side, read left to right; normals are smooth within 30°, so a box's faces stay flat. Its height follows the picture's shape. A spot where the part isn't is refused in plain words.
- **On the Desk:** the look's line counts its decals; its preview `view.glb` shows each patch with the decal's own picture, see-through (a gradient decal uncolored, a bumps decal as a flat tint). **Remove Weathering...** also takes off one decal; a look left with nothing in it goes.
- **Into the project:** Add to Project writes the imported GLB with each patch as a `submesh_NN_LOD_1`, so it is in the first level of detail only. Each patch gets an entry `<name>_<look>_decal_N` (a local instance over the decal's `.mi`, no values of its own, as the dumpster's) and an entry `off` over `chunk_invisible.mi`. The default look shows every decal off; each look shows its own. A look with only decals gets its appearance as a copy of the default, and its own entity.

**Unverified until the game:** whether the game draws the patches without the vertex colors and second UV set the dumpster's decals carry, and whether 2 mm keeps them from flickering.

### Part A, offline

**Steps.** `npm run build` (in `extensions/edgefab`, and at the root for the MCP server). Bundle EDGEmat's core from its checkout into a scratch folder, as for FMa. Then `node scripts/decal-check.mjs --edgemat <the bundle>`. A crate (a body, a box on its top) on a scratch Desk gets decals in the look `stickers`, goes into a scratch project, then gets a look with a weathered part and a decal. Last, the MCP server is asked as an assistant would.

**Expected.**
- **The game's decals:** 50 or more, every one on a `mesh_decal` shader; the dumpster's `z_decals_dope.mi` among them, 1024×512, recolor; kept and read back; no `chunk_invisible.mi`.
- **On the body's front, in the middle, 0.3 m:** decal_1, 0.3 × 0.15; its patch lifted 2 mm off the front, cut to the box around the front's middle; UVs over the whole picture, its top up and read left to right; normals facing the front, tangents along the picture (w 1); a picture kept and the preview made, with the patch see-through and pictured.
- **At the front's top edge:** cut at the edge, nothing on the top face.
- **On the left side, turned a quarter:** 0.3 up, 0.15 across, 2 mm off the side.
- **A bumps decal on the top box's top:** facing up, 2 mm off it, no picture.
- **Taken off:** decal_2 and its patch gone, the others kept. An unknown decal refused in plain words.
- **Add to Project (no EDGEmat):** the look with its 3 decals and its own entity; an entry per decal on its `.mi` and `off` on `chunk_invisible.mi`; the default and `crate_stickers` with the same submeshes, the decals shown in `crate_stickers` and off in the default; each decal submesh `lodMask` 1; the look's entity shows `crate_stickers`; adding again doubles nothing; the record lists the decals.
- **With `--edgemat`:** `crate_rusty` with the body layered and its own decal shown, the other look's decals off there and in the default.
- **Through the MCP server:** `fab_decal` list (by a word), place (on the back, with its `view`), looks, and remove (the look goes with its only decal).

### Run 1, 2026-12-08: part A passed, after one fix

**33 of 33**, game 2.5, REDbridge, EDGEmat's checkout `9bd7a0e`'s core; 99 game decals read in 5 s; Add to Project 0.3 s. The first run failed 2: the patch's normals were smoothed across the box's edges, so the front's normal leaned 0.18 off; corners now take only faces within 30°. On a copy of the vending machine (the Desk's original only read): "dope" 0.5 m on the body's left side, 58 triangles, and a logo on the front part, 128 triangles, under a second each; Blender's render of the preview shows both on the surface, upright, readable. Regressions on the same build: `weather-check.mjs --bridge`, `look-add-check.mjs` (25), `project-view-check.mjs`, `names-check.mjs`, `rename-check.mjs` (on the copy with decals) all passed; typecheck clean, extension and MCP server.

### Part B, in VS Code (by script, or the owner)

No game and no key. REDcode and REDbridge; EDGEmat's main build for step 4's weathered part only. A scratch Desk with a copy of the vending machine, and a scratch project.

1. **Put a Decal On...** on the vending machine: part **body**; the game's decals list (99, the first time "the game's decals" shows while they are read); type `dope`, pick **dope** (medium dumpster); **Left side**; **Middle**; **Large**; the look's name, Enter keeps `weathered`. The message: "EDGEfab put dope on ... body, 60 × 30 cm, in the look weathered ... Add to Project carries it into the game."
2. **Look:** Open in 3D from the message: the word "Dope" on the body's left side, upright, on the surface. Ask: "Is the Dope decal on the machine's left side, upright and lying on the surface?"
3. The Desk: the look's line reads "Look weathered, 1 decal", its detail "dope on body (left)". **Remove Weathering...** lists the whole look only (it has one thing); Escape.
4. **Put a Decal On...** again: part **front**, a decal from the brands group, **Front**, **Lower middle**, **Small**, into **weathered**. Then **Add to Project** into the scratch project: the message names `neon_vending_box2_weathered.ent`; in the project, the mesh's appearances `default` and `neon_vending_box2_weathered`.
5. **Remove Weathering...**: now lists the look, and each decal (`weathered: dope`, `weathered: <the brand>`); take off the brand. The look's line: "1 decal".

### Part C, in the game (the owner)

1. **Pack and Play** the project from part B; place `neon_vending_box2.ent` and `neon_vending_box2_weathered.ent` side by side.
2. **Look:** the weathered one carries "Dope" on its left side (and the brand, if added before the remove); the clean one none; no flicker up close or at an angle. Ask: "Does the weathered machine show its decals on the surface, without flicker, and the clean one none?"

| Run of part C | Date | Result |
|---|---|---|
| 1 | 2026-12-29 | EDGEweb by script in the game, `2c962bc`, REDnode 0.105.3, through the Shadow Box's preview and spawned in the street, "dope" on the machine's left side: **not as expected.** The decal itself is right: flat, sharp, in the game's colors, no pale edge or flicker, by day, at night and at a low angle. **Every other look, the clean one too, shows a bright white plate where the patch is**, from every side until about 8 m, where the next level of detail starts. EDGEweb found the likely cause: `chunk_invisible.mi` hides by its picture's empty alpha, which counts only with `enableMask` 1, and EDGEfab's "off" instance over it said 0 (the dumpster's says 1). Mended the same night in `c4d37ad` (`fitDecals`, the one place that writes it, for GM8's drawings too; `decal-check` reads it back, 36 of 36). To run again |
| 2 | 2026-12-29 | The same, `c4d37ad`, a fresh copy: **as expected.** No white plate on the clean one, nor in the looks weathered, harbour and garage, from 1.5 to 9 m, at 8:30, 11:00, 14:00 and 23:00. The decal in its own look still flat, sharp and in its right colors, no flicker between pictures. **Every step has passed** |

### Run 2, 2026-12-08: part B passed (EDGEweb by script; step 2's Look answered by the owner 2026-12-09)

On `edgefab-0.2.1-eb931a1.vsix` (installed files equal to it), REDcode main `ea60d2f`, REDbridge 0.23.0, EDGEmat switched off, scratch data, no key; a fresh copy of `neon_vending_box2`, project FabB.

| Step | Result |
|---|---|
| 1 | As expected: "the game's decals: Reading the game's decals", then "which of the game's decals? (99; type to search)" about 5 s later, `decals.json` in the scratch data folder; "EDGEfab put dope on Neon vending Box2's body, 60 × 30 cm, in the look weathered. The original look stays. Add to Project carries it into the game." |
| 2 | **Look:** Open in 3D showed `view.glb` with `neon_vending_box2_weathered_decal_1`, 102 triangles. EDGEweb saw the word on the side to your left as you face the front, upright and on the surface, a little below the side's middle, drawn white on a pale block (the preview draws the decal's own picture without the game's tint). Three pictures on the owner's page with the question. **Pass:** the owner, 2026-12-09, on EDGEweb's Overnight Results page, to "Is the Dope decal on the machine's left side, upright and lying on the surface?": "Yes" |
| 3 | As expected: "Look weathered, 1 decal", "dope on body (left)"; Remove Weathering lists only the whole look |
| 4 | As expected: electronics arasaka logo 01 gold (brands), Front, Lower middle, Small, 15 × 15 cm; "Look weathered, 2 decals"; Add to Project about 2.5 min, "... The look weathered is neon_vending_box2_weathered.ent."; REDcode's 3D view of the project's mesh: appearances `default` and `neon_vending_box2_weathered`, the two patches (102 and 31 triangles) off in the default |
| 5 | As expected: the whole look and each decal listed; the brand taken off ("... is gone from Neon vending Box2. Its original look was never changed."); "Look weathered, 1 decal" |

**Fixed 2026-12-09:** with EDGEmat not installed or switched off, the Desk's and the Project view's inline Open in EDGEmat button still showed; it now shows only with EDGEmat (context key `edgefab.hasEdgemat`); the menu's entry stays and offers Find EDGEmat. **Seen fixed in VS Code 2026-12-09** (EDGEweb by script on `c48e36b`): with EDGEmat on, the inline buttons Add to Project, Open in 3D, Open in EDGEmat; off, the first two only; the menu lists Open in EDGEmat both ways (its Find EDGEmat not pressed, so not confirmed).

**Finding from EDGEweb's mesh decal run, 2026-12-09** (a copy of this run's project, REDcode `4ffac3e`, EDGEmat `fad6c3e`): both decal materials arrive; the Dope decal draws well, but the arasaka logo (front, lower middle, small) wasn't seen on the front. Its patch is there and on the part: the front part is a frame round an open recess, and that spot is the recess's back wall, **30 cm behind the machine's front** (patch at z −0.18 to −0.15, the front face at −0.46), with nothing in front of it, so in the pictures it is small and in shadow. Measured on a scratch copy: Middle 16 cm back, Upper and Lower middle 30 cm, the frame's edges 1 to 3 cm. **Built 2026-12-09:** placing now warns, and still places, when another part sits in front of the spot seen from that side (`hidden`: that part and how far in front, named by re-reading each part) or the spot is over 5 cm back from the part's frontmost point (`setBack`, "in a recess: in the game it may sit in shadow"); the Desk's message is then a warning, `fab_decal` answers `hiddenBehind` and `setBack`. `decal-check.mjs --edgemat` 35 checks (four new: the body's front neither hidden nor set back; the body's top under the box on top hidden behind topbox, 25 cm; beside the box, nothing; both taken off). Not yet: decal spots at a side's edges in the Desk's list (the MCP's `at` takes any). `decal-check.mjs --edgemat` passed again (33) with the fixes below.

**The warning and the logo seen in VS Code, 2026-12-10** (EDGEweb by script on `dist/edgefab-0.2.1-c0f7efc.vsix`, EDGEmat `fad6c3e`, REDcode main `4ffac3e`, a copy of FabB4):

- **The recess warning: as expected.** Put a Decal On, electronics arasaka logo 01 gold, Front, Lower middle, Small, in the look `harbour`. The message, exactly: "EDGEfab put electronics arasaka logo 01 gold on Neon vending Box2's front, 15 × 15 cm, in the look harbour. That spot is 30 cm back from the front of front, in a recess, so in the game it may sit in shadow: Remove Weathering takes it off; try another spot, or a bigger size." It had an Open in 3D button.
- **The logo in the recess, seen in REDcode's 3D view** of the project's mesh, look `neon_vending_box2_weathered`:
  - The logo is on the back wall behind the cans, between the two lowest shelves, at about 1 m.
  - From straight in front the cans and a shelf hide most of it; only its top arc shows. With the `front` submesh hidden, it shows whole.
  - It is drawn white or pale grey, not gold. The game colors that decal by its gradient, and the view's "EDGEmat: approximate" note covers it: REDcode's view draws it through EDGEmat, not EDGEfab.
  - **The Look goes to the owner** with the pictures: "Is the Arasaka logo on the recess's back wall, behind the cans, upright and whole once the front is hidden? (Its white is the 3D view's approximation: the game colors it gold.)"
  - **The owner's answer, 2026-12-11** (EDGEweb's Overnight Results page, word for word): "I'm not sure what "recess's back wall" means, but I can see the arasaka logo on the back but it is bisected by the seams in the rear panels." **Not a pass:** the logo is there and upright, but it crosses the seams between the machine's rear panels, so the panels' joins cut through it. The question's wording was unclear too. A finding for FMb, open: a decal placed across separate pieces of a part follows each piece, and the gaps or steps between them show through it. Proposed: Put a Decal On warns when the spot crosses a seam between pieces (as it warns for a recess), and the Desk offers spots that sit on one panel. Unverified until I see EDGEweb's picture: whether the cut is a gap in the patch, a step between panels at different depths, or the panels' own seam lines drawn over it.
  - **Looked into and fixed, 2026-12-11** (EDGEweb's pictures `l1-i.png`, `l1-f.png`, `l1-d.png`; the same spot again on a scratch copy of `neon_vending_box2`, Blender close-ups of the patch alone and on its part, from the front and the side). **The cause:** Tripo grouped the shelves and cans into the part `front`, and the logo's spot straddles the place where a shelf meets the back wall. The band through the logo is the shelf's thickness, where there is no wall to put it on, and the strip above is the wall above the shelf. From the front, that shelf and the cans before it hide about 62% of the logo. The old warning said only "in a recess". **Built:**
    - **A warning when the part's own surface stands in front of the decal** (a shelf, its lip, the cans): "About 62% of it is hidden from the front behind something of front's own, up to 20 cm in front of that spot (a shelf, its lip, or what stands in front). Try a spot higher or lower, or make it smaller." A piece of the decal that would land on a surface over a centimetre in front of the spot is left off, as it would float on a lip with a gap under it. `fab_decal` answers `aheadOfIt` (how far in front, the share hidden); the Desk's message is a warning.
    - **A decal lies flat over a real seam:** on a flat surface (most of its area within 1.5 mm of one level), the groove between two panels, or a small step, up to 10% of the decal's size and 5 mm to 2 cm deep, is bridged as a sticker would be, with no gap. A curved surface keeps its shape, a screw head doesn't lift the sticker, a deep step stays. The note: "It lies flat over a seam or groove there, up to 5 mm deep, as a sticker would." `fab_decal` answers `bridged`. On the vending machine's back wall it bridged 1 mm and changed nothing visible; the shelf was the cause.
    - **Checks:** `scripts/decal-seam-check.mjs` (new, offline, surfaces built in the script): **10 of 10** (a 5 mm groove bridged with the whole picture, 225.0 of 225 cm², flat 2 mm off the face; a 3 mm step with no gap; a drum 30 cm across followed, 9.5 mm against 9.5; a 3 cm step not bridged; a screw head leaving every other corner 2 mm off the panel; a shelf's lip 4 cm in front: nothing of the decal on it, 13% said hidden). `decal-check.mjs --edgemat` (EDGEmat's core bundled from `ee488e4`) **35 of 35** again. On the scratch vending machine: lower middle "about 62% hidden ... up to 20 cm in front", middle "about 71% ... up to 36 cm".
    - **For the owner:** no new Look. The logo at that spot can't be whole: the shelf and the cans stand in front of it. A spot off the shelves (the machine's side, or its front frame) shows whole, as the Dope decal did. EDGEweb's script sees the new warning in VS Code (FMb part B, step 4 again).
    - **Seen in VS Code 2026-12-11** (EDGEweb by script on `689132d`, a fresh scratch copy; step 4 again), as expected. The whole message: "EDGEfab put electronics arasaka logo 01 gold on Neon vending Box2's front, 15 × 15 cm, in the look harbour. It lies flat over a seam there, as a sticker would. But about 62% of it is hidden behind something of the front's own, up to 20 cm in front (a shelf, its lip, or what stands in front): Remove Weathering takes it off; try a spot higher or lower, or a smaller size." with Open in 3D; in the 3D view the logo's upper part shows white between the cans of the lowest shelf.

## FMa: a weathered look into the project

FMa's game side, built 2026-12-07 on EDGEmat's `layerPart` (EDGEmat #22, built 2026-12-06, in edgemat-core 0.4.0, not yet on npm). Add to Project now carries each weathered look into the project:

- **Masks:** the part's masks are copied to `source\raw\<mod>\props\<name>\weathering\<look>\` and imported by REDbridge as `<part>.mlmask` beside them in `source\archive`.
- **Material:** EDGEmat's `layerPart` makes the part's layered material (its base surface, then each kind of weathering) and a new appearance `<name>_<look>`, a copy of the default with that part on the layered entry.
- **Entity:** the look gets its own entity, `<name>_<look>.ent`, showing that appearance, to place beside the clean prop.

The default look is untouched, and adding again replaces the look in place. **Add to Library** does the same in the Library's item (since 2026-12-08), so the Library's Add to Project brings the looks along.

**A base surface.** A Desk prop's parts wear their own painted textures, and layers need a game surface underneath. So **Weather a Part...** now asks what the part is under the weathering (Painted metal, Fine paint, Car paint, Bare steel, Brushed aluminium, Tech plastic, or the game surface it already has in the project). `fab_weather` takes `base`. In the weathered look the painted texture gives way to that surface; the original look keeps the paint. A part with no base and no game surface is left as it is, and Add to Project's message says why.

**Where layerPart comes from:** EDGEmat's API in VS Code (EDGEmat 0.4 or its main build), edgemat-core in the MCP server (from 0.4.0; without it, `fab_add` says the look stays on the Desk), and in the check a bundle of EDGEmat's core built from its checkout into a scratch folder (EDGEmat's folder only read).

### Part A, offline

**Steps.** `npm run build`. Bundle EDGEmat's core from its checkout into a scratch folder (a one-file esbuild of `extensions/edgemat/src/core/index.ts`), then `node scripts/look-add-check.mjs --edgemat <the bundle>`. A crate (a body, a box on its top) is weathered on a scratch Desk: the body over bare steel with Rusty edges and Grime, the box with Dust and no base. It goes into a scratch project, first without layerPart, then with it, then again.

**Expected.**
- **Without layerPart:** the look stays on the Desk and says why, with no look entity.
- **With it:**
  - The look `crate_rusty` carries the body, and the box is left as it is, saying it needs a base surface.
  - The `.mlmask` and `crate_rusty.ent` are in the project.
  - The mesh has `default` as it was and `crate_rusty` with the body on `crate_body_crate_rusty`.
  - That entry's `.mi`, on `multilayered.mt`, names the mask and a setup of three layers: bare steel, rust, grime.
  - The look's entity shows `crate_rusty`.
- **Adding again:** one `crate_rusty`, with the look in the record.
- **Add to Library** (since 2026-12-08): the look goes into the Library's item (its entity, mask, and `crate_rusty` beside `default` in the item's mesh), the box left with why; the Library's **Add to Project** puts the look's entity in a second project; Add to Library again without layerPart updates the item and says why the look stayed on the Desk.

### Run 3, 2026-12-09: part A passed, with part B's two findings fixed

**28 of 28** (3 new: no mask left for the box on top, which stays as it is, in the project or the Library item; the Library's Add to Project names the look), EDGEmat's checkout core. `project-view-check.mjs` and `decal-check.mjs --edgemat` (33) passed on the same build; typecheck clean, extension and MCP server.

### Run 2, 2026-12-08: part A passed, with Add to Library

**25 of 25** (the 19, and 6 new for the Library), EDGEmat's checkout `9bd7a0e`'s core, its own library from its cache. Add to Library 0.3 s (the materials kept). Typecheck clean, extension and MCP server.

### Run 1, 2026-12-07: part A passed

**19 of 19**, on EDGEmat's checkout `69c1045`, with EDGEmat's own Game Materials library read from its cache. 0.4 s for the add with the look (the materials kept from the first add), 0.2 s again. EDGEmat's note: "Tiling 2.2: the part spans about 2.16 m of its UV square, one repeat a 1 m." Also on this build: `weather-check.mjs`, `project-view-check.mjs` and `keep-check.mjs` (on a copy of the vending machine) all passed, typecheck clean (extension and MCP server).

### Part B, in VS Code (by script, or the owner)

No game and no key. Needs EDGEmat's main build (`EDGEmat\dist\edgemat-main-d6acaff.vsix` or newer, with `layerPart`), REDcode and REDbridge, and a scratch Desk with a copy of the vending machine and a scratch project.

1. **Weather a Part...** on the vending machine's body: Rusty edges and Grime in the corners, Medium; a new question, what the body is under the weathering: **Painted metal**; the look's name (asked on a prop's first look since 2026-12-08), Enter keeps `weathered`. The message ends "Add to Project carries it into the game (with EDGEmat 0.4 or later)."
2. **Add to Project** into the scratch project. The message ends "The look weathered is neon_vending_box2_weathered.ent." In the project: `neon_vending_box2_weathered.ent`, and `weathering\weathered\neon_vending_box2_body.mlmask` beside the mesh.
3. Open the mesh in REDcode's 3D view and pick the appearance `neon_vending_box2_weathered`: the body painted metal, rust on its edges and corners. **Look:** a picture from a front corner. Ask: "Is the body painted metal with rust on its edges and corners and grime in its hollows, and the other parts as in the default look?"
4. **Weather a Part...** on the back, with **The game surface it has in my project**, into the same look; **Add to Project** again: the message says the back is left as it is, since it wears its own texture, and names a base surface as the way.
5. (Since 2026-12-08, with a scratch Library.) **Add to Library** on the same Desk prop: the message ends "With the look weathered (1 part left as before, see the log)." The Library's item has `neon_vending_box2_weathered.ent`. Its **Add to Project** into a second scratch project: that project has `neon_vending_box2_weathered.ent` too.

### Part C, in the game (the owner)

1. **Pack and Play** the project from part B, and place `neon_vending_box2.ent` and `neon_vending_box2_weathered.ent` side by side (EDGEbuilder, or spawn them).
2. **Look:** the weathered one painted metal, rust on its edges, corners and vent grilles, grime in its hollows; the clean one as before; both solid. Ask: "Does the weathered machine look rusted where a real one would, and the clean one unchanged?"

| Run of part C | Date | Result |
|---|---|---|
| 1 | 2026-12-29 | EDGEweb by script in the game, REDnode 0.105.3, through View in Shadow Box, then the preview's own entities placed on the street side by side (a preview is built as Add to Project builds, but with no collision), `c4d37ad`: **the looks as expected.** weathered: rust and grime at the edges, vents and bolts. The clean one unchanged. FMc's looks beside them: Harbour rust brown round the vents, handle, bolts and front seam and running down from them, the paint whole elsewhere, reads as rusted paint; Garage dust a grey layer on the lid (from standing height a player sees little of it on a 2.2 m machine). **"Both solid" still to check. Found, both mended the same night in `ab3ab03`:** on Painted metal the dark body turned white under its rust, beside a black front (the surface's own color); now a part keeps its own color on paint or plastic, the surface's closest or made new, and a bare metal shows its own (`colorUnderWear`; `look-add-check` 30). And `fab_weather` took a base that doesn't exist without a word; now "painted-metal" is understood, and one that fits nothing is refused at once with the list. For a test that walks V into a preview: `EDGEFAB_PREVIEW_COLLISION=physical` |
| 2 | 2026-12-29 | EDGEweb, `ab3ab03` with `EDGEFAB_PREVIEW_COLLISION=physical` (Add to Project's own collision in a preview), V walking for 2.5 s from 3.5 m: **both solid.** V stops 0.5 m from the faces of the weathered machine (east and north) and of the clean one (east); both upright at the end. **The white body's mend seen too:** weathered over Painted metal, the dark body stays dark grey under its rust, beside the clean one. **Every step has passed** |

### Run 2, 2026-12-07: part B by script (EDGEweb), step 3's Look passed on the owner's yes (2026-12-12)

On `edgefab-0.2.1-0e20365.vsix` with EDGEmat main `69c1045`, REDcode main `ea60d2f`, REDbridge 0.23.0, scratch data, no key; a copy of `neon_vending_box2`.

| Step | Result |
|---|---|
| 1 | As expected: the new question lists Painted metal first; "Rusty edges on 28%, Grime in the corners on 10% of it ... Add to Project carries it into the game (with EDGEmat 0.4 or later)." |
| 2 | As expected: the message ends "The look weathered is neon_vending_box2_weathered.ent."; the `.ent` and `weathering\weathered\neon_vending_box2_body.mlmask` in the project |
| 3 | **Look:** pictures taken (weathered from a front and a back corner, default from the same front corner), on the owner's page with the question. EDGEweb saw the body as pale painted metal with rust on its edges, a vent grille and the base, the other parts as in the default. **Pass:** the owner, 2026-12-12, on EDGEweb's Overnight Results page: "Yes" |
| 4 | As expected: "back left as it is: it wears its own texture, not a game surface: pick a base surface for it (Weather a Part asks, or EDGEmat's Use a Game Surface)." |

Rereads of FMa's part B findings held: Remove Weathering closed the open look's 3D tab; after a rename the look's `view.glb` names its parts by the new name. **Small things, fixed 2026-12-08:** the look line's tooltip on the Desk still said the game side was "still to come" (it now says Add to Project carries it, with EDGEmat 0.4 or later); a prop's first Weather a Part named its look `weathered` without asking (now it asks, `weathered` filled in). Also seen: a `body_red_paint.mlsetup` tab open in the project, probably from step 4's Open in EDGEmat in the Project view's test (EDGEmat's, not confirmed).

### Run 3, 2026-12-08: steps 1, 2, 4 again and step 5 by script (EDGEweb), as expected

On `edgefab-0.2.1-eb931a1.vsix`, REDcode main `ea60d2f`, REDbridge 0.23.0, scratch data, no key; fresh copies of `neon_vending_box2`; projects FabA1 and FabA2. Steps 1, 2 and 4 on EDGEmat main `69c1045` (with `c5c3a3c`), step 5 on `55c0714`. Step 3's Look not taken again (its pictures from run 2 still wait for the owner).

| Step | Result |
|---|---|
| 1 | As expected (Body, Rusty edges and Grime in the corners, Medium, Painted metal, `weathered`) |
| 2 | As expected, 122 s; "The look weathered is neon_vending_box2_weathered.ent."; the `.ent` and the body's `.mlmask` in FabA1 |
| 4 | As expected: the back left as it is, a base surface named as the way |
| 5 | As expected: Add to Library about 2 min 15 s, asked the folder and Use the game path; "EDGEfab: Neon vending Box2 is in the Library: neon_vending_box2.prop.asset. With the look weathered (1 part left as before, see the log)."; the item has `neon_vending_box2_weathered.ent`. Its Add to Project into FabA2 under 35 s; FabA2 has the look's `.ent` and the body's `.mi`, `.mlsetup` and `.mlmask`; the Project view "Props from the Library (1)" |

**Two findings, fixed 2026-12-09:** the Library's Add to Project message didn't name the look, as the Desk's does (it now ends "The look weathered is neon_vending_box2_weathered.ent."; `addFromLibrary` returns `looks` from the record, `fab_add` too); and `neon_vending_box2_back.mlmask` was written into FabA1, the Library item and FabA2 although the back is left as it is (the mask was imported before EDGEmat turned the part down; a skipped part's mask files are now taken out again). Part A run 3 checks both. **Both seen fixed in VS Code 2026-12-09** (EDGEweb by script on `c48e36b`, EDGEmat `c727342`, projects FabC1 and FabC2): the Library's Add to Project (under 1 s) ends "The look weathered is neon_vending_box2_weathered.ent."; after step 4 the only `.mlmask` in FabC1, the Library item's game files and FabC2 is the body's. The Library item's own Desk files (`source\raw\neon_vending_box2\weathering\weathered\`) still hold the back's masks, as they should: that is the prop's weathering on the Desk, which Edit on the Desk brings back.

## The Project view

Built 2026-12-07 at the owner's ask through EDGEweb (the EDGE tools' Project view convention, as EDGEwave's and EDGEdirector's): a **Project** view after Desk and before Library, listing the props EDGEfab put in the open REDcode project, grouped as **Props** and **Props from the Library**, each with a count. It reads each prop's record, `<name>.edgefab.json` beside its model under `source\raw` (core `projectProps.ts`); a prop is from the Library when `source\library.json` lists its record. The meshes, materials and textures stay REDcode's tree's to show. Three states: no project open; a project with no props (saying where it looks); rows. It follows REDcode's project (REDcode's API `project()` and `onDidChangeProject`) and watches the records, with a Refresh button. A row is labelled by its name in the project, with its Desk name beside it when that differs. Click: **Open in 3D** (the model beside the record); inline **Open in EDGEmat** and **Reveal in File Explorer**; in its menu also **Reveal in REDcode**, **Copy Entity Path** (its `.ent` game path), and **Refresh Project from Library...** on a Library prop.

### Part A, offline

**Steps.** `npm run build` in `extensions/edgefab`, then `node scripts/project-view-check.mjs`. A scratch project gets a prop from the Desk with its model, one from the Library (noted in `library.json`) without one, a broken record, a record with no mesh, and another tool's note.

**Expected.** The two props, the broken and the meshless records left out, sorted by name. The Library's prop is marked with its path and version; another tool's note marks nothing. The model, entity and mesh are found on disk. The view sits between Desk and Library, with two welcome texts, the rows' inline and menu commands, the open-folder icon and a Refresh button.

### Run 1, 2026-12-07: part A passed

**15 of 15.** Read only on the real test projects: `EDGEfab_F1` 13 props, `EDGEfab_PartMaterials` 1, `EDGEfab_Collision` none. That showed five of F1's props share one Desk name (`a_v31_facelimit`) and one Desk name is a whole prompt, so rows are labelled by their names in the project, the Desk's name beside them. `weather-check.mjs` all passed on the same build, typecheck clean.

### Part B, in VS Code (by script, or the owner)

No game and no key. Needs REDcode (0.10.10 or later, for Reveal in REDcode) and REDbridge for step 5; EDGEmat for step 4's Open in EDGEmat. Use a scratch copy of `Projects\EDGEfab_PartMaterials` (one EDGEfab prop, `vending_parts`).

1. With no REDcode project open: EDGEfab's side bar shows **Desk**, **Project**, **Library** in that order; Project says "No REDcode project is open..." 
2. Open the scratch project in REDcode: Project shows **Props (1)** with `vending_parts`, beside it "from a battered cyberpunk vending ma...". Hovering shows its entity, mesh, collision and when it was added.
3. Click the row: REDcode's 3D view opens the prop's model.
4. The row's inline icons: **Open in EDGEmat** (EDGEmat's Desk shows the mesh) and **Reveal in File Explorer** (Explorer opens on `vending_parts.ent`). Right-click: **Reveal in REDcode** selects the `.ent` in REDcode's Project tree; **Copy Entity Path** puts `edgefab_partmaterials\props\vending_parts\vending_parts.ent` on the clipboard.
5. On the Desk, **Add to Project** a prop into this project: within a few seconds, without Refresh, Project shows **Props (2)**.
6. Delete that prop's folder under `source\raw\edgefab_partmaterials\props\` in VS Code's Explorer: its row goes. Move the folder out of the project and back from a shell: the row goes and comes back, without Refresh. Open a project with no EDGEfab props (a new empty one): Project says "This project has no props from EDGEfab yet. EDGEfab looks for ... `<name>.edgefab.json`, under `source\raw` ...".
7. With a scratch Library holding a prop, the Library's **Add to Project** into the scratch project: it shows under **Props from the Library (1)**, "Library v1" beside it; its right-click has **Refresh Project from Library...**.

### Run 2, 2026-12-07: part B by script (EDGEweb), step 6's first half differed, fixed

On `edgefab-0.2.1-0e20365.vsix` with REDcode main `ea60d2f`, EDGEmat main `69c1045`, REDbridge 0.23.0, scratch data, no key.

| Step | Result |
|---|---|
| 1 | As expected: Desk, Project, Library; "No REDcode project is open. The props EDGEfab adds to a project show here once one is open in REDcode." |
| 2 | As expected: Props (1), `vending_parts`, beside it "from a battered cyberpunk vending machine wit..." (a longer cut than the step said); the tooltip gives entity, mesh, collision and the date added |
| 3 | As expected: REDcode's 3D view opened `vending_parts.glb` |
| 4 | As expected: Open in EDGEmat put the mesh on EDGEmat's Desk; File Explorer opened with `vending_parts.ent` selected; Reveal in REDcode selected the `.ent`; Copy Entity Path gave `edgefab_partmaterials\props\vending_parts\vending_parts.ent` |
| 5 | As expected: Props (2) without Refresh (the add itself about 4 minutes) |
| 6 | **First half differed:** after the prop's folder was deleted in VS Code's Explorer the row stayed (Props (2)) for the 15 s watched; moving the folder out or back from a shell wasn't noticed either (20 to 35 s); Refresh put it right each time. Second half as expected (the empty project's text) |
| 7 | As expected: Props from the Library (1), "from Neon vending Box2, Library v1"; the menu has Refresh Project from Library...; Add to Library about 5 minutes |

**Fixed 2026-12-08:** the view watched only the records (`*.edgefab.json`), and a folder deleted or moved is reported as the folder alone. A second watcher reads the records again when anything under `source\raw` appears or goes, and the view reads them again whenever it comes into sight. Step 6 to run again.

### Run 4, 2026-12-15: the project's other meshes, Game Assets and the Desk's click

Built at the owner's word while testing F3d. Three findings: a game prop on the Desk opened as a plain `view.glb`, which looked like an older viewer beside REDcode's; a crate added to the project in REDcode didn't show in EDGEfab's Project view; and there was no way to put a game asset on the Desk without going to REDcode's Game Assets, which doesn't add to it.

| What | How |
|---|---|
| The Project view | Also **Car looks** and **Meshes**: every other `.mesh` under `source\archive` (core `projectMeshes`; a prop's own mesh and a car look's patches and decals are left out). As EDGEmat's Project view lists its kinds. Click: REDcode's editor; inline **+** Add to Desk; the menu adds View in REDcode, Open in EDGEmat, Reveal in REDcode, Reveal in File Explorer, Copy Game Path |
| Game Assets | A view of EDGEfab's own below Library (`gameAssetsView.ts`, core `gameAssets.ts`): 48,366 of the game's 105,495 meshes (2.51; world proxies and sectors left out) by folder with counts, REDcode's filter (`treeFilter.ts`, copied unchanged). Read once through `archive.list` (10 s), kept as `game-meshes.json` in EDGEfab's data folder, read again when the game's file count changes or with Refresh |
| In REDcode's views | **Open in EDGEfab** on a `.mesh` in Game Assets and Project |
| A game prop on the Desk | A click opens the game's mesh (or the project's copy it came from) in REDcode's editor (`REDcodeApi.openFile`); without REDcode, the preview. The preview itself is drawn in the game's materials and decals (core `gameView.ts`, EDGEmat's core `renderMaterials`) |

**Part A passed:** `project-view-check.mjs` (23 checks), `gameprop-check.mjs` (the preview wears the game's materials, its decals see-through pictures; about 3.5 s to open), `weather-check.mjs`, `decal-check.mjs`, `wiki-check.mjs`, `annotations-check.mjs`, typecheck clean.

**In VS Code, by Claude, in a scratch window** (REDcode 0.10.18, EDGEmat 0.3.4, REDbridge 0.24.0, its own Desk): the views in order Desk, Project, Library, Game Assets; `cargo_crate_a.mesh` under **Meshes (1)**; a click opened it in REDcode's editor; Game Assets listed its folders after 14.5 s; the filter `cargo crate` gave 30 meshes with their folders open; **+** on `cargo_crate_a_destroyed.mesh` put it on the Desk in 3 s, with the message; a click on it there opened the mesh in REDcode's editor with EDGEmat's materials. Not pressed: the right-click menus, Open in EDGEfab in REDcode's views, Refresh. Part C has those.

### Part C, in VS Code: what run 4 didn't press (by script, or the owner)

No game running, no key, no Look step. Needs REDcode 0.10.18 or later, REDbridge, and EDGEmat for step 3's Open in EDGEmat. A scratch `EDGEFAB_DATA` and a scratch REDcode project holding one game mesh under `source\archive` at its game path, such as `ep1\vehicles\common\meshes\cargo_crate_a.mesh` (REDcode's Add to Project from its Game Assets makes one).

1. EDGEfab's side bar: **Desk**, **Project**, **Library**, **Game Assets**, in that order. Open Game Assets for the first time. **Expected:** a notification "EDGEfab: reading the game's meshes" with a percentage, then `base`, `dlc`, `engine` and `ep1` with their counts (about 10 to 15 s). Reload the window: the folders come back without the percentage.
2. **Filter...**, `cargo crate 3`. **Expected:** only meshes whose path holds all three words, the line "Filter: cargo crate 3 (n meshes)", the folders open. Then a filter nothing matches (`zzqq`): "No mesh matches: try fewer words". **Clear the Filter**: every folder again, and the button goes.
3. Right-click a mesh in Game Assets. **Expected:** **Add to Desk**, **View in REDcode**, **Copy Game Path**. Press each: the Desk gets it, with EDGEfab's message; REDcode's editor opens the mesh; the clipboard holds its game path. Right-click `cargo_crate_a.mesh` under Project's **Meshes (1)**: the same three, and **Open in EDGEmat**, **Reveal in REDcode**, **Reveal in File Explorer**. Press those: EDGEmat's Desk has the mesh; REDcode's Project tree selects it; File Explorer opens on it.
4. In REDcode's own Game Assets and Project views, right-click a `.mesh`: **Open in EDGEfab** is there, and puts it on EDGEfab's Desk; on an `.xbm` it isn't there.
5. Add a second game mesh to the project from REDcode's Game Assets. **Expected:** EDGEfab's Project shows **Meshes (2)** within a few seconds, without Refresh. Delete it in REDcode's Project view: **Meshes (1)**.
6. On the Desk, **Weather a Part...** on the crate from step 3 (its `crates` part, Keep its own game surfaces, Rusty edges), then click the look under it. **Expected:** its preview opens in 3D in the crate's own paint and stickers, not plain grey, with the rust's tint over it. Click the crate itself: REDcode's editor, not `view.glb`.
7. **Read the Game's Meshes Again** in Game Assets with a filter on. **Expected:** the notification again, then the same filter's matches.

### Run 5, 2026-12-15: part C by script (EDGEweb), two findings, fixed

On `edgefab-0.2.1-4a1e00e.vsix`, REDcode main `cd3ccb2` (0.10.19), EDGEmat main `a7c9ee2`, REDbridge 0.24.0, scratch data, no key.

| Step | Result |
|---|---|
| 1 | First half as expected (base 41,744, dlc 9, engine 31, ep1 6,582). **Second half differed:** after a reload, one row, "Can't read the game's files: REDbridge.exe not found ...", until Read the Game's Meshes Again |
| 2 | As expected: 8 meshes for `cargo crate 3`; "No mesh matches: try fewer words"; Clear the Filter |
| 3 | As expected, every entry in both menus |
| 4 | As expected; not offered on an `.xbm` (Game Assets; the project had none) |
| 5 | As expected: Meshes (2) about 4 s after REDcode's Add to Project. The delete done from a shell (REDcode's goes to the Recycle Bin): Meshes (1) in 0.5 s |
| 6 | **Differed:** Keep its own game surfaces wasn't offered on either cargo crate. The rest as expected: the look's preview in the crate's own paint and stickers with the rust over it; a click on the crate opens REDcode's editor |
| 7 | As expected |

**Fixed 2026-12-16:**

- **Step 1:** just after a window opens REDcode's REDbridge isn't up yet, so EDGEfab tried to start its own, though it had the list kept. The kept list now shows at once with no REDbridge, checked against the game once REDcode's is up; and whatever needs REDbridge waits up to 15 s for REDcode's, once a session.
- **Step 6:** EDGEfab read a part's material one step deep. The cargo crates' paint sits on a game `.mi` over the layered shader, and the destroyed one keeps its materials in the mesh's older preload lists. The whole chain is read now, so both have 9 layers of their own to keep. The same reading leaves out parts the look hides (`chunk_invisible.mi`: the crate's `device_stickers` and `device_caution`) and knows decals placed through a `.mi`. A prop opened with an older build keeps its old record: add it to the Desk again.
- The notification said its phrase twice; "from your project's copy" is said for a project's mesh.

`gameprop-check.mjs --edgemat` (EDGEmat's core from `630958f`): **78 checks passed**, the two crates weathered on their own 9 layers and into a project with them kept.

### Run 6, 2026-12-16: part C's steps 1 and 6 again, passed (EDGEweb, by script): part C passed

On `edgefab-0.2.1-c320c92.vsix`, fresh data and Desk, REDcode `cd3ccb2`, EDGEmat `a7c9ee2`, REDbridge 0.24.0. **Step 1:** "EDGEfab: the game's meshes: reading them, 19%" to 98%, then the four folders; after Reload Window, twice, the folders back in 0.9 s and 0.8 s, with no percentage and no error. **Step 6:** Weather a Part on `cargo_crate_a` offers "Keep its own game surfaces, its 9 layers ..." first; Rusty edges on 36% of it, its own 9 layers kept; the look's preview in the crate's own olive green with rust on its rails, rims and base; a click on the crate opens REDcode's editor. On the destroyed crate the part offered was checked, not weathered. Add to Desk on the project's mesh says "from your project's copy".

### Run 3, 2026-12-08: step 6 again, passed (EDGEweb, by script): part B passed

On `edgefab-0.2.1-9ac30c5.vsix` (the installed code checked against it), REDcode main `ea60d2f`, REDbridge 0.23.0, no key. The prop's folder moved out of the project from a shell: its row and the Props group gone without Refresh in 0.4 s; moved back: Props (1), `vending_parts`, in 0.4 s (0.6 s a second time). Deleted in VS Code's Explorer: the row gone without Refresh, seen at the first read 3.3 s after the confirm (an upper bound, most of it switching side bars; the Explorer's compact row deleted the parent `edgefab_partmaterials` folder with the prop inside, and the row went all the same). The empty project's two texts as expected. With Run 2, **all seven steps as expected** on a build with the fix. Also seen: the look line's new tooltip and the first look's name asked, `weathered` filled in.

## FMa: Weathering on a part

FM's first stage ([plan, "FM in stages"](plan.html#fm-in-stages-started-2026-12-06)), built 2026-12-06: core `weather.ts`, the Desk's **Weather a Part...** and **Remove Weathering...**, MCP `fab_weather`. A weathering look is a recipe, a game surface and where it goes. EDGEfab works out "where" from the part's shape and bakes one mask per kind into the part's UVs. The original look stays.

| What | How |
|---|---|
| The kinds | **Rusty edges** (`grunge\rust_thick\rust_thick_rough_01_300`), **Rust streaks** (`rust_thick_smooth`), **Rust all over** (`rust_thick_flaky`), **Grime in the corners** (`grunge\grime_film`), **Dust on top** (`grunge\dust_light`), **Worn edges** (`metal\steel\steel_old_scraped`), each a surface under `base\surfaces\materials` (game 2.5) |
| Where | Per texel of the part's UVs, from the whole model at full detail. **Edges:** the surface falls away from the point's plane within a few centimetres (2.5% of the model's size, 6 mm to 6 cm). **Corners:** it rises, or the spot sees little sky (16 rays per texel); a spot closed in on every side (under a box standing on it) counts as neither. **Tops:** faces looking up, open to the sky. **Streaks:** upright faces below a convex edge, long thin noise. **Patches:** large 3D noise. Every rule broken up by 3D noise in the model's space, so the mask carries on across UV seams |
| Why the shape, not mesh edges | A first build used mesh edges over 25°. On a Tripo model nearly every small edge passes that, so rust covered 72% of a part, noise everywhere. Now the whole surface is sampled evenly (up to 400,000 points) and read over a radius, which averages noise away and still sees a low-poly box's edges |
| What it writes | In the item, `weathering\<look>\`: per part a `.masklist` and its PNGs (layer 0 white 4×4, then one 512×512 mask per kind), the form REDbridge turns into an `.mlmask`; `view.glb`, a preview (each weathered part's color tinted where each kind goes; the game's look comes from the surfaces); `weathering\weathering.json` the looks (appearance `<prop>_<look>`, per part its layers, surface, amount, seed, coverage) |
| How much | Light, Medium (default), Heavy (amount 0.3, 0.55, 0.8); another seed, another pattern |
| Not yet | The game material: the layered material and the appearance are EDGEmat's (EDGEmat #22). Add to Project doesn't carry a look yet |

### Part A, offline

**Steps.** `npm run build` in `extensions/edgefab` and in `packages/edgefab-mcp`, then `node scripts/weather-check.mjs [--bridge] [--item <a Desk prop>] [--part <name>]`. A crate is made onto a scratch Desk: a body (1.0 × 0.8 × 0.6 m) with each face in its own UV cell, and a box (0.6 × 0.25 × 0.4 m) standing on its top. Its body is weathered with Rusty edges, Dust on top and Grime in the corners, and each mask is read where it should and shouldn't be.

**Expected.**

- The masklist names four pictures, layer 0 white 4×4, the masks 512×512.
- Rusty edges: high along every side's edges, nothing in their middles.
- Dust: on the open top, not under the box on top, not on the sides.
- Grime: beside the box on top, more than at the top's open rim, none on an open side.
- Heavy covers more than light; the same seed gives the same mask, another seed another.
- The record and the preview model are written. A missing part, or a kind that isn't there, is refused in plain words.
- A second part joins the same look; taking it off keeps the look.
- Rename: the look, its parts and its mask files take the new name.
- Through the built MCP server: `fab_weather` lists its kinds and says the game material waits for EDGEmat #22. It weathers a part, lists the looks, refuses a missing part, and removes a look.
- With `--bridge`, the masklist imports as an `.mlmask` and exports again with four layers, on average within 1 of 255.
- With `--item`, a copy of a real Desk prop is weathered in under a minute, with its preview.

### Run 1, 2026-12-06: part A passed, after two fixes

`weather-check.mjs --bridge --item neon_vending_box2 --part body`: **all passed** (34 checks). Blender 5.3.0 rendered the preview models to look at them (Workbench, the base color picture made the active node; not part of the check).

| Check | Result |
|---|---|
| The crate's masks | Rusty edges: sides' edges 193 to 235, middles 0. Dust: open top 255, under the box 27, sides 0. Grime: beside the box 164, open rim 0, sides 0. Light 11%, heavy 21%. Three masks at 512 in 9.5 s |
| The crate, rendered | Rust along every edge, streaks down from the top's edges, dark grime round the foot of the box on top, dust on the open top |
| The vending machine's body (Tripo, 6 parts) | 8.4 s. Rusty edges on 28% of it, grime on 10%. Rendered: rust on the outer corners, the top's rim and the vent grilles |
| The vending machine's front | The products and shelves behind the glass, all recessed: 45% and 53%, which suits a cluster of cans in a hollow |
| REDbridge | The `.mlmask` made; four layers back; mean difference 0.13, largest 24 (the format compresses its tiles, so a hard edge moves a little) |
| Also on this build | `rename-check.mjs` and `names-check.mjs` all passed, the smoke test `ok` on `vending_small`, typecheck clean (extension and MCP server) |

**Fixed on the way.** (1) Mesh edges over 25° found noise all over a Tripo model (rust on 72% of a part): replaced by the surface's bend over a radius, above. (2) Occlusion per vertex couldn't see a box standing on a low-poly top (four corners), and rays leaning to the pole barely saw a wall beside a spot: now per texel, spread evenly over the hemisphere, with a closed-in spot counting as no corner. Also the preview drew a plain-colored part at 4×4, so its weathering vanished: now at the mask's size.

### Part B, in VS Code (by script, or the owner)

No game and no key. Use an Extension Development Host with REDcode, and a Tripo prop in parts on the Desk (a vending machine).

1. Right-click the prop, **Weather a Part...**: pick its body, **Rusty edges** and **Grime in the corners**, **Medium**. A progress note, then a message: "EDGEfab weathered ...'s body as the look weathered: Rusty edges on ...%, Grime in the corners on ...% of it ... In the game it needs EDGEmat's layered material, still to come", with **Open in 3D**. Under the prop on the Desk: a line "Look weathered, weathered" with "body: rusty edges, grime in the corners".
2. **Open in 3D** (the message's, or a click on the look's line): REDcode's 3D view shows the prop with the body rust-brown on its edges and corners and dark in its hollows; the other parts as they were. **Look:** a picture from a front corner. Ask: "Does the rust sit where a real machine would rust (edges, corners, vent grilles) and the grime in its hollows, with the flat panels mostly clean?"
3. **Weather a Part...** on another part, into the look **weathered**: the look's line lists both parts.
4. **Weather a Part...**, **A new look...** named `dusty`, **Dust on top**, **Heavy**, on a part with faces looking up (the body, on the vending machine): a second look line. **Look:** its look line opened in 3D, a picture from above a front corner. Ask: "Is the dust only on faces that look up, and none on the sides?"
5. **Remove Weathering...**: `dusty`, the whole look. Its line goes; `weathered` stays. Click the prop itself: Open in 3D shows it as it was, unweathered.
6. **Rename...** the prop: its look line follows, and still opens in 3D.

### Run 2, 2026-12-06: part B passed (EDGEweb, by script)

The EDGEweb session's nightly run, on `dist\edgefab-0.2.1-f11e5c7.vsix`, with REDcode main `39a410b`, REDbridge 0.23.0, a trial EDGEkit and a scratch Desk with a copy of `neon_vending_box2` (the owner's Desk only read). No key, nothing paid. **All six steps as expected.** The two look pictures (steps 2 and 4) went to the owner's Looks to judge.

| Step | Result |
|---|---|
| 1 | Body (26% of its surface), Rusty edges and Grime in the corners, Medium: "Rusty edges on 28%, Grime in the corners on 10% of it", the look's line as written |
| 2 | The look's line opened `weathering\weathered\view.glb` in REDcode's 3D view (6 submeshes, 26,569 triangles). Picture taken. **Look passed:** the owner, 2026-12-12, on EDGEweb's Overnight Results page: "Yes" |
| 3 | The back into **weathered**: "Rusty edges on 41% of it"; the line reads "body: rusty edges, grime in the corners; back: rusty edges" |
| 4 | The prop has no part called top (front, body, back, middle, base, details), so the body: "Look dusty" with dust on 19%. Picture taken. The step now says a part with faces looking up. **Look passed:** the owner, 2026-12-12, on the same page: "Seems so yes" |
| 5 | The picker offered each look whole and each part; dusty gone, weathered kept, the prop itself unweathered |
| 6 | Renamed "Rusty Vendor": folder, masks and `weathering.json` renamed; the look line followed and opened from its new path |

**Findings, fixed 2026-12-07** (`weather-check.mjs` 2 more checks, all passed): (a) after Remove Weathering the removed look's 3D tab stayed open on a deleted file: Remove Weathering now closes the look's tabs first, and taking one part off a look draws its preview again without that part; (b) after Rename the look's 3D view still listed the old names inside its `view.glb`: Rename now renames inside each look's preview too. (d) One click on the kinds picker's OK didn't take: the script's focus, no change.

## FM: checks

The four checks in [the plan, "Checks before FM is built"](plan.html#checks-before-fm-is-built-run-2026-12-06-offline), run when FM started (the owner's go, 2026-12-06). Game 2.5, REDbridge through REDcode's MCP server, a scratch project in the session's scratchpad.

**Steps.**

1. **Decals on a prop.** Search the archives for `decal`; read `base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh`: its `materialEntries`, each local material's `baseMaterial`, and `appearances.0.Data.chunkMaterials`.
2. **A mask of EDGEfab's own.**
   - Extract the dumpster's `ml_medium_dumpsters_masksset_all.mlmask` into the scratch project and export it (`project_export`).
   - Make a two-layer mask with a script (layer 0 white 4×4, layer 1 a 512×512 left-to-right gradient, a `.masklist` naming both), import it (`project_import` on the `.masklist`), and read its header.
   - Export it again and compare each layer's pixels with what went in.
3. **One round's time:** with FMe, in the game.
4. **The 3D view:** read REDcode's and EDGEmat's docs and code for layered materials in the viewer.

### Run 1, 2026-12-06: three done, one waits for the game

| Check | Result |
|---|---|
| 1 | The dumpster's 11 material entries: `ml_medium_dumpster_masksset_a_appearance_1`, `_2`, `ml_medium_dumpsters_masksset_all` (on `multilayered.mt` with its `.mlsetup` and `.mlmask`), `xdecal` (over `base\surfaces\masks\decal_normals\generic\generic_tech_01.mi`), `z_decals_a` to `z_decals_f` (over `.mi` files on `base\materials\mesh_decal_gradientmap_recolor.mt`, e.g. `z_decals_dope.mi`) and `off` (over `chunk_invisible.mi`). 6 appearances; `default` has 22 chunks, the layered body on 3, `xdecal` on 1, `off` on the other 18. **A prop's decals are submeshes of its mesh**, switched per appearance. Other decal bases seen: `mesh_decal.mt`, `mesh_decal_emissive.mt`, `vehicle_mesh_decal.mt`. 6,714 game paths contain `decal` |
| 2 | The dumpster's mask: a `.masklist` and 11 RGBA PNGs, 128×128 (layer 0 4×4). **The new mask imported** as `edgefab\test\edgefab_test_mask.mlmask`: version 3, 2 layers, 512×512, low 4×4, atlas 64×160, tile 14, flags 2. **Exported again: layer 0 exact, layer 1 within 1 of 255** |
| 3 | Not run: REDnode was not running, and the loop is FMe's |
| 4 | REDcode handed layered previews to EDGEmat (REDcode's changelog, C6). EDGEmat's `renderMaterials` draws each layer's surface and grain through its mask, with shine (2026-11-30) and bumps (M5, approximate); a live shader is proposed (REDcode #43). EDGEmat reads masks (`masks.ts`, 512²) and writes one-layer setups only (`AnyMask`): a setup of several layers is asked as EDGEmat #22 |

## F3d: Assistants in Blender

F3's last stage ([plan, "F3 Blender sources, in stages"](plan.html#f3-blender-sources-in-stages-started-2026-11-26)), started 2026-11-30 at the owner's go. An assistant (Claude Code) changes a Desk prop in Blender's window through a Blender MCP server, and EDGEfab takes each save back as F3c does. EDGEfab bundles no Blender MCP server; [the design's Blender MCP section](design.html#blender-and-blender-mcp) says which and how.

| What | How |
|---|---|
| The round trip | `fab_edit` `open` (or the Desk's Edit in Blender) opens the prop in Blender's window. That window loads the modder's add-ons (no `--factory-startup`), so a Blender MCP add-on starts there. The assistant runs its Python in that Blender, saves with `bpy.ops.wm.save_mainfile()`, and F3c's save handler exports and EDGEfab takes it, as with Ctrl+S |
| The right Blender | A Blender MCP add-on listens on one port (9876 by default), so with another Blender open, the assistant may be driving that one. `fab_edit` tells it to check `bpy.data.filepath` is the `blend` it answered first, and to ask the user to close the other Blender if not |
| What the assistant hears | `fab_edit` `last`: the last save from Blender's window, **taken** (what changed, notes, checks) or **refused** (why; the prop is as it was), from `edit_last.json` in the item, whoever watched that Blender (the extension or the MCP server). `waiting` while a newer save is being taken. Gone with Undo Blender Edits, left out of the Library |
| EDGEfab's checks after a save | Taken all the same, said in the message, `last` and `take`: a part that **doesn't touch the rest** (new, or touching before; more than 1 cm or 1% of the height away), **over three times the triangles** at full detail and over 50,000, **under 0.8 or over 1.25 times as tall** |
| Parts | A part is the objects that share a material, named by the first: two handles on one material are one part. `fab_edit`'s description says so |
| Too fine for the game | A part over 65,535 vertices after its UV seams and tangents is refused, now in plain words naming the part ("Part body is too detailed for the game: 99,946 vertices ... Make it lighter (a lower subdivision level, or Blender's Decimate modifier)"). Before, it said `submesh_00_LOD_1 has 99946 vertices after tangents` |

### Part A, offline

**Steps.** `npm run build`, then in `extensions/edgefab`: `node scripts/assistant-check.mjs`. On a scratch Desk, the crate from `blender-fixture.py` opens in **Blender's window** as `openInBlender` opens it (it shows for about 20 seconds), with `assistant-fixture.py` standing in for an assistant through a Blender MCP server: Python from a timer on Blender's main thread, the data API (no 3D view), `bpy.ops.wm.save_mainfile()`, waiting for `edit_last.json` after each save. Then the built MCP server's `fab_edit` `last`.

**Expected.**

- the assistant's `bpy.data.filepath` is the prop's `edit.blend`;
- a handle on each side (two objects, one material): taken, one new part, no checks;
- a badge left 30 cm in front: taken, a new part, one check ("badge doesn't touch the rest: it is 30 cm from front_marker");
- the body subdivided five times: refused in plain words naming the part, the prop as it was;
- four times, and everything twice as big: taken, with the triangles check and the size check, and the badge (apart before) not checked again;
- a part without UVs: refused, recorded with why, the prop as it was;
- the extension's side (`onTaken`, `onFailed`) heard the same: 3 taken, 2 refused, each taken save with its checks;
- `fab_edit` `last` through the server: offers `last`, tells an assistant with a Blender MCP server what to do; the refused save, why and the `blend`; a newer save: `waiting`; after Undo Blender Edits, nothing to report and the crate's own parts.

F3c's `edit-check.mjs --item` adds one check: a real prop through Blender and back unchanged gets no checks.

### Run 1, 2026-11-30: part A passed, after a fix

`assistant-check.mjs`: **24 of 24** on the second run. The first run's step "everything twice as big and far too fine" (the body subdivided five times) was refused by prepare with `submesh_00_LOD_1 has 99946 vertices after tangents; the game takes 65535`: right to refuse (the simplifier keeps a part under the limit, then its UV seams and tangents split vertices again), wrong in words. The message now names the part in plain words (above), and the check has it as its own step, beside a four-times step that is taken. Blender 5.3.0, Blender's window open 18 s.

With the change: `edit-check.mjs --add --item` on a copy of `neon_vending_box2` **53 of 53** (new: no checks on the unchanged round trip), `edit-window-check.mjs` passed, the smoke test `ok` on the vending machine's source, typecheck clean (extension and MCP server).

### Part B, with an assistant (the owner)

Needs a Blender MCP server, installed by the owner (it is someone else's software): [the design](design.html#blender-and-blender-mcp) recommends Blender Lab's, the one behind Claude's Blender connector.

Needs a prop named **crate** on the Desk that EDGEfab made, not one of the game's: Edit in Blender refuses a game prop (the owner's finding, 2026-12-15, with the game's cargo crate). `Projects\EDGEfab_F3d\crate.glb` is one, planks and a steel frame, for **Import a Model...** (checked: 2 parts, `planks` and `frame`, 0.6 m tall).

1. **Set up.** In Blender 5.3, add Blender Lab's MCP add-on (from Blender Lab's MCP server page: drag its install link into Blender, once for the repository, once for the add-on); in Edit, Preferences, Add-ons, MCP: Auto Start on, port 9876. Register its server with Claude Code (`claude mcp add blender -- "<the server's blender-mcp.exe>"`, the path from Claude Desktop's Blender connector, or Blender Lab's page). Close Blender. **Expected:** `claude mcp list` shows `blender`; it connects once a Blender with the add-on is open.
2. **The wrong Blender.** Open Blender by itself (the add-on starts on 9876). In Claude Code: "Open the crate on EDGEfab's Desk in Blender and add a handle on each side." **Expected:** EDGEfab's Blender opens the crate, and the assistant finds that the Blender it reaches is not the crate's file (`bpy.data.filepath`), changes nothing and asks you to close the other Blender.
3. **The handles.** Close the other Blender and ask again (or say go on). **Expected:** the handles appear in the crate's Blender, it saves, and the assistant reports what EDGEfab took from `fab_edit` `last`: a new part (`handle_left` or such), no checks. The Desk shows the save; Open in 3D shows the handles.
4. **A slip.** "Put a small sign 30 cm in front of it, not touching it." **Expected:** taken, and the assistant passes on EDGEfab's check: the sign doesn't touch the rest, and how far.
5. **From the Desk.** Close Blender. On the Desk, Edit in Blender on the crate; then ask the assistant to "remove the sign in the Blender that's open". **Expected:** it changes the window the extension opened; VS Code's message says the save was taken, the sign gone; `fab_edit` `last` says the same.
6. **Into the project.** Add to Project again. **Expected:** the handles part has its own material; in the game (optional), the crate with its handles.

| Run | Date | Steps | Result |
|---|---|---|---|
| 1 | 2026-12-12 | 1 | **Step 1 done.** The owner installed Blender Lab's add-on (`mcp` 1.0.3, in Blender 5.3 on `L:`, Auto Start on) and Claude's Blender connector in Claude Desktop (1.0.1). Claude found the server at `%APPDATA%\Claude\Claude Extensions\ant.dir.gh.blender.blender-mcp\.venv\Scripts\blender-mcp.exe` and registered it at the owner's go (`claude mcp add blender -s user -- "<that path>"`): `claude mcp get blender` "Connected". Checked through the server by a script: `blender-mcp` 1.27.0, 26 tools, and `get_objects_summary` answered from the open Blender 5.3 (the default Camera and Cube). Steps 2 to 6 are the owner's, in a new Claude Code session (one started before the registration doesn't have the server) |
| 2 | 2026-12-15 | 2 to 5 | **As expected.** The owner, with the EDGEfab session as the assistant (it had both servers, and knew step 2's trap from writing it, so a fresh session's answer to that step is not tested), on `Projects\EDGEfab_F3d\crate.glb`, Blender 5.3.1. 2: EDGEfab's Blender opened the crate; the Blender reached held the default cube, nothing changed in it, the owner asked to close it. 3: the crate's Blender took the MCP port by itself once the other closed; two steel handles, "3 parts, added: handle_left", no checks; the owner sees a handle on each side in Open in 3D. 4: a sign, taken, "sign doesn't touch the rest: it is 30 cm from frame". 5: from the Desk's Edit in Blender, the sign removed in that window; VS Code's message "3 parts, gone: sign", `fab_edit` `last` the same. Blender asked to save when the owner closed it after step 4: a click in the 3D view after the save (its one logged operator); right after a save the file isn't marked changed, so not EDGEfab's. VS Code's message said the save twice ("took crate's save from Blender: Took your save from Blender"): reworded ("EDGEfab, crate: Took your save ...") |
| 3 | 2026-12-15 | 6 | **As expected: F3d passed.** The owner's Add to Project put the crate in the open project with 3 materials, the handles' own among them (`crate_handle_left.mi`, beside `crate_planks.mi` and `crate_frame.mi`). The optional look in the game not done |

## F3c: Edit in Blender

F3's third stage ([plan, "F3 Blender sources, in stages"](plan.html#f3-blender-sources-in-stages-started-2026-11-26)): core `edit.ts`, EDGEfab's own Edit in Blender (the owner, 2026-11-29). Blender's window opens a Desk prop; each save there comes back onto the Desk.

| What | How |
|---|---|
| What Blender opens | Level of detail 1 of the prepared model (`view.glb`, with its textures): one object per part, named by the part, its material named the same; real size; turned half round so its front is on Blender's front (-Y, glTF's +Z); the back faces prepare added left out (a triangle that is another's corners wound the other way, on double-sided materials); the painted glow taken off. Written as `edit_start.glb` each time; a new Blender file (`edit.blend`, kept in the item) is started from it |
| Each save | Edit in Blender's script in Blender exports the visible meshes (the same export as Import a Model) to `edit_saved.glb` and says so on its output; EDGEfab prepares it as a Blender model (turned half round to face forward, its objects' names as parts) beside the item first, so a refused save leaves the prop as it was; then it takes the old model's place, is kept as `edited.glb` (the source Fix Mesh starts from), and the painted glow goes back on |
| Out of date | The Blender file is out of date when the prop changed since its last save (Fix Mesh, Set Size, Undo): EDGEfab asks, as you left it or start again from the prop |
| Fix Mesh in between | A fix made after the Blender file was started is lost by the next save from it, and the message says so |
| Undo Blender Edits | The prop as it was before the first save (fixed, if it was), from `before_edit\`; the Blender file goes |
| A part with no name | Blender's `Cube` with `Material` says nothing, so that part is named by where it sits (`left`, `top`); the others keep theirs. Before, one such part made every part lose its name |
| The Library | Takes the Blender file and the edited model; leaves `before_edit\` and the edit's scratch files on the Desk |

### Part A, offline

**Steps.** `npm run build`, then in `extensions/edgefab`:

- `node scripts/edit-check.mjs --add --item "<a Desk prop>"`. On a scratch Desk, the crate from `blender-fixture.py`, opened as Edit in Blender opens it, with Blender in the background as the modder: Edit in Blender's own script, then a script that changes the scene and saves, as Ctrl+S would. `--item` copies a real Desk prop (only read) through Blender and back with no change. `--add` adds a crate to a scratch project before and after an edit, through REDbridge (needs the game's files).
- `node scripts/edit-window-check.mjs`: the session as the extension runs it (`openInBlender`), in **Blender's window** (it shows for a few seconds), with a timer in Blender raising the lid and saving twice, then quitting.

**Expected.** On the crate:

- Blender opens one object per part by the part's name, level of detail 1, its front at glTF +Z;
- a handle added on the lid and the lid 5 cm up come back: a sixth part, `handle`, the others by name, the body where it was to the millimetre, the lid 5 cm up and nowhere else, still facing forward, the body's color texture the same pixels; the edited model kept, the model before kept for Undo, the record and the history;
- the Blender file opens as it was left next time; the handle deleted and Blender's Cube with a new `Material` added: `handle` gone, the cube named by where it sits, the others keep their names;
- Fix Mesh after an edit starts from the edited model and still faces forward; the Blender file is then out of date, and a save from it says the fix is gone;
- a save with a part without UVs is refused in plain words, and the prop is as it was;
- a model taken from an FBX (an assistant's way, F3d) comes in through Blender;
- Undo puts every file back byte for byte, leaves no Blender file, edited model or `before_edit\`; again, it is refused; edited, renamed, then undone, the model takes the new name.

On the real prop: the back faces and the painted glow left out of what Blender opens; back from Blender unchanged, its parts, size, every part's place (within 2 mm), painted glow, level of detail 1 (within 2%) and color textures (the same pixels) kept; Undo puts it back. With `--add`: the second Add to Project makes the handle's material and keeps the others'.

In Blender's window: Blender starts the file and says both saves, both come back, the record counts 2, the model is 4 cm taller, the Blender file is kept.

### Run 1, 2026-11-29: part A passed

Blender 5.3.0 (Steam, `L:`). The real prop: a copy of `neon_vending_box2`.

| What | Result |
|---|---|
| `edit-check.mjs --add --item` | **51 of 51**, after the fixes below |
| The crate | About 1 s a save taken. "Took your save from Blender 5.3.0: 6 parts, added: handle. Now 1.03 m tall (it was 0.88 m). Triangles per level of detail (1 / 2 / 4): 268 / 268 / 268 before, 280 / 280 / 280 now." The body 0.00 mm from where it was, the lid up 50.00 mm. Then "6 parts, added: left, gone: handle" |
| The vending machine, through Blender and back | 4.1 s. 16,413 of LOD 1's 26,569 triangles opened (the rest are prepare's back faces), no painted glow in Blender. Back: its 6 parts, 2.200 m, every part 0.00 mm from where it was, the painted glow on 5 parts at 3, LOD 1 26,567 triangles, its 5 PNG color textures the same pixels. LOD 2 and 4 made today's way (19,767 and 17,644; see "F3b: Fix Mesh", Run 2) |
| Add to Project before and after an edit | First 5 materials; after a handle, 6, with the 5 unchanged ones kept |
| `edit-window-check.mjs` | **All passed**, 12.4 s: Blender's window started the file, two saves came back, the record counts 2, the lid 4 cm up |
| `fab_edit` through the built MCP server (a crate on a scratch Desk) | `files` gave the GLB to start from and the Blender file; `take` with the crate's FBX came in through Blender ("5 parts, gone: handle", what was left aside, the missing texture); `fab_desk` shows `edited` (2 saves, Undo); `undo` put it back; a second `undo` and a `take` without a file refused in plain words. `open` not tried here: it opens Blender's window for the modder (part B) |
| The earlier checks on the same build | `fix-check.mjs --library --item` 35 of 35 (Fix Mesh now starts from an edited model when there is one), `blender-check.mjs --add` 47 of 47, `front-check.mjs` 3 of 3, the smoke test `ok`, `rename-check.mjs` all passed; typecheck clean (extension and MCP server); the core package builds |

**Found while building it, fixed the same day:**

- The painted glow was lost: the old model's files, its glow maps among them, went before the glow was put back. They now go after, as in Fix Mesh.
- `fab_edit`'s `files` named a starting model that was only written for a new Blender file. It is written each time now, the prop as it is.
- **Blender's own names took every part's name away.** A modder's new `Cube` with `Material` has no name of its own, and one such part made the whole model fall back to `crate_00` and so on. Found writing part B's steps; now that part is named by where it sits. This changes Import a Model too: a few named pieces with one unnamed keep their names.

### Run 2, 2026-11-29: part B steps 1 to 5, by script (EDGEweb)

The EDGEweb session's nightly run, on `dist\edgefab-0.2.1-9bd95a9.vsix` with REDcode 0.10.17 and Blender 5.3.0, in a trial EDGEkit on a scratch profile and a scratch Desk. Real mouse and key input went to Blender's window only, read from captures of that window. No key, no game. Props: a crate made from an FBX ("From a file", not a `.blend`) and the Tripo prop "Neon vending Box2".

| Step | Result |
|---|---|
| 1 | **As expected.** "Blender is opening crate. Change it there and save (Ctrl+S): each save comes back to the Desk. Its front is the side Blender's Front view shows." Status bar "Blender: crate". One object per part (body, front_marker, label, lid, pipe); Front view shows the front marker; under 1 m on the grid. Textures not judged (solid view) |
| 2 | **As expected.** A cube (Add, Mesh, Cube from the header menu) with a new material, the lid up 5 cm, Ctrl+S: "6 parts, added: top. Now 1.10 m tall (it was 0.88 m). Triangles per level of detail (1 / 2 / 4): 268 / 268 / 268 before, 280 / 280 / 280 now." with Open in 3D. The Desk: "Edited in Blender, 1 save", the note "One had no name of its own, so it was named by where it sits: top." Open in 3D: the cube on the raised lid, the body's texture there |
| 3 | **As expected.** Blender opened again as left; the cube deleted and saved: "5 parts, gone: top. Now 0.93 m tall (it was 1.10 m)." One extra unchanged save by the script's mistake ("6 parts.") left the Desk at 3 saves, while the status bar said 2 (finding 1) |
| 4 | **As expected.** Neon vending Box2, saved with no change: "6 parts. Triangles per level of detail (1 / 2 / 4): 26,569 / 14,625 / 12,869 before, 26,567 / 19,767 / 17,644 now." Open in 3D the same picture from the same angle, the glowing strip there; the Desk still "Glows in places". Levels 2 and 4 heavier: the prop predates 2026-11-14's levels of detail (see "F3b: Fix Mesh", Run 2). Its notes changed (finding 2) |
| 5 | **As expected.** "Undo Blender Edits on crate? It goes back to how it was before your first save from Blender, and the Blender file with your edits is removed." (Undo Edits / Cancel), then "crate is as it was before Edit in Blender." 88 cm, 268 / 268 / 268, 5 parts, no Edited row, no Undo in the menu, `edit.blend` gone |
| 6 | Editor half as expected 2026-12-28 (`ea2165b`, EDGEweb by script): "6 parts, added: top"; Add to Project again left the 5 `.mi` byte for byte the same and made `crate_top.mi`; 62 files packed. **In the game, 2026-12-29** (EDGEweb, as F3a's step 5, `2c962bc`): the cube on the lid in its own color, the other five parts with theirs |

**Findings, fixed 2026-11-30:**

1. **The status bar counted this Blender window's saves, the Desk every save.** They disagreed when Blender was opened twice. The status bar now shows the Desk's count (`EditResult.saves`).
2. **The notes after a save forgot where the prop came from.** Each save is prepared as a Blender model, so "Turned a quarter to face forward: Tripo's models face sideways." became "Turned half round to face forward: its front was glTF's...", and "Scaled to 2.2 m tall." went. That half turn only undoes the turn EDGEfab gave the model it opened in Blender. Now a save keeps the prop's own facing note, and its scale note while the height stays within 1%. "Its 6 parts keep the model's own names" stays, since that is true of the edited model.

Also seen: each "took ... save" message left the screen 3 to 8 seconds after it showed. VS Code hides notifications after a while and keeps them in its notification list; the Desk's menu has Open in 3D too. Left as it is.

### Run 3, 2026-11-30: part A passed again

After the two fixes: `edit-check.mjs --add --item` on a copy of `neon_vending_box2`, **52 of 52** (new: the notes keep "Turned a quarter to face forward: Tripo's models face sideways." and "Scaled to 2.2 m tall."; the save count in `EditResult`). The smoke test `ok` on the vending machine's source. Typecheck clean (extension and MCP server). Steps 1 to 5 to see again only for the status bar's count and the notes in step 4.

### Run 4, 2026-11-30: part A passed again, with F3d

With F3d's changes to `takeEdit` (the checks after a save, the record of the last save): `edit-check.mjs --add --item` on a copy of `neon_vending_box2` **53 of 53** (new: no checks on the unchanged round trip), `edit-window-check.mjs` passed. VS Code's message after a save now adds EDGEfab's checks, as a warning, when there are any (seen in F3d's part B).

### Run 5, 2026-11-30: steps 3 and 4 again and the save warning, by script (EDGEweb)

The EDGEweb session's nightly run, on `dist\edgefab-0.2.1-2336986.vsix`, in a trial EDGEkit on a scratch Desk, Blender 5.3.0, on Neon vending Box2. Changes made in the Python console of the Blender that EDGEfab opened, then Ctrl+S.

| What | Result |
|---|---|
| Step 3, the status bar | **As expected.** "Blender: Neon vending Box2" before a save, then "..., 1 save" to "6 saves", each the Desk's "Edited in Blender, N saves". After Stop Watching, closing Blender and Edit in Blender again: no count until the next save, then "7 saves" |
| Step 4, saved unchanged | **As expected.** The Desk keeps "Turned a quarter to face forward: Tripo's models face sideways." and "Scaled to 2.2 m tall."; no "Turned half round" note. Info message: "6 parts. Triangles per level of detail (1 / 2 / 4): 26,569 / 14,625 / 12,869 before, 26,567 / 19,767 / 17,644 now." (levels 2 and 4 as explained in "F3b: Fix Mesh", Run 2: the prop predates the levels of 2026-11-14) |
| The save warning (F3d's check, in VS Code) | **As expected.** A 20 cm `Cube` with a new `Material`, 30 cm off the prop's side on the floor: a warning with Open in 3D, "... 7 parts, added: base_2. ... base_2 doesn't touch the rest: it is 30 cm from body. If it should be attached, move it in Blender and save again. ...", the same in the output channel as "Check: ...". Deleted and saved: info, "6 parts, gone: base_2" |
| Scaled by 2, then back with `front` subdivided twice | **As expected.** Warnings: "It is 4.40 m tall now, 2.00 times what it was (2.20 m) ..."; then "It has 3.4 times the triangles it had at full detail (26,567 to 89,546) ..." with the size check back to 0.50. Undo Blender Edits put it back (26,569 / 14,625 / 12,869, its old notes) |

**Findings, fixed 2026-12-01:**

1. **A box on the floor beside the prop was named `base_2`**, beside the prop's own `base`, where its side says more. A part with no name of its own, among named ones, that lies wholly off the rest of the prop on some side is now named by that side (`left`, `right`, `top`, `front`, `back`), the most off-centre one; otherwise by where it sits, as before (core `parts.ts`, only for models with their own names, so Tripo's part names don't change).
2. **The note on a part simplified to fit said "Part 1 was simplified from 150216 to 69238 triangles ... 65535 vertices"**: by number, and without the thousands separators the other notes have. It now names the part ("Part front was simplified from 150,216 to ...").

**Check:** `node scripts/names-check.mjs` (new, offline, no Blender): a tall prop with a body, base and sign, and Blender's `Cube` with `Material` set on the floor beside it (`left`; the old code gave `base_2`), on top (`top`) and against its front (`front`); a dense 250 x 250 panel simplified, its note by name with separators. All passed. Again on the same build: `edit-check.mjs --add --item` on a copy of `neon_vending_box2` all passed, `assistant-check.mjs` all passed, `blender-check.mjs --add` all passed, `front-check.mjs` all passed, typecheck clean (extension and MCP server).

**Found by the check, open:** a model with **no normals** of its own is split into flat triangles before it is simplified, so a part over about 16,000 triangles without normals can't be brought under the game's limit and is refused ("has too many vertices for the game ... even simplified"). Blender's and Tripo's models carry normals; a GLB from elsewhere may not. **Fixed 2026-12-02**: normals made smooth with sharp edges, so a dense part is simplified ([its test](#normals-made-for-a-model-without-them)).

### Run 6, 2026-12-01: Run 5's two fixes in VS Code, by script (EDGEweb)

On `dist\edgefab-0.2.1-266349b.vsix`, the same setup as Run 5 (REDcode 0.10.17, REDbridge 0.19.0, Blender 5.3.0, Neon vending Box2).

| What | Result |
|---|---|
| The floor box (20 cm `Cube` with `Material`, 30 cm off Blender's +X side) | **As expected.** Warning: "7 parts, added: left. ... left doesn't touch the rest: it is 30 cm from body. ..."; the Desk: "One had no name of its own, so it was named by where it sits: left." |
| `front` subdivided twice (75,108 polygons) | **As expected.** Warning with the triangles check (3.4 times, 26,579 to 89,546); the Desk note "Part front was simplified from 150,216 to 69,238 triangles to stay under the game's 65,535 vertices per part." |

Undo Blender Edits put the prop back. Blender's window wasn't pictured (the capture came back blank); the editor's side was.

**Unverified:** a modder's own add-ons in Blender's window (EDGEfab opens Blender with the modder's preferences, not factory settings, and the file's own scripts off); a Blender file made with another Blender version; Blender's window on another PC.

### Part B, in VS Code

Use an Extension Development Host with REDcode, on a prop of your own on the Desk: one made from a `.blend` (F3a), and a Tripo prop with painted lights glowing.

1. Right-click the prop, **Edit in Blender**. Blender opens with the prop: one object per part, by its part's name, with its textures, at its real size; in Front view (numpad 1) you see its front. The status bar says **Blender:** and the prop's name.
2. Add a cube on top (Shift+A, Mesh, Cube), give it a new material, move one part up a little, and save (Ctrl+S). A message says what came back ("added: ..."), with **Open in 3D**. The Desk says "Edited in Blender, 1 save". Open in 3D: the cube and the moved part are there, the rest as it was, with its textures.
3. Close Blender. Right-click the prop, **Edit in Blender** again: Blender opens your file as you left it. Delete the cube, save. The message says it's gone. Close Blender.
4. On the Tripo prop: Edit in Blender, save without changing anything, close Blender. Open in 3D: it looks as it did, glow and all.
5. **Undo Blender Edits...** on the first prop: it asks first; then it is as it was, and the menu no longer offers Undo.
6. Edit in Blender, add the cube again and save, then **Add to Project**, then Pack and Play: the prop stands in the game with the cube, every other part with its own material, as before.

## F3b: Fix Mesh

F3's second stage ([plan, "F3 Blender sources, in stages"](plan.html#f3-blender-sources-in-stages-started-2026-11-26)): core `fix.ts`. Blender in the background (`--factory-startup --disable-autoexec`) cleans up a Desk prop's source model (`original.glb`, or `from_blender.glb` for a Blender file), then prepare runs again with the same maker, size and facing, and a painted glow is put back. The model before the first fix is kept in `before_fix\` for Undo Fix Mesh. What it does, in order:

| Fix | How | Left alone |
|---|---|---|
| Doubled vertices | Merged when closer than a ten-thousandth of the model's size | |
| Loose bits | An island of 8 faces or fewer, under 0.3% of the model's size, dropped | The last island of a mesh |
| Flipped faces | Per island, the faces turned against most of it turned back | Islands that aren't one sheet (an edge with 3 or more faces) |
| Small holes | A boundary loop of 3 to 12 edges, under 2% of the model's size and under a fifth of its island's, filled; its UVs from its edges | The rim of a small open piece, big openings |
| Ripples | Regions of faces within 15° of their first face: their inner vertices pressed onto the region's plane; then the flattened faces dissolved at 1° (kept apart by material and UVs) and triangulated | Regions under 6 faces or about 2% of the model's size squared; already flat; more than 3% bent across their narrow width; or one smooth bend (a quadric fit takes over 80% of their spread: a strip of a cylinder, a dome) |
| Normals | The model's own, taken back from a copy of each mesh as it came (Data Transfer, nearest face) | Flattened vertices: their normals come from the new shape |

### Part A, offline

**Steps.** `npm run build`, then in `extensions/edgefab`: `node scripts/fix-check.mjs --library --item "<a Desk prop>"`. It makes its own test model on a scratch Desk: a 1 m plate of 2.5 cm squares with 3 mm ripples, a doubled seam down its middle, a missing square, three squares turned the wrong way and a 1 mm loose speck, with a block and a pipe (an open cylinder) beside it that must not change. `--item` copies a real Desk prop to the scratch Desk (the original is only read). `--library` puts the fixed test model in a scratch Library through REDbridge (needs the game's files). Then a look: `fixMesh` on a copy of a Tripo prop, both `view.glb`s drawn lit and untextured in Blender, front and back.

**Expected.** On the test model:

- every fault is fixed and no more: the seam merged, the 6 turned triangles turned back, the 1 hole filled, the 1 speck dropped, the ripples flattened by at most their 3 mm;
- the plate's inner vertices are on its plane, the pipe still round, the block's corners where they were;
- its parts, size and facing are kept, the note and the history say it was fixed, and the model before is kept;
- fixing again gives the same report and keeps the first model before;
- Undo puts every file back byte for byte, leaving no `fixed.glb` or `before_fix\`;
- renamed after a fix, then undone, the model put back takes the new name;
- Add to Library takes the fixed model without `before_fix\`, and Undo still works on the Desk;
- a prop with no model is refused, and so is a missing Blender, in plain words.

On the real prop: its parts, size, facing, textures (byte for byte) and painted glow are kept, it stays under the game's vertex limit with tangents, and Undo puts it back. In the drawings it looks as it did, with flat areas flatter.

### Run 1, 2026-11-28: part A passed

Blender 5.3.0 (Steam, `L:`). The real prop: a copy of the Desk's `neon_vending_box2` (Tripo's multiview model in parts, with painted glow at strength 3, set to 2.2 m).

| What | Result |
|---|---|
| The test model | 2.1 s in Blender. "Merged 62 doubled vertices, flattened 1 rippled area (1,521 vertices moved, at most 3 mm), turned 6 flipped faces back, filled 1 small hole, dropped 1 loose bit (1 face). 3,467 triangles became 3,124." The plate's 1,167 inner vertices within 0.5 mm of its plane; the pipe 0.000 mm off round |
| The vending machine | 15 to 17 s. "Merged 11,017 doubled vertices, flattened 50 rippled areas (831 vertices moved, at most 2.3 mm), filled 16 small holes." LOD 1 26,569 triangles became 25,651. Its 6 parts, 2.2 m, the quarter turn, its textures byte for byte and its glow on 5 parts kept |
| `fab_fix` through the built MCP server (a copy of `vending_small`, a scratch Desk) | Fixed, then `undo: true` put it back; a second undo refused: "vending_small's mesh hasn't been fixed, so there is nothing to undo." |
| `fix-check.mjs --library --item` | **34 of 34**, after the fixes below. Add to Library through REDbridge: the fixed model in the Library item, no `before_fix\`, Undo still works on the Desk |
| Typecheck | Clean (extension and MCP server) |
| The earlier checks on the same build | `blender-check.mjs --add` all passed; `front-check.mjs` 3 of 3; the smoke test `ok` on the Tripo vending machine; `rename-check.mjs` on a copy of `vending_small` all passed |

**Found on the first look, fixed the same day.** The first build made every normal again from the shape (smooth, creases over 30°). Drawn beside the original, the vending machine came out faceted: sharper cans, rough sides, its side vents lost. Tripo's own normals had been hiding the shape's roughness. Now every vertex not flattened takes back the normal it came with (Blender's Data Transfer from an untouched copy of each mesh, with the flattened vertices masked out), and the drawings match the original.

**Also found while writing it:** a strip of a cylinder two segments wide is nearly flat across its width (2.5% against the 3% limit), so the first rule would have faceted round shapes. The quadric fit now leaves any region that one smooth bend explains. The test's pipe checks it.

**What it does to Tripo's models, honestly:** on this multiview model the ripple pass is gentle (at most 2.3 mm). Its other big change is the 16 small holes filled. F1's check saw ripple bands on a model made with Tripo's detailed shape (`geometry_quality` detailed), not this one. **Unverified:** how it looks in the game, and whether any of the 16 holes were openings meant to be there.

### Run 2, 2026-11-28: part B steps 1 to 4, by script (EDGEweb)

The EDGEweb session ran steps 1 to 4 in its trial EDGEkit (VS Code 1.143.2) on `dist\edgefab-0.2.1-903b317.vsix`, with REDcode 0.10.17, REDbridge 0.19.0, a scratch profile and Desk, and a copy of `neon_vending_box2` (6 parts, 2.2 m, painted glow at 3; the owner's Desk only read). Blender 5.3.0 found through `redcode.blenderPath`, EDGEfab's own empty. No key used.

| Step | Result |
|---|---|
| 1 | As expected, 15.1 s: progress "Fixing the mesh in Blender...", then "Preparing it for the game again..."; the message "Merged 11,017 doubled vertices, flattened 50 rippled areas (831 vertices moved, at most 2.3 mm), filled 16 small holes. 16,415 triangles became 15,960. ..." with Open in 3D and Undo Fix; the Desk's last note "Mesh fixed: ..."; `before_fix\`, `fix.json` and `fixed.glb` written; the history line. **Found:** the message's triangles didn't match the Desk's (below). The message hides itself after a few seconds; its buttons stay under the bell |
| 2 | As expected: 6 submeshes by part name, 25,651 triangles, 1.18 × 2.20 × 0.92 m, LOD 1, 2 and 4, its own textures, the blue light strip lit. No picture from before to compare flat panels with |
| 3 | As expected: Undo Fix Mesh in the menu after Fix Mesh; "Neon vending Box2's mesh is as it was before Fix Mesh..."; the "Mesh fixed" note gone (the notes end with "Scaled to 2.2 m tall." again), the levels back to 26,569 / 14,625 / 12,869, Undo Fix Mesh gone from the menu. All 34 files but `asset.json` have the same MD5 as before; no `before_fix\`, `fix.json` or `fixed.glb`; the history keeps both lines |
| 4 | As expected with `edgefab.blenderPath` an empty folder (`redcode.blenderPath` still set): at once "EDGEfab fixes meshes with Blender, and Blender isn't found...", with Set Blender Path and Get Blender (neither pressed); nothing written; the setting removed |
| 5 | Editor half as expected 2026-12-28 (`ea2165b`, EDGEweb by script): 11,017 doubled vertices merged, 50 rippled areas flattened, 16 holes filled; Add to Project about 5.5 minutes; 61 files packed. **In the game, 2026-12-29** (EDGEweb, as F3a's step 5, `c4d37ad`): the machine clean and fixed, from the same places in the same light: same shape, textures and glow, every vent and slot open as before, nothing torn, right at 9 and 16 m too; about 2% of the pixels differ, a soft sheen on the side panels. No worse than before |

**Two things it asked to look at, settled 2026-11-29:**

- **The message's triangles.** "16,415 became 15,960" was Blender's count of the source model, before prepare and without the back faces, so it matched nothing on the Desk. The message now counts the game model per level of detail, as the Desk shows it: "Triangles per level of detail (1 / 2 / 4): 26,569 / 14,625 / 12,869 before, 25,651 / 20,005 / 18,461 now." Part A gained a check.
- **LOD 2 and LOD 4 heavier after the fix** (14,625 to 20,005, and 12,869 to 18,461). Not Fix Mesh's doing. This prop was made on 2026-11-10, before the levels of detail learned to keep to the texture's charts (2026-11-14, the fix for black shards), and Set Size doesn't make them again. Fix Mesh prepares again, so its levels are made today's way, which drops less on Tripo's textures. Measured: the same `original.glb` prepared today, without Fix Mesh, gives 26,569 / 19,828 / 17,774; fixed, 25,651 / 19,893 / 18,433 (LOD 4 about 4% heavier, from the merged mesh simplifying a little less). A prop made since 2026-11-14 changes little. The farther levels are heavier, but free of black shards. Whether that costs anything in the game is unverified.

### Run 3, 2026-11-29: part A passed again

After the message change: `fix-check.mjs --library --item` on a copy of `neon_vending_box2`, **35 of 35** (the new check: the message's per-level line matches the Desk item's levels before and after). The smoke test `ok` on the Tripo vending machine. Typecheck clean. Step 1's message is to see again on a build with the change.

### Run 4, 2026-11-29: step 1's message, by script (EDGEweb)

On `dist\edgefab-0.2.1-9bd95a9.vsix` (REDcode 0.10.17, Blender 5.3.0, a scratch Desk), Fix Mesh on "Neon vending Box2": **as expected.** "Fixing the mesh in Blender..." (0.3 s), "Preparing it for the game again..." (4.0 s), then at 17.7 s: "EDGEfab fixed Neon vending Box2's mesh: Merged 11,017 doubled vertices, flattened 50 rippled areas (831 vertices moved, at most 2.3 mm), filled 16 small holes. Triangles per level of detail (1 / 2 / 4): 26,569 / 14,625 / 12,869 before, 25,651 / 20,005 / 18,461 now. If it's in a project already, Add to Project again to carry it over." with Open in 3D and Undo Fix; the Desk's notes end with the same line. Undo Fix Mesh put it back to 26,569 / 14,625 / 12,869. Steps 1 to 4 have now passed; step 5 is the owner's.

### Part B, in VS Code

Steps 1 to 4 have passed (Runs 2 and 4, by script); step 5 is the owner's. Use an Extension Development Host with REDcode, on a Tripo prop of your own on the Desk (with painted lights glowing, if it has them).

1. Right-click the prop, **Fix Mesh**. A progress note, then a message: what was fixed, with **Open in 3D** and **Undo Fix**. Its notes on the Desk end with "Mesh fixed: ...".
2. **Open in 3D**: it looks as it did, with its textures, parts, levels of detail and glow; flat panels are flatter, if it had ripples.
3. Right-click it again: **Undo Fix Mesh** is in the menu. Run it: the message says it's as it was, the note is gone, and Undo Fix Mesh leaves the menu.
4. Set **EDGEfab: Blender Path** to a folder with no Blender, then Fix Mesh. The error says Blender isn't found, with **Set Blender Path** and **Get Blender**. Clear the setting afterwards.
5. Fix Mesh again, then **Add to Project** and Pack and Play: it stands in the game as before, its panels no worse, no holes or dark patches.

## F3a: Blender files onto the Desk

F3's first stage ([plan, "F3 Blender sources, in stages"](plan.html#f3-blender-sources-in-stages-started-2026-11-26)): a `.blend`, FBX or OBJ opened by Blender in the background (core `blender.ts`), exported as one GLB, then F1's prepare.

### Part A, offline

**Steps.** `npm run build`, then `node scripts/blender-check.mjs --add` and `node scripts/front-check.mjs` in `extensions/edgefab` (Blender found by the search, or `--blender <blender.exe>`; `--add` needs the game's files for REDbridge, not the game running). Blender first makes a test crate with `scripts/blender-fixture.py` as `crate.blend`, `crate.fbx` and `crate.obj`. The crate has:

- a textured body with a bevel modifier, and a plain-colored lid;
- a part made from nodes with no picture, and a part pointing at a texture file that isn't there;
- a front marker on Blender's front (-Y);
- a hidden box, a camera, a light and an armature;
- a script inside the `.blend` that would write a file if it ever ran.

Each file goes onto a scratch Desk (`EDGEFAB_DATA`). The `.blend` and FBX props then go into scratch projects.

**Expected.** For each file:

- the five visible parts come by name, without the hidden box, and the Desk item's parts and materials keep those names;
- about 0.88 m tall, with a color texture for the body;
- the record names Blender's version, and the source is kept;
- its front marker is turned half round to glTF's -Z, the game's forward, and the notes say so.

The facing check prepares a box with a front marker at glTF's +Z three ways: as a GLB from anywhere it is turned half round; with WolvenKit's node names (`submesh_00_LOD_1`), or SharpGLTF as the generator, it is left as it is.

For the `.blend`:

- the camera, light, armature and hidden object are named as left aside;
- `pipe_noise` is named as having no picture, and `label_gone.png` as missing;
- its own script never ran.

A broken FBX fails in plain words and leaves no Desk item. A PNG is refused. With `--add`, both props have their mesh, entity and five applied materials in the project.

### Run 1, 2026-11-26: part A passed

Blender 5.3.0 (Steam, `L:`), found by the search through Steam's library list. **35 of 35.** About 2 seconds a file in Blender; the whole check, Add to Project included, about a minute.

| File | What Blender said |
|---|---|
| `crate.blend` | 5 parts: body, lid, pipe, label, front_marker. Left aside: armature, camera, hidden object, light. No picture: pipe_noise. Missing: label_gone.png |
| `crate.fbx` | 5 parts. Left aside: armature, camera, light. The node material comes back plain from FBX, so no "no picture" line |
| `crate.obj` | 5 parts (OBJ has no camera, light or armature) |
| `broken.fbx` | "Blender could not open the file: Error: ASCII FBX files are not supported ..." |

**Found on the first run, fixed in the fixture:** Blender's own FBX export writes hidden objects as shown ones, so the hidden box came back visible at 2 m and made the crate 2.1 m tall. The fixture now exports visible objects only, as a modeller's export would.

**Seen, not settled: which way a Blender model faces.** Blender's front (-Y, the side the Front view shows) lands at glTF's +Z. That is glTF's own convention for an asset's front, so a GLB from anywhere faces the same way. Prepare leaves both as they are. Tripo's models are turned to glTF's -Z, which the game showed is the entity's forward (2026-11-09). **So a Blender model, and a GLB, face the entity's back.** For the owner: turn both to face forward by default, or leave them. A game mesh exported from REDcode and changed in Blender already faces the game's way, so it must not be turned. **Settled by the owner 2026-11-28: turn them** (Run 4).

The smoke test passed on the same build (a Tripo prop in parts from the Desk: 6 parts, back faces added, `ok`).

### Run 2, 2026-11-27: part B steps 1 to 4, by script (EDGEweb)

The EDGEweb session ran steps 1 to 4 in its trial EDGEkit (VS Code 1.143.2) on `dist\edgefab-0.2.1-e38806c.vsix`, with REDcode main `d21b9a6` (0.10.17), REDbridge 0.19.0, a scratch profile, Desk and Library, and the crate from `blender-fixture.py`. EDGEfab found Blender 5.3.0 with its own Blender Path empty (that profile has `redcode.blenderPath` set; the search without it was not tried there). No key used.

| Step | Result |
|---|---|
| 1 | As expected, about 2 s: "EDGEfab made crate: 3 levels of detail. 0.88 m tall, ready for the game. Left aside: armature, camera, hidden object, light...", `pipe_noise` and `label_gone.png` named, Open in 3D and Reveal. No `autoexec_ran.txt`. The record names `crate.blend` and Blender 5.3.0 and keeps `original.blend`. **Not seen:** the picker's three kinds, since that profile uses VS Code's simple file dialog, which lists no kinds |
| 2 | 5 submeshes, 268 triangles, 0.92 × 0.88 × 0.72 m, LOD 1, 2 and 4; the body checkered, the lid blue, the pipe plain, the marker red. **Found: the parts listed as `crate_00` to `crate_04`, not by Blender's names.** Facing: the front marker at glTF +Z, as Run 1 says |
| 3 | As expected: "Opening crate.fbx in Blender...", then "EDGEfab made crate_2 ...", left aside armature, camera, light |
| 4 | As expected: "EDGEfab opens .blend files with Blender, and Blender isn't found..." with Set Blender Path and Get Blender (neither pressed); no Desk item; the setting cleared again |
| 5 | Editor half as expected 2026-12-28 (`ea2165b`, EDGEweb by script): added and packed, 16 files. **In the game, 2026-12-29** (EDGEweb by script in the game, REDnode 0.105.3, through View in Shadow Box, then the preview's own entities placed on the street side by side (a preview is built as Add to Project builds, but with no collision), `2c962bc`): textures right; placed unturned, the red front marker faces +Y, the way the entity faces. **Solid**, the same night (`ab3ab03` with `EDGEFAB_PREVIEW_COLLISION=physical` (Add to Project's own collision in a preview), V walking for 2.5 s from 3.5 m): V stops 0.5 m from the crate's faces, V's own width, from the east and the north; the crate stands where it was put, not pushed or fallen; with it taken away the same walk goes 6.4 m straight through. A slow walk only, and a preview's files, not a packed mod's (F1's packed props were solid in the game with the same collision) |

**The finding, fixed 2026-11-28.** Prepare keeps a model of ten pieces or fewer as it is, and named parts only for Tripo's, so Blender's object names were dropped and the materials came out as `crate_00` and so on. Part A checked Blender's report, not the Desk item, so it missed this. Now (core `parts.ts`, `ownGroups`), a model of ten pieces or fewer with at least two materials gets one part per material, named by its object, else by its material. Made-up names (`Cube.001`, `mesh_0`, `Object_3`) don't count, and pieces that share a material are one part. A model with one material, or a part with no name of its own, stays as before. Part A gained two checks: the Desk item's parts are `body, front_marker, label, lid, pipe`, and its materials `<name>_body` and so on.

### Run 3, 2026-11-28: part A passed again

After the fix: **37 of 37** without `--add`, and all passed with `--add` (both props into scratch projects). The smoke test passed on the same build (the Tripo vending machine in parts: 70 pieces into 6 parts, back faces on 5, `ok`), so Tripo's models are named as before.

### Run 4, 2026-11-28: part A passed after the turn forward

The owner's call on Run 1's facing: turn them. Prepare's default front is now by who made the file (core `prepare.ts`, `madeBy`): Tripo's turned a quarter, as before; a game mesh exported by WolvenKit (SharpGLTF as the generator, or nodes named `submesh_00_LOD_1`, which an edit in Blender keeps) left as it is; anything else turned half round. Part A gained two checks per file (the front marker in `view.glb` at glTF -Z, the note), and `scripts/front-check.mjs` was added.

| Check | Result |
|---|---|
| `blender-check.mjs --add` | **47 of 47.** The front marker, at glTF +Z in Blender's GLB (0, 0.40, 0.35), lands at -Z after prepare for the `.blend`, FBX and OBJ; the note "Turned half round to face forward..."; both props added with 5 materials applied |
| `front-check.mjs` | **3 of 3.** A GLB from anywhere: the marker from z 0.50 to -0.50. WolvenKit's node names, and SharpGLTF: left at 0.50 |
| Smoke test | `ok` on the Tripo vending machine in parts: still "Turned a quarter to face forward", 70 pieces into 6 parts, back faces on 5 |
| Typecheck | Clean |

**Unverified:** whether every WolvenKit export carries SharpGLTF as its generator. Two game exports on this PC do (REDbridge's, a jacket and a hat). A game mesh edited in Blender and exported again with its objects renamed would be turned.

### Run 5, 2026-11-28: step 2 again, by script (EDGEweb)

The EDGEweb session, on `dist\edgefab-0.2.1-903b317.vsix` (the part names and the turn forward), the same setup as Run 2. Import a Model... on `crate.blend`: the message after about 1.5 s, "EDGEfab made crate: 3 levels of detail, in 5 parts. 0.88 m tall, ready for the game. Left aside: armature, camera, hidden object, light...". The Desk: "5 parts, a material each: body, lid, pipe, label, front_marker", with the notes "Turned half round to face forward..." and "Its 5 parts keep the model's own names...". The 3D view: 5 submeshes, `crate_body` to `crate_front_marker`, 268 triangles, 0.92 × 0.88 × 0.72 m. The front marker (red) at z +0.35 in `from_blender.glb` and z -0.31 in `view.glb`: glTF's -Z. **Step 2 as expected.**

### Part B, in VS Code

Steps 1 to 4 ran by script (Runs 2 and 5), as expected; step 5 is the owner's. Use an Extension Development Host with REDcode.

1. **Import a Model...** on the Desk's title bar. The picker offers 3D models, glTF and "Blender, FBX and OBJ". Pick a `.blend` of your own with textures: it comes onto the Desk. The message says what Blender left out, if anything.
2. **Open in 3D** on it: its parts and textures show as they do in Blender, the parts by their names in Blender (each material one part). Its notes on the Desk say it was turned half round to face forward, and its front marker (or the side Blender's Front view shows) faces glTF's -Z.
3. **Make a Prop (EDGEfab)** on an `.fbx` in VS Code's Explorer: it comes onto the Desk the same way.
4. Set **EDGEfab: Blender Path** to a folder with no Blender, then import a `.blend`. The error says Blender isn't found, with **Set Blender Path** and **Get Blender**. Clear the setting afterwards.
5. **Add to Project** on the `.blend` prop, then Pack and Play: it stands in the game, solid, with its textures, its front (the side Blender's Front view shows) the way the entity faces.

## Normals made for a model without them

A GLB without normals (some exporters leave them out) used to get flat ones from glTF-Transform's `normals()`: every triangle its own three corners, faceted on curves, and a part over about 16,000 triangles refused, since corners that can't be joined can't be simplified either (found 2026-12-01 writing `names-check.mjs`). Prepare now makes them as Blender's Auto Smooth does (core `prepare.ts`, `smoothNormals`): an edge whose two triangles turn more than 30° is sharp, the triangles around a point joined by smooth edges share one area-weighted normal, points match to the micrometre, and a sliver with two corners on one point counts as no area. Offline, no Blender.

**Steps.** `npm run build`, then `node scripts/normals-check.mjs`.

**Expected.** Three `ok` lines and "all passed": a box without normals keeps every normal along an axis (sharp edges); a UV sphere of 4,096 triangles comes out smooth (every normal within a few degrees of the way out, vertices about one per point); a 250 by 250 panel without normals is simplified to fit ("Part 1 was simplified from 124,002 to ... triangles"), not refused. Then the smoke test (step 1 of [prepare a model](#f1-prepare-a-model-smoke-test-without-vs-code)) and `names-check.mjs`, which prepare models with normals.

### Run 1, 2026-12-02: passed

All three `ok`: the box 24 vertices, every normal along an axis; the sphere 2,145 vertices (its 33 by 65 points, seams included), the worst normal 1° off; the panel simplified from 124,002 to 92,641 triangles. Found on the way and fixed before this run: a first rule (each corner summing the triangles around its point within 30° of its own) gave corners of one point different normals on uneven surfaces, which weld can't join, so it became fans across smooth edges; and the sphere's bottom pole, whose copies differ in the last bits (`sin(π)` isn't 0), never met, leaving slivers with sideways normals, so points match to the micrometre and slivers count as no area. Also passed: the typecheck, `names-check.mjs` (4 of 4), `front-check.mjs`, and the smoke test on two Tripo models (Run 11). **Not tried:** a real model without normals from another tool (the checks build their own).

### Part B, in VS Code (by script or the owner)

A look at the same models through the extension. No game, no key, no Blender. Build: `dist/edgefab-0.2.1-7e67fde.vsix` (main `7e67fde`).

1. Run `node scripts/normals-check.mjs` in `extensions/edgefab`; it prints its scratch folder. On the Desk, **Import a Model** on `<scratch>\sphere\in.glb`, then **Open in 3D**. **Expected:** the import's notes include "Normals were missing and were made: smooth, with edges sharper than 30° kept sharp."; the sphere looks round and smooth in the 3D view, not faceted (no flat triangles catching the light).
2. **Import a Model** on `<scratch>\box\in.glb`, then Open in 3D. **Expected:** the same note; each face of the box evenly lit, its edges crisp (no shading smeared round the corners).
3. **Import a Model** on `<scratch>\dense\in.glb`. **Expected:** it lands on the Desk (before this fix it was refused as too detailed), with a note that a part was simplified from 124,002 triangles to fit the game; Open in 3D shows a gently waved panel.

### Run 2, 2026-12-02: part B passed (EDGEweb, by script)

On `7e67fde`, in a fresh scratch clone with its own `.vsix`, in the trial editor with a scratch profile and Desk, no key, no Blender, no game. `normals-check.mjs` there: three `ok`, all passed. **Step 1:** the note word for word; the sphere round and smooth (4,096 triangles, 2,145 vertices). **Step 2:** the same note; every face evenly lit, edges crisp (12 triangles, 24 vertices). **Step 3:** on the Desk, not refused, "Part 1 was simplified from 124,002 to 92,641 triangles to stay under the game's 65,535 vertices per part."; a gently waved panel. Open in 3D was pressed on the Desk row each time (the toast had gone before the script reached its button). The items are named `in`, `in_2`, `in_3`, since every file is `in.glb`: as designed.

## REDbridge ends when idle (EDGEfab #15)

Each REDbridge holds about 1 GB, and EDGEfab's MCP server kept its own for as long as the assistant ran. Since 2026-12-31 (core `bridgeRest.ts`) it ends after 15 minutes without a call, or at once for REDcode's **Stop REDbridge** when nothing uses it, and the next call starts it again. The one for the keys ends five minutes after its last use. In VS Code EDGEfab uses REDcode's, so nothing changes there.

**Steps:** `npm run build` in `extensions/edgefab`, then there: `node scripts/bridge-rest-check.mjs --real`. It asks in a folder of its own, so no other tool's REDbridge stops.

**Expected:** `all passed`: one start for two calls at once; a rest only after the idle time, never during a call or with a document open; Stop REDbridge answered `busy`, `documents` or `freed`; a real REDbridge's process gone when asked and another answering the next call.

### Run 1, 2026-12-31: passed

18 checks, the last three with the real REDbridge. Typecheck clean.

## EDGEFAB_REDBRIDGE reaches the game bridge (EDGEchat #5)

EDGEchat's plugin passes its `redbridge_exe` to EDGEfab's MCP server as `EDGEFAB_REDBRIDGE`. Until 2026-11-25 only the key store read it; the REDbridge started for game files (`fab_add`, `fab_library_add`, `fab_refresh`) came from VS Code's `edgemat.bridgePath` or `redcode.bridgePath`, else PATH. Core `bridge.ts` now takes `EDGEFAB_REDBRIDGE` first (a file, or a folder with REDbridge.exe in it), then those.

**Steps:** `npm run build` at the repo root, then in `extensions/edgefab`: `node scripts/bridge-env-check.mjs <REDbridge.exe>`.

**Expected:** a path with no REDbridge is refused in plain words; the folder of a real REDbridge.exe finds it (the log names it); the game is loaded; `all passed`.

### Run 1, 2026-11-25: passed

REDbridge 0.19.0 from REDcode's folder, the game on E:. 3 checks passed: the refusal named the path; the log said `starting ...\bridge\0.19.0\REDbridge.exe for E:\SteamLibrary\steamapps\common\Cyberpunk 2077`; the game loaded. Typecheck clean.

## Keys in REDcode's Keys (EDGEfab #10)

Built 2026-11-22 for [EDGEfab #10](https://github.com/Edgemodders/EDGEfab/issues/10), REDcode's K4d (REDcode's [design](https://edgemodders.github.io/REDcode/design/keys.html), [API](https://edgemodders.github.io/REDcode/api.html#keys); EDGEwave #12 was the pilot). The owner: "REDcode has a new key management feature now, so we need to use that". The Tripo and OpenAI keys live in REDcode's shared key store, `%APPDATA%\Edgemodders\keys`, one per service for every EDGE tool. In VS Code EDGEfab reads them through REDcode's API (`src/keys.ts`), which asks once "EDGEfab wants your OpenAI key". The MCP server reads them at each call through its own REDbridge started with `--keys` (`src/keyStore.ts`, copied from EDGEwave's), after `TRIPO_API_KEY` and `OPENAI_API_KEY`. With a REDcode that has no Keys (0.10.15 and before), EDGEfab keeps its keys in VS Code's secret storage as in 0.1.0. A key EDGEfab kept itself moves into the store once. **Released together with REDcode, EDGEwave 0.3.0 and the other K4d tools, when the owner says.**

**Part A, the MCP server without VS Code (by Claude).** `npm run build`, then `node extensions/edgefab/scripts/keys-check.mjs`: the built server against a stand-in REDbridge (keys in memory, no real key, store or AI service). Expected `all passed`: status says where each key comes from and never shows it, asking `keys.info` only, with REDbridge started with `--keys`; `fab_picture` reads the OpenAI key with `keys.get` as "EDGEfab MCP"; without a key, plain words naming REDcode's Keys view; `OPENAI_API_KEY` wins with no store call; a REDbridge older than 0.18.0 says to update it. Then the same server's `fab_tripo` status against the real REDbridge 0.18.0 and the owner's store: both keys from REDcode's Keys, the balance read, no key shown.

**Part B, in VS Code (the owner).** Needs REDcode main with Keys (pull, then `npm run build` in `REDcode/extensions/redcode`), REDbridge 0.18.0 (**REDcode: Update REDbridge**; `redcode.bridgePath` may point at it), and F5 > **Run EDGEfab with REDcode main**. Take `OPENAI_API_KEY` out of Windows' user environment variables first (set for the Pictures tab's step 7), and restart VS Code, or the environment wins everywhere. Every step uses the real store. Your everyday window, with EDGEfab 0.1.0 and a REDcode without Keys, keeps using EDGEfab's own copies; step 1 moves them, so the everyday window asks for a key once more until both releases have the store.

1. **Moved.** With the keys EDGEfab saved before (Set Tripo Key, Set OpenAI Key in 0.1.0): start the F5 window and open EDGEfab's Desk (its icon in the activity bar; EDGEfab starts only then, and the move with it). Expect: once, "REDcode's Keys already had keys for Tripo and OpenAI, so EDGEfab uses those" (your store has both from before), with **Open REDcode's Keys**; or, for a service the store doesn't have, "your ... key is now in REDcode's Keys". Reload the window and open the Desk again: no message. EDGEfab's log (**EDGEfab: Show Log**) says what moved, in lines starting `Keys:`. (The Keys view may already list EDGEfab as a reader of the Tripo key from 2026-11-12, before 0.1.0: the date says which.)
2. **Asked.** **Generate from Words...**, a few words, **Draw it first**. Expect: REDcode asks "EDGEfab wants your OpenAI key". **Allow**: the picture is drawn. Then **Generate 3D Model** on it: REDcode asks for the Tripo key the same way; **Allow**, and the cost box shows your balance (cancel there, nothing is spent). Do both again: no question. The Keys view lists EDGEfab as a reader of both.
3. **Read by the MCP server.** **EDGEfab: Connect an Assistant (MCP)** > **Connect Claude Code**. Expect: "It uses your Tripo and OpenAI keys from REDcode's Keys". In a new Claude Code session, ask for EDGEfab's Tripo status (`fab_tripo`). Expect: both keys "set, from REDcode's Keys", your balance. Ask it to change a picture on the Desk (`fab_picture` with `from`): it works with no key in its settings. The Keys view lists EDGEfab MCP.
4. **Changed.** In REDcode's Keys view, **Set Key** on OpenAI with a wrong key (one letter changed). Expect, with no reload: **Edit Picture** in the Pictures tab says OpenAI refused the key; `fab_picture` says so too. Set the right key again: both work.
5. **Cleared.** **EDGEfab: Clear OpenAI Key**. Expect: it says the key is shared in REDcode's Keys, with **Open REDcode's Keys**. There, **Remove Key** on OpenAI. Expect: **Generate from Words...** offers Draw it first or Straight to 3D (no OpenAI key); **Draw it first** opens REDcode's password box; cancel: nothing is drawn. `fab_tripo` says no OpenAI key and where to set one. **EDGEfab: Set OpenAI Key**, paste the key: "the OpenAI key is set, in REDcode's Keys, shared by every EDGE tool", and the Keys view shows it set.
6. **Don't Allow** (added 2026-11-22, at the owner's ask, as EDGEmat's step 7 and EDGEhack's; needs REDcode main `f6c7cbf` or later, with `keys.status`: pull and build REDcode again, then reload the F5 window). In REDcode's Keys view, **Forget Tool Permissions for Keys**. On the Desk, **Generate 3D Model...** on a picture: REDcode asks whether EDGEfab may read your Tripo key; choose **Don't Allow**. Expect: "You chose Don't Allow when REDcode asked whether EDGEfab may read your Tripo key. To change that, run Forget Tool Permissions for Keys in REDcode's Keys view, then try again.", with **Open REDcode's Keys**, and **no password box**. Then in the Pictures tab, **Edit Picture** with a few words: REDcode asks for the OpenAI key; **Don't Allow**: the same words for OpenAI, no password box. **Forget Tool Permissions for Keys** again, then both again with **Allow**: the cost box shows your balance (cancel there) and the picture is changed.

| Round | Date | Result |
|---|---|---|
| 1 | 2026-11-22 | **Part A passed** (Claude): 13 checks, `all passed`; the real status read both keys from REDcode's Keys and the balance, with no key shown. **Part B: not run** |
| 2 | 2026-11-22 | **Part B, partly run** (the owner). Step 1: EDGEfab's own copies of both keys are gone from VS Code's storage (checked by Claude; step 1 now opens the Desk first, since EDGEfab starts with it). Step 2: REDcode asked for the Tripo key, the dialog was closed, and REDcode recorded **Don't Allow** for EDGEfab and Tripo (OpenAI allowed); EDGEfab then said no Tripo key was set. **Fixed:** with REDcode's Keys the message says none is set or EDGEfab isn't allowed, and offers Open REDcode's Keys. To go on: Forget Tool Permissions for Keys in REDcode's Keys view, then step 2 again. Steps 3 to 5 not run |
| 3 | 2026-11-22 | **Part B passed** (the owner): all 5 steps, on `dc3ed42` with REDcode main and REDbridge 0.18.0, after Forget Tool Permissions for Keys. **The test passes** |
| 4 | 2026-11-22 | Step 6 added at the owner's ask (Don't Allow, with REDcode's `keys.status`): EDGEfab says why there is no key and opens no password box when the modder said no, or closed REDcode's question while a key is set (EDGEhack's rule). Part A again: `keys-check.mjs` all passed, and the new `keys-reason-check.mjs` (8 checks) all passed. **Step 6: not run** |
| 5 | 2026-11-22 | **Step 6 passed** (the owner): Don't Allow for Tripo and for OpenAI gives the reason and no password box; after Forget Tool Permissions for Keys, Allow works for both. **The test passes**, all 6 steps |

## F1: the extension in VS Code (the owner's pass)

Every command of the extension, in VS Code, in one go. The sections below test the same features without VS Code; this one is the only test of the buttons, menus, boxes and views themselves. A release test: rerun before each release. Parts A to G cost nothing; part H spends about 60 Tripo credits and a few cents of OpenAI.

**Before.** Install `dist\edgefab-0.1.0.vsix` (Extensions view, `...`, Install from VSIX), or press F5 in this repo for a development window. REDcode installed, with a WolvenKit project open in it (a scratch one, such as `Projects\EDGEfab_F1`). Open the EDGEfab icon in the activity bar: the **Desk** and the **Library** views. Write down anything that reads oddly, not only what fails.

**A scripted run** (another session driving the editor, with no hands on Windows' own dialogs) sets up the same, all of it scratch, so the owner's Desk, Library and Claude Code are never touched:

| What | How |
|---|---|
| Questions in boxes | The setting `"window.dialogStyle": "custom"`: VS Code draws its own question boxes (Update It?, Delete?, Replace It?) instead of Windows' |
| File pickers | The setting `"files.simpleDialog.enable": true`: VS Code's own picker, which takes a typed path (steps 4 and 12, and 11 if no project is open) |
| The Desk and EDGEfab's settings | A redirected `LOCALAPPDATA`, or `EDGEFAB_DATA` set to a scratch folder in the editor's environment |
| The Library | `EDGE_LIBRARY_CONFIG` set to a scratch `library.json` (not there yet) in the editor's environment. Step 12 then asks for the Library's folder: **Choose a folder...**, a scratch folder. Never the suggested `Documents\EDGE Library`, which is the owner's |
| A GLB | Copy `vending_e2e.prop.asset\source\raw\vending_e2e\original.glb` from the owner's real Desk (the real `%LOCALAPPDATA%\EDGEfab\desk`) (24 MB, read only) into a scratch folder, and open that folder as the editor's workspace (step 18 uses it too) |
| A project | A new WolvenKit project in a scratch folder, open in REDcode |
| Clicks that leave the editor | Skip **Reveal**, **Reveal Entity** (check the file on disk instead) and **Pack and Play** |
| The 3D view | A screenshot of the view for steps 6, 8 and 9, saved to a file, with its path in the result |

**A. Keys and plan**

1. Command palette: **EDGEfab: Set Tripo Key**. Type `abc`: refused in words. Paste the real key: "set, in VS Code's secret storage".
2. **EDGEfab: Set OpenAI Key**, the same way (`sk-`).
3. **EDGEfab: Set Tripo Plan (Paid or Free)**: pick Paid: "Tripo plan set to paid".

**B. A prop from a GLB** (free)

4. Desk title bar, **Import a GLB...**: pick a textured GLB (`%LOCALAPPDATA%\EDGEfab\desk\vending_e2e.prop.asset\source\raw\vending_e2e\original.glb` will do). A progress note, then "EDGEfab made ...", with Set Size (when its size is unknown), Open in 3D and Reveal.
5. Expand it on the Desk: its size (or "Size unknown", with its stand-in height on the same line), levels of detail, textures, parts, license.
6. Click it: REDcode's 3D view opens it with its textures; its parts and levels of detail can be switched. On the page: a tab named `view.glb`, a canvas with the model on the grid (not "Could not read the file"); in the toolbar a level list (`LOD 1 (most detail)` and two more) and a shading list with **Own textures**; on the side, **Submeshes**, one row per part (number, material, triangles). Another level in the list: fewer triangles in all (a small part may keep its count: a level stops simplifying where the shape would change too much), and **no dark shards** across the panels at any level. A part's box unticked: that part goes.
7. Right-click, **Set Size...**: 1.8. The size line changes; the warning goes.
8. With its 3D view still open, right-click, **Rename...**: "Test vending machine". The view closes and opens again on the renamed files; the Desk shows the new name. Its parts keep their names (`vending_front`...): they are its materials' names, set when it was made.

**C. Glow**

9. Right-click, **Make the Painted Lights Glow...**: "The lights", then Bright. The message gives each part's lit share (under 1% with a decimal, never 0% for a part that glows; a part with no light is named as not glowing). Open in 3D: the lit areas glow.
10. **Glow Strength...** on one part: Soft ("...'s glow is soft glow now"). **Stop the Glow**: the glow line goes.

**D. Add to Project**

11. Right-click, **Add to Project**: it goes into REDcode's open project (or asks for one). The message names the `.ent`; Reveal Entity shows it under `source\archive\<project>\props\test_vending_machine\`.

**E. The Library**

12. Right-click the prop, **Add to Library...**. Your Library is already set up (`Documents\EDGE Library`), so it isn't asked for (a scripted run: asked, see above). Asked once: your own folder in game paths (type your modder name). Pick **New folder...** `Production/Props`, then **In folders matching its game path**. A progress note, then "is in the Library".
13. The Desk prop shows "In the Library, version 1". The **Library** view shows `Production`, down to the prop, `v1`; expand it: version, the `.ent`, size, parts, license.
14. In the Library view, right-click the prop, **Add to Project**: almost instant; the message says version 1. The project now has the prop twice, as meant: step 11's under the project's own folder (`<project>\props\`), the Library's under yours (`<modder>\props\`), the same in every project.
15. On the Desk, **Make the Painted Lights Glow...** again (step 10 stopped it), then **Add to Library...** again: "Update ... in the Library?", version 2, the same place. **Add to Library** once more while it runs: "is being added to the Library already".
16. Library view title, **Refresh Project from Library...**: the prop ticked, "version 1 → 2"; OK: refreshed.
17. Library view, right-click the prop, **Edit on the Desk**: "is on the Desk already", Replace It: the Desk's copy replaced.
18. In VS Code's Explorer, right-click any `.glb`, **Make a Prop (EDGEfab)**: it lands on the Desk.
19. Library view title, `...`: **Set the Library Folder...** shows "Keep it where it is" first (Escape); **Set Your Folder in Game Paths...** shows yours (Escape).

**F. Assistants**

20. **EDGEfab: Connect an Assistant (MCP)...**: it registers with Claude Code; a new Claude Code session lists `fab_*` tools. A scripted run doesn't register (that would point the owner's Claude Code at a scratch copy of the server): **Copy the Claude Code command**, then **Copy a JSON entry**, and report both from the clipboard (they hold no key), and whether the server file they name exists.

**G. Delete and keys again**

21. Right-click a test prop on the Desk, **Delete**: asks first, then it goes.
22. **EDGEfab: Clear OpenAI Key**: asks first. Restart VS Code. The Tripo key is still set (Import works, part H isn't asked for it); the OpenAI key is asked for again in step 23.

**H. From words** (spends credits)

23. Desk title bar, **Generate from Words...**: "a rusty oil drum with a hazard sticker", then **Draw it first**. It asks for the OpenAI key (cleared in 22): paste it. About 30 s: the four-view picture opens; the Desk shows a picture item.
24. Right-click it, **Change the Words...**: "... with a dented lid": picture 2.
25. Right-click, **Generate 3D Model...**: **Detailed texture**, height 0.9 m, the cost and your balance, OK. About 3 to 5 minutes: a model in parts, 0.9 m tall, "Tripo, paid plan: yours", and a row "N parts, a material each" with their names.

**Expected.** Every step as written, with no error boxes and nothing in the EDGEfab output channel (Show Log) that isn't a step's own line.

### Run 1, 2026-11-14: scripted, by the EDGEweb session: passed with fixes

EDGEkit 1.140.6 with a trial profile, `edgefab-0.1.0.vsix` of 2026-11-13 (803,002 bytes), REDcode 0.10.9, REDbridge 0.12.1; scratch Desk, Library and project as in "A scripted run". The steps as they were written then.

| Step | Result |
|---|---|
| 1, 2 | Passed. `abc` refused in words ("Tripo keys start with tsk_", "OpenAI keys start with sk-"); the real keys "set, in VS Code's secret storage" |
| 3 | Passed. Found: nothing confirms the choice. **Fixed** (a message says the plan) |
| 4 | Passed, 22 s: "EDGEfab made vending: 3 levels of detail, in 6 parts. Its size is unknown...", with a third button, Set Size (the step now says so) |
| 5 | Passed. Found: "Size unknown" right above "1.00 m tall" reads as a contradiction. **Changed:** with no real size, one line says both ("1.00 m tall for now, a stand-in") |
| 6 | Passed: `view.glb`, levels `LOD 1 (most detail)`, `LOD 2`, `LOD 4`, Own textures, six parts, unticking hides one. **Found: dark shards across the panels at LOD 4** (screenshot), and LOD 4 hardly below LOD 2 (12,853 against 14,621 triangles). **Not fixed yet**, below |
| 7 | Passed: `abc` refused, 1.8 gives "1.80 m tall, 0.96 × 0.76 m", the warning goes |
| 8 | **Failed with the 3D view open:** "Could not move ... something has a file in it open ... (EPERM)": REDcode's view watches its folder, which on Windows stops the folder's move. Passed with the view closed. **Fixed:** Rename, Delete, Edit on the Desk's Replace It and a Library update close the item's open tabs first; Rename opens the view again |
| 9 | Passed: "...glow, bright: 2%, 0%, 0%, 6%, 0%, 0% of its texture. vending_base: nothing ... looks like a light"; the Desk "emissive" and "Glows in places, from its glow map: bright". Found: parts glowing under 0.5% read 0%. **Fixed** (each part named, its share with a decimal under 1%) |
| 10 | Passed. Found: "glows soft glow now" reads oddly. **Fixed** ("'s glow is soft glow now"). Stop the Glow doesn't ask first: meant, it is made again in a moment |
| 11 | Passed, about 3 minutes: `.ent`, `.mesh`, six `.mi` and the `.xbm` files under `source\archive\fab_f1\props\test_vending_machine` |
| 12 | Passed, 173 s, through a scratch Library (asked for: none set). Found: Choose a folder... opened in the Desk item's folder. **Fixed** (it opens in Documents) |
| 13 | Passed: "In the Library, version 1"; the Library view down to "Test vending machine v1" with its version, `.ent`, size, parts, license |
| 14 | Passed, 5 s. Found: "from the Library in fab_f1". **Fixed** ("into"). The prop twice in the project is meant (the step says so now) |
| 15 | Passed after the step's change (Stop the Glow had left no glow to change): version 2 in 205 s. Found: a second Add to Library while the first waited queued a second, stale question. **Fixed** (refused while one runs) |
| 16 | Passed: "version 1 → 2", "1 prop refreshed in fab_f1"; the project's `source\library.json` says version 2 |
| 17 | Passed (no 3D view open): Replace It, "version 3" next |
| 18 | Passed, 22 s: a second "vending" on the Desk |
| 19 | Passed from the command palette: "Keep it where it is" first; the modder box holds `edgemodders`. The `...` menu's items weren't readable by script |
| 20 | Passed, scripted form: both clipboards right, no key in them; the server file there (2,127,899 bytes). **Open:** the real registration, the owner's |
| 21 | Passed: asked first, gone from the Desk and the disk |
| 22 | Passed: asked first; after a restart the OpenAI key is asked for again in 23, the Tripo key not in 25 |
| 23 | Passed, 33 s: the four views, "Picture 1: four views", "A picture by OpenAI: yours". Found: the Draw it first row said "the one EDGEmat uses", untrue since the keys moved to each tool. **Fixed** |
| 24 | Passed, 35 s: "Picture 2" with the new words |
| 25 | Passed, 247 s, 60 credits (1,020 before): 0.90 m, 38,146 / 19,320 / 8,162 triangles, "Tripo, paid plan: yours". The step said Standard; the choices are Detailed texture and High detail (the step says so now). Found: no parts row, submeshes named `_00` to `_09`: with 10 pieces or fewer, prepare kept Tripo's own names. **Fixed:** a Tripo model's few parts are named by place too (body, top, middle, top_2, base...) |

**Expected**, no error boxes: only step 8's. The output channel had no error lines; step 8's error wasn't logged (**fixed**). Spent: two GPT Image pictures, 60 Tripo credits.

**Fixed, to rerun on the next build** (`edgefab-0.1.0.vsix` of 2026-11-14 14:21): steps 3, 5, 6, 8 (with the 3D view open), 9, 10, 12, 14, 15 (twice), 17 and 21 (with the 3D view open), 23, and 25's parts row on the drum's `original.glb` made again with Make a Prop (free).

**The dark shards, first try.** Measured offline on the same GLB (`scratchpad\lod\analyze.cjs`): the share of each level's surface whose vertex normals point more than about 100° from its triangle's facing, which the game and the 3D view draw dark. Prepare simplified by positions alone, so the vertices a level kept carried normals from a different slope. Simplifying with the normals weighed in (meshoptimizer's `simplifyWithAttributes`, weight 0.5) keeps it near LOD 1's; LOD 4 strays a little further (error 0.02 against 0.01) so it still drops:

| Model | LOD 1 | LOD 2 before, after | LOD 4 before, after |
|---|---|---|---|
| This one, 6 parts (body, the worst part) | 7,506 triangles, 0.22% | 3,750, 1.04% → 4,482, 0.27% | 3,416, 0.98% → 3,622, 0.46% |
| This one, all parts | 26,569 | 14,621 → 16,963 | 12,853 → 13,445 |
| The in-game test's text-to-model machine (one part) | 16,791, 0.07% | 8,389, 0.35% → 8,394, 0.17% | 3,322, 1.71% → 4,300, 0.62% |

The price is fewer triangles saved at LOD 2 on a model already low in triangles. **It didn't remove the shards** (the reruns below): the measure was of something else. Kept, since the levels shade closer to LOD 1 anyway.

**Reruns, 2026-11-14,** on the builds of 14:21 (804,390 bytes) and 14:24 (804,413: Rename's tab check had its two paths the wrong way round, so no tab closed and step 8 failed the same way; found by EDGEweb from the bundle):

| Step | Result |
|---|---|
| 3 | Passed: "Tripo plan set to paid. Models you make are yours to use in mods." |
| 5 | Passed: one line, "Size unknown: Set Size before adding it", "1.00 m tall for now, a stand-in..." |
| 6 | Levels as measured offline: 26,569 / 16,963 / 13,445. **Still dark shards at LOD 2 and 4.** Diagnosed: none with Flat colours (so no holes); with Own textures on the body part, the same triangles from every angle, no flicker. Not texture coordinates in empty atlas space, not broken tangents (both checked offline). **Found and fixed, below** |
| 8 | Passed (14:24): with the view open, renamed, the view opened again on the renamed files |
| 9 | Passed: "Lit, of each part's texture: vending_front 2%, vending_body under 0.1%, vending_back 0.1%, vending_middle 6%..." |
| 10 | Passed: "vending_front's glow is soft glow now (strength 1)" |
| 12 | Passed: Choose a folder... starts in Documents |
| 14 | Passed: "...from the Library into fab_f1" |
| 15 | Passed: the second Add to Library at once: "is being added to the Library already", no second question; version 3 |
| 17, 21 | Passed (14:24) with the 3D view open: the tab closes, then Replace It and Delete go through |
| 23 | The "how to make" list shows only when no OpenAI key is set, by design; its new text wasn't read |
| 25 | Passed on the drum's GLB made again (Make a Prop, free): "10 parts, a material each: body, top, middle, top_2, base, top_3, base_2, base_3, front, top_4" and their note; submeshes `drum_body`... |

**The dark shards, found** (EDGEweb and Claude together, 2026-11-14). Ruled out one by one, each by a variant of the view model opened in the 3D view and rendered in Blender (Workbench, the colour texture only, which drew them too, so they are in the model): the added back faces and double-sided materials, the vertex normals (remade per level), the normal map (removed), holes, inside-out triangles, triangles reaching into the model, triangles turned over in the texture (repaired: no change). **The cause**, from EDGEweb's ray trace (5,400 rays at each of three faces, the same ray at LOD 1 and LOD 4): Tripo's textures are many small charts with black between them, and a simplified triangle larger than its chart runs over that black even with its three corners on the chart. Where LOD 4 was dark and LOD 1 lit, the UV under the same surface point differed by 0.038 (median), with the surface moved 0.1 mm. **The measure** (`scratchpad\lod\uvcover.cjs`): each level's triangles sampled in UV space against the texels LOD 1 covers, by 3D area. **The fix:** after each simplify pass, the original vertices under any triangle that leaves those texels are kept and the pass runs again (up to 8), and each level is made from the one before, so LOD 4 is never heavier than LOD 2.

| Model | Off the texture at LOD 4, by part, before → after | Triangles LOD 1 / 2 / 4, before → after |
|---|---|---|
| This vending machine, 6 parts (no back faces) | 1.4, 4.5, 6.6, 7.5, 1.4, 3.3% → 0.43, 0.16, 0.37, 0.06, 0.12, 0.14% | 16,415 / 10,914 / 8,741 → 16,415 / 12,423 / 11,079 |
| Test 8's text-to-model machine | → 0.21% | 16,791 / 8,394 / 4,300 → 16,791 / 9,885 / 8,295 |
| The drum, 10 parts | → 0.08% at most | 38,146 / 19,322 / 8,040 → 38,146 / 20,836 / 17,210 |

EDGEweb's check of the fixed file: rays dark at LOD 4 but lit at LOD 1, 648 → 59 of 16,200, the 59 within 0.6 mm of the model's own dark lines; no shards in Blender at LOD 2 and 4 or in REDcode's 3D view at LOD 4 (with back faces, as made). Left: the panels a little wavy along the door edges at LOD 4, and one small notch at the top front edge. **The price:** lower levels drop less on Tripo's textures (LOD 4 about half of LOD 1 instead of a quarter). A new, simpler texture layout baked for the lower levels would cure it: later.

**Step 6 again on the build of 15:02 (806,489 bytes): passed.** A fresh Make a Prop, 13 s; the Desk "26,569 / 19,828 / 17,774 triangles" (back faces counted); every part's count falls from each level to the next (LOD 4: 4,384 / 4,814 / 3,538 / 2,198 / 1,520 / 1,320); no shards at LOD 1, 2 or 4, the panels whole, LOD 4 a little wavy. **Step 20, the real registration, passed 2026-11-15 (the owner):** Connect Claude Code, then a new Claude Code session lists `edgefab` as connected in `/mcp`, names the `fab_*` tools and reads the Desk with `fab_desk`; asked for Tripo's status, it says the key isn't set in the server's environment and how to set it. **The owner's pass has passed.**

Also seen: after a restart VS Code reopens the last session's `view.glb` tab, so two tabs named `view.glb` can be open: check the path in the breadcrumb.


## F1: the phase test, props placed with EDGEbuilder (EDGEfab #2)

F1's goal ([plan](plan.html), F1): **a textured prop, one from a GLB and one made by Tripo, is placed in a scene with EDGEbuilder, V cannot walk through it, its levels of detail change with distance, and it stays after a restart.** Also EDGEbuilder's B2c test with EDGEfab's first prop ([EDGEfab #2](https://github.com/Edgemodders/EDGEfab/issues/2)). A release test: the gate for F1's first preview.

**Before.**

| Need | How |
|---|---|
| EDGEfab | `dist\edgefab-0.1.0.vsix` of 2026-11-14 15:02 (806,489 bytes) or later: the levels of detail that keep to the texture |
| EDGEbuilder | 0.9.2 or later in the game, REDbridge allowed for it (F10, Mod Manager, EDGEbuilder, Permissions); REDnode 0.58.0 or later, Codeware |
| A save | Outdoors, in an open spot, by day (and a look at night for the glow) |
| A project | A WolvenKit project open in REDcode (a scratch run: the scratch one) |

**Steps.** In VS Code first, then in the game with the Test timer (Start, Mark after each numbered step from 5).

1. **From a GLB:** Make a Prop on a textured GLB (the vending machine's `original.glb`), **Set Size...** 1.8, **Rename...** "F1 vending machine", **Make the Painted Lights Glow...** (The lights, Bright), **Add to Project**.
2. **Made by Tripo:** Generate from Words "a rusty oil drum with a hazard sticker", Draw it first, Generate 3D Model (Detailed texture, 0.9 m), **Rename...** "F1 drum", **Add to Project**. Spends about 60 Tripo credits and a few cents of OpenAI.
3. REDcode: **Pack** the project. Copy the packed `.archive` to the project's `tests` folder as `edgefab_f1_phase.archive` (WolvenKit's Pack clears `packed`), then, with the game closed, into the game's `archive\pc\mod`. Write down the file, to take it out after.
4. Start the game, load the save. EDGEbuilder's log: `Mods: ...` counts the archive's two `.ent` and two `.mesh` files.
5. EDGEbuilder, Assets, the **Mods** tab: find `f1_vending_machine.ent`; its size about 0.96 x 0.76 x 1.8 m. **Drop where I look**, a few metres in front of V. Then `f1_drum.ent` beside it.
6. Look at both: their size against V, their textures, fronts facing the way EDGEbuilder turned them, the glow on the machine.
7. Walk into each, jump onto each, shoot each: V stops, stands on top, sparks.
8. Walk 25 m away, slowly, watching both, and back: the detail drops and comes back, with **no black shards** on the panels at any distance.
9. The Scene tab: **Save as** "EDGEfab F1" in the Library. Quit the game, start it, load the save: both props come back where they were (the log: `2 of 2 objects back`).
10. After: take `edgefab_f1_phase.archive` out of the game's `archive\pc\mod`. The scene can stay; its objects then show as missing.

**Expected.** Every step as written. Then say so on EDGEfab #2 (EDGEbuilder's B2c with EDGEfab's first prop) and close it with a note.

### Run 1, 2026-11-14 and 15: passed (steps 1 to 6 scripted by the EDGEweb session, 7 to 10 by the owner)

The 806,489-byte build; EDGEbuilder 0.9.2, REDnode 0.63.1, REDbridge 0.12.1, game 2.5. Scratch project `S:\fab_phase`, only the two props. Spent 1 GPT Image picture and 60 Tripo credits (960 before).

| Step | Result |
|---|---|
| 1 | Passed. Set Size 1.8 ("1.80 m tall now, 0.96 × 0.76 m"), Rename, glow The lights at Bright, Add to Project in 151 s: "solid (a physical mesh with a box). Place f1_vending_machine.ent with EDGEbuilder, or spawn it." |
| 2 | Passed. The picture in 35 s; Make 3D priced first ("About 60 credits and 3 to 4 minutes. You have 960."), made in 227 s: 3 levels of detail (38,008 / 19,098 / 14,490 triangles), 8 parts named by place, 90 cm tall, 58 × 57 cm, paid plan. Rename, Add to Project in 72 s |
| 3 | Passed. REDcode's Pack gave `packed\archive\pc\mod\fab_phase.archive` (91,377,664 bytes); copied to `tests\edgefab_f1_phase.archive`, then into the game's `archive\pc\mod` with the game closed |
| 4 | Passed. `Mods: 30 meshes and entities in 12 archives` (26 in 11 before): the archive's 4 files |
| 5 | Passed. Mods tab, Entities, "f1_": both `.ent` files, "edgefab_f1_phase entity", sizes 1.0 x 0.8 x 1.8 m and 0.6 x 0.6 x 0.9 m. Dropped in 408 ms and 444 ms, about 3 m in front of V. The drum landed half inside the machine (Drop where I look aims at the same spot); moved 0.85 m on the Scene tab. Scene "EDGEfab F1 test" under This PC (not the owner's Library), "2 objects", "This scene needs: edgefab_f1_phase" |
| 6 | Passed (by the session's eye, pictures for the owner's). The machine a little taller than V, its front facing V; the lit strip and the products glow at night; the drum rusty with its sticker; both cast shadows by day |
| 7 | In part. **Walking into each: V stops** (machine about 0.5 m short of its front, drum about 0.4 m short of its edge). Jumping onto each and shooting each not done: V's jump carried clean over the drum, and no weapon was fired in the owner's game |
| 8 | In part. Stills at about 6, 16 and 22 m by day: **no black shards on either at any distance.** The change of detail itself not watched while walking |
| 9 | Not done. The scene saves after every change under This PC; the game hung on quit (ReShade, the owner's to look into) and the owner took over. Still to do: start the game, load the save, and read `EDGEfab F1 test: 2 of 2 objects back in the world.` |
| 10 | Not done. `edgefab_f1_phase.archive` is still in the game's `archive\pc\mod`, and EDGEbuilder's open scene is still "EDGEfab F1 test" |

**The rest, 2026-11-15, by the owner in the game: passed.** Step 9: after a restart and the save loaded, both props back where they were (`EDGEfab F1 test: 2 of 2 objects back in the world.`). Step 7: V stands on top of each, and shots spark on them. Step 8: walking to 25 m and back, the detail drops and comes back, no black shards. Step 10: `edgefab_f1_phase.archive` taken out of the game's `archive\pc\mod` (a copy stays in the scratch project's `tests`).

**F1's phase test has passed.** EDGEfab #2 closed with a note.

## F1: the Pictures tab

Added 2026-11-17 at the owner's ask, before 0.1.0: after Generate from Words, the picture opens in EDGEfab's own **Pictures** tab, not a PNG tab. It shows the picture being viewed, large, and a history of every picture of that item with the words that made it and when. Any picture can be changed by new words (GPT Image's edit: that picture is sent with the words, and the rest is kept), and **Generate 3D Model** uses the picture being viewed. MCP: `fab_picture` takes `from` (the picture to change), `fab_make` takes `take`.

**Part A, offline (Claude):** after `npm run build`, run `node scripts/pictures-check.mjs` in `extensions/edgefab`. Stand-ins answer for OpenAI and Tripo, so no key or credit is used, in a scratch Desk. Expected: `all passed`. It checks:

- A first picture asks OpenAI for a new image (JSON). A change asks for an edit (multipart) and sends the chosen picture's sheet, at 2048², high quality, the same model.
- The edit's words name the object and the change.
- Each change records the picture it came from, the object's first words, and the modder's own words. A change of a change keeps the object's words.
- Changing an older picture sends that older one, not the last.
- Draw New in the same item asks for a new image.
- picture.json keeps every picture with its date, and asset.json's history says each change.
- Mistakes are refused in plain words without calling OpenAI: a missing picture, a change without its item, empty words.
- Make 3D from picture 2 of 5 uploads picture 2's own four views, in Tripo's order. A missing picture is refused. A failed Make 3D keeps the item and its pictures.
- After Rename, every picture and what it came from are still there.

**Part B, in VS Code (the owner):** needs the OpenAI key (a few cents a picture) and, for step 8, the Tripo key (about 60 credits).

1. **Generate from Words...**, **Draw it first**: "a battered cyberpunk vending machine with glowing product shelves". Expected: after about 30 s the **Pictures** tab opens (not a PNG tab), with picture 1 large. The history shows one card with its words, date and time. The cursor is in the box under the picture.
2. Type "make the cabinet red and the glow blue", then press Ctrl+Enter (or **Edit Picture**). Expected: a spinner says "Changing picture 1...", with **Cancel**. After 30 to 60 s, picture 2 shows "changed from picture 1" and sits at the top of the history, and the box is empty again. The cabinet is red and the glow blue, with the shape the same.
3. Click picture 1 in the history, type "add a striped awning on top", **Edit Picture**. Expected: picture 3, "changed from picture 1", in picture 1's colours.
4. Type "a neon noodle stand sign on a metal post", **Draw Picture**. Expected: picture 4, drawn from the words alone, with no "changed from".
5. Start a change, then **Cancel**. Expected: the spinner stops, no new picture appears, and no error shows.
6. Close the tab, then click the item on the Desk. Expected: the tab opens again with all four pictures. Right-click the item, **Edit Picture...**: the tab opens with the cursor in the box.
7. Needs `OPENAI_API_KEY` in the MCP server's environment (a Windows user environment variable, then VS Code restarted): the key set in EDGEfab stays in VS Code's secret storage, and the server reads its environment only (EDGEfab #4). Without it, Claude says the server has no OpenAI key and nothing is spent. With the tab open, ask Claude Code: "change picture 2 of the vending machine on EDGEfab's Desk to have a cracked screen". Expected: it calls `fab_picture` with `from: 2`, and picture 5 appears in the open tab without reopening it.
8. Click picture 2, **Generate 3D Model**. Expected: the detail, height and cost are asked as before, and Tripo makes it. The Desk item becomes a model. In the tab, picture 2 says "The 3D model on the Desk is made from this", and its history card says "3D".
9. With the tab open, rename the item on the Desk. Expected: the tab closes and opens again on the renamed item, with every picture. The item must not be open in another VS Code window (its 3D view there holds the folder: EDGEfab closes only its own window's tabs, and says so when the move fails).
10. Make a picture-only item, open its tab, and delete the item from the Desk. Expected: the tab closes and the folder goes.
11. With the tab open on a picture that is not the last, reload the window (**Developer: Reload Window**). Expected: the tab comes back on the same item and the same picture, and its buttons work.

### Run 1, 2026-11-17: part A passed

By Claude on the worktree build (`picture-tab`, from main `46025be`): 23 checks, `all passed`. The tab's page was also rendered in Chrome with a stand-in for VS Code, using the Desk's vending machine pictures read without changing them. That check found and fixed three things: the history sat far from the picture on a wide window, a hovered history card turned yellow with unreadable text, and the picture pushed the box below the fold. Clicking a card shows that picture; Ctrl+Enter sends the change from the picture viewed; the busy state shows the spinner and Cancel. Part B: not run.

### Run 2, 2026-11-17: part B passed

By the owner in an Extension Development Host on main (builds `19be535` to `55f3ccf`, changed as the run went), beside a second VS Code window with the installed 0.1.0. The owner's word: all ten steps worked as written or as worked around. Part A ran again on `55f3ccf`: `all passed`.

| Step | Result |
|---|---|
| 7 | Passed on the fourth try. The MCP server had no OpenAI key, then VS Code's old environment, then a key OpenAI refused; with a good key and VS Code restarted, picture 5 came from picture 2 with a cracked glass front and the tab showed it |
| 8 | Passed. The "3D" on picture 2's history card was plain text and missed at first: now a chip |
| 9 | Failed twice (EPERM), then passed. The item's 3D view was open in the other VS Code window, which holds the folder; EDGEfab closes only its own window's tabs. Passed once that tab was closed |

Changed during the run, at the owner's ask: the buttons read **Generate 3D Model**, **Edit Picture** and **Draw Picture** (tooltips kept); a history card shows "from Picture N" and "3D" as yellow outlined chips at its right; the history column widens with the window; the tab comes back after the window reloads (step 11); a failed rename names another window's 3D view and puts the closed tabs back. Asked of REDcode (#29): a tab title for the 3D view, which reads `view.glb`.

Step 11 (the tab comes back after the window reloads, on the same picture) passed the same day, by the owner. **Not seen in VS Code:** the failed rename's new message and its reopened tabs (they show only when the item's 3D view is open in a second window). **Seen by Claude in a scratch VS Code window** (its own profile, Desk and Library, for the wiki's screenshots, on `ac488ed`): the tab restored after a reload on the same picture, the chips, the Desk's "From picture 2" for a model made from picture 2 of 5 (it read "From picture 5" before the fix), the 3D view, the Library view and Connect an Assistant's list. Open with the owner: whether a rename should close the item's tabs in every window.

### Run 3, 2026-11-25: the failed rename, by script, passed

By the EDGEweb session, scripted in a scratch VS Code (EDGEkit 1.143.1, its own profile, `EDGEFAB_DATA`, `EDGE_LIBRARY_CONFIG`, `LOCALAPPDATA` and `APPDATA` all scratch), with EDGEfab 0.2.1 from the release's VSIX (the same code as main `5268e5a`; a second window doesn't load a development path) and REDcode 0.10.17, the other EDGE extensions off. The model: a copy of the smoke test's `model.glb`. This is the part of step 9 that Run 2 couldn't see.

| Step | Result |
|---|---|
| Import the model, rename it "Rename test drum" with nothing open, open its 3D view in window A | Worked at once (`rename_test_drum.prop.asset`) |
| Open the same item's 3D view in window B | Opened |
| In A, rename to "Rename moved drum" | **Pass.** A's 3D view closed; after 13.5 s: "EDGEfab: Could not move ...\rename_test_drum.prop.asset to ...\rename_moved_drum.prop.asset: something has it open. If its 3D view or a file of it is open in another VS Code window, close it there and try again; an antivirus or the search indexer lets go in a moment. (EPERM)". A's 3D view came back at the same moment; the Desk and the folder unchanged, name for name |
| Close B's 3D view, rename again in A | **Pass.** Within half a second the Desk said "Rename moved drum" and A's 3D view reopened. On disk `rename_moved_drum.prop.asset`, its model and its 18 textures renamed to match |

EDGEfab's log said each (renamed, rename failed with the message, renamed). Noticed: the failed rename's message stays on screen after the second rename works (VS Code's messages close only by hand; left as it is). The 13.5 s is EDGEfab's retries while the folder is held. Import a GLB asks no name (the item is named from the file), where the steps sent said "name it". **Every part of this test has now been seen in VS Code.**

## F1 check: game materials on a prop's parts

Asked by the owner on 2026-11-17: can a generated prop's parts wear the game's own materials instead of Tripo's textures? It's the core of the creative workflow. If it looks good in the game, the owner may hold 0.1.0 to include it. The buttons belong to EDGEmat ([EDGEmat #12](https://github.com/Edgemodders/EDGEmat/issues/12)). Today it works through EDGEmat's MCP tools.

**Prepared by Claude, 2026-11-17**, in `Projects\EDGEfab_PartMaterials`:

1. A test project with the Desk's vending machine (9 parts) added by the current core, as `edgefab_partmaterials\props\vending_parts\vending_parts.ent` (normal maps flipped, physical collision).
2. Three parts changed, the other six left on Tripo's textures:

| Part | What it shows | Now wears | Kind |
|---|---|---|---|
| `body` | The cabinet shell | Red metallic car paint, a game surface (`car_paint_metallic_01`, red), as a one-layer setup: a copy of the game's black vending machine setup with layer 0 changed and layers 1 to 9 hidden. Its `.mi` is a copy of the game's, pointing at it | Layered, made by `mat_edit` and a hand-written `.mi` |
| `back` | The back panels | `z_emissive_blue.mi`: the game's plain blue glow | A game `.mi`, by `mat_apply` |
| `front_2` | The drinks on the shelves | `shop_vending_machine_c_v2_glass.mi`: the game's vending machine glass | A game `.mi`, by `mat_apply` |

3. The mesh checked: each part's local material is based on its new `.mi`, and the other six are unchanged. Packed to `tests\edgefab_partmaterials_test.archive` (49 files, 38 MB, no warnings).

Found on the way: the game's layered `.mi` files embed their setup. A copy pointed at a new setup has to drop the embedded copy, or it keeps the old look. Told EDGEmat on #12.

**In the game (the owner):**

1. Install `Projects\EDGEfab_PartMaterials\tests\edgefab_partmaterials_test.archive` (copy it to the game's `archive\pc\mod`, or add it with EDGEdeck), then start the game.
2. By day, place `edgefab_partmaterials\props\vending_parts\vending_parts.ent` with EDGEbuilder. Expected: the cabinet is glossy red metallic paint, evenly, with no stretched or smeared patches. Note any seams where the paint's grain jumps.
3. Walk round it. Expected: the back glows blue all over; the drinks are see-through glass; the front, details and the rest look as before.
4. By night. Expected: the blue back glows clearly; the red still reads as red.
5. Walk 25 m away and back. Expected: the materials hold at every level of detail.
6. Say whether it's good enough to build into 0.1.0's workflow, and what you'd want to pick for each part.

### Run 1, 2026-11-17: passed (the owner, in the game)

The archive copied into the game's `archive\pc\mod` by Claude with the game closed; the owner restarted, found `vending_parts.ent` in EDGEbuilder's Mods tab and placed it. **Steps 1 to 5 passed:** "Everything looked proper in the game for each test": the red car paint on the cabinet, the blue glow on the back, the glass drinks, by day and night, at every level of detail. No Test timer (see the top of this page). Step 6, whether 0.1.0 waits for it, is the owner's call. A game surface and game `.mi` files work on a generated prop's parts; the buttons are EDGEmat #12.

## F1: prepare a model (smoke test, without VS Code)

The bundled core makes a prop from a GLB on disk, and REDbridge takes the result. Run after every change to `src/core`.

**Steps.**

1. `npm run build`, then `npm run smoke -- "<model>.glb" "<out folder>"` on two Tripo models: one made with `face_limit` 20000, one without a limit (1.4 million triangles). F0's runs gave both.
2. Import the prepared GLB (`<out>\<name>.prop.asset\source\raw\<name>\<name>.glb`) with REDbridge's `project.import` over `base\environment\decoration\containers\barrel\drum\barrel_drum_a.mesh`.
3. The MCP server: `npm run mcp:start`, send `initialize` and `tools/list`.

**Expected.** The smoke test prints `ok`: three LODs, each part with `POSITION`, `NORMAL`, `TEXCOORD_0`, `TANGENT` and at most 65,535 vertices, the base at height 0, three texture files, and a `view.glb` beside the game GLB with the same parts and levels and the textures inside (added 2026-11-04, for Open in 3D). REDbridge returns `ok: true` with 3 submeshes. The server lists `fab_make`, `fab_desk`, `fab_tripo`.

### Run 1, 2026-11-01: passed

| Model | Time | Result |
|---|---|---|
| Tripo, `face_limit` 20000 | 0.2 s | 0.65 m tall; LODs 19,021 / 9,510 / 3,794 triangles (10,980 / 6,307 / 3,151 vertices); color, ORM and normal written out. REDbridge: `ok`, 3 submeshes |
| Tripo, no limit (1,445,348 triangles) | 2.7 s | Simplified to 77,908 triangles (49,850 vertices) to fit, with a note saying so; LODs 77,908 / 38,954 / 15,572 |
| MCP server | | Started; lists `fab_make`, `fab_made`, `fab_tripo` (`fab_made` renamed `fab_desk` on 2026-11-02; it answers with an empty Desk) |

Found on the way and fixed before this run: glTF-Transform's `normals()` unwelds every mesh, and `prune()` drops UVs and tangents once the textures are out of the GLB (REDbridge then refused it for missing tangents).

### Run 2, 2026-11-04: passed

F0's drum again, after `view.glb` was added: the same three levels (19,021 / 9,510 / 3,794 triangles) and textures; `view.glb` (4.3 MB) has the nodes `submesh_00_LOD_1`, `_2`, `_4` and one material with its color, ORM and normal textures.

### Run 3, 2026-11-04: passed

After the turn to the game's forward: test 8's v3.1 vending machine is turned a quarter (note "Turned a quarter to face forward"), 0.85 m wide by 0.82 m deep (was 0.82 by 0.85), and drawn from four sides its front faces −Z in glTF. F0's drum, also from Tripo, is turned the same way. **Unverified in the game:** that −Z in the GLB becomes the way a spawned or placed prop faces (to see with test 7's run).

### Run 4, 2026-11-04: passed

Glow: test 8's vending machine with a glow map made from its bright, saturated painted areas (15.8% of its texture), `emissiveFactor` 1 and `KHR_materials_emissive_strength` 3. Prepare writes the map out (`vending_glow_00_emissive.png`) and lists `glow` with its colour, strength 3 and map; `view.glb` keeps `emissiveTexture` and the strength extension. Drawn from four sides with the map alone: the shelves, buttons, trim lights and a side panel glow, the body stays dark. The model's file was written by glTF-Transform, yet it is still known as Tripo's by its node names and turned.

**Not yet tried:** the extension in VS Code (Import a GLB, Generate with Tripo, the Desk view, Open in 3D in REDcode's view), and `fab_make` with Tripo through the MCP server. Both spend nothing new until a Tripo generation (20 credits).

### Run 5, 2026-11-13: passed (step 1)

After the Library, Rename, `readPrepared` and the core package's changes to `src/core` (`PreparedPart` and `MaxParts` moved to `prepare.ts`). Step 1 on the picture-first vending machine's Tripo model (`original.glb`, in parts): `ok`; 70 pieces into 6 parts, back faces on 5, the quarter turn, the size-unknown note. Steps 2 and 3 not rerun: the import and the server's start are covered by the Library and core-package runs the same day.

### Run 6, 2026-11-14: passed (step 1)

After the levels of detail were made with the normals weighed in (the owner's pass, Run 1, step 6). Step 1 on the same model and on test 8's plain text-to-model machine: `ok` both; 26,569 / 16,963 / 13,445 and 16,791 / 8,394 / 4,300 triangles. The `.vsix` again: 11 files, no PowerShell, no key files.

### Run 7, 2026-11-14: passed (step 1)

After the levels were made to keep to the texture's charts (the owner's pass, Run 1, step 6). Step 1 on the vending machine, test 8's machine and the drum: `ok` all three; LOD 4 below LOD 2 on each. The `.vsix` again: 11 files, no PowerShell, no key files.

### Run 8, 2026-11-16: passed (step 1), the final build for 0.1.0

After the normal maps' green default (`addToProject.ts`, 2026-11-15), on the build released as 0.1.0. Step 1 on the picture-first vending machine (in parts) and the drum in parts: `ok` both. The vending machine: 70 pieces into 6 parts (front, body, back, middle, base, details), back faces on 5, the quarter turn, the size-unknown note. The drum: 10 parts named by place, back faces on all 10. Steps 2 and 3 are covered by the core package's Run 2 the same day.

### Run 9, 2026-11-17: passed (step 1), the final build for 0.1.0

After the Pictures tab and its changes, on main `2f04616`, and again on `8d0c9ed` after Rename went all the way in, on `ac488ed`, on `8910f46` after the Desk's labels changed, on `af59fb8` after Add to Project again, and on `c579bf4` after Open in EDGEmat (`ok` both, each time). Step 1 on copies of two Desk models in parts, into a scratch folder: `ok` both. The picture-first vending machine: 70 pieces into 6 parts, back faces on 5. The red vending machine made in the Pictures tab's run: 49 pieces into 10 parts, back faces on all 10. Both: three levels of detail, the quarter turn, the size-unknown note. Steps 2 and 3 are covered by the core package's Run 3 the same day.


### Run 10, 2026-11-22: passed (step 1)

After the keys moved to REDcode's Keys (EDGEfab #10; core's key messages changed). Step 1 on copies of two Desk models (`vending_small` and `neon_vending_box2`, their `original.glb`), into a scratch folder with `EDGEFAB_DATA` set: `ok` both.

### Run 11, 2026-12-02: passed (step 1)

After normals made for a model without them changed (smooth, sharp past 30°; [its own test](#normals-made-for-a-model-without-them)). Step 1 on the same two Desk models, read in place, into the session's scratch folder: `ok` both (70 pieces into 6 parts, back faces on 5, the quarter turn, the size-unknown note). Tripo's models carry normals, so they don't take the new path.

### Run 12, 2027-01-01: passed, the build for 0.2.2

On the branch `release-0.2.2` with EDGEmat's packed edgemat-core 0.6.0 (not on npm yet). Step 1 on a copy of `neon_vending_box2`: `ok`. **Every other check script in `extensions/edgefab/scripts` that runs without the modder ran on the same build, and passed:**

| Checks | Result |
|---|---|
| The quick ones, 21 scripts (wiki, annotations, connect, view query, names, normals, parts, front, recipe, record, motion, project view, match live, keys, keys' reasons, bridge environment, Game Assets search, decal seams, the Shadow Box's install, the cars' unlock script, and more) | All passed |
| Props: pictures 28, weathering 36, Add to Project again 19, kept textures 14, rename 32, decals 36, looks into a project 30, a game prop 78, the Shadow Box's previews 22, weathering over a material 14, motion 40 | All passed |
| Game materials: by hand 46, Match Materials 25, Edit in EDGEmat 33, Painted On 42, drawings for decals 26, Keep as Painted 29 | All passed |
| Cars: open 27, looks 49, weathering 33, decals 23, into a project 34 | All passed |
| Buildings: kits 30, a building 83, weathering 37, in the city 38 | All passed |
| Worn things: Fit on Body 33, the item 101 | All passed |
| Blender: files 47, Fix Mesh 35, Edit in Blender 53 | All passed |
| EDGEmat's swapped parts | **8 failed at first, the check's own fault:** the prop it copied had matched materials chosen on the Desk since 2026-12-25, which it took for its own. It starts from the prop as made now: 17 of 17 |

EDGEmat packed its core again the same evening (the small picture of a surface's bumps only). EDGEfab was built on it, and the smoke test, the swapped parts, game materials by hand, Match Materials and eight quick checks passed again. Left for the release itself: the lock file and these tests once more, when edgemat-core 0.6.0 is on npm.

## F1: Add to Project (without the game)

A Desk item becomes a prop in a WolvenKit project, through the bundled core, the MCP server's `fab_add` and (not yet tried) the extension's Add to Project. Run after every change to `addToProject.ts`.

**Steps.**

1. `npm run build` in `extensions/edgefab` (EDGEmat's core from the npm package `@edgemodders/edgemat-core` since 2026-11-13; before, a checkout beside this repo).
2. With the core (`dist/core.js`): `startBridge`, then `addToProject` on test 8's glowing vending machine (`vending_glow.prop.asset`) into an empty scratch project, once with each `collision`: `physical`, `box`, `none`.
3. Read the mesh and entity back (`cr2w.read`): material entries, the appearance, the physics data, the entity's components and `compiledData`.
4. The MCP server: `tools/list`, then `tools/call` `fab_add` with the prop's folder and the project.

**Expected.** Under `source\archive\<project>\props\<name>\`: the `.mesh`, the textures, a `.mi` and the `.ent`; under `source\raw\...`, the prepared GLB and `<name>.edgefab.json`. The mesh has one material entry per model material, pointing at its `.mi`, one appearance `default`, and none of the template's materials. `physical`: the mesh's physics data holds one box the prop's size; the entity has one `entPhysicalMeshComponent`. `box`: no physics data in the mesh; the entity has an `entMeshComponent` and an `entColliderComponent` with the box. `none`: the mesh component alone. Adding again replaces it. `fab_add` answers the same, and its REDbridge stops with the server.

### Run 1, 2026-11-04: passed

Bridge 0.11.0, EDGEmat's core at `a7b66a8`.

| Check | Result |
|---|---|
| `physical`, first add | 15.3 s. 10 files: the GLB, the mesh, 5 textures (color, roughness, metal, normal, glow), the `.mi`, the `.ent`, the record. The glow: EV 5.585, white, by its map |
| The mesh | One entry `vending_glow_00` (local) with `vending_glow_00.mi` as its base; appearance `default` with the material on all 3 levels; the barrel's two materials and second appearance gone; LOD distances 0, 8, 20 m. Physics: one `physicsColliderBox`, half sizes 0.426 × 0.407 × 0.9 m, centred 0.9 m up (the machine is 0.85 × 0.81 × 1.8 m), the template's `metal_hollow.physmat` |
| The entity | One `entPhysicalMeshComponent`, "Device solid visible", Kinematic; `compiledData` built (2 chunks) |
| `box`, then `none` | 15.6 s and 15.4 s, both `replaced`; the mesh's physics data removed |
| `fab_add` | Listed with `fab_make`, `fab_desk`, `fab_tripo`; 20.0 s including REDbridge's start; the same files; no REDbridge left running |

Found on the way: EDGEmat's copy of the REDbridge client is older than REDcode's (its import has no `template`), so EDGEfab calls REDbridge's methods by name through one call function.

### Run 2, 2026-11-13: passed (EDGEmat's core from npm)

After the switch to `@edgemodders/edgemat-core` 0.3.2 from npm (EDGEmat #7), in place of EDGEmat's checkout. Step 4 only, with the picture-first prop in parts: `fab_add` with `vending_e2e` (6 parts, glow 3) into an empty scratch project, `physical`, then `box`.

| Check | Result |
|---|---|
| Typecheck, build | Clean; no source from EDGEmat's checkout in either bundle (source maps) |
| `physical` | 191.5 s including REDbridge's start: 6 materials, one per part, each a `.mi` with its color, roughness, metal and normal textures, glow where the part glows (front: EV 2.585, white, by its map) |
| `box` | 185.4 s, the prop replaced |
| Afterwards | No REDbridge left running from this run; no stray output on the MCP channel |

Much slower than Run 1 (15 s) because 6 parts each convert 4 or 5 textures at up to 4096², against one material at 2048². Steps 2 and 3 (reading the mesh and entity back) not rerun: `addToProject.ts` is unchanged.

### Run 3, 2026-11-15: passed (the normal maps' green flipped by default)

After [the normal maps' green](#f1-check-the-normal-maps-green-offline) was settled: Add to Project now turns each normal map's green over. Step 4 only: `fab_add` with `vending_e2e` (6 parts) into an empty scratch project, `physical`: 133.7 s, 6 materials applied, each with its `_n01.xbm`. The front's `_n01.xbm` decoded back to PNG against the Desk item's `vending_e2e_front_normal.png` (both 4096²): green against the source's green, mean difference 31.6; against 255 minus it, **0.1**; red, 0.1. So green is flipped and nothing else changed.

## F1: Add to Project again (without the game)

A second Add to Project keeps what didn't change (EDGEfab #6, asked by EDGEbuilder for its Watch; and the kept parts that go with EDGEmat #12). A material made from the same pictures, glow and values as last time keeps its `.mi` and textures; only the others are made again. A part whose material entry in the project's mesh is no longer EDGEfab's own `.mi` (EDGEmat gave it another material) keeps that entry. Run after every change to `addToProject.ts` or `keep.ts`.

**Steps.** After `npm run build`, in `extensions/edgefab`: `node scripts/keep-check.mjs "<a Desk prop's folder, in parts, that glows>"`. Needs the game, for REDbridge. It copies the prop into a scratch Desk and adds the copy to a scratch project eight times:

| Add | Before it | Expected |
|---|---|---|
| 1 | Nothing | Everything is made. The record (`<name>.edgefab.json`) says what each material was made from: each picture's bytes and pixels, the glow, the material's own values |
| 2 | Nothing changed | Every material kept, no material file written again, each mesh entry on its own `.mi`. Seconds, not minutes |
| 3 | Set Size | Every material kept: only the shape changed |
| 4 | One color picture written out again, the same pixels in other bytes | Every material kept |
| 5 | That picture's pixels changed, and one part's glow strength | Those two materials made again, the others' files untouched. Since 2026-12-30 only that picture's texture is written and, for the glow, only the `.mi` |
| 6 | One part's mesh entry pointed at another `.mi`, as EDGEmat's `applyMaterial` does | That part keeps it; the others wear their own; its own `.mi` is still in the project to go back to; the record names the part |
| 7 | Nothing | The part keeps it again |
| 8 | `parts: "model"`, `textures: "remake"` | The part is back on its own material, and every material is made again |

The prop it was copied from is unchanged (checksums).

**Textures within a changed material, and long names** (2026-12-30): `node scripts/keep-textures-check.mjs`, no prop needed: it makes a small model of four parts in four colors and looks at each part's color in the project, so it takes seconds. Expected:

| Before the add | Expected |
|---|---|
| A glow painted on | Each part's other textures kept; the glow's own picture written |
| Another glow strength | Only the `.mi` written |
| A new color picture on one part | That one texture written |
| Normal maps with green the other way | Only the four normal maps written |
| `textures: "remake"` | Everything made again, no texture of the last add left lying |
| A prop named `a_battered_vending_machine_from_the_docks`, added; one part's picture changed; added again | Every part in its own color each time, one texture written |
| Match Materials' normal maps for that prop's parts | Four files, not one written four times |

### Run 1, 2026-11-18: passed

On main, the build with `keep.ts`, on a copy of the owner's Neon vending Box (6 parts, glowing): 22 checks, `all passed`.

| Add | Took |
|---|---|
| 1, everything made | 173 s |
| 2, nothing changed | 2.6 s |
| 3, after Set Size | 2.8 s |
| 4, the same pixels in other bytes | 2.6 s |
| 5, two of six materials made again | 130 s |
| 6, a part on another material | 2.4 s |
| 8, everything made again | 170 s |

**Where the time goes** (a second run with each step timed): the three big parts, each a 4096² atlas, take 50 to 60 s each for their five textures (color 16 to 18 s, roughness and metal 5 to 7 s each, normal 12 to 16 s, the glow map 9 to 12 s); the three small parts 1 to 10 s each. So a changed material costs what its textures cost, and a glow strength change, which only needs a new `.mi`, still writes all five (62 s for one big part). Keeping the unchanged textures inside a changed material is EDGEmat's: asked as EDGEmat #13 (built there 2026-11-26, used here since run 2).

### Run 2, 2026-12-30: passed

On main with EDGEmat's `keep` (EDGEmat #13). `keep-textures-check.mjs`: 14 checks, `all passed`. `keep-check.mjs` on a copy of the owner's Neon vending Box (6 parts): 19 checks, `all passed`. Its fifth add, one color picture and one glow strength changed, took 24 s, where it took 130 s in run 1 (nothing changed 10.8 s this time, with seven other checks running beside it; everything made 181 s). Beside them, the checks that share this code all passed: looks 30, decals 36, Add Motion 40, the Shadow Box 22, Match Materials 25, a game prop 78, game materials 46, painted parts 42, editing a part 28, a drawing swapped 26, weathering over a game material 14. Step 8 of the VS Code test below, the message's new words, passed the same day.

**A bug found and fixed.** The new check failed first on the build before it: EDGEmat cuts a material's file name at 40 letters and numbers the ones that meet (`..._2`, `..._3`), by their place among the materials it is given. On a second add EDGEfab gave it only the changed ones, so with a long prop name a changed part took another part's file name, and that part then wore the wrong picture. It has been so since 0.1.0. Now EDGEmat is given every part when names meet, the unchanged ones to keep, and a prop with such names is made again whole once, which puts an earlier mix-up right.

**Not run:** in VS Code (the message's kept and swapped words, **Start Over...**), and with a part really swapped by EDGEmat's tools in a project, then seen in the game.

## F1: Add to Project again, with EDGEmat's parts (without the game)

A part given another material by EDGEmat's own tools keeps it over Add to Project (EDGEmat #12, built on EDGEmat's main `c2f2ae7`). The check above swaps a part by hand; this one uses EDGEmat's core, as its buttons and `mat_apply` do. Run after every change to `addToProject.ts` or `keep.ts`, and after EDGEmat changes how it swaps a part.

**Steps.** After `npm run build` here and in EDGEmat's checkout, in `extensions/edgefab`: `node scripts/swap-check.mjs "<a Desk prop's folder, in parts>" "<EDGEmat's checkout>"`. Needs the game, for REDbridge, and EDGEmat's Game Materials library (open EDGEmat once). It copies the prop into a scratch Desk and a scratch project.

| Step | Expected |
|---|---|
| 1. The first add | EDGEmat finds EDGEfab's record and sees every part on the model's texture |
| 2. EDGEmat: **Use a Game Surface** (red metallic car paint) on one part, a game material (glass) on another | The surface's `.mi` and `.mlsetup` go in `<mesh folder>\materials\`, apart from EDGEfab's own files |
| 3. Add again | EDGEfab names both parts as swapped; each wears what EDGEmat gave it; the surface's files are still there; the other parts wear their own; nothing is made again; both parts' own materials stay, to go back to; EDGEmat reads the new mesh the same |
| 4. The swapped part's glow changes, add again | Its own material is made again under the swap, and the swap stays |
| 5. EDGEmat: **Back to the Model's Texture** on the first part, add again | EDGEmat finds the part's own `.mi` in EDGEfab's record; EDGEfab sees the part as its own again and the other still swapped |
| 6. Pack | The project packs |

### Run 1, 2026-11-18: passed

EDGEfab main `6c849d5` with EDGEmat main `c2f2ae7`, on a copy of the owner's Neon vending Box (6 parts): 18 checks, `all passed`. The first add 163 s; the second, with two parts swapped, 1.8 s; the third, the swapped part's own material made again, 54 s; the fourth 1.8 s. 39 files packed.

**Seen, EDGEmat's to look at:** the surface asked as "car paint metallic" in "red" came back with the color `1a5c5f_null`, which is not a red. Said on EDGEmat #12. Unverified which side of EDGEmat picks it.

**Not run:** the owner in the game (EDGEmat's hand test "Game materials on a prop's parts" covers the look; a prop added again after a swap is the same files).

## F1: Add to Project again and Open in EDGEmat, in VS Code (the owner)

What the two offline checks above can't see: the message's words and buttons, and the way from EDGEfab's Desk to a prop's parts in EDGEmat. By hand in an Extension Development Host with both tools' builds (F5, **Run EDGEfab with EDGEmat's build**; EDGEmat 0.3.3 or later), a REDcode project open, a prop in parts on the Desk.

| Step | Expected |
|---|---|
| 1. **Add to Project** on the prop | The usual message, no "kept" words, no **Start Over...** |
| 2. **Add to Project** again | Seconds; "Its materials are unchanged, so they were kept"; **Start Over...** among the buttons |
| 3. **Open in EDGEmat** (the prop's menu, the palette icon on its line, or the message's button) | EDGEmat's Desk with the prop's mesh, its look, and one row per part |
| 4. Right-click a part, **Use a Game Surface...**; then EDGEfab's **Add to Project** again | The message names the part as keeping the material you gave it; the part still wears it in 3D |
| 5. **Reveal in REDcode** on the message | The prop's mesh shown in REDcode's Project view |
| 6. **Start Over...**, confirm | The confirmation names the part going back; minutes later the part wears the model's own texture |
| 7. The prop's `view.glb` open in a second VS Code window, **Rename** in the first | The rename fails with a message naming another VS Code window, and the first window's tabs open again. Closed there, the rename works |
| 8. (Added 2026-12-30) With the prop in the project, change one part's glow on the Desk (**Glow Strength...**), then **Add to Project** again | Seconds; the message says how many materials are unchanged and that unchanged textures were kept in what was made again; **Start Over...** among the buttons |

### Run 1, 2026-11-18: passed (the owner)

Steps 1, 2 and 7 first, on main `76d3a14`. Steps 3 to 6 on `4bc3c0f`, after two changes the run asked for: the owner found no way from EDGEfab's Desk to the prop's parts (the mesh had to be found in REDcode's Project view, then Open in EDGEmat), and pressed EDGEmat's own Add to Project for EDGEfab's ("nothing new to write"). Built the same day: **Open in EDGEmat** on the Desk and on the message, **Reveal in REDcode** in place of Reveal Entity; EDGEmat #15 asks the same of EDGEmat's messages. The owner: "everything works and flows a little better".

### Run 2, 2026-12-30: step 8 passed (EDGEweb by script)

On `4a40a09` with REDbridge 0.25.0, a scratch Desk and project, a copy of the neon vending machine (five glowing parts, a base, a drawing on its back), in the project from an older build. An add with nothing changed: 16 s, "Its materials are unchanged, so they were kept". **Glow Strength...** on the middle part, Bright (3) to Soft glow (1), then **Add to Project**: 15 s, "5 of its 6 materials are unchanged and were kept. 5 unchanged textures were kept in what was made again." **Start Over...** offered both times. On disk only `neon_vending_box2_middle.mi` has new bytes. The eight items of the scratch Desk, older ones among them, are listed, and two made with older builds open in 3D. **Seen, not a fault:** the drawing's own `.mi` and `.xbm` are written again at every add, with the same bytes.

## An item's record, asset.json's from

The EDGE tools share `asset.json` (EDGEbuilder's docs/library.md, draft 7): `from` is the game path of the game file an item was made from, a plain string. EDGEfab wrote an object there. Now `from` is a game prop's `.mesh` or a car's `.ent`, left out on everything else, and where the item started in full is in `madeFrom` (core `record.ts`). A project's `<name>.edgefab.json` has both. Run after a change to what `asset.json` holds.

**Steps.** After `npm run build`, in `extensions/edgefab`: `node scripts/record-check.mjs`. **Expected:** each kind of older record (a game prop, a car, a file, a picture, Tripo's) reads as a new one; another tool's string stays; an older item is put right when it is written to, its id and history kept; an older Library item copied to the Desk too.

**Run 1, 2026-12-30: passed**, 10 checks. The checks that make or read such items passed on the same build: pictures 28, cars 27, game props 78, Blender files 43, Fix Mesh 26, recipes 29, the Project view 23, looks 30, Match Materials 25, the Shadow Box 22, rename 29, keeping textures 14. Every item on the owner's Desk reads as it should (read only).

## F1: the Library (without the game)

A Desk prop goes into the EDGE Library with its game files built in, from there into a project as a copy noted in the project's `source/library.json`, is updated one version up, refreshed in the project, and copied back to the Desk; through the MCP server, in scratch folders. Run after every change to `core/library.ts`.

**Steps.** Scripts in a session's scratchpad, outside the repo (`libtest\run.cjs`, `run2.cjs`). `EDGE_LIBRARY_CONFIG` and `EDGEFAB_DATA` point the server at a scratch `library.json` and a scratch Desk, so the modder's own Library and Desk are untouched.

1. `npm run build`. Copy a Desk prop (`vending_e2e`, 6 parts) to the scratch Desk; make an empty project folder with `source\archive`.
2. `fab_library` and `fab_library_add` with no Library set; then `fab_library` with `root` and `modder` ("Test Modder").
3. `fab_library_add` the prop into `Production/Props`; `fab_library` on that folder; `fab_desk`.
4. `fab_add` with `from: "library"` into the project; read its `source/library.json`; compare every file it lists with the item's; `fab_refresh`.
5. `fab_library_add` the same prop again (folder `Elsewhere`); `fab_refresh`, `fab_refresh` with `update`, `fab_refresh` again.
6. `fab_library_edit` by its id, then with `replace`; `fab_add` from the Library by its id.
7. A second Desk (another `EDGEFAB_DATA`): `fab_make` from a GLB named `vending_e2e` (a game name the Library has); `fab_library_add` with `useGamePath` before and after setting `modder` there.
8. Read the project's `.ent` and `.mesh` back (`cr2w_read`); look for hidden `.edgefab-*` folders in the Library.

**Expected.** Step 2: both say no Library is set up and how to set one (offering `Documents\EDGE Library`); the modder folder is made lowercase (`test_modder`). Step 3: `Production/Props/vending_e2e.prop.asset`, version 1, `main` `test_modder\props\vending_e2e\vending_e2e.ent`, its game files inside; the Desk prop shows where it went. Step 4: the files listed in the note are in the project, the same bytes; the note has one `edgefab` `prop` entry with id, path, version 1 and files; `same`. Step 5: updated in place (not in `Elsewhere`), version 2; `newer`, updated, then `same`. Step 6: refused while the Desk has it, then replaced, keeping the id; Add to Project by id works. Step 7: refused until the modder folder is set; then `Production/test_modder/props/vending_e2e_2/vending_e2e_2.prop.asset` with `main` `...\vending_e2e_2\vending_e2e_2.ent`. Step 8: the entity's mesh and the mesh's materials at the modder's paths; no hidden folders left.

### Run 1, 2026-11-13: passed after a fix

| Step | Result |
|---|---|
| 2 | As expected; `test_modder` |
| 3 | 128 s (REDbridge's start, 6 parts' textures): version 1, 37 game files; listed with kind, version, id, `main`; the Desk prop records `library` (path, version) |
| 4 | Instant: 39 files (the game files, the prepared GLB, the record), **0 differ** from the item's; the note as expected; `same` |
| 5 | 127 s: `updated: true`, version 2, the same folder and game paths; `newer` (1 to 2), updated, `same` |
| 6 | Refused ("is on the Desk already"), then replaced with the same id; Add to Project by id: version 2 |
| 7 | Refused, then 5.4 s (one material, no textures): `vending_e2e_2` at the game path's folders under `Production` |
| 8 | `components.0.mesh` = `test_modder\props\vending_e2e\vending_e2e.mesh`; the mesh's first material `test_modder\...\vending_e2e_front.mi`; no hidden folders |

**Fixed on the way:** the update's history lost the first "Added to the Library" line, which went only into the Library's copy; the Desk item now gets the same line (seen in step 7's Desk item). **Not run:** the extension's Library view and its commands in VS Code (the owner's test, with the other Desk commands).

## F1: Rename, and copied items (without the game)

A Desk prop renamed, then changed (Set Size), as a copy of another item: a copied or moved item (Rename, the Library, Edit on the Desk) must change only its own files. Its records keep the absolute paths of where it was made. Run after every change to `renameItem`, `readPrepared` or `readPictures`.

**Steps.** In a session's scratchpad (`libtest\run3.cjs`, `EDGEFAB_DATA` a scratch Desk): copy a Desk prop with pictures (`vending_e2e`) from the real Desk into the scratch Desk, and note the real one's files' checksums. `fab_rename` it to "Corner vending machine", `fab_size` 1.9 m, `fab_rename` to "Corner Vending Machine!", then `fab_desk`. Compare the real Desk's checksums.

**Expected.** The folder becomes `corner_vending_machine.prop.asset`, then stays (the same name in files); the title follows. `fab_size` scales the copy. `fab_desk` gives the copy's `view` and picture sheet inside the copy. The real Desk's files are unchanged.

### Run 1, 2026-11-13: passed after a fix

First run: Rename passed, but `fab_size` on the copy scaled **the real Desk's** `vending_e2e.glb` and `view.glb` (1.8 to 1.9 m): `setSize` followed `prepared.json`'s absolute paths, which a copy keeps, and `fab_desk` reported them too. Scaled back the same day (both 1.8 m again, the record unchanged). **Fixed:** `readPrepared` and `readPictures` find an item's files in the item itself, as Add to Project and the glow already did; Set Size, the Desk and Library views and `fab_desk` use them. Second run: as expected, the real Desk's files unchanged (checksums). **Not run:** Rename in VS Code (the owner's pass).

**Since 2026-11-17, Rename goes all the way in** (the owner, after the Pictures tab's run: a renamed prop kept its old name on the model, the textures and the materials, so Add to Project would have written `<new>.mesh` with materials named after the old one). The check is a script in the repo: after `npm run build`, in `extensions/edgefab`, `node scripts/rename-check.mjs "<a Desk item's folder>" [--add]`. It copies the item into a scratch Desk, renames the copy to "Corner Shop Machine", retitles it "Corner Shop Machine!", sets its size to 1.9 m, and renames it "Neon Box". With `--add` (needs the game, for REDbridge) the renamed prop goes into a scratch project.

**Expected:** `all passed`. After each rename: the folder, `<name>.glb`, every texture file and every material (in prepared.json and inside both models) carry the new name; no file keeps the old one; every file the record names is in the item; both models keep their triangles; the pictures are all there. A new title with the same file name moves nothing. With `--add`: the mesh, the entity and every material in the project are named after the new name, and no project file keeps an old one. The item it was copied from is unchanged (checksums).

### Run 2, 2026-11-17: passed

On main, the build with `renameInside` (core `make.ts`). On `vending_e2e` (6 materials, glow, 1 picture): 29 checks, `all passed`. On Red Vending, renamed the old way in the Pictures tab's run (its files still named `a_battered_cyberpunk_vending_machine_wit_2`, 10 materials, 5 pictures), with `--add`: `all passed`, so an item renamed before this is put right by its next rename. The Pictures tab's offline check ran again: `all passed`. First try of the check found one more thing, fixed: a copied item's record still named the folder it was made in; the rename now writes the item's own paths. **In VS Code, 2026-11-18 (the owner's Desk):** `vending_e2e` renamed to "Neon vending machine", then "Neon vending Box": its folder, model and textures are all `neon_vending_box` (read from the Desk afterwards; the check passed on a copy of it, on `8910f46`).

## F1: the core package (EDGEfab #5)

`@edgemodders/edgefab-core` works for a tool outside EDGEfab, as EDGEbuilder's Import a model will use it: installed from its package, its types checked strictly, bundled again with no plugins, and run against REDbridge. A release test: rerun before each release.

**Steps.** In a session's scratchpad (`coretest\`), with `LICENSE` copied into `packages/edgefab-core` for the pack (the release workflow does the same):

1. `npm run build`, then `npm pack --workspace packages/edgefab-core`. List its files.
2. In an empty folder, `npm install` the tarball (EDGEmat's core comes from npm).
3. `test.ts` imports `addToProject`, `deskItem`, `makeModel`, `projectFolders`, `readItem`, `setSize`, `startBridge`, `DefaultCollision` and the types `AddResult`, `Collision`, `MadeModel`, `PrepareResult`; `tsc --noEmit --strict` without `skipLibCheck`; `esbuild --bundle --platform=node` with no plugins.
4. Run the bundle with `EDGEFAB_DATA` a scratch Desk: `makeModel` from a GLB, `deskItem`, `readItem`, `setSize` 1.75 m, `projectFolders`, `startBridge`, `addToProject` into a scratch project. Also `require` the installed package unbundled.

**Expected.** Step 1: `dist/index.cjs`, its map, `dist/types`, `dist/THIRD-PARTY-NOTICES.txt`, `README.md`, `LICENSE`, `package.json`; one dependency, `@edgemodders/edgemat-core`. Step 3: no type errors; one bundle. Step 4: a Desk item, three levels of detail, 1.75 m, then the mesh, material and `.ent` in the project.

### Run 1, 2026-11-13: passed

| Step | Result |
|---|---|
| 1 | 19 files, 760 kB packed (`index.cjs` 975 kB: glTF-Transform and 16 more bundled, all MIT, BSD-3-Clause or ISC, in the notices) |
| 2 | 4 packages: edgefab-core, edgemat-core 0.3.2 and its two dependencies |
| 3 | Types pass with no `skipLibCheck`. The public types need only EDGEmat's core: `groupParts` and `addBackFaces`, which take glTF-Transform's types, left the public index, and `PreparedPart` and `MaxParts` moved to `prepare.ts`. Bundled again with no plugins: 1.5 MB |
| 4 | `core_test_drum`: 9 submeshes over 3 levels, 1.8 m, set to 1.75 m; added as `coretest\props\core_test_drum\core_test_drum.ent`, physical, 5 files. Unbundled: 82 exports, all of #5's |

### Run 2, 2026-11-16: passed, the final build for 0.1.0

| Step | Result |
|---|---|
| 1 | 20 files, 766 kB packed (`index.cjs` 1.0 MB, its map, 13 type files, the notices, README, LICENSE). One dependency, `@edgemodders/edgemat-core` `~0.3.2` |
| 2 | 4 packages: edgefab-core 0.1.0, edgemat-core 0.3.2, pngjs, vscode-jsonrpc |
| 3 | Types pass with `--strict` and no `skipLibCheck`; bundled again with esbuild and no plugins: 1.5 MB |
| 4 | `core_test_drum` from the drum in parts: 30 submeshes (10 parts, 3 levels), 1.00 m, set to 1.75 m; added as `coretest\props\core_test_drum\core_test_drum.ent`, physical, 54 files (10 materials with their textures). Unbundled: 83 exports, all of #5's |

### Run 3, 2026-11-17: passed, the final build for 0.1.0

On main `2f04616`, after the Pictures tab, and again on `8d0c9ed` after Rename went all the way in, on `ac488ed`, on `8910f46` after the Desk's labels changed, on `af59fb8` after Add to Project again (the same results; 21 files with `keep.d.ts`, 781 kB packed), and on `c579bf4` after Open in EDGEmat (the same).

| Step | Result |
|---|---|
| 1 | 20 files, 769 kB packed (`index.cjs` 1.0 MB, its map, 14 type files, the notices, README, LICENSE). One dependency, `@edgemodders/edgemat-core` `~0.3.2` |
| 2 | Installed in an empty folder; EDGEmat's core came from npm |
| 3 | `tsc --noEmit --strict` without `skipLibCheck`: no errors. One esbuild bundle, no plugins |
| 4 | A scratch Desk item from the vending machine's GLB, levels of detail 1, 2 and 4, 1.75 m after `setSize`; `addToProject` wrote the mesh, 6 materials and the `.ent` (physical collision) into a scratch project. The unbundled `require` works |

### Run 4, 2026-11-22: passed, the build for 0.2.0

On the 0.2.0 build (after the keys moved to REDcode's Keys and lip sync left). 20 files, 780 kB packed; installed in an empty folder; `tsc --noEmit --strict` without `skipLibCheck`: no errors; one esbuild bundle, no plugins (1.6 MB). The drum in parts: 18 submeshes over 3 levels, 1.00 m, set to 1.75 m, added as `coretestpropscore_test_drumcore_test_drum.ent`, physical, 34 files. Unbundled: 88 exports, all of #5's.

### Run 5, 2026-11-25: passed, the build for 0.2.1

On the 0.2.1 build (EDGEFAB_REDBRIDGE for game files). 21 files, 781 kB packed (`LICENSE` copied in for the pack, as the workflow does); 4 packages installed in an empty folder; `tsc --noEmit --strict` without `skipLibCheck`: no errors; one esbuild bundle, no plugins (1.6 MB). The drum in parts: 18 submeshes over 3 levels, 1.00 m, set to 1.75 m, added as `coretestpropscore_test_drumcore_test_drum.ent`, physical, 34 files. Unbundled: 88 exports, all of #5's.

### Run 6, 2027-01-01: passed, the build for 0.2.2, after a fix

On the branch `release-0.2.2`, with EDGEmat's core from its packed 0.6.0 (not on npm yet), so step 2 installed both tarballs. **Found by step 3:** the types needed `@gltf-transform/core`, through `readModel` in `weather.ts`; a tool building with strict types would have failed. It is marked internal now, and internal functions are left out of the types. Then: 77 files, 1.6 MB packed; `tsc --noEmit --strict` without `skipLibCheck`: no errors; one esbuild bundle, no plugins (2.7 MB). The vending machine in 6 parts, set to 1.75 m, added as `coretest\props\core_test_drum\core_test_drum.ent`, physical, 32 files. 435 exports, none of 0.2.1's 88 missing.

## F1 check: an added prop in the game

With [which collision is solid](#f0-check-which-collision-is-solid-in-the-game), in the same game session. **Run 1 passed, 2026-11-09**, except the normal maps' green (below).

**Built 2026-11-05** (rebuilt on EDGEmat's settled glow rule, `3086e03`). `Projects\EDGEfab_F1\tests\edgefab_f1_test.archive` (40 files, 49 MB), made by Add to Project from test 8's plain v3.1 vending machine with its painted lights made to glow (the usual amount), five times, under `edgefab_f1\props\<name>\<name>.ent`:

| Name | Collision | Glow | For |
|---|---|---|---|
| `vending_glow` | `physical` | Soft glow, strength 1 (EV 1) | The baseline |
| `vending_glow_box` | `box` | Soft glow | Which collision stops V |
| `vending_deep` | `physical` | Deep color, strength 0.25 (EV 1, color at 137) | Which strength suits painted lights |
| `vending_bright` | `physical` | Bright, strength 3 (EV 2.585) | The same |
| `vending_flipped` | `physical` | Soft glow, normal maps' green flipped | Which way the game reads normal maps, beside `vending_glow` |

**Steps** (Test timer: Start, then Mark after each step).

1. Copy the archive into the game's `archive\pc\mod` with the collision test's, start the game and load a save outdoors. Somewhere dim or at night helps the glow.
2. Claude spawns the machines in a row in front of V with REDnode, their fronts toward V.
3. Look at one: its size against V (1.8 m tall), its textures, which way its front (the lit shelves and keypad) faces.
4. Look at the glow on `vending_deep`, `vending_glow` and `vending_bright`: do the shelves, buttons and trim light up, and the body stay dark? Which looks right for painted lights, by night and by day?
5. Up close, with a light moving across them, compare `vending_glow` and `vending_flipped`: on one the panels' dents and edges look raised the right way, on the other inside out.
6. Walk into `vending_glow` and `vending_glow_box`, jump onto each, shoot each.
7. Walk 25 m away, watching the detail drop.

**Expected.** All stand on the ground at their size, textured, fronts toward V. The painted lights glow; the body doesn't. The machine whose collision works stops V, holds V on top and takes shots (the same kind as the solid drum). Its detail drops with distance. EDGEmat #6's test is this one, the normal maps' green too: their results go there.

### Run 1, 2026-11-09: passed, the normal maps' green open

Game 2.5, REDnode 0.58.0, at night, then by day; outside Embers' area (about -1940, -2800). The owner played; Claude spawned through REDnode, read V's and each entity's position and forward with `api_read`, and took screenshots with `game_image`.

| Check | Result |
|---|---|
| Size | All stand on the ground, 1.8 m tall against V |
| Facing | **Passed after a rebuild.** The first archive was built by mistake from a scratch copy of the model made before the turn was fixed (no "Turned" note, 0.81 × 0.85 m): its front pointed at the entity's +X (north for an entity spawned facing west). That is what glTF's +X maps to, so the axes are as expected. Rebuilt from the turned copy and swapped in live (`archives_reload`, 77 ms): an entity spawned facing V shows its front to V; one spawned at a position (forward +Y, north) faces north |
| Glow | Visible. At night only the orange shelf strips and keypad light, the body stays dark. **The owner: strength 3 (Bright, EV 2.585) is the most appropriate**; 0.25 and 1 are faint at night on thin painted strips |
| Collision | **Both pass:** `vending_glow` (`physical`) and `vending_glow_box` (`box`) each stop V, hold V standing on top and spark under fire. The drums (test 7) test the same two components on another mesh and were skipped |
| Levels of detail | **Passed:** walking 25 m away, the owner: "the LOD transitions look to be pretty smooth" |
| Normal maps' green | **Settled offline 2026-11-15, confirmed in the game the same day by EDGEmat's check for #11** ([the normal maps' green](#f1-check-the-normal-maps-green-offline): flipped, now the default). `vending_glow` and `vending_flipped` look the same in low side light. Flipping green only changes up-and-down shading, which side light doesn't test. WolvenKit's importer doesn't touch the green channel, so the game reads it as written; which convention the game uses is to settle offline (a test normal map of a known dome, or a game texture on a known shape). On Tripo's models the difference didn't show |
| Up close | The owner: the textures look low resolution, with jaggies and rough corners. Tripo's standard 2048² texture over the whole machine, and 20,000 triangles. See [Tripo's quality settings](#f1-check-tripos-quality-settings-in-the-game) |

Also found: with nine or more similar objects spawned, the owner couldn't tell them apart or find them; neither the game's debug text (`DrawText3D`, not drawn in the release game) nor a map pin (`RegisterMappin`, minimap only) labels them in the world. Asked of REDnode as world pins ([REDnode #43](https://github.com/Edgemodders/REDnode/issues/43)). Spawning one object at a time in front of V worked for the collision checks.

## F1 check: the normal maps' green (offline)

**Passed: flip, confirmed in the game by EDGEmat's check (below).** Which way the game reads a normal map's green, so Add to Project writes glTF's maps (green up, OpenGL) the way the game wants them. Open since [an added prop in the game](#f1-check-an-added-prop-in-the-game) (2026-11-09), where low side light couldn't tell. Not a release test; it decides a default.

**How.** Two facts decide it: which way the game's textures point (green up or down), and whether the game's meshes carry the same tangent frame as EDGEfab's. With the same frame, EDGEfab's maps must follow the game's textures.

| Check | Result |
|---|---|
| The tangent frame of EDGEfab's meshes (`vending_e2e.glb`, every submesh and level): the bitangent `cross(N, T) × w` against the UVs' own direction | Points **up the image** (against growing v) on 95 to 99.6% of the surface; T along +u |
| The same for game meshes exported through REDbridge (`barrel_drum_a.mesh`, `q302_presidential_coin_a.mesh`, the Militech Ticon's body and magazine) | Up the image on **100%**: the same frame. WolvenKit's export and import read tangents the same way, so this is how the game has them |
| The game's textures: the [RedModding wiki](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/materials/textures/normal-maps-in-cyberpunk) | "Cyberpunk uses DirectX normal maps"; normal maps baked in Blender (whose tangent frame is glTF's) for the game use -Y, green down |
| The textures read from the maps themselves (a baked map turns smoothed normals back toward the face at hard edges; decoded both ways, which comes closer?) on the coin's and the Ticon's maps | **No answer**: 47 to 53% either way, both farther than no map. The game's low-poly meshes have curved and split normals where the method needs smoothed hard edges, and the Ticon's `tpp` map belongs to levels WolvenKit's export leaves out |
| REDbridge's `texture.toPng` against WolvenKit's export of the coin's map | Identical (largest channel difference 0): neither flips |

**Result: flip.** The game wants green down, its meshes have glTF's frame, and glTF's maps are green up, so Add to Project turns green over (`flipNormalGreen`, now on by default; false keeps glTF's). Checked on the written files in [Add to Project, Run 3](#run-3-2026-11-15-passed-the-normal-maps-green-flipped-by-default). EDGEmat's own `materialsFromModel` (default off) and its made materials (`normalMap`, green up) were EDGEmat's to look at: EDGEmat #11.

**Confirmed in the game, 2026-11-15, by EDGEmat's check for #11** (EDGEmat's testing page): rows of raised dots on a garment through EDGEmat's own import, one row encoded green up, one green down. In midday sun the owner saw the green-down rows raised and the green-up rows dented, and an enlargement of the screenshot agrees. The game reads green down (DirectX), as settled here. EDGEmat fixed its side on its main (`48b4496`, #11 closed): `normalMap()` makes green down and `materialsFromModel`'s `flipNormalGreen` defaults to true, from EDGEmat's next release (0.3.3 or later). EDGEfab keeps passing `flipNormalGreen: true` itself, so it is right with 0.3.2 too.

## F1 check: Tripo's quality settings in the game

Which of Tripo's quality settings a prop should use, by the same prompt made several ways and seen up close in the game. Not a release test.

**Steps.** `scratchpad\quality\run.cjs` (outside the repo) makes "a cyberpunk vending machine with a glowing screen on the front" with EDGEfab's core (`makeModel` with the new `textureQuality`, `geometryQuality`, `smartLowPoly`), the key from the shared key store, never printed. Each gets its painted lights made to glow at strength 3, Add to Project (`physical`), the archive swapped into the running game, and spawned in a line with A.

### Run 1, 2026-11-09

| | Texture | Shape | Credits | Time | Triangles | In the game |
|---|---|---|---|---|---|---|
| A `vending_bright` (test 8) | 2048², standard | standard, `face_limit` 20000 | 20 | 2 min | 16,791 | Soft, painterly texture; wobbly edges, smeared vent; rough corners |
| B `vending_tex` | **4096², detailed** | standard, 20000 | **30** | 3.3 min | 17,015 | **Much sharper:** bottle labels, screws, coin unit and vent slats crisp; straight outer edges. Shelf edges still a little soft |
| C `vending_detail` | 4096², detailed | **detailed**, `face_limit` 60000 | **50** | 3.3 min | 50,927 | The most detailed: crisp bevels and buttons. The owner: still "lots of mesh imperfections and wrinkles" on flat panels; garbled AI lettering on the price strips |
| D `vending_lowpoly` | 4096², detailed | **`smart_low_poly`**, 20000 | **40** | **9 min** | 25,687 | **Broken:** see-through panels and the wrong size. Its front is the cleanest (flat panels), but the sides and back are open shells: Tripo marks the material double-sided, the game draws one side. `auto_size` is ignored: no scale on the node, about a metre tall |

Balance 1,430 before, 1,310 after (120 credits for B, C and D). `texture_quality: "detailed"` costs +10 and gives 4096² textures; `geometry_quality: "detailed"` +20; `smart_low_poly` +10. Add to Project took about 110 s with 4096² textures (15 s at 2048²); the archive grows to about 25 MB a prop.

**What it decides (proposed to the owner):** the detailed texture is the biggest gain for its cost: **B's settings as the default** (30 credits). C's as a "High detail" choice (50). D's not offered. **For prepare:** add back faces to double-sided materials, so a GLB marked double-sided (store assets, leaves, signs, D) isn't see-through in the game; and the size check catches a model with no real size.

## F1 check: parts from Tripo

How a generated prop can come back in parts, so a modder gives one part a new material with EDGEmat (owner, 2026-11-09). Not a release test. Without the game.

**Steps.** `scratchpad\parts\run.cjs` (outside the repo; the key from the shared key store, never printed), the vending machine prompt, two routes at the same time: (1) text to model v3.1 with `generate_parts` (untextured: Tripo doesn't texture parts in the same step), then `POST /v3/models/texture` on it with `texture_quality` detailed; (2) `POST /v3/mesh/segment` (model `v2.0-20260430`, granularity balanced) on B from the quality check. Each drawn textured and with each part in its own flat color.

### Run 1, 2026-11-09

| | Route 1: parts at generation, then texture | Route 2: B split afterwards |
|---|---|---|
| Credits, time | 30 + 20 = **50**, 3.2 min | **40** (on top of B's 30), 1.2 min |
| Parts | **75**, named `tripo_part_0` to `_74`, one mesh and one material each, 17,305 triangles. Front shell, back and sides, glass, keypad pieces, slot, feet, and every bottle on its own | **42**, the same naming, 17,015 triangles (B's). Front frame, sides, top vent, window frame, bottles by shelf, chute, keypad, feet |
| Texture | Its own set per part, sized to it: the body 4096², the rest 64² to 1024² (225 images) | B's 4096² cut into sets of at most 1024² (126 images): detail lost |
| Size | No real size: `auto_size` ignored with parts | B's, kept |
| Looks | Clean, the bottles lit behind the glass | Fine, a little softer than B |

**What it decides (proposed):** route 1. A game mesh can't carry 75 submeshes with three levels each and 225 textures, so EDGEfab **groups the parts** (about 6 to 10: each small part joins the large part it sits in or on, so the bottles become one group behind the glass) and **packs each group's textures into one atlas**. Each group becomes its own submesh with its own material slot, named by place and size for now ("front", "glass", "contents"...), editable. Proper names from a picture of each part come with F2's part map. The size check sets the height.

## F1 check: shape cleanup in Blender

Whether a cleanup pass takes the ripples out of Tripo's flat panels without hurting the texture (owner, 2026-11-09). Not a release test. Offline done; the game part is open.

**Steps.** `scratchpad\cleanup\cleanup.py`, run with Blender 5.2.3 (REDcode's `redcode.blenderPath`, `D:\SteamLibrary\steamapps\common\Blender`) as `blender --background --factory-startup --python cleanup.py -- <in.glb> <out.glb> <angle> <min area>`, on C (`vending_detail`, 50,927 triangles): merge vertices closer than 0.2 mm; grow regions of faces within the angle of the region's first face; for regions over the minimum area, press the inner vertices (those whose faces are all in the region) onto the region's best-fit plane, so the edges between regions and the creases stay; Limited Dissolve at 1° delimited by UV seams and materials; triangulate. Drawn lit and untextured from four sides.

### Run 1, 2026-11-09 (offline)

| Angle | Regions flattened | Vertices moved | Largest move | Triangles |
|---|---|---|---|---|
| 6° | 170 | 1,904 | 2.8 mm | 48,897 |
| **15°** | 207 | 3,532 | 19.1 mm | 48,235 |
| 25° | 213 | 4,678 | 64.2 mm (pulls real shapes flat) | 48,201 |

Under 3 seconds a run. 9,030 doubled vertices merged. At 15° **the back panel's ripple bands are gone**; some new facets show along the sides' diagonal panel lines in a drawing without smooth shading (the game smooths, so it needs the game). Only about 5% fewer triangles: the pass flattens, it barely reduces. The texture and its size came through, and prepare still knew it as Tripo's (Blender keeps the node names).

**In the game:** `vending_clean` (15°, glow 3, `physical`) is in `Projects\EDGEfab_F1` (archive 72 files, 175 MB), to swap in and compare with `vending_detail` next session.

## F1 check: picture first

Whether a picture made first by a better image model, then turned into 3D by Tripo, gives finer details than Tripo's text to model (owner, 2026-11-09, after EDGEmat's Reshape, which makes four views with GPT Image and sends them to Tripo's multiview). Not a release test. Offline done; the game part is open.

**Steps.** `scratchpad\picture\images.mjs` and `tripo.cjs` (outside the repo; the OpenAI and Tripo keys from the shared key store, never printed). GPT Image (`gpt-image-2.5-sunburst`, EDGEmat's Reshape default, quality high) draws the vending machine prompt with a hard-surface brief (flat straight panels, crisp edges, sharp fine details, soft even light, plain white background, no text): (1) one three-quarter front view, 1024 × 1536; (2) four views as one 2 by 2 sheet (front, left, back, right, orthographic, Reshape's layout), 2048 × 2048, cut into four 1024² views. Then Tripo v3.1 with `texture_quality` detailed, `face_limit` 20000, `auto_size`: (1) `image-to-model`, (2) `multiview-to-model`.

### Run 1, 2026-11-09 (offline)

| | Picture | Tripo | Result |
|---|---|---|---|
| One picture | 27 s; very crisp: cans and bottles with symbols, keypad, a city on the screen, screws, vents, flat panels | `image-to-model`, 140 s, **40 credits**, 16,222 triangles | The front follows the picture closely. The back is a blank slab and the two sides are mirror copies: Tripo guesses what it can't see |
| Four views | 33 s; the four sides consistent (the same side panel and vents from left and right, grilles and an access panel on the back) | `multiview-to-model`, 161 s, **40 credits**, 17,043 triangles | **Every side follows its view**: a consistent object all round, far closer to a designed prop than text to model's |

Both 1.8 m (`auto_size` kept), facing +X like text to model (prepare's turn applies), 4096² textures. **Shape:** the silhouette and panel layout are right, but large flat panels are faceted (big, slightly tilted triangles), the back most. The Blender cleanup at 15° helps the sides, not the back's facets: a box-like prop would need its main planes found and vertices near them pressed onto them, a stronger pass to try. The pictures' cost: GPT Image's usage was 1,372 and 3,568 output image tokens (the price per token unverified).

**In the game:** `vending_picture`, `vending_views` and `vending_views_clean` (glow 3, `physical`) are in `Projects\EDGEfab_F1` (archive 96 files, 266 MB), to compare with B and C next session.

**What it suggests (proposed):** Generate becomes picture first, then 3D: the modder sees the four views in seconds and for little, changes the words, and only then pays Tripo for the model. Four views over one picture.

## F1: keys in VS Code's secret storage (EDGEfab #4)

The extension keeps its Tripo and OpenAI keys in VS Code's secret storage, the MCP server reads its environment only, and nothing in the package decrypts key files through PowerShell (the likely reason the Marketplace refused EDGEhack). A release test: rerun before each release. **Since 2026-11-22** the keys live in REDcode's Keys ([Keys in REDcode's Keys](#keys-in-redcodes-keys-edgefab-10)): step 1 still holds (REDbridge decrypts the store, nothing in EDGEfab does), step 2's words name REDcode's Keys, and step 3 applies with a REDcode that has no Keys.

**Steps.**

1. `npm run build`, then `npm run edgefab:package`. Unzip `dist/edgefab-<version>.vsix` and search every file for `ConvertTo-SecureString`, `SecureStringToBSTR` and `powershell` (any case), and for files named like `keys`.
2. Start `packages/edgefab-mcp/dist/server.cjs` with `TRIPO_API_KEY` and `OPENAI_API_KEY` unset, and call `fab_tripo` (status) and `fab_picture`.
3. In VS Code (F5, or the installed `.vsix`): **Set Tripo Key** and **Set OpenAI Key** (password boxes; a key without `tsk_` or `sk-` is refused in words). Generate from Words: no key asked again; the picture and Make 3D work. **Clear OpenAI Key**: Generate asks for it again. Restart VS Code: the keys are still there.

**Expected:** no match in step 1. In step 2, both keys "not set", saying how to set the server's environment, and `fab_picture` refused in plain words. In step 3, the keys kept across restarts, cleared on Clear.

### Run 1, 2026-11-11: steps 1 and 2 passed; step 3 open

| Step | Result |
|---|---|
| 1 | `edgefab-0.1.0.vsix`, 11 files: **no match**, no key files. Built against EDGEmat's working copy, which was mid-way through the same change (its `keys.mjs` deleted, not yet committed). Built against EDGEmat's last commit instead, the bundles still had a `powershell.exe` path from EDGEmat's `keys.mjs` (the decryption strings themselves tree-shaken out): rerun once EDGEmat commits |
| 2 | `fab_tripo`: "not set: the user sets TRIPO_API_KEY in this server's environment...", the same for OpenAI; `fab_picture` refused: "No OpenAI API key. In VS Code, set one with EDGEfab: Set OpenAI Key; for the MCP server, set OPENAI_API_KEY in its environment." |
| 3 | Not run: in [the owner's pass](#f1-the-extension-in-vs-code-the-owners-pass), part A and steps 22 and 23 |

### Run 2, 2026-11-12: step 1 passed

Step 1 again, after EDGEmat committed its keys change (`aeda9c1`, EDGEmat #10; its working copy clean, so the build is its HEAD): `edgefab-0.1.0.vsix`, 11 files, **no match**, no key files. Steps 2 and 3 not rerun (2 unchanged since Run 1; 3 is still the owner's).

### Run 3, 2026-11-14: step 3 passed, in the owner's pass

Step 3 ran as [the owner's pass](#f1-the-extension-in-vs-code-the-owners-pass), Run 1, steps 1, 2, 22, 23 and 25: keys without `tsk_` or `sk-` refused in words, both keys set in VS Code's secret storage, Clear OpenAI Key asked for it again, and after a restart the Tripo key still there (no key asked in 25). Step 1 was checked again on each build that day: 11 files, no PowerShell, no key files.

### Run 4, 2026-11-16: step 1 passed, the final build for 0.1.0

`edgefab-0.1.0.vsix`, 11 files (the extension, its MCP server, icons, license, notices, readme, changelog): **no match** for `ConvertTo-SecureString`, `SecureStringToBSTR` or `powershell`, and no key files.

### Run 5, 2026-11-17: step 1 passed, the final build for 0.1.0

On main `2f04616`, after the Pictures tab, and again on `8d0c9ed` after Rename went all the way in, on `ac488ed`, on `8910f46` after the Desk's labels changed, on `af59fb8` after Add to Project again, and on `c579bf4` after Open in EDGEmat (803 kB): `edgefab-0.1.0.vsix`, 11 files: **no match** for `ConvertTo-SecureString`, `SecureStringToBSTR` or `powershell`, and no key files.


### Run 4, 2026-11-22: step 1 passed, with the keys in REDcode's Keys

Step 1 on main with EDGEfab #10 built (`dist/edgefab-0.1.0.vsix` of 2026-11-22 06:27, 1,010,544 bytes, 12 files): **no match** for `ConvertTo-SecureString`, `SecureStringToBSTR` or `powershell`, no files named like `keys` (the REDbridge key client is inside `extension.js` and the server). Step 2 is part A of [Keys in REDcode's Keys](#keys-in-redcodes-keys-edgefab-10).

### Run 6, 2027-01-01: step 1 passed, the build for 0.2.2

`edgefab-0.2.2.vsix` from the branch `release-0.2.2`, 1,767,228 bytes, 14 files: **no match** for `ConvertTo-SecureString`, `SecureStringToBSTR` or `powershell`, no key files, and no folder or name of this PC. The word `powershell` was in it once, in a code comment; the comment says it another way now.

## F1: picture first and parts (without the game)

Generate from Words as built (core `picture.ts`, `parts.ts`, Tripo's multiview with `generate_parts` and the texture step, Set Size), through the MCP server as an assistant uses it. A release test: rerun before F1's release.

**Steps.**

1. Build (`npm run build`). In `scratchpad\e2e\mcp.cjs` (outside the repo), start `packages/edgefab-mcp/dist/server.cjs` on stdio and call `fab_tripo` (status), then `fab_picture` with "a cyberpunk vending machine with a glowing screen on the front" (the OpenAI key from the shared key store, never printed). Look at the sheet: four views of one object.
2. `fab_make` with `from: "picture"`, the item, `detail: "standard"`, `parts: true`, `height: 1.8`, `plan` as the modder's. About 60 credits and 4 minutes.
3. `fab_glow` paint at strength 3; `fab_size` to 1.85 and back to 1.8.
4. Draw the prepared `view.glb` textured and with each part a flat color (`scratchpad\parts\colorize.cjs`, `t8\views.cjs`).
5. Add to Project (`scratchpad\add\run.cjs`) into `Projects\EDGEfab_F1`, then pack into its `tests` folder.

**Expected:** a 2048² sheet in under a minute; the model true to the four views, standing 1.8 m tall, in at most 10 named parts, each with one material and one set of textures; no stray output on the server's stdout; one `.mi` per part in the project.

**Checks on the way, 2026-11-09 and 10** (`scratchpad\mvparts`): multiview to model takes `generate_parts` (40 credits, 107 s, 79 pieces, untextured, no real size: `auto_size` ignored as with text), then `/v3/models/texture` with the detailed texture (20 credits, 101 s, one texture set per piece: 237 images). Prepare grouped the 79 pieces into 5 parts in 13 s: the shell, the back panel, the display (its back wall, shelves and cans), the base with the back grill, and small trims; Tripo's text-to-model parts (75 pieces) into 3. The atlases keep the texture as sharp as Tripo's. Found on the way: single-linkage clusters chained the whole front together (fixed: a small piece joins the tightest large piece whose box holds it, unless that is the outer shell); "body" named by the largest group rather than the largest piece (fixed); back faces added before simplifying locked the simplifier, so the levels of detail didn't shrink (fixed: added per level after simplifying, decided once per part on level 1). All Tripo's parts are marked double-sided, so back faces go only to parts open on one side.

### Run 1, 2026-11-10: passed after a fix

| Step | Result |
|---|---|
| 1 | `fab_tripo`: key set, 1,080 credits, plan not recorded on this PC (the run passed `plan: "paid"`, the owner's Pro plan). `fab_picture`: 39 s, a consistent four-view sheet (cans behind lit glass, keypad, a screen, the side door and vents on both sides, back panels and grilles) |
| 2 | First try: `fab_make` refused without a plan, as it should. Second: Tripo 60 credits (balance 1,080 to 1,020), then **failed in prepare**: glTF-Transform's `prune` printed "prune: Removed types..." to stdout, the MCP channel, and the client broke. **Fixed:** every `NodeIO` gets a quiet logger (warnings to stderr only, core `quiet.ts`), and the server sends `console.log` to stderr. The kept `original.glb` then went through the fixed server (`fab_make` from `file`): clean |
| 2, finished | Prepared in place (`scratchpad\e2e\finish.cjs`, the record marking the task ids as not kept): 70 pieces into **6 parts**: front (the display, 40 pieces, 31% of the surface), body (the sides), back, middle (the front frame), base (the back grill), details (chute, keypad column, trim); 1.8 m; back faces on 5 open parts; 54,063 triangles over three levels |
| 3 | Glow painted at 3 (the display 2%, the frame 6% of their textures). `fab_size` through the server: 1.85 m (0.99 x 0.78), then 1.8 m again, its width and depth back to the same |
| 4 | The model follows the four views on every side; the parts as listed |
| 5 | One `.mi` and its textures per part. Archive 133 files, 317 MB |

**In the game: open.** `vending_e2e` joins `vending_picture`, `vending_views`, `vending_views_clean` and `vending_clean`, to compare with B and C. Each one gets a world pin from the `edgefab-pins` test package (REDnode 0.59.0's `world.pin`).

## F1: the glow on a Desk item (without the game)

Make the Painted Lights Glow, Glow Strength and Stop the Glow, through the core and MCP's `fab_glow`. No game, no REDbridge, no credits.

**Steps.** On a copy of test 8's plain vending machine: paint at each amount (0.25, 0.5, 0.75), set strength 0.25 and 0.1, turn it off, set a strength with no glow, paint again. Read `prepared.json` and `view.glb`. Then Add to Project with each strength, and add one prop twice with its material name changed.

**Expected.** More amount lights more. A strength under 0.125 gets a note. Off removes the map and the glow; a strength with no glow says so. `view.glb` has the map, factor and strength. The project's material follows EDGEmat's rule. Adding again leaves only the new files.

### Run 1, 2026-11-05: passed

| Check | Result |
|---|---|
| Paint | 0.4 s each on a 2048² JPEG. 5.3%, 15.8% and 29.4% of the texture; the usual amount matches the prototype's 15.8% (test 8) |
| Strength, off | As expected, with the note at 0.1. `glowOff` removed `_emissive.png` |
| `view.glb` | `emissiveFactor` 1, an `emissiveTexture`, `KHR_materials_emissive_strength`, 4 images |
| In the project | Strength 1: EV 1, color 255. Strength 0.25: EV 1, color 137. Strength 3: EV 2.585, color 255 |
| Adding again | 8 archive files per prop, none left from an earlier material name (a record lists what each Add wrote, and only those files go) |
| `fab_glow` | Listed; paint, strength, off, and a plain error for a strength with none given |

**Not yet tried:** the three commands in VS Code; the glow in REDcode's 3D view; the glow in the game.

## F1 check: Tripo's model and its front

Which Tripo model F1 asks for, and which way Tripo's models face, on a prop with a front. Not a release test.

**Steps.** Scripts in a session's scratchpad, outside the repo: `run.cjs` reads the `tripo` key from the shared key store (never printed) and makes "a cyberpunk vending machine with a glowing screen on the front" three ways: (A) `v3.1-20260211` with `face_limit` 20000, (B) `P1-20260311` with `face_limit` 20000, both with `texture`, `pbr` and `auto_size`, at the same time; (C) `POST /v3/mesh/decimate` on A's task (`model` "v2.0", `face_limit` 20000, `bake` true). `views.cjs` draws each GLB from four sides (from +X, −X, +Z, −Z of glTF's axes, textured, orthographic). Then `npm run smoke` on each.

**Expected.** Three textured models at real size; the front on the same side in each; each passes the smoke test.

### Run 1, 2026-11-04: passed

| | A: v3.1, `face_limit` | B: P1 | C: A, retopology with bake |
|---|---|---|---|
| Time, credits | 127 s, 20 | 95 s, 40 | 313 s, 30 (on top of A's 20) |
| Size (`auto_size`) | 1.80 m tall, 0.82 × 0.85 m | 1.80 m, 0.81 × 1.08 m | 1.80 m, 0.81 × 0.84 m |
| Triangles, vertices | 16,791, 12,455 | 17,909, 29,512 (many UV seams) | 20,356, 20,662 |
| Front | **+X** | **+X** | **+X** |
| Looks | Clean: glowing shelves, keypad, slot; plain sides and back | Bottles on shelves, but the screen on a side, a blurred smudge baked on the back, a brown body | A's shape, but smeared texture patches on the sides from the bake |
| Smoke test | ok, 3 LODs | ok | ok |

Balance 1,520 before, 1,430 after (110 credits, which matches the three).

**What it decides for F1:** **v3.1 with `face_limit` stays the default**: the cheapest and the cleanest. P1 and retopology aren't used for now. **Text to model faces +X** as multiview does, so prepare turns every Tripo model to the game's forward. The front's side can't be told from an imported GLB, so imported models keep their facing and the modder turns them (F2's size and placement on the page).

**Also found:** a task made with one Tripo key answers 404 to another key, even on the same account (the laptop's vending machine could not be read from the PC). So a take or an edit records which key made it (a short fingerprint, never the key).

## F0 check: Tripo text to model

What Tripo returns for a prop, so F1's prepare step and EDGEmat #4 are built for it. Not a release test.

**Steps.** Two scripts, kept outside the repo (a session's scratchpad): `tripo-check.mjs` reads the `tripo` key from the shared key store through REDnode's `tools/keys/keys.mjs` and never prints it. It creates one task with `POST https://openapi.tripo3d.ai/v3/generation/text-to-model`, polls `GET /v3/tasks/<id>`, and downloads the output URLs. `glb-inspect.mjs` lists a GLB's nodes, meshes, triangles, materials and images.

1. `node tripo-check.mjs <outDir> "a rusty oil drum"` (model `v3.1-20260211`, `texture` and `pbr` on, no other options).
2. `node glb-inspect.mjs <outDir>/model_url.glb`.
3. Again with `'{"face_limit":20000,"auto_size":true}'` as a third argument.

**Expected.** A textured GLB within a few minutes, its credits shown, and a balance lower by that amount.

### Run 1, 2026-10-31: passed

| | Without options | `face_limit` 20000, `auto_size` |
|---|---|---|
| Time, credits | 133 s, 20 credits | 117 s, 20 credits (the limit costs nothing extra) |
| Download | 45.1 MB GLB, a WebP preview, the JPEG image Tripo made first from the words | 3.7 MB GLB, the same two images |
| Geometry | 1 node, 1 mesh, 1 primitive: **1,445,348 triangles**, 736,445 vertices; `POSITION`, `NORMAL`, `TEXCOORD_0`; 32-bit indices | **19,021 triangles**, 10,980 vertices |
| Size | 0.70 × 1.00 × 0.70, Y up, centered: scaled to 1 unit tall | The same mesh bounds, with a node `matrix` scaling by 0.65: `auto_size` sets real size (0.65 m tall) on the node, not in the vertices |
| Material | 1: `baseColorTexture`, `metallicRoughnessTexture`, `normalTexture`; factors 1 | The same |
| Images, all 2048 × 2048 | `Color` JPEG, `ORM` JPEG (glTF's packing: occlusion, roughness, metal), `NormalGL` PNG (green up) | The same |
| Extensions | None | None |
| Looks | A good rusty drum (preview) | As good at 19,021 triangles |

**What it decides for F1:**
- Ask Tripo for a `face_limit` (20,000 or so) rather than reducing 1.4 million triangles at home. EDGEfab's prepare step still makes the LODs and checks the 65,535 limit for imported GLBs.
- Apply the node transforms when preparing, since `auto_size` puts the real size on the node.
- The textures are the set EDGEmat #4 asks for. The normal map is OpenGL (green up), as Tripo's name for it says.

**Also found:** Tripo's v2 API shuts down on 2026-10-31. Only v3 (`openapi.tripo3d.ai`, `/v3/...`) is used. Its model names for text to model: `v3.1-20260211`, `v3.0-20250812`, `v2.5-20250123`, `P1-20260311`, `P2-20260801` (from Tripo's MIT Python SDK, `docs/API.md`). **Terms:** the owner is on Tripo's Pro plan, a paid plan, so the models are the owner's ([plan](plan.html#licenses-travel-with-the-asset), read 2026-11-01). **Still open:** the price of a task with `texture_quality` `detailed`.

## F0 check: a GLB imported over a game prop

Whether WolvenKit's importer (through REDbridge) makes a game mesh from a Tripo GLB, with LODs, over a game prop's mesh; and how game props get their collision. Not a release test. Done without the game; the in-game part is still open.

**Steps.** Scripts in a session's scratchpad, outside the repo:

1. `prep.mjs` (glTF-Transform 4.5.1, mikktspace 1.1.1, meshoptimizer 1.3.0, all MIT) on run 2's GLB (19,021 triangles): bake the node transform, put the base at height 0 and centre it, make LODs by simplifying (`submesh_00_LOD_1` full, `LOD_2` 50 %, `LOD_4` 20 %), generate MikkTSpace tangents.
2. REDbridge 0.11.0 (WolvenKit 10.0.0, game 2.5) `project.import` of the GLB into a scratch project, with `template` `base\environment\decoration\containers\barrel\drum\barrel_drum_a.mesh`. `bridge-call.mjs` runs REDbridge directly, so its log shows (the MCP tool shows only `ok`).
3. Read the new `.mesh` with `cr2w_read`; read three game props' `.ent` files and the barrel's `.mesh`.

**Expected.** A `.mesh` with three LOD submeshes at the GLB's size, standing on its base.

### Run 1, 2026-11-01: passed (without the game)

| Found | Detail |
|---|---|
| **Tangents are required** | Tripo's GLB as it comes is refused: "One or more geometry entries in GLTF do not contain Tangents data" (the MCP tool returned `ok: false` and the template copied, nothing more). The prepare step must make tangents |
| **Node transforms are ignored** | The importer reads vertex positions as they are and only turns Y up into Z up. `auto_size`'s scale on the node is lost unless the prepare step bakes it |
| **One primitive per mesh**, and the limit is **65,535 vertices per submesh** (not triangles) | Read from WolvenKit's importer. Each GLB mesh becomes one submesh; a mesh's name and its node's name should match |
| **LODs come from the names** | A mesh named with `LOD_1`, `LOD_2`, `LOD_4` or `LOD_8` (one bit per level; `LOD_1` required). Result: 3 submeshes, LOD masks 1, 2, 4 (10,980, 6,307, 3,151 vertices). The template's LOD distances are kept (0, 8, 20 m), cut or extended to the number of levels |
| **The pivot** | Tripo's model is centred. Moved so its base is at 0: bounding box Z 0 to 0.65 m, X and Y ±0.21 m |
| **The template's leftovers** | The barrel's two material entries (multilayered, `ml_barrel_drum_a_masksset` and a clean one), its two appearances and its collision stay. Every submesh uses the barrel's material, which would draw wrongly on Tripo's UVs, so Add to Project must replace the materials (EDGEmat #4) and remove the collision parameter |
| **Garment support** | On by default in WolvenKit's import arguments and not exposed by REDbridge; with no garment data it only warns. Harmless for props |
| **How game props are solid** | Three game prop entities (`sq021_barrels.ent`, `mq034_barrel.ent`, `q105_fluff_barrels.ent`) use an `entMeshComponent` and an **`entColliderComponent` with a `physicsColliderBox`** (preset "Device solid visible" or "World Dynamic", `Kinematic`). One (`q301__barrel_drum_destroyed.ent`) uses an `entPhysicalMeshComponent`, which takes its shape from the mesh's `meshMeshParamPhysics`: there, a `physicsColliderConvex` held only as cooked PhysX data (`compiledGeometryBuffer`, 692 bytes, no plain vertices) |

**What it decides for F1:** the prepare step does tangents, transforms, pivot, LOD names and the vertex limit. EDGEfab cannot cook PhysX shapes, so collision is made of shapes that need no cooking (box, capsule, sphere), fitted to the model. **Still open, in the game:** which of two ways is solid when spawned and when baked by EDGEbuilder: (A) an `entColliderComponent` with a fitted box, as the game's props do, or (B) an `entPhysicalMeshComponent` whose mesh's physics data holds a fitted box instead of the template's cooked shape (EDGEfab #2's shape). And whether the mesh looks right and switches LODs.

## F0 check: which collision is solid in the game

The two ways left open above, side by side, on F0's drum. Not a release test. Built 2026-11-04. **Settled 2026-11-09 by the vending machines instead** ([an added prop in the game](#f1-check-an-added-prop-in-the-game)): the same two components, `entPhysicalMeshComponent` with a box in the mesh and `entColliderComponent` with a box, made by Add to Project; **both are solid** (they stop V, hold V on top, stop bullets). The drums were spawned but not walked into.

**Built.** A test project `Projects\EDGEfab_Collision` (outside this repo). Its archive `tests\edgefab_collision_test.archive` (4 files) holds, under `edgefab_test\collision\`:

| | Entity | Mesh |
|---|---|---|
| **A** | `drum_a.ent`: an `entMeshComponent` and an `entColliderComponent` with a `physicsColliderBox` (half extents 0.214, 0.214, 0.325 m, raised 0.325 m), preset "Device solid visible", `Kinematic`, as `sq021_barrels.ent` has | `drum_a.mesh`: F0's imported drum with its physics data taken out |
| **B** | `drum_b.ent`: one `entPhysicalMeshComponent`, filter from the component ("Device solid visible", `Parent`), `Kinematic`, as `crate_red.ent` has | `drum_b.mesh`: the same drum, its `meshMeshParamPhysics` holding the same box instead of the template's cooked convex shape |

Both meshes keep the game barrel's material, so the drums may draw wrongly: this test is about collision and LODs only. Made from WolvenKit JSON with REDbridge's `cr2w.fromJson`, then `project.pack`.

**Steps** (Test timer: Start, then Mark after each step).

1. Copy the archive into the game's `archive\pc\mod` (or add it with EDGEdeck), start the game and load a save outdoors.
2. Spawn A and B two metres apart in front of V (REDnode `world.spawn` with each `.ent`, from Claude Code).
3. Walk into each, then jump onto each.
4. Shoot each.
5. Walk 25 m away, watching each drum's detail (LODs at 0, 8 and 20 m).
6. Later, in EDGEbuilder: place each in a scene and bake it, then walk into each again.

**Expected.** Each drum stands on the ground at its size. One or both stop V; the one that does is F1's collision (EDGEfab #2 asks for B). Its detail drops as V walks away.

## F5a check: a game animation through REDbridge

What REDbridge does with a game `.anims` today, before asking it for the rest ([REDbridge #14](https://github.com/Edgemodders/REDbridge/issues/14)). Not a release test. Without the game.

**Steps.**

1. Extract `base\animations\quest\main_quests\prologue\q001\q001_00c_rescuing_girl\anim\synced\synced__q001_00c__trauma_pack.anims` into a scratch project's `source\archive` (`archive_extract`).
2. `project.export` it to `source\raw`.
3. Read the GLB's JSON: nodes, skins, animations and their lengths.
4. `project.import` the GLB back.

**Expected.** Step 2 writes `<name>.anims.glb` with the rig and every clip. Step 4 writes the `.anims` again.

### Run 1, 2026-11-04: export passed, import refused

Bridge 0.11.0 through the `redcode` MCP server, game 2.5.

| Step | Result |
|---|---|
| 2. Export | `synced__q001_00c__trauma_pack.anims.glb`, 43 KB: 6 nodes (`Armature`, `Root`, `base`, `Trajectory`, `open`, `handle`), 1 skin, no mesh |
| 3. Clips | `synced__q001_00c_trauma_arrives_med_2__trauma_pack` 7.83 s and `synced__q001_00c_trauma_leaves__trauma_pack` 27.33 s, 10 channels each (translation, rotation), the lengths EDGEquest found. Each has WolvenKit's `wkit.cp2077.gltf.anims` v5 extras: `animationType` Normal, `rootMotionType`, `animEvents`, track keys |
| 4. Import | Refused: "There is no mesh at ... `.anims.mesh` to import over". REDbridge takes every GLB as a mesh; WolvenKit's `ImportAnims` is not reached. Asked in REDbridge #14 |

`project.export` needs the file as a full path on disk (a game path under `archiveDir` gave "File not found").
