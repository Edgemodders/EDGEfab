// FSc, weathering on a whole building (plan.md, "Buildings"): each piece weathered by where it stands. A piece is one
// mesh used many times, so it is weathered once for each part of the building it stands in (the ground floor, the storeys
// between, the top one), from the building's own shape around one of its copies: dirt starts at the street, streaks
// start under the ledge or the roof edge above, dust doesn't settle under a balcony. In the game that is one appearance
// more per mesh (FSd); here each is drawn by EDGEmat's core as the game wears it: the piece's own layers, then the
// weathering's. Kept in EDGEfab's data folder by what it was made from. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import {
  applyLayerEdit, layerDefault, LayerFields, loadMicroblends, loadSurfaceTextures, MaskSize, meshMaterials, openSetup, parseSetup, presetNames, renderMaterials, setupToJson, templateOf, withSetup,
  type BridgeClient, type Library, type MaskSet, type MaterialUse, type OpenedSetup, type Setup, type SetupLayer,
} from "@edgemodders/edgemat-core";
import type { BuildingPart } from "./building";
import { buildingKind, type BuildingKind, type BuildingWeathering } from "./buildingWear";
import { slug } from "./config";
import { encodePng, type Pixels } from "./pixels";
import { trianglesOf, type MeshInfo, type PieceTriangles, type Pictures, type PlacedThing, type WearHook } from "./placed";
import { bendAt, Bvh, ColumnGrid, dilate, hash, ModelBuilder, PointGrid, rasterize, sampleSurface, smooth, texelOcclusion, type Model, type WeatherModel } from "./weather";

/** Raised when the same building's weathering would come out different. */
export const BuildingWearVersion = 1;
/** The most layers a layered material holds (the game's .mlsetup). */
const MostLayers = 20;

// ---------------------------------------------------------------- where

/** The part of the building a piece stands in: what the same mesh is weathered alike in. */
export function wearZone(p: BuildingPart, rows: number): string | undefined {
  if (p.role === "glass") return undefined;
  if (p.slot.startsWith("base ")) return "ground"; // the row under the street wears what the ground floor's does
  const row = Number(/^(?:front|right|back|left) (\d+)-/.exec(p.slot)?.[1] ?? 0);
  if (!row) return p.role === "roof" || p.role === "edge" ? p.role : "mid";
  return row === 1 ? "ground" : row === rows ? "top" : "mid";
}

type Vec3 = [number, number, number];
type Box = [Vec3, Vec3];

/** From a thing's own space (the game's axes) to the building's. */
function toBuilding(t: PlacedThing): (x: number, y: number, z: number) => Vec3 {
  const a = ((t.turn ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), [sx, sy, sz] = t.scale ?? [1, 1, 1];
  return (x, y, z) => [t.at[0] + x * sx * c - y * sy * s, t.at[1] + x * sx * s + y * sy * c, t.at[2] + z * sz];
}
/** And back into another's, which keeps its own metres. */
function intoPiece(t: PlacedThing): (p: Vec3) => Vec3 {
  const a = ((t.turn ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), [sx, sy, sz] = t.scale ?? [1, 1, 1];
  return (p) => {
    const x = p[0] - t.at[0], y = p[1] - t.at[1];
    return [(x * c + y * s) / sx, (y * c - x * s) / sy, (p[2] - t.at[2]) / sz];
  };
}

function boxOf(tris: PieceTriangles[]): Box {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { points } of tris) for (let i = 0; i < points.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], points[i]);
    hi[i % 3] = Math.max(hi[i % 3], points[i]);
  }
  return [lo, hi];
}

/** How much of the building around a piece counts, in metres: to the sides and out, down, and up (where streaks start). */
const Around = { side: 2, down: 1, up: 3.5 };

