// Keep as Painted (GM8d, docs/plan.md "GM8 What's painted on a part"): one thing on a part, such as a paper notice or a
// tray, keeps its painted look while the part around it wears a game material. The modder clicks it in the 3D view. What
// "it" is, is read from the picture: from the click outward to the first edges that close round it, over the texture's
// seams too, so a notice cut in two by the texture is still one. An edge further out is the next larger thing, for Bigger.
// What is kept goes the way of a drawing (drawings.ts): the part's own picture, as a decal over its game material.

import { DecalSides } from "./decal";
import { oklab, SortSize, type Where } from "./paintSort";
import { encodePng, resize, type Pixels } from "./pixels";

type V3 = [number, number, number];
const S = SortSize, N = S * S;

/** One size of what was clicked. */
export interface SpotSize {
  /** White where it is, SortSize square, in the picture's UV space: a PNG. */
  readonly mask: Buffer;
  /** As it stands on the part, in metres. */
  width: number;
  height: number;
  /** Its surface, in square metres. */
  area: number;
  /** No edge closes round it: a round piece of what is there. */
  round: boolean;
}

export interface SpotSizes {
  /** The smallest first. */
  sizes: SpotSize[];
  /** The one most likely meant. */
  best: number;
  /** The clicked place in the picture, 0 to 1. */
  uv: [number, number];
}

/** The pixel at a place in the picture, 0 to 1; -1 when the part doesn't use it. */
export function pixelAtUv(where: Where, [u, v]: [number, number]): number {
  const on = (x: number) => Math.min(S - 1, Math.max(0, Math.floor(x * S))), i = on(v) * S + on(u);
  return where.facing[i] > 5 ? -1 : i;
}

/** The place of the picture (a pixel) nearest to a point on the model; -1 when the part is further than `most` metres. */
export function pixelAt(where: Where, at: V3, most: number): number {
  let best = -1, d = most * most;
  for (let i = 0; i < N; i++) {
    if (where.facing[i] > 5) continue;
    const x = where.pos[i * 3] - at[0], y = where.pos[i * 3 + 1] - at[1], z = where.pos[i * 3 + 2] - at[2], q = x * x + y * y + z * z;
    if (q < d) { d = q; best = i; }
  }
  return best;
}

/** The place of the picture at a spot of a side of the part, `spot` across and up it, 0 to 1, as Put a Decal On has it. */
export function pixelOn(where: Where, side: (typeof DecalSides)[number], spot: [number, number]): number {
  const { dir, up } = side, right: V3 = [up[1] * dir[2] - up[2] * dir[1], up[2] * dir[0] - up[0] * dir[2], up[0] * dir[1] - up[1] * dir[0]];
  const on = (i: number, a: V3) => where.pos[i * 3] * a[0] + where.pos[i * 3 + 1] * a[1] + where.pos[i * 3 + 2] * a[2];
  let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  for (let i = 0; i < N; i++) {
    if (where.facing[i] > 5) continue;
    const r = on(i, right), u = on(i, up);
    r0 = Math.min(r0, r); r1 = Math.max(r1, r); u0 = Math.min(u0, u); u1 = Math.max(u1, u);
  }
  const r = r0 + spot[0] * (r1 - r0), u = u0 + spot[1] * (u1 - u0), near = Math.max(r1 - r0, u1 - u0) / 150;
  let best = -1, out = -Infinity;
  for (let i = 0; i < N; i++) {
    if (where.facing[i] > 5 || Math.abs(on(i, right) - r) > near || Math.abs(on(i, up) - u) > near) continue;
    const d = on(i, dir);
    if (d > out) { out = d; best = i; }
  }
  return best;
}

