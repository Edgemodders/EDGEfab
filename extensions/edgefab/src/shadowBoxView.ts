// View in Shadow Box: an object in the running game's black room, drawn by the game (docs/shadow-box.md). What the
// game can already load goes in as it is: a game mesh, a prop or mesh in the project once it is packed, a game prop or a
// game car's look on the Desk. A made prop, or a weathered look of any prop, is packed first as a preview of EDGEfab's
// own (core/boxPreview.ts), with no project needed. The box is shared by every EDGE tool, through
// packages/shadow-box/client.

import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { callShadowBox, gameIsThere, NoGame, shadowBoxState, showInShadowBox, type BoxObject } from "../../../packages/shadow-box/client/shadowBox";
import { boxKey, findLook, gameFolder, installShadowBox, NoGameFolder, packPreview, shadowBoxPlace, plainLook, previewLooks, readPartMaterials, type LayerPartCall } from "./core";
import { entryOf } from "./deskView";
import { gameMeshOf } from "./gameAssetsView";
import { projectMeshOf, projectPropOf } from "./projectView";

interface Pick {
  /** What the game can load already. */
  object?: BoxObject;
  /** From the project: in the game only once it is packed. */
  packed?: boolean;
  /** A Desk item EDGEfab can pack as a preview, the looks it has, and whether its parts have game materials (GM1). */
  item?: { folder: string; title: string; looks: string[]; game: boolean };
}

export interface BoxHooks {
  log: (line: string) => void;
  packAndPlay: () => (() => Promise<unknown>) | undefined;
  withBridge: <T>(title: string, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>) => Promise<T>;
  layerPartFor: (projectDir: string) => Promise<LayerPartCall | undefined>;
}

/** What a row of EDGEfab's views is in the game, or why it can't go in the box yet. */
function pickOf(item: unknown): Pick | string | undefined {
  const base = (m: string) => path.win32.basename(m).replace(/\.\w+$/, "");
  const game = gameMeshOf(item);
  if (game) return { object: { mesh: game, title: base(game) } };
  const mesh = projectMeshOf(item);
  if (mesh) return { object: { mesh: mesh.mesh, title: base(mesh.mesh) }, packed: true };
  const prop = projectPropOf(item);
  if (prop) return { object: { entity: prop.entity, title: prop.name }, packed: true };
  const entry = entryOf(item);
  if (!entry) return undefined;
  const car = entry.vehicle;
  if (car) {
    const look = findLook(car, car.shown);
    if (look?.made) return `${look.made.title} is a look of your own: add it to a project (Change Look...) and pack it, then spawn its car. Pick one of the game's looks to see it in the Shadow Box now.`;
    return { object: { ...(car.record ? { record: car.record } : { entity: car.ent }), appearance: car.shown, title: look ? `${car.title}, ${plainLook(look)}` : car.title, key: car.ent } };
  }
  if (!entry.prepared) return `${entry.title} has no model yet: make one first.`;
  const from = (entry.madeFrom as { game?: { mesh?: string; file?: string } } | undefined)?.game;
  const s = entry.prepared.size;
  return {
    // The game's own prop needs no preview to be seen as the game has it; a project's copy of it does.
    ...(from?.mesh && !from.file ? { object: { mesh: from.mesh, title: entry.title, size: { height: s.height, width: Math.max(s.width, s.depth) }, ...(entry.id ? { key: boxKey(entry.id) } : {}) } } : {}),
    item: { folder: entry.folder, title: entry.title, looks: previewLooks(entry.folder), game: Object.keys(readPartMaterials(path.join(entry.folder, "source", "raw", entry.name)).parts).length > 0 },
  };
}

