// FVa, vehicle appearances, stage 2 (plan.md, "FVa in stages"): Change a look. A car on the Desk (FVa1's
// <name>.vehicle.asset) gets looks of the modder's own, each made from one of the game's and kept beside them in
// vehicle.json: a part showing another of its mesh's appearances, a part turned off, the stickers, stripes or
// decals on a part turned off or on (its chunk mask, as the game hides submeshes per look), the paint like another
// look's, and the paint itself changed by EDGEmat's core (a layer's color or surface on the layered setup the
// parts wear, edited for this look only). The game's looks and files stay as they are: FVa3 writes a look into a
// project.
//
// Read on the Quadra Type-66 (game 2.5, 2026-12-13): each look's body paint is its own .mlsetup on
// vehicle_destr_blendshape.mt (urban_ext01.mlsetup, rogue_ext01.mlsetup, special_ext_01.mlsetup), all through one
// mask set (type66__ext01.mlmask); stickers, stripes (stripes_black, stripes_gold) and decals are their own
// materials on their own submeshes (vehicle_mesh_decal.mt). So a sticker is turned off by its submeshes' bits.

import * as fs from "node:fs";
import * as path from "node:path";
import {
  applyLayerEdit, bridgeOver, meshMaterials, openSetup, parseSetup, patchFromWords, setupToJson, withSetup,
  type BridgeCall, type LayerWords, type Library, type Setup,
} from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { slug } from "./config";
import { describeCarWeathering } from "./carWeather";
import { describeCarDecals } from "./carDecal";
import {
  ensureLibrary, findLook, plainLook, readVehicleItem, vehicleFile, vehicleMeshInfo, vehicleRaw, VehicleError, weatheredMasks,
  type PaintEdit, type VehicleLook, type VehiclePart, type VehicleRecord,
} from "./vehicle";

const writeItem = (folder: string, v: VehicleRecord) => fs.writeFileSync(vehicleFile(vehicleRaw(folder)), JSON.stringify(v, null, 2));
const looksDir = (folder: string, look: VehicleLook) => path.join(vehicleRaw(folder), "looks", look.appLook);

/** The look by its name, or a plain error naming the car's looks. */
function lookOf(v: VehicleRecord, words: string): VehicleLook {
  const l = findLook(v, words) ?? v.looks.find((x) => x.made && x.made.title.toLowerCase() === words.toLowerCase().trim());
  if (!l) throw new VehicleError(`${v.title} has no look ${words}. Its looks: ${v.looks.map(plainLook).join(", ")}.`);
  return l;
}

/** The modder's own look, or a plain error: the game's looks are changed through a new look made from them. */
function ownLook(v: VehicleRecord, words: string): VehicleLook {
  const l = lookOf(v, words);
  if (!l.made) throw new VehicleError(`${plainLook(l)} is one of the game's looks, which stay as they are. Make a new look from it first (New Look from This One), then change that.`);
  return l;
}

/** A part of a look by its plain name ("front left door"), its component (door_fl_a) or its mesh's file name. */
export function findPart(look: VehicleLook, words: string): VehiclePart | undefined {
  const w = words.toLowerCase().trim();
  const flat = (s: string) => s.toLowerCase().replace(/[\s_\-]+/g, "");
  return (
    look.parts.find((p) => p.name.toLowerCase() === w) ??
    look.parts.find((p) => p.component.toLowerCase() === w) ??
    look.parts.find((p) => flat(p.name) === flat(w)) ??
    look.parts.find((p) => path.win32.basename(p.mesh, ".mesh").toLowerCase() === w)
  );
}

function partOf(look: VehicleLook, words: string): VehiclePart {
  const p = findPart(look, words);
  if (!p) throw new VehicleError(`${plainLook(look)} has no part ${words}. Its parts: ${look.parts.map((x) => x.name).join(", ")}.`);
  return p;
}

// ---- a new look --------------------------------------------------------------------------------------------------

export interface NewLookRequest {
  folder: string;
  /** The look it starts as: one of the game's, or another of the modder's. */
  from: string;
  /** Its name in plain words ("Night Rider"). */
  title: string;
}

/**
 * New Look from This One: a copy of a look under the modder's own name, kept beside the game's. Its name in the
 * .ent is the car's prefix and the name's words (quadra_type66__basic_night_rider), as the game names its own; its
 * name in the .app the words alone. A look made from another of the modder's keeps that one's paint.
 */
