// Weathering on a part (plan.md, "FM in stages", FMa). A weathering look is a recipe: a game surface (rust, grime,
// dust) and where it goes on the part, worked out from the part's shape and baked into its UVs as a mask, one
// picture per layer, the way the game's .mlmask holds them (a .masklist naming 8-bit PNGs; REDbridge's import makes
// the .mlmask, checked 2026-12-06). The layered material itself is EDGEmat's to write (EDGEmat #22); until then a
// Desk prop keeps its masks and a preview model, its part's own color tinted where each layer goes.
//
// Where weathering goes, per texel of the part's UVs, from the whole model at full detail:
//   edges     near convex edges and corners (wear, rust): the distance to the nearest edge that turns outwards
//   crevices  near concave edges, and where little sky is seen (ambient occlusion): grime and dirt
//   tops      faces looking up: dust
//   streaks   on upright faces, below an edge, running down: rust and grime washed down
//   patches   large blotches of 3D noise
// Every rule is broken up by 3D noise in the model's own space, so the mask carries on across UV seams.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO, type Document, type Material } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { quiet } from "./quiet";
import { decode, encodePng, resize, type Pixels } from "./pixels";
import { defaultCacheDir, findSurface, loadLibrary } from "@edgemodders/edgemat-core";
import { readPrepared, type PrepareResult } from "./prepare";
import type { AssetRecord } from "./make";
import { readGame } from "./gameRecord";
import { partMaterialsView, readPartMaterials } from "./partMaterials";
import { readRecord } from "./record";

export class WeatherError extends Error {}

// ---- recipes ----------------------------------------------------------------------------------------

/** How strongly each rule puts weathering on the part, 0 to 1. */
export interface WeatherWhere {
  edges?: number;
  crevices?: number;
  tops?: number;
  streaks?: number;
  patches?: number;
}

export interface WeatherRecipe {
  /** A short id: "rusty-edges". */
  id: string;
  /** In plain words: "Rusty edges". */
  label: string;
  /** What it does, for a tooltip. */
  detail: string;
  /** The game surface laid on where the mask is white (a .mltemplate). */
  surface: string;
  /** The color the preview tints with (sRGB); the game's look comes from the surface. */
  preview: [number, number, number];
  where: WeatherWhere;
}

const Surface = (p: string) => `base\\surfaces\\materials\\${p}.mltemplate`;

/** The starter recipes. Surfaces read from the game 2.5 (base\surfaces\materials\grunge and metal). */
export const WeatherPresets: WeatherRecipe[] = [
  {
    id: "rusty-edges",
    label: "Rusty edges",
    detail: "Rust where edges and corners wear, a little in the corners, some running down",
    surface: Surface("grunge\\rust_thick\\rust_thick_rough_01_300"),
    preview: [122, 58, 28],
    where: { edges: 1, crevices: 0.45, streaks: 0.5, patches: 0.2 },
  },
  {
    id: "rust-streaks",
    label: "Rust streaks",
    detail: "Rust washed down the sides from edges and seams",
    surface: Surface("grunge\\rust_thick\\rust_thick_smooth_01_300"),
    preview: [112, 54, 30],
    where: { streaks: 1, edges: 0.3 },
  },
  {
    id: "rust-all-over",
    label: "Rust all over",
    detail: "Large patches of flaky rust, heavier on edges",
    surface: Surface("grunge\\rust_thick\\rust_thick_flaky_01_300"),
    preview: [118, 60, 34],
    where: { patches: 1, edges: 0.7, streaks: 0.4, crevices: 0.4 },
  },
  {
    id: "grime",
    label: "Grime in the corners",
    detail: "Dark grime where surfaces meet and in hollows, a little washed down",
    surface: Surface("grunge\\grime_film\\grime_film_01_300"),
    preview: [44, 38, 30],
    where: { crevices: 1, streaks: 0.35 },
  },
  {
    id: "dust",
    label: "Dust on top",
    detail: "Light dust on faces that look up, thicker in the corners",
    surface: Surface("grunge\\dust_light\\dust_light_01_50"),
    preview: [158, 148, 128],
    where: { tops: 1, crevices: 0.35 },
  },
  {
    id: "worn-edges",
    label: "Worn edges",
    detail: "Paint worn through to old steel on edges and corners",
    surface: Surface("metal\\steel\\steel_old_scraped_01_300"),
    preview: [150, 150, 146],
    where: { edges: 1, patches: 0.15 },
  },
];

/**
 * Game surfaces to weather over. A Desk prop's parts wear their own painted textures, and the game's layered material
 * needs a game surface under the weathering (EDGEmat #22): in the weathered look the part wears this instead, and its
 * original look keeps the paint. A part already given a game surface in the project (EDGEmat's Use a Game Surface)
 * needs none. Read from the game 2.5.
 */
export const WeatherBases = [
  { id: "paint", label: "Painted metal", surface: Surface("paint\\paint_thick\\paint_thick_01_300") },
  { id: "fine-paint", label: "Fine paint", surface: Surface("paint\\paint_fine\\paint_fine_clean_01_300") },
  { id: "car-paint", label: "Car paint", surface: Surface("paint\\car_paint\\car_paint_metallic_01") },
  { id: "steel", label: "Bare steel", surface: Surface("metal\\steel\\steel_bare_01_300") },
  { id: "aluminium", label: "Brushed aluminium", surface: Surface("metal\\aluminium\\aluminium_brushed_01_300") },
  { id: "plastic", label: "Tech plastic", surface: Surface("plastic\\plastic_tech\\plastic_tech_01_300") },
] as const;

/**
 * A base's game path: by id or label, a game path as it is, or words that fit one surface in EDGEmat's library of
 * them. Anything else is refused here, naming what there is, not when the look is built for the game. With no library
 * yet, words are kept for EDGEmat to match then.
 */
export function weatherBase(idOrWords: string): string {
  const words = idOrWords.trim();
  const k = words.toLowerCase().replace(/[-_\s]+/g, " ");
  const listed = WeatherBases.find((b) => b.id.replace(/-/g, " ") === k || b.label.toLowerCase() === k);
  if (listed) return listed.surface;
  if (/\.mltemplate$/i.test(words)) return words;
  let lib: ReturnType<typeof loadLibrary>;
  try {
    lib = loadLibrary(defaultCacheDir());
  } catch {
    lib = undefined;
  }
  if (!lib) return words;
  const found = findSurface(lib, k);
  if (found.template) return found.template.path;
  const some = found.candidates.slice(0, 6).map((c) => `${c.title} (${c.path})`).join("; ");
  throw new WeatherError(`${some ? `"${words}" fits ${found.candidates.length} game surfaces: give one by its path, such as ${some}.` : `No game surface fits "${words}".`} The usual ones: ${WeatherBases.map((b) => `${b.label} (${b.id})`).join(", ")}.`);
}

export function weatherRecipe(idOrLabel: string): WeatherRecipe | undefined {
  const k = idOrLabel.trim().toLowerCase();
  return WeatherPresets.find((r) => r.id === k || r.label.toLowerCase() === k);
}

/** How much weathering, in words. */
export const WeatherAmounts = [
  { amount: 0.3, label: "Light" },
  { amount: 0.55, label: "Medium" },
  { amount: 0.8, label: "Heavy" },
] as const;

export const DefaultWeatherAmount = 0.55;
export const DefaultMaskSize = 512;

