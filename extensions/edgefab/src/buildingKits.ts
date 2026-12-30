// Building Kits... (FSa, plan.md "Buildings"): the game's building styles, each one's pieces read and laid out side by
// side in REDcode's 3D view, in any look they have or one kind at a time.

import * as vscode from "vscode";
import { describeKit, drawKit, findPieces, keptKit, KitStyles, PieceKinds, readKit, type Kit, type PieceKind } from "./core";
import type { BridgeCall } from "@edgemodders/edgemat-core";

export interface KitHooks {
  withBridge<T>(title: string, run: (call: BridgeCall, step: (line: string) => void) => Promise<T>): Promise<T>;
  /** A model in REDcode's 3D view, its tab under this title. */
  open(glb: string, title: string): Promise<void>;
  log(line: string): void;
  failed(what: string, e: unknown): Promise<void>;
}

const plainLook = (name: string) => (name === "default" ? "the usual look" : name.replace(/_/g, " "));

export async function browseKits(hooks: KitHooks): Promise<void> {
  const pick = await vscode.window.showQuickPick(
    KitStyles.map((s) => {
      const kept = keptKit(s.id);
      return { label: s.title, description: s.words, detail: kept ? describeKit(kept) : undefined, s };
    }),
    { title: "The game's building kits", placeHolder: "Pick a style to see its pieces side by side", matchOnDescription: true, matchOnDetail: true },
  );
  if (pick) await showKit(hooks, pick.s.id);
}

async function showKit(hooks: KitHooks, id: string, look?: string, kinds?: PieceKind[]): Promise<void> {
  try {
    const title = KitStyles.find((s) => s.id === id)!.title;
    const { kit, sheet } = await hooks.withBridge(`EDGEfab: laying out ${title}`, async (call, step) => {
      const kit = await readKit(call, id, { log: step });
      return { kit, sheet: await drawKit(call, kit, { look, kinds, log: step }) };
    });
    hooks.log(`Building kit ${title} (${id}): ${kit.pieces.length} pieces; on the sheet, the front ones first:`);
    for (const r of sheet.rows) hooks.log(`  ${r.kind}: ${r.pieces.join(", ")}`);
    for (const n of sheet.notes) hooks.log(`  Note: ${n}`);
    await hooks.open(sheet.view, `${title}${kinds?.length ? `: ${kinds.join(", ")}` : ""}${sheet.look === "default" ? "" : `, ${plainLook(sheet.look)}`}`);
    const shown = sheet.rows.reduce((n, r) => n + r.pieces.length, 0);
    const which = !sheet.left ? "" : kinds?.length ? ` The view shows the ${shown} the city uses most.` : ` The view shows the ${shown} the city uses most; pick a kind to see more of it.`;
    const next = await vscode.window.showInformationMessage(
      `${title}: ${describeKit(kit, kinds)}.${which} Click a piece to see its name in the list.`,
      "One Kind...",
      "Another Look...",
    );
    if (next === "One Kind...") await oneKind(hooks, kit, look);
    if (next === "Another Look...") await anotherLook(hooks, kit, kinds);
  } catch (e) {
    await hooks.failed("Building Kits", e);
  }
}

async function oneKind(hooks: KitHooks, kit: Kit, look?: string): Promise<void> {
  const rows = PieceKinds.filter((k) => k !== "glass" && k !== "other")
    .map((k) => ({ k, n: findPieces(kit, { kind: k }).length }))
    .filter((r) => r.n);
  const pick = await vscode.window.showQuickPick(rows.map((r) => ({ label: r.k[0].toUpperCase() + r.k.slice(1), description: `${r.n}`, k: r.k })), { title: `${kit.title}: one kind of piece`, placeHolder: "Pick a kind" });
  if (pick) await showKit(hooks, kit.id, look, [pick.k]);
}

async function anotherLook(hooks: KitHooks, kit: Kit, kinds?: PieceKind[]): Promise<void> {
  const pick = await vscode.window.showQuickPick(
    kit.looks.filter((l) => l.pieces > 2).map((l) => ({ label: plainLook(l.name), description: `${l.pieces} piece${l.pieces === 1 ? "" : "s"}${l.used ? ", seen in the city" : ""}`, name: l.name })),
    { title: `${kit.title}: its looks`, placeHolder: "Pick a look; a piece without it keeps its usual one" },
  );
  if (pick) await showKit(hooks, kit.id, pick.name, kinds);
}