/** The things around a piece whose boxes come near it, each with its place in the piece's own space. */
function neighbours(rep: PlacedThing, box: Box, things: PlacedThing[], boxes: Map<string, Box>): { thing: PlacedThing; map: (x: number, y: number, z: number) => Vec3 }[] {
  const lo: Vec3 = [box[0][0] - Around.side, box[0][1] - Around.side, box[0][2] - Around.down];
  const hi: Vec3 = [box[1][0] + Around.side, box[1][1] + Around.side, box[1][2] + Around.up];
  const back = intoPiece(rep);
  const out: { thing: PlacedThing; map: (x: number, y: number, z: number) => Vec3 }[] = [];
  for (const thing of things) {
    const b = boxes.get(thing.mesh);
    if (!b || thing === rep) continue;
    const to = toBuilding(thing), map = (x: number, y: number, z: number) => back(to(x, y, z));
    const l: Vec3 = [Infinity, Infinity, Infinity], h: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 8; k++) {
      const q = map(b[k & 1][0], b[(k >> 1) & 1][1], b[(k >> 2) & 1][2]);
      for (let c = 0; c < 3; c++) {
        l[c] = Math.min(l[c], q[c]);
        h[c] = Math.max(h[c], q[c]);
      }
    }
    if ([0, 1, 2].every((c) => h[c] > lo[c] && l[c] < hi[c])) out.push({ thing, map });
  }
  return out;
}

// ---------------------------------------------------------------- the shape and the bake

/** How wide wear is on a wall, how far a streak runs, how far a recess's shade reaches, in metres. */
const Wear = 0.12, Drip = 3.2, Reach = 1.8;
/** How far a surface bends before it counts as an edge or a ledge: a box's edge is 0.2, lapped boards about 0.06. */
const Edge = 0.09;

interface PieceShape {
  model: Model;
  weather: WeatherModel;
  /** Per triangle of the piece: its submesh. */
  chunk: Map<number, number>;
  /** The piece's run along the wall and its height, which the noise repeats over so that neighbours meet. */
  run: number;
  from: number;
  high: number;
}

/** A piece and what stands around it, as one model in the piece's own space (glTF's axes: up is Y). */
function shapeOf(own: PieceTriangles[], box: Box, around: { map: (x: number, y: number, z: number) => Vec3; tris: PieceTriangles[] }[]): PieceShape {
  const made = new ModelBuilder();
  const chunk = new Map<number, number>();
  let n = 0;
  for (const s of own) {
    if (!s.uv) continue;
    const node = made.nodeNames.push(String(s.chunk)) - 1;
    for (let i = 0; i + 8 < s.points.length; i += 9) {
      const ids = [0, 3, 6].map((k) => made.id(s.points[i + k], s.points[i + k + 2], -s.points[i + k + 1]));
      const at = (i / 9) * 6;
      if (made.add(ids[0], ids[1], ids[2], true, node, () => [...s.uv!.subarray(at, at + 6)])) chunk.set(n++, s.chunk);
    }
  }
  const lo: Vec3 = [box[0][0] - Around.side, box[0][1] - Around.side, box[0][2] - Around.down];
  const hi: Vec3 = [box[1][0] + Around.side, box[1][1] + Around.side, box[1][2] + Around.up];
  const other = made.nodeNames.push("around") - 1;
  for (const { map, tris } of around) for (const { points } of tris) for (let i = 0; i + 8 < points.length; i += 9) {
    const q = [0, 3, 6].map((k) => map(points[i + k], points[i + k + 1], points[i + k + 2]));
    if ([0, 1, 2].some((c) => Math.max(q[0][c], q[1][c], q[2][c]) < lo[c] || Math.min(q[0][c], q[1][c], q[2][c]) > hi[c])) continue;
    made.add(made.id(q[0][0], q[0][2], -q[0][1]), made.id(q[1][0], q[1][2], -q[1][1]), made.id(q[2][0], q[2][2], -q[2][1]), false, other);
  }
  const model = made.model(true, "piece");
  const radius = Wear * 1.5;
  const samples = sampleSurface(model, Wear / 2);
  const weather: WeatherModel = { material: "piece", model, wear: Wear, radius, reach: Reach, samples, grid: new PointGrid(samples.pos, samples.count, radius), bvh: new Bvh(model), texels: new Map(), occlusion: new Map(), bend: new Map() };
  const from = Math.round(box[1][0] * 2) / 2;
  return { model, weather, chunk, from, run: Math.max(1, Math.round((box[1][0] - box[0][0]) * 2) / 2), high: Math.max(1, Math.round(box[1][2])) };
}

/**
 * Where water runs down from: the edges of what stands out, read over a third of a metre, so a wall of lapped boards or
 * bricks is one wall and not a ledge every board. A fifth of the samples is enough: a run is wider than they are apart.
 * An upright edge, with more of itself above and below, sheds nothing: a window frame's sides would run all the way.
 */