/** How many steps the strength of an edge is told in, and the strongest that counts (OKLab). */
const Steps = 1024, Strongest = 0.5;
/** An edge starts to be felt this many pixels before it: what is found is grown back by it. */
const Felt = 4;
/** The smallest thing worth keeping: pixels, and its share of the part. */
const LeastPixels = 24;
/** Larger than this share of the part, it is the part. */
const Most = 0.3;
/** One size is this much larger than the last; further apart than `Leap`, a round one goes between. */
const Apart = 1.3, Leap = 7, Rounder = 3.5;

/**
 * What is at a pixel of a part's picture, in every size it may be meant. `where`: where each pixel lies on the model
 * (PartLook.where).
 */
export function spotSizes(picture: Pixels, where: Where, pixel: number): SpotSizes | undefined {
  if (pixel < 0 || where.facing[pixel] > 5) return undefined;
  let had = read.get(picture);
  if (had?.where !== where) read.set(picture, (had = { where, ...readPicture(picture, where) }));
  return sizesAt(had, where, pixel);
}

/** What is the same for every click on a picture: the next click on it is quick. */
const read = new WeakMap<Pixels, { where: Where } & ReturnType<typeof readPicture>>();

function readPicture(picture: Pixels, where: Where) {
  const on = (i: number) => where.facing[i] < 6;
  const p = picture.width === S && picture.height === S ? picture : resize(picture, S, S);
  const same = (i: number, j: number) => on(j) && where.piece[i] === where.piece[j];

  // ---- its colors, a little smoothed, and how strong an edge is at each pixel ----------------------------------------
  const raw = new Float32Array(N * 3), c = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) if (on(i)) raw.set(oklab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]), i * 3);
  const around = (i: number, r: number, f: (j: number) => void) => {
    const x = i % S, y = (i - x) / S;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < S && Y < S) f(Y * S + X);
    }
  };
  for (let i = 0; i < N; i++) {
    if (!on(i)) continue;
    let n = 0, a = 0, b = 0, d = 0;
    around(i, 1, (j) => { if (same(i, j)) { n++; a += raw[j * 3]; b += raw[j * 3 + 1]; d += raw[j * 3 + 2]; } });
    c[i * 3] = a / n; c[i * 3 + 1] = b / n; c[i * 3 + 2] = d / n;
  }
  const apart = (i: number, j: number) => Math.hypot(c[i * 3] - c[j * 3], c[i * 3 + 1] - c[j * 3 + 1], c[i * 3 + 2] - c[j * 3 + 2]);
  const edge = new Float32Array(N), wall = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    if (!on(i)) continue;
    const x = i % S, y = (i - x) / S;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) for (const k of [1, 2]) {
      const at = (q: number) => { const X = x + q * dx, Y = y + q * dy; return X >= 0 && Y >= 0 && X < S && Y < S && same(i, Y * S + X) ? Y * S + X : i; };
      // At the rim of a piece of the texture only one side is there: that half counts for the whole.
      const m = at(-k), n = at(k);
      if (m !== n) edge[i] = Math.max(edge[i], apart(m, n) * (m === i || n === i ? 1.5 : 1));
    }
  }
  // A gap of a pixel in an edge is closed: each pixel is as hard to cross as the hardest beside it.
  const step = (v: number) => Math.min(Steps - 1, Math.round((v / Strongest) * (Steps - 1)));
  for (let i = 0; i < N; i++) if (on(i)) {
    let m = edge[i];
    around(i, 1, (j) => { if (edge[j] > m && same(i, j)) m = edge[j]; });
    wall[i] = step(m);
  }

  // ---- over the texture's seams: what lies side by side on the model ---------------------------------------------------
  const size = pixelSizes(where);
  const seams = seamsOf(where, size.typical);
  const beside = (i: number, f: (j: number, cross: number) => void) => {
    const x = i % S;
    if (x > 0 && same(i, i - 1)) f(i - 1, 0);
    if (x < S - 1 && same(i, i + 1)) f(i + 1, 0);
    if (i >= S && same(i, i - S)) f(i - S, 0);
    if (i < N - S && same(i, i + S)) f(i + S, 0);
    for (const j of seams.get(i) ?? []) f(j, step(apart(i, j)));
  };

  // ---- which pixels run into one another as harder and harder edges may be crossed, all over the part, as a tree ------------
  // A node is a shape: what hangs together at its level. Its parent is the shape it runs into at the next one.
  const tree = treeOf(on, beside, wall, size.area);
  let part = 0;
  for (let i = 0; i < N; i++) if (on(i)) part += size.area[i];
  return { c, wall, size, beside, tree, part };
}

