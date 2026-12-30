// FVa, vehicle appearances, stage 1 (plan.md, "FVa in stages"): Open a Car. A game car by its name in the game
// ("Type-66 Jen Rowley", its Vehicle record) or its .ent goes on the Desk as a <name>.vehicle.asset item: every look
// the .ent lists, each look's parts (the .app look's mesh components, the .ent's own) placed where the game puts
// them, and a view of one look, assembled whole, with its materials rendered by EDGEmat's core (renderMaterials)
// so the paint shows. The game's files are only read.
//
// Read on the Quadra Type-66 (game 2.5), docs/testing.md "FVa: checks": a part's component is bound
// (entHardTransformBinding) to `vehicle_slots`, an entSlotComponent whose slots name bones of the car's
// deformation rig (the .ent's entAnimatedComponent `deformation_rig`, its .rig), or to another part (a shadow to
// its door). A part's mesh is in its bone's space; its own localTransform is on top (the back wheels' 0.11 m).
// The chassis is skinned to the rig, already in the car's space. Positions are FixedPoint (Bits / 2^17).
// Shadow meshes, the far proxy and fx_cutout are left out of the view; the record's excludedComponentsGeneric
// (the deathrace kit on the Type-66) are off, as the game spawns it.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { Document, NodeIO, type Material, type Node, type Primitive, type Texture } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { copyToDocument, unpartition, prune } from "@gltf-transform/functions";
import {
  bridgeOver, buildLibrary, defaultCacheDir, isCurrent, loadLibrary, MaskSize, openSetup, parseSetup, renderMaterials, withSetup,
  type BridgeCall, type Library, type MaskSet, type OpenedSetup,
} from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { deskDir, slug } from "./config";
import { quiet } from "./quiet";
import { decode, encodePng, resize } from "./pixels";
import { originOf } from "./record";

export class VehicleError extends Error {}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Vec3 = [number, number, number];
type Quat = [number, number, number, number]; // i, j, k, r

/** A placement: position and rotation, in the car's space (the game's: Z up, Y forward). */
export interface Place {
  p: Vec3;
  q: Quat;
}

/** One part of a look: a mesh component, where it sits and what it shows. */
export interface VehiclePart {
  /** The component's name, as the game knows it (door_fl_a). */
  component: string;
  /** In plain words: "front left door". */
  name: string;
  /** Body, glass, wheels, lights, interior or extras: for the list. */
  group: VehicleGroup;
  mesh: string;
  /** The mesh appearance it shows. */
  appearance: string;
  /** Submeshes shown, bit n for submesh n; absent when all show. */
  chunkMask?: string;
  /** What it hangs on: another component, and the slot (bone) on it, as "vehicle_slots/hood" or "hood_a". Absent on
   *  items opened before 2026-12-14. */
  bind?: string;
  at: Place;
  scale?: Vec3;
  /** Named in the record's excludedComponentsGeneric. Not applied: on the Type-66 it names every rim, which the
   *  car has in the game, so it is not what a spawn leaves out (unverified what the game uses it for). */
  excluded?: boolean;
  /** Turned off in this look. */
  off?: boolean;
}

export type VehicleGroup = "body" | "glass" | "wheels" | "lights" | "interior" | "extras";

export interface VehicleLook {
  /** The .ent's name for it: quadra_type66__basic_jen_rowley. */
  name: string;
  app: string;
  /** Its name inside the .app: jen_rowley. */
  appLook: string;
  parts: VehiclePart[];
  /** A look of the modder's own (FVa2), made from one of the game's; absent on the game's looks. */
  made?: { from: string; title: string; date: string };
  /** Its paint changed (FVa2): each a layered setup its parts use, edited by EDGEmat's core. */
  paints?: PaintEdit[];
  /** Weathering on its paint (FVa2, core carWeather.ts): per mask set, the paint's own dust layers taken over. */
  weathering?: CarWeathering[];
  /** Game decals on its parts (FVa2, core carDecal.ts). */
  decals?: CarDecal[];
}

/**
 * A game decal on a part of a car, in one of the modder's looks: a patch of the part's surface lifted 2 mm (FMb's,
 * core decal.ts), in the car's space as the view draws it. FVa3 makes it a mesh of its own on the part's slot.
 */
export interface CarDecal {
  /** decal_1, decal_2, ...: unique in the look. */
  id: string;
  /** The decal's game material (an .mi on one of the game's mesh_decal shaders) and its name in words. */
  mi: string;
  title: string;
  /** The part it lies on: its component, and its plain name. */
  part: string;
  partName: string;
  /** Where: the side placed from, the spot across that side of the part (0 to 1), its size in metres, its turn. */
  side: string;
  at: [number, number];
  width: number;
  height: number;
  turn: number;
  /** The patch (a GLB in the car's space, glTF axes) and the preview's picture, relative to the item's raw folder. */
  patch: string;
  picture?: string;
}

/**
 * Weathering on one of a look's paints. A car's panels share one mask set (the Type-66's body, hood, trunk, doors
 * and mirrors all read type66__ext01.mlmask, each panel in its own part of it), and its layered material is full
 * (20 layers, the most it takes), so weathering takes over the paint's own dust and grime layers: their masks baked
 * from the car's shape, their surfaces the recipe's, in every setup that reads the mask. The game's mask set and
 * setups are only read; the setups' edits are PaintEdits beside the paint's.
 */
export interface CarWeathering {
  /** The mask set's game path. */
  mask: string;
  /** The setups that read it in this look, each edited on the layers below. */
  setups: string[];
  /** The parts that wear it, in plain words. */
  parts: string[];
  /** The masks' side in pixels: the mask set's largest layer, so the set can be written at one size (REDbridge #29). */
  size: number;
  layers: CarWeatherLayer[];
  /** Far levels of detail's mask sets read with the same setups (type66_ext01_masksset_lod.mlmask): their layers show
   *  the weathered surfaces through the game's dust masks until FVa3 writes the project (unverified how far out). */
  lods?: string[];
  /** The weathering recipe it came from, by its title (core recipe.ts). */
  recipe?: string;
  made: string;
}

export interface CarWeatherLayer {
  /** The layer taken over, the same index in every setup. */
  layer: number;
  /** What the layer was in the game, in words ("dust light 01 50"). */
  was: string;
  /** The kind of weathering (weather.ts's WeatherPresets id), in words, and its surface. */
  recipe: string;
  label: string;
  surface: string;
  amount: number;
  seed: number;
  /** The mask, a PNG at `size`, relative to the item's raw folder. */
  file: string;
  coverage: number;
}