function ledges(w: WeatherModel): ColumnGrid {
  const s = w.samples, r = 0.35, grid = new PointGrid(s.pos, s.count, r), out: number[] = [];
  for (let i = 0; i < s.count; i += 5) {
    const p = i * 3;
    if (bendAt(s, grid, r, s.pos[p], s.pos[p + 1], s.pos[p + 2], s.normal[p], s.normal[p + 1], s.normal[p + 2]) < -Edge) out.push(s.pos[p], s.pos[p + 1], s.pos[p + 2]);
  }
  const edges = Float32Array.from(out), flipped = edges.map((v, i) => (i % 3 === 1 ? -v : v));
  const up = new ColumnGrid(edges, 0.25), down = new ColumnGrid(flipped, 0.25);
  const lips: number[] = [];
  for (let i = 0; i < edges.length; i += 3) {
    const [x, y, z] = [edges[i], edges[i + 1], edges[i + 2]];
    if (up.nearestAbove(x, y, z, 0.15, 0.5, 0, 0.1) < 0.5 && down.nearestAbove(x, -y, z, 0.15, 0.5, 0, 0.1) < 0.5) continue;
    lips.push(x, y, z);
  }
  return new ColumnGrid(Float32Array.from(lips), 0.25);
}

/**
 * Noise over a piece that repeats at its ends: a wall 3 m wide and one 6 m wide have the same values where they meet,
 * so a stain goes on across the joint. `cell` metres, across and up. The two level axes are alike, for corners.
 */
function wallNoise(s: PieceShape, across: number, up: number, seed: number): (x: number, y: number, z: number) => number {
  const ease = (t: number) => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const mod = (i: number, n: number) => ((i % n) + n) % n;
  // Each octave's grid of values, worked out as they are met: many texels share one.
  const octaves = [0, 1, 2, 3].map((o) => {
    const nx = Math.max(1, Math.round((s.run / across) * 2 ** o)), ny = Math.max(1, Math.round((s.high / up) * 2 ** o));
    return { nx, ny, amp: 0.5 ** (o + 1), seed: seed + o * 17, values: new Float64Array(nx * ny * nx).fill(-1) };
  });
  const total = octaves.reduce((t, o) => t + o.amp, 0);
  return (x, y, z) => {
    let sum = 0;
    for (const { nx, ny, amp, seed: salt, values } of octaves) {
      const fx = ((x - s.from) / s.run) * nx, fy = (y / s.high) * ny, fz = (z / s.run) * nx;
      const xi = Math.floor(fx), yi = Math.floor(fy), zi = Math.floor(fz);
      const tx = ease(fx - xi), ty = ease(fy - yi), tz = ease(fz - zi);
      const x0 = mod(xi, nx), x1 = (x0 + 1) % nx, y0 = mod(yi, ny), y1 = (y0 + 1) % ny, z0 = mod(zi, nx), z1 = (z0 + 1) % nx;
      const at = (i: number, j: number, k: number) => {
        const lo = Math.min(i, k), hi = Math.max(i, k), n = (lo * ny + j) * nx + hi;
        return values[n] >= 0 ? values[n] : (values[n] = hash(lo, j, hi, salt));
      };
      sum += amp * mix(
        mix(mix(at(x0, y0, z0), at(x1, y0, z0), tx), mix(at(x0, y1, z0), at(x1, y1, z0), tx), ty),
        mix(mix(at(x0, y0, z1), at(x1, y0, z1), tx), mix(at(x0, y1, z1), at(x1, y1, z1), tx), ty),
        tz,
      );
    }
    return sum / total;
  };
}

/** Whether a surface is metal, or paint on it, from its place in the game's surfaces. */
const isMetal = (p: string) => /\\(?:metal|grunge\\rust[^\\]*|car_paint)\\/i.test(p);

/**
 * One kind's mask over a piece's own UVs. `ground`: how high above the street the piece's foot stands. `metal`: which
 * texels wear metal now, so rust keeps to it and plaster doesn't peel off steel.
 */
