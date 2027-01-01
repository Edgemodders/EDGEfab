// What is painted on a part (GM8, docs/plan.md "GM8 What's painted on a part"): Tripo's flat textures have rust, dirt,
// graffiti and labels painted into them, which the game keeps apart from the material under them. This sorts a part's
// picture into the paint under it all (the base), other paints, wear (rust, grime, mold, chipped paint) and drawings, each
// with its own mask, so the base is matched by itself and each of the rest goes back as what the game would use.
//
// Colors are compared as light falls on them: in OKLab, light scales L, a and b together, so a/L and b/L stay the same in
// a painted-in shadow, which is part of its paint and not a thing of its own.
//
// It measures and guesses; a sticker in rust's colors can be taken for rust. The kinds are for the modder, or an
// assistant that has seen the part, to correct. The limits are tuned on a few real Tripo textures (docs/testing.md, GM8).

import * as crypto from "node:crypto";
import { blank, encodePng, resize, type Pixels } from "./pixels";

export type PaintKind = "base" | "paint" | "rust" | "grime" | "mold" | "chips" | "drawing";
/** Wear goes on as a layer of a game surface; a drawing as a decal. */
export const WearKinds: readonly PaintKind[] = ["rust", "grime", "mold", "chips"];
export const isWear = (k: PaintKind) => WearKinds.includes(k);
export const PaintWords: Record<PaintKind, string> = {
  base: "Main surface", paint: "Second paint", rust: "Rust", grime: "Grime", mold: "Mold", chips: "Chipped paint", drawing: "Drawing",
};

/** A mask by its content, so the same one is one file and a rename leaves it alone. */
export const maskId = (png: Uint8Array) => crypto.createHash("sha256").update(png).digest("hex").slice(0, 16);

export interface PaintLayer {
  kind: PaintKind;
  /** Its middle color, #rrggbb. */
  color: string;
  /** Its share of what the part uses of its picture, 0 to 1. */
  share: number;
  /** White where it is, SortSize square, in the picture's UV space. */
  mask: Buffer;
  /** A second paint of plain dark pieces (a floor, a shutter), not one of a picture's many colors. */
  solid?: true;
  /** Whole pieces of the part in another plain color: the main surface in that color, unless someone says otherwise. */
  same?: true;
  /** What the guess was made from, for tuning and for an assistant. */
  seen: { hue: number; chroma: number; light: number; ragged: number; crisp: number; uneven: number };
}

export interface PaintSort {
  /** The base first, then the largest first. */
  layers: PaintLayer[];
  /** The part's picture is mostly not one paint (a screen, goods behind glass, a camouflage): no wear is looked for on it. */
  busy: boolean;
  /** How much the base alone varies, as PartLook.variation measures a whole part: what is left once the rest is off it. */
  baseVariation: number;
}

export const SortSize = 1024;
/** Where each pixel of a part's picture (SortSize square) lies on the model, and which way it faces there: 0 to 5 for +X, -X, +Y, -Y, +Z, -Z; 255 where the part isn't. */
export interface Where { pos: Float32Array; facing: Uint8Array; /** The place in the picture (u, v) the part has nearest to each pixel it touches. */ uv: Float32Array; /** 2 where the part has the pixel's middle, 1 where it only touches the pixel, else 0. */ on: Uint8Array; /** Which piece of the texture that is, by number. */ piece: Int32Array }
/** A part's longest side in cells, and how many of them round a place its paint is asked. */
const Cells = 64, CellsRound = 3;
/** Raised when the same picture would be sorted another way: a part no one has corrected is then sorted again (paintedOn.ts). */
export const Sorter = 8;
/** Under this share of the part a color is noise, and goes to what it is closest to. */
const Smallest = 0.006;
/** A drawing may be this small: a sticker, a no smoking sign. */
const SmallestDrawn = 0.0015;
/** How unlike every color found a pixel is before it is something else. */
const Away = 1.35;
/** The most colors looked for besides the base. */
const MostLayers = 6;
/** A base covering less than this of its part isn't one paint with things on it. */
const LeastBase = 0.35;
/** The most of a part its drawings cover together. */
const MostDrawn = 0.15;
/** How much changes across four pixels where a drawing ends: less is the same thing fading. */
const AtOnce = 0.3;
/** It goes through no gap narrower than twice this and one, in pixels: a soft corner of a frame isn't a way out. */
const Gap = 3;
/** The most a drawing grows by its fade and its plate, against its own size. */
const Plate = 2;
/** What lies wholly inside a drawing and is smaller than this is part of it, in pixels. */
const SmallPrint = 200;
/** Wear with this much of its edge against a drawing is part of that. */
const Against = 0.6;
/** How near a drawing its plate begins, and the most pixels of one: a sign, a label. */
const PlateNear = 4, PlateMost = 4000;
/** Wear thins out into the paint: from this far on the way to its color it begins to show, and here it is whole. */
const WearFrom = 0.2, ThinFrom = 0.12, WearFull = 0.65;
/** Dirt this solid, this far from its edge in pixels, is a dark thing of its own: a pane, a shutter, a floor. */
const Solid = 6, SolidShare = 0.4;
/** An island of the texture smaller than this share of the part is one small thing, such as a window. */
const SmallIsland = 0.012;
/** A dark thing on a larger piece is a drawing when smaller than this share of the part, with a frame up to this wide, in pixels. */
const SmallThing = 0.004, Frame = 16;
/** The main surface may be this many paints (a building's green side and its beige ones), each at least this much of the part. */
const MostPaints = 3, LeastPaint = 0.04;
/** Two paints are at least this far apart in hue and strength, lightness counting a little. Nothing asks for a gap between them: a wall drifts from green to beige. */
const PaintsApart = 0.013, LightCounts = 0.1;
/** And this far apart to the eye (OKLab, hue counting double): closer than that, one surface does for both. */
const Seen = 0.055, SameWall = 0.17;
/** Darker by this much and greyer with it is a shadow on the same paint, not another; and by this much, whatever its hue, it is light and shade on one thing. */
const Shaded = 0.04, LitApart = 0.1;
/** A tone found mostly this near to wear, in pixels, is that wear thinning out. */
const Fringe = 24, MostlyFringe = 0.6;
/** This far from every main paint, a piece is something else: a curtain, a counter, plaster in a room. */
const NotPaint = 0.02;
/** A piece of the texture smaller than this share of the part, this much of it something else, is that thing whole. */
const SmallPiece = 0.03, MostlyElse = 0.4;
/** How far the grain is smoothed out before paints are told apart, in pixels, and how far round it a pixel's paint is asked: paint comes in sides and walls, not in blots. */
const Broad = 5, Side = 20;
/** A patch of another paint under this share of the part and this much of its own piece has to be that paint for most of it: a corner of the next side, not a pale spot. */
const SmallSide = 0.02, OwnPiece = 0.4;
/** On its way to another main paint: from here it begins to show, here it is all there, and past here it is that paint and no other. */
const DriftFrom = 0.25, DriftFull = 0.55, DriftWhole = 0.6;
/** A small piece left over this unlike the main surface shows on it. */
const Shows = 0.12;
/** A pixel at the edge of its piece is another paint when it is this much nearer to that. */
const Clearly = 0.5;
/** A piece of the texture this much of one tone is plain; this much of it one kind, it is that whole. */
const PlainPiece = 0.85, OneTone = 0.4, WholePiece = 0.9;
/** A pixel this like a plain paint is that paint, on a piece that has at least this much of it. */
const SamePaint = 0.7, SomePaint = 0.3;

