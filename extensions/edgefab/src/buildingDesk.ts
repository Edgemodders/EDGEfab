// Make a Building... and Change Building... (FSb, plan.md "Buildings"): a building's outside from words, put together
// from one of the game's building kits, onto the Desk and into REDcode's 3D view; changed by words, a piece at a time
// from a right-click in the view, and the last change undone. Its looks and weathering too (FSc).

import * as vscode from "vscode";
import {
  allRecipes, BuildingKinds, buildingName, BuildingRecipes, changeBuilding, describeBuildingWeathering, describePlan, describeWeathering, findStyle, KitStyles, libraryRoot, LookAreas, looksOn, makeBuilding, paintOf, readBuilding, readKit,
  slotWords, styleFor, swapsFor, undoBuilding, WeatherAmounts,
  type BuildingRecord, type BuildingResult, type LookArea, type PlanFields, type ProjectFolders,
} from "./core";
import type { KitHooks } from "./buildingKits";
import { placeBuildingDesk, placedNow, takeOutBuildingDesk } from "./buildingPlaceDesk";

export interface BuildingHooks extends KitHooks {
  version: string;
  refresh(): void;
  /** Closes the item's 3D view before its file is replaced. */
  release(folder: string): Promise<boolean>;
  pickProject(): Promise<ProjectFolders | undefined>;
  /** REDcode's open project, without asking. */
  openProject(): ProjectFolders | undefined;
  /** REDcode's Pack and Play, when it has one. */
  packAndPlay(): (() => Promise<unknown>) | undefined;
  /** The button that shows a project file, and what it does. */
  revealLabel(): string;
  reveal(file: string): Promise<void>;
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
    const r = await hooks.withBridge("EDGEfab: making the building", (call, step) => makeBuilding({ words, plan, call, version: hooks.version, recipes: allRecipes(libraryRoot()), log: step }));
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
  const next = await vscode.window.showInformationMessage(`${said}${notes}`, "Change...", "Another Version", "Place in the City...", ...(r.building.before ? ["Undo"] : []));
  if (next === "Change...") await changeBuildingDesk(hooks, r.folder);
  if (next === "Place in the City...") await placeBuildingDesk(hooks, r.folder);
  if (next === "Another Version") await change(hooks, r.folder, { words: "another version" });
  if (next === "Undo") await undoBuildingDesk(hooks, r.folder);
}

