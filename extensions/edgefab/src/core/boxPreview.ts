// A Desk prop made ready for the Shadow Box (SB2, docs/shadow-box.md), with no project of the modder's needed: its game
// files built as Add to Project builds them, into a preview project of EDGEfab's own, and packed as one archive the box
// swaps into the running game. One archive name for every preview (edgefab_preview.archive), packed over each time, so
// previews don't pile up in the game. Each prop keeps its preview project between times, so the second look is quick:
// only a changed material is made again.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { addToProject, onDisk, type AddResult, type LayerPartCall, type ProjectFolders } from "./addToProject";
import { dataDir } from "./config";
import type { AssetRecord } from "./make";
import { readPrepared } from "./prepare";
import { readWeather } from "./weather";
import { applyPartMaterials, drawPartMaterials, partMaterialsView, readPartMaterials } from "./partMaterials";
import { readRecord } from "./record";

const Mod = "edgefab_preview";
/** Preview projects kept: each holds a prop's game textures, up to about 100 MB. */
const Keep = 6;

export const previewDir = () => path.join(dataDir(), "preview");

export interface PreviewRequest {
  /** The Desk item's folder. */
  item: string;
  /** One of its looks, by its name after the prop's ("rusty"), or its whole appearance; left out, the prop as it is. */
  look?: string;
  call: BridgeCall;
  /**
   * GM2: the prop as made beside it, its parts on the model's own textures, to compare with its game materials (an
   * entity of its own in the same archive). The first time it makes the model's textures a second time.
   */
  compare?: boolean;
  /** EDGEmat's layerPart for the preview project, for weathered looks; undefined without it. */
  layerPartFor?: (project: ProjectFolders) => Promise<LayerPartCall | undefined> | LayerPartCall | undefined;
  log?: (line: string) => void;
}

export interface Preview {
  /** The archive to swap in, its full path. */
  archive: string;
  /** What to spawn. */
  entity: string;
  /** The prop's name in the box, the same for each of its looks: another look takes its place and keeps the view (EDGEweb's run of SB2, 2026-12-29). */
  key: string;
  title: string;
  /** Metres, for the box's view. */
  size: { height: number; width: number };
  /** With compare: the prop as made, to stand beside it. */
  asMade?: { entity: string; title: string };
  notes: string[];
}

/** What a Desk item is called in the Shadow Box, whichever of its looks is shown. */
export const boxKey = (id: string) => `edgefab:${id}`;

/** The looks a Desk item can show: each one's name, after the prop's. */
export function previewLooks(item: string): string[] {
  const name = path.basename(item).replace(/\.prop\.asset$/, "");
  return readWeather(path.join(item, "source", "raw", name)).looks.map((l) => l.appearance.slice(name.length + 1));
}

const testCollision = (): "physical" | "box" | "none" => {
  const c = process.env.EDGEFAB_PREVIEW_COLLISION;
  return c === "physical" || c === "box" ? c : "none";
};

const projectFor = (id: string): ProjectFolders => foldersAt(path.join(previewDir(), id));

function foldersAt(dir: string): ProjectFolders {
  const folders = { dir, name: Mod, archive: path.join(dir, "source", "archive"), raw: path.join(dir, "source", "raw") };
  fs.mkdirSync(folders.archive, { recursive: true });
  fs.mkdirSync(folders.raw, { recursive: true });
  // EDGEmat knows a project by this file.
  const file = path.join(dir, `${Mod}.cpmodproj`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, `<?xml version="1.0" encoding="utf-8"?>\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <Name>${Mod}</Name>\n  <ModName>${Mod}</ModName>\n  <Version>1.0.0</Version>\n</CP77Mod>\n`);
  return folders;
}

/** Drops the preview projects used longest ago. */
function prune(keep: string): void {
  const dirs = fs
    .readdirSync(previewDir(), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(previewDir(), d.name))
    .map((dir) => ({ dir, at: fs.statSync(dir).mtimeMs }))
    .sort((a, b) => b.at - a.at);
  for (const { dir } of dirs.slice(Keep)) if (dir !== keep) fs.rmSync(dir, { recursive: true, force: true });
}

/** The prop's game files built into its preview project, as Add to Project builds them, not packed. */
async function buildPreview(req: PreviewRequest): Promise<{ project: ProjectFolders; added: AddResult; name: string; itemName: string; look?: string; asset: AssetRecord; prepared: NonNullable<ReturnType<typeof readPrepared>> }> {
  const log = req.log ?? (() => undefined);
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, "");
  const prepared = readPrepared(path.join(req.item, "source", "raw", itemName));
  if (!prepared) throw new Error(`${itemName} has no model yet: make one first.`);
  const asset = readRecord<AssetRecord>(req.item);
  const looks = previewLooks(req.item);
  const look = req.look?.startsWith(`${itemName}_`) ? req.look.slice(itemName.length + 1) : req.look;
  if (look && !looks.includes(look)) throw new Error(`${asset.name} has no look called ${look}. ${looks.length ? `Its looks: ${looks.join(", ")}.` : "It has none yet."}`);

  const project = projectFor(asset.id);
  // Its name in the game files comes from its id, so a rename on the Desk leaves nothing of the old name behind.
  const name = `p_${asset.id.replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase()}`;
  const added = await addToProject({
    item: req.item, project, name, mod: Mod, call: req.call, log, worn: false,
    // Nothing to bump into in the box, and no physics to fall with. EDGEFAB_PREVIEW_COLLISION=physical (or box) is for
    // a test that places the preview in the world and walks V into it.
    collision: testCollision(),
    layerPart: look ? await req.layerPartFor?.(project) : undefined,
  });
  return { project, added, name, itemName, look, asset, prepared };
}

