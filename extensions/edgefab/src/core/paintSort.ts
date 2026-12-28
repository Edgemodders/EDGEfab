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
/** Raised when the same picture would be sorted another way: a part no one has corrected is then sorted again (paintedOn.ts). */
export const Sorter = 5;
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
const WearFrom = 0.25, WearFull = 0.65;
/** Dirt this solid, this far from its edge in pixels, is a dark thing of its own: a pane, a shutter, a floor. */
const Solid = 6, SolidShare = 0.4;
/** An island of the texture smaller than this share of the part is one small thing, such as a window. */
const SmallIsland = 0.012;
/** A dark thing on a larger piece is a drawing when smaller than this share of the part, with a frame up to this wide, in pixels. */
const SmallThing = 0.004, Frame = 16;

const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
function lab(r: number, g: number, b: number): [number, number, number] {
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

/** Sorts a part's painted picture. `used`: white where the part uses it (PartLook.used); left out, all of it counts. */
export function sortPaint(picture: Pixels, used?: Pixels): PaintSort {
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
    const c = lab(Math.round(r / w), Math.round(g / w), Math.round(b / w));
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

  const solids = tones.length;
  if (!busy) sortSolids();

  // A drawing is more than its strongest color: the rest of a pane that fades to grey, the plate a sign is printed on.
  // Without this the main surface covers half a window with a hard edge (EDGEweb's run of GM8, 2026-12-28).
  // Not on a busy picture, whose colors all lie against each other.
  if (!busy && [...kinds.values()].includes("drawing")) growDrawings();

  // Each mask runs a little past the part's own pixels, as a texture's color does, so its edge isn't cut at a seam.
  const past = Int8Array.from(label);
  let rim = [...Array(n).keys()].filter((i) => past[i] >= 0);
  for (let step = 0; step < 6; step++) {
    const next: number[] = [];
    for (const i of rim) {
      const x = i % S;
      for (const [d, ok] of [[1, x < S - 1], [-1, x > 0], [S, i + S < n], [-S, i >= S]] as [number, boolean][]) if (ok && past[i + d] < 0) { past[i + d] = past[i]; next.push(i + d); }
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
    for (let i = 0; i < n; i++) if (past[i] >= 0 && g.of.has(at(past[i]))) { m[i] = 255; if (label[i] >= 0) count++; }
    // The main surface on its way to the wear's color wears it thinly.
    if (isWear(g.kind)) for (let i = 0; i < n; i++) if (!m[i] && label[i] >= 0 && at(label[i]) === base.j) {
      let most = 0;
      for (const j of g.of) most = Math.max(most, onTheWay({ L: L[i], u: U[i], v: V[i] }, base.tone, seen.find((s) => s.j === j)!.tone));
      m[i] = Math.round(255 * Math.max(0, Math.min(1, (most - WearFrom) / (WearFull - WearFrom))));
    }
    const { color, hue, chroma, light, ragged, crisp, uneven } = g.seen;
    return { kind: g.kind, color, share: +(count / total).toFixed(3), mask: png(m), ...(g.seen.j === solids ? { solid: true } : {}), seen: { hue, chroma, light, ragged, crisp, uneven } };
  });
  const sum = [0, 0, 0], sq = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < n; i++) if (label[i] >= 0 && at(label[i]) === base.j) {
    for (let k = 0; k < 3; k++) { const c = p.data[i * 4 + k]; sum[k] += c; sq[k] += c * c; }
    count++;
  }
  const baseVariation = +Math.min(1, Math.sqrt(sq.reduce((q, v, k) => q + v / count - (sum[k] / count) ** 2, 0) / 3) / 64).toFixed(2);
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
      kinds.set(j, k ? "drawing" : "paint");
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
function crowd(m: Uint8Array, S: number, r: number): Float32Array {
  const sum = new Uint32Array((S + 1) * (S + 1));
  for (let y = 0; y < S; y++) for (let x = 0, row = 0; x < S; x++) { row += m[y * S + x]; sum[(y + 1) * (S + 1) + x + 1] = sum[y * (S + 1) + x + 1] + row; }
  const out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(S, x + r + 1), y1 = Math.min(S, y + r + 1);
    out[y * S + x] = (sum[y1 * (S + 1) + x1] - sum[y0 * (S + 1) + x1] - sum[y1 * (S + 1) + x0] + sum[y0 * (S + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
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
