// Match Materials (GM6, docs/plan.md "GM6 Match Materials, the demo"): every part of a made prop given a game material
// matched to its own painted picture, one part after another, so it can be watched. Tripo's flat textures become the
// game's layered surfaces, with new colors where the game has none close (EDGEmat's Match a picture, matchBuild.ts).
//
// Parts that are pictures (a screen, labels, goods behind glass) keep Tripo's texture, since a game surface would wipe
// the picture out; naming a part matches it all the same. Each choice is kept on the Desk as it is made, so a pass
// stopped half way keeps what it did, and undoMatch puts back what the parts had before it.

import * as fs from "node:fs";
import * as path from "node:path";
import { bridgeOver, renderMaterials, type BridgeCall, type RenderedMaterial } from "@edgemodders/edgemat-core";
import { onDisk } from "./addToProject";
import { buildBench } from "./boxPreview";
import { benchNormal, buildMatch, canMatch, choiceMask, choiceOf, inMainSurface, kindsFor, NeedsMatch, partPicture } from "./matchBuild";
import { keepDrawn, withDrawing } from "./drawings";
import { readPictures } from "./picture";
import {
  applyPartMaterials, describeParts, isLocked, wornMaterials, paintParts, partMaterialsDir, partMaterialsView, plainChoice, readPartMaterials, writePartMaterials,
  PartMaterialError, type MatchChoice, type PartLook, type PartMaterials,
} from "./partMaterials";
import { drawnNow, paintedOn, regionsOf, thingsOn, type PaintedOn } from "./paintedOn";
import { isWear, maskId } from "./paintSort";
import { decode, resize } from "./pixels";
import { ensureLibrary } from "./vehicle";
import { itemOf, partOf } from "./weather";

/**
 * How varied a part's painting is before it counts as a picture (PartLook.variation). Measured 2026-12-22 on the one
 * prop in parts there was, the vending machine: its plain panels 0.22 to 0.26, its cans behind glass, screen and
 * keypad 0.43 to 0.51.
 */
export const PictureVariation = 0.35;
/** The share of a part that glows before it keeps its texture: EDGEmat's layered materials don't glow. */
export const LitShare = 0.01;

/**
 * How varied a part's main surface may be by itself for a part over PictureVariation to be matched all the same: rust or
 * lettering makes a plain panel varied, and goes back on it. Measured 2026-12-25: panels 0.23, a building's plaster walls
 * 0.34, a keypad 0.43 (cans behind glass 0.33, which light up and are kept for that).
 */
export const SurfaceVariation = 0.36;
/** The least of a varied part its main surface may be, for the wear on it to be wear. */
const LeastSurface = 0.4;

export type MatchState = "waiting" | "working" | "done" | "kept" | "failed" | "stopped";

/** One part in the pass, as it stands now. */
export interface MatchRow {
  part: string;
  material: string;
  state: MatchState;
  /** What is happening to it, while it is worked on. */
  step?: string;
  /** Why it was kept or failed. */
  why?: string;
  /** Kept because it has a game material already, or because the modder locked it. */
  keeps?: "material" | "lock";
  /** Its painted color, and its share of the model's surface. */
  color: string;
  share?: number;
  choice?: MatchChoice;
  /** The choice in plain words. */
  made?: string;
  seconds?: number;
  /** The painted picture beside what was built, a PNG in EDGEmat's cache. */
  compare?: string;
  /** What is painted on it, once looked at (GM8). */
  painted?: PaintedOn;
}

export interface MatchPassRequest {
  /** The Desk item's folder. */
  item: string;
  call: BridgeCall;
  /** Only these parts, by name or material, pictures and earlier choices too; left out, every part that suits. Never a locked one. */
  parts?: string[];
  /** Parts that have a game material already are matched again too, those chosen by hand as well; off, they keep it. */
  replaceAll?: boolean;
  /** Words every surface must fit, such as "metal painted"; left out, each part's own (kindsFor). */
  words?: string;
  /** Words for single parts, by name or material, over `words`: what an assistant that has seen them would say. */
  partWords?: Record<string, string>;
  /** Surfaces to try for a region that comes out far from the picture, 1 to 4. Default 2. */
  tries?: number;
  by?: string;
  signal?: AbortSignal;
  log?: (line: string) => void;
  /** A row changed; `rows` are all of them. */
  onRow?: (row: MatchRow, rows: MatchRow[]) => void;
  /** A part's material, drawn: to put on it in a 3D view while the rest go on. */
  onDrawn?: (material: string, drawn: RenderedMaterial) => void | Promise<void>;
  /** Before the view is written over the last one, which an open 3D tab may hold. */
  beforeView?: () => Promise<void>;
}