// ---- the model --------------------------------------------------------------------------------------

export interface Model {
  /** Welded points, x y z. */
  p: Float64Array;
  /** Triangles of the whole model at full detail, as point ids; back faces and repeats dropped. */
  tris: Uint32Array;
  /** Per triangle: its unit face normal. */
  fn: Float64Array;
  /** Per triangle: true when it belongs to the part. */
  inPart: Uint8Array;
  /** Per triangle: the node it came from, an index into nodeNames (a car's parts are its nodes). */
  nodeOf: Uint32Array;
  nodeNames: string[];
  /** Per triangle of the part, its three corners' UVs (6 numbers a triangle, by triangle index). */
  uv: Map<number, Float64Array>;
  /** The model's size: its largest side, in metres. */
  size: number;
  /** Lowest and highest point. */
  min: [number, number, number];
  max: [number, number, number];
}

function full(meshName: string, lod: string): boolean {
  // A prepared model names each level's mesh submesh_NN_LOD_n; any other model counts as full detail.
  const m = /_LOD_(\d+)$/i.exec(meshName);
  return (m?.[1] ?? "1") === lod;
}

/** Which triangles are the part's: its material's name, or a test on the node and material together (a car's
 *  panels, each its own node, whose material entries share names but not always masks; core carWeather.ts). */
export type PartPick = string | ((node: string, material: string) => boolean);

/** The whole model at full detail and which triangles are the part's (decal.ts too, with needUv false). */
export async function readShape(glb: string, material: PartPick, needUv = true): Promise<Model> {
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  return readModel(await io.read(glb), material, needUv);
}

/** Triangles gathered into a Model: points welded, back faces and repeats dropped. */
export class ModelBuilder {
  private points: number[] = [];
  private ids = new Map<string, number>();
  private tris: number[] = [];
  private inPart: number[] = [];
  private nodeOf: number[] = [];
  private uvs: number[][] = [];
  private seen = new Set<string>();
  readonly nodeNames: string[] = [];

  id(x: number, y: number, z: number): number {
    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    let i = this.ids.get(key);
    if (i === undefined) {
      i = this.points.length / 3;
      this.points.push(x, y, z);
      this.ids.set(key, i);
    }
    return i;
  }

  /** One triangle by its points' ids; `uv` its corners' UVs, six numbers. False when it has no area or is there already. */
  add(ia: number, ib: number, ic: number, mine: boolean, node: number, uv?: () => number[]): boolean {
    if (ia === ib || ib === ic || ia === ic) return false;
    // A back face (prepare's, for double-sided parts) is the same three points: keep the first only.
    const key = [ia, ib, ic].sort((x, y) => x - y).join(",");
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.tris.push(ia, ib, ic);
    this.inPart.push(mine ? 1 : 0);
    this.nodeOf.push(node);
    if (uv) this.uvs[this.tris.length / 3 - 1] = uv();
    return true;
  }

  model(needUv: boolean, label: string): Model {
    const { tris } = this;
    const p = Float64Array.from(this.points);
    const T = tris.length / 3;
    const fn = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) {
      const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
    }
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], p[i + c]);
      max[c] = Math.max(max[c], p[i + c]);
    }
    const uv = new Map<number, Float64Array>();
    this.uvs.forEach((row, t) => row && uv.set(t, Float64Array.from(row)));
    if (uv.size === 0 && needUv) throw new WeatherError(`The part ${label} has no UVs, so it can't take a mask.`);
    return { p, tris: Uint32Array.from(tris), fn, inPart: Uint8Array.from(this.inPart), nodeOf: Uint32Array.from(this.nodeOf), nodeNames: this.nodeNames, uv, size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]), min, max };
  }
}

/** The same from a model already read; `lod` a prepared model's level of detail, "1" the full one. @internal: glTF-Transform's types stay out of the core package's. */
export function readModel(doc: Document, material: PartPick, needUv = true, label = typeof material === "string" ? material : "part", lod = "1"): Model {
  const made = new ModelBuilder();
  let partFound = false;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const nodeIndex = made.nodeNames.push(node.getName()) - 1;
    const world = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (!full(mesh.getName(), lod) || prim.getMode() !== 4) continue;
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const mat: Material | null = prim.getMaterial();
      const mine = typeof material === "string" ? (mat?.getName() ?? "") === material : material(node.getName(), mat?.getName() ?? "");
      const uv = prim.getAttribute("TEXCOORD_0");
      if (mine) partFound = true;
      const n = pos.getCount();
      const local: number[] = new Array(n);
      const v = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        pos.getElement(i, v);
        const x = world[0] * v[0] + world[4] * v[1] + world[8] * v[2] + world[12];
        const y = world[1] * v[0] + world[5] * v[1] + world[9] * v[2] + world[13];
        const z = world[2] * v[0] + world[6] * v[1] + world[10] * v[2] + world[14];
        local[i] = made.id(x, y, z);
      }
      const index = prim.getIndices();
      const count = index ? index.getCount() : n;
      const corner = (k: number) => (index ? index.getScalar(k) : k);
      const t = [0, 0];
      for (let k = 0; k + 2 < count; k += 3) {
        const a = corner(k), b = corner(k + 1), c = corner(k + 2);
        made.add(local[a], local[b], local[c], mine, nodeIndex, mine && uv
          ? () => [a, b, c].flatMap((i) => {
              uv.getElement(i, t);
              return [t[0], t[1]];
            })
          : undefined);
      }
    }
  }
  if (!partFound) throw new WeatherError(typeof material === "string" ? `The model has no part with the material ${material}.` : `The model shows nothing of ${label}.`);
  return made.model(needUv, label);
}

// ---- shape ------------------------------------------------------------------------------------------
// Edges and corners from the surface's shape around a point, not from single mesh edges: Tripo's surfaces are dense
// and noisy, so nearly every small edge turns more than any angle worth calling an edge. The whole model's surface
// is sampled evenly; at a point, the samples within a few centimetres say whether the surface falls away from the
// point's plane (a convex edge or corner, where wear shows) or rises from it (a corner or crease, where grime gathers).
// A low-poly box and a dense scan read the same, and noise smaller than the radius averages out.

export interface Samples {
  /** Points on the surface, x y z. */
  pos: Float32Array;
  /** Their face's normal. */
  normal: Float32Array;
  /** The surface each stands for, m². */
  area: Float32Array;
  count: number;
}

/** At most this many samples: the spacing grows on a big model. */
const MaxSamples = 400_000;

