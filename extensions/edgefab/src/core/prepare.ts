// Prepare: a textured GLB made ready for WolvenKit's mesh importer (through REDbridge), in Node, without
// Blender. What the importer needs was found in F0 (docs/testing.md, "a GLB imported over a game prop"):
// - tangents on every mesh (it refuses a GLB without them): MikkTSpace, as Blender makes them;
// - one primitive per mesh, each mesh one submesh, its node named the same;
// - at most 65,535 vertices per submesh;
// - node transforms baked in (it reads vertex positions as they are, and only turns Y up into Z up);
// - LODs named in the mesh: submesh_00_LOD_1 (full), _LOD_2, _LOD_4.
// And for a prop: its base at height 0, centred across, as the game's props stand, and its front toward the
// game's forward: glTF's -Z, which the importer makes the game's +Y. Tripo's models face +X (checked on text to
// model and multiview, docs/testing.md "Tripo's model and its front"), so they are turned a quarter. Other GLBs
// (Blender's among them) face glTF's +Z and are turned half round; game meshes exported by WolvenKit are left.
// The textures are written out as image files, for the materials (EDGEmat), and left out of the GLB.

import * as fs from "node:fs";
import * as path from "node:path";
import { Document, NodeIO, type Mesh, type Node, type Primitive, type Texture } from "@gltf-transform/core";
import { quiet } from "./quiet";
import { ALL_EXTENSIONS, type EmissiveStrength } from "@gltf-transform/extensions";
import { clearNodeTransform, cloneDocument, compactPrimitive, flatten, getBounds, prune, simplifyPrimitive, tangents, unweld, weld } from "@gltf-transform/functions";
// meshoptimizer is an ES module and this package is CommonJS: esbuild bundles it either way, and TypeScript
// only objects to the module kind.
// @ts-expect-error TS1479
import { MeshoptSimplifier } from "meshoptimizer";
import { generateTangents } from "mikktspace";
import { addBackFaces, groupParts, needsBackFaces } from "./parts";

/** A model of more than KeptPieces pieces is grouped into at most this many parts: each is one submesh, material and
 *  texture set (parts.ts groups them). */
export const MaxParts = 10;
/** A model of this many pieces or fewer keeps each as its own part: someone split it into them (Tripo's site, Blender).
 *  EDGEfab's own Tripo props come in about 70 small ones, which are grouped. */
export const KeptPieces = 32;

export interface PreparedPart {
  /** The part's name in plain words ("body", "glass", "inside", "front"...), before prepare puts the model's name in front. */
  name: string;
  /** Its material, as prepare names it. */
  material: string;
  /** How many of the model's pieces it holds. */
  pieces: number;
  triangles: number;
  /** Its share of the model's surface, 0 to 1. */
  share: number;
}

/** WolvenKit's limit: a submesh's indices are 16-bit. */
export const MaxSubmeshVertices = 65535;

export interface LodLevel {
  /** The LOD bit WolvenKit reads from the name: 1 (full detail), 2, 4 or 8. */
  lod: 1 | 2 | 4 | 8;
  /** The share of triangles kept. */
  ratio: number;
  /** How far the simplified surface may stray, as a share of the part's size; the level stops there even above its ratio. 0.01 if not given. */
  error?: number;
}

/** Full detail, half, a fifth: with the template's switch distances (8 m and 20 m for the barrel in F0). The last
 *  strays further, so it drops more on a model already low in triangles. */
export const DefaultLods: LodLevel[] = [
  { lod: 1, ratio: 1 },
  { lod: 2, ratio: 0.5, error: 0.01 },
  { lod: 4, ratio: 0.2, error: 0.02 },
];

export interface PrepareOptions {
  lods?: LodLevel[];
  /** Stand the model on its base, centred across (props). Default on. */
  ground?: boolean;
  /**
   * Which way the model's front faces, in glTF's axes, so it is turned to face the game's forward (-Z).
   * "auto" (the default): +X for a model Tripo's API made (its asset generator names Tripo), +Z for one exported on
   * Tripo's site, -Z (left as it is) for a
   * game mesh WolvenKit exported, else +Z (glTF's front, and Blender's), turned half round.
   */
  front?: Facing | "auto";
  /** Who made the model, when the file can't say: Fix Mesh passes the original's, since Blender writes its own
   *  generator. Read from the file (whoMade) when left out. */
  by?: MadeBy;
  /** Its height in metres: the model is scaled to it. For a model with no real size (Tripo's in parts). */
  height?: number;
  /** A model's pieces made into named parts, each with one material (grouped when there are more than KeptPieces). Default on. */
  parts?: boolean;
  /** Back faces for parts open on one side and marked double-sided. Default on. */
  backFaces?: boolean;
}

