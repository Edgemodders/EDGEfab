// A worn prop as an item V equips (plan.md, "Wearables", FW2): a Desk prop with a place on V (wear.json, Fit on Body)
// goes into a project as the prop and as an item. Made the way the game makes its own glasses (read 2026-12-31):
//   record (TweakXL) > factory row (ArchiveXL) > .ent, an appearance per body and camera > .app > a mesh per body.
//
// Each body's mesh is the prop's own model moved to its place on that body, every point on the bones its spot names, as
// the game stores worn things. Its materials and looks are copied from the prop's mesh once that is finished, so game
// materials, weathering and decals come along and nothing is made twice. Each look is an item of its own.
//
// Two slots in every record: one of the game's own first, so the item works by itself, and Equipment-EX's last, which is
// the one Equipment-EX goes by (the last of placementSlots). The game has no slot for a wrist, a belt or a finger.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { AddError, type AddRequest, type AddResult, type ProjectFolders } from "./addToProject";
import { slug } from "./config";
import { bodyBones, DollBodies, type DollBody, type V3, type WornBone } from "./doll";
import { onDisk } from "./gamePath";
import { readPrepared } from "./prepare";
import { iconOf } from "./partMaterials";
import { encodePng, type Pixels } from "./pixels";
import { propRecords } from "./projectProps";
import { quiet } from "./quiet";
import { readRecord } from "./record";
import { readWear, turned, wearOutOfDate, wearProp, WearSpots, type WearPlace, type WearRecord } from "./wear";
import { readWeather } from "./weather";
import { giveScript } from "./wornGive";

type Json = any;
const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const rp = (v: string, flags = "Default") => (v ? { DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: flags } : { DepotPath: { $type: "ResourcePath", $storage: "uint64", $value: "0" }, Flags: flags });
const value = (v: Json) => String(v && typeof v === "object" && "$value" in v ? v.$value : v);
const game = (...p: string[]) => p.join("\\");

/** The game's own files a worn item is shaped on: V's aviators, and the entity every pair of glasses hangs on. */
const SeedMesh = "base\\characters\\garment\\player_equipment\\head\\h1_007_specs__aviators\\h1_007_pwa_specs__aviators.mesh";
const SeedApp = "base\\characters\\appearances\\player\\items\\head\\f1_glasses_01.app";
const SeedPart = "base\\characters\\garment\\player_equipment\\head\\h1_007_pwa_specs__aviators.ent";
const SeedEnt = "base\\gameplay\\items\\equipment\\face\\player_face_item.ent";

// ---- the slots -----------------------------------------------------------------------------------------------

/** Equipment-EX's slots, by its own names (read from Equipment-EX as installed, 2026-12-31). */
export const ExtraSlots: Record<string, string> = {
  Head: "Head", Balaclava: "Balaclava", Mask: "Mask", Glasses: "Glasses", Eyes: "Eyes", EyeLeft: "Left eye", EyeRight: "Right eye", Wreath: "Wreath",
  EarLeft: "Left ear", EarRight: "Right ear", Neckwear: "Neckwear", NecklaceTight: "Tight necklace", NecklaceShort: "Short necklace", NecklaceLong: "Long necklace",
  TorsoUnder: "Torso, under", TorsoInner: "Torso, inner", TorsoMiddle: "Torso, middle", TorsoOuter: "Torso, outer", TorsoAux: "Torso, over all", Back: "Back", Waist: "Waist",
  ShoulderLeft: "Left shoulder", ShoulderRight: "Right shoulder", ElbowLeft: "Left elbow", ElbowRight: "Right elbow", WristLeft: "Left wrist", WristRight: "Right wrist",
  Hands: "Hands", HandLeft: "Left hand", HandRight: "Right hand", HandPropLeft: "In the left hand", HandPropRight: "In the right hand", FingersLeft: "Left fingers", FingersRight: "Right fingers",
  ThighLeft: "Left thigh", ThighRight: "Right thigh", KneeLeft: "Left knee", KneeRight: "Right knee", AnkleLeft: "Left ankle", AnkleRight: "Right ankle",
};

const SpotSlots: Record<string, string> = {
  "left wrist": "WristLeft", "right wrist": "WristRight", "left hip": "Waist", "right hip": "Waist", "belt front": "Waist", "belt back": "Waist", eyes: "Glasses", head: "Head",
  "left ear": "EarLeft", "right ear": "EarRight", neck: "NecklaceShort", chest: "TorsoAux", back: "Back", "left upper arm": "ShoulderLeft", "right upper arm": "ShoulderRight",
  "left thigh": "ThighLeft", "right thigh": "ThighRight", "left ring finger": "FingersLeft", "right ring finger": "FingersRight",
};

