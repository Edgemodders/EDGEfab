// FSd, a building into the world (plan.md, "Buildings"): a building of the Desk stood at a place in the city, in a
// REDcode project, the game's files left as they are.
//
// | What | Written |
// |---|---|
// | The pieces | An EDGEbuilder scene (its docs/scene.md, format 1) in source\scenes: every piece where it stands in the city, |
// |            | in one group, so EDGEbuilder opens it in the game, moves it and bakes it again |
// | The base | Its own walls again below the ground, a row or more, so no gap shows where the street slopes |
// | The solid | One unseen box of its size, under the ground to the roof: only one piece in nine stops anything by itself. |
// |           | A mesh with a box as its physics, baked solid, which the game takes (EDGEbuilder's round 3, EDGEfab's props) |
// | Weathering | A copy of each weathered piece's mesh with one more look per part of the building it stands in: the piece's |
// |            | own layers with the weathering's on top (.mlsetup), and a mask set (.mlmask) |
// | The bake | REDbridge's sector.build, into the same files as EDGEbuilder's Bake tab |
//
// No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { Document, NodeIO } from "@gltf-transform/core";
import { bridgeOver, setupToJson, type BridgeCall } from "@edgemodders/edgemat-core";
import { DefaultTemplate, fitMesh, onDisk, toGame, type Box, type ProjectFolders } from "./addToProject";
import { layOutBuilding, Sides, type BuildingPart, type Side } from "./building";
import { buildingName, readBuilding, type BuildingRecord } from "./buildingItem";
import { wearPiece, wearPlan } from "./buildingWeather";
import { slug } from "./config";
import { ChunkInvisible } from "./decal";
import { KitError, kitsDir, readKit } from "./kit";
import { readFaces } from "./kitFaces";
import { decode, encodePng } from "./pixels";
import { edgematDir, keepMeshes, trianglesOf, type MeshInfo, type PieceTriangles } from "./placed";
import { quiet } from "./quiet";
import { readRecord } from "./record";
import { ensureLibrary, readGameJson } from "./vehicle";
import { upscale } from "./weather";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Vec3 = [number, number, number];

const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const rp = (v: string, flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: flags });
const val = (x: Json) => (x && typeof x === "object" && "$value" in x ? x.$value : x);

/** Where a building stands: the foot of its front wall's middle, and which way it is turned. */
export interface CityPlace {
  /** Metres in the city: x east, y north, z up. */
  at: Vec3;
  /** Degrees, turning left seen from above. 0: its front faces south. The way V looks when facing its front. */
  turn: number;
}

/** Rows of its own walls under the ground. */
export const MostBase = 4;

export interface PlaceBuildingRequest {
  /** The building on the Desk (<name>.building.asset). */
  folder: string;
  project: ProjectFolders;
  call: BridgeCall;
  /** Left out: where it stands in the project now, moved in EDGEbuilder or not. */
  at?: Vec3;
  turn?: number;
  /** Rows of wall under the ground, each a storey: as last time, else 1; 0 on flat paving. */
  base?: number;
  /** False: the scene only; EDGEbuilder bakes it. */
  bake?: boolean;
  /** Place it anew although its pieces were changed by hand in the scene since. */
  force?: boolean;
  mod?: string;
  version: string;
  log?: (line: string) => void;
}

export interface PlaceBuildingResult extends CityPlace {
  name: string;
  title: string;
  /** Files, in full. */
  scene: string;
  record: string;
  /** The game path of the baked sector; undefined when it wasn't baked. */
  sector?: string;
  /** What to pack with it, relative to the project. */
  files: string[];
  pieces: number;
  /** Meshes of the building's own: weathered copies, and the solid. */
  meshes: number;
  /** Of the weathered pieces' places, how many were in the project already as they should be, so they weren't made again. */
  kept: number;
  base: number;
  /** Metres: how far from it the pieces are seen. */
  seen: number;
  replaced: boolean;
  /** A road's traffic lane runs through it; undefined when REDbridge can't say (before 0.26). */
  onRoad?: boolean;
  notes: string[];
}

/** Its pieces in the scene were moved, changed or removed by hand since EDGEfab wrote them. */
export class SceneChanged extends KitError {
  constructor(public readonly changed: number, title: string) {
    super(`${changed} ${changed === 1 ? "piece" : "pieces"} of ${title} ${changed === 1 ? "was" : "were"} changed by hand in its scene. Placing it again puts ${changed === 1 ? "it" : "them"} back.`);
  }
}

interface SceneObject {
  id: string;
  kind: string;
  resource?: string;
  appearance?: string;
  solid?: boolean;
  props?: Json;
  transform: { position: number[]; rotation: number[]; scale: number[] };
  streaming?: { primary?: number; secondary?: number };
  ref?: string;
  group?: string;
  meta?: Json;
  [k: string]: unknown;
}
interface SceneFile {
  format: number;
  name: string;
  groups?: { id: string; name: string; parent: string | null }[];
  objects: SceneObject[];
  worldEdits?: unknown[];
  [k: string]: unknown;
}