export function bakeWall(s: PieceShape, w: WeatherModel, kind: BuildingKind, opts: { size: number; amount: number; seed: number; ground: number; metal?: Uint8Array }): Pixels {
  const { size } = opts;
  const { where } = kind;
  const seed = opts.seed * 7919 + kind.id.length * 31;
  let tx = w.texels.get(size);
  if (!tx) w.texels.set(size, (tx = rasterize(w.model, size)));
  let occ = w.occlusion.get(size);
  if (!occ && (where.crevices || where.tops)) w.occlusion.set(size, (occ = texelOcclusion(w, tx, size)));
  let bend = w.bend.get(size);
  if (!bend && (where.edges || where.crevices)) {
    bend = new Float32Array(size * size);
    for (let i = 0; i < bend.length; i++) {
      if (!tx.covered[i]) continue;
      const p = i * 3;
      bend[i] = bendAt(w.samples, w.grid, w.radius, tx.pos[p], tx.pos[p + 1], tx.pos[p + 2], tx.normal[p], tx.normal[p + 1], tx.normal[p + 2]);
    }
    w.bend.set(size, bend);
  }
  const above = where.streaks ? (s.weather.sources ??= ledges(s.weather)) : undefined;
  // A soft foot, so the microblend frays the edge rather than the mask drawing it.
  const lo = 0.5 - 0.5 * opts.amount, hi = lo + 0.65;
  const most = kind.wear.most * Math.min(1, 0.6 + 0.5 * opts.amount) * 255;
  const noise = {
    rough: wallNoise(s, 0.5, 0.5, seed), top: wallNoise(s, 1, 1, seed + 3), line: wallNoise(s, 0.3, 4, seed + 5),
    foot: wallNoise(s, 1.5, 4, seed + 7), patch: wallNoise(s, 2.5, 2, seed + 11),
  };
  const grey = new Uint8Array(size * size);
  for (let i = 0; i < grey.length; i++) {
    if (!tx.covered[i]) continue;
    const x = tx.pos[i * 3], y = tx.pos[i * 3 + 1], z = tx.pos[i * 3 + 2], ny = tx.normal[i * 3 + 1];
    const o = occ ? occ[i] : 0, b = bend ? bend[i] : 0;
    const rough = noise.rough(x, y, z);
    let v = 0;
    if (where.edges) v = Math.max(v, where.edges * smooth(Edge * 0.6, Edge * 1.5, -b * (0.5 + rough)) * (0.35 + 1.2 * rough));
    if (where.crevices) v = Math.max(v, where.crevices * Math.max(smooth(Edge * 0.6, Edge * 1.5, b * (0.5 + rough)), smooth(0.3, 0.7, o)) * (1 - smooth(0.88, 0.98, o)) * (0.45 + rough));
    if (where.tops) v = Math.max(v, where.tops * smooth(0.45, 0.92, ny) * (1 - smooth(0.5, 0.9, o)) * (0.45 + 0.9 * noise.top(x, y, z)));
    if (where.streaks && above && Math.abs(ny) < 0.7) {
      const dy = above.nearestAbove(x, y, z, 0.04, Drip, 0, 0.2);
      if (dy < Drip) {
        // Long and thin: fine across, nearly the same all the way down; each runs as far as its own strength.
        const line = noise.line(x, y, z);
        const far = Drip * (0.25 + 0.75 * smooth(0.35, 0.75, line));
        const s1 = Math.pow(Math.max(0, 1 - dy / far), 1.2);
        v = Math.max(v, where.streaks * (1 - smooth(0.35, 0.7, Math.abs(ny))) * s1 * smooth(0.38, 0.62, line) * 1.35);
      }
    }
    if (where.patches) v = Math.max(v, where.patches * smooth(0.5, 0.64, noise.patch(x, y, z)) * (0.6 + 0.7 * rough));
    if (where.foot) {
      const up = opts.ground + y, reach = (0.4 + opts.amount) * (0.4 + 2 * noise.foot(x, y, z));
      v = Math.max(v, where.foot * Math.pow(1 - smooth(0, 1, up / reach), 1.3) * (0.55 + 0.8 * rough));
    }
    if (opts.metal) v *= opts.metal[i] ? kind.metal : kind.other;
    grey[i] = Math.round(smooth(lo, hi, Math.min(1.5, v)) * most);
  }
  dilate(grey, tx.covered, size, 4);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < grey.length; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = grey[i];
    data[i * 4 + 3] = 255;
  }
  return { width: size, height: size, data };
}

/** Metres of wall to one UV across, from the triangles' areas. */
function metresPerUv(tris: PieceTriangles[]): number {
  let wall = 0, uv = 0;
  for (const s of tris) for (let i = 0; s.uv && i + 8 < s.points.length; i += 9) {
    const p = s.points, k = (i / 9) * 6, u = s.uv;
    const a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], b = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    wall += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
    uv += Math.abs((u[k + 2] - u[k]) * (u[k + 5] - u[k + 1]) - (u[k + 4] - u[k]) * (u[k + 3] - u[k + 1])) / 2;
  }
  return uv > 0 ? Math.sqrt(wall / uv) : 20;
}