function sizesAt({ c, wall, size, beside, tree, part }: ReturnType<typeof readPicture>, where: Where, pixel: number): SpotSizes | undefined {
  const around = (i: number, r: number, f: (j: number) => void) => {
    const x = i % S, y = (i - x) / S;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < S && Y < S) f(Y * S + X);
    }
  };
  const same = (i: number, j: number) => where.facing[j] < 6 && where.piece[i] === where.piece[j];
  let start = pixel;
  around(pixel, 2, (j) => { if (same(pixel, j) && wall[j] < wall[start]) start = j; });
  const least = Math.max(LeastPixels * size.typical ** 2, part * 2e-5);

  // A shape that stays as it is while the edges it may cross get harder is a thing: something closes round it.
  const chain: number[] = [];
  for (let n = start; n >= 0; n = tree.parent[n]) if (n >= N && (!chain.length || tree.area[n] > tree.area[chain[chain.length - 1]])) chain.push(n);
  const held = chain.map((n, k) => {
    let e = k;
    while (e + 1 < chain.length && tree.area[chain[e + 1]] <= tree.area[n] * 1.25) e++;
    const until = e + 1 < chain.length ? tree.level[chain[e + 1]] : Steps;
    return { to: tree.level[n] + Math.floor((until - 1 - tree.level[n]) * 0.6), area: tree.area[n], held: Math.log((until + 12) / (tree.level[n] + 12)) };
  }).filter((h) => h.held > 0.2 && h.area >= least && h.area <= part * Most).sort((a, b) => b.held - a.held);
  const things = held.filter((h, i) => !held.slice(0, i).some((m) => Math.max(m.area, h.area) < Math.min(m.area, h.area) * 1.5));
  const mark = new Int32Array(N);
  let marks = 0;
  const shapes: { ids: number[]; area: number; held: number; round: boolean }[] = [];
  for (const t of things) {
    const ids = shapeOf(start, t.to, beside, wall, mark, ++marks);
    const filled = filledOut(ids, pixel, beside, size.area, mark, marks);
    if (filled) shapes.push({ ids: filled.ids, area: filled.area, held: t.held, round: false });
  }

  // ---- boxes: what stands out as an upright box, though an edge of it is weak somewhere -----------------------------------
  const boxes = boxesRound(start, where, c, beside, size.area, size.typical, mark, () => ++marks);
  for (const b of boxes) if (b.area >= least && b.area <= part * Most) shapes.push({ ids: b.ids, area: b.area, held: b.score * 12, round: false });
  const edges: typeof shapes = [];
  for (const s of shapes.sort((a, b) => a.area - b.area)) {
    const last = edges[edges.length - 1];
    if (last && s.area < last.area * Apart) { if (s.held > last.held) edges[edges.length - 1] = s; } else edges.push(s);
  }

  // ---- no edge for a long way: round pieces of what is there in between ------------------------------------------------------
  const centre: V3 = [where.pos[start * 3], where.pos[start * 3 + 1], where.pos[start * 3 + 2]];
  const roundOf = (r: number, within?: number[]) => {
    // The surface within `r` of the click, as one goes along it, so not the far side of a thin wall.
    const allowed = ++marks;
    for (const i of within ?? []) mark[i] = allowed;
    const taken = ++marks, ids = [start];
    mark[start] = taken;
    for (let k = 0; k < ids.length; k++) beside(ids[k], (j) => {
      if (mark[j] === taken || (within && mark[j] !== allowed) || Math.hypot(where.pos[j * 3] - centre[0], where.pos[j * 3 + 1] - centre[1], where.pos[j * 3 + 2] - centre[2]) > r) return;
      mark[j] = taken;
      ids.push(j);
    });
    return { ids, area: ids.reduce((s, i) => s + size.area[i], 0), held: 0, round: true };
  };
  const out: typeof shapes = [];
  let had = least * 2;
  for (const s of [...edges, undefined]) {
    const area = s?.area ?? part * Most;
    for (let a = had * Rounder; area / a > Leap / Rounder; a *= Rounder) out.push(roundOf(Math.sqrt(a / Math.PI), s?.ids));
    if (s) { out.push(s); had = s.area; }
  }
  if (!out.length) return undefined;
  // The one that stands out most; a letter or a speck on it less than what it is on.
  let best = -1, most = -1;
  out.forEach((o, i) => {
    if (o.round) return;
    const across = Math.sqrt(o.area / part), fits = Math.min(1, across / 0.03, 0.15 / across);
    if (o.held * fits > most) { most = o.held * fits; best = i; }
  });
  if (best < 0) best = Math.floor((out.length - 1) / 2);
  return { sizes: out.map((o) => measured(o.ids, o.round, where, size.area)), best, uv: [((pixel % S) + 0.5) / S, (Math.floor(pixel / S) + 0.5) / S] };
}