export function sampleSurface(m: Model, spacing: number): Samples {
  const T = m.tris.length / 3;
  const areas = new Float64Array(T);
  let total = 0;
  for (let t = 0; t < T; t++) {
    const a = m.tris[t * 3] * 3, b = m.tris[t * 3 + 1] * 3, c = m.tris[t * 3 + 2] * 3;
    const ux = m.p[b] - m.p[a], uy = m.p[b + 1] - m.p[a + 1], uz = m.p[b + 2] - m.p[a + 2];
    const vx = m.p[c] - m.p[a], vy = m.p[c + 1] - m.p[a + 1], vz = m.p[c + 2] - m.p[a + 2];
    areas[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    total += areas[t];
  }
  const s = Math.max(spacing, Math.sqrt(total / MaxSamples));
  const counts = new Uint32Array(T);
  let count = 0;
  for (let t = 0; t < T; t++) {
    // A small triangle gets one sample now and then, by chance in proportion to its area, so the density stays even.
    const want = areas[t] / (s * s);
    counts[t] = Math.floor(want) + (hash(t, 1, 2, 3) < want - Math.floor(want) ? 1 : 0);
    count += counts[t];
  }
  const pos = new Float32Array(count * 3), normal = new Float32Array(count * 3), area = new Float32Array(count);
  let k = 0;
  for (let t = 0; t < T; t++) {
    const a = m.tris[t * 3] * 3, b = m.tris[t * 3 + 1] * 3, c = m.tris[t * 3 + 2] * 3;
    for (let j = 0; j < counts[t]; j++) {
      let r1 = hash(t, j, 5, 7), r2 = hash(t, j, 11, 13);
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      for (let d = 0; d < 3; d++) {
        pos[k * 3 + d] = m.p[a + d] + r1 * (m.p[b + d] - m.p[a + d]) + r2 * (m.p[c + d] - m.p[a + d]);
        normal[k * 3 + d] = m.fn[t * 3 + d];
      }
      area[k] = areas[t] / counts[t];
      k++;
    }
  }
  return { pos, normal, area, count };
}

/** Points in a grid of cells, for "the samples within r". */
export class PointGrid {
  private cells = new Map<number, number[]>();
  constructor(private pos: Float32Array, count: number, private cell: number) {
    for (let i = 0; i < count; i++) {
      const k = this.key(Math.floor(pos[i * 3] / cell), Math.floor(pos[i * 3 + 1] / cell), Math.floor(pos[i * 3 + 2] / cell));
      const list = this.cells.get(k);
      if (list) list.push(i);
      else this.cells.set(k, [i]);
    }
  }
  private key(x: number, y: number, z: number): number {
    return ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096);
  }
  near(px: number, py: number, pz: number, r: number, each: (i: number, d: number) => void): void {
    const c = this.cell, p = this.pos;
    for (let x = Math.floor((px - r) / c); x <= Math.floor((px + r) / c); x++)
      for (let y = Math.floor((py - r) / c); y <= Math.floor((py + r) / c); y++)
        for (let z = Math.floor((pz - r) / c); z <= Math.floor((pz + r) / c); z++) {
          const list = this.cells.get(this.key(x, y, z));
          if (!list) continue;
          for (const i of list) {
            const d = Math.hypot(p[i * 3] - px, p[i * 3 + 1] - py, p[i * 3 + 2] - pz);
            if (d <= r) each(i, d);
          }
        }
  }
}

/**
 * How the surface around a point bends, from the samples within r: below 0 it falls away from the point's plane
 * (a convex edge or corner), above 0 it rises (a concave corner or crease). About -0.2 right on a box's edge,
 * 0 on a flat face. Samples facing the other way (the far side of a thin wall, a piece inside) don't count.
 */
export function bendAt(s: Samples, grid: PointGrid, r: number, px: number, py: number, pz: number, nx: number, ny: number, nz: number): number {
  let sum = 0, weight = 0;
  grid.near(px, py, pz, r, (i, d) => {
    const facing = nx * s.normal[i * 3] + ny * s.normal[i * 3 + 1] + nz * s.normal[i * 3 + 2];
    if (facing < -0.3) return;
    const w = (1 - d / r) * s.area[i];
    sum += w * (nx * (s.pos[i * 3] - px) + ny * (s.pos[i * 3 + 1] - py) + nz * (s.pos[i * 3 + 2] - pz));
    weight += w;
  });
  return weight > 0 ? sum / weight / r : 0;
}

// ---- occlusion --------------------------------------------------------------------------------------

/** A bounding volume tree over the model's triangles, for rays. */
export class Bvh {
  private nodes: number[] = []; // per node: minx miny minz maxx maxy maxz, left or -first-1, right or count
  private order: Uint32Array;
  constructor(private m: Model) {
    const T = m.tris.length / 3;
    this.order = new Uint32Array(T);
    for (let i = 0; i < T; i++) this.order[i] = i;
    const cen = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) for (let c = 0; c < 3; c++)
      cen[t * 3 + c] = (m.p[m.tris[t * 3] * 3 + c] + m.p[m.tris[t * 3 + 1] * 3 + c] + m.p[m.tris[t * 3 + 2] * 3 + c]) / 3;
    this.build(0, T, cen);
  }
  private build(from: number, to: number, cen: Float64Array): number {
    const at = this.nodes.length;
    this.nodes.push(0, 0, 0, 0, 0, 0, 0, 0);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const clo = [Infinity, Infinity, Infinity], chi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      const t = this.order[i];
      for (let k = 0; k < 3; k++) {
        const v = this.m.tris[t * 3 + k] * 3;
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], this.m.p[v + c]);
          hi[c] = Math.max(hi[c], this.m.p[v + c]);
        }
      }
      for (let c = 0; c < 3; c++) {
        clo[c] = Math.min(clo[c], cen[t * 3 + c]);
        chi[c] = Math.max(chi[c], cen[t * 3 + c]);
      }
    }
    for (let c = 0; c < 3; c++) {
      this.nodes[at + c] = lo[c];
      this.nodes[at + 3 + c] = hi[c];
    }
    if (to - from <= 4) {
      this.nodes[at + 6] = -from - 1;
      this.nodes[at + 7] = to - from;
      return at;
    }
    const axis = [0, 1, 2].reduce((a, b) => (chi[b] - clo[b] > chi[a] - clo[a] ? b : a), 0);
    const mid = (clo[axis] + chi[axis]) / 2;
    let i = from, j = to - 1;
    while (i <= j) {
      if (cen[this.order[i] * 3 + axis] < mid) i++;
      else {
        const s = this.order[i];
        this.order[i] = this.order[j];
        this.order[j] = s;
        j--;
      }
    }
    if (i === from || i === to) i = (from + to) >> 1;
    const left = this.build(from, i, cen);
    const right = this.build(i, to, cen);
    this.nodes[at + 6] = left;
    this.nodes[at + 7] = right;
    return at;
  }
  /** Whether a ray from o along d hits a triangle closer than far. */
  hits(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): boolean {
    const n = this.nodes, p = this.m.p, tris = this.m.tris;
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    const stack = [0];
    while (stack.length) {
      const at = stack.pop()!;
      let t0 = 0, t1 = far;
      const ax = (n[at] - ox) * ix, bx = (n[at + 3] - ox) * ix;
      t0 = Math.max(t0, Math.min(ax, bx)); t1 = Math.min(t1, Math.max(ax, bx));
      const ay = (n[at + 1] - oy) * iy, by = (n[at + 4] - oy) * iy;
      t0 = Math.max(t0, Math.min(ay, by)); t1 = Math.min(t1, Math.max(ay, by));
      const az = (n[at + 2] - oz) * iz, bz = (n[at + 5] - oz) * iz;
      t0 = Math.max(t0, Math.min(az, bz)); t1 = Math.min(t1, Math.max(az, bz));
      if (t0 > t1) continue;
      if (n[at + 6] < 0) {
        const first = -n[at + 6] - 1;
        for (let i = first; i < first + n[at + 7]; i++) {
          const t = this.order[i];
          const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
          const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
          const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
          const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
          const det = e1x * hx + e1y * hy + e1z * hz;
          if (Math.abs(det) < 1e-12) continue;
          const f = 1 / det;
          const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2];
          const u = f * (sx * hx + sy * hy + sz * hz);
          if (u < 0 || u > 1) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
          const v = f * (dx * qx + dy * qy + dz * qz);
          if (v < 0 || u + v > 1) continue;
          const tt = f * (e2x * qx + e2y * qy + e2z * qz);
          if (tt > 1e-6 && tt < far) return true;
        }
      } else {
        stack.push(n[at + 6], n[at + 7]);
      }
    }
    return false;
  }
}