/** One layered setup a look's parts use, edited for this look only. The game's setup is only read. */
export interface PaintEdit {
  /** The setup's game path, as the parts' materials name it. */
  setup: string;
  /** Its mask set, for drawing it. */
  mask?: string;
  /** The edited setup as WolvenKit JSON, relative to the item's raw folder. */
  file: string;
  /** The parts that wear it, in plain words, when it was edited. */
  parts: string[];
  /** Each change, in the words it was asked in, and what EDGEmat's core made of them. */
  changes: { layer: number; words: Record<string, unknown>; notes: string[]; date: string }[];
}

/** vehicle.json in the item's raw folder. */
export interface VehicleRecord {
  format: 1;
  /** The Vehicle record it was opened from, if any. */
  record?: string;
  /** Its name in the game ("Type-66 \"Jen Rowley\""), or the .ent's file name. */
  title: string;
  ent: string;
  /** The look the record names (appearanceName), else the .ent's default. */
  look: string;
  /** The look the view shows now. */
  shown: string;
  /** That look as it was when drawn (lookKey): a change since leaves the view out of date. */
  shownKey?: string;
  /** Components the record leaves out. */
  excluded: string[];
  looks: VehicleLook[];
  opened: string;
}

export interface VehicleAsset {
  format: 1;
  id: string;
  name: string;
  kind: "vehicle";
  main: null;
  version: number;
  /** The car's .ent, its game path. */
  from?: string;
  madeFrom: { game: { vehicle?: string; ent: string } };
  license: { source: "game"; note: string };
  history: { tool: string; did: string; date: string }[];
  tools: Record<string, string>;
}

// ---- small helpers ------------------------------------------------------------------------------------------

const value = (x: unknown): unknown => (x && typeof x === "object" && "$value" in (x as object) ? (x as { $value: unknown }).$value : x);
const str = (x: unknown): string => String(value(x) ?? "");
const depot = (x: unknown): string | undefined => {
  const v = value((x as { DepotPath?: unknown } | undefined)?.DepotPath);
  return typeof v === "string" && v ? v : undefined;
};
const fixed = (a: unknown): number => {
  const b = (a as { Bits?: number } | undefined)?.Bits;
  return typeof b === "number" ? b / 131072 : Number(a ?? 0);
};
export const gamePath = (p: string) => p.trim().replace(/\//g, "\\").replace(/^\\+/, "").toLowerCase();

const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qrot = (q: Quat, v: Vec3): Vec3 => {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]);
  return [r[0], r[1], r[2]];
};
const qnorm = (q: Quat): Quat => {
  const n = Math.hypot(...q) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
/** a then b inside it: b's placement in a's space, made the car's. */
export const compose = (a: Place, b: Place): Place => {
  const r = qrot(a.q, b.p);
  return { p: [a.p[0] + r[0], a.p[1] + r[1], a.p[2] + r[2]], q: qnorm(qmul(a.q, b.q)) };
};
const Identity: Place = { p: [0, 0, 0], q: [0, 0, 0, 1] };

const placeOf = (t: Json | undefined): Place => {
  if (!t) return Identity;
  const p = t.Position ?? {};
  const o = t.Orientation ?? {};
  return { p: [fixed(p.x), fixed(p.y), fixed(p.z)], q: qnorm([Number(o.i ?? 0), Number(o.j ?? 0), Number(o.k ?? 0), Number(o.r ?? 1)]) };
};

/** Every handle in a WolvenKit JSON file, by its HandleId, so a HandleRefId can be followed. */
function handlesOf(j: Json): Map<string, Json> {
  const map = new Map<string, Json>();
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    const o = x as Json;
    if (o.HandleId != null && o.Data) map.set(String(o.HandleId), o.Data);
    for (const k of Object.keys(o)) walk(o[k]);
  };
  walk(j);
  return map;
}
const deref = (h: Json | undefined, handles: Map<string, Json>): Json | undefined => (h ? (h.Data ?? handles.get(String(h.HandleRefId))) : undefined);

// ---- plain names ----------------------------------------------------------------------------------------------

const Sides: Record<string, string> = { fl: "front left", fr: "front right", bl: "back left", br: "back right", f: "front", b: "back", l: "left", r: "right" };
const Words: Record<string, string> = {
  stwheel: "steering wheel",
  fuelcap: "fuel cap",
  int01: "",
  ext01: "",
  chasis: "chassis",
  licenseplate: "license plate",
};

/** A component's name in plain words: door_fl_a is "front left door", bumper_b_01 "back bumper". */
export function plainPart(component: string): string {
  const words = component.toLowerCase().split(/[_\s]+/).filter(Boolean);
  let side = "";
  const rest: string[] = [];
  for (const w of words) {
    if (!side && Sides[w] && words.length > 1) side = Sides[w];
    else if (/^\d+$/.test(w) || (w.length === 1 && /[a-ev]/.test(w)) || w === "common" || w === "standard") continue;
    else rest.push(w in Words ? Words[w] : w);
  }
  const name = [side, ...rest.filter(Boolean)].filter(Boolean).join(" ");
  return name || component;
}

/** Which group a part goes in, from its component and mesh names. */
export function groupOf(component: string, mesh: string): VehicleGroup {
  const s = `${component} ${path.win32.basename(mesh)}`.toLowerCase();
  if (/window|glass/.test(s)) return "glass";
  if (/wheel_|tire|rim|_wheel/.test(s) && !/steering|stwheel/.test(s)) return "wheels";
  if (/light|lamp/.test(s)) return "lights";
  if (/interior|int01|stwheel|steering|seat|pedal|dashboard/.test(s)) return "interior";
  if (/sticker|barcode|decal|plate|flag|wiper|antenna/.test(s)) return "extras";
  return "body";
}

/** Meshes the view leaves out: shadow stand-ins, the far proxy, the effects cutout. */
const NotShown = /_shadow(\.mesh)?$|fx_cutout|\\proxy\\/i;

// ---- finding a car -------------------------------------------------------------------------------------------

export interface FoundVehicle {
  /** The Vehicle record. */
  record: string;
  /** Its name in the game. */
  title: string;
  ent: string;
  /** The look it spawns with, if the record names one. */
  look?: string;
}

/**
 * The game's cars whose name in the game or record holds every word ("type 66 jen rowley", "quadra"), from
 * TweakDB's Vehicle records with an entity; the player's own (records ending _player) first, then by name.
 */