type Beside = (i: number, f: (j: number, cross: number) => void) => void;

/** The tree of shapes: a pixel is its own leaf (0 to N), every joining of two a node after them. */
function treeOf(on: (i: number) => boolean, beside: Beside, wall: Uint16Array, areas: Float32Array): { parent: Int32Array; level: Uint16Array; area: Float64Array } {
  const by: number[][] = Array.from({ length: Steps }, () => []);
  for (let i = 0; i < N; i++) if (on(i)) beside(i, (j, cross) => { if (j > i) by[Math.max(wall[i], wall[j], cross)].push(i, j); });
  const parent = new Int32Array(2 * N).fill(-1), level = new Uint16Array(2 * N), area = new Float64Array(2 * N), up = Int32Array.from({ length: 2 * N }, (_, i) => i);
  area.set(areas);
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  let next = N;
  for (let k = 0; k < Steps; k++) for (let e = 0; e < by[k].length; e += 2) {
    const a = root(by[k][e]), b = root(by[k][e + 1]);
    if (a === b) continue;
    // At one level it is one shape, however many joinings it took.
    const into = a >= N && level[a] === k ? a : b >= N && level[b] === k ? b : next++;
    const sum = area[a] + area[b];
    for (const q of [a, b]) if (q !== into) { up[q] = into; parent[q] = into; }
    level[into] = k;
    area[into] = sum;
  }
  return { parent, level, area };
}

/** What hangs together round a seed with no edge harder than `to` in between, marked in `mark` by `as`. */
function shapeOf(seed: number, to: number, beside: Beside, wall: Uint16Array, mark: Int32Array, as: number): number[] {
  const ids = [seed];
  mark[seed] = as;
  for (let k = 0; k < ids.length; k++) beside(ids[k], (j, cross) => {
    if (mark[j] === as || wall[j] > to || cross > to) return;
    mark[j] = as;
    ids.push(j);
  });
  return ids;
}

/**
 * A shape out to its edge, its holes filled (the letters on a notice); undefined when the click isn't in it. A hole is
 * what lies beside it and is small against it.
 */