const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export function oklab(r: number, g: number, b: number): [number, number, number] {
  const R = lin[r], G = lin[g], B = lin[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const median = (v: number[]) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0);

/** A color as a paint has it: how light, and its hue and strength whatever the light. */
interface Tone { L: number; u: number; v: number }

/** How unlike two tones are; 1 is two things. A darker one of the same hue is its shadow, up to a point. */
function unlike(t: Tone, from: Tone): number {
  // Near black the hue is noise.
  const sure = Math.min(1, Math.min(t.L, from.L) / 0.25);
  const hue = (Math.hypot(t.u - from.u, t.v - from.v) * sure) / 0.065;
  const dl = t.L - from.L;
  return Math.hypot(hue, dl < 0 ? -dl / 0.24 : dl / 0.15);
}

/**
 * Sorts a part's painted picture. `used`: white where the part uses it (PartLook.used); left out, all of it counts.
 * `sides`: whether its main surface may be more than one paint, as a building's walls are. A small part of a prop (a
 * shutter, a stool) is one thing, and what looks like a second paint on it is light and shade. Given as where each place
 * of the picture lies on the model, a wall is asked as it stands, not as its texture is cut up. `touched`: the same place
 * by place, which has the pieces too thin for `used`.
 */
export function sortPaint(picture: Pixels, used?: Pixels, sides: boolean | (() => Where) = true, touched?: Where): PaintSort {
  const S = SortSize, n = S * S;
  const p = resize(picture, S, S), um = used ? resize(used, S, S) : undefined;
  const inside = new Uint8Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) if (p.data[i * 4 + 3] > 127 && (!um || um.data[i * 4] > 200)) { inside[i] = 1; total++; }
  const all = (kind: PaintKind, color: string): PaintSort => ({ layers: [{ kind, color, share: 1, mask: png(inside.map((v) => v * 255)), seen: { hue: 0, chroma: 0, light: 0, ragged: 0, crisp: 0, uneven: 0 } }], busy: false, baseVariation: 0 });
  if (total < 64) return all("base", "#808080");

  // Each pixel's tone, from a small blur, so grain and compression don't make colors of their own.
  const L = new Float32Array(n), U = new Float32Array(n), V = new Float32Array(n);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (!inside[i]) continue;
    let r = 0, g = 0, b = 0, w = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= S || Y >= S || !inside[Y * S + X]) continue;
      const k = (Y * S + X) * 4, q = dx || dy ? 1 : 2;
      r += p.data[k] * q; g += p.data[k + 1] * q; b += p.data[k + 2] * q; w += q;
    }
    const c = oklab(Math.round(r / w), Math.round(g / w), Math.round(b / w));
    L[i] = c[0]; U[i] = c[1] / Math.max(0.12, c[0]); V[i] = c[2] / Math.max(0.12, c[0]);
  }

  // The tones there are: the most common one among what is left, everything like it, then the next.
  const left = Uint8Array.from(inside);
  const tones: Tone[] = [];
  let remaining = total;
  while (tones.length <= MostLayers && remaining > total * Smallest) {
    const bins = new Map<number, number>();
    for (let i = 0; i < n; i++) if (left[i]) {
      const k = (Math.round(L[i] / 0.04) + 64) * 65536 + (Math.round(U[i] / 0.025) + 128) * 256 + Math.round(V[i] / 0.025) + 128;
      bins.set(k, (bins.get(k) ?? 0) + 1);
    }
    let best = 0, bk = 0;
    for (const [k, c] of bins) {
      // With its neighbours, so a tone on the line between two bins isn't missed.
      let s = c;
      for (const d of [1, -1, 256, -256, 65536, -65536]) s += (bins.get(k + d) ?? 0) * 0.5;
      if (s > best) { best = s; bk = k; }
    }
    let t: Tone = { L: ((bk >> 16) - 64) * 0.04, u: (((bk >> 8) & 255) - 128) * 0.025, v: ((bk & 255) - 128) * 0.025 };
    for (let round = 0; round < 3; round++) {
      let l = 0, u = 0, v = 0, c = 0;
      for (let i = 0; i < n; i++) if (left[i] && unlike({ L: L[i], u: U[i], v: V[i] }, t) < 0.7) { l += L[i]; u += U[i]; v += V[i]; c++; }
      if (!c) break;
      t = { L: l / c, u: u / c, v: v / c };
    }
    let took = 0;
    for (let i = 0; i < n; i++) if (left[i] && unlike({ L: L[i], u: U[i], v: V[i] }, t) < 1) { left[i] = 0; took++; }
    if (!took) break;
    remaining -= took;
    if (took >= total * Smallest) tones.push(t);
    else if (tones.length) continue;
    else break;
  }
  if (!tones.length) return all("base", "#808080");

  // Every pixel to the tone it is most like; then one smoothing, so a lone pixel isn't a thing.
  let label = new Int8Array(n).fill(-1);
  const away = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (inside[i]) {
    let d = Infinity;
    tones.forEach((t, j) => { const q = unlike({ L: L[i], u: U[i], v: V[i] }, t); if (q < d) { d = q; label[i] = j; } });
    away[i] = d > Away ? 1 : 0;
  }
  // Colors like none of them, close together: a small sign, a sticker, a figure. Thin lines of them are only edges.
  const odd = tones.length;
  const near = crowd(away, S, 4);
  for (let i = 0; i < n; i++) if (label[i] >= 0 && near[i] > 0.45 && away[i]) label[i] = odd;
  for (let i = 0; i < n; i++) if (label[i] >= 0 && label[i] !== odd && near[i] > 0.6) label[i] = odd;
  tones.push({ L: 0, u: 0, v: 0 });
  const next = Int8Array.from(label), votes = new Uint8Array(tones.length);
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x;
    if (label[i] < 0) continue;
    votes.fill(0);
    let most = label[i];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = label[i + dy * S + dx]; if (j >= 0) votes[j]++; }
    for (let j = 0; j < votes.length; j++) if (votes[j] > votes[most] + 2) most = j;
    next[i] = most;
  }
  label = next;

  // What each one looks like.
  const seen = tones.map((t, j) => {
    let count = 0, border = 0, crisp = 0;
    const ls: number[] = [], us: number[] = [], vs: number[] = [], r: number[] = [], g: number[] = [], b: number[] = [];
    for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) {
      const i = y * S + x;
      if (label[i] !== j) continue;
      count++;
      if (count % 7 === 0) { ls.push(L[i]); us.push(U[i]); vs.push(V[i]); r.push(p.data[i * 4]); g.push(p.data[i * 4 + 1]); b.push(p.data[i * 4 + 2]); }
      for (const d of [1, -1, S, -S]) {
        const o = label[i + d];
        if (o < 0 || o === j) continue;
        border++;
        // Across the border and two pixels on: a drawing changes at once, wear and shade by degrees.
        const a = inside[i - d] ? i - d : i, c = inside[i + 2 * d] ? i + 2 * d : i + d;
        const near = unlike({ L: L[i], u: U[i], v: V[i] }, { L: L[i + d], u: U[i + d], v: V[i + d] }), far = unlike({ L: L[a], u: U[a], v: V[a] }, { L: L[c], u: U[c], v: V[c] });
        crisp += far > 0.2 ? Math.min(1, near / far) : 0;
        break;
      }
    }
    const l = median([...ls]), u = median(us), v = median(vs);
    const spread = ls.length ? Math.sqrt(ls.reduce((s, q) => s + (q - l) ** 2, 0) / ls.length) : 0;
    return {
      j, count, tone: { L: l || t.L, u: ls.length ? u : t.u, v: ls.length ? v : t.v }, color: hex([median(r), median(g), median(b)]),
      hue: Math.round((Math.atan2(v, u) * 180) / Math.PI + 360) % 360, chroma: +Math.hypot(u, v).toFixed(3), light: +l.toFixed(3),
      // Border against size: a disc of the same area is 1.
      ragged: +(border / Math.max(1, 2 * Math.sqrt(Math.PI * count))).toFixed(1), crisp: +(border ? crisp / border : 0).toFixed(2), uneven: +(spread / Math.max(0.1, l)).toFixed(3),
    };
  }).filter((s) => s.count);
  seen.sort((a, b) => b.count - a.count);
  const base = seen.find((s) => s.j !== odd) ?? seen[0];

  // What each is. A tone between the base and a stronger one is the edge of that one, not a thing (rust thinning out into
  // paint), and a lighter or darker patch of the base's own color with a soft edge is light painted in.
  const kinds = new Map<number, PaintKind>([[base.j, "base"]]);
  const goes = new Map<number, number>();
  for (const s of seen) {
    if (s === base) continue;
    if (s.j === odd) {
      kinds.set(odd, "drawing");
      continue;
    }
    const share = s.count / total;
    const same = unlike({ ...s.tone, L: base.tone.L }, base.tone) < 0.5;
    if (same && s.crisp < 0.2) { goes.set(s.j, base.j); continue; }
    // Near black on something that isn't: a hollow's painted shadow.
    if (s.light < 0.15 && s.light < base.light * 0.5) { goes.set(s.j, base.j); continue; }
    // A little lighter in the base's own color, in few places: light painted on its edges.
    if (same && s.light > base.light && s.light < base.light + 0.2 && s.ragged <= 25) { goes.set(s.j, base.j); continue; }
    const over = seen.find((o) => o !== s && o !== base && o.count > s.count && between(s.tone, base.tone, o.tone));
    if (over) { goes.set(s.j, over.j); continue; }
    const kind = kindOf(s, base, share);
    // Something drawn has an edge; a color that comes and goes by degrees is a reflection painted in.
    // A strong color in one plain shape may fade on one side, as a window does.
    if (kind === "drawing" && s.crisp < (s.chroma > 0.2 && s.ragged < 2 ? 0.22 : 0.32)) goes.set(s.j, base.j);
    else kinds.set(s.j, kind);
  }
  const at = (j: number): number => (goes.has(j) ? at(goes.get(j)!) : j);
  const share = (kind: PaintKind) => seen.reduce((q, s) => q + (kinds.get(at(s.j)) === kind ? s.count / total : 0), 0);
  // Drawings lie on a surface: colors that together cover this much of it are the surface.
  if (share("drawing") > MostDrawn) for (const [j, k] of kinds) if (k === "drawing") kinds.set(j, "paint");
  const busy = share("base") < LeastBase || (share("base") < 0.5 && (share("paint") > 0.25 || [...kinds.values()].filter((k) => k === "paint").length > 1));
  if (busy) for (const s of seen) if (s !== base && kinds.has(s.j)) kinds.set(s.j, s.count > total * 0.05 ? "paint" : "drawing");

  /** Paints of plain pieces, not of a picture's many colors. */
  const plain = new Set<number>(), same = new Set<number>();
  if (!busy) sortSolids();

  // A drawing is more than its strongest color: the rest of a pane that fades to grey, the plate a sign is printed on.
  // Without this the main surface covers half a window with a hard edge (EDGEweb's run of GM8, 2026-12-28).
  // Not on a busy picture, whose colors all lie against each other.
  if (!busy && [...kinds.values()].includes("drawing")) growDrawings();
  /** The main paints' tones, which of the others each pixel of the main surface goes to, and how far. */
  let paints: Tone[] = [base.tone], firstPaint = 0;
  /** The other main paints, by their place in `paints`. */
  const mains = new Map<number, number>();
  const wears = new Uint8Array(n), drift = new Float32Array(n);
  if (!busy && sides) {
    for (const s of seen) {
      if (kinds.get(s.j) !== "paint" || plain.has(s.j)) continue;
      // A paint near the main one is another side of the same wall, told apart with the rest below. A color of its own on
      // so little of the part is a thing on it, not a paint to match.
      if (toEye(s.tone, base.tone) < SameWall) { kinds.delete(s.j); goes.set(s.j, base.j); }
      else if (s.count < total * SmallPiece) kinds.set(s.j, "drawing");
    }
    splitPaints();
  }

  if (!busy) sortPieces();
  keepLeftovers();
  if (touched && !busy) keepEdges(touched);
  // A thin piece is as large as the pixels whose middles it has, not all it touches.
  const shows = (i: number) => label[i] >= 0 && (inside[i] || !touched || touched.on[i] > 1);
  const shown = label.reduce((c, _, i) => c + (shows(i) ? 1 : 0), 0);

  // Each mask runs a little past the part's own pixels, as a texture's color does, so its edge isn't cut at a seam.
  const past = Int8Array.from(label);
  // Within its own piece first: the next piece of the texture may be a pixel away, and from anywhere on the model.
  if (touched) for (let step = 0; step < 2; step++) {
    const from = Int8Array.from(past);
    for (let i = 0; i < n; i++) if (from[i] < 0 && touched.on[i]) for (const d of [1, -1, S, -S, S + 1, S - 1, 1 - S, -1 - S]) {
      const o = i + d;
      if (o >= 0 && o < n && from[o] >= 0 && touched.on[o] && touched.piece[o] === touched.piece[i]) { past[i] = from[o]; wears[i] = wears[o]; drift[i] = drift[o]; break; }
    }
  }
  let rim = [...Array(n).keys()].filter((i) => past[i] >= 0);
  for (let step = 0; step < 6; step++) {
    const next: number[] = [];
    for (const i of rim) {
      const x = i % S;
      for (const [d, ok] of [[1, x < S - 1], [-1, x > 0], [S, i + S < n], [-S, i >= S]] as [number, boolean][]) if (ok && past[i + d] < 0) { past[i + d] = past[i]; wears[i + d] = wears[i]; drift[i + d] = drift[i]; next.push(i + d); }
    }
    rim = next;
  }

  // Wear of one kind is one layer, its light and dark together; all the drawings are one decal; each paint its own.
  const groups: { kind: PaintKind; of: Set<number>; seen: (typeof seen)[number] }[] = [];
  for (const s of seen) {
    const kind = kinds.get(s.j);
    if (!kind) continue;
    const known = kind === "paint" ? undefined : groups.find((g) => g.kind === kind);
    if (known) known.of.add(s.j);
    else groups.push({ kind, of: new Set([s.j]), seen: s });
  }
  const layers = groups.map((g): PaintLayer => {
    const m = new Uint8Array(n);
    let count = 0;
    for (let i = 0; i < n; i++) if (past[i] >= 0 && g.of.has(at(past[i]))) { m[i] = 255; if (shows(i)) count++; }
    // A whole piece's paint goes on a little under what lies on it, so the main surface doesn't show between the two.
    if (same.has(g.seen.j)) for (let step = 0, from = [...m.keys()].filter((i) => m[i]); step < 6; step++) {
      const next: number[] = [];
      for (const i of from) for (const d of [1, -1, S, -S]) { const o = i + d; if (o >= 0 && o < n && !m[o] && (past[o] < 0 || kinds.get(at(past[o])) === "drawing")) { m[o] = 255; next.push(o); } }
      from = next;
    }
    // One of the main paints fades into the next, and goes on under the wear.
    const part = mains.get(g.seen.j);
    if (part !== undefined) for (let i = 0; i < n; i++) if (past[i] >= 0 && (isMain(i) || isWear(kinds.get(at(past[i])) ?? "base"))) m[i] = wears[i] === part ? Math.round(255 * drift[i]) : 0;
    // The main surface on its way to the wear's color wears it thinly.
    if (isWear(g.kind)) for (let i = 0; i < n; i++) if (!m[i] && label[i] >= 0 && isMain(i)) {
      let most = 0;
      for (const j of g.of) most = Math.max(most, onTheWay({ L: L[i], u: U[i], v: V[i] }, toneAt(i), seen.find((s) => s.j === j)!.tone));
      m[i] = Math.round(255 * Math.max(0, Math.min(1, (most - ThinFrom) / (WearFull - ThinFrom))));
    }
    const { color, hue, chroma, light, ragged, crisp, uneven } = g.seen;
    return { kind: g.kind, color, share: +(count / shown).toFixed(3), mask: png(m), ...(plain.has(g.seen.j) ? { solid: true } : {}), ...(same.has(g.seen.j) ? { same: true } : {}), seen: { hue, chroma, light, ragged, crisp, uneven } };
  });
  const sum = [0, 0, 0], sq = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < n; i++) if (label[i] >= 0 && at(label[i]) === base.j) {
    for (let k = 0; k < 3; k++) { const c = p.data[i * 4 + k]; sum[k] += c; sq[k] += c * c; }
    count++;
  }
  const baseVariation = +Math.min(1, Math.sqrt(sq.reduce((q, v, k) => q + v / count - (sum[k] / count) ** 2, 0) / 3) / 64).toFixed(2);
  /** The paint at a pixel, wear left out: the first one, as far as it has drifted to another. */
  function toneAt(i: number): Tone {
    const a = paints[firstPaint], b = paints[wears[i]], t = drift[i];
    return t ? { L: a.L + (b.L - a.L) * t, u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t } : a;
  }
  function isMain(i: number): boolean {
    const j = at(past[i]);
    return j === base.j || mains.has(j);
  }
  /**
   * The main surface is not one color because it was the most common one (EDGEweb's third run of GM8, 2026-12-28: a
   * green wall and a beige one came out as one grey-brown, and half a curtain and half a counter with them). Its paints
   * are told apart by hue once the grain is smoothed out, and each is matched in its own color. A small thing that is
   * none of them stays as it is painted, whole, with whatever is on it. Each fades out of the largest; two of the others
   * meet in a line.
   */
  function splitPaints(): void {
    const greys = seen.filter((s) => isWear(kinds.get(s.j) ?? "base")).map((s) => s.tone);
    const main = Uint8Array.from(label, (v) => (v >= 0 && at(v) === base.j ? 1 : 0));
    const fringe = Uint8Array.from(crowd(Uint8Array.from(label, (v) => (v >= 0 && isWear(kinds.get(at(v)) ?? "base") ? 1 : 0)), S, Fringe), (q) => (q > 0.02 ? 1 : 0));
    const lit = L.map((q) => q * LightCounts);
    const [u, v, w] = [U, V, lit].map((f) => spread(f, main, S, Broad));
    type Paint = [u: number, v: number, w: number];
    const size = 0.004, key = (q: Paint) => q.reduce((k, c) => k * 512 + Math.round(c / size) + 256, 0);
    const bins = new Map<number, { q: Paint; sum: Paint; count: number; fringe: number }>();
    let all = 0;
    for (let i = 0; i < n; i++) if (main[i]) {
      const q: Paint = [u[i], v[i], w[i]], k = key(q), b = bins.get(k);
      if (b) { b.count++; b.fringe += fringe[i]; q.forEach((c, x) => { b.sum[x] += c; }); } else bins.set(k, { q: q.map((c) => Math.round(c / size) * size) as Paint, sum: q, count: 1, fringe: fringe[i] });
      all++;
    }
    if (all < 256) return;
    const high = ([a, b, c]: Paint) => { let q = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) q += bins.get(key([a + x * size, b + y * size, c + z * size]))?.count ?? 0; return q; };
    const apart = (a: Paint, b: Paint) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const toneOf = (q: Paint): Tone => ({ L: q[2] / LightCounts, u: q[0], v: q[1] });
    const shade = (q: Paint, of: Paint) => q[2] < of[2] - Shaded * LightCounts && Math.hypot(q[0], q[1]) < Math.hypot(of[0], of[1]);
    const nearest = (q: Paint, of: Paint[]) => of.reduce((m, o, j) => { const d = apart(q, o); return d < m.d ? { d, j } : m; }, { d: Infinity, j: 0 });
    const found: Paint[] = [], shades: Paint[] = [];
    for (const { q, high: h } of [...bins.values()].map(({ q }) => ({ q, high: high(q) })).sort((a, b) => b.high - a.high)) {
      if (found.length >= MostPaints || h < all * 0.01) break;
      if (found.some((o) => apart(q, o) < PaintsApart)) continue;
      if (found.length && found.every((o) => Math.abs(q[2] - o[2]) > LitApart * LightCounts)) { shades.push(q); continue; }
      // What each would be with this one beside them, in its own average tone.
      const beside = [...found, q], sums = beside.map(() => ({ sum: [0, 0, 0], count: 0, fringe: 0 }));
      for (const b of bins.values()) { const m = nearest(b.q, beside), to = sums[m.j]; if (m.d < NotPaint) { b.sum.forEach((c, k) => { to.sum[k] += c; }); to.count += b.count; to.fringe += b.fringe; } }
      const means = sums.map(({ sum, count }) => sum.map((c) => c / Math.max(1, count)) as Paint), mine = means[found.length], { count, fringe: near } = sums[found.length];
      if (!found.length || (count > total * LeastPaint && near < count * MostlyFringe && means.slice(0, -1).every((o) => toEye(toneOf(mine), toneOf(o)) > Seen && !shade(mine, o) && !shade(o, mine)))) found.push(q);
    }
    // What is none of them, and ends at once or with its piece of the texture: a paint that drifts off by degrees is still that paint.
    const other = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (main[i]) { const m = nearest([u[i], v[i], w[i]], found); wears[i] = m.j; if (m.d > NotPaint && !shades.some((o) => apart([u[i], v[i], w[i]], o) < NotPaint) && toEye(toneOf([u[i], v[i], w[i]]), toneOf(found[m.j])) > Seen) other[i] = 1; }
    const drawn = tones.length;
    let moved = 0;
    const isDrawn = (i: number) => label[i] === drawn || kinds.get(at(label[i])) === "drawing";
    const move = (i: number) => { label[i] = drawn; moved++; };
    for (const q of flood((i) => other[i] === 1)) {
      if (q.length < total * SmallestDrawn || q.reduce((c, i) => c + fringe[i], 0) > q.length * MostlyFringe) { for (const i of q) other[i] = 0; continue; }
      let edge = 0, sharp = 0;
      for (const i of q) for (const d of [1, -1, S, -S]) {
        const o = i + d;
        if (o < 0 || o >= n || other[o]) continue;
        edge++;
        const a = i - 3 * d, b = o + 3 * d;
        if (label[o] < 0 || !main[o] || (main[a] && main[b] && Math.hypot(U[a] - U[b], V[a] - V[b]) > NotPaint)) sharp++;
      }
      if (sharp < edge * 0.5) for (const i of q) other[i] = 0;
    }
    for (const piece of flood((i) => label[i] >= 0)) {
      const strange = piece.filter((i) => other[i] || isDrawn(i)).length, small = piece.length < total * SmallPiece;
      // All of it tinted as wear would, with no wear on it to speak of: its own color, not thin wear.
      const worn = small ? piece.filter((i) => isWear(kinds.get(at(label[i])) ?? "base")).length : 0;
      const tinted = small && worn < piece.length * 0.03 && piece.filter((i) => main[i] && greys.some((t) => onTheWay({ L: L[i], u: U[i], v: V[i] }, base.tone, t) > WearFrom)).length > piece.length * MostlyElse;
      if (!strange && !tinted) continue;
      if (small && (tinted || strange > piece.length * MostlyElse)) { for (const i of piece) if (!isDrawn(i)) move(i); }
      else for (const i of piece) if (other[i]) move(i);
    }
    if (moved) {
      const those = [...label.keys()].filter((i) => label[i] === drawn), color = hex([0, 1, 2].map((k) => median(those.map((i) => p.data[i * 4 + k]))) as [number, number, number]);
      seen.push({ j: drawn, count: moved, tone: { L: 0.5, u: 0, v: 0 }, color, hue: 0, chroma: 0, light: 0.5, ragged: 1, crisp: 1, uneven: 0 });
      kinds.set(drawn, "drawing");
    }
    tones.push({ L: 0.5, u: 0, v: 0 });
    if (found.length < 2) return;
    // Each main paint in its own tone, wear left out of it.
    let lists: number[][][], first: number;
    for (;;) {
      lists = found.map(() => [[], [], [], [], [], []]);
      for (let i = 0; i < n; i += 3) if (label[i] >= 0 && at(label[i]) === base.j) [L[i], U[i], V[i], p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]].forEach((q, k) => lists[wears[i]][k].push(q));
      paints = lists.map((l) => { const [a, b, c] = l.map(median); return { L: a, u: b, v: c }; });
      first = lists.reduce((m, l, j) => (l[0].length > lists[m][0].length ? j : m), 0);
      // As they came out, two of them may be one after all: the smaller goes into the others.
      const one = paints.map((_, j) => ({ j, size: lists[j][0].length, near: paints.some((_o, k) => k !== j && (lists[k][0].length > lists[j][0].length || (lists[k][0].length === lists[j][0].length && k < j)) && toEye(paints[j], paints[k]) < Seen) })).filter((q) => q.near).sort((a, b) => a.size - b.size)[0];
      if (!one) break;
      found.splice(one.j, 1);
      for (let i = 0; i < n; i++) if (main[i]) wears[i] = nearest([u[i], v[i], w[i]], found).j;
    }
    if (found.length < 2) { wears.fill(0); paints = [base.tone]; return; }
    const greyest = Float32Array.from(label, (q, i) => (q >= 0 && at(q) === base.j ? Math.max(0, ...greys.map((t) => onTheWay({ L: L[i], u: U[i], v: V[i] }, paints[wears[i]], t))) : 1));
    // A stain only darkens, and a pale paint stained is an olive one's color: so a place is asked by the lighter half of it, and the paints too.
    const around = spread(L, Uint8Array.from(greyest, (q) => (q < WearFrom ? 1 : 0)), S, Side);
    const pure = Float32Array.from(greyest, (q, i) => (q < WearFrom && L[i] >= around[i] ? (1 - q / WearFrom) ** 2 : 0));
    // How far each place has drifted from the first paint towards the one it goes to, asked widely round it.
    const spot = paints.map((t, j): Paint => {
      const of = [...pure.keys()].filter((i) => pure[i] > 0.25 && wears[i] === j);
      return of.length > 200 ? [median(of.map((i) => U[i])), median(of.map((i) => V[i])), median(of.map((i) => L[i])) * LightCounts] : [t.u, t.v, t.L * LightCounts];
    }), from = spot[first];
    const counts = found.map(() => 0), sizeOf = new Uint32Array(n);
    const lean = (q: Paint) => {
      let best = { d: Infinity, j: first, t: 0 };
      spot.forEach((to, j) => {
        if (j === first) return;
        const way = to.map((k, x) => k - from[x]), t = Math.max(0, Math.min(1, way.reduce((o, k, x) => o + k * (q[x] - from[x]), 0) / way.reduce((o, k) => o + k * k, 0)));
        const d = apart(q, from.map((k, x) => k + way[x] * t) as Paint);
        if (d < best.d) best = { d, j, t };
      });
      return best;
    };
    const patches = typeof sides === "function" ? onModel(sides()) : onPicture();
    /** Asked round each place on the model: the pieces of a texture are cut from all over it, and lie by strangers. */
    function onModel(where: Where): number[][] {
      const g = wallGrid(where, S), is = (i: number) => label[i] >= 0 && g.cell[i] >= 0;
      const [a, b, c, known] = g.spread([U, V, lit], pure, is);
      for (let i = 0; i < n; i++) if (label[i] >= 0) {
        const q = is(i) ? known(i) : 0, to = lean(q > 0.02 ? [a(i) / q, b(i) / q, c(i) / q] : from);
        wears[i] = to.j;
        drift[i] = to.t;
      }
      for (const wall of g.together(is)) for (const i of wall) sizeOf[i] = wall.length;
      return g.together((i) => is(i) && drift[i] > DriftFrom);
    }
    /** Asked round each place on its own piece of the picture, when where that lies isn't known. */
    function onPicture(): number[][] {
      for (const piece of flood((i) => label[i] >= 0)) {
        for (const i of piece) sizeOf[i] = piece.length;
        let x0 = S, y0 = S, x1 = 0, y1 = 0;
        for (const i of piece) { const x = i % S, y = (i - x) / S; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const side = Math.max(x1 - x0, y1 - y0) + 1, here = (i: number) => (Math.floor(i / S) - y0) * side + (i % S) - x0;
        const is = new Float32Array(side * side), of = [U, V, lit].map((f) => { const m = new Float32Array(side * side); for (const i of piece) if (pure[i]) m[here(i)] = f[i]; return m; });
        for (const i of piece) is[here(i)] = pure[i];
        const [a, b, c] = of.map((f) => spread(f, is, side, Side)), known = crowd(is, side, Side);
        for (const i of piece) {
          const h = here(i), to = lean(known[h] > 0.02 ? [a[h], b[h], c[h]] : from);
          wears[i] = to.j;
          drift[i] = to.t;
        }
      }
      return flood((i) => label[i] >= 0 && drift[i] > DriftFrom);
    }
    // Another paint is one that is all of it somewhere, and from there it fades out by degrees. A wall that only leans
    // its way, a little paler in places, wears no dusting of it.
    for (const patch of patches) {
      const small = patch.length < total * SmallSide && patch.length < sizeOf[patch[0]] * OwnPiece;
      if (patch.filter((i) => drift[i] > DriftWhole).length < patch.length * (small ? 0.4 : 0.1)) for (const i of patch) drift[i] = 0;
    }
    for (let i = 0; i < n; i++) if (label[i] >= 0) {
      drift[i] = Math.max(0, Math.min(1, (drift[i] - DriftFrom) / (DriftFull - DriftFrom)));
      if (at(label[i]) === base.j) counts[drift[i] > 0.5 ? wears[i] : first]++;
    }
    firstPaint = first;
    found.forEach((_, j) => {
      const t = paints[j], clean = [...lists[j][0].keys()].filter((k) => !greys.some((w) => onTheWay({ L: lists[j][0][k], u: lists[j][1][k], v: lists[j][2][k] }, t, w) > WearFrom / 2));
      // The paint's own color, without what its faintest stains do to it.
      const [r, g, b] = lists[j].slice(3).map((l) => median(clean.length > l.length * 0.2 ? clean.map((k) => l[k]) : l)), color = hex([r, g, b]);
      if (j === first) { base.color = color; return; }
      const mine = tones.length;
      for (let i = 0; i < n; i++) if (label[i] >= 0 && at(label[i]) === base.j && wears[i] === j && drift[i] > 0.5) label[i] = mine;
      tones.push(t);
      seen.push({ j: mine, count: counts[j], tone: t, color, hue: Math.round((Math.atan2(t.v, t.u) * 180) / Math.PI + 360) % 360, chroma: +Math.hypot(t.u, t.v).toFixed(3), light: +t.L.toFixed(3), ragged: 1, crisp: 1, uneven: 0 });
      kinds.set(mine, "paint");
      plain.add(mine);
      mains.set(mine, j);
    });
  }
  /**
   * Dark and solid isn't dirt (EDGEweb's second run of GM8, 2026-12-28: a window came out as torn grime with concrete in
   * its panes). A small island of the texture that is part pane and part frame is one drawn thing, frame and all; the
   * other solid dark pieces are a second paint together, to be matched by themselves.
   */
  function sortSolids(): void {
    // Dirt, and the main surface so far on its way to it that dirt would cover it.
    const greys = seen.filter((s) => kinds.get(s.j) === "grime").map((s) => s.tone);
    if (!greys.length) return;
    const dirt = (i: number) => label[i] >= 0 && (kinds.get(at(label[i])) === "grime"
      || (at(label[i]) === base.j && greys.some((t) => onTheWay({ L: L[i], u: U[i], v: V[i] }, base.tone, t) > (WearFrom + WearFull) / 2)));
    const inUse = Uint8Array.from(label, (v) => (v >= 0 ? 1 : 0)), is = Uint8Array.from(label, (_, i) => (dirt(i) ? 1 : 0));
    // Its holes and specks closed, against what of its surroundings the part uses.
    const near = crowd(is, S, 6), of = crowd(inUse, S, 6);
    const whole = Uint8Array.from(label, (v, i) => (v >= 0 && (kinds.get(at(v)) === "base" || is[i]) && near[i] > of[i] * 0.5 ? 1 : 0));
    const deepOf = crowd(whole, S, Solid), usedOf = crowd(inUse, S, Solid);
    const solid = new Uint8Array(n);
    for (const q of flood((i) => whole[i] === 1)) {
      if (q.length < 120) continue;
      const deep = q.reduce((c, i) => c + (deepOf[i] > usedOf[i] * 0.9 ? 1 : 0), 0);
      // The more solid it is, the softer its edge may be: a painted shadow is seldom both.
      const sharp = ends(q, whole);
      if (deep > q.length * SolidShare && (sharp > 0.6 || (sharp > 0.5 && deep > q.length * 0.8))) for (const i of q) solid[i] = 1;
    }
    const paint = tones.length, drawn = tones.length + 1;
    const counts = [0, 0], sums = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
    const move = (i: number, to: 0 | 1) => {
      label[i] = to ? drawn : paint;
      counts[to]++;
      [L[i], U[i], V[i], p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]].forEach((v, k) => { sums[to][k] += v; });
    };
    const isDrawn = (i: number) => kinds.get(at(label[i])) === "drawing";
    for (const island of flood((i) => label[i] >= 0)) {
      const dark = island.filter((i) => solid[i]);
      if (!dark.length) continue;
      const share = (dark.length + island.reduce((c, i) => c + (!solid[i] && isDrawn(i) ? 1 : 0), 0)) / island.length;
      if (island.length < total * SmallIsland && share > 0.35 && share < 0.92) for (const i of island) move(i, 1);
      else if (share <= 0.35) {
        // A pane in a wall's own piece of the texture: small, it is a drawing with its frame.
        const ours = new Set(dark);
        for (const q of flood((i) => ours.has(i))) {
          if (q.length >= total * SmallThing) { for (const i of q) move(i, 0); continue; }
          for (const i of q) move(i, 1);
          for (let step = 0, from = q; step < Frame && from.length; step++) {
            const next: number[] = [];
            for (const i of from) for (const d of [1, -1, S, -S]) {
              const o = i + d;
              if (o < 0 || o >= n || label[o] < 0 || label[o] === drawn || solid[o] || kinds.get(at(label[o])) !== "base") continue;
              if (unlike({ L: L[o], u: U[o], v: V[o] }, base.tone) < 0.35) continue;
              move(o, 1);
              next.push(o);
            }
            from = next;
          }
        }
      } else for (const i of dark) move(i, 0);
    }
    counts.forEach((count, k) => {
      if (!count) return;
      const j = k ? drawn : paint, [l, u, v, r, g, b] = sums[k].map((q) => q / count);
      seen.push({ j, count, tone: { L: l, u, v }, color: hex([r, g, b]), hue: Math.round((Math.atan2(v, u) * 180) / Math.PI + 360) % 360, chroma: +Math.hypot(u, v).toFixed(3), light: +l.toFixed(3), ragged: 1, crisp: 1, uneven: 0 });
      // So little of it is a thing on the part, not its second paint.
      kinds.set(j, k || count < total * SmallPiece ? "drawing" : "paint");
      if (kinds.get(j) === "paint") plain.add(j);
      tones[j] = { L: l, u, v };
    });

    /** How much of its edge ends at once, or with its island: a shadow painted in ends by degrees. */
    function ends(of: number[], own: Uint8Array): number {
      let edge = 0, sharp = 0;
      for (const i of of) for (const d of [1, -1, S, -S]) {
        const o = i + d;
        if (o < 0 || o >= n || own[o]) continue;
        edge++;
        if (label[o] < 0) { sharp++; continue; }
        const back = i - 2 * d, far = i + 3 * d;
        const a = back >= 0 && back < n && label[back] >= 0 ? back : i, b = far >= 0 && far < n && label[far] >= 0 ? far : o;
        if (Math.abs(L[b] - L[a]) > 0.07) sharp++;
      }
      return edge ? sharp / edge : 0;
    }
  }
  /** Adds something found late, its pixels given to it. */
  function add(of: number[][], kind: PaintKind): void {
    const j = tones.length, all = of.flat(), [l, u, v, r, g, b] = [L, U, V].map((f) => median(all.map((i) => f[i]))).concat([0, 1, 2].map((k) => median(all.map((i) => p.data[i * 4 + k]))));
    for (const i of all) label[i] = j;
    tones.push({ L: l, u, v });
    seen.push({ j, count: all.length, tone: { L: l, u, v }, color: hex([r, g, b]), hue: Math.round((Math.atan2(v, u) * 180) / Math.PI + 360) % 360, chroma: +Math.hypot(u, v).toFixed(3), light: +l.toFixed(3), ragged: 1, crisp: 1, uneven: 0 });
    kinds.set(j, kind);
    if (kind === "paint") plain.add(j);
  }
  /**
   * A clean object made of several plain colors, its texture cut in small pieces (EDGEweb's run of GM8 step 10,
   * 2026-12-29: a vending machine's red panel and dark back came out as drawings). Whole pieces of one tone that are
   * together a paint's worth are a paint; one wholly dark isn't dirt on anything.
   */
  function sortPieces(): void {
    const is = (kind: PaintKind) => (i: number) => label[i] >= 0 && kinds.get(at(label[i])) === kind;
    for (const of of flood((i) => label[i] >= 0)) if (of.filter(is("grime")).length >= of.length * WholePiece) add([of], "drawing");
    // A drawing on a wall ends on it; a piece of its own ends with its piece of the texture.
    const ownPieces = (of: (i: number) => boolean) => flood(of).filter((q) => {
      const ends = [0, 0];
      for (const i of q) for (const d of [1, -1, S, -S]) { const o = i + d; if (o < 0 || o >= n || label[o] < 0) ends[1]++; else if (!of(o)) ends[0]++; }
      return ends[1] > ends[0];
    });
    const own = ownPieces(is("drawing"));
    const like = (i: number, t: Tone, k: number) => unlike({ L: L[i], u: U[i], v: V[i] }, t) < k;
    const oneTone = (q: number[][]) => q.map((of) => { const [l, u, v] = [L, U, V].map((f) => median(of.map((i) => f[i]))); return { of, tone: { L: l, u, v } }; })
      .filter(({ of, tone }) => of.filter((i) => like(i, tone, OneTone)).length >= of.length * PlainPiece);
    // One found as a paint at once, for being so much of the part.
    for (const s of seen) if (kinds.get(s.j) === "paint" && !plain.has(s.j)) {
      const of = (i: number) => label[i] >= 0 && at(label[i]) === s.j;
      if (oneTone(ownPieces(of)).reduce((c, q) => c + q.of.length, 0) >= label.reduce((c, _, i) => c + (of(i) ? 1 : 0), 0) * WholePiece) { same.add(s.j); plain.add(s.j); }
    }
    const whole = oneTone(own).sort((a, b) => b.of.length - a.of.length);
    while (whole.length) {
      const first = whole[0].tone;
      let size = 0;
      for (let k = whole.length - 1; k >= 0; k--) if (toEye(whole[k].tone, first) < SameWall / 2) size += whole.splice(k, 1)[0].of.length;
      if (size < total * LeastPaint) continue;
      // The same paint on a piece that has more on it is that paint too, up to what lies on it.
      const paint = own.flatMap((of) => { const q = of.filter((i) => is("drawing")(i) && like(i, first, SamePaint)); return q.length > of.length * SomePaint ? [q] : []; });
      if (paint.length) { same.add(tones.length); add(paint, "paint"); }
    }
    // What the rest left of a small paint is a thing on the part.
    for (const s of seen) if (kinds.get(s.j) === "paint" && !mains.has(s.j) && label.reduce((c, v) => c + (v >= 0 && at(v) === s.j ? 1 : 0), 0) < total * SmallPiece) kinds.set(s.j, "drawing");
  }
  /** Nothing the part shows is left to the main surface for being small: a piece none of the layers has stays as it is painted, unless it looks like that surface. */
  function keepLeftovers(): void {
    const size = new Map<string, number>(), nameOf = (j: number) => { const k = kinds.get(j); return k === "paint" ? `paint ${j}` : k; };
    for (let i = 0; i < n; i++) if (label[i] >= 0) { const k = nameOf(at(label[i])); if (k) size.set(k, (size.get(k) ?? 0) + 1); }
    const has = Uint8Array.from(label, (v) => { const k = v >= 0 ? nameOf(at(v)) : undefined; return k && (k === "base" || (size.get(k) ?? 0) >= total * (k === "drawing" ? SmallestDrawn : Smallest)) ? 1 : 0; });
    const lost: number[] = [];
    for (const of of touched ? piecesOf(touched) : flood((i) => label[i] >= 0 || (um !== undefined && um.data[i * 4] > 20))) {
      const left = of.filter((i) => !has[i]);
      if (left.length <= of.length / 2) continue;
      if (toEye(ownTone(left), base.tone) > Shows) lost.push(...left);
    }
    const drawn = mostDrawn();
    if (drawn && has.some((v, i) => v && at(label[i]) === drawn.j)) { for (const i of lost) label[i] = drawn.j; } else if (lost.length >= total * SmallestDrawn) add([lost], "drawing");
  }
  function mostDrawn() {
    const count = new Map<number, number>();
    for (const v of label) if (v >= 0) count.set(at(v), (count.get(at(v)) ?? 0) + 1);
    return seen.filter((s) => kinds.get(s.j) === "drawing" && count.has(s.j)).sort((a, b) => count.get(b.j)! - count.get(a.j)!)[0];
  }
  /** Two pieces of the texture may lie a pixel apart, so they are told by the model where it is known. */
  function piecesOf(where: Where): Iterable<number[]> {
    const pieces = new Map<number, number[]>();
    for (let i = 0; i < n; i++) if (where.on[i]) { const q = pieces.get(where.piece[i]); if (q) q.push(i); else pieces.set(where.piece[i], [i]); }
    return pieces.values();
  }
  /** The middle tone of some of the part, seen in the picture itself where the part has it: around a thin piece lies what no one sees. */
  function ownTone(of: number[]): Tone {
    const spots = of.map((i) => { if (!touched?.on[i]) return { of: p, i }; const [x, y] = [0, 1].map((k) => touched.uv[i * 2 + k]); return { of: picture, i: Math.min(picture.height - 1, Math.floor(y * picture.height)) * picture.width + Math.min(picture.width - 1, Math.floor(x * picture.width)) }; });
    const [r, g, b] = [0, 1, 2].map((k) => median(spots.map((q) => q.of.data[q.i * 4 + k]))), [l, x, y] = oklab(r, g, b);
    return { L: l, u: x / Math.max(0.12, l), v: y / Math.max(0.12, l) };
  }
  /**
   * The edge of a piece, and all of its thin tail, took on the color of the piece beside it, which on the model is
   * somewhere else (EDGEweb's second run of GM8 step 10, 2026-12-29: a black wedge on a red side). Each place there is
   * the paint its own color says, when that is clearly another than it was taken for, and as it is painted where it is
   * none of them. A drawing shows its own colors anyway.
   */
  function keepEdges(where: Where): void {
    const tone = new Map(seen.map((s) => [s.j, s.tone])), drawn = mostDrawn();
    const paint = [base, ...seen.filter((s) => kinds.get(s.j) === "paint" && !mains.has(s.j))];
    for (let i = 0; i < n; i++) {
      if (!where.on[i]) continue;
      const j = label[i] < 0 ? undefined : at(label[i]);
      if (j === base.j || (j !== undefined && (mains.has(j) || kinds.get(j) === "drawing"))) continue;
      if (j !== undefined && [1, -1, S, -S].every((d) => { const o = i + d; return o >= 0 && o < n && where.on[o] === 2 && where.piece[o] === where.piece[i]; })) continue;
      const own = ownTone([i]), to = paint.reduce((m, q) => { const d = toEye(own, q.tone); return d < m.d ? { d, j: q.j } : m; }, { d: Infinity, j: base.j });
      if (to.d < Shows && (j === undefined || to.d < toEye(own, tone.get(j) ?? base.tone) * Clearly)) { label[i] = to.j; drift[i] = 0; }
      else if (j === undefined && drawn && to.d >= Shows) label[i] = drawn.j;
    }
  }
  /** The pieces of what `is` picks, each its pixels. */
  function flood(is: (i: number) => boolean): number[][] {
    const done = new Uint8Array(n), out: number[][] = [];
    for (let i = 0; i < n; i++) if (!done[i] && is(i)) {
      const of = [i];
      done[i] = 1;
      for (let q = 0; q < of.length; q++) for (const d of [1, -1, S, -S]) {
        const o = of[q] + d;
        if (o >= 0 && o < n && !done[o] && is(o)) { done[o] = 1; of.push(o); }
      }
      out.push(of);
    }
    return out;
  }
  function growDrawings(): void {
    const own = seen.find((s) => kinds.get(s.j) === "drawing")!.j;
    const isDrawn = (i: number) => label[i] >= 0 && kinds.get(at(label[i])) === "drawing";
    /** The pieces of what `is` picks, each its pixels and how much of its edge lies against a drawing. */
    const pieces = (is: (i: number) => boolean) => {
      const done = new Uint8Array(n), out: { of: number[]; edge: number; against: number }[] = [];
      for (let i = 0; i < n; i++) if (!done[i] && label[i] >= 0 && is(i)) {
        const of = [i];
        let edge = 0, against = 0;
        done[i] = 1;
        for (let q = 0; q < of.length; q++) for (const d of [1, -1, S, -S]) {
          const o = of[q] + d;
          if (o < 0 || o >= n || label[o] < 0) continue;
          if (!is(o)) { edge++; if (isDrawn(o)) against++; } else if (!done[o]) { done[o] = 1; of.push(o); }
        }
        out.push({ of, edge, against });
      }
      return out;
    };
    const total = () => { let c = 0; for (let i = 0; i < n; i++) if (isDrawn(i)) c++; return c; };
    const join = (is: (i: number) => boolean, against: number) => {
      const most = total();
      for (const q of pieces(is)) if (q.edge && q.against > q.edge * against && q.of.length < most) for (const i of q.of) label[i] = own;
    };
    const wall = (i: number) => unlike({ L: L[i], u: U[i], v: V[i] }, base.tone) < 0.8;
    // A sign's plate: small, all of it unlike the wall round it, with the drawing on it.
    const near = Uint8Array.from(label, (_, i) => (isDrawn(i) ? 1 : 0));
    const by = crowd(near, S, PlateNear);
    for (const q of pieces((i) => !isDrawn(i) && kinds.get(at(label[i])) === "base" && L[i] > base.tone.L && !wall(i))) {
      if (q.of.length > PlateMost || q.of.length < 30) continue;
      const beside = q.of.reduce((c, i) => c + (by[i] > 0 ? 1 : 0), 0);
      if (beside > q.of.length * 0.12) for (const i of q.of) label[i] = own;
    }
    // A sign's red ring sorted as rust, the dark letters on a yellow plate: small, and lying against a drawing.
    join((i) => isWear(kinds.get(at(label[i])) ?? "base"), Against);

    // On from each drawing until something changes at once: a pane fading to grey, a sign's plate. One that runs out
    // over the wall it lies on has no plate, and stays as it was.
    const blur = (f: Float32Array) => {
      const w = new Float32Array(n), v = new Float32Array(n), c = Float32Array.from(inside);
      for (let i = 0; i < n; i++) w[i] = inside[i] ? f[i] : 0;
      for (const d of [1, S]) for (const a of [w, c]) {
        for (let i = 0; i < n; i++) v[i] = a[i] + (i >= d ? a[i - d] : 0) + (i + d < n ? a[i + d] : 0);
        a.set(v);
      }
      return w.map((x, i) => (c[i] ? x / c[i] : 0));
    };
    const bl = blur(L), bu = blur(U), bv = blur(V);
    const tone = (i: number): Tone => ({ L: bl[i], u: bu[i], v: bv[i] });
    const changes = (i: number): boolean => [1, S].some((d) => {
      const a = i - 2 * d, b = i + 2 * d, from = a >= 0 && inside[a] ? a : i, to = b < n && inside[b] ? b : i;
      return from !== to && unlike(tone(from), tone(to)) > AtOnce;
    });
    const stop = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (label[i] < 0 || kinds.get(at(label[i])) === "paint" || changes(i)) stop[i] = 1;
    const tight = crowd(stop, S, Gap);
    for (const q of pieces(isDrawn)) {
      if (q.of.length < 30) continue;
      const most = q.of.length * Plate + 400, took: number[] = [], was: number[] = [];
      const take = (o: number) => { was.push(label[o]); label[o] = own; took.push(o); };
      for (let k = 0; k < q.of.length + took.length && took.length <= most; k++) {
        const i = k < q.of.length ? q.of[k] : took[k - q.of.length];
        for (const d of [1, -1, S, -S]) {
          const o = i + d;
          if (o >= 0 && o < n && !stop[o] && !isDrawn(o) && tight[o] === 0) take(o);
        }
      }
      // Then the last pixels up to what stopped it.
      for (let step = 0, from = 0; step <= Gap + 1 && took.length <= most; step++) {
        const to = took.length;
        for (; from < to; from++) for (const d of [1, -1, S, -S]) {
          const o = took[from] + d;
          if (o >= 0 && o < n && !isDrawn(o) && label[o] >= 0 && kinds.get(at(label[o])) !== "paint" && (step <= 1 || !stop[o])) take(o);
        }
      }
      if (took.length > most) took.forEach((o, k) => { label[o] = was[k]; });
    }
    // What is left inside one, such as the small print on a plate; not the wall seen through a large letter.
    join((i) => !isDrawn(i) && !wall(i), 0.8);
    for (const q of pieces((i) => !isDrawn(i))) if (q.edge && q.against === q.edge && q.of.length < SmallPrint) for (const i of q.of) label[i] = own;
  }
  return { baseVariation, layers: [layers[0], ...layers.slice(1).filter((l) => l.share >= (l.kind === "drawing" ? SmallestDrawn : Smallest)).sort((a, b) => b.share - a.share)], busy };
}