/** The setup with a kind laid on top, worn as the game's kits wear it at this piece's texture scale. */
export function withKind(setup: Setup, kind: BuildingKind, metres: number, lib: Library): Setup {
  const plain = Object.fromEntries(LayerFields.map((f) => [f, layerDefault(f)])) as unknown as SetupLayer;
  const at = setup.layers.length;
  const next: Setup = { ...setup, json: undefined, layers: [...setup.layers, plain] };
  const { wear } = kind;
  const t = templateOf(lib, kind.surface);
  const tiled = (m: number) => Math.round((metres / m) * 100) / 100;
  const made = applyLayerEdit(next, at, { material: kind.surface }, lib).setup;
  return applyLayerEdit(
    made, at,
    {
      matTile: tiled(wear.tile), opacity: wear.opacity,
      ...(wear.color && t && presetNames(t, "colorScale").includes(wear.color) ? { colorScale: wear.color } : {}),
      microblend: wear.microblend, mbTile: tiled(wear.mbTile), microblendContrast: wear.contrast, microblendNormalStrength: wear.mbNormal ?? 0,
    },
    lib,
  ).setup;
}

// ---------------------------------------------------------------- which pieces, and one of them weathered

/** What a bake needs around it: the game through REDbridge, EDGEmat's library, and the pieces' own shapes. */
export interface WearAt {
  bridge: BridgeClient;
  lib: Library;
  /** EDGEmat's working folder. */
  dir: string;
  store: string;
  infos: Map<string, MeshInfo>;
  chunksOf(mesh: string, look: string): string[];
}

/** One of a piece's materials with its weathering on top. */
export interface WornMaterial {
  use: MaterialUse;
  own: OpenedSetup;
  /** The setup with the kinds' layers, and every layer's mask, the piece's own first. */
  setup: Setup;
  masks: MaskSet;
}

export interface WearPlan {
  kinds: BuildingKind[];
  /** Pieces weathered alike, by `mesh@look@zone`. */
  groups: Map<string, BuildingPart[]>;
  /** The group a piece belongs to; undefined for one that wears nothing. */
  placeOf(p: PlacedThing): string | undefined;
  /** The copy of a group its weathering is baked from, with what stands around it, and what it is kept under. */
  of(place: string): { rep: BuildingPart; box: Box; near: ReturnType<typeof neighbours>; key: string };
  tris: Map<string, PieceTriangles[]>;
}