export async function findVehicles(call: BridgeCall, words: string, limit = 50): Promise<FoundVehicle[]> {
  const parts = words.toLowerCase().split(/[\s_\-"'.]+/).filter(Boolean);
  if (!parts.length) throw new VehicleError("Say which car, such as Type-66 Jen Rowley.");
  const r = (await call("tweakdb.records", { type: "Vehicle", flats: ["displayName", "entityTemplatePath", "appearanceName"], resolveLocKeys: true, limit: 20000 })) as {
    items?: { path: string | null; flats?: Record<string, unknown> }[];
  };
  const flat = (s: string) => s.toLowerCase().replace(/[\s_\-"'.]/g, "");
  const seen = new Set<string>();
  const found: FoundVehicle[] = [];
  for (const it of r.items ?? []) {
    const ent = typeof it.flats?.entityTemplatePath === "string" ? it.flats.entityTemplatePath : "";
    if (!it.path || !ent) continue;
    const dn = it.flats?.displayName as { text?: string | null } | undefined;
    const title = dn?.text?.trim() || it.path.replace(/^Vehicle\./, "");
    const hay = flat(`${title} ${it.path}`);
    if (!parts.every((w) => hay.includes(w))) continue;
    const look = typeof it.flats?.appearanceName === "string" && it.flats.appearanceName !== "None" ? it.flats.appearanceName : undefined;
    const key = `${title}|${ent}|${look ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ record: it.path, title, ent: gamePath(ent), look });
  }
  const rank = (f: FoundVehicle) => (/_player(_|$)/.test(f.record) ? 0 : 1);
  return found.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title)).slice(0, limit);
}

// ---- reading a car --------------------------------------------------------------------------------------------

async function readJson(call: BridgeCall, gamefile: string, work: string): Promise<Json> {
  const out = path.join(work, `${slug(path.win32.basename(gamefile), "file")}_${randomUUID().slice(0, 8)}.json`);
  fs.mkdirSync(work, { recursive: true });
  try {
    await call("cr2w.toJson", { path: gamefile, outFile: out });
  } catch (e) {
    throw new VehicleError(`The game has no ${gamefile} to read (${e instanceof Error ? e.message : String(e)}).`);
  }
  try {
    return JSON.parse(fs.readFileSync(out, "utf8"));
  } finally {
    fs.rmSync(out, { force: true });
  }
}

interface Rig {
  bones: Map<string, Place>;
}

function rigOf(j: Json): Rig {
  const r = j.Data.RootChunk;
  const names: string[] = (r.boneNames ?? []).map((n: unknown) => str(n));
  const parents: number[] = r.boneParentIndexes ?? [];
  const ts: Json[] = r.boneTransforms ?? [];
  const model: Place[] = [];
  const bones = new Map<string, Place>();
  for (let i = 0; i < names.length; i++) {
    const t = ts[i] ?? {};
    const local: Place = {
      p: [Number(t.Translation?.X ?? 0), Number(t.Translation?.Y ?? 0), Number(t.Translation?.Z ?? 0)],
      q: qnorm([Number(t.Rotation?.i ?? 0), Number(t.Rotation?.j ?? 0), Number(t.Rotation?.k ?? 0), Number(t.Rotation?.r ?? 1)]),
    };
    const pi = parents[i];
    model[i] = pi >= 0 && model[pi] ? compose(model[pi], local) : local;
    bones.set(names[i], model[i]);
  }
  return { bones };
}

interface Comp {
  json: Json;
  handles: Map<string, Json>;
}

/**
 * Reads a car: the .ent's looks, each look's parts placed in the car's space. `record` names the Vehicle record
 * (its look and the components it leaves out); else the .ent alone, with its default look.
 */
export async function readVehicle(call: BridgeCall, opts: { record?: string; ent?: string; work: string; log?: (line: string) => void }): Promise<VehicleRecord> {
  const log = opts.log ?? (() => undefined);
  let ent = opts.ent ? gamePath(opts.ent) : "";
  let title = "";
  let look = "";
  let excluded: string[] = [];
  if (opts.record) {
    const r = (await call("tweakdb.record", { path: opts.record, resolveLocKeys: true })) as { path?: string; flats?: { name: string; value: unknown }[] } | null;
    if (!r?.flats) throw new VehicleError(`TweakDB has no record ${opts.record}.`);
    const f = (n: string) => r.flats!.find((x) => x.name === n)?.value;
    if (f("entityTemplatePath") == null && !ent) throw new VehicleError(`${opts.record} is not a car with an entity.`);
    ent = ent || gamePath(String(f("entityTemplatePath")));
    title = ((f("displayName") as { text?: string | null } | undefined)?.text ?? "").trim();
    const a = f("appearanceName");
    look = typeof a === "string" && a !== "None" ? a : "";
    excluded = Array.isArray(f("excludedComponentsGeneric")) ? (f("excludedComponentsGeneric") as string[]) : [];
  }
  if (!ent.endsWith(".ent")) throw new VehicleError(`Open a Car takes a car's .ent or its record; ${opts.ent ?? opts.record} is neither.`);
  log(`reading ${ent}`);
  const entJson = await readJson(call, ent, opts.work);
  const entRoot = entJson.Data.RootChunk;
  const entHandles = handlesOf(entJson);
  const entComps: Json[] = entRoot.components ?? [];

  // The rigs of the .ent's animated components (deformation_rig, vehicle_rig).
  const rigs = new Map<string, Rig>();
  for (const c of entComps) {
    const rig = depot(c.rig);
    if (!rig || !/AnimatedComponent$/.test(c.$type)) continue;
    log(`reading ${rig}`);
    rigs.set(str(c.name), rigOf(await readJson(call, rig, opts.work)));
  }
  if (!rigs.size) throw new VehicleError(`${ent} has no rig: it doesn't look like a car.`);

  // The .app files its looks use, each read once.
  const entries: { name: string; app: string; appLook: string }[] = ((entRoot.appearances ?? []) as Json[])
    .map((a) => ({ name: str(a.name), app: depot(a.appearanceResource) ?? "", appLook: str(a.appearanceName) }))
    .filter((a) => a.app);
  if (!entries.length) throw new VehicleError(`${ent} lists no looks.`);
  const apps = new Map<string, { root: Json; handles: Map<string, Json> }>();
  for (const app of new Set(entries.map((e) => e.app))) {
    log(`reading ${app}`);
    const j = await readJson(call, app, opts.work);
    apps.set(app, { root: j.Data.RootChunk, handles: handlesOf(j) });
  }

  const looks: VehicleLook[] = [];
  for (const e of entries) {
    const app = apps.get(e.app)!;
    const appearances: Json[] = (app.root.appearances ?? []).map((a: Json) => a.Data ?? a);
    const own = appearances.find((a) => str(a.name) === e.appLook);
    if (!own) {
      log(`${e.name}: ${e.app} has no look ${e.appLook}, left out`);
      continue;
    }
    // A look may build on another (parentAppearance): the parent's components, then its own over them.
    const chain: Json[] = [];
    for (let a: Json | undefined = own, n = 0; a && n < 8; n++) {
      chain.unshift(a);
      const parent = str(a.parentAppearance);
      a = parent && parent !== "None" ? appearances.find((x) => str(x.name) === parent) : undefined;
    }
    const byName = new Map<string, Comp>();
    for (const c of entComps) byName.set(str(c.name), { json: c, handles: entHandles });
    for (const a of chain) for (const c of (a.components ?? []) as Json[]) byName.set(str(c.name), { json: c, handles: app.handles });
    looks.push({ name: e.name, app: e.app, appLook: e.appLook, parts: partsOf(byName, rigs, excluded) });
  }
  if (!looks.length) throw new VehicleError(`None of ${ent}'s looks could be read.`);
  const shown = looks.find((l) => l.name === look)?.name ?? looks.find((l) => l.name === str(entRoot.defaultAppearance))?.name ?? looks[0].name;
  return {
    format: 1,
    ...(opts.record ? { record: opts.record } : {}),
    title: title || path.win32.basename(ent, ".ent"),
    ent,
    look: look || shown,
    shown,
    excluded,
    looks,
    opened: new Date().toISOString(),
  };
}

/** Each mesh component of a look, placed: up its bindings to a slot's bone, another part, or the car's root. */
function partsOf(byName: Map<string, Comp>, rigs: Map<string, Rig>, excluded: string[]): VehiclePart[] {
  const placed = new Map<string, Place>();
  const placing = new Set<string>();
  const where = (name: string, slot: string): Place => {
    const c = byName.get(name);
    if (!c) return Identity;
    const base = placeAt(name);
    if (!slot || slot === "None") return base;
    if (/SlotComponent$/.test(c.json.$type)) {
      const s = ((c.json.slots ?? []) as Json[]).find((x) => str(x.slotName) === slot);
      if (!s) return base;
      const rel: Place = {
        p: [Number(s.relativePosition?.X ?? 0), Number(s.relativePosition?.Y ?? 0), Number(s.relativePosition?.Z ?? 0)],
        q: qnorm([Number(s.relativeRotation?.i ?? 0), Number(s.relativeRotation?.j ?? 0), Number(s.relativeRotation?.k ?? 0), Number(s.relativeRotation?.r ?? 1)]),
      };
      // The slot component is bound to an animated component: its bone is in that rig.
      const pt = deref(c.json.parentTransform, c.handles);
      const rig = pt ? rigs.get(str(pt.bindName)) : undefined;
      const bone = rig?.bones.get(str(s.boneName));
      return compose(bone ?? Identity, rel);
    }
    const rig = rigs.get(name);
    const bone = rig?.bones.get(slot);
    return bone ? compose(base, bone) : base;
  };
  function placeAt(name: string): Place {
    const done = placed.get(name);
    if (done) return done;
    const c = byName.get(name);
    if (!c || placing.has(name)) return Identity;
    placing.add(name);
    const local = placeOf(c.json.localTransform);
    const pt = deref(c.json.parentTransform, c.handles);
    const parent = pt && str(pt.bindName) && str(pt.bindName) !== "None" && str(pt.bindName) !== name ? where(str(pt.bindName), str(pt.slotName)) : Identity;
    const at = compose(parent, local);
    placing.delete(name);
    placed.set(name, at);
    return at;
  }

  const parts: VehiclePart[] = [];
  const names = new Set<string>();
  for (const [name, c] of byName) {
    const mesh = depot(c.json.mesh);
    if (!mesh || !/MeshComponent$/.test(c.json.$type) || /AppearanceProxyMeshComponent$/.test(c.json.$type)) continue;
    if (NotShown.test(mesh) || NotShown.test(name)) continue;
    if (Number(c.json.isEnabled ?? 1) === 0) continue;
    const mask = c.json.chunkMask != null ? String(c.json.chunkMask) : undefined;
    const vs = c.json.visualScale;
    const scale: Vec3 | undefined = vs && (vs.X !== 1 || vs.Y !== 1 || vs.Z !== 1) ? [Number(vs.X), Number(vs.Y), Number(vs.Z)] : undefined;
    // The skinned chassis is already in the car's space, at its rig's rest pose.
    const at = /SkinnedMeshComponent$/.test(c.json.$type) ? placeOf(c.json.localTransform) : placeAt(name);
    let plain = plainPart(name);
    for (let n = 2; names.has(plain); n++) plain = `${plainPart(name)} ${n}`;
    names.add(plain);
    const pt = deref(c.json.parentTransform, c.handles);
    const bindName = pt ? str(pt.bindName) : "";
    const slotName = pt ? str(pt.slotName) : "";
    const bind = bindName && bindName !== "None" && bindName !== name ? `${bindName}${slotName && slotName !== "None" ? `/${slotName}` : ""}` : undefined;
    parts.push({
      component: name,
      name: plain,
      group: groupOf(name, mesh),
      mesh: gamePath(mesh),
      appearance: str(c.json.meshAppearance) || "default",
      ...(mask && mask !== "18446744073709551615" ? { chunkMask: mask } : {}),
      ...(bind ? { bind } : {}),
      at,
      ...(scale ? { scale } : {}),
      ...(excluded.includes(name) ? { excluded: true } : {}),
    });
  }
  return parts;
}

// ---- the item -------------------------------------------------------------------------------------------------

export const vehicleFile = (raw: string) => path.join(raw, "vehicle.json");
export const isVehicleItem = (folder: string) => folder.endsWith(".vehicle.asset");
const nameOf = (folder: string) => path.basename(folder).replace(/\.vehicle\.asset$/, "");
const rawOf = (folder: string) => path.join(folder, "source", "raw", nameOf(folder));

export function readVehicleItem(folder: string): VehicleRecord {
  const f = vehicleFile(rawOf(folder));
  if (!isVehicleItem(folder) || !fs.existsSync(f)) throw new VehicleError(`${folder} is not a car on the Desk (a <name>.vehicle.asset folder).`);
  return JSON.parse(fs.readFileSync(f, "utf8")) as VehicleRecord;
}

function freeVehicleFolder(base: string, name: string): { folder: string; name: string } {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name}_${n}`;
    const folder = path.join(base, `${candidate}.vehicle.asset`);
    if (!fs.existsSync(folder)) return { folder, name: candidate };
  }
}

export interface OpenVehicleRequest {
  /** A Vehicle record (Vehicle.v_sport2_quadra_type66_player), or `ent`. */
  record?: string;
  ent?: string;
  /** The look to show first; default the record's. */
  look?: string;
  call: BridgeCall;
  name?: string;
  version: string;
  base?: string;
  /** False: plain colors by kind, no rendering (faster). */
  render?: boolean;
  log?: (line: string) => void;
}

export interface ShowResult {
  view: string;
  look: string;
  /** Parts drawn, and how many with the game's materials rendered. */
  parts: number;
  rendered: number;
  notes: string[];
  /**
   * EDGEmat's material library, which layered paint needs: "ready" (there already), "built" (EDGEfab built it this
   * time, about half a minute) or "missing" (couldn't be built: the paint shows plain). Absent when nothing rendered.
   */
  library?: "ready" | "built" | "missing";
}

export interface OpenVehicleResult extends ShowResult {
  folder: string;
  name: string;
  vehicle: VehicleRecord;
  asset: VehicleAsset;
}

/** Open a Car: a game car onto the Desk, every look read, one shown whole in view.glb. */
export async function openVehicle(req: OpenVehicleRequest): Promise<OpenVehicleResult> {
  if (!req.record && !req.ent) throw new VehicleError("Say which car: its record or its .ent.");
  const log = req.log ?? (() => undefined);
  const base = req.base ?? deskDir();
  const stem = req.name ?? (req.record ? req.record.replace(/^Vehicle\./, "") : path.win32.basename(req.ent!, ".ent"));
  const { folder, name } = freeVehicleFolder(base, slug(stem, "car"));
  const raw = rawOf(folder);
  fs.mkdirSync(raw, { recursive: true });
  try {
    const vehicle = await readVehicle(req.call, { record: req.record, ent: req.ent, work: path.join(raw, "work"), log });
    if (req.look) {
      const l = findLook(vehicle, req.look);
      if (!l) throw new VehicleError(`${vehicle.title} has no look ${req.look}. Its looks: ${vehicle.looks.map((x) => x.name).join(", ")}.`);
      vehicle.shown = l.name;
    }
    fs.writeFileSync(vehicleFile(raw), JSON.stringify(vehicle, null, 2));
    const asset: VehicleAsset = {
      format: 1,
      id: randomUUID(),
      name: req.name ?? vehicle.title,
      kind: "vehicle",
      main: null,
      version: 1,
      ...originOf({ game: { ...(vehicle.record ? { vehicle: vehicle.record } : {}), ent: vehicle.ent } }),
      license: { source: "game", note: "The game's own car, CD PROJEKT RED's. A look made on it goes into a mod for the game, as new looks beside the game's; don't release its files outside a mod of the game." },
      history: [{ tool: `EDGEfab ${req.version}`, did: `Opened from the game: ${vehicle.title} (${vehicle.record ?? vehicle.ent})`, date: new Date().toISOString() }],
      tools: { edgefab: req.version },
    };
    fs.writeFileSync(path.join(folder, "asset.json"), JSON.stringify(asset, null, 2));
    const shown = await showLook(folder, vehicle.shown, { call: req.call, render: req.render, log });
    return { ...shown, folder, name, vehicle: readVehicleItem(folder), asset };
  } catch (e) {
    fs.rmSync(folder, { recursive: true, force: true });
    throw e;
  }
}

/** A look by its .ent name, its .app name, or the words after the car's (jen_rowley, "jen rowley"). */
export function findLook(v: VehicleRecord, words: string): VehicleLook | undefined {
  const w = words.toLowerCase().trim().replace(/[\s-]+/g, "_");
  return v.looks.find((l) => l.name.toLowerCase() === w) ?? v.looks.find((l) => l.appLook.toLowerCase() === w) ?? v.looks.find((l) => l.name.toLowerCase().endsWith(`_${w}`));
}

/** A look's name in plain words: quadra_type66__basic_jen_rowley is "jen rowley"; the modder's own, as they named it. */
export const plainLook = (l: VehicleLook) => l.made?.title ?? l.appLook.replace(/_/g, " ").replace(/\s+/g, " ").trim();

// ---- the view -------------------------------------------------------------------------------------------------

/** Plain colors by the material's kind, when the game's can't be rendered. */
export function plainKind(base: string, entry: string): { color: [number, number, number, number]; metal: number; rough: number; blend?: boolean } {
  const s = `${base} ${entry}`.toLowerCase();
  if (/glass|window/.test(s)) return { color: [0.15, 0.18, 0.2, 0.35], metal: 0, rough: 0.05, blend: true };
  if (/light|diode|emissive/.test(s)) return { color: [0.9, 0.88, 0.8, 1], metal: 0, rough: 0.2 };
  if (/tire|rubber/.test(s)) return { color: [0.06, 0.06, 0.06, 1], metal: 0, rough: 0.9 };
  if (/chrome|metal|rim/.test(s)) return { color: [0.7, 0.7, 0.72, 1], metal: 1, rough: 0.25 };
  if (/decal|sticker|stripe|branding/.test(s)) return { color: [0.5, 0.5, 0.5, 0], metal: 0, rough: 0.5, blend: true };
  if (/interior|leather|fabric/.test(s)) return { color: [0.2, 0.18, 0.16, 1], metal: 0, rough: 0.8 };
  return { color: [0.55, 0.56, 0.58, 1], metal: 0.4, rough: 0.4 };
}

export interface MeshInfo {
  /** Each appearance's material per submesh. */
  appearances: Map<string, string[]>;
  /** Each material entry's base. */
  bases: Map<string, string>;
}

export function meshInfo(root: Json): MeshInfo {
  const appearances = new Map<string, string[]>();
  for (const a of (root.appearances ?? []) as Json[]) {
    const d = a.Data ?? a;
    appearances.set(str(d.name), ((d.chunkMaterials ?? []) as unknown[]).map((c) => str(c)));
  }
  const local: Json[] = root.localMaterialBuffer?.materials ?? [];
  const external: Json[] = root.externalMaterials ?? [];
  const bases = new Map<string, string>();
  for (const e of (root.materialEntries ?? []) as Json[]) {
    const isLocal = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
    // Some meshes keep their materials in the older preload lists only (a quarter of the building kits' pieces).
    const m: Json | undefined = isLocal ? (local[e.index] ?? root.preloadLocalMaterialInstances?.[e.index]?.Data) : undefined;
    bases.set(str(e.name), (isLocal ? depot(m?.baseMaterial) : (depot(external[e.index]) ?? depot(root.preloadExternalMaterials?.[e.index]))) ?? "");
  }
  return { appearances, bases };
}

/**
 * A mesh's appearances (each one's material per submesh) and its materials' bases: kept in the car's meshes\
 * folder beside its model once the view has drawn it, else read from the game (no model exported).
 */
export async function vehicleMeshInfo(call: BridgeCall, folder: string, mesh: string): Promise<{ appearances: Map<string, string[]>; bases: Map<string, string> }> {
  const kept = onDisk(path.join(rawOf(folder), "meshes"), mesh.replace(/\.mesh$/, ".json"));
  if (fs.existsSync(kept)) {
    const j = JSON.parse(fs.readFileSync(kept, "utf8"));
    return { appearances: new Map(j.appearances), bases: new Map(j.bases) };
  }
  return meshInfo((await readJson(call, mesh, path.join(rawOf(folder), "work"))).Data.RootChunk);
}

/**
 * EDGEmat's material library (the game's surfaces), which layered paint needs, built when it is missing or from
 * another game version: the same library, in the same place EDGEmat keeps it. Without it the paint renders plain
 * grey (EDGEweb's FVa1 part B, 2026-12-11 and 12, on a PC with no EDGEmat\library.json).
 */
export async function ensureLibrary(
  bridge: ReturnType<typeof bridgeOver>,
  log: (line: string) => void = () => undefined,
): Promise<{ lib?: Library; state: "ready" | "built" | "missing"; error?: string }> {
  let lib = loadLibrary(defaultCacheDir());
  let current = false;
  try {
    current = !!lib && (await isCurrent(lib, bridge));
  } catch {
    current = !!lib; // can't tell: use what is there
  }
  if (current) return { lib, state: "ready" };
  log(lib ? "EDGEmat's material library is from another game version: building it again (about half a minute)" : "EDGEmat's material library isn't on this PC yet: building it once (about half a minute)");
  try {
    let last = 0;
    lib = await buildLibrary(bridge, defaultCacheDir(), (m, done, total) => {
      if (Date.now() - last > 5000) { last = Date.now(); log(`  ${m}${total ? ` ${done ?? 0}/${total}` : ""}`); }
    });
    log(`  Built: ${lib.counts.templates} surfaces, ${lib.counts.microblends} microblends`);
    return { lib, state: "built" };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    log(`  Couldn't build it: ${error}`);
    return lib ? { lib, state: "ready" } : { state: "missing", error };
  }
}

/** The game's coordinates (Z up, Y forward) to glTF's (Y up, -Z forward), as WolvenKit exports meshes. */
export const toGltfP = (p: Vec3): Vec3 => [p[0], p[2], -p[1]];
export const toGltfQ = (q: Quat): Quat => [q[0], q[2], -q[1], q[3]];

/** The bit for submesh n in a chunk mask. */
const shows = (mask: string | undefined, n: number) => mask === undefined || ((BigInt(mask) >> BigInt(n)) & 1n) === 1n;

export interface ShowOptions {
  call: BridgeCall;
  /** False: plain colors only. */
  render?: boolean;
  log?: (line: string) => void;
}

/**
 * A look of a car on the Desk, drawn whole in view.glb: each part's mesh (exported once, kept in meshes\),
 * placed as the game places it, its submeshes as its chunk mask shows them, each with its material from the
 * part's mesh appearance, rendered by EDGEmat's core (kept in textures\), else a plain color by kind.
 */
export async function showLook(folder: string, lookName: string, opts: ShowOptions): Promise<ShowResult> {
  const log = opts.log ?? (() => undefined);
  const vehicle = readVehicleItem(folder);
  const look = findLook(vehicle, lookName);
  if (!look) throw new VehicleError(`${vehicle.title} has no look ${lookName}.`);
  const raw = rawOf(folder);
  const meshesDir = path.join(raw, "meshes");
  const texturesDir = path.join(raw, "textures");
  const work = path.join(raw, "work");
  const archive = path.join(work, "archive");
  const exported = path.join(work, "raw");
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const notes: string[] = [];
  const shown = look.parts.filter((p) => !p.off);

  // 1. Each mesh once: its GLB (most detailed level, no materials) and what its appearances use.
  const infos = new Map<string, MeshInfo>();
  const glbOf = (mesh: string) => onDisk(meshesDir, mesh.replace(/\.mesh$/, ".glb"));
  const infoOf = (mesh: string) => onDisk(meshesDir, mesh.replace(/\.mesh$/, ".json"));
  for (const mesh of new Set(shown.map((p) => p.mesh))) {
    if (fs.existsSync(glbOf(mesh)) && fs.existsSync(infoOf(mesh))) {
      const j = JSON.parse(fs.readFileSync(infoOf(mesh), "utf8"));
      infos.set(mesh, { appearances: new Map(j.appearances), bases: new Map(j.bases) });
      continue;
    }
    log(`exporting ${mesh}`);
    const file = onDisk(archive, mesh);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      await opts.call("archive.extract", { path: mesh, outFile: file });
      const read = (await opts.call("cr2w.fileToJson", { file })) as { json: string | null };
      if (!read.json) throw new Error("unreadable");
      const info = meshInfo(JSON.parse(read.json).Data.RootChunk);
      await opts.call("project.export", { file, archiveDir: archive, rawDir: exported, options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
      const out = onDisk(exported, mesh.replace(/\.mesh$/, ".glb"));
      if (!fs.existsSync(out)) throw new Error("no model exported");
      fs.mkdirSync(path.dirname(glbOf(mesh)), { recursive: true });
      fs.copyFileSync(out, glbOf(mesh));
      fs.writeFileSync(infoOf(mesh), JSON.stringify({ appearances: [...info.appearances], bases: [...info.bases] }));
      infos.set(mesh, info);
    } catch (e) {
      notes.push(`${path.win32.basename(mesh)} couldn't be exported (${e instanceof Error ? e.message : String(e)}): left out of the view, still in the car.`);
    }
  }
  fs.rmSync(work, { recursive: true, force: true });

  // 2. The game's materials, rendered once per mesh and appearance.
  const render = opts.render !== false;
  const bridge = render ? bridgeOver(opts.call) : undefined;
  let lib: Library | undefined;
  let library: ShowResult["library"];
  if (render) {
    const got = await ensureLibrary(bridge!, log);
    lib = got.lib;
    library = got.state;
    if (got.state === "missing")
      notes.push(`EDGEmat's material library couldn't be built (${got.error}), so layered paint shows plain grey. Switch Look draws it again once the library is there (opening EDGEmat builds it too).`);
  }
  // A look of the modder's own with its paint changed: each edited setup's color map, drawn once here and handed
  // to EDGEmat's renderer in place of the game's (its `live` hook, as EDGEmat's own editor does). The kept renders
  // name the paint they were drawn with, so a changed paint draws again and the game's looks keep theirs.
  const painted = new Map<string, OpenedSetup>(); // setup game path, lowercase -> the setup as edited, opened
  const paints = render && lib ? (look.paints ?? []) : [];
  let paintKey = "";
  if (paints.length) {
    const work = path.join(texturesDir, "_work");
    const hash = createHash("sha1");
    // Weathering changes the masks, not only the setups: the kept renders name it too.
    if (look.weathering?.length) hash.update(JSON.stringify(look.weathering));
    for (const p of paints) {
      const file = onDisk(raw, p.file);
      if (!fs.existsSync(file)) {
        notes.push(`The paint changed on ${path.win32.basename(p.setup)} is missing (${p.file}): drawn as the game has it.`);
        continue;
      }
      const text = fs.readFileSync(file, "utf8");
      hash.update(`${p.setup}|${text}|`);
      try {
        let opened = await openSetup(bridge!, lib, work, { gamePath: p.setup }, p.mask);
        const weathered = look.weathering?.find((w) => p.mask && w.mask.toLowerCase() === p.mask.toLowerCase());
        if (weathered && opened.masks) opened = { ...opened, masks: weatheredMasks(opened.masks, weathered, raw, work) };
        const drawn = withSetup(opened, parseSetup(JSON.parse(text)), lib, work);
        if (drawn.composite?.file) painted.set(p.setup.toLowerCase(), drawn);
        else notes.push(`The paint changed on ${path.win32.basename(p.setup)} couldn't be drawn (no mask set): drawn as the game has it.`);
      } catch (e) {
        notes.push(`The paint changed on ${path.win32.basename(p.setup)} couldn't be drawn (${e instanceof Error ? e.message : String(e)}): drawn as the game has it.`);
      }
    }
    paintKey = hash.digest("hex").slice(0, 12);
  }
  const live = painted.size ? (setup: string) => painted.get(setup.toLowerCase()) : undefined;
  const pngs = new Map<string, Map<string, string>>(); // mesh@appearance -> material -> png file
  const unkept = new Set<string>();
  if (render) {
    for (const key of new Set(shown.filter((p) => infos.has(p.mesh)).map((p) => `${p.mesh}@${p.appearance}`))) {
      const [mesh, appearance] = key.split("@");
      // Each picture is kept once, by its content (many meshes share the stickers' sheet), with a list per
      // mesh and appearance naming each material's (and the look's paint, when it has its own).
      const done = path.join(texturesDir, `${slug(path.win32.basename(mesh, ".mesh"), "mesh")}@${slug(appearance, "default")}_${createHash("sha1").update(key + paintKey).digest("hex").slice(0, 8)}.json`);
      const map = new Map<string, string>();
      // A kept render names the library it was drawn with; one drawn with no library, another game's, or before
      // 2026-12-12 (a plain list, no library named) is drawn again.
      const kept = fs.existsSync(done) ? (JSON.parse(fs.readFileSync(done, "utf8")) as { library?: string; materials?: Record<string, string> }) : undefined;
      if (kept?.materials && lib && kept.library === lib.key) {
        for (const [m, f] of Object.entries(kept.materials)) if (fs.existsSync(path.join(texturesDir, f))) map.set(m, path.join(texturesDir, f));
      } else {
        // EDGEmat's core says what it couldn't render through its log. A render with problems is drawn but not kept,
        // so the next draw tries again: EDGEweb's first run of FVa1 part B (2026-12-11) drew the Type-66's body
        // plain, the reopened car red, and the plain one would otherwise have stayed until the car was reopened.
        const problems: string[] = [];
        try {
          const r = await renderMaterials(
            bridge!,
            lib,
            path.join(texturesDir, "_work"),
            { mesh, appearance },
            (l) => {
              problems.push(l);
              log(`  ${path.win32.basename(mesh)} @${appearance}: ${l}`);
            },
            live,
          );
          fs.mkdirSync(texturesDir, { recursive: true });
          const list: Record<string, string> = {};
          for (const [m, out] of Object.entries(r)) {
            if (!out.baseColor) continue;
            const f = `${createHash("sha1").update(out.baseColor).digest("hex").slice(0, 16)}.png`;
            if (!fs.existsSync(path.join(texturesDir, f))) fs.writeFileSync(path.join(texturesDir, f), out.baseColor);
            list[m] = f;
            map.set(m, path.join(texturesDir, f));
          }
          log(`  ${path.win32.basename(mesh)} @${appearance}: ${Object.keys(list).length} materials rendered${lib ? "" : " without EDGEmat's library (layered paint plain), not kept"}${problems.length ? `, ${problems.length} problem(s), not kept` : ""}`);
          if (problems.length) unkept.add(path.win32.basename(mesh));
          else if (lib) fs.writeFileSync(done, JSON.stringify({ library: lib.key, materials: list }));
          else fs.rmSync(done, { force: true });
        } catch (e) {
          unkept.add(path.win32.basename(mesh));
          log(`  ${path.win32.basename(mesh)} @${appearance}: not rendered (${e instanceof Error ? e.message : String(e)})`);
        }
      }
      pngs.set(key, map);
    }
    fs.rmSync(path.join(texturesDir, "_work"), { recursive: true, force: true });
  }

  // 3. The car, whole.
  const doc = new Document().setLogger(quiet);
  doc.createBuffer();
  const scene = doc.createScene(look.appLook);
  const car = doc.createNode(vehicle.title);
  scene.addChild(car);
  const sources = new Map<string, Document>();
  const copies = new Map<string, Map<number, Primitive[]>>(); // mesh -> submesh -> primitives in doc
  const materials = new Map<string, Material>();
  const textures = new Map<string, Texture>();
  let drawn = 0;
  const renderedParts = new Set<string>();
  for (const part of shown) {
    const info = infos.get(part.mesh);
    if (!info) continue;
    let byChunk = copies.get(part.mesh);
    if (!byChunk) {
      const src = sources.get(part.mesh) ?? (await io.read(glbOf(part.mesh)));
      sources.set(part.mesh, src);
      byChunk = new Map();
      for (const node of src.getRoot().listNodes()) {
        const m = node.getMesh();
        const named = m ? /^submesh_(\d+)_LOD_(\d+)$/i.exec(m.getName() || node.getName()) : null;
        if (!m || !named) continue;
        const prims = m.listPrimitives();
        const map = copyToDocument(doc, src, prims);
        byChunk.set(Number(named[1]), prims.map((p) => map.get(p) as Primitive));
      }
      copies.set(part.mesh, byChunk);
    }
    const chunks = info.appearances.get(part.appearance) ?? info.appearances.get("default") ?? [...info.appearances.values()][0] ?? [];
    const mesh = doc.createMesh(part.component);
    for (const [n, prims] of byChunk) {
      if (!shows(part.chunkMask, n)) continue;
      const entry = chunks[n] ?? "";
      const png = pngs.get(`${part.mesh}@${part.appearance}`)?.get(entry);
      const key = `${part.mesh}@${part.appearance}@${entry}`;
      let mat = materials.get(key);
      if (!mat) {
        const kind = plainKind(info.bases.get(entry) ?? "", entry);
        const made = doc.createMaterial(entry || "default").setMetallicFactor(kind.metal).setRoughnessFactor(kind.rough);
        if (png) {
          const tex = textures.get(png) ?? doc.createTexture(path.basename(png, ".png")).setImage(new Uint8Array(fs.readFileSync(png))).setMimeType("image/png");
          textures.set(png, tex);
          made.setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]);
          if (kind.blend) made.setAlphaMode(/glass|window/i.test(entry) ? "BLEND" : "MASK").setAlphaCutoff(0.5);
        } else {
          made.setBaseColorFactor(kind.color);
          if (kind.blend) made.setAlphaMode("BLEND");
        }
        if (kind.blend) made.setDoubleSided(true);
        materials.set(key, made);
        mat = made;
      }
      if (png) renderedParts.add(part.component);
      for (const p of prims) {
        const c = p.clone().setMaterial(mat);
        c.setAttribute("COLOR_0", null); // the game's vertex colors are shader data, not colors
        mesh.addPrimitive(c);
      }
    }
    if (!mesh.listPrimitives().length) {
      mesh.dispose();
      continue;
    }
    const node: Node = doc.createNode(part.component).setMesh(mesh).setTranslation(toGltfP(part.at.p)).setRotation(toGltfQ(part.at.q));
    if (part.scale) node.setScale([part.scale[0], part.scale[2], part.scale[1]]);
    car.addChild(node);
    drawn++;
  }
  if (!drawn) throw new VehicleError(`Nothing of ${vehicle.title}'s look ${plainLook(look)} could be drawn.`);
  // The look's decals: each patch in the car's space, drawn with the decal's picture (alpha blended), else a flat tint.
  const buffer = doc.getRoot().listBuffers()[0];
  for (const d of look.decals ?? []) {
    if (look.parts.find((p) => p.component === d.part)?.off) continue;
    const file = onDisk(raw, d.patch);
    if (!fs.existsSync(file)) continue;
    const src = (await io.read(file)).getRoot().listMeshes()[0]?.listPrimitives()[0];
    if (!src) continue;
    const prim = doc.createPrimitive();
    for (const sem of src.listSemantics()) {
      const a = src.getAttribute(sem)!;
      prim.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(a.getArray()!.slice()).setBuffer(buffer));
    }
    const idx = src.getIndices();
    if (idx) prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(idx.getArray()!.slice()).setBuffer(buffer));
    const mat = doc.createMaterial(`${look.appLook}_${d.id}`).setAlphaMode("BLEND").setMetallicFactor(0).setRoughnessFactor(0.8);
    const pic = d.picture ? onDisk(raw, d.picture) : undefined;
    if (pic && fs.existsSync(pic)) mat.setBaseColorTexture(doc.createTexture(`${look.appLook}_${d.id}`).setImage(new Uint8Array(fs.readFileSync(pic))).setMimeType("image/png"));
    else mat.setBaseColorFactor([0.9, 0.2, 0.6, 0.8]);
    car.addChild(doc.createNode(d.id).setMesh(doc.createMesh(d.id).addPrimitive(prim.setMaterial(mat))));
  }
  await doc.transform(unpartition(), prune({ keepAttributes: true }));
  const view = path.join(raw, "view.glb");
  await io.write(view, doc);
  vehicle.shown = look.name;
  vehicle.shownKey = lookKey(look);
  fs.writeFileSync(vehicleFile(raw), JSON.stringify(vehicle, null, 2));
  const off = look.parts.filter((p) => p.off).map((p) => p.name);
  if (off.length) notes.push(`Turned off in this look: ${off.join(", ")}.`);
  if (unkept.size) notes.push(`${unkept.size} mesh${unkept.size === 1 ? "'s" : "es'"} materials had problems rendering (the log names them): drawn as far as they went, and drawn again next time this look is shown.`);
  if (render && renderedParts.size < drawn) notes.push(`${drawn - renderedParts.size} part${drawn - renderedParts.size === 1 ? "" : "s"} in plain colors: their materials couldn't be rendered.`);
  notes.push("The colors are EDGEmat's rendering of the game's materials, close but not exact; the game's own show in the game.");
  return { view, look: look.name, parts: drawn, rendered: renderedParts.size, notes, library };
}

