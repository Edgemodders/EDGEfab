// Where the drawings on a part are (GM8, docs/plan.md "What's painted on a part"): the painted mask is flat, in the
// texture's space, so each of its pixels is found on the model, and those near each other on one face are one drawing.
// Each has a place (its middle, the way it faces, its size), so one of the game's own decals can go there instead: as a
// patch cut from the part's surface, in every level of detail, and as a picture in the part's own texture for a 3D view.
// A place is worked out from the drawing's mask each time, never kept, so a prop given another size keeps its decals.

import type { DrawnDecal } from "./drawnDecals";
import { DecalError, makePatch, type Patch } from "./decal";
import { blank, type Pixels } from "./pixels";
import type { Model } from "./weather";

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A place on the part's surface: its middle, its facing, which way is up, its size in metres. */
export interface Place { center: V3; dir: V3; up: V3; width: number; height: number }

export interface Spot {
  /** Its places: one, or one for each side of a part that uses its texture twice. */
  places: Place[];
  /** Its part of the drawings' mask, white where it is, as large as that mask. */
  mask: Pixels;
  /** Its share of the drawings, 0 to 1. */
  share: number;
}

/** The mask is looked at this fine: every pixel of 1024 would be four times the work for the same places. */
const Grid = 512;

/** Calls `on` for each cell of a `size` square grid whose middle lies in a triangle (its UVs), with its place in it. */
function raster(uv: ArrayLike<number>, size: number, slack: number, on: (cell: number, a: number, b: number, c: number) => void): void {
  const x = [uv[0] * size, uv[2] * size, uv[4] * size], y = [uv[1] * size, uv[3] * size, uv[5] * size];
  const d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
  if (Math.abs(d) < 1e-9) return;
  // A little past its edges, so nothing is missed between two triangles: `slack` pixels.
  const longest = Math.max(Math.hypot(x[0] - x[1], y[0] - y[1]), Math.hypot(x[1] - x[2], y[1] - y[2]), Math.hypot(x[2] - x[0], y[2] - y[0]));
  const out = (-slack * longest) / Math.abs(d);
  const wrap = (v: number) => ((v % size) + size) % size;
  for (let py = Math.floor(Math.min(...y) - slack); py <= Math.max(...y) + slack; py++) for (let px = Math.floor(Math.min(...x) - slack); px <= Math.max(...x) + slack; px++) {
    const a = ((y[1] - y[2]) * (px + 0.5 - x[2]) + (x[2] - x[1]) * (py + 0.5 - y[2])) / d;
    const b = ((y[2] - y[0]) * (px + 0.5 - x[2]) + (x[0] - x[2]) * (py + 0.5 - y[2])) / d;
    const c = 1 - a - b;
    if (a < out || b < out || c < out) continue;
    on(wrap(py) * size + wrap(px), a, b, c);
  }
}

const cornersOf = (m: Model, t: number): V3[] => [0, 1, 2].map((k) => {
  const i = m.tris[t * 3 + k] * 3;
  return [m.p[i], m.p[i + 1], m.p[i + 2]];
});
const facingOf = (m: Model, t: number): V3 => [m.fn[t * 3], m.fn[t * 3 + 1], m.fn[t * 3 + 2]];
const mix = (v: V3[], a: number, b: number, c: number): V3 => [0, 1, 2].map((k) => v[0][k] * a + v[1][k] * b + v[2][k] * c) as V3;

/** Whether a mask is white at each cell of the grid: where a quarter of the cell is. */
function coarse(mask: Pixels): Uint8Array {
  const sum = new Float32Array(Grid * Grid), n = new Float32Array(Grid * Grid);
  for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) {
    const c = Math.floor((y * Grid) / mask.height) * Grid + Math.floor((x * Grid) / mask.width);
    sum[c] += mask.data[(y * mask.width + x) * 4];
    n[c]++;
  }
  return Uint8Array.from(sum, (s, i) => (n[i] && s / n[i] > 64 ? 1 : 0));
}

interface Cluster { cells: Set<number>; area: number; place: Place }

