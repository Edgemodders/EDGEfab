// Place in the City... and Take Out of the City... (FSd, plan.md "Buildings"): a building from the Desk stood at a spot
// in Night City, in a REDcode project: its pieces as an EDGEbuilder scene, weathered, solid, and baked. Asked: where, and
// which way its front faces. Placed again later it stays where it stands, moved in EDGEbuilder or not.

import * as path from "node:path";
import * as vscode from "vscode";
import { buildingName, placeBuilding, projectBuildings, readBuilding, readPlace, readRecord, SceneChanged, takeOutBuilding, type PlaceBuildingResult, type PlacedBuilding, type ProjectFolders } from "./core";
import type { BuildingHooks } from "./buildingDesk";

type At = [number, number, number];
const short = (at: number[]) => at.map((v) => Math.round(v * 10) / 10).join(", ");

const Facings = [
  { label: "South", turn: 0 },
  { label: "East", turn: 90 },
  { label: "North", turn: 180 },
  { label: "West", turn: 270 },
];
const facing = (turn: number) => {
  const f = Facings.find((x) => Math.abs(((turn - x.turn + 540) % 360) - 180) < 1);
  return f ? `facing ${f.label.toLowerCase()}` : `turned ${Math.round(turn)} degrees`;
};

/** This building in the open project, for its Desk menu. */
export function placedNow(hooks: BuildingHooks, folder: string): { project: ProjectFolders; b: PlacedBuilding } | undefined {
  const project = hooks.openProject(), id = readRecord<{ id?: string }>(folder).id;
  const b = project && id ? projectBuildings(project).find((x) => x.asset.id === id) : undefined;
  return b && { project: project!, b };
}

/** The spot and the way it faces, asked; undefined when the modder leaves. */
async function askPlace(title: string, was?: { at: number[]; turn: number }): Promise<{ at: At; turn: number } | undefined> {
  const copied = await vscode.env.clipboard.readText().then((t) => (t.length < 200 && readPlace(t) ? t.trim() : undefined), () => undefined);
  const said = await vscode.window.showInputBox({
    title: `Where does ${title} stand?`,
    prompt: "The spot at the foot of its front, in the middle: x, y and z in the city. Paste it from EDGEbuilder, or ask an assistant where V stands",
    placeHolder: "-1450.2, 1210.5, 19.8",
    value: copied ?? (was ? short(was.at) : ""),
    ignoreFocusOut: true,
    validateInput: (s) => (!s.trim() ? undefined : readPlace(s) ? undefined : "Three numbers: x, y and z in metres."),
  });
  const place = said ? readPlace(said) : undefined;
  if (!place) return undefined;
  if (place.turn !== undefined) return { at: place.at as At, turn: place.turn };
  const way = await vscode.window.showQuickPick(
    [
      ...(was && !Facings.some((f) => f.turn === was.turn) ? [{ label: "As now", description: facing(was.turn), turn: was.turn as number | undefined }] : []),
      ...Facings.map((f) => ({ label: f.label, description: was?.turn === f.turn ? "as now" : f.turn ? `${f.turn} degrees left` : "", turn: f.turn as number | undefined })),
      { label: "In Degrees...", description: "0 faces south; more turns it left, seen from above", turn: undefined },
    ],
    { title: "Which way does its front face?", placeHolder: "The street it looks onto; its exact turn can be set in EDGEbuilder too", ignoreFocusOut: true },
  );
  if (!way) return undefined;
  if (way.turn !== undefined) return { at: place.at as At, turn: way.turn };
  const deg = await vscode.window.showInputBox({ title: "Degrees", prompt: "0 faces south, 90 east, 180 north, 270 west", value: String(was?.turn ?? 0), ignoreFocusOut: true, validateInput: (s) => (Number.isFinite(Number(s)) && s.trim() ? undefined : "A number of degrees.") });
  return deg?.trim() ? { at: place.at as At, turn: Number(deg) } : undefined;
}

