---
title: The Shadow Box
---

# The Shadow Box, for every EDGE tool

**Status: built 2026-12-16, checked without the game (50 checks); not yet seen in the game.** The plan and why it exists: [the build plan](plan.html#the-shadow-box-the-owner-2026-12-15-what-fme-becomes). The test: [SB1](testing.html#sb1-the-shadow-box).

The Shadow Box is a black room in the running game with one lamp, where an object stands by itself, drawn by the game, with the game's time stopped. The player turns it with the mouse and comes as close as 5 cm. V stays where V is. Since 0.1.7 the room stands over V at 1,500 m, above every building, so it works wherever V is, indoors too; the box's own camera goes up there and comes back to V on close, as EDGEbuilder's editor camera does (the owner's idea, 2026-12-21; until 0.1.6 it stood 40 m above V, which indoors put it among a building's floors).

It is **one REDnode package, `shadow-box`, that any tool can use**. A tool names an object the game can spawn; the box does the rest (the room, the lamp, the camera, the mouse, the panel, and giving the game back).

## Which way in

| You are | Use | What it takes |
|---|---|---|
| A VS Code extension, or any program on the PC | `packages/shadow-box/client/shadowBox.ts`, one file copied unchanged from EDGEfab | Node, nothing else |
| A REDnode package (EDGEbuilder, EDGEdirector, EDGEfx) | `service.connect('shadow-box')`, or `use('shadow-box')` by its role | `"requires": { "shadow-box": ">=0.1" }` if you can't do without it |
| An assistant | REDnode's MCP server: `shadow_box__show` and the others | Nothing: the tools are listed while the box is installed |

```ts
// In a VS Code extension.
import { showInShadowBox } from "./shadowBox";

const r = await showInShadowBox("EDGEmat", { mesh: "base\\...\\crate.mesh", appearance: "blue", title: "Crate, blue" });
if (!r.ok) vscode.window.showWarningMessage(`EDGEmat: ${r.say}`);
```

```js
// In a REDnode package.
import { service } from 'rednode';

const box = await service.connect('shadow-box');
await box.show([{ record: 'Character.Panam', title: 'Panam' }], { time: 'running' });
box.$on('closed', () => console.log('the player is done'));
```

## An object

Exactly one of `record`, `entity` and `mesh`; the rest is optional.

| Field | Meaning |
|---|---|
| `record` | A TweakDB record, such as `Vehicle.v_sport2_quadra_type66_player` |
| `entity` | An `.ent`'s game path |
| `mesh` | A `.mesh`'s game path |
| `appearance` | Its look |
| `title` | Its name on the panel |
| `key` | Its name for `remove` and for showing it again. Left out, its file is its key |
| `at` | `{ x, y, z }`, metres from the middle of the floor |
| `yaw` | Degrees |
| `size` | `{ height, width }` in metres, when the tool knows it, so the view stands at the right distance |

## What it can do

| Function | Does |
|---|---|
| `show(objects, options)` | Shows them in place of what was there, opening the box if it is closed |
| `add(objects, options)` | Puts them beside what is there, to compare. Give each an `at`. The view steps back to see them all, unless `options.keepView` (0.1.9, for `show` too) |
| `remove(key)` | Takes one out |
| `turn({ to, by })`, `look({ around, above, distance, height, right, object, reset })`, `light({ around, above, distance, brightness, color, beam })` | What the mouse does, for a tool or an assistant. Since 0.1.9 (EDGEmat's ask, for measuring materials): `above` up to 90, straight down, for the view and the lamp; `look({ object: key })` aims at one object from near enough to see it whole (`''` back to the floor's middle); `beam` the lamp's spread in degrees (20 to 170, 75 at first). Since 0.1.13 the lamp's `brightness` follows its distance until one is set (360 for a small prop, 4000 for a car, about 19,000 for a truck or an AV since 0.1.17, when `distance` also goes up to 12); `state().light.auto` says whether nobody has set it. Each opening starts with the lamp as at first. To compare pictures, set `brightness` yourself. To compare materials side by side: `light({ above: 90, distance: 6, beam: 150 })`, `look({ above: 90 })`, `add(..., { keepView: true })`. The exposure stays steady in the box (SB1 step 8, 2026-12-17) |
| `time('stopped' \| 'running')` | Running lets an animation or an effect play. An object's own simple motion (`gameTransformAnimatorComponent`, such as EDGEfab's Add Motion) plays with time stopped too (seen 2026-12-29) |
| `state()` | What is in it, who showed it, the view, the lamp, the time, `mouse`: whether the player has the mouse there, and `takes`: whether the box took the mouse itself, or will once the game is in front (0.1.6 on REDnode 0.102.0) |
| `close()` | Gives the game back |
| `open(options)`, `stage()` | For a package that spawns its own objects, such as a person playing a clip: an empty box, and where the middle of its floor is. It takes its own objects out when `closed` comes |
| Events `opened`, `changed`, `closed` | What `state()` answers, sent to every package that connected |