/** The pixels of a mask found on the part, in groups near each other on one face. */
function clusters(m: Model, white: Uint8Array): Cluster[] {
  const pos: V3[] = [], nor: V3[] = [], at: number[] = [], area: number[] = [];
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const [t, uv] of m.uv) {
    const v = cornersOf(m, t), n = facingOf(m, t);
    for (const p of v) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
    const hits: [number, V3][] = [];
    raster(uv, Grid, 0.5, (cell, a, b, c) => white[cell] && hits.push([cell, mix(v, a, b, c)]));
    const flat = Math.abs((uv[2] - uv[0]) * (uv[5] - uv[1]) - (uv[4] - uv[0]) * (uv[3] - uv[1])) * Grid * Grid;
    const world = Math.hypot(...cross(add(v[1], v[0], -1), add(v[2], v[0], -1)));
    for (const [cell, p] of hits) {
      pos.push(p); nor.push(n); at.push(cell);
      area.push(flat > 0.5 ? world / flat : world / 2 / hits.length);
    }
  }
  if (!pos.length) return [];
  // Letters of one word are apart: what lies within this of another is the same drawing.
  const reach = 0.03 * Math.hypot(...add(max, min, -1)), size = reach / 1.5;
  interface Cell { ids: number[]; n: V3; parent: number }
  const cells: Cell[] = [], byKey = new Map<string, number>();
  const main = (n: V3) => {
    const k = [0, 1, 2].reduce((b, i) => (Math.abs(n[i]) > Math.abs(n[b]) ? i : b), 0);
    return k * 2 + (n[k] < 0 ? 1 : 0);
  };
  const keyOf = (c: number[], face: number) => `${c.join()},${face}`;
  const grid: number[][] = [];
  pos.forEach((p, i) => {
    const c = p.map((x) => Math.floor(x / size)), key = keyOf(c, main(nor[i]));
    let id = byKey.get(key);
    if (id === undefined) {
      id = cells.length;
      byKey.set(key, id);
      cells.push({ ids: [], n: [0, 0, 0], parent: id });
      grid.push(c);
    }
    cells[id].ids.push(i);
    cells[id].n = add(cells[id].n, nor[i], area[i]);
  });
  const root = (i: number): number => {
    while (cells[i].parent !== i) i = cells[i].parent = cells[cells[i].parent].parent;
    return i;
  };
  cells.forEach((c, i) => {
    const n = unit(c.n);
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let f = 0; f < 6; f++) {
      const o = byKey.get(keyOf([grid[i][0] + x, grid[i][1] + y, grid[i][2] + z], f));
      if (o !== undefined && o !== i && dot(n, unit(cells[o].n)) > 0.5) cells[root(o)].parent = root(i);
    }
  });
  const groups = new Map<number, number[]>();
  cells.forEach((c, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), ...c.ids]));
  return [...groups.values()].map((ids): Cluster => {
    const dir = unit(ids.reduce((s, i) => add(s, nor[i], area[i]), [0, 0, 0] as V3));
    // A picture's top is up; on a top or an underside, it points to the back, as Put a Decal On has it.
    const over: V3 = Math.abs(dir[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const up = unit(add(over, dir, -dot(over, dir))), right = cross(up, dir);
    // Its box, without the odd stray pixel at its ends.
    const ends = (axis: V3): [number, number] => {
      const v = ids.map((i) => dot(pos[i], axis)).sort((a, b) => a - b);
      return [v[Math.floor(v.length * 0.005)], v[Math.min(v.length - 1, Math.ceil(v.length * 0.995))]];
    };
    const [r0, r1] = ends(right), [u0, u1] = ends(up);
    const depth = ids.map((i) => dot(pos[i], dir)).sort((a, b) => a - b)[Math.floor(ids.length / 2)];
    const center = add(add(add([0, 0, 0], right, (r0 + r1) / 2), up, (u0 + u1) / 2), dir, depth);
    return { cells: new Set(ids.map((i) => at[i])), area: ids.reduce((s, i) => s + area[i], 0), place: { center, dir, up, width: r1 - r0, height: u1 - u0 } };
  }).sort((a, b) => b.area - a.area);
}

/** Smaller than this share of the biggest isn't worth a decal of its own: it keeps its own picture. */
const SmallShare = 0.04;
const MaxSpots = 12;

/** The drawings on a part, the largest first: a mask of them all, each found on the model. */
export function spotsOn(m: Model, mask: Pixels): Spot[] {
  const found: Cluster[][] = [];
  const all = clusters(m, coarse(mask));
  const sum = all.reduce((s, c) => s + c.area, 0);
  for (const c of all) {
    // The same pixels elsewhere on the part: another place of the same drawing.
    const twin = found.find((s) => [...c.cells].filter((x) => s[0].cells.has(x)).length > c.cells.size / 2);
    if (twin) twin.push(c);
    else if (found.length < MaxSpots && c.area >= SmallShare * all[0].area && c.cells.size >= 12) found.push([c]);
  }
  return found.map((s) => {
    const white = new Uint8Array(Grid * Grid);
    // A pixel wider, so its soft edge goes with it.
    for (const c of s) for (const i of c.cells) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const cx = (i % Grid) + x, cy = Math.floor(i / Grid) + y;
      if (cx >= 0 && cy >= 0 && cx < Grid && cy < Grid) white[cy * Grid + cx] = 1;
    }
    const out = blank(mask.width, mask.height, [0, 0, 0, 255]);
    for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) {
      if (!white[Math.floor((y * Grid) / mask.height) * Grid + Math.floor((x * Grid) / mask.width)]) continue;
      const i = (y * mask.width + x) * 4;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = mask.data[i];
    }
    return { places: s.map((c) => c.place), mask: out, share: sum ? s[0].area / sum : 1 };
  });
}

