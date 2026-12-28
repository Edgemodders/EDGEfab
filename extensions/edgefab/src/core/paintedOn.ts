// What is painted on a part, kept with the item (GM8, docs/plan.md "GM8 What's painted on a part"): paintSort.ts finds it
// once per picture, the modder or an assistant may say it is something else, and Match Materials builds from it.
//
//   source\raw\<name>\painted_on\<material>.json   { format, picture, busy, baseVariation, things }
//   source\raw\<name>\painted_on\<id>.png          each thing's mask, named by its content
//
// A mask's name says nothing of its part, so a rename leaves the masks alone. The item's own textures are never changed.

import * as fs from "node:fs";
import * as path from "node:path";
import { partPicture } from "./matchBuild";
import { describeParts, type SwappedDecal } from "./partMaterials";
import { isWear, maskId, PaintWords, sortPaint, Sorter, SortSize, type PaintKind } from "./paintSort";
import { decode, encodePng, resize } from "./pixels";
import { itemOf, partOf } from "./weather";

export class PaintedOnError extends Error {}

export interface PaintedThing {
  /** Its mask's file, without .png. */
  id: string;
  /** What it is taken for now; "base" on anything but the first: part of the main surface, so nothing of its own. */
  kind: PaintKind;
  /** What it was found as, when someone has changed it. */
  found?: PaintKind;
  color: string;
  share: number;
}

export interface PaintedOn {
  format: 1;
  /** The picture it was found in, by content: found again when the part has another. */
  picture: string;
  /** The `Sorter` it was found by; 1 when it isn't said. */
  sorter?: number;
  busy: boolean;
  baseVariation: number;
  /** The main surface first. */
  things: PaintedThing[];
  /** The drawings swapped for one of the game's decals, or left out (no `decal`): masks by id, beside the things' own. */
  swaps?: PaintedSwap[];
}
export type PaintedSwap = Pick<SwappedDecal, "spot" | "scale"> & Partial<Pick<SwappedDecal, "overlay" | "decal">>;

/** A region to match, as EDGEmat takes it (its GivenRegion, EDGEmat #32), with what it is. */
export interface PaintedRegion { mask: Buffer; painted: PaintKind; words?: string; kind: "paint" | "wear" }