export interface WornSlots {
  /** The record it is made from, whose slot it takes without Equipment-EX. */
  base: string;
  /** That slot, in words. */
  baseWords: string;
  /** Equipment-EX's, without its `OutfitSlots.`. */
  extra: string;
  extraWords: string;
}

/** The slots a worn prop takes: its spot's, or the one the modder picked. */
export function wornSlots(r: Pick<WearRecord, "spot" | "item">): WornSlots {
  const extra = r.item?.slot && ExtraSlots[r.item.slot] ? r.item.slot : SpotSlots[r.spot] ?? "Glasses";
  const head = r.spot === "head";
  return { base: head ? "Items.GenericHeadClothing" : "Items.GenericFaceClothing", baseWords: head ? "a hat" : "glasses", extra, extraWords: ExtraSlots[extra] };
}

/** Worn on the head itself. The game keeps its face and head clothing in a group of its own (the record's
 * useHeadgearGarmentAggregator), and in first person a change to one of them leaves the others undrawn: a ring or a
 * watch in it was gone once V changed glasses (FW3, run 14). So only what is on the head stays in that group. */
const OnHead = new Set(["eyes", "head", "left ear", "right ear"]);

/** A slot from words: "left wrist", "WristLeft", "OutfitSlots.WristLeft". */
export function findSlot(words: string): string {
  const plain = (s: string) => s.toLowerCase().replace(/^outfitslots\./, "").replace(/[^a-z]/g, "");
  const hit = Object.entries(ExtraSlots).find(([id, title]) => plain(id) === plain(words) || plain(title) === plain(words));
  if (!hit) throw new AddError(`Equipment-EX has no slot called ${words}. It has: ${Object.values(ExtraSlots).join("; ")}.`);
  return hit[0];
}

/** Not drawn in first person: V's own eyes would look out of it. As the game's glasses, whose first person look is empty. */
/** In first person the game draws V's arms, and what is on them, in a layer over the world; V's legs stand in the world.
 * A thing left in the world is hidden behind the arm it is on. Both arms take the sleeves' layer: the left arm has one
 * of its own (renderPlaneLeftArm), but there a part on metal_base isn't drawn (seen in the game, FW3's runs 3 to 5). */
const layerOf = (spot: string) => (/^(left|right) (wrist|ring finger|upper arm)$|^(chest|back|neck)$/.test(spot) ? "renderPlane" : "None");
const NotInFirstPerson = new Set(["eyes", "head", "left ear", "right ear", "neck"]);

// ---- the mesh ------------------------------------------------------------------------------------------------

/** The prop's model where it sits on a body, skinned to the spot's bones. */
async function writeWornModel(from: string, out: string, place: WearPlace, middle: V3, joints: [string, number][]): Promise<string[]> {
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(from), root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0], buffer = root.listBuffers()[0];
  const nodes = root.listNodes().filter((n) => n.getMesh());
  const skin = doc.createSkin("Armature");
  for (const [bone] of joints) {
    const j = doc.createNode(bone);
    skin.addJoint(j);
    scene.addChild(j);
  }
  const move = (v: V3): V3 => {
    const t = turned(place.turn, [(v[0] - middle[0]) * place.size, (v[1] - middle[1]) * place.size, (v[2] - middle[2]) * place.size]);
    return [t[0] + place.at[0], t[1] + place.at[1], t[2] + place.at[2]];
  };
  const order: string[] = [];
  for (const n of nodes) {
    n.setSkin(skin);
    for (const prim of n.getMesh()!.listPrimitives()) {
      order.push(prim.getMaterial()?.getName() ?? "");
      const count = prim.getAttribute("POSITION")!.getCount();
      for (const [name, by] of [["POSITION", move], ["NORMAL", (v: V3) => turned(place.turn, v)], ["TANGENT", (v: V3) => turned(place.turn, v)]] as const) {
        const a = prim.getAttribute(name);
        if (!a) continue;
        // Its own copy: two primitives may share one.
        const wide = a.getElementSize(), to = new Float32Array(count * wide), e: number[] = [];
        for (let i = 0; i < count; i++) {
          a.getElement(i, e);
          to.set(by([e[0], e[1], e[2]]), i * wide);
          if (wide > 3) to[i * wide + 3] = e[3];
        }
        prim.setAttribute(name, doc.createAccessor().setType(a.getType()).setArray(to).setBuffer(buffer));
      }
      const j = new Uint16Array(count * 4), w = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) joints.forEach(([, weight], k) => {
        j[i * 4 + k] = k;
        w[i * 4 + k] = weight;
      });
      prim.setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(j).setBuffer(buffer));
      prim.setAttribute("WEIGHTS_0", doc.createAccessor().setType("VEC4").setArray(w).setBuffer(buffer));
    }
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
  return order;
}