/** A building's pieces by where they stand, each group baked from the copy nearest the middle of its side. */
export async function wearPlan(at: Pick<WearAt, "store" | "infos" | "lib">, parts: BuildingPart[], w: BuildingWeathering): Promise<WearPlan> {
  const kinds = w.kinds.map((k) => buildingKind(k)).filter((k): k is BuildingKind => !!k);
  const rows = Math.max(1, ...parts.map((p) => Number(/^\w+ (\d+)-/.exec(p.slot)?.[1] ?? 1)));
  const placeOf = (p: PlacedThing) => {
    const zone = wearZone(p as BuildingPart, rows);
    return zone && at.infos.has(p.mesh) ? `${p.mesh}@${p.look}@${zone}` : undefined;
  };
  const groups = new Map<string, BuildingPart[]>();
  for (const p of parts) {
    const k = placeOf(p);
    if (k) groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const middle = (l: BuildingPart[]) => {
    const seen = l.filter((p) => p.role !== "behind");
    const side = seen[0]?.slot.split(" ")[0];
    const mine = (seen.length ? seen : l).filter((p) => !side || p.slot.startsWith(side));
    const list = mine.length ? mine : l;
    return list[Math.floor((list.length - 1) / 2)];
  };
  const tris = new Map<string, PieceTriangles[]>(), boxes = new Map<string, Box>();
  for (const mesh of new Set(parts.map((p) => p.mesh))) {
    if (!at.infos.has(mesh)) continue;
    const t = await trianglesOf(at.store, mesh);
    tris.set(mesh, t);
    boxes.set(mesh, boxOf(t));
  }
  const found = new Map<string, ReturnType<WearPlan["of"]>>();
  return {
    kinds, groups, placeOf, tris,
    of: (place) => {
      const has = found.get(place);
      if (has) return has;
      const rep = middle(groups.get(place)!), box = boxes.get(rep.mesh)!, near = neighbours(rep, box, parts, boxes);
      const key = createHash("sha1").update(JSON.stringify({
        v: BuildingWearVersion, library: at.lib.key, mesh: rep.mesh, look: rep.look, kinds, amount: w.amount, seed: w.seed,
        // The street matters to a piece near it only.
        up: rep.at[2] < 4 ? round(rep.at[2]) : null,
        near: near.map(({ thing, map }) => [thing.mesh, ...map(0, 0, 0).map(round), ...map(-1, 0, 0).map(round)].join()).sort(),
      })).digest("hex").slice(0, 16);
      const made = { rep, box, near, key };
      found.set(place, made);
      return made;
    },
  };
}

/**
 * One group's layered materials weathered. What is baked is kept in the store, so a building that was drawn goes into
 * the city without baking it again. `full`: a material had no room for every kind.
 */
export async function wearPiece(at: WearAt, plan: WearPlan, place: string, w: BuildingWeathering, each: (m: WornMaterial) => unknown): Promise<{ full: boolean }> {
  const { rep, box, near, key } = plan.of(place), mine = plan.tris.get(rep.mesh)!;
  const appearance = at.infos.get(rep.mesh)!.appearances.has(rep.look) ? rep.look : "default";
  const uses = (await meshMaterials(at.bridge, rep.mesh, appearance))[0]?.materials.filter((m) => m.multilayered && m.setup && m.mask) ?? [];
  const chunks = at.chunksOf(rep.mesh, rep.look);
  let shape: PieceShape | undefined, full = false;
  for (const use of uses) {
    const worn = mine.filter((t) => t.uv && chunks[t.chunk] === use.name);
    if (!worn.length) continue;
    const own = await openSetup(at.bridge, at.lib, at.dir, { gamePath: use.setup! }, use.mask);
    if (!own.masks) throw new Error(own.maskError ?? "its masks can't be read");
    const on = plan.kinds.slice(0, Math.max(0, MostLayers - own.setup.layers.length));
    if (on.length < plan.kinds.length) full = true;
    if (!on.length) continue;
    const keptIn = path.join(at.store, "worn", key), list = path.join(keptIn, `${slug(use.name, "material")}.json`);
    const together = (setup: Setup, files: string[]) => ({ use, own, setup, masks: { ...own.masks!, name: `${own.masks!.name}_${key}_${slug(use.name, "m")}`, count: own.setup.layers.length + files.length, files: [...own.masks!.files.slice(0, own.setup.layers.length), ...files] } });
    try {
      const was = JSON.parse(fs.readFileSync(list, "utf8")) as { setup: never; files: string[] }, files = was.files.map((f) => path.join(keptIn, f));
      if (files.length === on.length && files.every((f) => fs.existsSync(f))) {
        await each(together(parseSetup(was.setup), files));
        continue;
      }
    } catch {
      // not kept yet
    }
    shape ??= shapeOf(mine, box, near.map(({ thing, map }) => ({ map, tris: plan.tris.get(thing.mesh) ?? [] })));
    const made = drawKinds({ shape, chunks, entry: use.name, own, on, metres: metresPerUv(worn), w, ground: rep.at[2], dir: keptIn, lib: at.lib });
    fs.writeFileSync(`${list}.tmp`, JSON.stringify({ setup: setupToJson(made.setup), files: made.files.map((f) => path.basename(f)) }));
    fs.renameSync(`${list}.tmp`, list);
    await each(together(made.setup, made.files));
  }
  return { full };
}

// ---------------------------------------------------------------- drawn

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Weathering for drawPlaced: which pieces wear it, and each one's pictures. */
export function weatheredBuilding(parts: BuildingPart[], w: BuildingWeathering): WearHook {
  return async ({ bridge, lib, dir, store, infos, chunksOf, keep, texturesDir, notes, log }) => {
    const pictures = new Map<string, Pictures>();
    const hashes = new Map<string, string>();
    if (!w.kinds.some((k) => buildingKind(k)) || !lib) return { of: () => undefined, pictures };
    const plan = await wearPlan({ store, infos, lib }, parts, w), { groups } = plan;
    const of = (t: PlacedThing) => {
      const k = plan.placeOf(t);
      return k ? hashes.get(k) : undefined;
    };

    // Each one drawn, or taken from what is kept.
    let n = 0, drawn = 0, full = 0;
    for (const place of groups.keys()) {
      n++;
      const { rep, key: made } = plan.of(place);
      hashes.set(place, made);
      const file = path.join(texturesDir, `${slug(path.win32.basename(rep.mesh, ".mesh"), "piece")}_worn_${made}.json`);
      const take = (entries: Record<string, Pictures>) => {
        for (const [e, p] of Object.entries(entries)) pictures.set(`${made}@${e}`, p);
      };
      if ([...pictures.keys()].some((k) => k.startsWith(`${made}@`))) continue;
      try {
        take((JSON.parse(fs.readFileSync(file, "utf8")) as { entries: Record<string, Pictures> }).entries);
        continue;
      } catch {
        // not kept yet
      }
      log(`weathering its pieces, ${n} of ${groups.size}`);
      const name = path.win32.basename(rep.mesh, ".mesh");
      const problems: string[] = [];
      const entries: Record<string, Pictures> = {};
      try {
        const appearance = infos.get(rep.mesh)!.appearances.has(rep.look) ? rep.look : "default";
        const did = await wearPiece({ bridge, lib, dir, store, infos, chunksOf }, plan, place, w, async ({ use, own, setup, masks }) => {
          await loadMicroblends(bridge, dir, setup.layers.map((l) => l.microblend).filter(Boolean));
          await loadSurfaceTextures(bridge, lib, dir, setup.layers.map((l) => l.material).filter(Boolean));
          const opened = withSetup({ ...own, masks }, setup, lib, dir);
          const r = (await renderMaterials(bridge, lib, dir, { mesh: rep.mesh, appearance, materials: [use.name] }, (l) => problems.push(l), () => opened))[use.name];
          const p = r ? keep(r) : undefined;
          if (p) entries[use.name] = p;
        });
        if (did.full) full++;
      } catch (e) {
        problems.push(e instanceof Error ? e.message : String(e));
      }
      for (const p of problems) log(`  ${name}: ${p}`);
      take(entries);
      drawn++;
      if (!problems.length) {
        fs.mkdirSync(texturesDir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ entries }));
      } else notes.push(`${name}'s weathering couldn't all be drawn (${problems[0]}).`);
    }
    if (full) notes.push(`${full} of its materials had no room for every kind: a game material holds ${MostLayers} layers.`);
    if (drawn) log(`${drawn} pieces weathered`);
    return { of, pictures };
  };
}

