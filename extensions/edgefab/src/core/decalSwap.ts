// A drawing painted on a part swapped for one of the game's own decals (GM8, docs/plan.md "What's painted on a part"):
// each drawing by itself, seen straight on, with the game's drawings most like it first. What goes in its place is kept
// with what was found on the part (paintedOn.ts), so matching the part again keeps it, and with the part's game material,
// so Add to Project, the Library and the Shadow Box carry it (drawings.ts, addToProject.ts).

import * as fs from "node:fs";
import type { BridgeCall, RenderedMaterial } from "@edgemodders/edgemat-core";
import { drawnDecals, drawnLarge, lookOver, type DrawnDecal } from "./drawnDecals";
import { bareColor, keepDrawn, overlayOf, withDrawing } from "./drawings";
import { fitTo, spotsOn, straight } from "./drawnSpots";
import { partPicture } from "./matchBuild";
import { drawingOf, drawnNow, lookPainted, maskFile, PaintedOnError, readPaintedOn, writePaintedOn, type PaintedOn, type PaintedSwap } from "./paintedOn";
import { maskId } from "./paintSort";
import { isLocked, lockedWords, paintParts, readPartMaterials, wornMaterials, writePartMaterials } from "./partMaterials";
import { decode, encodePng } from "./pixels";
import { itemOf, readShape, type Model } from "./weather";

/** One drawing on a part. */
export interface PartDrawing {
  /** Its number, 1 the largest. */
  n: number;
  /** Its size on the part, in metres. */
  width: number;
  height: number;
  /** Its share of the part's drawings. */
  share: number;
  /** It is on the part more than once, the part using its texture again. */
  places: number;
  colors: DrawnDecal["colors"];
  /** How much of its box it covers, 0 to 1. */
  fill: number;
  /** It as painted, seen straight on, see-through around it: a PNG. */
  picture: Buffer;
  /** What is in its place: undefined its own picture, null left out. */
  now?: { mi: string; title: string; scale: number } | null;
}

interface Seen { model: Model; /** The part's own texture is large. */ large: boolean; spots: { id: string; mask: Buffer; drawing: PartDrawing }[] }
interface Found extends Omit<Seen, "model"> { raw: string; part: string; material: string; model?: Model }

/** The last part looked at: its model and picture take seconds to read, and swapping tries one after another. */
let last: { key: string; seen: Seen } | undefined;

async function find(item: string, part: string): Promise<Found> {
  const { raw, prepared } = itemOf(item);
  const { part: name, material, painted } = await lookPainted(item, part);
  const all = drawingOf(raw, painted), file = partPicture(raw, material);
  if (!all || !file) return { raw, part: name, material, large: false, spots: [] };
  const key = [raw, material, painted!.picture, maskId(all), fs.statSync(prepared.glb).mtimeMs].join("|");
  if (last?.key !== key) last = { key, seen: await see(prepared.glb, material, all, file) };
  const { seen } = last;
  const spots = seen.spots.map((s) => {
    const swap = painted?.swaps?.find((x) => x.spot === s.id);
    return !swap ? s : { ...s, drawing: { ...s.drawing, now: swap.decal ? { mi: swap.decal.mi, title: swap.decal.title, scale: swap.scale } : null } };
  });
  return { ...seen, raw, part: name, material, spots };
}

async function see(glb: string, material: string, all: Buffer, file: string): Promise<Seen> {
  const model = await readShape(glb, material);
  const picture = decode(fs.readFileSync(file), /\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png");
  const spots = spotsOn(model, decode(all, "image/png")).map((s, i) => {
    const mask = encodePng(s.mask), id = maskId(mask);
    const seen = straight(model, s.places[0], picture, s.mask), over = lookOver(seen);
    const cm = (v: number) => Math.round(v * 1000) / 1000;
    const drawing: PartDrawing = {
      n: i + 1, width: cm(s.places[0].width), height: cm(s.places[0].height), share: Math.round(s.share * 100) / 100, places: s.places.length,
      colors: over?.colors ?? [], fill: over?.fill ?? 1, picture: encodePng(seen),
    };
    return { id, mask, drawing };
  });
  return { model, large: Math.max(picture.width, picture.height) >= 2048, spots };
}

/** The drawings on a part, each by itself, the largest first. */
export async function partDrawings(item: string, part: string): Promise<{ part: string; material: string; drawings: PartDrawing[] }> {
  const { part: name, material, spots } = await find(item, part);
  return { part: name, material, drawings: spots.map((s) => s.drawing) };
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, k) => v - rgb(b)[k])) / 441;
/** How far one set of colors is from having the other's, 0 to 1. */
const lacks = (a: DrawnDecal["colors"], b: DrawnDecal["colors"]) => a.reduce((s, x) => s + x.share * Math.min(...b.map((y) => apart(x.hex, y.hex))), 0) / (a.reduce((s, x) => s + x.share, 0) || 1);