function filledOut(ids: number[], pixel: number, beside: Beside, areas: Float32Array, mark: Int32Array, as: number): { ids: number[]; area: number } | undefined {
  let rim = ids.slice();
  const all = ids.slice();
  for (let n = 0; n < Felt; n++) {
    const next: number[] = [];
    for (const i of rim) beside(i, (j) => { if (mark[j] !== as) { mark[j] = as; next.push(j); all.push(j); } });
    rim = next;
  }
  let area = all.reduce((s, i) => s + areas[i], 0);
  const most = area * 0.5, tried = new Set<number>();
  const hole = (from: number): boolean => {
    const got = [from];
    let size = 0;
    tried.add(from);
    for (let k = 0; k < got.length; k++) {
      size += areas[got[k]];
      if (size > most) return false; // the open part outside it, or as good as
      let open = false;
      beside(got[k], (j) => { if (mark[j] === as) return; if (!tried.has(j)) { tried.add(j); got.push(j); } else open ||= outside.has(j); });
      if (open) { for (const g of got) outside.add(g); return false; }
    }
    for (const g of got) { mark[g] = as; all.push(g); }
    area += size;
    return true;
  };
  const outside = new Set<number>();
  for (const i of rim.length ? rim : all) beside(i, (j) => { if (mark[j] !== as && !tried.has(j) && !hole(j)) for (const t of tried) if (mark[t] !== as) outside.add(t); });
  return mark[pixel] === as ? { ids: all, area } : undefined;
}

// ---- boxes ------------------------------------------------------------------------------------------------------------
// A notice, a sign, a tray, a window: most things worth keeping are a box standing upright. One is found by how its four
// sides stand out as a whole, so a weak spot in an edge doesn't lose it. Looked for on the surface round the click laid
// flat, as one stands before it, so the texture's seams and the way its pieces are turned don't matter.

/** Cells across the flat view, and the strongest step of color a cell counts for, so one loud spot doesn't make a side. */
const View = 48, Loud = 0.12;
const Turns = [-10, -5, 0, 5, 10];
/** A side of a box stands out at least this much, as a whole; it is at most this many times as long as it is wide. */
const Stands = 0.03, Slim = 4;

interface Box { ids: number[]; area: number; score: number }