/** A mesh with these bones and no others, for the import to fill: it takes only joints the mesh there already has. */
function withBones(json: Json, bones: WornBone[]): Json {
  const out = structuredClone(json), root = out.Data.RootChunk;
  root.boneNames = bones.map((b) => cn(b.name));
  root.boneRigMatrices = bones.map((b) => b.matrix);
  root.boneVertexEpsilons = bones.map(() => 0.05);
  root.lodBoneMask = bones.map(() => 7);
  root.renderResourceBlob.Data.header.bonePositions = bones.map((b) => ({ $type: "Vector4", W: 1, X: b.at[0], Y: b.at[1], Z: b.at[2] }));
  return out;
}

const Materials = ["materialEntries", "localMaterialBuffer", "localMaterialInstances", "preloadLocalMaterialInstances", "externalMaterials", "preloadExternalMaterials"];

/** Handle ids made new, from `next` on: two parts of two files in one. */
function newHandles<T>(json: T, next: { id: number }): T {
  const ids = new Map<string, string>();
  const walk = (v: Json): Json => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => {
      if ((k !== "HandleId" && k !== "HandleRefId") || typeof x !== "string") return [k, walk(x)];
      if (!ids.has(x)) ids.set(x, String(next.id++));
      return [k, ids.get(x)];
    }));
  };
  return walk(json);
}
const afterHandles = (json: Json) => ({ id: Math.max(0, ...[...JSON.stringify(json).matchAll(/"Handle(?:Ref)?Id":"(\d+)"/g)].map((m) => Number(m[1]))) + 1 });

/**
 * Gives a worn mesh the prop mesh's materials and looks. Its submeshes come in the prop's order when it was made from the
 * same model; a game prop's decals aren't on the Desk, so there each takes the place of the one wearing its material.
 */
export function dressMesh(worn: Json, prop: Json, order: string[], shadows: boolean): string[] {
  const to = worn.Data.RootChunk, from = prop.Data.RootChunk, next = afterHandles(worn);
  for (const k of Materials) if (k in from) to[k] = newHandles(from[k], next);
  const first = ((from.appearances?.[0]?.Data?.chunkMaterials ?? []) as Json[]).map(value);
  const chunks = to.renderResourceBlob.Data.header.renderChunkInfos as Json[];
  const at = chunks.map((_, i) => (first.length === chunks.length ? i : first.indexOf(order[i])));
  if (at.some((i) => i < 0)) throw new AddError("The prop's mesh has parts its model on the Desk hasn't, so they can't be matched.");
  to.appearances = newHandles((from.appearances as Json[]).map((a) => ({ ...a, Data: { ...a.Data, chunkMaterials: at.map((i) => a.Data.chunkMaterials[i]) } })), next);
  const header = to.renderResourceBlob.Data.header;
  // The import leaves every level of detail at 0 m: each from a little further off, as the game's watches.
  header.renderLODs = (header.renderLODs as number[]).map((_, i) => [0, 3, 8, 16][i] ?? 16 * (i - 2));
  if (shadows) for (const c of chunks) c.renderMask = "MCF_RenderInScene, MCF_RenderInShadows";
  return (to.appearances as Json[]).map((a) => value(a.Data.name));
}

// ---- the icon ------------------------------------------------------------------------------------------------

/** An icon's side: the game draws one as large as its own pixels (on a 4K screen), and its own are at most this. */
const IconSize = 160;
/** The square of the sheet each icon has to itself, so the texture's sides stay powers of two. */
const IconCell = 256;
/** The game's setup for its item icons' textures, as EDGEhack's own icons have it (seen in the game). */
const UiTexture = { group: "TEXG_Generic_UI", compression: "TCM_QualityColor", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false };

function sheetOf(icons: Pixels[]): { sheet: Pixels; rects: { Left: number; Top: number; Right: number; Bottom: number }[] } {
  let across = 1;
  while (across * across < icons.length) across *= 2;
  const size = across * IconCell, data = new Uint8Array(size * size * 4);
  const rects = icons.map((p, n) => {
    const x0 = (n % across) * IconCell, y0 = Math.floor(n / across) * IconCell;
    for (let y = 0; y < IconSize; y++) data.set(p.data.subarray(y * IconSize * 4, (y + 1) * IconSize * 4), ((y0 + y) * size + x0) * 4);
    return { Left: x0 / size, Top: y0 / size, Right: (x0 + IconSize) / size, Bottom: (y0 + IconSize) / size };
  });
  return { sheet: { width: size, height: size, data }, rects };
}