/** One building's record in a project, beside its files in source\raw. */
export interface PlacedBuilding extends CityPlace {
  kind: "building";
  format: 1;
  name: string;
  asset: { id: string; name: string; license?: unknown };
  words: string[];
  plan: BuildingRecord["plan"];
  base: number;
  /** Relative to the project folder. */
  scene: string;
  sector?: string;
  /** Each object EDGEfab wrote: its file, look and place from the building's middle, to know a hand's change. */
  pieces: Record<string, PieceAt>;
  files: string[];
  onRoad?: boolean;
  /** Its weathered pieces as they were written, so the next placing makes only what changed. Left out before 2026-12-31. */
  worn?: WornRecord;
  added: string;
}

type Worn = Parameters<typeof addLook>[3];
interface WornRecord {
  /** By `mesh@look@zone`: what it was baked from (WearPlan's key), its materials and their files. */
  places: Record<string, { key: string; full?: boolean; worn: Worn; files: string[] }>;
  /** By the copy's game path: what its looks were made from. */
  meshes: Record<string, string>;
  /** Each file's hash as written: one changed by hand or gone is made again. */
  stamps: Record<string, string>;
}

// ---- places ----------------------------------------------------------------------------------------------------------

const round = (n: number, to = 1000) => Math.round(n * to) / to + 0;
const spin = (deg: number): [number, number, number, number] => [0, 0, round(Math.sin((deg * Math.PI) / 360), 1e7), round(Math.cos((deg * Math.PI) / 360), 1e7)];
const turnOf = (q: number[]) => (((2 * Math.atan2(q[2], q[3]) * 180) / Math.PI) % 360 + 360) % 360;
const level = ([x, y]: number[], deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};

/** An object as it stands from the building's middle: its mesh and look, then metres, degrees and scale. */
export type PieceAt = [string, ...number[]];
function fromMiddle(o: SceneObject, middle: { at: number[]; turn: number }): PieceAt {
  const p = o.transform.position, q = o.transform.rotation, [x, y] = level([p[0] - middle.at[0], p[1] - middle.at[1]], -middle.turn);
  return [`${(o.resource ?? "").replace(/\//g, "\\").toLowerCase()} ${o.appearance ?? "default"}`, ...[x, y, p[2] - middle.at[2], turnOf(q) - middle.turn, q[0] * 100, q[1] * 100, ...o.transform.scale].map((v) => round(v))];
}
/** The same place, within what a scene moved and turned as a whole is rounded to. */
const sameAt = (a: PieceAt, b: PieceAt) =>
  a.length === b.length && a.every((v, i) => (i === 0 ? v === b[0] : i === 4 ? Math.abs((((v as number) - (b[4] as number)) % 360 + 540) % 360 - 180) < 0.5 : Math.abs((v as number) - (b[i] as number)) < (i < 4 ? 0.03 : 0.5) && (i < 7 || Math.abs((v as number) - (b[i] as number)) < 0.005)));

/** A few numbers in any writing ("-1450.2, 1210 19.5 90"): a place, and a turn when there is a fourth. */
export function readPlace(words: string): { at: Vec3; turn?: number } | undefined {
  const n = [...words.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  if (n.length < 3 || n.length > 4 || n.some((v) => !Number.isFinite(v))) return undefined;
  return { at: [n[0], n[1], n[2]], ...(n.length === 4 ? { turn: n[3] } : {}) };
}

// ---- the building's own shape -----------------------------------------------------------------------------------------

/** How far each side's wall stands out of the building's line, and how high its roof is, from the pieces themselves. */
export function shellOf(parts: BuildingPart[], tris: Map<string, PieceTriangles[]>, plan: BuildingRecord["plan"]): { out: Record<Side, number>; top: number } {
  const out = { front: 0, right: 0, back: 0, left: 0 };
  const line: Record<Side, [Vec3, number]> = { front: [[0, -1, 0], plan.depth / 2], right: [[1, 0, 0], plan.width / 2], back: [[0, 1, 0], plan.depth / 2], left: [[-1, 0, 0], plan.width / 2] };
  let top = 0;
  const each = (p: BuildingPart, f: (q: Vec3[], n: Vec3, area: number) => void) => {
    const [sx, sy, sz] = p.scale ?? [1, 1, 1];
    for (const { points } of tris.get(p.mesh) ?? []) for (let i = 0; i + 8 < points.length; i += 9) {
      const q = [0, 3, 6].map((k): Vec3 => {
        const [x, y] = level([points[i + k] * sx, points[i + k + 1] * sy], p.turn ?? 0);
        return [x + p.at[0], y + p.at[1], points[i + k + 2] * sz + p.at[2]];
      });
      const a = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], b = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
      const n: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n);
      if (l > 0) f(q, [n[0] / l, n[1] / l, n[2] / l], l / 2);
    }
  };
  for (const s of Sides) {
    const [dir, at] = line[s], by = new Map<number, number>();
    for (const p of parts) {
      if (!p.slot.startsWith(`${s} `) || !["wall", "window", "door", "shop"].includes(p.role)) continue;
      each(p, (q, n, area) => {
        // Either winding: only how far out the flat of the wall is counts.
        if (Math.abs(n[0] * dir[0] + n[1] * dir[1]) < 0.95) return;
        const d = q.reduce((t, v) => t + v[0] * dir[0] + v[1] * dir[1], 0) / 3 - at;
        if (d > -0.3 && d < 1.2) by.set(Math.round(d * 20), (by.get(Math.round(d * 20)) ?? 0) + area);
      });
    }
    const all = [...by.values()].reduce((t, v) => t + v, 0);
    // The outermost flat that is a good part of the wall; sills and pipes stand out of it.
    out[s] = (Math.max(0, ...[...by].filter(([, area]) => area > all * 0.12).map(([d]) => d)) || 0) / 20;
  }
  for (const p of parts) if (p.role === "roof") each(p, (q, n) => {
    if (Math.abs(n[2]) > 0.9) top = Math.max(top, q[0][2]);
  });
  return { out, top };
}

