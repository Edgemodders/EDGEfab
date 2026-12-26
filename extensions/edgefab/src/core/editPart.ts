// Edit on a part's game material (GM7, the owner 2026-12-24): the layered material a part wears on the Desk, opened in
// EDGEmat's setup editor to change by hand, each save taken back to the Desk. EDGEmat edits files of a project, and a
// Desk prop has none, so the part gets a small project of its own while it is edited (EDGEfab's data folder,
// editing\<prop>_<part>): the prop's mesh, the part's setup, mask and .mi, laid out as any project. EDGEmat saves there
// in place, finds the masks through the mesh, and draws the edits not saved yet from it (its API's renderMaterials).
//
// A save becomes the part's choice (kind "edited", editedFiles.ts), carried by Add to Project, Add to Library and the
// Shadow Box as any other. An assistant changes the layers by words through the same steps (editPartLayers).

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  applyLayerEdit, bridgeOver, colorOrNew, defaultCacheDir, onDisk, openSetup, parseSetup, patchFromWords, renderMaterials, sameSetup, setupToJson,
  type BridgeCall, type LayerWords, type Library, type OpenedSetup, type RenderedMaterial,
} from "@edgemodders/edgemat-core";
import { buildBench } from "./boxPreview";
import { dataDir } from "./config";
import { dropUnusedEdits, keepEdited, namedIn, readGameJson } from "./editedFiles";
import {
  applyPartMaterials, isLocked, lockedWords, paintParts, plainChoice, readPartMaterials, wornMaterials, writePartMaterials,
  PartMaterialError, type EditedChoice, type EditedLayer, type PartChoice, type PartMaterials,
} from "./partMaterials";
import { withDrawing } from "./drawings";
import { ensureLibrary } from "./vehicle";
import { itemOf, partOf } from "./weather";

export const editingDir = () => path.join(dataDir(), "editing");

/** A part's material open for editing: editing\<id>\edit.json. */
export interface PartEdit {
  format: 1;
  /** The Desk item's folder. */
  item: string;
  part: string;
  material: string;
  /** Game paths in the editing project. */
  mesh: string;
  mi: string;
  setup: string;
  /** When the choice it holds was set: a later one means the part was given something else since. */
  set: string;
}

const archiveOf = (dir: string) => path.join(dir, "source", "archive");
export const editSetupFile = (dir: string, e: PartEdit) => onDisk(archiveOf(dir), e.setup);
export const editMeshFile = (dir: string, e: PartEdit) => onDisk(archiveOf(dir), e.mesh);

export function readPartEdit(dir: string): PartEdit | undefined {
  try {
    const e = JSON.parse(fs.readFileSync(path.join(dir, "edit.json"), "utf8")) as PartEdit;
    return e.format === 1 && fs.existsSync(editSetupFile(dir, e)) ? e : undefined;
  } catch {
    return undefined;
  }
}
/** The editing folder a file is in, such as the setup an EDGEmat tab shows. */
export function editDirOf(file: string): string | undefined {
  const rel = path.relative(editingDir(), file);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return undefined;
  return path.join(editingDir(), rel.split(/[\\/]/)[0]);
}

const editDirFor = (item: string, name: string, material: string) =>
  path.join(editingDir(), `${material.startsWith(name) ? material : `${name}_${material}`}`.slice(0, 40).replace(/[^a-z0-9_]+/gi, "_") + "_" + crypto.createHash("sha1").update(`${path.resolve(item).toLowerCase()}|${material}`).digest("hex").slice(0, 8));

function editable(item: string, part: string): { raw: string; name: string; part: string; material: string; choice: PartChoice } {
  const { raw, prepared, name } = itemOf(item);
  const p = partOf(prepared, part);
  const record = readPartMaterials(raw);
  const choice = record.parts[p.material];
  if (!choice) throw new PartMaterialError(`${p.name} wears its own picture: give it a game material first (Match Materials, or Use a Game Material).`);
  if (choice.kind === "game") throw new PartMaterialError(`${p.name} wears one of the game's materials as it is, which has no layers of its own to edit. Give it a game surface, or match it, then edit that.`);
  if (isLocked(record, p.material)) throw new PartMaterialError(lockedWords(p.name));
  return { raw, name, part: p.name, material: p.material, choice };
}