function atlasJson(texture: string, parts: { name: string; rect: Record<string, number> }[]): Json {
  const mapped = parts.map((p) => ({ $type: "inkTextureAtlasMapper", clippingRectInPixels: { $type: "Rect", bottom: 0, left: 0, right: 0, top: 0 }, clippingRectInUVCoords: { $type: "RectF", ...p.rect }, partName: cn(p.name) }));
  const slot = (t: string) => ({ $type: "inkTextureSlot", parts: t ? mapped : [], slices: [], texture: rp(t, "Soft") });
  return resource({
    $type: "inkTextureAtlas", activeTexture: "StaticTexture", cookingPlatform: "PLATFORM_PC", dynamicTexture: rp("", "Soft"),
    dynamicTextureSlot: { $type: "inkDynamicTextureSlot", parts: [], texture: rp("", "Soft") }, isSingleTextureMode: 1, parts: [], slices: [],
    slots: { Elements: [slot(texture), slot(texture), slot("")] }, texture: rp("", "Soft"), textureResolution: "UltraHD_3840_2160",
  });
}

/** A component's id of its own, the same each time it is made. V wears several items at once, and a part copied from the
 * game's glasses with its id would share it with them and with every other item. */
const componentId = (...of: string[]) => String((1n << 60n) + BigInt(`0x${crypto.createHash("sha1").update(of.join("|")).digest("hex").slice(0, 15)}`));

/** The part a definition is built from, in this look. */
function partsOf(ent: string | undefined, component: string, look: string): Json {
  if (!ent) return { partsValues: [], partsOverrides: [] };
  const still = { $type: "Transform", orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 }, position: { $type: "Vector4", W: 0, X: 0, Y: 0, Z: 0 } };
  return {
    partsValues: [{ $type: "appearanceAppearancePart", resource: rp(ent, "Soft") }],
    partsOverrides: [{
      $type: "appearanceAppearancePartOverrides", partResource: rp(ent, "Soft"),
      componentsOverrides: [{ $type: "appearancePartComponentOverrides", acceptDismemberment: 1, chunkMask: "18446744073709551615", componentName: cn(component), initialTransform: still, meshAppearance: cn(look), useCustomTransform: 0, visualScale: { $type: "Vector3", X: 0, Y: 0, Z: 0 } }],
    }],
  };
}

const resource = (root: Json): Json => ({ Header: { WolvenKitVersion: "8.16.0", WKitJsonVersion: "0.0.9", GameVersion: 2500, DataType: "CR2W" }, Data: { Version: 195, BuildVersion: 0, RootChunk: root, EmbeddedFiles: [] } });

// ---- into the project ----------------------------------------------------------------------------------------

export interface WornItem {
  /** What V is given: `Items.<mod>_<name>`. */
  record: string;
  title: string;
  /** The mesh appearance it shows. */
  look: string;
  icon: string;
}

/** Kept in the prop's record in the project; the shared files are made again from every prop's. */
export interface WornRecord {
  spot: string;
  slots: WornSlots;
  entityName: string;
  ent: string;
  app: string;
  atlas: string;
  meshes: Partial<Record<DollBody, string>>;
  items: WornItem[];
  description?: string;
  /** false: the mod gives V the item some other way, so it is left out of the script (wornGive.ts). */
  give?: boolean;
  /** Its own files, from the project's folder. */
  files: string[];
}

export interface WornResult extends WornRecord {
  notes: string[];
  /** The files every worn item of the project shares: ArchiveXL's, TweakXL's, the texts, the factory. */
  shared: string[];
}

const Codes: Record<DollBody, { mesh: string; app: string; template: string }> = { female: { mesh: "pwa", app: "w", template: "Female" }, male: { mesh: "pma", app: "m", template: "Male" } };

const readJson = async (call: BridgeCall, file: string): Promise<Json> => {
  const r = (await call("cr2w.fileToJson", { file })) as { json?: string | null };
  if (!r?.json) throw new AddError(`REDbridge couldn't read ${path.basename(file)}.`);
  return JSON.parse(r.json);
};
const writeJson = async (call: BridgeCall, outFile: string, json: Json): Promise<void> => {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await call("cr2w.fromJson", { outFile, json: JSON.stringify(json) });
  if (!fs.existsSync(outFile)) throw new AddError(`REDbridge didn't write ${path.basename(outFile)}.`);
};

/** Takes away these folders where they are empty, one that still holds something stays (rmdir refuses it). */
const dropEmpty = (dirs: Iterable<string>) => {
  for (const d of dirs) try {
    fs.rmdirSync(d);
  } catch {
    // not empty, or gone already
  }
};