/** A box as a model WolvenKit's import takes. */
async function boxGlb(file: string, { center, half }: Box): Promise<void> {
  const doc = new Document().setLogger(quiet), buffer = doc.createBuffer();
  const pos: number[] = [], nor: number[] = [], tan: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const axis of [0, 1, 2]) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, n = [0, 0, 0], t = [0, 0, 0], first = pos.length / 3;
    n[axis] = side;
    t[u] = 1;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0];
      p[axis] = side * half[axis];
      p[u] = a * half[u];
      p[v] = b * half[v];
      // The game's axes to glTF's.
      pos.push(p[0] + center[0], p[2] + center[2], -(p[1] + center[1]));
      nor.push(n[0], n[2], -n[1]);
      tan.push(t[0], t[2], -t[1], 1);
      uv.push((a + 1) / 2, (b + 1) / 2);
    }
    idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + first));
  }
  const acc = (type: "VEC2" | "VEC3" | "VEC4", a: number[]) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", pos)).setAttribute("NORMAL", acc("VEC3", nor)).setAttribute("TANGENT", acc("VEC4", tan)).setAttribute("TEXCOORD_0", acc("VEC2", uv))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(idx)).setBuffer(buffer)).setMaterial(doc.createMaterial("solid"));
  const name = "submesh_00_LOD_1";
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await new NodeIO().setLogger(quiet).write(file, doc);
}

/** One more look on a mesh: `from` with some of its materials given a setup and a mask set of their own. */
export function addLook(json: Json, from: string, look: string, worn: { entry: string; name: string; setup: string; mask: string }[]): void {
  const m = json.Data.RootChunk;
  const src = (m.appearances as Json[]).find((a) => val(a.Data?.name) === from);
  if (!src) throw new KitError(`The mesh has no look ${from}.`);
  // Old meshes keep their materials in the preload list; a new one goes where the mesh's own are.
  const old = !m.localMaterialBuffer?.materials?.length && m.preloadLocalMaterialInstances?.length;
  if (!old && !m.localMaterialBuffer?.materials) m.localMaterialBuffer = { ...(m.localMaterialBuffer ?? { $type: "meshLocalMaterialHeader" }), materials: [] };
  const local: Json[] = old ? m.preloadLocalMaterialInstances.map((h: Json) => h.Data) : m.localMaterialBuffer.materials;
  let handle = Math.max(0, ...[...JSON.stringify(json).matchAll(/"HandleId":\s*"(\d+)"/g)].map((x) => Number(x[1]))) + 1;
  const renamed = new Map<string, string>();
  for (const w of worn) {
    const e = (m.materialEntries as Json[]).find((x) => val(x.name) === w.entry);
    if (!e) continue;
    const isLocal = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
    const inst: Json = isLocal
      ? structuredClone(local[e.index])
      : { ...(local[0] ? structuredClone(local[0]) : { $type: "CMaterialInstance", cookingPlatform: "PLATFORM_None", enableMask: 0, metadata: null, resourceVersion: 4, audioTag: cn("None") }), baseMaterial: rp(val((m.externalMaterials?.[e.index] ?? m.preloadExternalMaterials?.[e.index])?.DepotPath) ?? ""), values: [] };
    inst.values ??= [];
    for (const [key, type, file] of [["MultilayerSetup", "rRef:Multilayer_Setup", w.setup], ["MultilayerMask", "rRef:Multilayer_Mask", w.mask]]) {
      const kv = inst.values.find((x: Json) => x && key in x);
      if (kv) kv[key] = rp(file);
      else inst.values.push({ $type: type, [key]: rp(file) });
    }
    const index = local.length;
    if (old) m.preloadLocalMaterialInstances.push({ HandleId: String(handle++), Data: inst });
    if (old) local.push(inst);
    else m.localMaterialBuffer.materials.push(inst);
    m.materialEntries.push({ $type: "CMeshMaterialEntry", index, isLocalInstance: 1, name: cn(w.name) });
    renamed.set(w.entry, w.name);
  }
  const app = structuredClone(src);
  app.HandleId = String(handle);
  app.Data.name = cn(look);
  app.Data.chunkMaterials = ((src.Data.chunkMaterials ?? []) as Json[]).map((c) => cn(renamed.get(val(c)) ?? val(c)));
  m.appearances.push(app);
}

// ---- a project's buildings ---------------------------------------------------------------------------------------------

const recordIn = (project: Pick<ProjectFolders, "raw">, mod: string, name: string) => onDisk(project.raw, toGame(mod, "buildings", name, `${name}.edgefab.json`));