**Options** of `show`, `add` and `open`: `title` (a line for the panel), `files` and `time`.

## Something the game hasn't got yet

The game can only spawn what is in an archive it has loaded. A tool that has just made or changed something packs it and gives the archive's full path in `files`: the box swaps it into the running game first, then shows the object. The archive stays installed in `archive\pc\mod`, so use one name per tool for previews (such as `edgemat_preview.archive`) and pack over it each time.

Showing the same object again keeps the view where the player left it. That makes a before and an after comparable: change the paint, pack, `show` again, and only the paint differs.

## Good manners

- **Last one wins.** A tool's `show` replaces what another tool put there; the panel says whose it is. Use `add` to sit beside it.
- **Ask when the modder asks.** Open the box from a button, not by itself.
- **Say `r.say`.** The client's refusals are in plain words for the modder: the game isn't running, no save is loaded, the box isn't installed, the player said no.
- **The first call from each tool on the PC waits for the player's Allow** in the game (REDnode's Editor request window, F10). It lasts until the game restarts.
- **Say F10 only when `mouse` and `takes` are both false.** Since 0.1.6, on REDnode 0.102.0 or later, the box takes the mouse itself as it opens (REDnode's `ui.takeMouse`): only its window shows, the player drags at once, and Esc closes the box without reaching the game's menu. On an older REDnode the box comes up while the game still has the mouse, and its panel is hidden: `show` answers both false then, so tell the modder to press F10 once, and that a second press closes the box.
- **A call takes at most 30 seconds** from the PC. Pack first, then call.

## What ends it

Esc, F10, Close on the panel, the game's menu, a save loading, or any tool's `close()`. The view, the time, the HUD and the sound come back as they were. While it is open the world is quiet: the game's effects, dialogue and radio volumes are set to 0 (music stays) and given back on close. If the game or REDnode stops while it is open, the next start gives them back.

## Changing it

The package and the client live in EDGEfab (`packages/shadow-box`), and a need goes there as an issue labelled `request`. Functions and fields are only added; one that has to change gets a new name, so a tool built today keeps working.

## Not settled

| Question | State |
|---|---|
| Is the room dark by day, and is the exposure the same at noon and at night | **Settled 2026-12-17** (SB1 in the game): pitch black with the lamp at 0, the brightness steady, a car the same at noon and at midnight (by eye). **Not so for shiny paint and glass, found 2026-12-31** (EDGEweb): at noon the Type-66's roof, hood and windows glow white even with the lamp at 0; at night they are right. The black shell stops the sun, not the reflection of the sky over the city. **Settled in 0.1.17, seen in the game 2026-12-31** (EDGEweb): the room has a dark reflection probe of its own, as the game's rooms have, and it works from an entity, though the game only places them in its sectors. Left: a few burnt glints on a car's paint at noon, by their look the sun's own shine. If those ever matter, EDGEspace's darkness spike (2026-12-18) found a sector-free fallback worth trying first: the game's own `24h_cyberspace_v002.envparam`, whose 600 m far plane leaves no sky, through an environment area (notifier priority in the game's range, about 6 or 7) |
| Is the lamp too bright for small objects | **Yes, mended in 0.1.13 and 0.1.14.** EDGEfactory's 1.2 m prop came out near white, and so did the game's own drum at the fixed 4000 lm (EDGEweb, 2026-12-31, the two side by side, the lamp at 2.6 m: right at about 500, a pale part at 250). The brightness now follows the lamp's distance until someone sets one: 360 lm at 2.2 m (the drum, right in the game with 0.1.13) up to 4000 at 6 m (a car, as it had before; the distance squared alone gave it 2700 in 0.1.13, too dark at the wheels and front). The curve between them is EDGEfab's own. **Passed in the game with 0.1.14** (EDGEweb, 2026-12-31): the car's wheels and front readable, nothing burnt out; 5500 no better. Its flat white windows don't follow the lamp, so they aren't its doing |
| Does a car stand on the floor | **Yes, since 0.1.15, seen in the game** (EDGEweb, 2026-12-31: cars, a truck and a bike on their tyres, an AV lying right). A vehicle's own middle is at the height of its wheel hubs (its rig: cars, trucks and bikes), so it stood half a wheel deep in the floor, and time running didn't lift it (EDGEweb, 2026-12-31). A vehicle shown by its `record` is now raised by its tyre's radius (`vehWheelDimensionsSetup`) less 3 cm: 0.37, 0.36 and 0.65 m for the Type-66, the Colby pickup and the Behemoth, where 0.36, 0.36 and 0.65 were measured. `at.z` counts on top. AVs have no wheels and aren't raised; a car shown by its `.ent` isn't either, since only the record says its size |
| Does a car turn | **Yes, since 0.1.16, seen in the game** (EDGEweb, 2026-12-31: a car, a truck and a bike, time stopped and running). Up to 0.1.15 never: the game's physics holds a wheeled vehicle where it stands. `turn()` now moves nothing in the box: the view and the lamp go round it the other way, which looks the same in a black room. So what another package put there with its own spawn turns in the picture too, and `stage().yaw` is always 0 |
| Does a truck or an AV fit in the picture | **Yes, since 0.1.16, seen in the game** (EDGEweb, 2026-12-31: the Behemoth and the Surveyor whole at 14.6 m). The room is 32 m wide and 12 m tall, the view goes back to 15.7 m, and an AV or a vehicle with tyres over half a metre is taken as 9 m long when no `size` is given. **Their far end was dark** with the lamp at 6 m: since 0.1.17 it stands at 11.5 m for them, at about 19,000 lm (seen in the game the same day: the truck lit from end to end, the AV but for the tip of its nose). A motorcycle, known by `bike` in its record, is taken as 2.3 m, so it fills the picture |
| Does everything spawned show while time is stopped | **Settled 2026-12-17:** a car, the drum and a person added beside them with time stopped, all shown |
| Taking the mouse by itself when opened from a desktop tool | Done in 0.1.6 with REDnode 0.102.0's `ui.takeMouse` ([REDnode #73](https://github.com/Edgemodders/REDnode/issues/73)). On an older REDnode the player presses F10 once |
| How players get it | **EDGEfab offers to install it when it is first needed** (settled and built 2027-01-01, not yet seen in the game): View in Shadow Box asks, and `fab_shadowbox` `install` does it for an assistant. The room's archive is made on the player's PC in about 3 seconds, so no game-made file is shipped. `edgefab-install.json` in the folder marks EDGEfab's own install, which it updates; one from EDGEdeck or by hand is left alone. Another tool can point to EDGEfab for it, or use `installShadowBox` from `@edgemodders/edgefab-core` once that is released |
| A picture from the box for a tool or a chat | Not yet: an assistant uses REDnode's `game_image` |