export function newLook(req: NewLookRequest): VehicleLook {
  const v = readVehicleItem(req.folder);
  const from = lookOf(v, req.from);
  const title = req.title.trim();
  if (!title) throw new VehicleError("Give the new look a name, such as Night Rider.");
  const appLook = slug(title, "look").toLowerCase();
  const prefix = from.name.endsWith(from.appLook) ? from.name.slice(0, from.name.length - from.appLook.length) : `${from.name}_`;
  const name = `${prefix}${appLook}`;
  const taken = v.looks.find((l) => l.name === name || l.appLook === appLook || plainLook(l).toLowerCase() === title.toLowerCase());
  if (taken) throw new VehicleError(`${v.title} has a look called ${plainLook(taken)} already: pick another name.`);
  const look: VehicleLook = {
    name,
    app: from.app,
    appLook,
    parts: JSON.parse(JSON.stringify(from.parts)),
    made: { from: from.made ? from.made.from : from.name, title, date: new Date().toISOString() },
  };
  if (from.paints?.length) {
    const dir = looksDir(req.folder, look);
    fs.mkdirSync(dir, { recursive: true });
    look.paints = from.paints.map((p) => {
      const file = `looks/${appLook}/${path.win32.basename(p.file)}`;
      fs.copyFileSync(onDisk(vehicleRaw(req.folder), p.file), path.join(vehicleRaw(req.folder), file));
      return { ...JSON.parse(JSON.stringify(p)), file };
    });
  }
  if (from.weathering?.length) {
    // Its masks too, in the new look's folder.
    const was = path.join(vehicleRaw(req.folder), "looks", from.appLook, "weathering");
    if (fs.existsSync(was)) fs.cpSync(was, path.join(looksDir(req.folder, look), "weathering"), { recursive: true });
    look.weathering = from.weathering.map((w) => ({
      ...JSON.parse(JSON.stringify(w)),
      layers: w.layers.map((l) => ({ ...l, file: l.file.replace(`looks/${from.appLook}/`, `looks/${appLook}/`) })),
    }));
  }
  if (from.decals?.length) {
    const was = path.join(vehicleRaw(req.folder), "looks", from.appLook, "decals");
    if (fs.existsSync(was)) fs.cpSync(was, path.join(looksDir(req.folder, look), "decals"), { recursive: true });
    const moved = (f: string) => f.replace(`looks/${from.appLook}/`, `looks/${appLook}/`);
    look.decals = from.decals.map((d) => ({ ...d, patch: moved(d.patch), ...(d.picture ? { picture: moved(d.picture) } : {}) }));
  }
  v.looks.push(look);
  writeItem(req.folder, v);
  return look;
}

/** Delete one of the modder's looks (the game's can't be). Its files go with it. */
export function deleteLook(folder: string, words: string): { deleted: string; shown: string } {
  const v = readVehicleItem(folder);
  const look = ownLook(v, words);
  v.looks = v.looks.filter((l) => l !== look);
  if (v.shown === look.name) v.shown = look.made!.from;
  writeItem(folder, v);
  fs.rmSync(looksDir(folder, look), { recursive: true, force: true });
  return { deleted: plainLook(look), shown: v.shown };
}

// ---- what a part shows -------------------------------------------------------------------------------------------

/** Kinds of piece on a part, by their material's name: what the modder turns off and on. */
export function pieceKind(material: string): string {
  const m = material.toLowerCase();
  if (/sticker|barcode/.test(m)) return "stickers";
  if (/stripe/.test(m)) return "stripes";
  if (/decal/.test(m)) return "decals";
  if (/branding|logo/.test(m)) return "branding";
  if (/plate/.test(m)) return "license plate";
  return material;
}

/** The pieces a part can turn off: kinds that sit on some of its submeshes, not the whole part. */
const Optional = /sticker|barcode|stripe|decal|branding|logo|plate/i;

export interface PartPieces {
  part: string;
  appearances: string[];
  appearance: string;
  /** Each kind of piece, its materials, and whether it shows in this look. */
  pieces: { kind: string; materials: string[]; on: boolean; optional: boolean }[];
}

const AllBits = (1n << 64n) - 1n;
const maskOf = (p: VehiclePart) => (p.chunkMask === undefined ? AllBits : BigInt(p.chunkMask));