/** Offers to put the box in the game, or EDGEfab's own older one up to date. True: it is there now. */
async function offerBox(hooks: BoxHooks, game: string | undefined, older?: string): Promise<boolean> {
  const at = shadowBoxPlace(game), button = older ? "Update" : "Install";
  const go = await vscode.window.showInformationMessage(
    older ? `Update the Shadow Box in the game from ${older} to ${at.brings}?` : "The Shadow Box isn't in your game yet. Install it?",
    {
      modal: true,
      detail: older
        ? "EDGEfab installed it, and brings a newer one. Takes a few seconds."
        : `It is a small REDnode package: a black room in the running game where an object stands by itself under one lamp. EDGEfab makes its files on this PC, in a few seconds, and puts them in\n${at.dir}\n\nNothing of the game's is changed. Delete that folder to take it out.`,
    },
    button,
  );
  if (go !== button) return false;
  const done = await hooks.withBridge(`EDGEfab: ${older ? "updating" : "installing"} the Shadow Box`, (call, step) => installShadowBox({ game, call, log: step }));
  hooks.log(`Shadow Box ${done.version} ${done.updated ? "updated" : "installed"}: ${done.dir}`);
  return true;
}

/** REDnode watches its apps folder and starts a new package by itself: waits for it to answer. */
async function boxAnswers(): ReturnType<typeof shadowBoxState> {
  for (let i = 0; ; i++) {
    const now = await shadowBoxState("EDGEfab");
    if (now.ok || now.why !== "noBox" || i >= 15) return now;
    await new Promise((done) => setTimeout(done, 2000));
  }
}

/**
 * What to tell the player: a box that takes the mouse itself (0.1.6 on REDnode 0.102.0) needs no F10; an older one
 * needs F10 once (a second press closes it).
 */
