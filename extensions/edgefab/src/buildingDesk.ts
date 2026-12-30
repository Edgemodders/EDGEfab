// Make a Building... and Change Building... (FSb, plan.md "Buildings"): a building's outside from words, put together
// from one of the game's building kits, onto the Desk and into REDcode's 3D view; changed by words, a piece at a time
// from a right-click in the view, and the last change undone.

import * as vscode from "vscode";
import {
  buildingName, changeBuilding, describePlan, findStyle, KitStyles, makeBuilding, readBuilding, readKit, slotWords, styleFor, swapsFor, undoBuilding,
  type BuildingResult, type PlanFields,
} from "./core";
import type { KitHooks } from "./buildingKits";

export interface BuildingHooks extends KitHooks {
  version: string;
  refresh(): void;
  /** Closes the item's 3D view before its file is replaced. */
  release(folder: string): Promise<boolean>;
}

const plainLook = (name: string) => (name === "default" ? "The usual look" : name.replace(/_/g, " "));

export async function makeBuildingDesk(hooks: BuildingHooks): Promise<void> {
  try {
    const words = await vscode.window.showInputBox({
      title: "Make a building",
      prompt: "Say what it is: how many storeys, the part of the city, shops, balconies, its size in metres",
      placeHolder: "a four-storey Kabuki corner block with a shop on the ground floor",
      ignoreFocusOut: true,
    });
    if (!words?.trim()) return;
    let plan: PlanFields | undefined;
    if (!styleFor(words)) {
      const pick = await vscode.window.showQuickPick(
        KitStyles.map((s) => ({ label: s.title, description: s.words, s })),
        { title: "Which style?", placeHolder: "Your words name none: pick the building style to make it from", matchOnDescription: true, ignoreFocusOut: true },
      );
      if (!pick) return;
      plan = { kit: pick.s.id };
    }
    const r = await hooks.withBridge("EDGEfab: making the building", (call, step) => makeBuilding({ words, plan, call, version: hooks.version, log: step }));
    await show(hooks, r, `EDGEfab put ${r.title} on the Desk: ${r.said.join(", ")}.`);
  } catch (e) {
    await hooks.failed("Make a Building", e);
  }
}

async function show(hooks: BuildingHooks, r: BuildingResult, said: string): Promise<void> {
  hooks.log(`${r.title}: ${describePlan(r.building.plan)}; ${r.drawn} pieces (${r.folder})`);
  for (const n of r.notes) hooks.log(`  Note: ${n}`);
  hooks.refresh();
  await hooks.open(r.view, r.title);
  const notes = r.building.notes.length ? ` ${r.building.notes.join(" ")}` : "";
  const next = await vscode.window.showInformationMessage(`${said}${notes}`, "Change...", "Another Version", ...(r.building.before ? ["Undo"] : []));
  if (next === "Change...") await changeBuildingDesk(hooks, r.folder);
  if (next === "Another Version") await change(hooks, r.folder, { words: "another version" });
  if (next === "Undo") await undoBuildingDesk(hooks, r.folder);
}

async function change(hooks: BuildingHooks, folder: string, by: { words?: string; plan?: PlanFields }): Promise<void> {
  try {
    const r = await hooks.withBridge(`EDGEfab: changing ${buildingName(folder)}`, async (call, step) => changeBuilding({ folder, ...by, call, log: step, ready: () => hooks.release(folder) }));
    await show(hooks, r, `EDGEfab changed ${r.title}: ${r.said.join(", ")}.`);
  } catch (e) {
    await hooks.failed("Change Building", e);
  }
}

export async function undoBuildingDesk(hooks: BuildingHooks, folder: string): Promise<void> {
  try {
    const r = await hooks.withBridge(`EDGEfab: putting ${buildingName(folder)} back`, (call, step) => undoBuilding({ folder, call, log: step, ready: () => hooks.release(folder) }));
    await show(hooks, r, `EDGEfab put ${r.title} back: ${describePlan(r.building.plan)}.`);
  } catch (e) {
    await hooks.failed("Undo Building Change", e);
  }
}