/**
 * The game's mask set with a look's weathered layers in place, for drawing. Copied whole into its own folder, since
 * EDGEmat's drawing names its cached picture by the set's first file; each weathered mask at the drawing's size.
 */
export function weatheredMasks(masks: MaskSet, w: CarWeathering, raw: string, dir: string): MaskSet {
  const key = createHash("sha1").update(JSON.stringify(w)).digest("hex").slice(0, 12);
  const out = path.join(dir, "weathered", key);
  fs.mkdirSync(out, { recursive: true });
  const files = masks.files.map((f, i) => {
    const to = path.join(out, `${i}.png`);
    const mine = w.layers.find((l) => l.layer === i);
    const file = mine ? onDisk(raw, mine.file) : undefined;
    if (file && fs.existsSync(file)) {
      const p = decode(fs.readFileSync(file), "image/png");
      fs.writeFileSync(to, encodePng(p.width === MaskSize && p.height === MaskSize ? p : resize(p, MaskSize, MaskSize)));
    } else fs.copyFileSync(f, to);
    return to;
  });
  return { ...masks, name: `${masks.name}_${key}`, files };
}

/** A look as it stands (its parts, paint, weathering and decals), to tell whether the view still shows it. */
export const lookKey = (look: VehicleLook) => createHash("sha1").update(JSON.stringify(look)).digest("hex").slice(0, 12);

/** Whether view.glb shows this look as it stands now; else it is to be drawn again before working on its shape. */
export const viewIsCurrent = (folder: string, v: VehicleRecord, look: VehicleLook) => v.shown === look.name && v.shownKey === lookKey(look) && fs.existsSync(path.join(rawOf(folder), "view.glb"));

/** The parts of the look shown, grouped, in plain words, for the Desk and fab_vehicle. */
export function describeLook(v: VehicleRecord, lookName?: string): { look: string; groups: Record<VehicleGroup, string[]> } {
  const look = findLook(v, lookName ?? v.shown) ?? v.looks[0];
  const groups: Record<VehicleGroup, string[]> = { body: [], glass: [], wheels: [], lights: [], interior: [], extras: [] };
  for (const p of look.parts) if (!p.off) groups[p.group].push(p.name);
  return { look: look.name, groups };
}

export { nameOf as vehicleName, rawOf as vehicleRaw, readJson as readGameJson, handlesOf };