/** Directions spread evenly over a hemisphere about +Z, the horizon as much as the pole: a wall beside a spot counts. */
function hemisphere(count: number): number[][] {
  const out: number[][] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const z = 1 - (i + 0.5) / count;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const a = i * golden;
    out.push([r * Math.cos(a), r * Math.sin(a), z]);
  }
  return out;
}

const Rays = 16;
const Dirs = hemisphere(Rays);

/** Occlusion at one point, 0 (open sky) to 1 (closed in): rays over the hemisphere about n, turned by `turn`. */
function occlusionAt(bvh: Bvh, m: Model, px: number, py: number, pz: number, nx: number, ny: number, nz: number, turn: number, far = m.size * 0.35): number {
  const tx = Math.abs(nx) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let bx = nz * tx[1] - ny * tx[2], byy = nx * tx[2] - nz * tx[0], bz = ny * tx[0] - nx * tx[1];
  const bl = Math.hypot(bx, byy, bz) || 1;
  bx /= bl; byy /= bl; bz /= bl;
  const cx = ny * bz - nz * byy, cy = nz * bx - nx * bz, cz = nx * byy - ny * bx;
  const eps = m.size * 2e-4;
  const ox = px + nx * eps, oy = py + ny * eps, oz = pz + nz * eps;
  const c = Math.cos(turn), s = Math.sin(turn);
  let hit = 0;
  for (const d of Dirs) {
    const a = d[0] * c - d[1] * s, b = d[0] * s + d[1] * c;
    const dx = bx * a + cx * b + nx * d[2];
    const dy = byy * a + cy * b + ny * d[2];
    const dz = bz * a + cz * b + nz * d[2];
    if (bvh.hits(ox, oy, oz, dx, dy, dz, far)) hit++;
  }
  return hit / Dirs.length;
}

// ---- noise ------------------------------------------------------------------------------------------

export function hash(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz, seed);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), sx), lerp(c(0, 1, 0), c(1, 1, 0), sx), sy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), sx), lerp(c(0, 1, 1), c(1, 1, 1), sx), sy),
    sz,
  );
}

/** Four octaves of value noise, 0 to 1, about 0.5 on average. */
function fbm(x: number, y: number, z: number, seed: number): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let o = 0; o < 4; o++) {
    sum += amp * valueNoise(x, y, z, seed + o * 17);
    total += amp;
    x *= 2.03; y *= 2.03; z *= 2.03;
    amp *= 0.5;
  }
  return sum / total;
}

export const smooth = (lo: number, hi: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// ---- the bake ---------------------------------------------------------------------------------------

export interface MaskOptions {
  /** The mask's side in pixels. 512 by default (EDGEmat's mask size). */
  size?: number;
  /** How much weathering, 0 to 1; DefaultWeatherAmount by default. */
  amount?: number;
  /** Another seed gives another pattern from the same recipe. */
  seed?: number;
}

export interface BakedMask {
  /** White where the weathering layer shows. RGBA, grey. */
  mask: Pixels;
  /** The share of the part's texels it covers, over half. */
  coverage: number;
  /** How many texels the part's UVs cover. */
  texels: number;
}

/** The model's parts at full detail, ready for several bakes. */
export interface WeatherModel {
  material: string;
  model: Model;
  /** How wide wear runs along an edge, in metres: 2.5% of the model's size, 6 mm to 6 cm. */
  wear: number;
  /** How far occlusion looks, in metres; about a third of the model when not given. */
  reach?: number;
  /** The radius the surface's bend is read over. */
  radius: number;
  samples: Samples;
  grid: PointGrid;
  bvh: Bvh;
  /** Per mask size, worked out once (they don't depend on the recipe): where texels lie, their occlusion and bend. */
  texels: Map<number, Texels>;
  occlusion: Map<number, Float32Array>;
  bend: Map<number, Float32Array>;
  /** Convex samples, where streaks start; found when a recipe first needs them. */
  sources?: ColumnGrid;
}

/** label names the part in messages when it is picked by a test rather than a material's name. */
export async function loadWeatherModel(glb: string, material: PartPick, label?: string): Promise<WeatherModel> {
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(glb);
  const name = typeof material === "string" ? material : (label ?? "part");
  const model = readModel(doc, material, true, name);
  const wear = Math.min(0.06, Math.max(0.006, 0.025 * model.size));
  const radius = wear * 1.5;
  const samples = sampleSurface(model, wear / 3);
  return {
    material: name, model, wear, radius, samples, grid: new PointGrid(samples.pos, samples.count, radius), bvh: new Bvh(model),
    texels: new Map(), occlusion: new Map(), bend: new Map(),
  };
}

/** The samples on convex edges and corners, for streaks to run down from. */
function streakSources(w: WeatherModel, cell: number): ColumnGrid {
  if (w.sources) return w.sources;
  const s = w.samples, out: number[] = [];
  for (let i = 0; i < s.count; i++) {
    const b = bendAt(s, w.grid, w.radius, s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]);
    if (b < -0.06) out.push(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
  }
  return (w.sources = new ColumnGrid(Float32Array.from(out), cell));
}

/**
 * Points by column (x and z), each column's sorted by height: streaks look straight up, so a texel reads only the
 * columns around it, from its own height up, and stops in each at the first point close enough. A 3D grid searched
 * a drip's length (80 cm on a car) around every texel took minutes on the Type-66 (2026-12-14).
 */
export class ColumnGrid {
  private cols = new Map<number, Float32Array>(); // x y z, by y
  constructor(pos: Float32Array, private cell: number) {
    const lists = new Map<number, number[]>();
    for (let i = 0; i < pos.length / 3; i++) {
      const k = this.key(Math.floor(pos[i * 3] / cell), Math.floor(pos[i * 3 + 2] / cell));
      const l = lists.get(k);
      if (l) l.push(i);
      else lists.set(k, [i]);
    }
    for (const [k, l] of lists) {
      l.sort((a, b) => pos[a * 3 + 1] - pos[b * 3 + 1]);
      const col = new Float32Array(l.length * 3);
      l.forEach((i, j) => col.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], j * 3));
      this.cols.set(k, col);
    }
  }
  private key(x: number, z: number): number {
    return (x + 65536) * 131072 + (z + 65536);
  }
  /** How far up the nearest point is, more than lo and at most hi above, within dh <= a * dy + b across; else Infinity. */
  nearestAbove(px: number, py: number, pz: number, lo: number, hi: number, a: number, b: number): number {
    const r = a * hi + b, c = this.cell;
    let best = Infinity;
    for (let x = Math.floor((px - r) / c); x <= Math.floor((px + r) / c); x++)
      for (let z = Math.floor((pz - r) / c); z <= Math.floor((pz + r) / c); z++) {
        const col = this.cols.get(this.key(x, z));
        if (!col) continue;
        // The first point above py + lo, by halves.
        let l = 0, h = col.length / 3;
        while (l < h) {
          const m = (l + h) >> 1;
          if (col[m * 3 + 1] - py <= lo) l = m + 1;
          else h = m;
        }
        for (let j = l; j < col.length / 3; j++) {
          const dy = col[j * 3 + 1] - py;
          if (dy > hi || dy >= best) break;
          if (Math.hypot(col[j * 3] - px, col[j * 3 + 2] - pz) <= a * dy + b) {
            best = dy;
            break;
          }
        }
      }
    return best;
  }
}