export const paintedDir = (raw: string) => path.join(raw, "painted_on");
const recordFile = (raw: string, material: string) => path.join(paintedDir(raw), `${material}.json`);
export const maskFile = (raw: string, id: string) => path.join(paintedDir(raw), `${id}.png`);
const mimeOf = (file: string) => (/\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png");

export function readPaintedOn(raw: string, material: string): PaintedOn | undefined {
  try {
    const r = JSON.parse(fs.readFileSync(recordFile(raw, material), "utf8")) as PaintedOn;
    return Array.isArray(r?.things) && r.things.length ? r : undefined;
  } catch {
    return undefined;
  }
}

export function writePaintedOn(raw: string, material: string, r: PaintedOn): void {
  fs.mkdirSync(paintedDir(raw), { recursive: true });
  fs.writeFileSync(recordFile(raw, material), JSON.stringify(r, null, 2));
}

/** What is painted on a part: as it is kept, else found now and kept. Undefined for a plain color. `used`: PartLook.used. */
export function paintedOn(raw: string, material: string, used?: Buffer): PaintedOn | undefined {
  const file = partPicture(raw, material);
  if (!file) return undefined;
  const bytes = fs.readFileSync(file);
  const picture = maskId(bytes);
  const kept = readPaintedOn(raw, material);
  // One sorted before EDGEfab learned better is sorted again, unless someone has corrected it or swapped its drawings.
  const old = !!kept && (kept.sorter ?? 1) < Sorter && !kept.swaps?.length && !kept.things.some((t) => t.found);
  if (kept?.picture === picture && !old && kept.things.every((t) => fs.existsSync(maskFile(raw, t.id)))) return kept;
  const s = sortPaint(decode(bytes, mimeOf(file)), used && decode(used, "image/png"));
  fs.mkdirSync(paintedDir(raw), { recursive: true });
  const things = s.layers.map((l): PaintedThing => {
    const id = maskId(l.mask);
    fs.writeFileSync(maskFile(raw, id), l.mask);
    return { id, kind: l.kind, color: l.color, share: l.share };
  });
  const r: PaintedOn = { format: 1, picture, sorter: Sorter, busy: s.busy, baseVariation: s.baseVariation, things };
  writePaintedOn(raw, material, r);
  return r;
}

/** What is painted on a part of a Desk prop, looked at now when it hasn't been. */
export async function lookPainted(item: string, part: string): Promise<{ part: string; material: string; painted?: PaintedOn }> {
  const { raw, prepared } = itemOf(item);
  const { name, material } = partOf(prepared, part);
  const look = (await describeParts(item, { used: true })).find((l) => l.material === material);
  const painted = paintedOn(raw, material, look?.used);
  return { part: name, material, ...(painted ? { painted } : {}) };
}

/** What lies on the main surface, as it is taken now. */
export const thingsOn = (p?: PaintedOn): PaintedThing[] => (!p ? [] : p.things.slice(1).filter((t) => t.kind !== "base"));

/** "Rust 15%", for a row. */
export const plainThing = (t: { kind: PaintKind; share: number }) => `${PaintWords[t.kind]} ${Math.max(1, Math.round(t.share * 100))}%`;

/** Says a thing is something else, by its place in `things` (1 the first after the main surface); "base" makes it part of the main surface. */
export function sayPainted(item: string, part: string, thing: number, kind: PaintKind): { part: string; material: string; painted: PaintedOn } {
  const { raw, prepared } = itemOf(item);
  const { name, material } = partOf(prepared, part);
  const p = readPaintedOn(raw, material);
  const t = p?.things[thing];
  if (!p || !t || thing < 1) throw new PaintedOnError(`${name} has nothing numbered ${thing} painted on it${p ? "" : " yet: Match Materials looks for it"}.`);
  if (!(kind in PaintWords)) throw new PaintedOnError(`"${kind}" isn't one of ${Object.keys(PaintWords).join(", ")}.`);
  const found = t.found ?? t.kind;
  t.kind = kind;
  if (found === kind) delete t.found;
  else t.found = found;
  writePaintedOn(raw, material, p);
  return { part: name, material, painted: p };
}

/** Rename on the Desk: the records are named by the parts' materials. */
export function renamePaintedOn(raw: string, renamed: (s: string) => string): void {
  if (!fs.existsSync(paintedDir(raw))) return;
  for (const f of fs.readdirSync(paintedDir(raw))) {
    if (!f.endsWith(".json")) continue;
    const to = `${renamed(f.slice(0, -5))}.json`;
    if (to !== f) fs.renameSync(path.join(paintedDir(raw), f), path.join(paintedDir(raw), to));
  }
}

/** What each kind of wear is looked for as among the game's surfaces; the game has no mold by name. */
const WearWords: Partial<Record<PaintKind, string>> = { rust: "rust", grime: "grime", mold: "grime" };

/** Several masks as one. */
function union(masks: Buffer[]): Buffer {
  if (masks.length === 1) return masks[0];
  const all = masks.map((m) => decode(m, "image/png"));
  const out = all[0];
  for (const m of all.slice(1)) for (let i = 0; i < out.data.length; i += 4) if (m.data[i] > out.data[i]) out.data.fill(m.data[i], i, i + 3);
  return encodePng(out);
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Soft noise, 0 to 1, its blotches `size` pixels wide. */
function noise(x: number, y: number, size: number): number {
  const X = x / size, Y = y / size, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
/**
 * Wear thins out into the paint under it as specks further and further apart. The game cuts a layer's mask at half, so a
 * mask that only fades ends in a hard edge there: each pixel is over or under half by its strength against a noise.
 */
export function scatterWear(mask: Buffer): Buffer {
  const p = decode(mask, "image/png");
  const soft = resize(resize(p, SortSize / 2, SortSize / 2), SortSize, SortSize);
  for (let i = 0; i < SortSize * SortSize; i++) {
    const v = soft.data[i * 4] / 255;
    if (v <= 0 || v >= 1) continue;
    const x = i % SortSize, y = (i - x) / SortSize;
    const q = 0.5 + (noise(x, y, 5) - 0.5) * 0.8 + (noise(x + 311, y + 77, 2) - 0.5) * 0.7;
    const c = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (v - Math.max(0.06, Math.min(0.94, q))) * 2.5)));
    soft.data.fill(c, i * 4, i * 4 + 3);
  }
  return encodePng(soft);
}