/** The buildings EDGEfab stood in the city in a project. */
export function projectBuildings(project: Pick<ProjectFolders, "raw">): (PlacedBuilding & { record: string })[] {
  const out: (PlacedBuilding & { record: string })[] = [];
  const names = (dir: string) => {
    try {
      return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
  };
  for (const mod of names(project.raw)) for (const name of names(path.join(project.raw, mod, "buildings"))) {
    const record = path.join(project.raw, mod, "buildings", name, `${name}.edgefab.json`);
    try {
      const r = JSON.parse(fs.readFileSync(record, "utf8")) as PlacedBuilding;
      if (r.kind === "building") out.push({ ...r, record });
    } catch {
      // not one of them
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const readScene = (file: string): SceneFile | undefined => {
  if (!fs.existsSync(file)) return undefined;
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8")) as SceneFile;
    if (Array.isArray(s.objects)) return s;
  } catch {
    // said below
  }
  throw new KitError(`${path.basename(file)} in the project isn't a scene EDGEfab can read. Move it away, then place the building again.`);
};

/** The building's middle as its scene has it now, and how many of its pieces a hand changed since they were written. */
function sceneNow(scene: SceneFile | undefined, last: PlacedBuilding | undefined): { middle?: { at: number[]; turn: number }; changed: number } {
  if (!scene || !last) return { changed: 0 };
  const by = new Map(scene.objects.map((o) => [o.id, o])), solid = by.get("solid");
  if (!solid) return { changed: Object.keys(last.pieces).length };
  const middle = { at: solid.transform.position, turn: turnOf(solid.transform.rotation) };
  let changed = 0;
  for (const [id, was] of Object.entries(last.pieces)) {
    const o = by.get(id);
    if (!o || !sameAt(fromMiddle(o, middle), was)) changed++;
  }
  return { middle, changed };
}

/** EDGEbuilder's own mark of what a bake was made from (its bakeHash), so its Bake tab knows this bake is current. */
const bakeHash = (objects: SceneObject[]) =>
  createHash("sha256").update(JSON.stringify(objects.filter((o) => Bakeable.has(o.kind)).map((o) => [o.id, o.kind, o.resource ?? "", o.appearance ?? "", o.transform, o.streaming ?? null, o.ref ?? "", o.props ?? null, ...(o.kind === "mesh" && o.solid ? ["solid"] : [])]))).digest("hex").slice(0, 16);
const Bakeable = new Set(["mesh", "entity", "light"]);

const inProject = (project: ProjectFolders, f: string): string | undefined => {
  const file = path.resolve(onDisk(project.dir, f));
  return file.startsWith(path.resolve(project.dir) + path.sep) ? file : undefined;
};

// ---- placing ----------------------------------------------------------------------------------------------------------

/** Place in the City: a building of the Desk stood at a place, in a project, and baked. */
export async function placeBuilding(req: PlaceBuildingRequest): Promise<PlaceBuildingResult> {
  const log = req.log ?? (() => undefined);
  const b = readBuilding(req.folder);
  const asset = readRecord<{ id: string; name: string; license?: unknown }>(req.folder);
  // It, or the project, renamed since: it keeps the folder and names its files have there, or it would stand there twice.
  const there = projectBuildings(req.project).find((x) => x.asset.id === asset.id);
  const name = there?.name ?? slug(buildingName(req.folder), "building"), mod = there ? path.relative(req.project.raw, there.record).split(path.sep)[0] : slug(req.mod ?? req.project.name, "mod");
  const title = asset.name ?? name, folder = toGame(mod, "buildings", name);
  const notes: string[] = [];

  // 1. What is there from before: where it stands, and what a hand did to it.
  const recordFile = recordIn(req.project, mod, name);
  let last: PlacedBuilding | undefined;
  if (fs.existsSync(recordFile)) {
    last = JSON.parse(fs.readFileSync(recordFile, "utf8")) as PlacedBuilding;
    if (last.asset.id !== asset.id) throw new KitError(`${req.project.name} has another building called ${name} from EDGEfab. Rename this one on the Desk first.`);
  }
  const base = Math.round(req.base ?? last?.base ?? 1);
  if (!(base >= 0 && base <= MostBase)) throw new KitError(`A building goes 0 to ${MostBase} storeys under the ground.`);
  const sceneFile = path.join(req.project.dir, "source", "scenes", `${name}.scene.json`);
  const scene = readScene(sceneFile);
  // One EDGEfab left when it took the building out holds only what the modder added to it.
  if (scene && !last && !(scene.generator as Json)?.name?.startsWith?.("EDGEfab")) throw new KitError(`${req.project.name} already has a scene called ${name}. Rename the building on the Desk, or the scene in EDGEbuilder.`);
  const now = sceneNow(scene, last);
  if (now.changed && !req.force) throw new SceneChanged(now.changed, title);
  if (!req.at && !now.middle && !last) throw new KitError("Say where it stands: the spot at the middle of its front, as x, y and z in the city.");
  if (req.at && !(req.at.length === 3 && req.at.every((v) => Number.isFinite(v) && Math.abs(v) < 20_000))) throw new KitError("A place in the city is three numbers, x, y and z in metres.");
  if (req.turn !== undefined && !Number.isFinite(req.turn)) throw new KitError("The turn is a number of degrees.");

  // 2. The pieces' own shapes, and the row for under the ground.
  log("reading its pieces");
  const store = kitsDir(), kit = await readKit(req.call, b.plan.kit, { log }), faces = await readFaces(req.call, kit, { log });
  const row = layOutBuilding(kit, faces, b.plan).base;
  const depth = row.length ? -Math.min(...row.filter((p) => p.role !== "glass").map((p) => p.at[2])) : 0;
  const under = Array.from({ length: base }, (_, i) => row.map((p): BuildingPart => ({ ...p, slot: i ? `${p.slot} ${i + 1}` : p.slot, name: `${p.name} ${i + 1}`, at: [p.at[0], p.at[1], p.at[2] - i * depth] }))).flat();
  if (base && !row.length) notes.push(`${kit.title} has no plain wall to go under the ground: on a slope a gap may show.`);
  const parts = [...b.parts, ...under];
  const infos = await keepMeshes(req.call, parts.map((p) => p.mesh), store, { log, notes });
  const tris = new Map<string, PieceTriangles[]>();
  for (const m of infos.keys()) tris.set(m, await trianglesOf(store, m));
  const { out, top } = shellOf(b.parts, tris, b.plan);

  // 3. Where it stands.
  const turn = round(((((req.turn ?? now.middle?.turn ?? last?.turn ?? 0) % 360) + 360) % 360), 100);
  const front = b.plan.depth / 2 + out.front;
  let middle: Vec3;
  if (req.at || !now.middle) {
    const at = req.at ?? last!.at, [dx, dy] = level([0, front], turn);
    middle = [at[0] + dx, at[1] + dy, at[2]];
  } else {
    // Turned where it stands: about its front's middle, as it is placed.
    const [ox, oy] = level([0, -front], now.middle.turn), [dx, dy] = level([0, front], turn);
    middle = [now.middle.at[0] + ox + dx, now.middle.at[1] + oy + dy, now.middle.at[2]];
  }
  const [fx, fy] = level([0, -front], turn);
  const at: Vec3 = [round(middle[0] + fx), round(middle[1] + fy), round(middle[2])];

  const rel = (f: string) => path.relative(req.project.dir, f).split(path.sep).join("/");
  const written = new Set<string>();
  const work = path.join(store, `placing-${process.pid}-${Date.now().toString(36)}`);
  const write = async (gamePath: string, json: Json) => {
    const file = onDisk(req.project.archive, gamePath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await req.call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
    written.add(rel(file));
  };
  let meshes = 0, kept = 0;
  const wornNow: WornRecord = { places: {}, meshes: {}, stamps: {} }, before = last?.worn;
  const stamp = (f: string) => {
    const file = inProject(req.project, f);
    return file && fs.existsSync(file) ? createHash("sha1").update(fs.readFileSync(file)).digest("hex") : undefined;
  };
  const asWritten = (files: string[]) => files.every((f) => !!before?.stamps[f] && stamp(f) === before.stamps[f]);
  try {
    // 4. The weathered pieces.
    const wears = new Map<string, { mesh: string; look: string }>();
    let placeOf: (p: BuildingPart) => string | undefined = () => undefined;
    if (b.plan.weathering) {
      const bridge = bridgeOver(req.call), { lib, error } = await ensureLibrary(bridge, log);
      if (!lib) throw new KitError(`Its weathering needs EDGEmat's material library, which couldn't be built (${error}).`);
      const dir = edgematDir(store);
      const chunksOf = (mesh: string, look: string) => {
        const a = (infos.get(mesh) as MeshInfo).appearances;
        return a.get(look) ?? a.get("default") ?? [...a.values()][0] ?? [];
      };
      const plan = await wearPlan({ store, infos, lib }, b.parts, b.plan.weathering);
      placeOf = plan.placeOf;
      const stems = new Map<string, string>(), looks = new Map<string, { own: string; look: string; worn: Worn }[]>();
      const stemOf = (mesh: string) => {
        const has = stems.get(mesh);
        if (has) return has;
        const s = slug(path.win32.basename(mesh, ".mesh"), "piece"), n = [...stems.values()].filter((x) => x === s || x.startsWith(`${s}_v`)).length;
        stems.set(mesh, n ? `${s}_v${n + 1}` : s);
        return stems.get(mesh)!;
      };
      let n = 0, crowded = 0;
      for (const place of plan.groups.keys()) {
        n++;
        const { rep, key } = plan.of(place), stem = stemOf(rep.mesh), zone = place.slice(place.lastIndexOf("@") + 1);
        const own = infos.get(rep.mesh)!.appearances.has(rep.look) ? rep.look : "default", look = slug(`worn_${own}_${zone}`, "worn");
        // Named by what it is baked from, so it has the same name and can stay when other pieces come or go.
        const stub = `${zone}_${key.slice(0, 6)}`, was = before?.places[place];
        let worn: Worn = [], files: string[] = [], full = false;
        if (was?.key === key && was.worn.every((w) => w.setup.startsWith(toGame(folder, "materials", stub))) && asWritten(was.files)) {
          ({ worn, files, full = false } = was);
          for (const f of files) written.add(f);
          kept++;
        } else {
          log(`weathering its pieces, ${n} of ${plan.groups.size}`);
          ({ full } = await wearPiece({ bridge, lib, dir, store, infos, chunksOf }, plan, place, b.plan.weathering, async (m) => {
            // Short: the name stands in the path twice, and Windows stops at 260 letters.
            const file = `${stub}${worn.length ? `_${worn.length + 1}` : ""}`, setup = toGame(folder, "materials", `${file}.mlsetup`), mask = toGame(folder, "materials", `${file}.mlmask`);
            await write(setup, setupToJson(m.setup));
            files.push(rel(onDisk(req.project.archive, setup)));
            for (const f of await writeMasks(req, folder, file, m.masks.files)) {
              written.add(rel(f));
              files.push(rel(f));
            }
            worn.push({ entry: m.use.name, name: `${m.use.name}_${look}`, setup, mask });
          }));
        }
        wornNow.places[place] = { key, ...(full ? { full } : {}), worn, files };
        for (const f of files) wornNow.stamps[f] = stamp(f)!;
        if (full) crowded++;
        if (!worn.length) continue;
        looks.set(rep.mesh, [...(looks.get(rep.mesh) ?? []), { own, look, worn }]);
        wears.set(place, { mesh: toGame(folder, `${stem}.mesh`), look });
      }
      for (const [mesh, list] of looks) {
        const to = toGame(folder, `${stems.get(mesh)}.mesh`), file = rel(onDisk(req.project.archive, to)), from = createHash("sha1").update(JSON.stringify([mesh, list])).digest("hex");
        if (before?.meshes[to] === from && asWritten([file])) written.add(file);
        else {
          const json = await readGameJson(req.call, mesh, work);
          for (const l of list) addLook(json, l.own, l.look, l.worn);
          await write(to, json);
        }
        wornNow.meshes[to] = from;
        wornNow.stamps[file] = stamp(file)!;
        meshes++;
      }
      if (crowded) notes.push(`${crowded} of its pieces had no room for every kind of weathering: a game material holds 20 layers.`);
    }

    // 5. The solid.
    log("making it solid");
    const w = b.plan.width / 2, d = b.plan.depth / 2, foot = -Math.max(1, base * depth), roof = top || b.height;
    const box: Box = {
      center: [(out.right - out.left) / 2, (out.back - out.front) / 2, (roof + foot) / 2],
      half: [w + (out.right + out.left) / 2, d + (out.back + out.front) / 2, (roof - foot) / 2],
    };
    const solid = toGame(folder, `${name}_solid.mesh`), glb = onDisk(req.project.raw, toGame(folder, `${name}_solid.glb`)), solidFile = onDisk(req.project.archive, solid);
    await boxGlb(glb, box);
    written.add(rel(glb));
    fs.rmSync(solidFile, { force: true });
    const imported = (await req.call("project.import", { file: glb, rawDir: req.project.raw, archiveDir: req.project.archive, keep: false, template: DefaultTemplate })) as { ok: boolean };
    const read = imported?.ok && fs.existsSync(solidFile) ? ((await req.call("cr2w.fileToJson", { file: solidFile })) as { json: string | null }) : undefined;
    if (!read?.json) throw new KitError("REDbridge did not make the building's solid.");
    const sj = JSON.parse(read.json);
    fitMesh(sj, ["solid"], ["solid"], "none", box);
    const inst = sj.Data.RootChunk.localMaterialBuffer?.materials?.[0] ?? sj.Data.RootChunk.preloadLocalMaterialInstances?.[0]?.Data;
    // Hidden by its picture's empty alpha, which counts only with the mask on (as a prop's hidden decals).
    Object.assign(inst, { baseMaterial: rp(ChunkInvisible), values: [], enableMask: 1 });
    await write(solid, sj);
    meshes++;

    // 6. The scene: its objects in place of the last ones, whatever else the modder put in it kept.
    const seen = Math.round(Math.min(800, Math.max(300, 24 * Math.max(b.plan.width, b.plan.depth, b.height))) / 10) * 10;
    const group = `edgefab_${asset.id.replace(/[^a-z0-9]/gi, "").slice(0, 8)}`, ids = new Set<string>(["solid"]);
    const idOf = (p: BuildingPart) => {
      const stem = `${p.slot}${["glass", "behind", "balcony"].includes(p.role) ? ` ${p.role}` : ""}`.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      let id = stem;
      for (let i = 2; ids.has(id); i++) id = `${stem}_${i}`;
      ids.add(id);
      return id;
    };
    const object = (id: string, mesh: string, look: string, p: { at: number[]; turn?: number; scale?: number[] }, far: number, more: Partial<SceneObject> = {}): SceneObject => {
      const [x, y] = level(p.at, turn);
      return {
        id, kind: "mesh", resource: mesh, appearance: look, ...more,
        transform: { position: [round(middle[0] + x, 1e4), round(middle[1] + y, 1e4), round(middle[2] + p.at[2], 1e4)], rotation: spin((p.turn ?? 0) + turn), scale: p.scale ? p.scale.map((v) => round(v, 1e5)) : [1, 1, 1] },
        streaming: { primary: far, secondary: far }, group, meta: { edgefab: asset.id },
      };
    };
    const mine = [
      // REDbridge (0.25) fits the game's own static collision to its bounds. Not `solid: true`: that is a destructible
      // node, and the game broke one whole when cars drove into it (EDGEweb's run, 2026-12-31).
      object("solid", solid, "default", { at: [0, 0, 0] }, 200, { props: { collision: "box" } }),
      ...parts.filter((p) => infos.has(p.mesh)).map((p) => {
        const wear = wears.get(placeOf(p) ?? "");
        const own = infos.get(p.mesh)!.appearances.has(p.look) ? p.look : "default";
        return object(idOf(p), wear?.mesh ?? p.mesh, wear?.look ?? own, p, seen);
      }),
    ];
    const others = (scene?.objects ?? []).filter((o) => !(last && o.id in last.pieces));
    for (const o of others) if (mine.some((m) => m.id === o.id)) throw new KitError(`The scene has an object of yours called ${o.id}, a name EDGEfab gives the building's own. Rename it in EDGEbuilder first.`);
    const next: SceneFile = {
      ...(scene ?? {}), format: scene?.format ?? 1, name: scene?.name ?? name,
      generator: { name: "EDGEfab", version: req.version },
      groups: [...(scene?.groups ?? []).filter((g) => g.id !== group), { id: group, name: title, parent: scene?.groups?.find((g) => g.id === group)?.parent ?? null }],
      objects: [...mine, ...others],
    };
    fs.mkdirSync(path.dirname(sceneFile), { recursive: true });
    fs.writeFileSync(`${sceneFile}.tmp`, JSON.stringify(next, null, 1));
    fs.renameSync(`${sceneFile}.tmp`, sceneFile);
    written.add(rel(sceneFile));

    // 7. The bake, where EDGEbuilder's Bake tab puts it.
    let sector: string | undefined;
    if (req.bake !== false && next.worldEdits?.length) notes.push("The scene also changes the game's own objects, so EDGEbuilder bakes it: open it there, then Bake.");
    else if (req.bake !== false) {
      log("baking it into the city");
      const input = { format: 1, name: next.name, groups: next.groups, objects: next.objects.filter((o) => Bakeable.has(o.kind)).map(({ meta: _meta, entityId: _entity, ...o }) => o) };
      const built = (await req.call("sector.build", { project: req.project.dir, scene: input, root: req.project.archive })) as { name: string; sector: string | null; block: string | null; xl: string | null; sectorPath: string | null; nodes: number; streamingBox: Json; warnings: string[] };
      if (!built?.sector || !built.xl) throw new KitError("REDbridge didn't bake the building.");
      sector = built.sectorPath ?? undefined;
      const bakeRecord = path.join(req.project.raw, "edgebuilder", `${built.name}.bake.json`);
      fs.mkdirSync(path.dirname(bakeRecord), { recursive: true });
      fs.writeFileSync(bakeRecord, JSON.stringify({ slug: built.name, name: next.name, file: sceneFile, hash: bakeHash(next.objects), objects: built.nodes, date: new Date().toISOString(), box: built.streamingBox ?? undefined, needs: [] }, null, 2));
      for (const f of [built.sector, built.block, built.xl, bakeRecord]) if (f) written.add(rel(f));
      for (const w of new Set(built.warnings ?? [])) if (!/has no collision data|the scene's bounds are used/.test(w)) notes.push(w);
      const baked = (await req.call("sector.nodes", { path: sector, root: req.project.archive, limit: 10000 }).catch(() => undefined)) as { items?: { kind: string }[] } | undefined;
      if (baked?.items && !baked.items.some((x) => x.kind === "worldCollisionNode")) notes.push("V can walk through it: making it solid needs REDbridge 0.25 or later.");
      const skipped = next.objects.length - input.objects.length;
      if (skipped) notes.push(`${skipped} of the scene's other objects can't be baked (people).`);
    }

    // 8. Cars. Reading the lanes takes some ten seconds, so only for a new place or size.
    const stays = last && last.turn === turn && last.at.every((v, i) => v === at[i]) && last.plan.width === b.plan.width && last.plan.depth === b.plan.depth;
    let onRoad = stays ? last!.onRoad : undefined;
    if (onRoad === undefined) {
      log("looking for traffic");
      onRoad = await onTraffic(req.call, middle, turn, box);
    }
    if (onRoad) notes.push("A traffic lane runs through it: cars will drive into its wall. Move it off the road.");

    // 9. The record, and what the last placing wrote that this one didn't.
    const files = [...written, rel(recordFile)];
    const record: PlacedBuilding = {
      kind: "building", format: 1, name, asset: { id: asset.id, name: title, ...(asset.license ? { license: asset.license } : {}) }, words: b.words, plan: b.plan, at, turn, base,
      scene: rel(sceneFile), ...(sector ? { sector } : {}), ...(onRoad === undefined ? {} : { onRoad }), pieces: Object.fromEntries(mine.map((o) => [o.id, fromMiddle(o, { at: middle, turn })])), files, ...(b.plan.weathering ? { worn: wornNow } : {}), added: new Date().toISOString(),
    };
    fs.mkdirSync(path.dirname(recordFile), { recursive: true });
    fs.writeFileSync(recordFile, JSON.stringify(record, null, 1));
    const keep = new Set(files.map((f) => f.toLowerCase()));
    for (const f of last?.files ?? []) {
      const file = keep.has(f.toLowerCase()) ? undefined : inProject(req.project, f);
      if (file) fs.rmSync(file, { force: true });
    }
    return { name, title, at, turn, scene: sceneFile, record: recordFile, sector, files, pieces: mine.length - 1, meshes, kept, base, seen, replaced: !!last, ...(onRoad === undefined ? {} : { onRoad }), notes };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Whether a road's lane (not a pavement's) runs through a box stood at a place; undefined when REDbridge can't say. */
export async function onTraffic(call: BridgeCall, middle: Vec3, turn: number, box: Box): Promise<boolean | undefined> {
  const reach = Math.hypot(box.half[0] + Math.abs(box.center[0]), box.half[1] + Math.abs(box.center[1])) + 4;
  let lanes: { points: number[][]; width: number; flags: string[] }[];
  try {
    lanes = ((await call("traffic.lanes", { box: { min: [middle[0] - reach, middle[1] - reach, middle[2] - 3], max: [middle[0] + reach, middle[1] + reach, middle[2] + 3] } })) as { lanes: typeof lanes }).lanes;
  } catch {
    return undefined; // REDbridge before 0.26
  }
  return lanes.some((l) => {
    if (!l.flags.includes("Road")) return false;
    // A car is about two metres wide, whatever the lane is.
    const inside = (p: number[]) => {
      const [x, y] = level([p[0] - middle[0], p[1] - middle[1]], -turn);
      return Math.abs(p[2] - middle[2]) < 3 && Math.abs(x - box.center[0]) < box.half[0] + 1 && Math.abs(y - box.center[1]) < box.half[1] + 1;
    };
    return l.points.some((p, i) => {
      const q = l.points[i + 1] ?? p, n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5));
      return Array.from({ length: n + 1 }, (_, k) => p.map((v, a) => v + ((q[a] - v) * k) / n)).some(inside);
    });
  });
}

/** A mask set of the building's own: every layer at the largest one's size (REDbridge #29), imported as an .mlmask. */
async function writeMasks(req: Pick<PlaceBuildingRequest, "call" | "project">, folder: string, name: string, layers: string[]): Promise<string[]> {
  const raw = onDisk(req.project.raw, toGame(folder, "materials")), dir = path.join(raw, `${name}_layers`), out: string[] = [];
  const pictures = layers.map((f) => decode(fs.readFileSync(f), "image/png"));
  const size = Math.max(...pictures.map((p) => Math.max(p.width, p.height)));
  fs.mkdirSync(dir, { recursive: true });
  const names = pictures.map((p, i) => {
    // Named _0, _1, ...: WolvenKit adds a white layer 0 of its own when the first file's name doesn't end in _0.
    const f = `${name}_layers/${name}_${i}.png`;
    fs.writeFileSync(path.join(raw, f), encodePng(p.width === size && p.height === size ? p : upscale(p, size)));
    out.push(path.join(raw, f));
    return f;
  });
  const list = path.join(raw, `${name}.masklist`), mask = onDisk(req.project.archive, toGame(folder, "materials", `${name}.mlmask`));
  fs.writeFileSync(list, names.join("\n"));
  fs.rmSync(mask, { force: true });
  await req.call("project.import", { file: list, rawDir: req.project.raw, archiveDir: req.project.archive });
  if (!fs.existsSync(mask)) throw new KitError(`REDbridge didn't make the mask set ${name}.mlmask.`);
  return [...out, list, mask];
}

/** Take Out of the City: everything a placing wrote, out of the project; what the modder added to its scene stays. */
export function takeOutBuilding(project: ProjectFolders, nameOrId: string): { title: string; removed: number; kept: number } {
  const b = projectBuildings(project).find((x) => x.name === nameOrId || x.asset.id === nameOrId || x.asset.name === nameOrId);
  if (!b) throw new KitError(`${project.name} has no building ${nameOrId} from EDGEfab.`);
  const sceneFile = inProject(project, b.scene), scene = sceneFile ? readScene(sceneFile) : undefined;
  const others = scene?.objects.filter((o) => !(o.id in b.pieces)) ?? [];
  let removed = 0;
  for (const f of b.files) {
    const file = inProject(project, f);
    if (!file || (file === sceneFile && others.length) || !fs.existsSync(file)) continue;
    fs.rmSync(file, { force: true });
    removed++;
    // The folders it leaves empty, up to source\raw or source\archive.
    for (let d = path.dirname(file); /^source[\\/](?:raw|archive)[\\/]./.test(path.relative(project.dir, d)) && fs.readdirSync(d).length === 0; d = path.dirname(d)) fs.rmdirSync(d);
  }
  if (sceneFile && scene && others.length) fs.writeFileSync(sceneFile, JSON.stringify({ ...scene, objects: others, groups: (scene.groups ?? []).filter((g) => others.some((o) => o.group === g.id) || scene.groups!.some((x) => x.parent === g.id)) }, null, 1));
  return { title: b.asset.name, removed, kept: others.length };
}