/** Where each texel of the part lies on the model: its point, its face's normal. */
export interface Texels {
  covered: Uint8Array;
  pos: Float32Array;
  normal: Float32Array;
}

export function rasterize(m: Model, size: number): Texels {
  const covered = new Uint8Array(size * size);
  const pos = new Float32Array(size * size * 3);
  const normal = new Float32Array(size * size * 3);
  const T = m.tris.length / 3;
  for (let t = 0; t < T; t++) {
    if (!m.inPart[t]) continue;
    const uv = m.uv.get(t);
    if (!uv) continue;
    // Repeating UVs: bring the triangle into the 0 to 1 square by its lowest corner.
    const ou = Math.floor(Math.min(uv[0], uv[2], uv[4]));
    const ov = Math.floor(Math.min(uv[1], uv[3], uv[5]));
    const x0 = (uv[0] - ou) * size - 0.5, y0 = (uv[1] - ov) * size - 0.5;
    const x1 = (uv[2] - ou) * size - 0.5, y1 = (uv[3] - ov) * size - 0.5;
    const x2 = (uv[4] - ou) * size - 0.5, y2 = (uv[5] - ov) * size - 0.5;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-12) continue;
    const ia = m.tris[t * 3], ib = m.tris[t * 3 + 1], ic = m.tris[t * 3 + 2];
    // Half a pixel of slack, so texels on an island's rim are filled too.
    const slack = -0.75 / Math.sqrt(Math.abs(area));
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let b0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
        let b1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
        let b2 = 1 - b0 - b1;
        if (b0 < slack || b1 < slack || b2 < slack) continue;
        const i = y * size + x;
        // A texel inside a triangle wins over one only near its rim.
        const inside = b0 >= 0 && b1 >= 0 && b2 >= 0;
        if (covered[i] === 2 || (covered[i] === 1 && !inside)) continue;
        b0 = Math.max(0, b0); b1 = Math.max(0, b1); b2 = Math.max(0, b2);
        const s = b0 + b1 + b2;
        b0 /= s; b1 /= s; b2 /= s;
        for (let c = 0; c < 3; c++) {
          pos[i * 3 + c] = m.p[ia * 3 + c] * b0 + m.p[ib * 3 + c] * b1 + m.p[ic * 3 + c] * b2;
          normal[i * 3 + c] = m.fn[t * 3 + c];
        }
        covered[i] = inside ? 2 : 1;
      }
    }
  }
  return { covered, pos, normal };
}

/** Occlusion per texel, softened over its neighbours on the same island. */
export function texelOcclusion(w: WeatherModel, tx: Texels, size: number): Float32Array {
  const raw = new Float32Array(size * size);
  for (let i = 0; i < raw.length; i++) {
    if (!tx.covered[i]) continue;
    const p = i * 3;
    raw[i] = occlusionAt(w.bvh, w.model, tx.pos[p], tx.pos[p + 1], tx.pos[p + 2], tx.normal[p], tx.normal[p + 1], tx.normal[p + 2], hash(i, 7, 3, 11) * Math.PI * 2, w.reach);
  }
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (!tx.covered[i]) continue;
    let sum = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      const j = yy * size + xx;
      if (!tx.covered[j]) continue;
      // Only neighbours facing the same way: the next island in the UVs may be far away on the model.
      if (tx.normal[i * 3] * tx.normal[j * 3] + tx.normal[i * 3 + 1] * tx.normal[j * 3 + 1] + tx.normal[i * 3 + 2] * tx.normal[j * 3 + 2] < 0.8) continue;
      sum += raw[j];
      n++;
    }
    out[i] = n ? sum / n : raw[i];
  }
  return out;
}

/** Bakes one recipe's mask into the part's UVs. */
export function bakeMask(w: WeatherModel, recipe: WeatherRecipe, opts: MaskOptions = {}): BakedMask {
  const size = opts.size ?? DefaultMaskSize;
  const amount = Math.min(1, Math.max(0.05, opts.amount ?? DefaultWeatherAmount));
  const seed = (opts.seed ?? 1) * 7919 + recipe.id.length * 31;
  const m = w.model;
  const where = recipe.where;
  const wear = w.wear;
  const drip = Math.min(0.8, Math.max(0.05, 0.3 * m.size));
  const above = where.streaks ? streakSources(w, Math.max(wear, drip * 0.05)) : undefined;
  const fine = 1 / (wear * 2.5);
  const coarse = 1 / (0.18 * m.size);

  const value = new Float32Array(size * size);

  const shade = (px: number, py: number, pz: number, ny: number, occ: number, bend: number): number => {
    const breakup = fbm(px * fine, py * fine, pz * fine, seed);
    let v = 0;
    if (where.edges) {
      // Worn where the surface falls away: about -0.2 on a box's edge, 0 on a face.
      const e = smooth(0.02, 0.1, -bend * (0.6 + 0.8 * breakup));
      v = Math.max(v, where.edges * e * (0.55 + 0.9 * breakup));
    }
    if (where.crevices) {
      // A corner, but not a spot closed in on every side (under a box standing on it): nothing gets in, and nobody sees it.
      const c = Math.max(smooth(0.02, 0.1, bend * (0.6 + 0.8 * breakup)), smooth(0.25, 0.6, occ)) * (1 - smooth(0.85, 0.97, occ));
      v = Math.max(v, where.crevices * c * (0.6 + 0.8 * breakup));
    }
    if (where.tops) {
      // Dust settles where the sky is open: not under a lid.
      const up = smooth(0.45, 0.92, ny) * (1 - smooth(0.45, 0.85, occ));
      v = Math.max(v, where.tops * up * (0.5 + 0.7 * fbm(px * coarse * 3, py * coarse * 3, pz * coarse * 3, seed + 3)));
    }
    if (where.streaks && above) {
      const upright = 1 - smooth(0.35, 0.7, Math.abs(ny));
      if (upright > 0) {
        // The nearest edge above, in a narrow cone: the streak fades over a drip's length below it.
        const dy = above.nearestAbove(px, py, pz, wear * 0.5, drip, 0.15, wear * 0.5);
        const s = dy < drip ? Math.pow(1 - dy / drip, 1.5) : 0;
        // Streaks are long and thin: noise fine across, coarse down.
        const lines = fbm(px * fine * 1.5, py * fine * 0.12, pz * fine * 1.5, seed + 5);
        v = Math.max(v, where.streaks * upright * s * smooth(0.4, 0.75, lines) * 1.3);
      }
    }
    if (where.patches) {
      const blot = smooth(0.5, 0.68, fbm(px * coarse, py * coarse, pz * coarse, seed + 11));
      v = Math.max(v, where.patches * blot * (0.7 + 0.5 * breakup));
    }
    return Math.min(1.5, v);
  };

  let tx = w.texels.get(size);
  if (!tx) w.texels.set(size, (tx = rasterize(m, size)));
  const covered = tx.covered;
  let occ = w.occlusion.get(size);
  if (!occ && (where.crevices || where.tops)) w.occlusion.set(size, (occ = texelOcclusion(w, tx, size)));
  let bend = w.bend.get(size);
  if (!bend && (where.edges || where.crevices)) {
    bend = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      if (!covered[i]) continue;
      const p = i * 3;
      bend[i] = bendAt(w.samples, w.grid, w.radius, tx.pos[p], tx.pos[p + 1], tx.pos[p + 2], tx.normal[p], tx.normal[p + 1], tx.normal[p + 2]);
    }
    w.bend.set(size, bend);
  }
  for (let i = 0; i < size * size; i++) {
    if (!covered[i]) continue;
    value[i] = shade(tx.pos[i * 3], tx.pos[i * 3 + 1], tx.pos[i * 3 + 2], tx.normal[i * 3 + 1], occ ? occ[i] : 0, bend ? bend[i] : 0);
  }

  // How much: the same recipe light or heavy.
  const lo = 0.55 - 0.5 * amount, hi = lo + 0.35;
  const grey = new Uint8Array(size * size);
  let texels = 0, on = 0;
  for (let i = 0; i < grey.length; i++) {
    if (!covered[i]) continue;
    const g = smooth(lo, hi, value[i]);
    grey[i] = Math.round(g * 255);
    texels++;
    if (g > 0.5) on++;
  }
  dilate(grey, covered, size, 4);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < grey.length; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = grey[i];
    data[i * 4 + 3] = 255;
  }
  return { mask: { width: size, height: size, data }, coverage: texels ? on / texels : 0, texels };
}