/** The part's editing folder, when it holds what the part wears now. */
export function openedPartEdit(item: string, part: string): string | undefined {
  const e = editable(item, part);
  const dir = editDirFor(item, e.name, e.material);
  return readPartEdit(dir)?.set === e.choice.set ? dir : undefined;
}

/** Sets a part's material up to be edited: its files written into a project of its own. Answers the folder. */
export async function openPartEdit(req: { item: string; part: string; call: BridgeCall; log?: (line: string) => void; /** Another folder than the part's own, for a change made and thrown away. */ dir?: string }): Promise<{ dir: string; edit: PartEdit }> {
  const log = req.log ?? (() => undefined);
  const { raw, name, part, material, choice } = editable(req.item, req.part);
  const dir = req.dir ?? editDirFor(req.item, name, material);
  fs.rmSync(dir, { recursive: true, force: true });
  log(`Setting ${part}'s material up`);
  const bench = await buildBench({ item: req.item, call: req.call, dir });
  try {
    const put = await applyPartMaterials({ raw, archive: bench.project.archive, mesh: bench.mesh, materials: bench.prepared.materials, partName: () => part, call: req.call, only: [material], log });
    const mi = put.applied[material]?.mi;
    if (!mi) throw new PartMaterialError(put.notes.join(" ") || `${part}'s material couldn't be built.`);
    const json = await readGameJson(bridgeOver(req.call), onDisk(bench.project.archive, mi));
    const setup = namedIn(json, "setup"), mask = namedIn(json, "mask");
    if (!setup || !fs.existsSync(onDisk(bench.project.archive, setup))) throw new PartMaterialError(`${part}'s material has no layers to edit.`);
    const edit: PartEdit = { format: 1, item: path.resolve(req.item), part, material, mesh: bench.mesh, mi, setup, set: choice.set };
    // EDGEmat's setup editor takes its masks from beside the setup: one of the game's (a single surface's) is put there.
    if (mask && !fs.existsSync(onDisk(bench.project.archive, mask))) {
      await req.call("archive.extract", { path: mask, outFile: onDisk(bench.project.archive, setup.replace(/\.mlsetup$/i, ".mlmask")) }).catch((e) => log(`  Its masks couldn't be read, so EDGEmat shows no map: ${e instanceof Error ? e.message : String(e)}`));
    }
    // The setup as built, to tell an edit by.
    fs.writeFileSync(path.join(dir, "taken.json"), JSON.stringify(await readGameJson(bridgeOver(req.call), editSetupFile(dir, edit))));
    fs.writeFileSync(path.join(dir, "edit.json"), JSON.stringify(edit, null, 2));
    return { dir, edit };
  } catch (e) {
    bench.done();
    throw e;
  }
}

const NoLibrary = (e?: string) => new PartMaterialError(`EDGEmat's library of the game's surfaces couldn't be read (${e ?? "not built"}).`);

async function openedIn(dir: string, e: PartEdit, call: BridgeCall, log: (line: string) => void): Promise<{ bridge: ReturnType<typeof bridgeOver>; lib: Library; mi: Record<string, unknown>; opened: OpenedSetup }> {
  const bridge = bridgeOver(call);
  const { lib, error } = await ensureLibrary(bridge, log);
  if (!lib) throw NoLibrary(error);
  const archive = archiveOf(dir);
  const mi = await readGameJson(bridge, onDisk(archive, e.mi));
  const mask = namedIn(mi, "mask");
  const opened = await openSetup(bridge, lib, defaultCacheDir(), { file: editSetupFile(dir, e), gamePath: e.setup }, mask);
  return { bridge, lib, mi, opened };
}