export type Facing = "+X" | "-X" | "+Z" | "-Z";

/** The turn about the up axis (Y) that brings each facing to -Z, in degrees. */
const TurnToForward: Record<Facing, number> = { "+X": 90, "-X": -90, "+Z": 180, "-Z": 0 };

export interface PreparedTexture {
  material: string;
  /** glTF's slot: baseColor, metallicRoughness (glTF's ORM packing when occlusion shares it), normal, occlusion, emissive. */
  slot: "baseColor" | "metallicRoughness" | "normal" | "occlusion" | "emissive";
  file: string;
  mimeType: string;
}

export interface PreparedSubmesh {
  name: string;
  lod: number;
  material: string;
  vertices: number;
  triangles: number;
  /** The vertex attributes written, such as POSITION, NORMAL, TEXCOORD_0, TANGENT. */
  attributes: string[];
}

/**
 * A material's glow (glTF's emissive): what EDGEmat needs to make the game material glow (metal_base's
 * Emissive texture, EmissiveColor and EmissiveEV). glTF's light is color x strength x texture.
 */
export interface PreparedGlow {
  material: string;
  /** glTF's emissiveFactor, linear RGB 0 to 1. */
  color: [number, number, number];
  /** KHR_materials_emissive_strength (how much brighter than 1), 1 without it. */
  strength: number;
  /** The emissive texture written out, when the glow follows a map (screens, signs) rather than the whole part. */
  texture?: string;
  /** EDGEfab made this glow from the painted lights (core/glow.ts), rather than the model having it. */
  painted?: boolean;
}

export interface PrepareResult {
  glb: string;
  submeshes: PreparedSubmesh[];
  /** Height, width and depth in metres, after the node transforms. */
  size: { height: number; width: number; depth: number };
  materials: string[];
  textures: PreparedTexture[];
  /** The materials that glow; empty when none does. Tripo's models never glow: their lights are painted in. */
  glow: PreparedGlow[];
  /** A GLB to look at in REDcode's 3D view: the same parts and levels, with their textures (the game's GLB has none). */
  view?: string;
  /** Its parts, when its pieces were grouped (core/parts.ts): each one submesh with its own material. */
  parts?: PreparedPart[];
  /** Tripo gave no real size and none was asked for: its height is a guess until Set Size. */
  sizeUnknown?: boolean;
  /** Things changed or left out that the modder should know. */
  notes: string[];
}

export class PrepareError extends Error {}

const two = (n: number) => String(n).padStart(2, "0");

function cloneDeep(doc: Document, prim: Primitive): Primitive {
  // Primitive.clone() shares its accessors; a LOD needs its own data to simplify.
  const copy = prim.clone();
  for (const semantic of copy.listSemantics()) {
    const a = copy.getAttribute(semantic)!;
    copy.setAttribute(semantic, a.clone().setArray(a.getArray()!.slice()));
  }
  const indices = copy.getIndices();
  if (indices) copy.setIndices(indices.clone().setArray(indices.getArray()!.slice()));
  return copy;
}

/** Where normals made for a model without them turn sharp: Blender's Auto Smooth default. */
const SharpAngle = 30;

/**
 * Normals for an unwelded triangle list without them, as Blender's Auto Smooth makes them: an edge whose two
 * triangles turn more than `degrees` is sharp; the triangles around a point joined by smooth edges are one fan, and
 * every corner of a fan takes the same normal, the fan's area-weighted sum. So curved surfaces come out smooth, a
 * box's edges stay sharp, and the corners of a fan are identical, which weld joins.
 */