/** The share of 1s around each pixel, in a square `r` to each side. */
function crowd(m: Uint8Array | Float32Array, S: number, r: number): Float32Array {
  const sum = new Uint32Array((S + 1) * (S + 1));
  for (let y = 0; y < S; y++) for (let x = 0, row = 0; x < S; x++) { row += m[y * S + x]; sum[(y + 1) * (S + 1) + x + 1] = sum[y * (S + 1) + x + 1] + row; }
  const out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(S, x + r + 1), y1 = Math.min(S, y + r + 1);
    out[y * S + x] = (sum[y1 * (S + 1) + x1] - sum[y0 * (S + 1) + x1] - sum[y1 * (S + 1) + x0] + sum[y0 * (S + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/** The walls of a model as cells: which one each pixel of the part's picture lies in, a wall's cells apart from those that face another way. */
function wallGrid(where: Where, S: number) {
  const { pos, facing } = where, n = S * S, cell = new Int32Array(n).fill(-1);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) if (facing[i] < 6) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]); }
  const step = Math.max(1e-6, ...hi.map((h, k) => h - lo[k])) / Cells;
  const D = hi.map((h, k) => Math.max(1, Math.floor((h - lo[k]) / step) + 3)), of = D[0] * D[1] * D[2], strides = [1, D[0], D[0] * D[1]];
  const place = (i: number, k: number) => (pos[i * 3 + k] - lo[k]) / step + 1;
  for (let i = 0; i < n; i++) if (facing[i] < 6) cell[i] = facing[i] * of + strides.reduce((q, s, k) => q + s * Math.min(D[k] - 1, Math.floor(place(i, k))), 0);
  /** Smoothed along one axis, `r` cells to each side. */
  const along = (m: Float32Array, k: number, r: number): Float32Array => {
    const out = new Float32Array(of), s = strides[k];
    for (let q = 0; q < of; q++) {
      if (Math.floor(q / s) % D[k]) continue;
      let sum = 0;
      for (let x = 0; x < Math.min(r, D[k]); x++) sum += m[q + x * s];
      for (let x = 0; x < D[k]; x++) { if (x + r < D[k]) sum += m[q + (x + r) * s]; out[q + x * s] = sum; if (x >= r) sum -= m[q + (x - r) * s]; }
    }
    return out;
  };
  return {
    cell,
    /** Each value weighed and smoothed over its wall, and the weights themselves last, to be read at a pixel. */
    spread(values: Float32Array[], weight: Float32Array, is: (i: number) => boolean): ((i: number) => number)[] {
      return [...values, undefined].map((f) => {
        const m = new Float32Array(of * 6);
        for (let i = 0; i < n; i++) if (weight[i] && is(i)) m[cell[i]] += (f ? f[i] : 1) * weight[i];
        const sides = [0, 1, 2, 3, 4, 5].map((d) => {
          let q: Float32Array = m.subarray(d * of, (d + 1) * of);
          // Along the wall, hardly through it: another wall behind it is another wall.
          for (let twice = 0; twice < 2; twice++) for (let k = 0; k < 3; k++) if (k !== d >> 1) q = along(q, k, CellsRound);
          return along(q, d >> 1, 1);
        });
        return (i) => {
          const q = sides[facing[i]], at = [0, 1, 2].map((k) => { const v = place(i, k) - 0.5, x = Math.max(0, Math.min(D[k] - 2, Math.floor(v))); return { x, t: Math.max(0, Math.min(1, v - x)) }; });
          let sum = 0;
          for (let c = 0; c < 8; c++) { let w = 1, o = 0; for (let k = 0; k < 3; k++) { const up = (c >> k) & 1; if (D[k] < 2 && up) w = 0; w *= up ? at[k].t : 1 - at[k].t; o += (at[k].x + up) * strides[k]; } if (w) sum += w * q[o]; }
          return sum;
        };
      });
    },
    /** The pixels `is` picks, those on one wall and next to each other together. */
    together(is: (i: number) => boolean): number[][] {
      const held = new Map<number, number[]>(), out: number[][] = [];
      for (let i = 0; i < n; i++) if (is(i)) { const h = held.get(cell[i]); if (h) h.push(i); else held.set(cell[i], [i]); }
      const near: number[] = [];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) near.push(x * strides[0] + y * strides[1] + z * strides[2]);
      for (const start of [...held.keys()]) {
        if (!held.has(start)) continue;
        const wall: number[][] = [], next = [start];
        while (next.length) { const q = next.pop()!, h = held.get(q); if (!h) continue; held.delete(q); wall.push(h); for (const o of near) if (held.has(q + o)) next.push(q + o); }
        out.push(wall.flat());
      }
      return out;
    },
  };
}