export async function changeBuildingDesk(hooks: BuildingHooks, folder: string): Promise<void> {
  try {
    const b = readBuilding(folder);
    const pick = await vscode.window.showQuickPick(
      [
        { label: "$(edit) In Words...", description: "two more floors, wider, many balconies, a plain back", id: "words" },
        { label: "$(sync) Another Version", description: "the same plan with other pieces of its style", id: "version" },
        { label: "$(symbol-color) Another Look...", description: plainLook(b.plan.look).toLowerCase(), id: "look" },
        { label: "$(home) Another Style...", description: findStyle(b.plan.kit)?.title, id: "style" },
        ...(b.before ? [{ label: "$(discard) Undo the Last Change", description: `back to ${describePlan(b.before.plan)}`, id: "undo" }] : []),
      ],
      { title: `Change ${buildingName(folder)}: ${describePlan(b.plan)}`, placeHolder: "What to change; one piece: right-click it in the 3D view", ignoreFocusOut: true },
    );
    if (pick?.id === "words") {
      const words = await vscode.window.showInputBox({ title: "Change the building", prompt: "Say what to change; the rest stays", placeHolder: "two more floors and shops along the street", ignoreFocusOut: true });
      if (words?.trim()) await change(hooks, folder, { words });
    }
    if (pick?.id === "version") await change(hooks, folder, { words: "another version" });
    if (pick?.id === "undo") await undoBuildingDesk(hooks, folder);
    if (pick?.id === "style") {
      const s = await vscode.window.showQuickPick(KitStyles.filter((x) => x.id !== b.plan.kit).map((x) => ({ label: x.title, description: x.words, x })), { title: "Another style", placeHolder: "The same building from another style's pieces", matchOnDescription: true, ignoreFocusOut: true });
      if (s) await change(hooks, folder, { plan: { kit: s.x.id } });
    }
    if (pick?.id === "look") {
      const kit = await hooks.withBridge("EDGEfab: reading its looks", (call, step) => readKit(call, b.plan.kit, { log: step }));
      const l = await vscode.window.showQuickPick(
        kit.looks.filter((x) => x.pieces > 2 && x.name !== b.plan.look).map((x) => ({ label: plainLook(x.name), description: `${x.pieces} pieces${x.used ? ", seen in the city" : ""}`, name: x.name })),
        { title: `${kit.title}: its looks`, placeHolder: "Pick a look; a piece without it keeps its usual one", ignoreFocusOut: true },
      );
      if (l) await change(hooks, folder, { plan: { look: l.name } });
    }
  } catch (e) {
    await hooks.failed("Change Building", e);
  }
}

/** Swap This Piece... on a piece right-clicked in the 3D view: `name` is its row's name there. */
export async function swapPieceDesk(hooks: BuildingHooks, folder: string, name: string): Promise<void> {
  try {
    const b = readBuilding(folder);
    const part = b.parts.find((p) => p.name === name);
    const kit = await hooks.withBridge("EDGEfab: finding pieces that fit", (call, step) => readKit(call, b.plan.kit, { log: step }));
    const choices = part ? swapsFor(kit, b, part.slot) : [];
    if (!part || !choices.length) {
      void vscode.window.showInformationMessage("EDGEfab swaps a building's walls, windows, doors and corners. The roof and its edge change with the building: Change Building...");
      return;
    }
    if (choices.length < 2) {
      void vscode.window.showInformationMessage(`EDGEfab: ${kit.title} has no other piece as wide and as high as this one.`);
      return;
    }
    const pick = await vscode.window.showQuickPick(
      choices.map((c) => ({ label: c.piece.name.replace(/_/g, " "), description: [c.now ? "here now" : "", c.piece.kind, c.piece.broken ? "broken" : "", c.piece.used ? "seen in the city" : ""].filter(Boolean).join(", "), c })),
      { title: `Swap the piece at ${slotWords(part.slot)}`, placeHolder: "Pieces of its style that fit there", matchOnDescription: true, ignoreFocusOut: true },
    );
    if (pick && !pick.c.now) await change(hooks, folder, { plan: { swaps: { [part.slot]: pick.c.piece.name } } });
  } catch (e) {
    await hooks.failed("Swap This Piece", e);
  }
}