/** A setup's layers that show, the one covering the most first. */
function layersOf(o: OpenedSetup): EditedLayer[] {
  return o.info.layers
    .filter((l) => l.shown)
    .map((l) => ({
      layer: l.index, surface: l.surface.path, title: l.surface.title,
      ...(l.color ? { color: l.color.name, colorTitle: l.color.plain, hex: l.color.hex } : {}),
      ...(l.share !== undefined ? { share: Math.round(l.share * 1000) / 1000 } : {}),
    }))
    .sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
}

export interface TakenEdit {
  item: string;
  part: string;
  material: string;
  /** False: the setup is as it was, so nothing was kept. */
  changed: boolean;
  chosen?: PartChoice;
  plain?: string;
  /** The model with its game materials, drawn again. */
  view?: string;
  notes: string[];
}

/**
 * The setup as saved in its editing folder, taken back to the Desk as what the part wears, and the prop's view drawn
 * with it. A save is the modder's word, so it stands even when the part was given something else since it was opened.
 */
export async function takePartEdit(req: { dir: string; call: BridgeCall; by?: string; why?: string; beforeView?: () => Promise<void>; log?: (line: string) => void }): Promise<TakenEdit> {
  const log = req.log ?? (() => undefined);
  const e = readPartEdit(req.dir);
  if (!e) throw new PartMaterialError("The material being edited is gone from EDGEfab's editing folder: press Edit on the part again.");
  if (!fs.existsSync(e.item)) throw new PartMaterialError(`The prop this material belongs to is no longer on the Desk under that name (${path.basename(e.item, ".prop.asset")}), so the edit wasn't kept.`);
  const { raw, prepared } = itemOf(e.item);
  if (!prepared.materials.includes(e.material)) throw new PartMaterialError(`${path.basename(e.item, ".prop.asset")} has no part ${e.part} any more, so the edit wasn't kept.`);
  const { bridge, lib, mi, opened } = await openedIn(req.dir, e, req.call, log);
  // As built, or as last taken: a save that changes nothing isn't an edit.
  const lastFile = path.join(req.dir, "taken.json");
  if (!fs.existsSync(lastFile)) throw new PartMaterialError("The material being edited can't be compared with what it was: press Edit on the part again.");
  if (sameSetup(parseSetup(JSON.parse(fs.readFileSync(lastFile, "utf8"))), opened.setup)) return { item: e.item, part: e.part, material: e.material, changed: false, notes: [] };
  const before = readPartMaterials(raw);
  if (isLocked(before, e.material)) throw new PartMaterialError(lockedWords(e.part));
  const layers = layersOf(opened);
  const was = before.parts[e.material];
  const drawings = was && (was.kind === "match" || was.kind === "edited") ? { ...(was.drawing ? { drawing: was.drawing } : {}), ...(was.decals ? { decals: was.decals } : {}) } : {};
  const json = setupToJson(opened.setup);
  const files = keepEdited({ raw, archive: archiveOf(req.dir), setup: json, mi, surfaces: opened.setup.layers.map((l) => l.material) });
  const choice: EditedChoice = { kind: "edited", title: layers[0]?.title ?? "edited", layers, files, ...drawings };
  const chosen: PartChoice = { ...choice, set: new Date().toISOString(), by: req.by ?? "You", ...(req.why ? { why: req.why } : {}) };

  log(`Drawing ${e.part}`);
  const work = path.join(req.dir, "_render");
  let drawn: RenderedMaterial | undefined;
  const notes: string[] = [];
  try {
    drawn = Object.values(await renderMaterials(bridge, lib, work, { mesh: editMeshFile(req.dir, e), materials: [e.material] }))[0];
  } catch (err) {
    notes.push(`It couldn't be drawn: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const worn = await wornMaterials(raw);
  delete worn[e.material];
  const now = readPartMaterials(raw);
  now.parts[e.material] = chosen;
  writePartMaterials(raw, now);
  dropUnusedEdits(raw, [now, beforeMatch(raw)]);
  if (drawn) drawn = withDrawing(raw, e.material, drawn);
  fs.writeFileSync(lastFile, JSON.stringify(json));
  fs.writeFileSync(path.join(req.dir, "edit.json"), JSON.stringify({ ...e, set: chosen.set }, null, 2));
  let view: string | undefined;
  if (prepared.view && fs.existsSync(prepared.view)) {
    await req.beforeView?.();
    // Parts never drawn yet (chosen, not shown) keep the model's own picture in it, as before.
    const made = { ...worn, ...(drawn ? { [e.material]: drawn } : {}) };
    const painted = await paintParts({ raw, view: prepared.view, made, names: Object.keys(now.parts).filter((m) => made[m]) });
    view = painted.view;
    notes.push(...painted.notes);
  }
  return { item: e.item, part: e.part, material: e.material, changed: true, chosen, plain: plainChoice(chosen), view, notes };
}

/** What the parts wore before the last match, which Undo puts back. */
function beforeMatch(raw: string): PartMaterials | undefined {
  try {
    return JSON.parse(fs.readFileSync(path.join(raw, "before_match.json"), "utf8")) as PartMaterials;
  } catch {
    return undefined;
  }
}

export interface LayerNow extends EditedLayer {
  roughness?: string;
  metal?: string;
  bumps?: string;
  tile: number;
  opacity: number;
  microblend?: string;
}

/**
 * A part's layers by words, for an assistant: `edits` left out only reads them. A color the surface has nothing close to
 * is made on a copy of it. The part wears the result at once.
 */
export async function editPartLayers(req: { item: string; part: string; edits?: (LayerWords & { layer: number })[]; call: BridgeCall; by?: string; why?: string; log?: (line: string) => void }): Promise<{ layers: LayerNow[]; taken?: TakenEdit; notes: string[] }> {
  const log = req.log ?? (() => undefined);
  fs.mkdirSync(editingDir(), { recursive: true });
  const dir = fs.mkdtempSync(path.join(editingDir(), "mcp-"));
  try {
    const { edit } = await openPartEdit({ item: req.item, part: req.part, call: req.call, log, dir });
    const { bridge, lib, opened } = await openedIn(dir, edit, req.call, log);
    const notes: string[] = [];
    let o = opened, taken: TakenEdit | undefined;
    if (req.edits?.length) {
      let setup = opened.setup;
      for (const { layer, ...words } of req.edits) {
        const w: LayerWords = { ...words };
        if (w.color) {
          const surface = (w.surface && patchFromWords(setup, layer, { surface: w.surface }, lib).patch.material) || setup.layers[layer]?.material;
          if (surface) {
            const c = await colorOrNew(bridge, lib, defaultCacheDir(), archiveOf(dir), surface, w.color);
            if (c.added) {
              w.surface = c.surface;
              w.color = c.color;
            }
            notes.push(...c.notes);
          }
        }
        const { patch, notes: said } = patchFromWords(setup, layer, w, lib);
        const done = applyLayerEdit(setup, layer, patch, lib);
        setup = done.setup;
        notes.push(...said, ...done.notes);
      }
      await bridge.fromJson(editSetupFile(dir, edit), { json: JSON.stringify(setupToJson(setup)) });
      taken = await takePartEdit({ dir, call: req.call, by: req.by, why: req.why, log });
      o = (await openedIn(dir, edit, req.call, log)).opened;
    }
    const layers = layersOf(o).map((l): LayerNow => {
      const i = o.info.layers[l.layer];
      return {
        ...l, roughness: i.roughness?.plain, metal: i.metal?.plain, bumps: i.bumps?.plain, tile: i.raw.matTile, opacity: i.raw.opacity,
        ...(i.microblend.plain ? {} : { microblend: i.microblend.name }),
      };
    });
    return { layers, ...(taken ? { taken } : {}), notes };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