/** A value smoothed over where `is` picks (or as much as it weighs), in a square `r` to each side, twice; 0 far from it. */
function spread(f: Float32Array, is: Uint8Array | Float32Array, S: number, r: number): Float32Array {
  const once = (m: Float32Array): Float32Array => {
    const sum = new Float64Array((S + 1) * (S + 1)), out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0, row = 0; x < S; x++) { row += m[y * S + x]; sum[(y + 1) * (S + 1) + x + 1] = sum[y * (S + 1) + x + 1] + row; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(S, x + r + 1), y1 = Math.min(S, y + r + 1);
      out[y * S + x] = sum[y1 * (S + 1) + x1] - sum[y0 * (S + 1) + x1] - sum[y1 * (S + 1) + x0] + sum[y0 * (S + 1) + x0];
    }
    return out;
  };
  const top = once(once(f.map((v, i) => v * is[i]))), of = once(once(Float32Array.from(is)));
  return top.map((v, i) => (of[i] > 0.5 ? v / of[i] : 0));
}

/** How far apart two tones are to the eye (OKLab, hue counting double). */
function toEye(a: Tone, b: Tone): number {
  return Math.hypot(a.L - b.L, 2 * (a.u * a.L - b.u * b.L), 2 * (a.v * a.L - b.v * b.L));
}

