// A part's game material edited by hand in EDGEmat (GM7), as the Desk prop keeps it. A matched part is kept as choices
// and built again in each project (partMaterials.ts); once its layers were changed one by one there is nothing to build
// it from, so its files are kept instead:
//
//   source\raw\<name>\edited_materials\<id>\setup.json      the layered setup, as WolvenKit JSON
//                                           material.json   the .mi that names it
//                                           mask.mlmask     where each layer shows, when it is the part's own
//                                           surfaces\       copies of game surfaces holding new colors, and surfaces
//                                                           EDGEmat made from a picture, with their own textures
//                                           kept.json       what is what
//
// Nothing in them names the prop, so Rename leaves them alone. An edit is a folder of its own, so Undo Match Materials
// finds the one from before a pass. Kept outside game_materials, which is emptied when no part has a game material.

import * as fs from "node:fs";
import * as path from "node:path";
import { applyMaterial, isOwnSurfacePath, mergeOwnSurface, onDisk, partFolder, type bridgeOver } from "@edgemodders/edgemat-core";
import type { EditedChoice, PartMaterials } from "./partMaterials";

type Bridge = ReturnType<typeof bridgeOver>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Kept {
  format: 1;
  /** The mask's game path, when it is one of the game's. */
  gameMask?: string;
  /** The part's own normal map lies under the layers. */
  shapes?: boolean;
  surfaces: { path: string; file: string; /** What a surface made from a picture has beside it. */ beside?: { end: string; file: string }[] }[];
}

/** The end of a file beside a made surface: its textures in source\archive, their pictures and its record in source\raw. */
const TextureEnd = /^_[a-z]\.xbm$/i, RecordEnd = /^(_[a-z]\.png|\.edgemat\.json)$/i;
const besideIn = (archive: string, surface: string, end: string) =>
  onDisk(TextureEnd.test(end) ? archive : path.resolve(archive, "..", "raw"), surface.replace(/\.mltemplate$/i, "") + end);

/** The ends of the files beside a surface in a project; none for a game surface's copy. */
function endsBeside(archive: string, surface: string): string[] {
  const name = path.win32.basename(surface).replace(/\.mltemplate$/i, "").toLowerCase();
  const ends = (root: string, like: RegExp) => {
    const dir = path.dirname(onDisk(root, surface));
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => f.toLowerCase().startsWith(name)).map((f) => f.slice(name.length)).filter((e) => like.test(e));
  };
  return [...ends(archive, TextureEnd), ...ends(path.resolve(archive, "..", "raw"), RecordEnd)];
}

const editsDir = (raw: string) => path.join(raw, "edited_materials");
export const editedDir = (raw: string, files: string) => path.join(editsDir(raw), path.basename(files));

const ref = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });
const Slots = { setup: ["MultilayerSetup", "rRef:Multilayer_Setup"], mask: ["MultilayerMask", "rRef:Multilayer_Mask"], normal: ["GlobalNormal", "rRef:ITexture"] } as const;

/** What a layered .mi names for its setup, its mask or the normal map under it. */
export function namedIn(mi: Json, slot: keyof typeof Slots): string | undefined {
  const [key] = Slots[slot];
  const v = (mi.Data.RootChunk.values ?? []).find((x: Json) => key in x)?.[key]?.DepotPath?.$value;
  return typeof v === "string" && v !== "0" ? v : undefined;
}
function nameIn(mi: Json, slot: keyof typeof Slots, value: string | undefined): void {
  const [key, type] = Slots[slot];
  const root = mi.Data.RootChunk;
  root.values = [...(root.values ?? []).filter((x: Json) => !(key in x)), ...(value ? [{ $type: type, [key]: ref(value) }] : [])];
}

export async function readGameJson(bridge: Bridge, file: string): Promise<Json> {
  const r = (await bridge.fileToJson(file)) as { json?: string | null };
  if (!r?.json) throw new Error(`${path.basename(file)} couldn't be read`);
  return JSON.parse(r.json);
}