/** Grows each island's texels outwards a few pixels, so sampling at a UV seam doesn't catch black. */
export function dilate(grey: Uint8Array, covered: Uint8Array, size: number, steps: number): void {
  let have = covered.slice();
  for (let s = 0; s < steps; s++) {
    const next = have.slice();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (have[i]) continue;
      let sum = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const j = yy * size + xx;
        if (have[j]) { sum += grey[j]; n++; }
      }
      if (n) { grey[i] = Math.round(sum / n); next[i] = 1; }
    }
    have = next;
  }
}

// ---- on a Desk prop ---------------------------------------------------------------------------------

/** One weathering layer of a look, as kept in the item. */
export interface WeatherLayer {
  recipe: string;
  label: string;
  surface: string;
  amount: number;
  seed: number;
  /** The mask, relative to the look's folder. */
  mask: string;
  coverage: number;
}

/** A weathered look: an appearance with some parts weathered, the original kept. */
export interface WeatherLook {
  /** The appearance's name in the game: <prop>_<look>. */
  appearance: string;
  /** Per part (its material): the base surface (when one is chosen), then its weathering layers, in mask order. */
  parts: Record<string, { base?: string; layers: WeatherLayer[]; recipe?: string; own?: number }>;
  // own: a game prop's layered part keeps its own layers under the weathering (FMd): their masks are the
  // .masklist's first `own` pictures, and `layers` follow from there.
  /** Game decals placed on its parts (FMb, core decal.ts): each a patch of a part's surface, shown in this look only. */
  decals?: LookDecal[];
  /** A model to look at in REDcode's 3D view: view.glb with each part's color tinted where its layers go. */
  view?: string;
  made: string;
}

/** A game decal on a part, in a look: a patch of the part's surface lifted 2 mm, wearing the decal's game material. */
export interface LookDecal {
  /** decal_1, decal_2, ...: unique in the look, and its submesh's material in the game is <prop>_<look>_<id>. */
  id: string;
  /** The decal's game material (an .mi on one of the game's mesh_decal shaders) and its name in words. */
  mi: string;
  title: string;
  /** The part it lies on (its material). */
  part: string;
  /** Where: the side it was placed from, the spot across that side (0 to 1, left to right and bottom to top), its
   *  width and height in metres and its turn in degrees. */
  side: string;
  at: [number, number];
  width: number;
  height: number;
  turn: number;
  /** The patch, a GLB in the look's folder (relative to it), and a picture of the decal for the preview, if any. */
  patch: string;
  picture?: string;
}

export interface WeatherRecord {
  looks: WeatherLook[];
}

export interface WeatherRequest {
  /** The Desk item's folder. */
  item: string;
  /** The part, by its name ("body") or its material. */
  part: string;
  /** The recipes, by id or label, laid on in this order. */
  recipes: string[];
  /** The look's name; "weathered" by default. Its appearance is <prop>_<look>. */
  look?: string;
  amount?: number;
  seed?: number;
  /** The game surface the part wears under its weathering in this look (WeatherBases' id or label, a game path or
   *  words). Without it the weathering goes on top of the game material the part wears on the Desk (weatherOver.ts), or
   *  of the game surface it was given in the project (EDGEmat's Use a Game Surface). */
  base?: string;
  size?: number;
  version?: string;
  /** The weathering recipe it came from, by its title, kept with the part (core recipe.ts). */
  recipe?: string;
}

export interface WeatherResult {
  look: WeatherLook;
  /** The part's own name and material. */
  part: { name: string; material: string };
  /** The look's folder in the item. */
  folder: string;
  /** The .masklist REDbridge turns into the part's .mlmask. */
  masklist: string;
  notes: string[];
}

export function itemOf(folder: string): { name: string; raw: string; prepared: PrepareResult } {
  const base = path.basename(folder);
  if (!base.endsWith(".prop.asset")) throw new WeatherError(`${folder} is not a Desk item (a <name>.prop.asset folder).`);
  const name = base.slice(0, -".prop.asset".length);
  const raw = path.join(folder, "source", "raw", name);
  const prepared = readPrepared(raw);
  if (!prepared) throw new WeatherError(`${name} isn't prepared yet: it has no prepared.json.`);
  return { name, raw, prepared };
}

export function partOf(prepared: PrepareResult, part: string): { name: string; material: string } {
  const k = part.trim().toLowerCase();
  const parts = prepared.parts ?? [];
  const byName = parts.find((p) => p.name.toLowerCase() === k || p.material.toLowerCase() === k);
  if (byName) return { name: byName.name, material: byName.material };
  const mat = prepared.materials.find((m) => m.toLowerCase() === k || m.toLowerCase().endsWith(`_${k}`));
  if (mat) return { name: mat, material: mat };
  const names = parts.length ? parts.map((p) => p.name) : prepared.materials;
  throw new WeatherError(`No part called ${part}. Its parts: ${names.join(", ")}.`);
}

export const weatherFile = (raw: string) => path.join(raw, "weathering", "weathering.json");

export function readWeather(raw: string): WeatherRecord {
  try {
    return JSON.parse(fs.readFileSync(weatherFile(raw), "utf8")) as WeatherRecord;
  } catch {
    return { looks: [] };
  }
}

export const lookSlug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "weathered";