/** How far a tone is on the way from one to another, 0 to 1; 0 when it isn't on the way. */
function onTheWay(t: Tone, from: Tone, to: Tone): number {
  const d = [(to.L - from.L) / 0.2, (to.u - from.u) / 0.065, (to.v - from.v) / 0.065], q = [(t.L - from.L) / 0.2, (t.u - from.u) / 0.065, (t.v - from.v) / 0.065];
  const len = d.reduce((x, v) => x + v * v, 0);
  if (len < 0.25) return 0;
  const k = d.reduce((x, v, i) => x + v * q[i], 0) / len;
  return Math.hypot(...q.map((v, i) => v - d[i] * k)) < 0.45 * Math.sqrt(len) ? Math.min(1, k) : 0;
}

/** Whether a tone lies on the way from one to another, well off neither end's side. */
function between(t: Tone, from: Tone, to: Tone): boolean {
  const d = [(to.L - from.L) / 0.2, (to.u - from.u) / 0.065, (to.v - from.v) / 0.065], q = [(t.L - from.L) / 0.2, (t.u - from.u) / 0.065, (t.v - from.v) / 0.065];
  const len = d.reduce((x, v) => x + v * v, 0);
  if (len < 1) return false;
  const k = d.reduce((x, v, i) => x + v * q[i], 0) / len;
  return k > 0.2 && k < 0.85 && Math.hypot(...q.map((v, i) => v - d[i] * k)) < 0.3 * Math.sqrt(len);
}