/** Keeps a part's edited material with the item, from the project it was edited in. Answers its folder's name. */
export function keepEdited(req: { raw: string; archive: string; setup: Json; mi: Json; surfaces: string[] }): string {
  let id = `e${Date.now().toString(36)}`;
  while (fs.existsSync(editedDir(req.raw, id))) id += "a";
  const dir = editedDir(req.raw, id);
  fs.mkdirSync(path.join(dir, "surfaces"), { recursive: true });
  const kept: Kept = { format: 1, surfaces: [], ...(namedIn(req.mi, "normal") ? { shapes: true } : {}) };
  const mask = namedIn(req.mi, "mask");
  if (mask && fs.existsSync(onDisk(req.archive, mask))) fs.copyFileSync(onDisk(req.archive, mask), path.join(dir, "mask.mlmask"));
  else if (mask) kept.gameMask = mask;
  for (const s of new Set(req.surfaces.map((x) => x.replace(/\//g, "\\")))) {
    const file = onDisk(req.archive, s);
    if (!s || !fs.existsSync(file)) continue;
    const as = `${kept.surfaces.length}.mltemplate`;
    fs.copyFileSync(file, path.join(dir, "surfaces", as));
    const beside = (isOwnSurfacePath(s) ? endsBeside(req.archive, s) : []).map((end) => ({ end, file: `${kept.surfaces.length}${end}` }));
    for (const b of beside) fs.copyFileSync(besideIn(req.archive, s, b.end), path.join(dir, "surfaces", b.file));
    kept.surfaces.push({ path: s, file: as, ...(beside.length ? { beside } : {}) });
  }
  fs.writeFileSync(path.join(dir, "setup.json"), JSON.stringify(req.setup));
  fs.writeFileSync(path.join(dir, "material.json"), JSON.stringify(req.mi));
  fs.writeFileSync(path.join(dir, "kept.json"), JSON.stringify(kept, null, 2));
  return id;
}

/** Removes the kept edits that neither `records` nor anything else of the item's names any more. */
export function dropUnusedEdits(raw: string, records: (PartMaterials | undefined)[]): void {
  const used = new Set(records.flatMap((r) => Object.values(r?.parts ?? {})).flatMap((c) => (c.kind === "edited" ? [c.files] : [])));
  if (!fs.existsSync(editsDir(raw))) return;
  for (const d of fs.readdirSync(editsDir(raw))) if (!used.has(d)) fs.rmSync(path.join(editsDir(raw), d), { recursive: true, force: true });
}

/** An edited material on a part of the mesh in a project: its files written beside the mesh, the part's entry pointed at them. */
export async function putEdited(req: { raw: string; archive: string; mesh: string; material: string; bridge: Bridge; choice: EditedChoice; /** The part's own normal map as a game texture, asked for when it lies under the layers. */ normal: () => Promise<string | undefined> }): Promise<{ written: string[]; mi: string; notes: string[] }> {
  const dir = editedDir(req.raw, req.choice.files);
  if (!fs.existsSync(path.join(dir, "kept.json"))) throw new Error("the files of its edit are gone from the Desk");
  const read = (f: string): Json => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const kept = read("kept.json") as Kept;
  const base = `${partFolder(req.mesh)}\\${req.material.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "part"}`;
  const setup = `${base}.mlsetup`, mi = `${base}.mi`, ownMask = `${base}.mlmask`;
  const written = [setup, mi];
  fs.mkdirSync(path.dirname(onDisk(req.archive, mi)), { recursive: true });
  let mask = kept.gameMask;
  if (!mask) {
    fs.copyFileSync(path.join(dir, "mask.mlmask"), onDisk(req.archive, ownMask));
    written.push((mask = ownMask));
  } else fs.rmSync(onDisk(req.archive, ownMask), { force: true });
  for (const s of kept.surfaces) {
    // Only a copy EDGEmat made of a game surface, beside the game's: never a path that would leave the project.
    if (!isOwnSurfacePath(s.path) || s.path.split(/[\\/]/).includes("..")) continue;
    await mergeOwnSurface(req.bridge, path.join(dir, "surfaces", path.basename(s.file)), onDisk(req.archive, s.path));
    written.push(s.path);
    // A made surface's name carries what it was made from, so a file the project has is the same one.
    for (const b of s.beside ?? []) {
      const texture = TextureEnd.test(b.end);
      if (!texture && !RecordEnd.test(b.end)) continue;
      const from = path.join(dir, "surfaces", path.basename(b.file)), to = besideIn(req.archive, s.path, b.end);
      if (!fs.existsSync(to) && fs.existsSync(from)) {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
      }
      if (texture && fs.existsSync(to)) written.push(s.path.replace(/\.mltemplate$/i, "") + b.end);
    }
  }
  await req.bridge.fromJson(onDisk(req.archive, setup), { json: JSON.stringify(read("setup.json")) });
  const json = read("material.json");
  nameIn(json, "setup", setup);
  nameIn(json, "mask", mask);
  const normal = kept.shapes ? await req.normal() : undefined;
  nameIn(json, "normal", normal);
  await req.bridge.fromJson(onDisk(req.archive, mi), { json: JSON.stringify(json) });
  for (const f of await applyMaterial(req.bridge, req.archive, req.mesh, req.material, mi)) if (!written.includes(f)) written.push(f);
  return { written, mi, notes: kept.shapes && !normal ? ["its own bolts and seams couldn't be put under it"] : [] };
}