/** The best box round the click at each scale, from a few pixels to the whole part. */
function boxesRound(start: number, where: Where, c: Float32Array, beside: Beside, areas: Float32Array, typical: number, mark: Int32Array, nextMark: () => number): Box[] {
  const P = where.pos, n = normalAt(start, where), flat = Math.abs(n[1]) > 0.8;
  const upright: V3 = flat ? [0, 0, n[1] > 0 ? -1 : 1] : [0, 1, 0];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const u0 = unit(upright.map((v, k) => v - n[k] * dot(upright, n)) as V3), r0: V3 = [u0[1] * n[2] - u0[2] * n[1], u0[2] * n[0] - u0[0] * n[2], u0[0] * n[1] - u0[1] * n[0]];
  const from: V3 = [P[start * 3], P[start * 3 + 1], P[start * 3 + 2]], away = where.facing[start] ^ 1;
  const out: Box[] = [];
  let had = 0;
  for (let R = typical * 14; ; R *= 1.6) {
    // The surface within R, as one goes along it.
    const as = nextMark(), ids = [start], X: number[] = [0], Y: number[] = [0];
    mark[start] = as;
    for (let k = 0; k < ids.length; k++) beside(ids[k], (j) => {
      if (mark[j] === as || where.facing[j] === away) return;
      const d: V3 = [P[j * 3] - from[0], P[j * 3 + 1] - from[1], P[j * 3 + 2] - from[2]], x = dot(d, r0), y = dot(d, u0);
      if (Math.abs(x) > R * 1.3 || Math.abs(y) > R * 1.3 || Math.abs(dot(d, n)) > R * 0.5) return;
      mark[j] = as;
      ids.push(j); X.push(x); Y.push(y);
    });
    if (ids.length === had) break;
    had = ids.length;
    // The best of each size, each half as large again as the last: a strong small box (the ring of a sign) hides no larger one.
    const best: ({ score: number; l: number; r: number; b: number; t: number; cos: number; sin: number } | undefined)[] = [];
    for (const turn of Turns) {
      const cos = Math.cos((turn * Math.PI) / 180), sin = Math.sin((turn * Math.PI) / 180);
      const sum = new Float32Array(View * View * 3), many = new Float32Array(View * View), cell = View / (2 * R);
      for (let k = 0; k < ids.length; k++) {
        const a = Math.floor((X[k] * cos + Y[k] * sin + R) * cell), b = Math.floor((-X[k] * sin + Y[k] * cos + R) * cell);
        if (a < 0 || b < 0 || a >= View || b >= View) continue;
        const q = b * View + a, i = ids[k] * 3;
        many[q]++; sum[q * 3] += c[i]; sum[q * 3 + 1] += c[i + 1]; sum[q * 3 + 2] += c[i + 2];
      }
      for (let q = 0; q < View * View; q++) if (many[q]) for (let e = 0; e < 3; e++) sum[q * 3 + e] /= many[q];
      // Cells that no pixel fell in: from the ones beside them.
      for (let round = 0; round < 2; round++) for (let q = 0, was = many.slice(); q < View * View; q++) if (!was[q]) {
        const a = q % View;
        for (const j of [a ? q - 1 : -1, a < View - 1 ? q + 1 : -1, q - View, q + View]) if (j >= 0 && j < View * View && was[j]) { many[q] = 1; sum.copyWithin(q * 3, j * 3, j * 3 + 3); break; }
      }
      // How the color changes at each cell, across and up, two cells against two: a step counts, a scratch doesn't.
      const change = (q: number, d: number, to: Float32Array, o: number, room: number) => {
        // Past the rim of the surface there is nothing: a little of an edge, whatever its color.
        const near = [q - 2 * d, q - d, q, q + d].map((j, k) => (k === 0 && room < 2) || (k === 3 && room > View - 2) || !many[j] ? -1 : j);
        const a = near[1] >= 0 ? near[1] : -1, b = near[2];
        if (a < 0 || b < 0) { to[o + 3] = a < 0 && b < 0 ? 0 : 0.04; return; }
        const a2 = near[0] >= 0 ? near[0] : a, b2 = near[3] >= 0 ? near[3] : b, v = [0, 1, 2].map((e) => (sum[b * 3 + e] + sum[b2 * 3 + e] - sum[a * 3 + e] - sum[a2 * 3 + e]) / 2);
        const l = Math.hypot(...v), f = l > Loud ? Loud / l : 1;
        for (let e = 0; e < 3; e++) to[o + e] = v[e] * f;
      };
      // Summed along each side.
      const W = View + 1, A = new Float32Array(W * View * 4), U = new Float32Array(W * View * 4);
      for (let x = 1; x < View; x++) for (let y = 0; y < View; y++) {
        const o = (x * W + y + 1) * 4;
        change(y * View + x, 1, A, o, x);
        change(x * View + y, View, U, o, x);
        for (let e = 0; e < 4; e++) { A[o + e] += A[o - 4 + e]; U[o + e] += U[o - 4 + e]; }
      }
      // All along a side the same change, as from a white plate to a brown wall: changes that differ cancel out.
      const side = (T: Float32Array, line: number, from: number, to: number) => {
        const p = (line * W + from) * 4, q = (line * W + to) * 4, x = T[q] - T[p], y = T[q + 1] - T[p + 1], z = T[q + 2] - T[p + 2];
        return (Math.sqrt(x * x + y * y + z * z) + T[q + 3] - T[p + 3]) / (to - from);
      };
      const mid = View / 2;
      for (let l = 2; l < mid; l++) for (let r = mid + 1; r < View - 1; r++) {
        const w = r - l;
        if (w < 6) continue;
        for (let b = 2; b < mid; b++) {
          const bottom = side(U, b, l, r);
          if (bottom < Stands / 2) continue;
          for (let t = mid + 1; t < View - 1; t++) {
            const h = t - b;
            if (h < 6 || Math.max(w, h) < View * 0.3 || h > w * Slim || w > h * Slim) continue;
            const left = side(A, l, b, t), right = side(A, r, b, t), top = side(U, t, l, r);
            const score = 0.5 * Math.min(left, right, top, bottom) + 0.125 * (left + right + top + bottom);
            const size = SizeOf[w * h];
            if (score > Stands && score > (best[size]?.score ?? 0)) best[size] = { score, l: l / cell - R, r: r / cell - R, b: b / cell - R, t: t / cell - R, cos, sin };
          }
        }
      }
    }
    for (const one of best) {
      if (!one) continue;
      const { l, r, b, t, cos, sin } = one, got: number[] = [];
      for (let k = 0; k < ids.length; k++) {
        const x = X[k] * cos + Y[k] * sin, y = -X[k] * sin + Y[k] * cos;
        if (x >= l && x <= r && y >= b && y <= t) got.push(ids[k]);
      }
      out.push({ ids: got, area: got.reduce((s, i) => s + areas[i], 0), score: one.score });
    }
  }
  // Of two about as large, the one that stands out more.
  return out.sort((a, b) => b.score - a.score).filter((b, i, all) => !all.slice(0, i).some((a) => Math.max(a.area, b.area) < Math.min(a.area, b.area) * 1.5));
}