async function change(hooks: BuildingHooks, folder: string, by: { words?: string; plan?: PlanFields }): Promise<void> {
  try {
    const r = await hooks.withBridge(`EDGEfab: changing ${buildingName(folder)}`, async (call, step) => changeBuilding({ folder, ...by, call, recipes: allRecipes(libraryRoot()), log: step, ready: () => hooks.release(folder) }));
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
    const b = readBuilding(folder), placed = placedNow(hooks, folder);
    const pick = await vscode.window.showQuickPick(
      [
        { label: "$(edit) In Words...", description: "two more floors, wider, many balconies, a plain back", id: "words" },
        { label: "$(sync) Another Version", description: "the same plan with other pieces of its style", id: "version" },
        { label: "$(symbol-color) Another Look...", description: looksNow(b), id: "look" },
        { label: "$(cloud) Weather It...", description: b.plan.weathering ? `now ${describeBuildingWeathering(b.plan.weathering)}` : "rust, grime, peeling walls, dust; a mix or your own recipe", id: "weather" },
        { label: "$(home) Another Style...", description: findStyle(b.plan.kit)?.title, id: "style" },
        { label: "$(location) Place in the City...", description: placed ? `it stands in ${placed.project.name}: again with its changes, or at another spot` : "at a spot you name, solid, in a project", id: "place" },
        ...(placed ? [{ label: "$(close) Take Out of the City...", description: placed.project.name, id: "out" }] : []),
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
    if (pick?.id === "place") await placeBuildingDesk(hooks, folder);
    if (pick?.id === "out") await takeOutBuildingDesk(hooks, placed!.project, placed!.b);
    if (pick?.id === "style") {
      const s = await vscode.window.showQuickPick(KitStyles.filter((x) => x.id !== b.plan.kit).map((x) => ({ label: x.title, description: x.words, x })), { title: "Another style", placeHolder: "The same building from another style's pieces", matchOnDescription: true, ignoreFocusOut: true });
      if (s) await change(hooks, folder, { plan: { kit: s.x.id } });
    }
    if (pick?.id === "weather") await weatherIt(hooks, folder, b);
    if (pick?.id === "look") {
      const area = await vscode.window.showQuickPick(
        [
          { label: "The whole building", description: plainLook(b.plan.look).toLowerCase(), area: undefined as LookArea | undefined },
          ...LookAreas.filter((a) => a.id !== "balconies" || b.parts.some((p) => p.role === "balcony")).map((a) => ({ label: `Its ${a.label}`, description: b.plan.looks?.[a.id] ? plainLook(b.plan.looks[a.id]!).toLowerCase() : "as the rest", area: a.id as LookArea | undefined })),
        ],
        { title: `A look for ${buildingName(folder)}`, placeHolder: "Which part of it?", ignoreFocusOut: true },
      );
      if (!area) return;
      const kit = await hooks.withBridge("EDGEfab: reading its looks", (call, step) => readKit(call, b.plan.kit, { log: step }));
      const now = area.area ? b.plan.looks?.[area.area] : b.plan.look;
      const back = area.area ? (now ? [{ label: "As the rest", description: plainLook(b.plan.look).toLowerCase(), name: null as string | null }] : []) : now !== "default" || b.plan.looks ? [{ label: plainLook("default"), description: "every piece", name: "default" as string | null }] : [];
      const looks = looksOn(kit, b.parts, area.area).filter((x) => x.name !== now);
      if (!looks.length && !back.length) {
        void vscode.window.showInformationMessage(`EDGEfab: ${kit.title} has no other look for ${area.area ? "that part of this building" : "this building's pieces"}. Another Version uses other pieces, which may have some.`);
        return;
      }
      const l = await vscode.window.showQuickPick(
        [...back, ...looks.map((x) => ({ label: plainLook(x.name), description: `${paintOf(b.plan.kit, x.name) ? `${paintOf(b.plan.kit, x.name)}, ` : ""}changes ${x.pieces === x.of ? "every piece" : `${x.pieces} of ${x.of} pieces`}${x.used ? ", seen in the city" : ""}`, name: x.name as string | null }))],
        { title: `${kit.title}: looks for ${area.label.toLowerCase()}`, placeHolder: "Pick a look; a piece without it gives way to one that has it, or keeps its usual look", ignoreFocusOut: true },
      );
      if (l) await change(hooks, folder, { plan: area.area ? { looks: { [area.area]: l.name } } : { look: l.name!, looks: null } });
    }
  } catch (e) {
    await hooks.failed("Change Building", e);
  }
}

const looksNow = (b: BuildingRecord): string =>
  [plainLook(b.plan.look).toLowerCase(), ...LookAreas.flatMap((a) => (b.plan.looks?.[a.id] ? [`its ${a.label} ${plainLook(b.plan.looks[a.id]!).toLowerCase()}`] : []))].join(", ");

/** Weather It...: a mix, a recipe or kinds picked one by one; more, less, another version of it, or off. */
async function weatherIt(hooks: BuildingHooks, folder: string, b: BuildingRecord): Promise<void> {
  const now = b.plan.weathering, recipes = allRecipes(libraryRoot());
  type How = vscode.QuickPickItem & { set?: PlanFields["weathering"]; kinds?: true };
  const line = (label: string): How => ({ label, kind: vscode.QuickPickItemKind.Separator });
  const by = (n: number) => Math.round(Math.max(0.1, Math.min(1, now!.amount + n)) * 100) / 100;
  const mine = recipes.filter((r) => r.from === "library"), starters = recipes.filter((r) => r.from === "starter");
  const how = await vscode.window.showQuickPick<How>(
    [
      ...(now
        ? [
            ...(now.amount < 1 ? [{ label: "$(add) More of It", set: { amount: by(0.2) } }] : []),
            ...(now.amount > 0.1 ? [{ label: "$(remove) Less of It", set: { amount: by(-0.2) } }] : []),
            { label: "$(sync) Another Version of It", description: "the same, in other places", set: { seed: now.seed + 1 } },
            { label: "$(discard) Take It Off", description: "the building clean again", set: null },
          ]
        : []),
      line("Mixes for buildings"),
      ...BuildingRecipes.map((r) => ({ label: `$(home) ${r.title}`, detail: r.detail, set: { recipe: r.title } })),
      { label: "$(checklist) Pick the Kinds...", description: BuildingKinds.map((k) => k.label.toLowerCase()).join(", "), kinds: true as const },
      ...(mine.length ? [line("Your recipes"), ...mine.map((r) => ({ label: `$(library) ${r.title}`, description: describeWeathering(r), detail: r.rel, set: { recipe: r.title } }))] : []),
      line("Starter recipes"),
      ...starters.map((r) => ({ label: `$(beaker) ${r.title}`, description: describeWeathering(r), detail: r.detail, set: { recipe: r.title } })),
    ],
    { title: `Weather ${buildingName(folder)}${now ? `: now ${describeBuildingWeathering(now)}` : ""}`, placeHolder: "What time and weather did to it; the whole building wears it", matchOnDescription: true, ignoreFocusOut: true },
  );
  if (!how) return;
  if (!how.kinds) return change(hooks, folder, { plan: { weathering: how.set } });
  const kinds = await vscode.window.showQuickPick(
    BuildingKinds.map((k) => ({ label: k.label, detail: k.detail, picked: now?.kinds.includes(k.id), id: k.id })),
    { title: "Which kinds of weathering?", placeHolder: "Tick one or more", canPickMany: true, ignoreFocusOut: true },
  );
  if (!kinds?.length) return;
  const amount = await vscode.window.showQuickPick(WeatherAmounts.map((a) => ({ label: a.label, amount: a.amount })), { title: "How much?", ignoreFocusOut: true });
  if (amount) await change(hooks, folder, { plan: { weathering: { kinds: kinds.map((k) => k.id), amount: amount.amount } } });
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