/** A part's appearances and pieces in a look, read from its mesh (kept beside the view, or the game's). */
export async function partPieces(call: BridgeCall, folder: string, lookName: string, partName: string): Promise<PartPieces> {
  const v = readVehicleItem(folder);
  const look = lookOf(v, lookName);
  const part = partOf(look, partName);
  const info = await vehicleMeshInfo(call, folder, part.mesh);
  const chunks = info.appearances.get(part.appearance) ?? info.appearances.get("default") ?? [];
  const mask = maskOf(part);
  const kinds = new Map<string, { materials: Set<string>; on: boolean }>();
  chunks.forEach((m, n) => {
    const k = pieceKind(m);
    const e = kinds.get(k) ?? { materials: new Set<string>(), on: false };
    e.materials.add(m);
    if ((mask >> BigInt(n)) & 1n) e.on = true;
    kinds.set(k, e);
  });
  return {
    part: part.name,
    appearances: [...info.appearances.keys()],
    appearance: part.appearance,
    pieces: [...kinds].map(([kind, e]) => ({ kind, materials: [...e.materials], on: e.on, optional: [...e.materials].some((m) => Optional.test(m)) })),
  };
}

/** Slots most of the car sits on: parts there don't follow one another (the body, engine, interior and windscreen). */
const SharedSlot = /\/(base|root|none)$/i;

/**
 * The parts that hang on a part, all the way down: those bound to it, and those on its own slot (the hood's
 * deathrace piece sits on vehicle_slots/hood_a, as the hood does; a door's mirror on the door's slot).
 */
export function hangingOn(look: VehicleLook, part: VehiclePart): VehiclePart[] {
  const out: VehiclePart[] = [];
  const seen = new Set<string>([part.component]);
  const walk = (p: VehiclePart) => {
    for (const q of look.parts) {
      if (seen.has(q.component) || !q.bind) continue;
      const onIt = q.bind === p.component || q.bind.startsWith(`${p.component}/`);
      const sameSlot = !!p.bind && q.bind === p.bind && p.bind.includes("/") && !SharedSlot.test(p.bind);
      if (!onIt && !sameSlot) continue;
      seen.add(q.component);
      out.push(q);
      walk(q);
    }
  };
  walk(part);
  return out;
}

/** A part that is itself a sticker, stripe or decal (the Type-66's door number stickers), by its mesh's name. */
const pieceOfPart = (p: VehiclePart): string | undefined => {
  const m = path.win32.basename(p.mesh, ".mesh");
  return Optional.test(m) && !/plate/i.test(m) ? pieceKind(m) : undefined;
};

export interface CarPieces {
  /** Each kind of piece that can turn off, the parts that have it, and whether it shows on any of them. */
  pieces: { kind: string; materials: string[]; parts: string[]; on: boolean }[];
}

/** The stickers, stripes, decals and such on every part of a look that shows: what "the whole car" turns off. */
export async function lookPieces(call: BridgeCall, folder: string, lookName: string): Promise<CarPieces> {
  const v = readVehicleItem(folder);
  const look = lookOf(v, lookName);
  const kinds = new Map<string, { materials: Set<string>; parts: Set<string>; on: boolean }>();
  for (const part of look.parts.filter((p) => !p.off)) {
    let info;
    try {
      info = await vehicleMeshInfo(call, folder, part.mesh);
    } catch {
      continue;
    }
    const chunks = info.appearances.get(part.appearance) ?? info.appearances.get("default") ?? [];
    const mask = maskOf(part);
    chunks.forEach((m, n) => {
      if (!Optional.test(m)) return;
      const k = pieceKind(m);
      const e = kinds.get(k) ?? { materials: new Set<string>(), parts: new Set<string>(), on: false };
      e.materials.add(m);
      e.parts.add(part.name);
      if ((mask >> BigInt(n)) & 1n) e.on = true;
      kinds.set(k, e);
    });
  }
  for (const part of look.parts) {
    const k = pieceOfPart(part);
    if (!k) continue;
    const e = kinds.get(k) ?? { materials: new Set<string>(), parts: new Set<string>(), on: false };
    e.parts.add(part.name);
    if (!part.off) e.on = true;
    kinds.set(k, e);
  }
  return { pieces: [...kinds].map(([kind, e]) => ({ kind, materials: [...e.materials], parts: [...e.parts], on: e.on })) };
}