/** Weathers one part of a Desk prop: its masks, a .masklist, a preview model, and the look in weathering.json. */
export async function weatherPart(req: WeatherRequest): Promise<WeatherResult> {
  const { name, raw, prepared } = itemOf(req.item);
  const part = partOf(prepared, req.part);
  if (!req.recipes.length) throw new WeatherError("Pick at least one kind of weathering.");
  const recipes = req.recipes.map((r) => {
    const found = weatherRecipe(r);
    if (!found) throw new WeatherError(`No weathering called ${r}. There are: ${WeatherPresets.map((p) => p.label).join(", ")}.`);
    return found;
  });
  const under = req.base ? weatherBase(req.base) : undefined;
  const gamePart = readGame(raw)?.parts.find((p) => p.material === part.material);
  if (gamePart?.kind === "decal") throw new WeatherError(`${part.name} is a decal: weather the part it lies on.`);
  // Its masks named but not read (REDbridge couldn't export them, as its first Linux build can't): without them the
  // weathering would take the place of the game's own layers, so say so instead.
  if (!req.base && gamePart?.kind === "layered" && gamePart.mask && !gamePart.masks?.length)
    throw new WeatherError(`${part.name}'s own game layers couldn't be read when it was opened, so weathering can't go on top of them. Pick a base surface to start it afresh, or open the prop again.`);
  const look = lookSlug(req.look ?? "weathered");
  const appearance = `${name}_${look}`;
  const folder = path.join(raw, "weathering", look);
  const layersDir = path.join(folder, `${part.material}_layers`);
  fs.rmSync(layersDir, { recursive: true, force: true });
  fs.mkdirSync(layersDir, { recursive: true });

  const model = await loadWeatherModel(prepared.glb, part.material);
  const amount = req.amount ?? DefaultWeatherAmount;
  const seed = req.seed ?? 1;
  const notes: string[] = [];
  const layerFile = (i: number) => `${part.material}_layers/${part.material}_${i}.png`;
  // A game prop's layered part (FMd, core gameProp.ts) keeps its own layers: its own masks first, as the game has
  // them, then the weathering's (EDGEmat #25). With a base named, it starts afresh like any other part.
  const own = !req.base && gamePart?.kind === "layered" && gamePart.masks?.length ? gamePart.masks : undefined;
  if (own) {
    // At the weathering's size: REDbridge's .mlmask import keeps every layer only when they share one size (a 128²
    // game mask beside 512² ones came back 64² and wrong; testing.md, "FMd: A game prop in EDGEfab"). Scaled smoothly,
    // as the game samples them.
    const size = req.size ?? DefaultMaskSize;
    own.forEach((m, i) => {
      const p = decode(fs.readFileSync(path.join(raw, m)), "image/png");
      fs.writeFileSync(path.join(folder, layerFile(i)), encodePng(p.width === size && p.height === size ? p : upscale(p, size)));
    });
  } else {
    // Layer 0, the base, reads no mask: the game's own masks keep it at 4×4.
    const base = new Uint8Array(4 * 4 * 4).fill(255);
    fs.writeFileSync(path.join(folder, layerFile(0)), encodePng({ width: 4, height: 4, data: base }));
  }
  const first = own ? own.length : 1;
  const layers: WeatherLayer[] = recipes.map((recipe, i) => {
    const baked = bakeMask(model, recipe, { size: req.size, amount, seed });
    fs.writeFileSync(path.join(folder, layerFile(first + i)), encodePng(baked.mask));
    if (baked.coverage < 0.01) notes.push(`${recipe.label} found almost nowhere to go on ${part.name}: it has few ${describeWhere(recipe.where)}. Try more weathering, or another kind.`);
    return { recipe: recipe.id, label: recipe.label, surface: recipe.surface, amount, seed, mask: layerFile(first + i), coverage: Math.round(baked.coverage * 1000) / 1000 };
  });
  if (!req.base && readPartMaterials(raw).parts[part.material]) notes.push(`${part.name} keeps the game material it wears; the weathering goes on top of it.`);
  if (own) notes.push(`${part.name} keeps its own ${own.length} game layers; the weathering goes on top of them.`);
  const masklist = path.join(folder, `${part.material}.masklist`);
  fs.writeFileSync(masklist, Array.from({ length: first + layers.length }, (_, i) => layerFile(i)).join("\n") + "\n");

  const record = readWeather(raw);
  let entry = record.looks.find((l) => l.appearance === appearance);
  if (!entry) {
    entry = { appearance, parts: {}, made: new Date().toISOString() };
    record.looks.push(entry);
  }
  entry.parts[part.material] = { ...(under ? { base: under } : {}), ...(own ? { own: own.length } : {}), layers, ...(req.recipe ? { recipe: req.recipe } : {}) };
  entry.made = new Date().toISOString();
  if (prepared.view && fs.existsSync(prepared.view)) {
    const view = path.join(folder, "view.glb");
    await drawPreview(prepared, folder, entry, view);
    entry.view = path.relative(raw, view).split(path.sep).join("/");
  }
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
  history(req.item, `weathered ${part.name} (${req.recipe ? `the recipe ${req.recipe}: ` : ""}${layers.map((l) => l.label).join(", ")}) in the look ${look}`, req.version);
  notes.push(
    `The game material for this look comes from EDGEmat (its layers through these masks, EDGEmat 0.4 or later): Add to Project carries the look into the project, with its own entity to place. Open in 3D shows a preview: the part's own colors tinted where each layer goes; the game shows the surfaces.`,
  );
  return { look: entry, part, folder, masklist, notes };
}

/** A mask scaled to size² the way the game samples it: bilinear, texel centres aligned, edges clamped. */
export function upscale(p: Pixels, size: number): Pixels {
  const out = new Uint8Array(size * size * 4);
  const at = (x: number, y: number, c: number) => p.data[(Math.min(p.height - 1, Math.max(0, y)) * p.width + Math.min(p.width - 1, Math.max(0, x))) * 4 + c];
  for (let y = 0; y < size; y++) {
    const fy = ((y + 0.5) * p.height) / size - 0.5;
    const y0 = Math.floor(fy), ty = fy - y0;
    for (let x = 0; x < size; x++) {
      const fx = ((x + 0.5) * p.width) / size - 0.5;
      const x0 = Math.floor(fx), tx = fx - x0;
      for (let c = 0; c < 4; c++) {
        const top = at(x0, y0, c) * (1 - tx) + at(x0 + 1, y0, c) * tx;
        const bottom = at(x0, y0 + 1, c) * (1 - tx) + at(x0 + 1, y0 + 1, c) * tx;
        out[(y * size + x) * 4 + c] = Math.round(top * (1 - ty) + bottom * ty);
      }
    }
  }
  return { width: size, height: size, data: out };
}

function describeWhere(w: WeatherWhere): string {
  const words: string[] = [];
  if (w.edges) words.push("edges");
  if (w.crevices) words.push("corners");
  if (w.tops) words.push("faces looking up");
  if (w.streaks) words.push("upright faces under an edge");
  return words.join(" or ") || "places for it";
}