export async function placeBuildingDesk(hooks: BuildingHooks, folder: string): Promise<void> {
  try {
    readBuilding(folder); // says so when it can't be read
    const { id, name } = readRecord<{ id?: string; name?: string }>(folder), title = name ?? buildingName(folder);
    const project = await hooks.pickProject();
    if (!project) return;
    const was = projectBuildings(project).find((x) => x.asset.id === id);
    let place: { at: At; turn: number } | undefined;
    if (was) {
      const how = await vscode.window.showQuickPick(
        [
          { label: "$(sync) Where It Stands", description: "with its changes since; moved in EDGEbuilder counts", again: true },
          { label: "$(location) Another Spot...", description: `now ${short(was.at)}, ${facing(was.turn)}`, again: false },
        ],
        { title: `${title} is in ${project.name}`, placeHolder: "Place it again", ignoreFocusOut: true },
      );
      if (!how) return;
      if (!how.again && !(place = await askPlace(title, was))) return;
    } else if (!(place = await askPlace(title))) return;

    const run = (force: boolean) =>
      hooks.withBridge(`EDGEfab: placing ${title}`, (call, step) => placeBuilding({ folder, project, call, ...(place ?? {}), force, version: hooks.version, log: step }));
    let r: PlaceBuildingResult;
    try {
      r = await run(false);
    } catch (e) {
      if (!(e instanceof SceneChanged)) throw e;
      const go = await vscode.window.showWarningMessage(`EDGEfab: ${e.message}`, { modal: true, detail: "What you added to the scene yourself stays. The building moved or turned as a whole stays where you put it." }, "Place It Anew");
      if (go !== "Place It Anew") return;
      r = await run(true);
    }
    hooks.log(`${r.title}: ${r.replaced ? "placed again" : "placed"} in ${project.name} at ${r.at.join(", ")}, turned ${r.turn}: ${r.pieces} pieces, ${r.meshes} meshes of its own, ${r.files.length} files (${r.scene})`);
    for (const n of r.notes) hooks.log(`  Note: ${n}`);
    const pack = hooks.packAndPlay(), reveal = hooks.revealLabel();
    const next = await vscode.window.showInformationMessage(
      `EDGEfab: ${r.title} stands in ${project.name} at ${short(r.at)}, ${facing(r.turn)}, solid and seen from ${r.seen} m.${r.sector ? " Pack it, then start the game: the city takes new buildings as it starts, through ArchiveXL." : ""}${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`,
      ...(pack && r.sector ? ["Pack and Play"] : []),
      reveal,
    );
    if (next === "Pack and Play") await pack!();
    if (next === reveal) await hooks.reveal(r.scene);
  } catch (e) {
    await hooks.failed("Place in the City", e);
  }
}

/** Every file a placing wrote, out of the project; the building stays on the Desk. */
export async function takeOutBuildingDesk(hooks: BuildingHooks, project: ProjectFolders, b: PlacedBuilding): Promise<void> {
  try {
    const go = await vscode.window.showWarningMessage(`EDGEfab: take ${b.asset.name} out of ${project.name}?`, { modal: true, detail: "The files placing it wrote are deleted from the project. The building stays on the Desk, and what you added to its scene yourself stays too." }, "Take Out");
    if (go !== "Take Out") return;
    const r = takeOutBuilding(project, b.asset.id);
    hooks.log(`${r.title}: taken out of ${project.name}, ${r.removed} files; ${r.kept} objects of the modder's own kept (${path.join(project.dir, b.scene)})`);
    void vscode.window.showInformationMessage(`EDGEfab: ${r.title} is out of ${project.name}.${r.kept ? ` Its scene stays with the ${r.kept === 1 ? "object" : `${r.kept} objects`} you added: bake it again in EDGEbuilder.` : ""} Pack the project again to take it out of the game.`);
  } catch (e) {
    await hooks.failed("Take Out of the City", e);
  }
}
