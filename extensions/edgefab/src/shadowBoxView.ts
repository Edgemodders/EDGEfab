// View in the Shadow Box: an object in the running game's black room, drawn by the game (docs/shadow-box.md). What the
// game can already load goes in as it is: a game mesh, a prop or mesh in the project once it is packed, a game prop or a
// game car's look on the Desk. A made prop on the Desk isn't in the game's files yet: that is SB2's, with a pack of its
// own. The box is shared by every EDGE tool, through packages/shadow-box/client.

import * as path from "node:path";
import * as vscode from "vscode";
import { showInShadowBox, type BoxObject } from "../../../packages/shadow-box/client/shadowBox";
import { findLook, plainLook } from "./core";
import { entryOf } from "./deskView";
import { gameMeshOf } from "./gameAssetsView";
import { projectMeshOf, projectPropOf } from "./projectView";

interface Pick {
  object: BoxObject;
  /** From the project: in the game only once it is packed. */
  packed?: boolean;
}

/** What a row of EDGEfab's views is in the game, or why it can't go in the box yet. */
export function boxObjectOf(item: unknown): Pick | string | undefined {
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
  const from = (entry.from as { game?: { mesh?: string } } | undefined)?.game?.mesh;
  if (from) {
    const s = entry.prepared?.size;
    return { object: { mesh: from, title: entry.title, ...(s ? { size: { height: s.height, width: Math.max(s.width, s.depth) } } : {}) } };
  }
  return `${entry.title} isn't in the game's files yet. Add it to a project and pack it, then use View in the Shadow Box on its row in the Project view.`;
}

export async function viewInShadowBox(item: unknown, log: (line: string) => void, packAndPlay: () => (() => Promise<unknown>) | undefined): Promise<void> {
  const pick = boxObjectOf(item);
  if (!pick) return;
  if (typeof pick === "string") return void vscode.window.showInformationMessage(`EDGEfab: ${pick}`);
  const r = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: `EDGEfab: ${pick.object.title} into the Shadow Box. The first time, the game asks you to allow EDGEfab (F10)` },
    () => showInShadowBox("EDGEfab", pick.object),
  );
  if (r.ok) {
    vscode.window.setStatusBarMessage("EDGEfab: in the Shadow Box. In the game, press F10 and drag to turn it; Esc leaves.", 10000);
    return;
  }
  log(`Shadow Box: ${r.why}: ${r.say}`);
  // A project's file the game doesn't know yet: it was never packed, or the pack isn't in the game.
  const pack = pick.packed && r.why === "failed" ? packAndPlay() : undefined;
  const go = await vscode.window.showWarningMessage(`EDGEfab: ${r.say}`, ...(pack ? ["Pack and Play"] : []));
  if (go && pack) await pack();
}
