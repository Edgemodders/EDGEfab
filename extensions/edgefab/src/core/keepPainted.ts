// Keep as Painted (GM8d): what was clicked on a part keeps its painted look, and is given back again. keepSpot.ts finds
// it; it is kept with what was found on the part (paintedOn.ts), so matching the part again keeps it, and goes on as the
// part's drawings do, so Add to Project, the Library and the Shadow Box carry it.

import * as fs from "node:fs";
import { decalSide } from "./decal";
import { redrawn, type Redrawn } from "./decalSwap";
import { placesOf, straight } from "./drawnSpots";
import { pixelAt, pixelAtUv, pixelOn, spotSizes, type SpotSize, type SpotSizes } from "./keepSpot";
import { partPicture } from "./matchBuild";
import { maskFile, paintedOn, PaintedOnError, readPaintedOn, writePaintedOn, type PaintedKeep } from "./paintedOn";
import { maskId, type Where } from "./paintSort";
import { describeParts, isLocked, lockedWords, readPartMaterials } from "./partMaterials";
import { decode, encodePng, type Pixels } from "./pixels";
import { itemOf, partOf, readShape } from "./weather";

export interface KeepRequest {
  item: string;
  part: string;
  /** The place on the part: a point on the model (metres, as the prop's own GLB has it), or a side and how far across and up it, or a place in its picture (a kept one's own `at`). */
  at: [number, number, number] | { side: string; spot: [number, number] } | { uv: [number, number] };
  /** Which size, 1 the smallest; the one most likely meant when left out. */
  size?: number;
  /** One kept before, by its id, that this takes the place of: Bigger and Smaller. */
  instead?: string;
  /** Before the view is written over the last one, which an open 3D tab may hold. */
  beforeView?: () => Promise<void>;
}

export interface KeepResult extends Redrawn {
  part: string;
  material: string;
  kept: PaintedKeep;
  /** How many sizes there are to choose from. */
  sizes: number;
}

/** The last thing clicked, in all its sizes: Bigger and Smaller come right after, and reading a picture takes a second. */
let last: { key: string; found: SpotSizes } | undefined;