/** view.glb with each weathered part's color texture tinted where its layers go: a preview, not the game's look. */
async function drawPreview(prepared: PrepareResult, folder: string, look: WeatherLook, out: string): Promise<void> {
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  // As the prop looks now: a part that wears a game material shows it under the weathering.
  const worn = partMaterialsView(path.dirname(path.dirname(folder)));
  const doc = await io.read(fs.existsSync(worn) ? worn : prepared.view!);
  for (const mat of doc.getRoot().listMaterials()) {
    const entry = look.parts[mat.getName()];
    if (!entry) continue;
    const tex = mat.getBaseColorTexture();
    let color: Pixels;
    if (tex?.getImage()) color = decode(tex.getImage()!, tex.getMimeType());
    else {
      const f = mat.getBaseColorFactor();
      color = { width: 4, height: 4, data: new Uint8Array(64).map((_, i) => Math.round(Math.pow(f[i % 4], i % 4 === 3 ? 1 : 1 / 2.2) * 255)) };
    }
    // A plain-colored part has a 4x4 picture: draw at the mask's size, or the weathering shrinks to nothing.
    if (color.width < DefaultMaskSize) color = resize(color, DefaultMaskSize, DefaultMaskSize);
    const data = color.data.slice();
    for (const layer of entry.layers) {
      const recipe = weatherRecipe(layer.recipe);
      if (!recipe) continue;
      const mask = resize(decode(fs.readFileSync(path.join(folder, layer.mask)), "image/png"), color.width, color.height);
      for (let i = 0; i < color.width * color.height; i++) {
        const a = mask.data[i * 4] / 255;
        if (!a) continue;
        for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(data[i * 4 + c] * (1 - a * 0.85) + recipe.preview[c] * a * 0.85);
      }
    }
    const tinted = doc.createTexture(`${mat.getName()}_weathered`).setImage(encodePng({ width: color.width, height: color.height, data })).setMimeType("image/png");
    mat.setBaseColorTexture(tinted).setBaseColorFactor([1, 1, 1, mat.getBaseColorFactor()[3]]);
  }
  for (const t of doc.getRoot().listTextures()) if (t.listParents().every((p) => p === doc.getRoot())) t.dispose();
  // The look's decals: each patch drawn with the decal's picture (its color texture, alpha blended), else a flat tint.
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  for (const d of look.decals ?? []) {
    const file = path.join(folder, d.patch);
    if (!fs.existsSync(file) || !scene) continue;
    const src = (await io.read(file)).getRoot().listMeshes()[0]?.listPrimitives()[0];
    if (!src) continue;
    const prim = doc.createPrimitive();
    for (const sem of src.listSemantics()) {
      const a = src.getAttribute(sem)!;
      prim.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(a.getArray()!.slice()).setBuffer(buffer));
    }
    const idx = src.getIndices();
    if (idx) prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(idx.getArray()!.slice()).setBuffer(buffer));
    const mat = doc.createMaterial(`${look.appearance}_${d.id}`).setAlphaMode("BLEND").setDoubleSided(false).setMetallicFactor(0).setRoughnessFactor(0.8);
    const pic = d.picture ? path.join(folder, d.picture) : undefined;
    if (pic && fs.existsSync(pic)) mat.setBaseColorTexture(doc.createTexture(`${look.appearance}_${d.id}`).setImage(fs.readFileSync(pic)).setMimeType("image/png"));
    else mat.setBaseColorFactor([0.9, 0.2, 0.6, 0.8]);
    prim.setMaterial(mat);
    scene.addChild(doc.createNode(`${look.appearance}_${d.id}`).setMesh(doc.createMesh(`${look.appearance}_${d.id}`).addPrimitive(prim)));
  }
  await io.write(out, doc);
}

/** Draws a look's preview again (its weathered parts and decals) as view.glb in its folder, and records it. */
export async function drawLookPreview(prepared: PrepareResult, raw: string, look: WeatherLook): Promise<void> {
  if (!prepared.view || !fs.existsSync(prepared.view)) return;
  // raw is <item>\source\raw\<prop>, and the look's appearance <prop>_<look>.
  const folder = path.join(raw, "weathering", look.appearance.slice(path.basename(raw).length + 1));
  const view = path.join(folder, "view.glb");
  await drawPreview(prepared, folder, look, view);
  look.view = path.relative(raw, view).split(path.sep).join("/");
}

/** After Rename: the looks' appearances, parts and mask files take the prop's new name (they start with the old one),
 *  and so do the names inside each look's preview model, which REDcode's 3D view lists. */
export async function renameWeather(raw: string, was: string, name: string): Promise<void> {
  const record = readWeather(raw);
  if (!record.looks.length) return;
  const renamed = (s: string) => (s === was ? name : s.startsWith(`${was}_`) ? name + s.slice(was.length) : s);
  const top = path.join(raw, "weathering");
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  for (const look of fs.readdirSync(top, { withFileTypes: true })) {
    if (!look.isDirectory()) continue;
    const dir = path.join(top, look.name);
    const view = path.join(dir, "view.glb");
    if (fs.existsSync(view)) {
      const doc = await io.read(view);
      for (const m of doc.getRoot().listMaterials()) m.setName(renamed(m.getName()));
      for (const t of doc.getRoot().listTextures()) t.setName(renamed(t.getName()));
      for (const m of doc.getRoot().listMeshes()) m.setName(renamed(m.getName()));
      for (const n of doc.getRoot().listNodes()) n.setName(renamed(n.getName()));
      await io.write(view, doc);
    }
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const to = renamed(e.name);
      if (e.isDirectory()) {
        for (const f of fs.readdirSync(path.join(dir, e.name))) if (renamed(f) !== f) fs.renameSync(path.join(dir, e.name, f), path.join(dir, e.name, renamed(f)));
      }
      if (e.name.endsWith(".masklist")) {
        const lines = fs.readFileSync(path.join(dir, e.name), "utf8").split("\n").map((l) => l.split("/").map(renamed).join("/"));
        fs.writeFileSync(path.join(dir, e.name), lines.join("\n"));
      }
      if (to !== e.name) fs.renameSync(path.join(dir, e.name), path.join(dir, to));
    }
  }
  for (const look of record.looks) {
    look.appearance = renamed(look.appearance);
    look.parts = Object.fromEntries(
      Object.entries(look.parts).map(([m, p]) => [renamed(m), { ...p, layers: p.layers.map((l) => ({ ...l, mask: l.mask.split("/").map(renamed).join("/") })) }]),
    );
    for (const d of look.decals ?? []) d.part = renamed(d.part);
  }
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
}

/** Removes a look, or one part from it. */
export async function removeWeather(item: string, look: string, part?: string, version?: string): Promise<WeatherRecord> {
  const { name, raw, prepared } = itemOf(item);
  const appearance = look.startsWith(`${name}_`) ? look : `${name}_${lookSlug(look)}`;
  const record = readWeather(raw);
  const entry = record.looks.find((l) => l.appearance === appearance);
  if (!entry) throw new WeatherError(`${name} has no look called ${look}.`);
  const folder = path.join(raw, "weathering", appearance.slice(name.length + 1));
  if (part) {
    const p = partOf(prepared, part);
    delete entry.parts[p.material];
    fs.rmSync(path.join(folder, `${p.material}_layers`), { recursive: true, force: true });
    fs.rmSync(path.join(folder, `${p.material}.masklist`), { force: true });
  }
  if (!part || (Object.keys(entry.parts).length === 0 && !entry.decals?.length)) {
    record.looks = record.looks.filter((l) => l !== entry);
    fs.rmSync(folder, { recursive: true, force: true });
  } else if (entry.view && prepared.view && fs.existsSync(prepared.view)) {
    // The look stays with its other parts: its preview drawn again without this one.
    await drawPreview(prepared, folder, entry, path.join(raw, entry.view));
  }
  fs.mkdirSync(path.dirname(weatherFile(raw)), { recursive: true });
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
  history(item, part ? `took the weathering off ${part} in ${look}` : `removed the look ${look}`, version);
  return record;
}

export function history(item: string, did: string, version?: string): void {
  try {
    const f = path.join(item, "asset.json");
    const asset = readRecord<AssetRecord>(item);
    asset.history = [...(asset.history ?? []), { tool: `EDGEfab ${version ?? ""}`.trim(), did, date: new Date().toISOString() }];
    fs.writeFileSync(f, JSON.stringify(asset, null, 2));
  } catch {
    // an item with no record still weathers
  }
}