function smoothNormals(doc: Document, prim: Primitive, degrees: number): void {
  const pos = prim.getAttribute("POSITION");
  if (!pos || prim.getMode() !== 4 || prim.getIndices()) return;
  const count = pos.getCount();
  const tris = Math.floor(count / 3);
  const p = new Float64Array(count * 3);
  const v = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    pos.getElement(i, v);
    p.set(v, i * 3);
  }
  // Each corner's point, to the micrometre (copies of a point an exporter computed twice can differ in the last bits).
  const ids = new Map<string, number>();
  const id = new Uint32Array(tris * 3);
  const um = (x: number) => Math.round(x * 1e6);
  for (let i = 0; i < tris * 3; i++) {
    const key = `${um(p[i * 3])},${um(p[i * 3 + 1])},${um(p[i * 3 + 2])}`;
    let k = ids.get(key);
    if (k === undefined) ids.set(key, (k = ids.size));
    id[i] = k;
  }
  // Each triangle's normal, its length twice its area, and its direction.
  const face = new Float64Array(tris * 3);
  const unit = new Float64Array(tris * 3);
  for (let t = 0; t < tris; t++) {
    const a = t * 9;
    const ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2];
    const wx = p[a + 6] - p[a], wy = p[a + 7] - p[a + 1], wz = p[a + 8] - p[a + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    const len = Math.hypot(x, y, z);
    // A sliver with two corners on one point has no real direction: it counts as no area.
    const sliver = id[t * 3] === id[t * 3 + 1] || id[t * 3 + 1] === id[t * 3 + 2] || id[t * 3] === id[t * 3 + 2];
    if (len > 0 && !sliver) {
      face.set([x, y, z], t * 3);
      unit.set([x / len, y / len, z / len], t * 3);
    }
  }
  // Fans: corners at the same point joined across smooth edges (a triangle with no area joins whatever it touches).
  const up = Uint32Array.from({ length: tris * 3 }, (_, i) => i);
  const find = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const join = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) up[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  const limit = Math.cos((degrees * Math.PI) / 180);
  const smooth = (s: number, t: number) => {
    const d = unit[s * 3] * unit[t * 3] + unit[s * 3 + 1] * unit[t * 3 + 1] + unit[s * 3 + 2] * unit[t * 3 + 2];
    const flat = (u: number) => unit[u * 3] === 0 && unit[u * 3 + 1] === 0 && unit[u * 3 + 2] === 0;
    return d >= limit || flat(s) || flat(t);
  };
  const edges = new Map<string, number[]>(); // the corners at each end, in point order, per triangle
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 3; k++) {
      let a = t * 3 + k, b = t * 3 + ((k + 1) % 3);
      if (id[a] === id[b]) continue;
      if (id[a] > id[b]) [a, b] = [b, a];
      const key = `${id[a]},${id[b]}`;
      const list = edges.get(key);
      if (!list) {
        edges.set(key, [a, b]);
        continue;
      }
      for (let j = 0; j < list.length; j += 2) {
        if (!smooth(Math.floor(list[j] / 3), t)) continue;
        join(list[j], a);
        join(list[j + 1], b);
      }
      list.push(a, b);
    }
  }
  const sum = new Float64Array(tris * 9);
  for (let i = 0; i < tris * 3; i++) {
    const r = find(i), t = Math.floor(i / 3);
    sum[r * 3] += face[t * 3];
    sum[r * 3 + 1] += face[t * 3 + 1];
    sum[r * 3 + 2] += face[t * 3 + 2];
  }
  const out = new Float32Array(count * 3);
  for (let i = 0; i < tris * 3; i++) {
    const r = find(i);
    const x = sum[r * 3], y = sum[r * 3 + 1], z = sum[r * 3 + 2];
    const len = Math.hypot(x, y, z);
    out.set(len > 0 ? [x / len, y / len, z / len] : [0, 1, 0], i * 3);
  }
  prim.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(out).setBuffer(pos.getBuffer()));
}

/**
 * A lower level of detail. The simplifier weighs the normals beside the positions, so the kept vertices' normals
 * suit their triangles. It knows nothing of the texture, though: Tripo's textures are many small charts with black
 * between them, and a simplified triangle larger than its chart runs over that black, even with its corners on the
 * chart. The game and the 3D view drew those as black shards on flat panels (the owner's pass, 2026-11-14: 1 to 7%
 * of each part at LOD 4, under 0.1% at LOD 1). So after each pass, the original vertices under any triangle that
 * leaves the texels the original covers are kept, and the level is made again, a few times over. The price: lower
 * levels drop less on such textures.
 */
function simplifyLevel(prim: Primitive, level: LodLevel, from: { triangles: number; covered?: Uint8Array }): void {
  const error = level.error ?? 0.01;
  const normal = prim.getAttribute("NORMAL")?.getArray();
  const uv = prim.getAttribute("TEXCOORD_0")?.getArray();
  const indices = prim.getIndices()!;
  // The level's share is of the original's triangles; prim may be the level before, already simpler.
  const ratio = Math.min(1, (level.ratio * from.triangles) / (indices.getCount() / 3));
  if (ratio >= 1) return;
  if (!(normal instanceof Float32Array)) {
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error });
    return;
  }
  const idx = Uint32Array.from(indices.getArray()!);
  const pos = Float32Array.from(prim.getAttribute("POSITION")!.getArray()!);
  const nor = Float32Array.from(normal);
  const n = pos.length / 3;
  const target = Math.floor((ratio * idx.length) / 3) * 3;
  const lock = new Uint8Array(n);
  const covered = from.covered;
  let out: Uint32Array = idx;
  for (let pass = 0; pass < 8; pass++) {
    [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.5, 0.5, 0.5], lock, target, error, []) as unknown as [Uint32Array, number];
    if (!uv || !covered) break;
    const astray = offTexture(out, uv, covered);
    if (!astray.length) break;
    let locked = 0;
    for (const t of astray) locked += lockUnder(out, t, pos, lock);
    if (!locked) break;
  }
  indices.setArray(new Uint32Array(out));
  compactPrimitive(prim);
}