/** The size of a box of so many cells, by halves as large again. */
const SizeOf = Uint8Array.from({ length: View * View + 1 }, (_, n) => (n ? Math.round(Math.log(n) / Math.log(1.5)) : 0));

/** Which way the surface faces at a pixel, from how its place on the model changes round it. */
function normalAt(i: number, where: Where): V3 {
  const P = where.pos, x = i % S, y = (i - x) / S, sum: V3 = [0, 0, 0];
  const at = (X: number, Y: number) => { const j = Y * S + X; return X >= 0 && Y >= 0 && X < S && Y < S && where.facing[j] < 6 && where.piece[j] === where.piece[i] ? j : -1; };
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const a = at(x + dx, y + dy), b = at(x + dx + 2, y + dy), c = at(x + dx, y + dy + 2);
    if (a < 0 || b < 0 || c < 0) continue;
    const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    sum[0] += u[1] * v[2] - u[2] * v[1]; sum[1] += u[2] * v[0] - u[0] * v[2]; sum[2] += u[0] * v[1] - u[1] * v[0];
  }
  const f = where.facing[i], dir = [0, 1, 2].map((k) => (k === f >> 1 ? (f & 1 ? -1 : 1) : 0));
  const l = Math.hypot(...sum);
  if (!l) return dir as V3;
  const s = sum[0] * dir[0] + sum[1] * dir[1] + sum[2] * dir[2] < 0 ? -1 / l : 1 / l;
  return [sum[0] * s, sum[1] * s, sum[2] * s];
}

/** How large each pixel is on the model, in square metres, and a typical one's side in metres. */
function pixelSizes(where: Where): { area: Float32Array; typical: number } {
  const area = new Float32Array(N), P = where.pos;
  const side = (i: number, j: number) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
  const some: number[] = [];
  for (let i = 0; i < N; i++) {
    if (where.facing[i] > 5) continue;
    const x = i % S, near = (j: number, ok: boolean) => (ok && where.facing[j] < 6 && where.piece[j] === where.piece[i] ? side(i, j) : 0);
    const a = near(i + 1, x < S - 1) || near(i - 1, x > 0), b = near(i + S, i < N - S) || near(i - S, i >= S);
    area[i] = a * b;
    if (area[i] && i % 7 === 0) some.push(area[i]);
  }
  const middle = some.sort((a, b) => a - b)[some.length >> 1] || 1e-6;
  for (let i = 0; i < N; i++) if (where.facing[i] < 6) area[i] = Math.min(area[i] || middle, middle * 20);
  return { area, typical: Math.sqrt(middle) };
}