/**
 * The game's drawings for a painted one: those with `words` in their names (all of them without), the most like it in
 * shape and colors first.
 */
export function likeDrawing(decals: DrawnDecal[], like?: Pick<PartDrawing, "width" | "height" | "colors" | "fill">, words = ""): DrawnDecal[] {
  const all = words.toLowerCase().split(/\s+/).filter(Boolean);
  const some = decals.filter((d) => { const t = `${d.title} ${d.group} ${d.name.replace(/_/g, " ")}`.toLowerCase(); return all.every((w) => t.includes(w)); });
  if (!like?.colors.length) return some;
  const shape = Math.log(like.width / like.height);
  const score = (d: DrawnDecal) => {
    const own = Math.log(((d.box[2] - d.box[0]) * d.width) / ((d.box[3] - d.box[1]) * d.height));
    return Math.min(1.5, Math.abs(shape - own)) + Math.abs(like.fill - d.fill) + 2 * lacks(like.colors, d.colors) + lacks(d.colors, like.colors);
  };
  const ranked = some.map((d) => ({ d, s: score(d) })).sort((a, b) => a.s - b.s).map((x) => x.d);
  // Two of a kind at first (its big red numbers 0 to 9 are ten): the rest of them follow at the end.
  const seen = new Map<string, number>();
  const kind = (d: DrawnDecal) => `${d.group}|${d.title.replace(/\d+/g, "").replace(/\b[a-z]\b/g, "").replace(/\s+/g, " ").trim()}`;
  const first = new Set(ranked.filter((d) => { const n = seen.get(kind(d)) ?? 0; seen.set(kind(d), n + 1); return n < 2; }));
  return [...first, ...ranked.filter((d) => !first.has(d))];
}

export interface SwapRequest {
  item: string;
  part: string;
  /** Which drawing, by its number (partDrawings). */
  drawing: number;
  /** A game decal's .mi (drawnDecals lists them), "own" its own picture again, "nothing" left out. */
  to: string;
  /** How large, against what just fits the drawing's place: 0.25 to 4, 1 when left out. */
  scale?: number;
  call: BridgeCall;
  /** Before the view is written over the last one, which an open 3D tab may hold. */
  beforeView?: () => Promise<void>;
  log?: (line: string) => void;
}

export interface SwapResult extends Redrawn {
  part: string;
  material: string;
  /** What is in the drawing's place now, in plain words. */
  now: string;
  /** Its size on the part in metres, when it is a decal. */
  size?: { width: number; height: number };
}