const open = (file: string): Pixels => decode(fs.readFileSync(file), /\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png");

/** Whether two sizes of one thing look different: a side off by a centimetre or more as told, or a tenth more surface. */
const cm = (m: number) => Math.round(m * 100);
const looksOther = (a: SpotSize, b: SpotSize) => cm(a.width) !== cm(b.width) || cm(a.height) !== cm(b.height) || Math.abs(a.area - b.area) > 0.1 * Math.max(a.area, b.area);

/** Keeps what is at a place on a part as it is painted. */
export async function keepAsPainted(req: KeepRequest): Promise<KeepResult> {
  const { raw, prepared } = itemOf(req.item);
  const { name, material } = partOf(prepared, req.part);
  if (isLocked(readPartMaterials(raw), material)) throw new PaintedOnError(lockedWords(name));
  const file = partPicture(raw, material);
  if (!file) throw new PaintedOnError(`${name} is a plain color, with no picture, so nothing is painted on it.`);
  const key = [raw, material, fs.statSync(file).mtimeMs, fs.statSync(prepared.glb).mtimeMs, JSON.stringify(req.at)].join("|");
  if (last?.key !== key) {
    const look = (await describeParts(req.item, { used: true })).find((l) => l.material === material);
    const where: Where | undefined = look?.where?.();
    if (!where) throw new PaintedOnError(`${name} has no picture laid over it, so nothing is painted on it.`);
    // Sorted first, when it never was: what is kept goes into the same record.
    paintedOn(raw, material, look?.used, look?.share, look?.where);
    const most = 0.05 * Math.max(look!.size.width, look!.size.height, look!.size.depth, 0.1);
    const pixel = Array.isArray(req.at) ? pixelAt(where, req.at, most) : "uv" in req.at ? pixelAtUv(where, req.at.uv) : pixelOn(where, decalSide(req.at.side), req.at.spot);
    if (pixel < 0) throw new PaintedOnError(!("side" in req.at) ? `That place isn't on ${name}.` : `${name} isn't there from that side at that spot: try another spot or side.`);
    const found = spotSizes(open(file), where, pixel);
    if (!found) throw new PaintedOnError(`Nothing on ${name} stands out there.`);
    last = { key, found };
  }
  const { found } = last;
  const n = Math.min(found.sizes.length, Math.max(1, Math.round(req.size ?? found.best + 1)));
  const one = found.sizes[n - 1], id = maskId(one.mask);
  const painted = readPaintedOn(raw, material)!;
  fs.writeFileSync(maskFile(raw, id), one.mask);
  const bigger = found.sizes.findIndex((s, i) => i >= n && looksOther(s, one)) + 1;
  let smaller = n - 1;
  while (smaller && !looksOther(found.sizes[smaller - 1], one)) smaller--;
  const kept: PaintedKeep = { id, size: n, width: one.width, height: one.height, at: found.uv, ...(bigger ? { bigger } : {}), ...(smaller ? { smaller } : {}) };
  painted.kept = [...(painted.kept ?? []).filter((k) => k.id !== req.instead && k.id !== id), kept];
  // A drawing there that one of the game's decals took the place of is itself again.
  const mine = decode(one.mask, "image/png");
  painted.swaps = painted.swaps?.filter((s) => !fs.existsSync(maskFile(raw, s.spot)) || covered(decode(fs.readFileSync(maskFile(raw, s.spot)), "image/png"), mine) < 0.5);
  if (!painted.swaps?.length) delete painted.swaps;
  writePaintedOn(raw, material, painted);
  return { part: name, material, kept, sizes: found.sizes.length, ...(await redrawn(req.item, material, painted, req.beforeView)) };
}

/** How much of `a` lies in `b`, 0 to 1. */
function covered(a: Pixels, b: Pixels): number {
  if (a.width !== b.width || a.height !== b.height) return 0;
  let of = 0, on = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] > 40) { of++; if (b.data[i] > 40) on++; }
  return of ? on / of : 0;
}

/** Gives a kept place back to the part's game material: by its id, or all of them. */
export async function unkeep(req: { item: string; part: string; id?: string; beforeView?: () => Promise<void> }): Promise<Redrawn & { part: string; material: string; gone: number }> {
  const { raw, prepared } = itemOf(req.item);
  const { name, material } = partOf(prepared, req.part);
  if (isLocked(readPartMaterials(raw), material)) throw new PaintedOnError(lockedWords(name));
  const painted = readPaintedOn(raw, material), had = painted?.kept ?? [];
  const gone = had.filter((k) => !req.id || k.id === req.id).length;
  if (!painted || !gone) throw new PaintedOnError(`Nothing${req.id ? " like that" : ""} is kept as painted on ${name}.`);
  painted.kept = had.filter((k) => req.id && k.id !== req.id);
  if (!painted.kept.length) delete painted.kept;
  writePaintedOn(raw, material, painted);
  return { part: name, material, gone, ...(await redrawn(req.item, material, painted, req.beforeView)) };
}

/** What is kept, as it is seen straight on, for an assistant to look at: a PNG. Undefined when it can't be. */
export async function keptPicture(item: string, part: string, id: string): Promise<Buffer | undefined> {
  const { raw, prepared } = itemOf(item);
  const { material } = partOf(prepared, part);
  const file = partPicture(raw, material);
  if (!file || !fs.existsSync(maskFile(raw, id))) return undefined;
  const model = await readShape(prepared.glb, material), mask = decode(fs.readFileSync(maskFile(raw, id)), "image/png");
  const place = placesOf(model, mask)[0];
  return place && encodePng(straight(model, place, open(file), mask, 384));
}