/** For each pixel at the rim of a piece of the texture: the one lying beside it on the model at the rim of another, or of the same. */
function seamsOf(where: Where, typical: number): Map<number, number[]> {
  const rim: number[] = [];
  for (let i = 0; i < N; i++) {
    if (where.facing[i] > 5) continue;
    const x = i % S;
    const open = (j: number, ok: boolean) => !ok || where.facing[j] > 5 || where.piece[j] !== where.piece[i];
    if (open(i - 1, x > 0) || open(i + 1, x < S - 1) || open(i - S, i >= S) || open(i + S, i < N - S)) rim.push(i);
  }
  const cell = typical * 2.5, grid = new Map<string, number[]>(), P = where.pos;
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const at = (i: number, k: number) => Math.floor(P[i * 3 + k] / cell);
  for (const i of rim) {
    const k = key(at(i, 0), at(i, 1), at(i, 2)), had = grid.get(k);
    if (had) had.push(i); else grid.set(k, [i]);
  }
  const out = new Map<number, number[]>();
  const link = (i: number, j: number) => { const had = out.get(i); if (!had) out.set(i, [j]); else if (!had.includes(j)) had.push(j); };
  for (const i of rim) {
    let best = -1, d = cell;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of grid.get(key(at(i, 0) + x, at(i, 1) + y, at(i, 2) + z)) ?? []) {
      // Beside it in the texture too: no seam.
      if (Math.abs((i % S) - (j % S)) < 4 && Math.abs(Math.floor(i / S) - Math.floor(j / S)) < 4 && where.piece[i] === where.piece[j]) continue;
      // The other side of a thin sheet faces away.
      if (where.facing[i] !== where.facing[j] && where.facing[i] >> 1 === where.facing[j] >> 1) continue;
      const q = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
      if (q < d) { d = q; best = j; }
    }
    if (best >= 0) { link(i, best); link(best, i); }
  }
  return out;
}

function measured(ids: number[], round: boolean, where: Where, area: Float32Array): SpotSize {
  const m = new Uint8Array(N);
  for (const i of ids) m[i] = 1;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], faces = [0, 0, 0];
  let sum = 0;
  for (let i = 0; i < N; i++) {
    if (!m[i]) continue;
    sum += area[i];
    faces[where.facing[i] >> 1] += area[i];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], where.pos[i * 3 + k]); hi[k] = Math.max(hi[k], where.pos[i * 3 + k]); }
  }
  const [x, y, z] = hi.map((v, k) => v - lo[k]), cm = (v: number) => Math.round(v * 1000) / 1000;
  const flat = faces[1] > faces[0] + faces[2];
  let mask: Buffer | undefined;
  // Drawn when it is asked for: of a dozen sizes one is used.
  return { get mask() { return (mask ??= maskOf(m, where)); }, width: cm(flat ? x : Math.hypot(x, z)), height: cm(flat ? z : y), area: sum, round };
}

function maskOf(m: Uint8Array, where: Where): Buffer {
  // A soft edge, half a pixel either side, and a pixel past a seam, so no line of the game material shows along it.
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    let v = m[i] ? 4 : 0;
    const X = i % S, Y = (i - X) / S;
    let n = m[i] ? 4 : 0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const a = X + dx, b = Y + dy;
      if (a < 0 || b < 0 || a >= S || b >= S) continue;
      const j = b * S + a;
      if (where.facing[j] > 5 && m[i]) { n++; v++; continue; }
      if (where.facing[i] > 5 && m[j]) { v = 8; n = 8; break; }
      if (m[j]) v++;
      n++;
    }
    const g = n ? Math.round((255 * v) / Math.max(n, 8)) : 0;
    data.set([g, g, g, 255], i * 4);
  }
  return encodePng({ width: S, height: S, data });
}