export type LookChange =
  /** A part shows another of its mesh's appearances. */
  | { what: "appearance"; part: string; appearance: string }
  /** A part turned off or on in this look. */
  | { what: "part"; part: string; on: boolean }
  /** A kind of piece (stickers, stripes, decals, or a material's name) turned off or on, on one part or, with no part
   *  (or "car"), on every part that has it. */
  | { what: "pieces"; part?: string; pieces: string; on: boolean }
  /** Every part shows what it shows in another look (its paint, stripes and stickers' sheet): the game's paint jobs. */
  | { what: "like"; look: string }
  /** Back as the look it was made from, paint and all. */
  | { what: "reset" };

export interface ChangeResult {
  look: string;
  /** What changed, in plain words. */
  changed: string[];
  notes: string[];
}

/** One change to one of the modder's looks. Draw it again after (showLook) to see it. */
export async function changeLook(folder: string, lookName: string, change: LookChange, call?: BridgeCall): Promise<ChangeResult> {
  const v = readVehicleItem(folder);
  const look = ownLook(v, lookName);
  const changed: string[] = [];
  const notes: string[] = [];
  if (change.what === "appearance") {
    const part = partOf(look, change.part);
    if (!call) throw new VehicleError("Changing a part's appearance reads its mesh: it needs REDbridge.");
    const info = await vehicleMeshInfo(call, folder, part.mesh);
    const want = [...info.appearances.keys()].find((a) => a.toLowerCase() === change.appearance.toLowerCase().trim());
    if (!want) throw new VehicleError(`${part.name}'s mesh has no appearance ${change.appearance}. Its appearances: ${[...info.appearances.keys()].join(", ")}.`);
    if (want === part.appearance) notes.push(`${part.name} shows ${want} already.`);
    else {
      // The same mesh on other parts (the four doors share one) follows, so the car stays one color.
      const same = look.parts.filter((p) => p.mesh === part.mesh && p.appearance === part.appearance);
      for (const p of same) p.appearance = want;
      changed.push(`${same.map((p) => p.name).join(", ")}: ${want}`);
    }
  } else if (change.what === "part") {
    const part = partOf(look, change.part);
    if (!!part.off === !change.on) notes.push(`${part.name} is ${change.on ? "on" : "off"} already.`);
    else {
      // What hangs on it follows: the deathrace piece on the hood's slot, the number sticker on a door.
      const with_ = hangingOn(look, part).filter((p) => !!p.off === !!change.on);
      for (const p of [part, ...with_]) {
        if (change.on) delete p.off;
        else p.off = true;
      }
      changed.push(`${part.name} ${change.on ? "on" : "off"}${with_.length ? `, with ${with_.map((p) => p.name).join(", ")}` : ""}`);
      if (part.bind === undefined && look.parts.every((p) => p.bind === undefined)) notes.push("This car was opened before EDGEfab recorded what hangs on what: open it again to have a part's pieces follow it.");
    }
  } else if (change.what === "pieces") {
    if (!call) throw new VehicleError("Turning pieces off reads the part's mesh: it needs REDbridge.");
    const whole = !change.part || /^(the )?(whole )?car$|^all$/i.test(change.part.trim());
    const w = change.pieces.toLowerCase().trim();
    // On the whole car a part that is itself a sticker turns off as a part (below), its submeshes left alone, so
    // turning stickers on again brings it back whole.
    const isPiece = (p: VehiclePart) => { const k = pieceOfPart(p); return !!k && (k === w || k === `${w}s`); };
    const targets = whole ? look.parts.filter((p) => !p.off && !isPiece(p)) : [partOf(look, change.part!)];
    const found = new Set<string>();
    for (const part of targets) {
      const info = await vehicleMeshInfo(call, folder, part.mesh);
      const chunks = info.appearances.get(part.appearance) ?? info.appearances.get("default") ?? [];
      chunks.forEach((m) => found.add(pieceKind(m)));
      const hit = chunks.map((m, n) => ({ m, n })).filter(({ m }) => pieceKind(m) === w || m.toLowerCase() === w || pieceKind(m) === `${w}s`);
      if (!hit.length) {
        if (!whole) throw new VehicleError(`${part.name} has no ${change.pieces} in ${part.appearance}. Its pieces: ${[...found].join(", ")}.`);
        continue;
      }
      let mask = maskOf(part);
      const before = mask;
      for (const { n } of hit) mask = change.on ? mask | (1n << BigInt(n)) : mask & ~(1n << BigInt(n));
      if (mask === before) {
        if (!whole) notes.push(`${part.name}'s ${change.pieces} are ${change.on ? "on" : "off"} already.`);
        continue;
      }
      if (mask === AllBits) delete part.chunkMask;
      else part.chunkMask = mask.toString();
      changed.push(`${part.name}: ${[...new Set(hit.map((h) => pieceKind(h.m)))].join(", ")} ${change.on ? "on" : "off"}`);
    }
    if (whole) {
      // Parts that are themselves stickers (the door number stickers, the roof's flag and barcode) go too.
      for (const p of look.parts) {
        if (!isPiece(p)) continue;
        found.add(pieceOfPart(p)!);
        if (!!p.off === !change.on) continue;
        if (change.on) delete p.off;
        else p.off = true;
        changed.push(`${p.name} ${change.on ? "on" : "off"}`);
      }
    }
    if (whole && !changed.length) {
      if (![...found].some((k) => k === w || k === `${w}s`)) throw new VehicleError(`No part of ${plainLook(look)} has ${change.pieces}. The pieces on its parts: ${[...found].filter((k) => Optional.test(k) || ["stickers", "stripes", "decals", "branding", "license plate"].includes(k)).join(", ") || "none to turn off"}.`);
      notes.push(`The car's ${change.pieces} are ${change.on ? "on" : "off"} already.`);
    }
  } else if (change.what === "like") {
    const other = lookOf(v, change.look);
    for (const p of look.parts) {
      const o = other.parts.find((x) => x.component === p.component && x.mesh === p.mesh);
      if (o && o.appearance !== p.appearance) {
        p.appearance = o.appearance;
        changed.push(`${p.name}: ${o.appearance}`);
      }
    }
    if (!changed.length) notes.push(`Every part shows what it shows in ${plainLook(other)} already.`);
    else changed.unshift(`Painted like ${plainLook(other)}`);
    if (look.paints?.length) notes.push("The paint changed by words stays on the setups it was changed on; a part that now wears another setup shows that one as the game has it.");
    if (look.weathering?.length) notes.push("The weathering stays on the paints it was laid on; a part that now wears another paint shows it unweathered (weather it again to cover it).");
  } else {
    const from = v.looks.find((l) => l.name === look.made!.from);
    if (!from) throw new VehicleError(`${plainLook(look)} was made from ${look.made!.from}, which the car no longer has.`);
    look.parts = JSON.parse(JSON.stringify(from.parts));
    delete look.paints;
    delete look.weathering;
    delete look.decals;
    fs.rmSync(looksDir(folder, look), { recursive: true, force: true });
    changed.push(`Back as ${plainLook(from)}`);
  }
  writeItem(folder, v);
  return { look: look.name, changed, notes };
}