/** Puts one of the game's decals where a drawing is painted, or nothing, or its own picture again. */
export async function swapDrawing(req: SwapRequest): Promise<SwapResult> {
  const found = await find(req.item, req.part);
  const { raw, material, part, model, large } = found;
  const spot = found.spots[req.drawing - 1];
  if (!spot || !model) throw new PaintedOnError(found.spots.length ? `${part} has ${found.spots.length} drawing${found.spots.length > 1 ? "s" : ""}, numbered from 1: there is no ${req.drawing}.` : `${part} has no drawings painted on it. If something on it is one, say so with Painted On.`);
  const record = readPartMaterials(raw);
  if (isLocked(record, material)) throw new PaintedOnError(lockedWords(part));
  const scale = Math.min(4, Math.max(0.25, req.scale ?? 1));

  let swap: PaintedSwap | undefined, now = "its own picture", size: SwapResult["size"];
  fs.writeFileSync(maskFile(raw, spot.id), spot.mask);
  if (req.to === "nothing") {
    swap = { spot: spot.id, scale };
    now = "nothing";
  } else if (req.to !== "own") {
    const k = req.to.replace(/\//g, "\\").toLowerCase();
    const d = (await drawnDecals(req.call, { log: req.log })).find((x) => x.mi.toLowerCase() === k);
    if (!d) throw new PaintedOnError(`${req.to} isn't one of the game's drawings EDGEfab can put on a part.`);
    req.log?.(`Putting ${d.title} on ${part}`);
    const decal = { mi: d.mi, title: d.title, world: d.world, box: d.box, width: d.width, height: d.height };
    const overlay = overlayOf(model, decode(spot.mask, "image/png"), decal, await drawnLarge(req.call, d), scale, large ? 2048 : 1024);
    const id = maskId(overlay);
    fs.writeFileSync(maskFile(raw, id), overlay);
    swap = { spot: spot.id, scale, overlay: id, decal };
    now = d.title;
    const fit = fitTo({ center: [0, 0, 0], dir: [0, 0, 1], up: [0, 1, 0], width: spot.drawing.width, height: spot.drawing.height }, decal, scale);
    size = { width: Math.round(fit.width * 1000) / 1000, height: Math.round(fit.height * 1000) / 1000 };
  }

  const painted = readPaintedOn(raw, material)!;
  painted.swaps = [...(painted.swaps ?? []).filter((s) => s.spot !== spot.id), ...(swap ? [swap] : [])];
  if (!painted.swaps.length) delete painted.swaps;
  writePaintedOn(raw, material, painted);

  return { part, material, now, ...(size ? { size } : {}), ...(await redrawn(req.item, material, painted, req.beforeView)) };
}

/** What a change to a part's drawings comes to. */
export interface Redrawn {
  /** The part's material as it shows now, to put on an open 3D view; undefined when it has to be drawn again. */
  drawn?: RenderedMaterial;
  /** The part has no matched material yet: it goes on when Match Materials makes one. */
  waiting: boolean;
}

/** The part's game material with its drawings as they are kept now, in its choice and in the prop's view, without matching it again. */
export async function redrawn(item: string, material: string, painted: PaintedOn, beforeView?: () => Promise<void>): Promise<Redrawn> {
  const { raw, prepared } = itemOf(item);
  const record = readPartMaterials(raw);
  const choice = record.parts[material];
  // The part's game material carries them, when it has one matched.
  if (choice?.kind !== "match" && choice?.kind !== "edited") return { waiting: true };
  const worn = await wornMaterials(raw);
  // A part with nothing drawn on it until now shows its color bare; any other's was put aside when it was drawn.
  const over = !!choice.drawing || !!choice.decals, bare = bareColor(raw, material);
  delete choice.drawing;
  delete choice.decals;
  Object.assign(choice, keepDrawn(raw, drawnNow(raw, painted)));
  writePartMaterials(raw, record);
  if (!worn[material] || !prepared.view || (over && !fs.existsSync(bare))) return { waiting: false };
  const drawn = withDrawing(raw, material, { ...worn[material], ...(over ? { baseColor: fs.readFileSync(bare) } : {}) });
  worn[material] = drawn;
  await beforeView?.();
  await paintParts({ raw, view: prepared.view, made: worn, names: Object.keys(record.parts).filter((m) => worn[m]) });
  return { drawn, waiting: false };
}

/** A few decals' pictures on one sheet, in rows of `across`, on a middle grey: for an assistant to look at. */
export function decalSheet(pictures: Buffer[], across = 4, cell = 200): Buffer {
  const rows = Math.ceil(pictures.length / across), W = across * cell, H = rows * cell;
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < data.length; i += 4) data.set([128, 128, 128, 255], i);
  pictures.forEach((b, n) => {
    const p = decode(b, "image/png");
    const x0 = (n % across) * cell + Math.floor((cell - p.width) / 2), y0 = Math.floor(n / across) * cell + Math.floor((cell - p.height) / 2);
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
      if (x0 + x < 0 || y0 + y < 0 || x0 + x >= W || y0 + y >= H) continue;
      const i = (y * p.width + x) * 4, o = ((y0 + y) * W + x0 + x) * 4, a = p.data[i + 3] / 255;
      for (let k = 0; k < 3; k++) data[o + k] = Math.round(data[o + k] * (1 - a) + p.data[i + k] * a);
    }
  });
  return encodePng({ width: W, height: H, data });
}