/** The texture's size for the coverage check: fine enough for Tripo's small charts, quick to draw. */
const CoverSize = 1024;

/** The texels a mesh's triangles touch in its texture (any part of a texel), grown by one texel. */
function coverage(idx: ArrayLike<number>, uv: ArrayLike<number>): Uint8Array {
  const R = CoverSize;
  const m = new Uint8Array(R * R);
  const e = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  for (let t = 0; t < idx.length; t += 3) {
    const xs = [0, 1, 2].map((k) => uv[2 * idx[t + k]] * R), ys = [0, 1, 2].map((k) => uv[2 * idx[t + k] + 1] * R);
    const area = e(xs[0], ys[0], xs[1], ys[1], xs[2], ys[2]);
    if (area === 0) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(R - 1, Math.floor(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(R - 1, Math.floor(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        for (const [dx, dy] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
          const w0 = e(xs[1], ys[1], xs[2], ys[2], x + dx, y + dy), w1 = e(xs[2], ys[2], xs[0], ys[0], x + dx, y + dy), w2 = e(xs[0], ys[0], xs[1], ys[1], x + dx, y + dy);
          if (area > 0 ? w0 >= 0 && w1 >= 0 && w2 >= 0 : w0 <= 0 && w1 <= 0 && w2 <= 0) {
            m[y * R + x] = 1;
            break;
          }
        }
      }
    }
    // A triangle smaller than a texel still marks its own.
    m[Math.min(R - 1, Math.max(0, Math.floor(ys[0]))) * R + Math.min(R - 1, Math.max(0, Math.floor(xs[0])))] = 1;
  }
  const grown = m.slice();
  for (let y = 1; y < R - 1; y++) for (let x = 1; x < R - 1; x++) if (m[y * R + x]) grown[y * R + x - 1] = grown[y * R + x + 1] = grown[(y - 1) * R + x] = grown[(y + 1) * R + x] = 1;
  return grown;
}

/** The triangles (index of their first corner) whose texture runs off the covered texels at any of a grid of points inside. */
function offTexture(idx: ArrayLike<number>, uv: ArrayLike<number>, covered: Uint8Array): number[] {
  const R = CoverSize;
  const astray: number[] = [];
  const N = 6;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    let off = false;
    for (let i = 0; i <= N && !off; i++) {
      for (let j = 0; j <= N - i && !off; j++) {
        const wa = (i + 1 / 3) / (N + 1), wb = (j + 1 / 3) / (N + 1), wc = 1 - wa - wb;
        if (wc < 0) continue;
        const s = wa * uv[2 * a] + wb * uv[2 * b] + wc * uv[2 * c], r = wa * uv[2 * a + 1] + wb * uv[2 * b + 1] + wc * uv[2 * c + 1];
        const x = Math.min(R - 1, Math.max(0, Math.floor(s * R))), y = Math.min(R - 1, Math.max(0, Math.floor(r * R)));
        if (!covered[y * R + x]) off = true;
      }
    }
    if (off) astray.push(t);
  }
  return astray;
}

/** Locks the original vertices within a turned triangle's bounds (a little wider), so the next pass keeps them. */
function lockUnder(idx: ArrayLike<number>, t: number, pos: Float32Array, lock: Uint8Array): number {
  const c = [idx[t], idx[t + 1], idx[t + 2]];
  const lo = [0, 1, 2].map((k) => Math.min(...c.map((v) => pos[3 * v + k])));
  const hi = [0, 1, 2].map((k) => Math.max(...c.map((v) => pos[3 * v + k])));
  const pad = 0.05 * Math.max(...[0, 1, 2].map((k) => hi[k] - lo[k]));
  let added = 0;
  for (let i = 0; i < lock.length; i++) {
    if (lock[i]) continue;
    if ([0, 1, 2].every((k) => pos[3 * i + k] >= lo[k] - pad && pos[3 * i + k] <= hi[k] + pad)) {
      lock[i] = 1;
      added++;
    }
  }
  return added;
}

/** Who made the file, for its front: its asset generator, read from the file itself (glTF-Transform replaces it
 *  on reading), and its node names. "tripo": Tripo's generator or node names (tripo_node_<task>). "tripo-site": exported on
 *  Tripo's site, which puts the parts under one ParentNode and turns the front to glTF's own (+Z). "game": a game
 *  mesh exported by WolvenKit (SharpGLTF, nodes named submesh_00_LOD_1), also after an edit in Blender, which keeps
 *  the names. "other": anything else, such as Blender or another tool. */
export type MadeBy = "tripo" | "tripo-site" | "game" | "other";

function madeBy(input: string, doc: Document): MadeBy {
  return madeByOf(generatorOf(input), doc.getRoot().listNodes().map((n) => n.getName()));
}

function generatorOf(input: string): string {
  try {
    const b = fs.readFileSync(input);
    const json = b.readUInt32LE(0) === 0x46546c67 ? b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8") : b.toString("utf8");
    return String(JSON.parse(json).asset?.generator ?? "");
  } catch {
    return ""; // the node names alone
  }
}

function madeByOf(generator: string, names: string[]): MadeBy {
  if (/tripo/i.test(generator) && names.includes("ParentNode")) return "tripo-site";
  if (/tripo/i.test(generator) || names.some((n) => /^tripo_node_/i.test(n))) return "tripo";
  if (/wolvenkit|sharpgltf/i.test(generator) || names.some((n) => /^submesh_\d+_LOD_\d+/i.test(n))) return "game";
  return "other";
}

/** Who made a GLB or glTF file, read from the file alone (its generator and node names). */
export async function whoMade(input: string): Promise<MadeBy> {
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(input);
  return madeBy(input, doc);
}

/** The front a model has by who made it: Tripo's face +X from its API and +Z from its site (seen on a building split
 *  into 27 parts there, 2026-12-23); the game's already face its forward (-Z); a GLB from
 *  anywhere else faces glTF's own front, +Z (Blender's front, -Y, lands there), so it is turned half round
 *  (the owner, 2026-11-28). */
const FrontBy: Record<MadeBy, Facing> = { tripo: "+X", "tripo-site": "+Z", game: "-Z", other: "+Z" };

const vertexCount = (prim: Primitive) => prim.getAttribute("POSITION")?.getCount() ?? 0;
const triangleCount = (prim: Primitive) => (prim.getIndices()?.getCount() ?? vertexCount(prim)) / 3;

/** Prepares `input` (a .glb or .gltf) into `outDir`: `<name>.glb` and the textures beside it. */
export async function prepareModel(input: string, outDir: string, name: string, options: PrepareOptions = {}): Promise<PrepareResult> {
  const lods = options.lods ?? DefaultLods;
  if (!lods.some((l) => l.lod === 1)) throw new PrepareError("The LODs must include LOD 1, the full model.");
  const notes: string[] = [];
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  let doc: Document;
  try {
    doc = await io.read(input);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new PrepareError(/draco|meshopt/i.test(why) ? "This GLB is compressed (Draco or meshopt); EDGEfab can't read compressed GLBs yet. Export it without compression." : `This file could not be read as glTF: ${why}`);
  }
  const root = doc.getRoot();
  if (root.listSkins().length) throw new PrepareError("This model is rigged (it has a skin). Rigged and animated models come in a later EDGEfab; props are still models.");
  if (root.listAnimations().length) {
    for (const a of root.listAnimations()) a.dispose();
    notes.push("Its animations were left out: a prop is still.");
  }
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new PrepareError("This GLB has no scene.");

  // Tripo puts the real size on the node (auto_size); its models in parts come without one.
  const by = options.by ?? madeBy(input, doc);
  const byTripo = by === "tripo" || by === "tripo-site";
  const sized = root.listNodes().some((n) => n.getScale().some((v) => Math.abs(v - 1) > 1e-6));
  // Turn its front to the game's forward, under one parent node, which the baking below takes in.
  const front = (options.front ?? "auto") === "auto" ? FrontBy[by] : (options.front as Facing);
  const turn = TurnToForward[front];
  if (turn) {
    const half = (turn * Math.PI) / 360;
    const parent = doc.createNode("edgefab_turn").setRotation([0, Math.sin(half), 0, Math.cos(half)]);
    for (const child of scene.listChildren()) {
      scene.removeChild(child);
      parent.addChild(child);
    }
    scene.addChild(parent);
    notes.push(
      front === "+X" && byTripo ? "Turned a quarter to face forward: Tripo's models face sideways."
      : front === "+Z" && by === "tripo-site" ? "Turned half round to face forward: a model exported on Tripo's site faces the other way."
      : front === "+Z" && by === "other" ? "Turned half round to face forward: its front was glTF's (Blender's front view), the back of a game object."
      : `Turned ${Math.abs(turn)}° to face forward (its front was ${front}).`,
    );
  }

  // Bake every node's transform into its mesh. A mesh used by several nodes is copied first, since each
  // submesh needs its own vertices.
  await doc.transform(flatten());
  for (const n of root.listNodes()) if (n.getName() === "edgefab_turn" && !n.listChildren().length) n.dispose();
  const used = new Set<Mesh>();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (used.has(mesh)) {
      const copy = doc.createMesh(mesh.getName());
      for (const p of mesh.listPrimitives()) copy.addPrimitive(cloneDeep(doc, p));
      node.setMesh(copy);
    } else used.add(mesh);
    clearNodeTransform(node);
  }

  // Only triangles: points and lines have no surface.
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) {
        mesh.removePrimitive(prim);
        notes.push(`A part made of ${prim.getMode() < 4 ? "points or lines" : "triangle strips or fans"} was left out.`);
      }
    }
  }
  const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
  if (!prims.length) throw new PrepareError("This model has no triangles.");
  if (prims.some((p) => !p.getAttribute("TEXCOORD_0"))) throw new PrepareError("This model has a part without UVs (texture coordinates), so it can't be textured. Unwrap it in a 3D tool first.");

  // Stand it on its base, centred across. glTF is Y up.
  const bounds = getBounds(scene);
  if (options.ground ?? true) {
    const offset = [-(bounds.min[0] + bounds.max[0]) / 2, -bounds.min[1], -(bounds.min[2] + bounds.max[2]) / 2];
    for (const prim of prims) {
      const pos = prim.getAttribute("POSITION")!;
      const v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        pos.setElement(i, [v[0] + offset[0], v[1] + offset[1], v[2] + offset[2]]);
      }
    }
  }
  const size = { height: bounds.max[1] - bounds.min[1], width: bounds.max[0] - bounds.min[0], depth: bounds.max[2] - bounds.min[2] };
  let sizeUnknown = false;
  if (options.height && options.height > 0 && size.height > 0) {
    const k = options.height / size.height;
    for (const prim of prims) {
      const pos = prim.getAttribute("POSITION")!;
      const v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        pos.setElement(i, [v[0] * k, v[1] * k, v[2] * k]);
      }
    }
    size.height *= k;
    size.width *= k;
    size.depth *= k;
    notes.push(`Scaled to ${options.height} m tall, as asked.`);
  } else if (byTripo && !sized) {
    sizeUnknown = true;
    notes.push(`Tripo gave no real size (it doesn't for models in parts): it is ${size.height.toFixed(2)} m tall for now. Set its size before adding it to a project.`);
  }
  if (size.height > 50 || size.width > 50 || size.depth > 50) notes.push(`It is ${Math.round(Math.max(size.height, size.width, size.depth))} m across: check its scale (glTF is in metres).`);
  if (Math.max(size.height, size.width, size.depth) < 0.02) notes.push("It is under 2 cm across: check its scale (glTF is in metres).");

  // Smooth normals, sharp past 30° (glTF-Transform's normals() makes flat ones: every triangle its own three
  // vertices, which weld can't join and the simplifier can't reduce, so a part over about 16,000 triangles was
  // refused). The weld below joins what this unwelds.
  if (prims.some((p) => !p.getAttribute("NORMAL"))) {
    await doc.transform(unweld());
    for (const p of prims) if (!p.getAttribute("NORMAL")) smoothNormals(doc, p, SharpAngle);
    notes.push(`Normals were missing and were made: smooth, with edges sharper than ${SharpAngle}° kept sharp.`);
  }
  // Many pieces into a few named parts (Tripo's generate_parts).
  const parts = options.parts === false ? undefined : groupParts(doc, notes, { nameFew: byTripo });
  await doc.transform(weld());
  await MeshoptSimplifier.ready;

  // Name the materials plainly and take their textures out.
  fs.mkdirSync(outDir, { recursive: true });
  const textures: PreparedTexture[] = [];
  const written = new Map<Texture, string>();
  const materials = root.listMaterials();
  materials.forEach((m, i) => m.setName(parts ? `${name}_${m.getName()}` : `${name}_${two(i)}`));
  for (const part of parts ?? []) part.material = `${name}_${part.name}`;
  for (const m of materials) {
    const slots: [PreparedTexture["slot"], Texture | null][] = [
      ["baseColor", m.getBaseColorTexture()],
      ["metallicRoughness", m.getMetallicRoughnessTexture()],
      ["normal", m.getNormalTexture()],
      ["occlusion", m.getOcclusionTexture()],
      ["emissive", m.getEmissiveTexture()],
    ];
    for (const [slot, tex] of slots) {
      if (!tex) continue;
      if (slot === "occlusion" && tex === m.getMetallicRoughnessTexture()) continue; // glTF's ORM packing: one image
      const image = tex.getImage();
      if (!image) continue;
      const mimeType = tex.getMimeType() || "image/png";
      const ext = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/webp" ? "webp" : mimeType === "image/ktx2" ? "ktx2" : "png";
      let file = written.get(tex);
      if (!file) {
        file = path.join(outDir, `${m.getName()}_${slot === "metallicRoughness" ? "orm" : slot.toLowerCase()}.${ext}`);
        fs.writeFileSync(file, image);
        written.set(tex, file);
      }
      textures.push({ material: m.getName(), slot, file, mimeType });
    }
  }
  if (!textures.length) notes.push("It has no textures: it will need a material of its own.");

  // Glow: kept for the game material. glTF's emissive is black unless the factor says otherwise.
  const glow: PreparedGlow[] = [];
  for (const m of materials) {
    const [r, g, b] = m.getEmissiveFactor();
    if (Math.max(r, g, b) <= 0) continue;
    const strength = m.getExtension<EmissiveStrength>("KHR_materials_emissive_strength")?.getEmissiveStrength() ?? 1;
    const texture = textures.find((x) => x.material === m.getName() && x.slot === "emissive")?.file;
    glow.push({ material: m.getName(), color: [r, g, b], strength, ...(texture ? { texture } : {}) });
  }

  // One mesh per primitive, each with its LODs.
  const submeshes: PreparedSubmesh[] = [];
  const sources: { prim: Primitive; material: string }[] = [];
  for (const node of [...root.listNodes()]) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) sources.push({ prim, material: prim.getMaterial()?.getName() ?? "" });
  }
  const meshNodes: Node[] = [];
  for (const node of root.listNodes()) if (node.getMesh()) meshNodes.push(node);

  // Whether a part gets back faces is told from its full shape: simplified, a closed part's few small gaps weigh more
  // against fewer edges, and its needless back faces took it over the limit.
  const backed = new Set<string>();
  for (const [index, { prim, material }] of sources.entries()) {
    const back = options.backFaces !== false && needsBackFaces(prim);
    if (back) backed.add(`submesh_${two(index)}`);
    // Back faces double the vertices, so a part that gets them has half the room.
    const budget = Math.floor(MaxSubmeshVertices * (back ? 0.375 : 0.75));
    if (vertexCount(prim) > budget) {
      const before = triangleCount(prim);
      // The budget must be met, so no error bound; the ratio is of triangles, so step down until the vertices fit,
      // with room for the vertices tangents split along seams.
      for (let i = 0; i < 6 && vertexCount(prim) > budget; i++) {
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: (budget * 0.95) / vertexCount(prim), error: 1 });
      }
      const n = (x: number) => x.toLocaleString("en-US");
      const which = parts?.find((x) => x.material === material)?.name ?? `${index + 1}`;
      if (vertexCount(prim) > budget) throw new PrepareError(`Part ${which} has too many vertices for the game (over ${n(MaxSubmeshVertices)}) even simplified. Reduce it in a 3D tool, or ask Tripo for fewer faces.`);
      notes.push(`Part ${which} was simplified from ${n(before)} to ${n(triangleCount(prim))} triangles to stay under the game's ${n(MaxSubmeshVertices)} vertices per part.`);
    }
    // Each level is made from the one before, so a farther level is never heavier; every level keeps to the texels
    // the original covers.
    const uvs = prim.getAttribute("TEXCOORD_0")?.getArray();
    const source = { triangles: triangleCount(prim), covered: uvs ? coverage(prim.getIndices()?.getArray() ?? Uint32Array.from({ length: vertexCount(prim) }, (_, i) => i), uvs) : undefined };
    let before = prim;
    for (const level of [...lods].sort((a, b) => a.lod - b.lod)) {
      const { lod, ratio } = level;
      const meshName = `submesh_${two(index)}_LOD_${lod}`;
      const copy = cloneDeep(doc, before);
      if (ratio < 1) {
        simplifyLevel(copy, level, source);
        before = copy;
      }
      const mesh = doc.createMesh(meshName).addPrimitive(copy);
      scene.addChild(doc.createNode(meshName).setMesh(mesh));
      submeshes.push({ name: meshName, lod, material, vertices: 0, triangles: 0, attributes: [] });
    }
  }
  // The originals go; the submeshes stay.
  for (const node of meshNodes) node.dispose();
  for (const m of root.listMeshes()) if (!/^submesh_\d\d_LOD_\d$/.test(m.getName())) m.dispose();
  // Back faces for open double-sided parts, on each level after simplifying (doubled faces lock the simplifier).
  if (backed.size) {
    addBackFaces(doc, backed);
    const many = backed.size > 1;
    notes.push(`${backed.size} part${many ? "s are" : " is"} open on one side and marked double-sided: back faces were added, so ${many ? "they aren't" : "it isn't"} see-through in the game.`);
  }

  await doc.transform(unweld(), tangents({ generateTangents, overwrite: true }), weld());

  // A copy to look at, before the textures go. REDcode's 3D view reads the submesh_NN_LOD_N names: a level picker
  // and a list of parts to show or hide, as for a game mesh.
  const look = cloneDocument(doc);
  await look.transform(prune({ keepAttributes: true }));
  const lookBuffer = look.getRoot().listBuffers()[0] ?? look.createBuffer();
  for (const a of look.getRoot().listAccessors()) if (!a.getBuffer()) a.setBuffer(lookBuffer);
  const view = path.join(outDir, "view.glb");
  await io.write(view, look);

  for (const t of root.listTextures()) t.dispose();
  // keepAttributes: with the textures taken out, prune would drop the UVs and tangents as unused.
  await doc.transform(prune({ keepAttributes: true }));
  const buffer = root.listBuffers()[0] ?? doc.createBuffer();
  for (const a of root.listAccessors()) if (!a.getBuffer()) a.setBuffer(buffer);

  for (const s of submeshes) {
    const p = root.listMeshes().find((m) => m.getName() === s.name)!.listPrimitives()[0];
    s.vertices = vertexCount(p);
    s.triangles = triangleCount(p);
    const missing = ["POSITION", "NORMAL", "TEXCOORD_0", "TANGENT"].filter((a) => !p.getAttribute(a));
    if (missing.length) throw new PrepareError(`${s.name} lacks ${missing.join(", ")} after preparing (an EDGEfab bug: please report it).`);
    s.attributes = p.listSemantics();
    if (s.vertices > MaxSubmeshVertices) {
      // Simplified under the limit above, but its UV seams and tangents split vertices again (F3d's check: a body
      // subdivided five times came to 99,946). In plain words, with the part's name.
      const part = parts?.find((x) => x.material === s.material)?.name;
      const which = part ? `Part ${part}` : `Part ${Number(/submesh_(\d+)/.exec(s.name)?.[1] ?? 0) + 1}`;
      throw new PrepareError(`${which} is too detailed for the game: ${s.vertices.toLocaleString("en-US")} vertices, and the game takes ${MaxSubmeshVertices.toLocaleString("en-US")} per part. Make it lighter (a lower subdivision level, or Blender's Decimate modifier) and try again.`);
    }
  }
  const glb = path.join(outDir, `${name}.glb`);
  await io.write(glb, doc);
  return { glb, submeshes, size, materials: materials.map((m) => m.getName()), textures, glow, view, ...(parts ? { parts } : {}), ...(sizeUnknown ? { sizeUnknown } : {}), notes };
}

/**
 * An item's prepared.json, its files found beside it: the paths it records are where the model was made, and
 * an item copied or moved since (Rename, the Library, Edit on the Desk) keeps them. Undefined when there is none.
 */
export function readPrepared(raw: string): PrepareResult | undefined {
  let prepared: PrepareResult;
  try {
    prepared = JSON.parse(fs.readFileSync(path.join(raw, "prepared.json"), "utf8")) as PrepareResult;
  } catch {
    return undefined;
  }
  const here = (f: string) => path.join(raw, path.basename(f));
  return {
    ...prepared,
    glb: here(prepared.glb),
    view: prepared.view ? here(prepared.view) : undefined,
    textures: prepared.textures.map((t) => ({ ...t, file: here(t.file) })),
    glow: (prepared.glow ?? []).map((g) => ({ ...g, texture: g.texture ? here(g.texture) : undefined })),
  };
}