interface Seen { tone: Tone; hue: number; chroma: number; light: number; ragged: number; crisp: number; uneven: number }

/** What a color on a part most likely is, from its hue, its strength, its shape and how it lies on the base. */
function kindOf(s: Seen, base: Seen, share: number): PaintKind {
  const darker = s.light < base.light - 0.03;
  const brown = (t: Seen) => t.hue >= 33 && t.hue <= 82;
  // Rust: orange to brown, not bright, on something that isn't that color itself.
  if (brown(s) && s.chroma >= 0.07 && s.light < 0.62 && !(brown(base) && Math.abs(s.chroma - base.chroma) < 0.05)) return "rust";
  // Strong colors, or any blue, aren't dirt: a drawing when there is little of it, else a second paint.
  if (s.chroma > 0.14 || (s.chroma > 0.07 && s.hue > 180 && s.hue < 340)) return share > 0.12 ? "paint" : "drawing";
  if (s.hue >= 95 && s.hue <= 170 && s.chroma >= 0.05 && darker) return "mold";
  if (darker) return share > 0.2 ? "paint" : "grime";
  return s.ragged > 25 && share < 0.25 ? "chips" : share > 0.12 ? "paint" : "drawing";
}

function png(mask: Uint8Array): Buffer {
  const img = blank(SortSize, SortSize, [0, 0, 0, 255]);
  for (let i = 0; i < mask.length; i++) if (mask[i]) img.data.fill(mask[i], i * 4, i * 4 + 3);
  return encodePng(img);
}