export interface MatchPassResult {
  rows: MatchRow[];
  /** The model with its game materials, when any part has one. */
  view?: string;
  stopped: boolean;
  notes: string[];
}

const beforeFile = (raw: string) => path.join(raw, "before_match.json");
export const canUndoMatch = (raw: string) => fs.existsSync(beforeFile(raw));

/** How much of a part's glow map is lit where the part uses it, 0 to 1. */
function litShare(file: string, used?: Buffer): number {
  const size = 256;
  const p = resize(decode(fs.readFileSync(file), /\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png"), size, size);
  const mask = used ? resize(decode(used, "image/png"), size, size) : undefined;
  let lit = 0, all = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    if (mask && mask.data[i] < 128) continue;
    all++;
    if (Math.max(p.data[i], p.data[i + 1], p.data[i + 2]) > 40) lit++;
  }
  return all ? lit / all : 0;
}

/** Why a part keeps what it has unless it is named; undefined when it should be matched. */
export function whyKept(look: Pick<PartLook, "variation" | "chosen">, lit: number, hasPicture: boolean, replaceAll = false, painted?: () => PaintedOn | undefined): string | undefined {
  if (look.chosen && !replaceAll) return `it has a game material already (${plainChoice(look.chosen)})`;
  if (!hasPicture) return "it's a plain color, with no picture to match";
  // One given a game material before, a screen or a light too, is matched again: the modder didn't mind there.
  if (look.chosen) return undefined;
  if (lit > LitShare) return "part of it glows, and a matched material wouldn't";
  if (look.variation > PictureVariation && !plainUnder(painted?.())) return "it's a picture (a screen, labels or goods), which a game surface would wipe out";
  return undefined;
}

/** Whether a varied part is one plain surface with wear, drawings or plain dark pieces on it, which go back on. */
function plainUnder(p: PaintedOn | undefined): boolean {
  const on = thingsOn(p);
  // Where no surface is two fifths of the part, its "rust" is a color of the picture: a rack of magazines, not a rusty wall.
  const share = (is: (t: PaintedOn["things"][number], i: number) => boolean) => p!.things.filter(is).reduce((q, t) => q + t.share, 0);
  if (p && share((t, i) => !i || t.kind === "base") < LeastSurface && share((t) => isWear(t.kind)) > 0.1) return false;
  return !!p && !p.busy && on.length > 0 && on.every((t) => t.kind !== "paint" || t.solid) && p.baseVariation <= SurfaceVariation;
}

export async function matchMaterials(req: MatchPassRequest): Promise<MatchPassResult> {
  if (!canMatch()) throw new PartMaterialError(NeedsMatch);
  const log = req.log ?? (() => undefined);
  const { name, raw, prepared } = itemOf(req.item);
  if (!prepared.view || !fs.existsSync(prepared.view)) throw new PartMaterialError(`${name} has no 3D view to draw on: make it again.`);
  const named = req.parts?.length ? new Set(req.parts.map((p) => partOf(prepared, p).material)) : undefined;
  const notes: string[] = [];

  log("Looking at the parts");
  const looks = await describeParts(req.item, { used: true });
  const rows: MatchRow[] = looks.map((l) => {
    const base = { part: l.name, material: l.material, color: l.color, share: l.share };
    const hasPicture = !!partPicture(raw, l.material);
    if (l.locked && (!named || named.has(l.material))) return { ...base, state: "kept", why: "it's locked", keeps: "lock" };
    if (named) return named.has(l.material) ? { ...base, state: hasPicture ? "waiting" : "failed", ...(hasPicture ? {} : { why: whyKept(l, 0, false) }) } : { ...base, state: "kept", why: "not asked for" };
    const glow = prepared.glow.find((g) => g.material === l.material);
    const lit = glow ? (glow.texture && fs.existsSync(glow.texture) ? litShare(glow.texture, l.used) : 1) : 0;
    const why = whyKept(l, lit, hasPicture, req.replaceAll, () => paintedOn(raw, l.material, l.used, l.share, l.where));
    return why ? { ...base, state: "kept", why, ...(l.chosen && !req.replaceAll ? { keeps: "material" as const } : {}) } : { ...base, state: "waiting" };
  });
  const tell = (row: MatchRow, change: Partial<MatchRow>) => {
    Object.assign(row, change);
    req.onRow?.(row, rows);
  };
  for (const r of rows) req.onRow?.(r, rows);
  // The largest first: the change most seen comes first.
  const todo = rows.filter((r) => r.state === "waiting").sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
  if (!todo.length) return { rows, stopped: false, notes, ...(fs.existsSync(partMaterialsView(raw)) ? { view: partMaterialsView(raw) } : {}) };

  // What the prop was asked for as: its name, its picture's words, Tripo's prompt.
  const perPart = new Map(Object.entries(req.partWords ?? {}).map(([p, w]) => [partOf(prepared, p).material, w]));
  const asked = [name, ...(readPictures(raw)?.takes ?? []).map((t) => t.words)];
  try {
    const asset = JSON.parse(fs.readFileSync(path.join(req.item, "asset.json"), "utf8")) as { name?: string; from?: { tripo?: { prompt?: string } } };
    asked.push(asset.name ?? "", asset.from?.tripo?.prompt ?? "");
  } catch {
    // its name will do
  }

  const before = readPartMaterials(raw);
  const stopped = () => !!req.signal?.aborted;
  const bridge = bridgeOver(req.call);
  const got = await ensureLibrary(bridge, log);
  if (!got.lib) throw new PartMaterialError(`EDGEmat's library of the game's surfaces couldn't be read (${got.error ?? "not built"}).`);
  const lib = got.lib;
  log("Setting the model up");
  const bench = await buildBench({ item: req.item, call: req.call });
  const made: Record<string, RenderedMaterial> = {};
  const draw = async (materials: string[]) => {
    const work = path.join(bench.project.dir, "_render");
    try {
      const r = await renderMaterials(bridge, lib, work, { mesh: onDisk(bench.project.archive, bench.mesh), materials });
      for (const [k, v] of Object.entries(r)) made[prepared.materials.find((m) => m.toLowerCase() === k.toLowerCase()) ?? k] = v;
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  };
  let changed = false;
  try {
    for (const row of todo) {
      if (stopped()) {
        tell(row, { state: "stopped" });
        continue;
      }
      const t0 = Date.now();
      const look = looks.find((l) => l.material === row.material)!;
      tell(row, { state: "working", step: "Keeping its shapes" });
      const words = perPart.get(row.material) ?? (req.words?.trim() || kindsFor(row.part, asked));
      try {
        const normal = await benchNormal({ raw, archive: bench.project.archive, mesh: bench.mesh, material: row.material, bridge });
        tell(row, { step: "Looking at what's painted on it" });
        // The step is seen before the picture is read.
        await new Promise((r) => setImmediate(r));
        const painted = paintedOn(raw, row.material, look.used, look.share, look.where);
        const regions = regionsOf(raw, painted, words), drawn = drawnNow(raw, painted);
        tell(row, { step: "Looking at its colors", painted });
        const ask = {
          raw, archive: bench.project.archive, mesh: bench.mesh, material: row.material, bridge, lib, normal, regions,
          words, roughness: look.roughness, metal: look.metal, used: look.used, tries: req.tries ?? 2,
          progress: (step: string) => step !== "Done" && tell(row, { step }),
        };
        let built = await buildMatch(ask), choice = choiceOf(built, words, regions);
        const masks = (regions ?? []).map((r) => r.mask);
        if (masks.length) fs.mkdirSync(path.dirname(choiceMask(raw, "x")), { recursive: true });
        for (const m of masks) fs.writeFileSync(choiceMask(raw, maskId(m)), m);
        const same = inMainSurface(choice, built, regions);
        if (same) {
          built = await buildMatch({ ...ask, choice: same });
          choice = { ...same, difference: built.difference?.overall ?? same.difference };
        }
        tell(row, { step: "Drawing it" });
        await draw([row.material]);
        // Kept as soon as it is made, with the picture of what the part uses, so it builds the same again.
        if (!changed) {
          fs.writeFileSync(beforeFile(raw), JSON.stringify(before, null, 2));
          changed = true;
        }
        Object.assign(choice, keepDrawn(raw, drawn));
        const now = readPartMaterials(raw);
        now.parts[row.material] = { ...choice, set: new Date().toISOString(), by: req.by ?? "You" };
        writePartMaterials(raw, now);
        if (look.used) {
          fs.mkdirSync(path.join(partMaterialsDir(raw), "used"), { recursive: true });
          fs.writeFileSync(path.join(partMaterialsDir(raw), "used", `${row.material}.png`), look.used);
        }
        if (made[row.material]) made[row.material] = withDrawing(raw, row.material, made[row.material]);
        for (const n of built.notes) log(`  ${row.part}: ${n}`);
        if (made[row.material]) await req.onDrawn?.(row.material, made[row.material]);
        tell(row, { state: "done", step: undefined, choice, made: plainChoice(choice), compare: built.compare, seconds: Math.round((Date.now() - t0) / 100) / 10 });
      } catch (e) {
        tell(row, { state: "failed", step: undefined, why: e instanceof Error ? e.message : String(e), seconds: Math.round((Date.now() - t0) / 100) / 10 });
      }
    }
    // The view: what was matched, and the parts that already had a game material.
    const all = Object.keys(readPartMaterials(raw).parts);
    // As they were last drawn, when the view still has them; drawn now otherwise.
    if (changed) for (const [m, worn] of Object.entries(await wornMaterials(raw))) if (!made[m] && before.parts[m]) made[m] = worn;
    const others = all.filter((m) => !made[m] && prepared.materials.includes(m));
    if (changed && others.length) {
      log("Drawing the parts that had a game material already");
      const put = await applyPartMaterials({ raw, archive: bench.project.archive, mesh: bench.mesh, materials: prepared.materials, partName: (m) => rows.find((r) => r.material === m)?.part ?? m, call: req.call, only: others });
      notes.push(...put.notes);
      await draw(others);
      for (const m of others) if (made[m]) made[m] = withDrawing(raw, m, made[m]);
      for (const m of others) if (made[m]) await req.onDrawn?.(m, made[m]);
    }
    if (changed) {
      await req.beforeView?.();
      const painted = await paintParts({ raw, view: prepared.view, made, names: all });
      notes.push(...painted.notes);
    }
    return { rows, stopped: stopped(), notes, ...(all.length ? { view: partMaterialsView(raw) } : {}) };
  } finally {
    bench.done();
  }
}

/**
 * Puts back what each part wore before the last pass; false when there was none. `draw`: whether the view has to be
 * drawn again (showPartMaterials), which it hasn't when the parts left wear what they wore in it. A locked part keeps
 * what it wears now.
 */
export async function undoMatch(item: string): Promise<false | { draw: boolean }> {
  const { raw, prepared } = itemOf(item);
  const file = beforeFile(raw);
  if (!fs.existsSync(file)) return false;
  const was = JSON.parse(fs.readFileSync(file, "utf8")) as PartMaterials;
  const record = readPartMaterials(raw);
  const now = record.parts;
  delete was.locked;
  if (record.locked) was.locked = record.locked;
  for (const m of Object.keys({ ...now, ...was.parts })) {
    if (!isLocked(record, m)) continue;
    if (now[m]) was.parts[m] = now[m];
    else delete was.parts[m];
  }
  const worn = await wornMaterials(raw);
  writePartMaterials(raw, was);
  fs.rmSync(file, { force: true });
  const left = Object.keys(was.parts);
  if (!left.length) return { draw: false };
  if (!prepared.view || !left.every((m) => worn[m] && JSON.stringify(now[m]) === JSON.stringify(was.parts[m]))) return { draw: true };
  await paintParts({ raw, view: prepared.view, made: worn, names: left });
  return { draw: false };
}