/**
 * The regions a part is matched as: the main surface, then each paint and each kind of wear over it. Drawings are left
 * out, so the main surface goes on under them. Undefined when there is nothing on it: the picture's own split does.
 */
export function regionsOf(raw: string, p: PaintedOn | undefined, words?: string): PaintedRegion[] | undefined {
  const on = thingsOn(p);
  if (!p || !on.length) return undefined;
  const mask = (t: PaintedThing) => fs.readFileSync(maskFile(raw, t.id));
  const out: PaintedRegion[] = [{ mask: union(p.things.filter((t, i) => !i || t.kind === "base").map(mask)), painted: "base", kind: "paint", words }];
  const wear = new Map<PaintKind, PaintedThing[]>();
  for (const t of on) {
    if (t.kind === "paint") out.push({ mask: mask(t), painted: "paint", kind: "paint", words });
    else if (isWear(t.kind)) wear.set(t.kind, [...(wear.get(t.kind) ?? []), t]);
  }
  for (const [kind, ts] of wear) out.push({ mask: scatterWear(union(ts.map(mask))), painted: kind, kind: "wear", words: WearWords[kind] ?? words });
  return out.slice(0, 6);
}

/** The drawings on a part, as one mask: what becomes a decal. */
export function drawingOf(raw: string, p: PaintedOn | undefined): Buffer | undefined {
  const drawn = thingsOn(p).filter((t) => t.kind === "drawing");
  return drawn.length ? union(drawn.map((t) => fs.readFileSync(maskFile(raw, t.id)))) : undefined;
}

/** What a match carries of a part's drawings: those kept as they are, as one mask, and those swapped for a game decal. */
export interface DrawnNow { drawing?: Buffer; decals?: SwappedDecal[] }

/** The drawings as they go on now, the swaps in place (decalSwap.ts). A swap counts while its drawing is still one. */
export function drawnNow(raw: string, p: PaintedOn | undefined): DrawnNow {
  const all = drawingOf(raw, p);
  if (!all || !p?.swaps?.length) return all ? { drawing: all } : {};
  const left = decode(all, "image/png");
  const decals: SwappedDecal[] = [];
  let swapped = false;
  for (const s of p.swaps) {
    if (![s.spot, ...(s.overlay ? [s.overlay] : [])].every((id) => fs.existsSync(maskFile(raw, id)))) continue;
    const spot = decode(fs.readFileSync(maskFile(raw, s.spot)), "image/png");
    if (spot.width !== left.width || spot.height !== left.height) continue;
    let of = 0, on = 0;
    for (let i = 0; i < spot.data.length; i += 4) if (spot.data[i] > 40) { of++; if (left.data[i] > 40) on++; }
    if (!of || on < of / 2) continue;
    for (let i = 0; i < spot.data.length; i += 4) if (spot.data[i]) left.data.fill(0, i, i + 3);
    swapped = true;
    if (s.decal && s.overlay) decals.push({ spot: s.spot, overlay: s.overlay, scale: s.scale, decal: s.decal });
  }
  let any = false;
  for (let i = 0; i < left.data.length && !any; i += 4) any = left.data[i] > 40;
  return { ...(any ? { drawing: swapped ? encodePng(left) : all } : {}), ...(swapped ? { decals } : {}) };
}