/** The last add's worn files, read before a new add writes over its record. */
export function lastWorn(record: string): WornRecord | undefined {
  try {
    return (JSON.parse(fs.readFileSync(record, "utf8")) as { worn?: WornRecord }).worn;
  } catch {
    return undefined;
  }
}

/** Once the prop is in the project: the item V equips from it, or the last one taken out when it is no longer worn. */
export async function addWorn(req: AddRequest, added: AddResult, before: WornRecord | undefined): Promise<WornResult | undefined> {
  const { project, call } = req, log = req.log ?? (() => undefined);
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, ""), raw = path.join(req.item, "source", "raw", itemName);
  const wear = readWear(raw), prepared = readPrepared(raw);
  const gone = (keep: Set<string>) => {
    for (const f of before?.files ?? []) {
      const file = path.resolve(project.dir, f);
      if (!keep.has(file.toLowerCase()) && file.startsWith(path.resolve(project.dir) + path.sep)) fs.rmSync(file, { force: true });
    }
    dropEmpty(new Set((before?.files ?? []).map((f) => path.dirname(path.resolve(project.dir, f))).filter((d) => path.basename(d) === "worn")));
  };
  if (!wear || !prepared || !DollBodies.some((b) => wear.bodies[b])) {
    if (before) {
      gone(new Set());
      await writeWornShared(project, call);
    }
    return undefined;
  }

  const spot = WearSpots.find((s) => s.id === wear.spot)!, slots = wornSlots(wear), notes: string[] = [];
  const name = path.win32.basename(added.mesh, ".mesh"), propFolder = path.win32.dirname(added.mesh), folder = game(propFolder, "worn");
  const mod = added.mesh.split("\\")[0], id = `${mod}_${name}`;
  const title = wear.item?.title?.trim() || readRecord<{ name?: string }>(req.item).name || name;
  const files = new Set<string>();
  const at = (p: string) => onDisk(project.archive, p);
  const wrote = (f: string) => void files.add(path.relative(project.dir, f).split(path.sep).join("/"));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-worn-"));
  try {
    const fromGame = async (p: string): Promise<Json> => {
      const out = path.join(work, path.win32.basename(p) + ".json");
      await call("cr2w.toJson", { path: p, outFile: out });
      return JSON.parse(fs.readFileSync(out, "utf8"));
    };
    const [seed, app, ent, partEnt, propMesh] = [await fromGame(SeedMesh), await fromGame(SeedApp), await fromGame(SeedEnt), await fromGame(SeedPart), await readJson(call, at(added.mesh))];

    // 1. A mesh per body.
    const model = added.raw && fs.existsSync(added.raw) ? added.raw : prepared.glb;
    const middle = [0, 1, 2].map((i) => (wear.box.min[i] + wear.box.max[i]) / 2) as V3;
    if (await wearOutOfDate(req.item)) {
      // The box it was placed with is what the place means, but another model may sit differently.
      const now = await wearProp(req.item);
      for (let i = 0; i < 3; i++) middle[i] = (now.min[i] + now.max[i]) / 2;
      notes.push("The model changed since it was put on V: look at it in Fit on Body.");
    }
    const shadows = wear.spot !== "eyes", meshes: WornRecord["meshes"] = {};
    let appearances: string[] = [];
    for (const body of DollBodies) {
      const place = wear.bodies[body];
      if (!place) {
        notes.push(`It has no place on V's ${body} body, so it doesn't show on it: Fit on Body puts it there.`);
        continue;
      }
      log(`Making it for V's ${body} body`);
      const all = await bodyBones(call, body), bones = Object.keys(spot.joints).map((b) => all.get(b));
      if (bones.some((b) => !b)) throw new AddError(`V's ${body} body has no bone ${Object.keys(spot.joints).filter((b) => !all.has(b)).join(", ")}.`);
      const mesh = game(folder, `${name}_${Codes[body].mesh}.mesh`), glb = onDisk(project.raw, mesh.replace(/mesh$/, "glb"));
      const order = await writeWornModel(model, glb, place, middle, Object.entries(spot.joints));
      await writeJson(call, at(mesh), withBones(seed, bones as WornBone[]));
      // keep: into the mesh just written, whose bones it takes.
      const r = (await call("project.import", { file: glb, rawDir: project.raw, archiveDir: project.archive, keep: true })) as { ok?: boolean };
      if (!r?.ok) throw new AddError(`REDbridge didn't make the mesh for V's ${body} body.`);
      const json = await readJson(call, at(mesh));
      appearances = dressMesh(json, propMesh, order, shadows);
      await writeJson(call, at(mesh), json);
      meshes[body] = mesh;
      wrote(glb);
      wrote(at(mesh));
    }

    // 2. An item for the prop's own look, and for each weathered one.
    const made = new Set(added.looks.filter((l) => l.parts.length || l.decals.length).map((l) => l.appearance));
    const items: WornItem[] = [{ record: `Items.${id}`, title, look: appearances[0], icon: id }];
    for (const look of appearances.slice(1)) {
      if (!made.has(look)) continue;
      const words = look.startsWith(`${name}_`) ? look.slice(name.length + 1) : look;
      items.push({ record: `Items.${mod}_${look}`, title: `${title} (${words.replace(/_/g, " ")})`, look, icon: `${mod}_${look}` });
    }

    // 3. The .app, an appearance per item, body and camera; the .ent that names them.
    const appPath = game(folder, `${name}.app`), entPath = game(folder, `${name}_worn.ent`);
    const defs = app.Data.RootChunk.appearances as Json[];
    const shown = defs.find((d) => value(d.Data.name) === "basic_01_w")?.Data, empty = defs.find((d) => value(d.Data.name) === "basic_01_w_fpp")?.Data;
    const part = (shown?.compiledData?.Data?.Chunks as Json[] | undefined)?.find((c) => c.$type === "entSkinnedMeshComponent");
    if (!shown || !empty || !part) throw new AddError("The game's glasses aren't as EDGEfab knows them: EDGEfab needs an update for this version of the game.");
    // The game builds what V wears from the parts a definition names, not from its own components: with no part, an
    // item equips and nothing is drawn. So: a part entity per body, holding its mesh.
    const shade = shadows ? "Always" : "Never", partName = (body: DollBody) => `${id}_${Codes[body].mesh}`, parts: WornRecord["meshes"] = {};
    for (const body of DollBodies) {
      const mesh = meshes[body];
      if (!mesh) continue;
      const json = structuredClone(partEnt), root = json.Data.RootChunk, skin = (root.components as Json[]).find((c) => c.$type === "entSkinnedMeshComponent");
      if (!skin) throw new AddError("The game's glasses aren't as EDGEfab knows them: EDGEfab needs an update for this version of the game.");
      // Every component in it, the one the mesh hangs on too: each of the game's clothes has its own ids there.
      (root.components as Json[]).forEach((c, i) => (c.id = componentId(partName(body), "part", String(i))));
      Object.assign(skin, { name: cn(partName(body)), mesh: rp(mesh), meshAppearance: cn(items[0].look), castShadows: shade, castLocalShadows: shade, renderingPlaneAnimationParam: cn(layerOf(wear.spot)) });
      root.resolvedDependencies = [rp(mesh, "Soft")];
      // Its cooked copy (compiledData) stays as it is here, since its handles are named there; REDbridge makes it again.
      const file = mesh.replace(/mesh$/, "ent");
      await writeJson(call, at(file), json);
      parts[body] = file;
      wrote(at(file));
    }
    const next = { id: 0 }, definitions: Json[] = [], templates: Json[] = [];
    const sample = (ent.Data.RootChunk.appearances as Json[])[0];
    items.forEach((it) => {
      for (const body of DollBodies) for (const camera of ["TPP", "FPP"]) {
        const mesh = meshes[body], own = `${it.icon}_${Codes[body].app}${camera === "FPP" ? "_fpp" : ""}`;
        const see = mesh && (camera === "TPP" || !NotInFirstPerson.has(wear.spot));
        const component = see && { ...structuredClone(part), name: cn(partName(body)), id: componentId(own), mesh: rp(mesh), meshAppearance: cn(it.look), castShadows: shade, castLocalShadows: shade, renderingPlaneAnimationParam: cn(layerOf(wear.spot)) };
        const def = { ...structuredClone(empty), name: cn(own), components: component ? [component] : [], resolvedDependencies: see ? [rp(mesh, "Soft")] : [], ...partsOf(see ? parts[body] : undefined, partName(body), it.look) };
        delete def.compiledData;
        definitions.push(newHandles({ HandleId: "def", Data: def }, next));
        templates.push({ ...structuredClone(sample), name: cn(`${it.icon}_&${Codes[body].template}&${camera}`), appearanceName: cn(own), appearanceResource: rp(appPath, "Soft") });
      }
    });
    const appRoot = { ...app.Data.RootChunk, appearances: definitions, DismWoundConfig: { $type: "entdismembermentWoundsConfigSet", Configs: [] } };
    await writeJson(call, at(appPath), { ...app, Data: { ...app.Data, RootChunk: appRoot } });
    ent.Data.RootChunk.appearances = templates;
    await writeJson(call, at(entPath), ent);
    wrote(at(appPath));
    wrote(at(entPath));

    // 4. The icons: the prop drawn by itself, each look in its own colors.
    log("Drawing its icon");
    const plain = (await wearProp(req.item)).file;
    const icons: Pixels[] = [];
    for (const it of items) {
      const own = lookView(raw, itemName, it.look.slice(name.length + 1));
      icons.push(await iconOf(own && fs.existsSync(own) ? own : plain, IconSize));
    }
    const { sheet, rects } = sheetOf(icons), xbm = game(folder, `${name}_icons.xbm`), atlas = game(folder, `${name}_icons.inkatlas`);
    const png = onDisk(project.raw, xbm.replace(/xbm$/, "png"));
    fs.writeFileSync(png, encodePng(sheet));
    const r = (await call("project.import", { file: png, rawDir: project.raw, archiveDir: project.archive, texture: UiTexture })) as { ok?: boolean };
    if (!r?.ok || !fs.existsSync(at(xbm))) throw new AddError("REDbridge didn't make the icon's texture.");
    await writeJson(call, at(atlas), atlasJson(xbm, items.map((it, i) => ({ name: it.icon, rect: rects[i] }))));
    for (const f of [png, at(xbm), at(atlas)]) wrote(f);

    // 5. Into the prop's record, then what all the project's worn items share.
    const record: WornRecord = { spot: wear.spot, slots, entityName: `${id}_worn`, ent: entPath, app: appPath, atlas, meshes, items, description: wear.item?.description?.trim() || undefined, give: req.giveWorn ?? before?.give ?? true, files: [...files] };
    gone(new Set([...files].map((f) => path.resolve(project.dir, f).toLowerCase())));
    const kept = JSON.parse(fs.readFileSync(added.record, "utf8")) as { files?: string[] };
    fs.writeFileSync(added.record, JSON.stringify({ ...kept, worn: record, files: [...new Set([...(kept.files ?? []), ...files])] }, null, 2));
    const shared = await writeWornShared(project, call);
    notes.unshift(
      `V can wear it${items.length > 1 ? `, in ${items.length} looks, an item each` : ""}: ${items.map((i) => i.record).join(", ")}.`,
      `It goes in Equipment-EX's ${slots.extraWords.toLowerCase()} slot; without Equipment-EX it takes the place of ${slots.baseWords}. It needs ArchiveXL and TweakXL${record.give ? ", and redscript for the script" : ""}.`,
      record.give ? "The mod's script gives V each item once, a few seconds after a save loads." : "No script gives it to V: your mod does, or the game's console.",
    );
    if (added.motion?.length) notes.push("What moves by itself stands still on V.");
    return { ...record, notes, shared };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** A look's preview on the Desk, for its icon. */
function lookView(raw: string, itemName: string, suffix: string): string | undefined {
  const view = readWeather(raw).looks.find((l) => l.appearance === `${itemName}_${suffix}`)?.view;
  return view ? path.join(raw, view) : undefined;
}

// ---- what a project's worn items share -------------------------------------------------------------------------

const sharedFiles = (project: ProjectFolders, mod: string) => ({
  xl: path.join(project.dir, "source", "resources", `${slug(project.name, "mod")}.edgefab_items.archive.xl`),
  yaml: path.join(project.dir, "source", "resources", "r6", "tweaks", mod, "edgefab_items.yaml"),
  script: path.join(project.dir, "source", "resources", "r6", "scripts", mod, "edgefab_items.reds"),
  factory: game(mod, "edgefab", "items.csv"),
  texts: game(mod, "edgefab", "items.en-us.json"),
});

export interface WornInProject extends WornRecord {
  mod: string;
  file: string;
}

/** Every worn item EDGEfab put in a project, by the props' records; one whose entity is gone is left out. */
export function wornInProject(project: { dir: string; raw: string; archive: string }): WornInProject[] {
  const out: WornInProject[] = [];
  for (const file of propRecords(project.raw)) {
    const worn = lastWorn(file);
    if (worn?.ent && fs.existsSync(onDisk(project.archive, worn.ent))) out.push({ ...worn, mod: worn.ent.split("\\")[0], file });
  }
  return out.sort((a, b) => a.entityName.localeCompare(b.entityName));
}

/** TweakXL's records, in YAML. */
export function wornYaml(worn: WornInProject[]): string {
  const lines = [
    "# Made by EDGEfab: what V can wear. Each takes one of the game's slots, and Equipment-EX's when that is installed.",
    "# V is given each by edgefab_items.reds, or in the game's console: Game.AddToInventory(\"<the item>\", 1)",
  ];
  for (const w of worn) for (const it of w.items) {
    const key = it.record.replace(/^Items\./, "");
    lines.push(
      `${it.record}:`, `  $base: ${w.slots.base}`, ...(OnHead.has(w.spot) ? [] : ["  useHeadgearGarmentAggregator: false"]), `  entityName: ${w.entityName}`, `  appearanceName: ${it.icon}_`, `  displayName: LocKey#${key}_name`, ...(w.description ? [`  localizedDescription: LocKey#${key}_about`] : []),
      "  quality: Quality.Rare", "  placementSlots:", `    - !append OutfitSlots.${w.slots.extra}`, "  icon:", `    atlasResourcePath: ${w.atlas}`, `    atlasPartName: ${it.icon}`,
    );
  }
  return lines.join("\n") + "\n";
}

/** ArchiveXL's file, TweakXL's records, the script that gives V each item, the texts and the factory, made again from every worn item in the project. */
export async function writeWornShared(project: ProjectFolders, call: BridgeCall): Promise<string[]> {
  const all = wornInProject(project), mods = [...new Set(all.map((w) => w.mod))].sort(), out: string[] = [];
  const xl = sharedFiles(project, "").xl;
  // Mods whose last worn item went: their files go too. Only files of EDGEfab's own names.
  const tweaks = path.join(project.dir, "source", "resources", "r6", "tweaks");
  for (const m of fs.existsSync(tweaks) ? fs.readdirSync(tweaks) : []) {
    const f = sharedFiles(project, m);
    if (mods.includes(m) || !fs.existsSync(f.yaml)) continue;
    const files = [f.yaml, f.script, onDisk(project.archive, f.factory), onDisk(project.archive, f.texts)];
    for (const file of files) fs.rmSync(file, { force: true });
    dropEmpty(new Set(files.map((x) => path.dirname(x))));
  }
  if (!all.length) {
    fs.rmSync(xl, { force: true });
    return out;
  }
  for (const mod of mods) {
    const mine = all.filter((w) => w.mod === mod), f = sharedFiles(project, mod);
    const rows = mine.map((w) => [w.entityName, w.ent, "true"]);
    await writeJson(call, onDisk(project.archive, f.factory), resource({ $type: "C2dArray", compiledData: rows, compiledHeaders: ["name", "path", "preload"], cookingPlatform: "PLATFORM_PC", data: rows, headers: ["name", "path", "preload"] }));
    // primaryKey 0: ArchiveXL makes the key from the secondary one, as EDGEfab's car looks have it (seen in the game).
    const text = (key: string, words: string) => ({ $type: "localizationPersistenceOnScreenEntry", femaleVariant: words, maleVariant: "", primaryKey: "0", secondaryKey: key });
    const entries = mine.flatMap((w) => w.items.flatMap((it) => {
      const key = it.record.replace(/^Items\./, "");
      return [text(`${key}_name`, it.title), ...(w.description ? [text(`${key}_about`, w.description)] : [])];
    }));
    await writeJson(call, onDisk(project.archive, f.texts), resource({ $type: "JsonResource", cookingPlatform: "PLATFORM_None", root: { HandleId: "0", Data: { $type: "localizationPersistenceOnScreenEntries", entries } } }));
    fs.mkdirSync(path.dirname(f.yaml), { recursive: true });
    fs.writeFileSync(f.yaml, wornYaml(mine));
    const given = mine.filter((w) => w.give !== false).flatMap((w) => w.items);
    if (given.length) {
      fs.mkdirSync(path.dirname(f.script), { recursive: true });
      fs.writeFileSync(f.script, giveScript(mod, given));
      out.push(path.relative(project.dir, f.script));
    } else {
      fs.rmSync(f.script, { force: true });
      dropEmpty([path.dirname(f.script), path.dirname(path.dirname(f.script))]);
    }
    out.push(...[onDisk(project.archive, f.factory), onDisk(project.archive, f.texts), f.yaml].map((x) => path.relative(project.dir, x)));
  }
  const list = (key: (m: string) => string, indent: string) => mods.map((m) => `${indent}- ${key(m)}`);
  fs.mkdirSync(path.dirname(xl), { recursive: true });
  fs.writeFileSync(xl, ["# Made by EDGEfab: what V can wear.", "factories:", ...list((m) => sharedFiles(project, m).factory, "  "), "localization:", "  onscreens:", "    en-us:", ...list((m) => sharedFiles(project, m).texts, "      ")].join("\n") + "\n");
  out.push(path.relative(project.dir, xl));
  return out;
}