export async function packPreview(req: PreviewRequest): Promise<Preview> {
  const log = req.log ?? (() => undefined);
  const { project, added, name, look, asset, prepared } = await buildPreview(req);
  let entity = added.entity;
  // GM2: the same prop as made, beside it. Its game files under a name of their own, in the same project and archive.
  let asMade: Preview["asMade"];
  if (req.compare) {
    if (!Object.keys(readPartMaterials(path.join(req.item, "source", "raw", path.basename(req.item).replace(/\.prop\.asset$/, ""))).parts).length)
      throw new Error(`${asset.name} has no game materials on its parts yet: Use a Game Material first, then compare.`);
    log("Building it as made too, to stand beside it");
    const plain = await addToProject({ item: req.item, project, name: `${name}_as_made`, mod: Mod, call: req.call, log, collision: "none", gameMaterials: false, worn: false });
    asMade = { entity: plain.entity, title: `${asset.name}, as made` };
  }
  const notes: string[] = [];
  if (look) {
    const l = added.looks.find((x) => x.appearance === `${name}_${look}`);
    if (!l || (!l.parts.length && !l.decals.length)) throw new Error(`The look ${look} can't be shown: ${l?.skipped[0]?.why ?? "nothing of it could be made for the game"}.`);
    entity = l.entity;
    const part = (m: string) => prepared.parts?.find((x) => x.material === m)?.name ?? m;
    for (const s of l.skipped) notes.push(`${part(s.part)} is left as it is: ${s.why}`);
  }
  log("Packing the preview");
  const out = path.join(previewDir(), "packed");
  fs.mkdirSync(out, { recursive: true });
  const packed = (await req.call("project.pack", { dir: project.archive, outDir: out, modName: Mod })) as { archive?: string };
  const archive = packed.archive && path.isAbsolute(packed.archive) ? packed.archive : path.join(out, `${Mod}.archive`);
  if (!fs.existsSync(archive)) throw new Error("REDbridge didn't pack the preview.");
  fs.utimesSync(project.dir, new Date(), new Date());
  prune(project.dir);
  return {
    archive, entity, key: boxKey(asset.id), notes, ...(asMade ? { asMade } : {}),
    title: look ? `${asset.name}, ${look}` : asMade ? `${asset.name}, game materials` : asset.name,
    size: { height: prepared.size.height, width: Math.max(prepared.size.width, prepared.size.depth) },
  };
}

/**
 * A bench to build and draw a prop's game materials on (GM6): its mesh in game form in a project of its own, without
 * the model's own textures, which are most of the time an add takes and which game materials don't use. Nothing on it
 * is packed. `done` takes it away.
 */
export async function buildBench(req: { item: string; call: BridgeCall; /** Built here, to stay; left out, in a folder of its own, thrown away by done(). */ dir?: string; log?: (line: string) => void }): Promise<{ project: ProjectFolders; mesh: string; prepared: NonNullable<ReturnType<typeof readPrepared>>; raw: string; done: () => void }> {
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, "");
  const raw = path.join(req.item, "source", "raw", itemName);
  const prepared = readPrepared(raw);
  if (!prepared) throw new Error(`${itemName} has no model yet: make one first.`);
  // A folder per use, so two at once (a pass and a hand choice) don't meet.
  fs.mkdirSync(req.dir ?? path.join(dataDir(), "bench"), { recursive: true });
  const dir = req.dir ?? fs.mkdtempSync(path.join(dataDir(), "bench", "b-"));
  const project = foldersAt(dir);
  const done = () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // held open: the next bench's folder is its own
    }
  };
  try {
    const added = await addToProject({ item: req.item, project, name: "p", mod: Mod, call: req.call, log: req.log, collision: "none", gameMaterials: false, modelTextures: false, worn: false });
    return { project, mesh: added.mesh, prepared, raw, done };
  } catch (e) {
    done();
    throw e;
  }
}

/**
 * The Desk's view of a prop's game materials (GM1): its mesh and the chosen materials built on a bench, then the
 * chosen parts drawn from them into the item's game_materials\view.glb. Answers undefined when no part has one.
 */
export async function showPartMaterials(req: { item: string; call: BridgeCall; log?: (line: string) => void }): Promise<{ view: string; drawn: string[]; plain: string[]; notes: string[] } | undefined> {
  const log = req.log ?? (() => undefined);
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, "");
  const raw = path.join(req.item, "source", "raw", itemName);
  if (!Object.keys(readPartMaterials(raw).parts).length) {
    // A 3D tab still showing it holds the file on Windows: then it stays, unused.
    try {
      fs.rmSync(partMaterialsView(raw), { force: true });
    } catch {
      // left
    }
    return undefined;
  }
  const { project, mesh, prepared, done } = await buildBench({ item: req.item, call: req.call, log });
  try {
    if (!prepared.view || !fs.existsSync(prepared.view)) throw new Error(`${itemName} has no 3D view to draw on: make it again.`);
    const partName = (m: string) => prepared.parts?.find((p) => p.material === m)?.name ?? m;
    const put = await applyPartMaterials({ raw, archive: project.archive, mesh, materials: prepared.materials, partName, call: req.call, log });
    const drawn = await drawPartMaterials({ raw, view: prepared.view, mesh: onDisk(project.archive, mesh), call: req.call, work: path.join(project.dir, "_render"), log });
    const failed = put.notes.filter((n) => /stays on the model's texture/.test(n));
    return { ...drawn, notes: [...failed, ...drawn.notes] };
  } finally {
    done();
  }
}