/** Where a drawing is now, from its own mask. */
export function placesOf(m: Model, mask: Pixels): Place[] {
  const all = clusters(m, coarse(mask));
  return all.filter((c) => c.area >= 0.3 * all[0].area).map((c) => c.place);
}

/** Where a decal's drawing goes in a drawing's place: as large as fits it, at its shape, `scale` times that. */
export function fitTo(place: Place, d: Pick<DrawnDecal, "box" | "width" | "height">, scale = 1): { width: number; height: number } {
  const w = (d.box[2] - d.box[0]) * d.width, h = (d.box[3] - d.box[1]) * d.height;
  const k = Math.min(place.width / w, place.height / h) * scale;
  return { width: w * k, height: h * k };
}

/** How deep a decal of this size reaches, as makePatch has it. */
const depthOf = (w: number, h: number) => Math.min(0.15, Math.max(0.02, 0.25 * Math.max(w, h)));

/** The part's triangles in a place's box, facing its way. */
function under(m: Model, place: Place, width: number, height: number): number[] {
  const right = cross(place.up, place.dir), depth = depthOf(width, height) * 1.5;
  const out: number[] = [];
  for (let t = 0; t < m.tris.length / 3; t++) {
    if (!m.inPart[t] || dot(facingOf(m, t), place.dir) < 0.2) continue;
    const v = cornersOf(m, t).map((p) => add(p, place.center, -1));
    const off = (axis: V3, half: number) => { const s = v.map((p) => dot(p, axis)); return Math.min(...s) > half || Math.max(...s) < -half; };
    if (off(right, width / 2) || off(place.up, height / 2) || off(place.dir, depth)) continue;
    out.push(t);
  }
  return out;
}

/** A decal's patch in a place: the part's surface there, cut to the decal's drawing, its picture over it. */
export function patchIn(m: Model, place: Place, d: Pick<DrawnDecal, "box" | "width" | "height">, scale = 1): Patch | undefined {
  const { width, height } = fitTo(place, d, scale);
  const near = under(m, place, width, height);
  if (!near.length) return undefined;
  const inPart = new Uint8Array(m.inPart.length);
  for (const t of near) inPart[t] = 1;
  const only = { ...m, inPart };
  const right = cross(place.up, place.dir);
  let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  for (const t of near) for (const p of cornersOf(m, t)) {
    r0 = Math.min(r0, dot(p, right)); r1 = Math.max(r1, dot(p, right));
    u0 = Math.min(u0, dot(p, place.up)); u1 = Math.max(u1, dot(p, place.up));
  }
  const x = dot(place.center, right), y = dot(place.center, place.up);
  // The very middle may be a gap in the surface (a window): then a little beside it.
  for (const [dx, dy] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
    try {
      const p = makePatch(only, {
        side: { id: "drawing", label: "Drawing", dir: place.dir, up: place.up },
        at: [(x + dx * width - r0) / (r1 - r0 || 1), (y + dy * height - u0) / (u1 - u0 || 1)], width, height, turn: 0, lift: 0.002,
      });
      const [b0, b1, b2, b3] = d.box;
      for (let i = 0; i < p.uvs.length; i += 2) {
        p.uvs[i] = b0 + p.uvs[i] * (b2 - b0);
        p.uvs[i + 1] = b1 + p.uvs[i + 1] * (b3 - b1);
      }
      return p;
    } catch (e) {
      if (!(e instanceof DecalError)) throw e;
    }
  }
  return undefined;
}