// ---- paint -------------------------------------------------------------------------------------------------------

export interface LookPaint {
  /** The layered setup's game path. */
  setup: string;
  mask?: string;
  /** The parts that wear it in this look. */
  parts: string[];
  /** Changed in this look (by words). */
  changed: boolean;
  /** Its layers that show, biggest first: the first is the paint's main color. Weathered layers last, with the
   *  weathering's kind. */
  layers: { index: number; surface: string; color?: string; colorHex?: string; share?: number; weathering?: string }[];
}

/** The layered paints a look's parts wear (each a setup, shared by the parts that wear it), with their layers. */
export async function lookPaints(call: BridgeCall, folder: string, lookName: string, log?: (line: string) => void): Promise<LookPaint[]> {
  const v = readVehicleItem(folder);
  const look = lookOf(v, lookName);
  const bridge = bridgeOver(call);
  const { lib } = await ensureLibrary(bridge, log);
  const bySetup = new Map<string, { setup: string; mask?: string; parts: Set<string> }>();
  for (const p of look.parts.filter((x) => !x.off)) {
    let mats;
    try {
      mats = (await meshMaterials(bridge, p.mesh, p.appearance))[0]?.materials ?? [];
    } catch {
      continue;
    }
    for (const m of mats) {
      if (!m.multilayered || !m.setup) continue;
      const key = m.setup.toLowerCase();
      const e = bySetup.get(key) ?? { setup: m.setup, mask: m.mask, parts: new Set<string>() };
      e.parts.add(p.name);
      bySetup.set(key, e);
    }
  }
  const work = path.join(vehicleRaw(folder), "work", "paint");
  const out: LookPaint[] = [];
  try {
    for (const e of bySetup.values()) {
      const edit = look.paints?.find((x) => x.setup.toLowerCase() === e.setup.toLowerCase());
      let layers: LookPaint["layers"] = [];
      try {
        // The game's setup with its masks, then the look's edit in its place (as EDGEmat's editor does after an edit).
        let opened = await openSetup(bridge, lib, work, { gamePath: e.setup }, e.mask);
        // A weathered paint's shares are read through its weathered masks, and its weathered layers are marked:
        // they are never the main color (a rust layer fully on through the game's dust mask looked biggest).
        const weathered = look.weathering?.find((w) => e.mask && w.mask.toLowerCase() === e.mask.toLowerCase());
        if (weathered && opened.masks) opened = { ...opened, masks: weatheredMasks(opened.masks, weathered, vehicleRaw(folder), work) };
        if (edit) opened = withSetup(opened, parseSetup(JSON.parse(fs.readFileSync(onDisk(vehicleRaw(folder), edit.file), "utf8"))), lib, work);
        const kind = (i: number) => weathered?.layers.find((l) => l.layer === i)?.label;
        layers = opened.info.layers
          .filter((l) => l.shown)
          .sort((a, b) => (kind(a.index) ? 1 : 0) - (kind(b.index) ? 1 : 0) || (b.share ?? 0) - (a.share ?? 0))
          .map((l) => ({ index: l.index, surface: l.surface.title, color: l.color?.plain, colorHex: l.color?.hex, share: l.share, ...(kind(l.index) ? { weathering: kind(l.index) } : {}) }));
      } catch (err) {
        log?.(`${path.win32.basename(e.setup)}: ${err instanceof Error ? err.message : String(err)}`);
      }
      out.push({ setup: e.setup, mask: e.mask, parts: [...e.parts], changed: !!edit, layers });
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  // The paint on the most parts first: the body's.
  return out.sort((a, b) => b.parts.length - a.parts.length);
}

export interface PaintRequest {
  folder: string;
  look: string;
  /** Which paint: a setup's game path or file name, or a part that wears it; default the paint on the most parts (the body's). */
  paint?: string;
  /** Which layer; default the biggest that shows (the main color). */
  layer?: number;
  /** True: only the paint named changes, not its twins (the doors' special_ext_01b beside the body's special_ext_01). */
  alone?: boolean;
  /** What to change, as EDGEmat's mat_edit takes it: a color in words or #rrggbb, a surface in words, ... */
  words: LayerWords;
  call: BridgeCall;
  log?: (line: string) => void;
}

export interface PaintResult extends ChangeResult {
  setup: string;
  layer: number;
  parts: string[];
}

/**
 * The paint changed by words on one of the modder's looks: one layer of a layered setup its parts wear, through
 * EDGEmat's core (patchFromWords, applyLayerEdit: a color goes to the surface's closest color preset, as in
 * EDGEmat's mat_edit). Kept as WolvenKit JSON in the look's folder; the game's setup is only read.
 */
export async function paintLook(req: PaintRequest): Promise<PaintResult> {
  const v = readVehicleItem(req.folder);
  const look = ownLook(v, req.look);
  const paints = await lookPaints(req.call, req.folder, look.name, req.log);
  if (!paints.length) throw new VehicleError(`No part of ${plainLook(look)} wears a layered paint to change.`);
  let paint = paints[0];
  if (req.paint) {
    const w = req.paint.toLowerCase().trim();
    const part = findPart(look, req.paint);
    const bySetup = paints.find((p) => p.setup.toLowerCase() === w || path.win32.basename(p.setup, ".mlsetup").toLowerCase() === w.replace(/\.mlsetup$/, ""));
    paint =
      bySetup ??
      (part ? paints.find((p) => p.parts.includes(part.name)) : undefined) ??
      (() => {
        throw new VehicleError(`${plainLook(look)} has no paint ${req.paint}. Its paints: ${paints.map((p) => `${path.win32.basename(p.setup)} (${p.parts.slice(0, 4).join(", ")}${p.parts.length > 4 ? ", ..." : ""})`).join("; ")}.`);
      })();
  }
  const bridge = bridgeOver(req.call);
  const { lib } = await ensureLibrary(bridge, req.log);
  if (!lib) throw new VehicleError("Changing a paint needs EDGEmat's material library (the game's surfaces), which couldn't be built here.");
  const layer = req.layer ?? paint.layers.find((l) => !l.weathering)?.index ?? 0;
  const said = Object.entries(req.words).map(([k, x]) => `${k} ${x}`).join(", ");
  const first = await paintOne(req, look, paint, layer, lib, bridge);
  const changed = [`${path.win32.basename(paint.setup, ".mlsetup")}, layer ${layer}: ${said}`];
  const notes = [...first];
  const parts = new Set(paint.parts);
  // The same paint's other setups, such as the doors' special_ext_01b beside the body's special_ext_01, change with
  // it, on their layer of the same surface, so the car stays one color, however the paint was named (EDGEweb's run of
  // 2026-12-14: Change Look's menu names the setup, and the doors stayed red). Only `alone` changes one setup alone.
  if (!req.alone) {
    const surface = paint.layers.find((l) => l.index === layer)?.surface;
    for (const twin of paints.filter((p) => p !== paint && stemOf(p.setup) === stemOf(paint.setup))) {
      const same = twin.layers.find((l) => l.index === layer && l.surface === surface) ?? twin.layers.find((l) => l.surface === surface);
      if (!same) {
        notes.push(`${path.win32.basename(twin.setup, ".mlsetup")} (${twin.parts.join(", ")}) has no layer of ${surface ?? "that surface"}: left as it is.`);
        continue;
      }
      notes.push(...(await paintOne(req, look, twin, same.index, lib, bridge)));
      changed.push(`${path.win32.basename(twin.setup, ".mlsetup")} (${twin.parts.join(", ")}), layer ${same.index}: ${said}`);
      twin.parts.forEach((p) => parts.add(p));
    }
  }
  writeItem(req.folder, v);
  return { look: look.name, setup: paint.setup, layer, parts: [...parts], changed, notes: [...new Set(notes)] };
}

/** A setup's name without a trailing variant letter: special_ext_01b and special_ext_01 are one paint. */
const stemOf = (setup: string) => path.win32.basename(setup, ".mlsetup").toLowerCase().replace(/(\d)[a-z]$/, "$1");
export { stemOf as paintStem };

/** One layer of one setup changed by words, kept in the look (look is changed in place; the caller writes it). */
async function paintOne(req: PaintRequest, look: VehicleLook, paint: LookPaint, layer: number, lib: Library, bridge: ReturnType<typeof bridgeOver>): Promise<string[]> {
  const edit = look.paints?.find((x) => x.setup.toLowerCase() === paint.setup.toLowerCase());
  const work = path.join(vehicleRaw(req.folder), "work", "paint");
  let setup: Setup;
  try {
    setup = edit
      ? parseSetup(JSON.parse(fs.readFileSync(onDisk(vehicleRaw(req.folder), edit.file), "utf8")))
      : (await openSetup(bridge, lib, work, { gamePath: paint.setup }, paint.mask)).setup;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  if (layer < 0 || layer >= setup.layers.length) throw new VehicleError(`${path.win32.basename(paint.setup)} has layers 0 to ${setup.layers.length - 1}; ${layer} isn't one.`);
  const { patch, notes } = patchFromWords(setup, layer, req.words, lib);
  const done = applyLayerEdit(setup, layer, patch, lib);
  const file = `looks/${look.appLook}/${slug(path.win32.basename(paint.setup, ".mlsetup"), "paint")}.mlsetup.json`;
  fs.mkdirSync(looksDir(req.folder, look), { recursive: true });
  fs.writeFileSync(path.join(vehicleRaw(req.folder), file), JSON.stringify(setupToJson(done.setup), null, 2));
  const all = [...notes, ...done.notes];
  const entry: PaintEdit = edit ?? { setup: paint.setup, ...(paint.mask ? { mask: paint.mask } : {}), file, parts: paint.parts, changes: [] };
  entry.parts = paint.parts;
  entry.changes.push({ layer, words: JSON.parse(JSON.stringify(req.words)), notes: all, date: new Date().toISOString() });
  if (!edit) (look.paints ??= []).push(entry);
  return all;
}

/** Put a paint back as the game has it, in one of the modder's looks. */
export function unpaintLook(folder: string, lookName: string, paint?: string): ChangeResult {
  const v = readVehicleItem(folder);
  const look = ownLook(v, lookName);
  const gone = (look.paints ?? []).filter((p) => !paint || p.setup.toLowerCase() === paint.toLowerCase() || path.win32.basename(p.setup, ".mlsetup").toLowerCase() === paint.toLowerCase().replace(/\.mlsetup$/, ""));
  if (!gone.length) return { look: look.name, changed: [], notes: [paint ? `${plainLook(look)}'s paint ${paint} isn't changed.` : `${plainLook(look)}'s paint isn't changed.`] };
  // Weathering on a paint put back goes with it, on every setup that shares its mask set: its layers would show the
  // game's dust masks otherwise. A setup only the weathering had changed goes back too.
  const notes: string[] = [];
  const weathered = (look.weathering ?? []).filter((w) => w.setups.some((s) => gone.some((p) => p.setup.toLowerCase() === s.toLowerCase())));
  for (const w of weathered) {
    for (const p of look.paints ?? []) if (!gone.includes(p) && !p.changes.length && w.setups.some((s) => s.toLowerCase() === p.setup.toLowerCase())) gone.push(p);
    fs.rmSync(path.join(vehicleRaw(folder), "looks", look.appLook, "weathering", slug(path.win32.basename(w.mask, ".mlmask"), "paint")), { recursive: true, force: true });
    notes.push(`Its weathering (${w.layers.map((l) => l.label).join(", ")}) went with it.`);
  }
  for (const p of gone) fs.rmSync(onDisk(vehicleRaw(folder), p.file), { force: true });
  look.paints = (look.paints ?? []).filter((p) => !gone.includes(p));
  if (!look.paints.length) delete look.paints;
  if (weathered.length) {
    look.weathering = look.weathering!.filter((w) => !weathered.includes(w));
    if (!look.weathering.length) delete look.weathering;
    const left = (look.paints ?? []).filter((p) => weathered.some((w) => w.setups.some((s) => s.toLowerCase() === p.setup.toLowerCase())));
    if (left.length) notes.push(`${left.map((p) => path.win32.basename(p.setup, ".mlsetup")).join(", ")} keep${left.length === 1 ? "s" : ""} its own changes, with the weathered layers' surfaces: put ${left.length === 1 ? "it" : "them"} back as the game has ${left.length === 1 ? "it" : "them"} too for the game's dust.`);
  }
  writeItem(folder, v);
  return { look: look.name, changed: gone.map((p) => `${path.win32.basename(p.setup, ".mlsetup")} as the game has it`), notes };
}

// ---- in plain words ----------------------------------------------------------------------------------------------

/** How one of the modder's looks differs from the look it was made from, in plain words. */
export function lookChanges(v: VehicleRecord, lookName: string): string[] {
  const look = lookOf(v, lookName);
  if (!look.made) return [];
  const from = v.looks.find((l) => l.name === look.made!.from);
  const out: string[] = [];
  for (const p of look.paints ?? []) {
    // A setup changed only by weathering is said below.
    if (!p.changes.length) continue;
    const words = p.changes.map((c) => Object.entries(c.words).map(([k, x]) => `${k} ${x}`).join(", ")).join("; then ");
    out.push(`Paint ${path.win32.basename(p.setup, ".mlsetup")} (${p.parts.slice(0, 3).join(", ")}${p.parts.length > 3 ? ", ..." : ""}): ${words}`);
  }
  out.push(...describeCarWeathering(look), ...describeCarDecals(look));
  if (!from) return out;
  for (const p of look.parts) {
    const o = from.parts.find((x) => x.component === p.component);
    if (!o) continue;
    if (o.appearance !== p.appearance) out.push(`${p.name} shows ${p.appearance} (was ${o.appearance})`);
    if (!!o.off !== !!p.off) out.push(`${p.name} ${p.off ? "off" : "on"}`);
    if ((o.chunkMask ?? "") !== (p.chunkMask ?? "")) out.push(`${p.name}: some pieces ${BigInt(p.chunkMask ?? AllBits) < BigInt(o.chunkMask ?? AllBits) ? "off" : "changed"}`);
  }
  return out;
}

/** The modder's own looks of a car. */
export const ownLooks = (v: VehicleRecord) => v.looks.filter((l) => l.made);