function howToTurn(r: { mouse?: boolean; takes?: boolean; note?: string }, what: "it" | "them"): string {
  if (r.mouse || r.takes) return `In the game, drag to turn ${what}; Esc leaves.`;
  // The box says why it couldn't take the mouse (such as no Solo permission), with what to do.
  if (r.note && /couldn't take the mouse/.test(r.note)) return r.note;
  return `In the game, press F10 once for the mouse, then drag to turn ${what}. Esc leaves.`;
}

/**
 * A box that opened can close itself a moment later: the game's menu came up, V died, a save was loaded. Its panel is
 * gone by then, so what it wrote down is said here (EDGEweb's run, 2026-12-29: a try during a fight showed nothing).
 */
async function stayedOpen(title: string, log: (line: string) => void): Promise<void> {
  log(`Shadow Box: ${title} is in it`);
  await new Promise((done) => setTimeout(done, 5000));
  const now = await shadowBoxState("EDGEfab");
  if (now.ok && (now.result.open || !now.result.note)) return; // still there, or closed by the player
  const why = now.ok ? now.result.note : now.say;
  log(`Shadow Box: closed again: ${why}`);
  void vscode.window.showWarningMessage(`EDGEfab: the Shadow Box didn't stay open. ${why} View it again when the game is quiet: it's quick now.`);
}

export async function viewInShadowBox(item: unknown, hooks: BoxHooks): Promise<void> {
  const pick = pickOf(item);
  if (!pick) return;
  if (typeof pick === "string") return void vscode.window.showInformationMessage(`EDGEfab: ${pick}`);
  const refuse = (say: string) => void vscode.window.showWarningMessage(`EDGEfab: ${say}`);
  // Asked before anything else: packing a preview can take minutes, for nothing without a game.
  const game = await gameFolder(), box = shadowBoxPlace(game);
  try {
    if (box.older && !(await offerBox(hooks, game, box.version))) hooks.log(`Shadow Box ${box.version} kept`);
    else if (!gameIsThere() && box.state === "missing") {
      if (await offerBox(hooks, game)) void vscode.window.showInformationMessage("EDGEfab: the Shadow Box is in your game. Start the game, load a save and view it again. The first time, the game asks you to allow it (F10).");
      return;
    }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    hooks.log(`Shadow Box: ${why}`);
    return refuse(why);
  }
  if (!gameIsThere()) return refuse(NoGame);

  let look: string | undefined;
  let compare = false;
  if (pick.item?.looks.length || pick.item?.game) {
    const how = await vscode.window.showQuickPick(
      [
        { label: "As it is", look: undefined as string | undefined },
        ...(pick.item.game ? [{ label: "With and without its game materials", description: "side by side (the first time takes longer)", look: undefined as string | undefined, compare: true }] : []),
        ...pick.item.looks.map((l) => ({ label: l, description: "a look of yours", look: l as string | undefined })),
      ],
      { title: `EDGEfab: ${pick.item.title} in the Shadow Box`, placeHolder: "Which look?" },
    );
    if (!how) return;
    look = how.look;
    compare = "compare" in how && !!how.compare;
  }
  try {
    let ready = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "EDGEfab: asking the game. The first time, allow EDGEfab there (F10)" },
      () => shadowBoxState("EDGEfab"),
    );
    if (!ready.ok && ready.why === "noBox" && box.state === "missing") {
      if (!(await offerBox(hooks, game))) return;
      ready = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEfab: waiting for the game to start the Shadow Box. Allow what it asks there (F10)" }, boxAnswers);
    }
    if (!ready.ok && ready.why === "noBox" && box.state === "noGame") {
      hooks.log("Shadow Box: not in the game, and no game folder is known to install it in");
      if ((await vscode.window.showWarningMessage(`EDGEfab: ${NoGameFolder}`, "Open Settings")) === "Open Settings") await vscode.commands.executeCommand("workbench.action.openSettings", "redcode.gamePath");
      return;
    }
    if (!ready.ok) {
      hooks.log(`Shadow Box: ${ready.why}: ${ready.say}`);
      return refuse(ready.say);
    }
    let object = look || compare ? undefined : pick.object;
    let files: string[] | undefined;
    const notes: string[] = [];
    if (!object) {
      const preview = await hooks.withBridge(`EDGEfab: ${pick.item!.title} for the Shadow Box (the first time takes a few minutes)`, (call, step) =>
        packPreview({ item: pick.item!.folder, look, compare, call, layerPartFor: (p) => hooks.layerPartFor(p.dir), log: step }),
      );
      if (preview.asMade) {
        // GM2: side by side, a little apart; the panel names each.
        const apart = preview.size.width / 2 + 0.25;
        const two = await callShadowBox("EDGEfab", "show", [
          { entity: preview.entity, title: preview.title, size: preview.size, at: { x: apart }, key: preview.entity },
          { entity: preview.asMade.entity, title: preview.asMade.title, size: preview.size, at: { x: -apart }, key: preview.asMade.entity },
        ], { files: [preview.archive], title: `${pick.item!.title}: with game materials, and as made` });
        if (two.ok) {
          const r = two.result as { mouse?: boolean; takes?: boolean; note?: string };
          void vscode.window.showInformationMessage(`EDGEfab: ${pick.item!.title} is in the Shadow Box with its game materials beside it as made. ${howToTurn(r, "them")}`);
          void stayedOpen(pick.item!.title, hooks.log);
        } else {
          hooks.log(`Shadow Box: ${two.why}: ${two.say}`);
          refuse(two.say);
        }
        return;
      }
      object = { entity: preview.entity, title: preview.title, size: preview.size, key: preview.key };
      files = [preview.archive];
      notes.push(...preview.notes);
    }
    const r = await showInShadowBox("EDGEfab", object, { files });
    if (r.ok) {
      void vscode.window.showInformationMessage([`EDGEfab: ${object.title} is in the Shadow Box. ${howToTurn(r.result, "it")}`, ...notes].join(" "));
      void stayedOpen(object.title ?? "It", hooks.log);
      return;
    }
    hooks.log(`Shadow Box: ${r.why}: ${r.say}`);
    // A project's file the game doesn't know yet: it was never packed, or the pack isn't in the game.
    const pack = pick.packed && r.why === "failed" ? hooks.packAndPlay() : undefined;
    const go = await vscode.window.showWarningMessage(`EDGEfab: ${r.say}`, ...(pack ? ["Pack and Play"] : []));
    if (go && pack) await pack();
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    hooks.log(`Shadow Box: ${why}`);
    refuse(why);
  }
}