/** A pixel of a picture between its own, see-through counted in. */
function sample(p: Pixels, u: number, v: number, out: number[]): void {
  const x = Math.min(p.width - 1, Math.max(0, u * p.width - 0.5)), y = Math.min(p.height - 1, Math.max(0, v * p.height - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  let a = 0, r = 0, g = 0, b = 0;
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const i = (Math.min(p.height - 1, y0 + dy) * p.width + Math.min(p.width - 1, x0 + dx)) * 4, k = (w * p.data[i + 3]) / 255;
    a += k; r += k * p.data[i]; g += k * p.data[i + 1]; b += k * p.data[i + 2];
  }
  out[0] = a ? r / a : 0; out[1] = a ? g / a : 0; out[2] = a ? b / a : 0; out[3] = a * 255;
}

/** Lays a decal's picture into the part's own texture space (`onto`, see-through), for a 3D view. */
export function layIn(onto: Pixels, m: Model, place: Place, d: Pick<DrawnDecal, "box" | "width" | "height">, picture: Pixels, scale = 1): void {
  const { width, height } = fitTo(place, d, scale);
  const right = cross(place.up, place.dir), [b0, b1, b2, b3] = d.box, px = [0, 0, 0, 0];
  for (const t of under(m, place, width, height)) {
    const uv = m.uv.get(t);
    if (!uv) continue;
    const v = cornersOf(m, t).map((p) => add(p, place.center, -1));
    raster(uv, onto.width, 1, (cell, a, b, c) => {
      const p = mix(v, a, b, c);
      const x = dot(p, right) / width + 0.5, y = 0.5 - dot(p, place.up) / height;
      if (x < 0 || y < 0 || x > 1 || y > 1) return;
      sample(picture, b0 + x * (b2 - b0), b1 + y * (b3 - b1), px);
      if (px[3] > onto.data[cell * 4 + 3]) for (let k = 0; k < 4; k++) onto.data[cell * 4 + k] = Math.round(px[k]);
    });
  }
}

/** A drawing seen straight on, cut from the part's picture by its mask: what it is swapped from. */
export function straight(m: Model, place: Place, picture: Pixels, mask: Pixels, longest = 256): Pixels {
  const k = longest / Math.max(place.width, place.height);
  const w = Math.max(8, Math.round(place.width * k)), h = Math.max(8, Math.round(place.height * k));
  const out = blank(w, h, [0, 0, 0, 0]), near = new Float32Array(w * h).fill(-Infinity);
  const right = cross(place.up, place.dir);
  const pick = (p: Pixels, u: number, v: number) => {
    const wrap = (x: number) => x - Math.floor(x);
    return (Math.min(p.height - 1, Math.floor(wrap(v) * p.height)) * p.width + Math.min(p.width - 1, Math.floor(wrap(u) * p.width))) * 4;
  };
  for (const t of under(m, place, place.width, place.height)) {
    const uv = m.uv.get(t);
    if (!uv) continue;
    const v = cornersOf(m, t).map((p) => add(p, place.center, -1));
    const X = v.map((p) => (dot(p, right) / place.width + 0.5) * w), Y = v.map((p) => (0.5 - dot(p, place.up) / place.height) * h), Z = v.map((p) => dot(p, place.dir));
    const d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]);
    if (Math.abs(d) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(h - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(w - 1, Math.max(...X)); x++) {
      const a = ((Y[1] - Y[2]) * (x + 0.5 - X[2]) + (X[2] - X[1]) * (y + 0.5 - Y[2])) / d, b = ((Y[2] - Y[0]) * (x + 0.5 - X[2]) + (X[0] - X[2]) * (y + 0.5 - Y[2])) / d, c = 1 - a - b;
      if (a < -0.01 || b < -0.01 || c < -0.01) continue;
      const z = Z[0] * a + Z[1] * b + Z[2] * c, i = y * w + x;
      if (z <= near[i]) continue;
      near[i] = z;
      const U = uv[0] * a + uv[2] * b + uv[4] * c, V = uv[1] * a + uv[3] * b + uv[5] * c;
      const p = pick(picture, U, V), q = pick(mask, U, V);
      out.data.set([picture.data[p], picture.data[p + 1], picture.data[p + 2], mask.data[q]], i * 4);
    }
  }
  return out;
}