/** A material's own layers with the weathering's on top: the setup, and the kinds' masks as files. */
function drawKinds(o: { shape: PieceShape; chunks: string[]; entry: string; own: OpenedSetup; on: BuildingKind[]; metres: number; w: BuildingWeathering; ground: number; dir: string; lib: Library }) {
  const { shape, own } = o;
  // The piece's triangles with this material; what is worked out per texel is this material's.
  const inPart = new Uint8Array(shape.model.inPart.length);
  for (const [t, c] of shape.chunk) if (o.chunks[c] === o.entry) inPart[t] = 1;
  const model: Model = { ...shape.model, inPart };
  const weather: WeatherModel = { ...shape.weather, model, texels: new Map(), occlusion: new Map(), bend: new Map() };
  const metal = metalTexels(own);
  const files: string[] = [];
  let setup = own.setup;
  fs.mkdirSync(o.dir, { recursive: true });
  for (const kind of o.on) {
    const mask = bakeWall(shape, weather, kind, { size: MaskSize, amount: o.w.amount, seed: o.w.seed, ground: o.ground, metal });
    const f = path.join(o.dir, `${slug(o.entry, "material")}_${kind.id}.png`);
    fs.writeFileSync(f, encodePng(mask));
    files.push(f);
    setup = withKind(setup, kind, o.metres, o.lib);
  }
  return { setup, files };
}

/** Where the material wears metal now, from which of its layers shows; nothing when that isn't known. */
function metalTexels(own: OpenedSetup): Uint8Array | undefined {
  const pick = own.composite?.pick;
  if (!pick?.length) return undefined;
  const side = Math.round(Math.sqrt(pick.length)), metal = own.setup.layers.map((l) => isMetal(l.material));
  const out = new Uint8Array(MaskSize * MaskSize);
  for (let y = 0; y < MaskSize; y++) for (let x = 0; x < MaskSize; x++) {
    out[y * MaskSize + x] = metal[pick[Math.floor((y * side) / MaskSize) * side + Math.floor((x * side) / MaskSize)]] ? 1 : 0;
  }
  return out;
}
