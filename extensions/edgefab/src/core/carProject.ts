// FVa3 (plan.md, "FVa in stages"): one of the modder's car looks into a REDcode project, the game's files left as they
// are. Read on the Quadra Type-66 (game 2.5, 2026-12-14) and written as ArchiveXL's resource patching and TweakXL ask:
//
// | What | Written |
// |---|---|
// | The look | An .app of EDGEfab's own holding one look: a copy of the game look it was made from, each part showing what the
// |          | modder's look shows (its mesh appearance, its chunk mask; a part turned off hidden), the decals as components |
// | The paint | Each changed setup as an .mlsetup of the look's own; a weathered mask set as an .mlmask (every layer at the |
// |           | set's largest size, REDbridge #29) |
// | The meshes | A patch mesh per game mesh whose paint changed: a new appearance whose paint entries are new materials (copies |
// |            | of the game's pointing at the look's setup and mask). ArchiveXL adds it to the game's mesh (appearances only, |
// |            | new material names: the RedModding wiki, "ArchiveXL: patching appearances", ArchiveXL 1.14) |
// | The decals | Each a mesh of its own, in its part's space, bound to the part (it moves with a door), on the decal's .mi |
// | The car | An .ent patch holding the looks' entries; ArchiveXL adds them to the game's .ent |
// | The record | A Vehicle record copied from the car's ($base) naming the look, its name in the game through ArchiveXL's |
// |            | onscreens; on the list of cars V can own (Vehicle.vehicle_list.list), as EDGEhack writes its records |
//
// REDbridge rebuilds an .app look's compiledData from its components on write (checked 2026-12-14). Seen in
// the game 2026-12-15 (FVa4, on the Type-66): the patches, the look's .app, the record, the phone's list. Unverified: the
// paint shop with a look it doesn't know, a part off that has collision, how far out the far levels show the game's dust.

import * as fs from "node:fs";
import * as path from "node:path";
import { randomBytes } from "node:crypto";
import { NodeIO } from "@gltf-transform/core";
import { bridgeOver, meshMaterials, type BridgeCall, type MaterialUse } from "@edgemodders/edgemat-core";
import { DefaultTemplate, fitMesh, onDisk, toGame, type ProjectFolders } from "./addToProject";
import { slug } from "./config";
import { decode, encodePng } from "./pixels";
import { quiet } from "./quiet";
import { upscale } from "./weather";
import { findLook, handlesOf, plainLook, readGameJson, readVehicleItem, vehicleRaw, VehicleError, type Place, type VehicleLook, type VehiclePart, type VehicleRecord } from "./vehicle";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const rp = (v: string, flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: flags });
const val = (x: Json) => (x && typeof x === "object" && "$value" in x ? x.$value : x);
const AllBits = "18446744073709551615";

export interface CarAddRequest {
  /** The car on the Desk (<name>.vehicle.asset). */
  folder: string;
  /** One of the modder's looks, by its name or words. */
  look: string;
  project: ProjectFolders;
  call: BridgeCall;
  /** The mod's own folder under source\archive; default the project's name. */
  mod?: string;
  /** The car's name in the game for this look; default the car's name with the look's ("Type-66 "Night Rider""). */
  title?: string;
  /** Write the script that makes the car V's when a save loads (redscript); default as the look was added before, else
   *  true. False: the car is in the game, and V gets it some other way (a shop, a quest, a script of the modder's). */
  unlock?: boolean;
  log?: (line: string) => void;
}

export interface CarAddResult {
  /** Whether the mod's script makes the car V's when a save loads. */
  unlock: boolean;
  /** The look's name in the game's .ent, which a spawn names. */
  appearance: string;
  /** The Vehicle record, when the car was opened from one. */
  record?: string;
  title: string;
  /** Game paths: the look's own .app, the .ent patch, the patch meshes, the decals' meshes. */
  app: string;
  entity: string;
  patches: { patch: string; target: string }[];
  decals: string[];
  /** The record of this add, in source\raw. */
  recordFile: string;
  /** Every file written for this look, relative to the project folder; and the shared ones (.xl, YAML, texts). */
  files: string[];
  shared: string[];
  replaced: boolean;
  notes: string[];
}

export class CarAddError extends Error {}

/** One look's add, beside its files in source\raw: what the shared files (.xl, YAML, texts, .ent patch) are made from. */
interface CarLookRecord {
  kind: "car-look";
  format: 1;
  car: string;
  vehicle?: string;
  ent: string;
  look: string;
  appLook: string;
  from: string;
  title: string;
  record?: string;
  textKey?: string;
  /** False: added without the script that makes it V's. Absent on looks added before 2026-12-15: with it. */
  unlock?: boolean;
  app: string;
  entPatch: string;
  patches: { patch: string; target: string }[];
  decals: string[];
  files: string[];
  added: string;
}

/** The look's names, as the project writes them. */
function namesOf(v: VehicleRecord, look: VehicleLook, mod: string) {
  const car = slug(path.win32.basename(v.ent, ".ent"), "car");
  const base = toGame(mod, "vehicles", car);
  return {
    car,
    base,
    folder: toGame(base, look.appLook),
    /** Unique among the mesh's appearances and materials, and other mods' patches of the same mesh. */
    tag: `${mod}_${look.appLook}`,
    record: v.record ? `${v.record}_${mod}_${look.appLook}` : undefined,
    textKey: `EDGEfab-${mod}-${car}-${look.appLook}-name`,
    recordFile: toGame(base, `${look.appLook}.edgefab.json`),
  };
}

/** The car's name in the game for a look: the car's own name without its look's ("Type-66"), then the look's. */
export function carLookTitle(v: VehicleRecord, look: VehicleLook): string {
  const model = v.title.replace(/\s*["“].*$/, "").trim() || v.title;
  return `${model} "${look.made?.title ?? plainLook(look)}"`;
}

// ---- small JSON pieces ---------------------------------------------------------------------------------------------

/** A handle id no handle in the file uses yet, counting up from there. */
function handleIds(json: Json): () => string {
  let next = Math.max(0, ...[...JSON.stringify(json).matchAll(/"Handle(?:Ref)?Id":\s*"(\d+)"/g)].map((m) => Number(m[1]))) + 1;
  return () => String(next++);
}

const componentId = () => BigInt("0x" + randomBytes(8).toString("hex")).toString();

const setValue = (values: Json[], key: string, type: string, gamePath: string) => {
  const kv = values.find((x) => x && key in x);
  if (kv) kv[key] = rp(gamePath);
  else values.push({ $type: type, [key]: rp(gamePath) });
};

/** A part's component, from the .app look: off parts hidden, the rest showing what the modder's look shows. */
function fitComponent(c: Json, part: VehiclePart, appearance: string, notes: string[]): void {
  if (part.off) {
    // Hidden by its chunk mask, none of its submeshes drawn. Not by isEnabled: the game switched the Type-66's roof flag
    // back on as the car spawned (FVa4's first run). A part with collision keeps it (unverified in the game).
    c.chunkMask = "0";
    return;
  }
  if ("isEnabled" in c && Number(c.isEnabled) === 0) notes.push(`${part.name} is off in the game's look; left off.`);
  c.meshAppearance = cn(appearance);
  c.chunkMask = part.chunkMask ?? AllBits;
}

// ---- geometry: a decal into its part's space -------------------------------------------------------------------------

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
const qconj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qrot = (q: Quat, v: Vec3): Vec3 => {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qconj(q));
  return [r[0], r[1], r[2]];
};

/**
 * A decal's patch (glTF axes, the car's space, as the view draws it) moved into its part's own space, so a mesh bound
 * to the part sits where the patch was and moves with the part (a door opening). glTF (Y up, -Z forward) to the game
 * (Z up, Y forward) is [x, -z, y]; WolvenKit's import turns glTF's axes into the game's.
 */
export async function patchInPart(patch: string, at: Place, out: string): Promise<void> {
  const io = new NodeIO().setLogger(quiet);
  const doc = await io.read(patch);
  const inv = qconj(at.q);
  const toPart = (g: Vec3, point: boolean): Vec3 => {
    const game: Vec3 = [g[0], -g[2], g[1]];
    const rel: Vec3 = point ? [game[0] - at.p[0], game[1] - at.p[1], game[2] - at.p[2]] : game;
    const l = qrot(inv, rel);
    return [l[0], l[2], -l[1]];
  };
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const [sem, point] of [["POSITION", true], ["NORMAL", false], ["TANGENT", false]] as const) {
        const a = prim.getAttribute(sem);
        if (!a) continue;
        const arr = new Float32Array(a.getArray()!);
        const size = a.getElementSize();
        for (let i = 0; i < arr.length; i += size) {
          const r = toPart([arr[i], arr[i + 1], arr[i + 2]], point);
          arr[i] = r[0];
          arr[i + 1] = r[1];
          arr[i + 2] = r[2];
        }
        a.setArray(arr);
      }
      // WolvenKit's import reads each submesh's material by name and its level of detail from the node's name.
      prim.setMaterial(doc.createMaterial("decal"));
    }
  }
  const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh());
  nodes.forEach((n, i) => {
    n.setName(`submesh_${String(i).padStart(2, "0")}_LOD_1`);
    n.getMesh()!.setName(n.getName());
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
}

// ---- the add ---------------------------------------------------------------------------------------------------------

export async function addCarLook(req: CarAddRequest): Promise<CarAddResult> {
  const log = req.log ?? (() => undefined);
  const v = readVehicleItem(req.folder);
  const look = findLook(v, req.look) ?? v.looks.find((l) => l.made && l.made.title.toLowerCase() === req.look.toLowerCase().trim());
  if (!look) throw new CarAddError(`${v.title} has no look ${req.look}. Its looks: ${v.looks.map(plainLook).join(", ")}.`);
  if (!look.made) throw new CarAddError(`${plainLook(look)} is one of the game's looks, already in the game. Make a look of your own from it (New Look from This One), then add that.`);
  const source = v.looks.find((l) => l.name === look.made!.from && !l.made);
  if (!source) throw new CarAddError(`${plainLook(look)} was made from ${look.made.from}, which the car no longer lists. Open the car again.`);
  const mod = slug(req.mod ?? req.project.name, "mod");
  const n = namesOf(v, look, mod);
  const title = (req.title ?? carLookTitle(v, look)).trim();
  const raw = vehicleRaw(req.folder);
  const notes: string[] = [];
  const written = new Set<string>();
  const rel = (f: string) => path.relative(req.project.dir, f);
  const write = async (gamePath: string, json: Json) => {
    const file = onDisk(req.project.archive, gamePath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await req.call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
    written.add(rel(file));
    return file;
  };
  const bridge = bridgeOver(req.call);
  const work = path.join(raw, "work", "project");
  fs.rmSync(work, { recursive: true, force: true });

  // Adding again: what the last add of this look wrote goes first, so nothing stale is packed.
  const recordFile = onDisk(req.project.raw, n.recordFile);
  const replaced = fs.existsSync(recordFile);
  let unlock = req.unlock;
  if (replaced) {
    try {
      const last = JSON.parse(fs.readFileSync(recordFile, "utf8")) as CarLookRecord;
      unlock ??= last.unlock;
      for (const f of last.files ?? []) {
        const file = path.resolve(req.project.dir, f);
        if (file.startsWith(path.resolve(req.project.dir) + path.sep)) fs.rmSync(file, { force: true });
      }
    } catch {
      notes.push("Couldn't read the last add's record, so its old files stay in the project.");
    }
  }

  try {
    // 1. The paint: each changed setup, as the look's own .mlsetup.
    const setups = new Map<string, string>(); // game setup, lowercase -> the look's
    for (const p of look.paints ?? []) {
      const file = path.join(raw, p.file);
      if (!fs.existsSync(file)) {
        notes.push(`The paint changed on ${path.win32.basename(p.setup)} is missing on the Desk (${p.file}): that paint goes in as the game has it.`);
        continue;
      }
      const to = toGame(n.folder, `${slug(path.win32.basename(p.setup, ".mlsetup"), "paint")}.mlsetup`);
      log(`writing the paint ${path.win32.basename(to)}`);
      await write(to, JSON.parse(fs.readFileSync(file, "utf8")));
      setups.set(p.setup.toLowerCase(), to);
    }

    // 2. Weathered mask sets: the game's layers with the taken ones replaced, every layer at the set's largest size.
    const masks = new Map<string, string>(); // game mask set, lowercase -> the look's
    for (const w of look.weathering ?? []) {
      log(`writing the weathered mask set ${path.win32.basename(w.mask)}`);
      const archive = path.join(work, "archive");
      const exported = path.join(work, "raw");
      const maskFile = path.join(archive, w.mask);
      fs.mkdirSync(path.dirname(maskFile), { recursive: true });
      await req.call("archive.extract", { path: w.mask, outFile: maskFile });
      const done = (await req.call("project.export", { file: maskFile, archiveDir: archive, rawDir: exported, options: null })) as { written?: string[] };
      const list = (done.written ?? []).find((f) => f.toLowerCase().endsWith(".masklist"));
      if (!list) throw new CarAddError(`REDbridge couldn't export the game's mask set ${w.mask}.`);
      const listFile = path.join(exported, list);
      const layers = fs.readFileSync(listFile, "utf8").split(/\r?\n/).filter(Boolean).map((f) => path.join(path.dirname(listFile), f));
      const name = slug(path.win32.basename(w.mask, ".mlmask"), "mask");
      const mask = toGame(n.folder, `${name}.mlmask`);
      const toRaw = onDisk(req.project.raw, n.folder);
      const layerDir = path.join(toRaw, `${name}_layers`);
      fs.rmSync(layerDir, { recursive: true, force: true });
      fs.mkdirSync(layerDir, { recursive: true });
      const names: string[] = [];
      layers.forEach((from, i) => {
        const taken = w.layers.find((l) => l.layer === i);
        const src = taken ? path.join(raw, taken.file) : from;
        if (!fs.existsSync(src)) throw new CarAddError(`The weathering's mask for layer ${i} is missing (${src}).`);
        const pic = decode(fs.readFileSync(src), "image/png");
        // Named _0, _1, ...: WolvenKit adds a white layer 0 of its own when the first file's name doesn't end in _0.
        const out = `${name}_layers/${name}_${i}.png`;
        fs.writeFileSync(path.join(toRaw, out), encodePng(pic.width === w.size && pic.height === w.size ? pic : upscale(pic, w.size)));
        names.push(out);
        written.add(rel(path.join(toRaw, out)));
      });
      const masklist = path.join(toRaw, `${name}.masklist`);
      fs.writeFileSync(masklist, names.join("\n"));
      written.add(rel(masklist));
      await req.call("project.import", { file: masklist, rawDir: req.project.raw, archiveDir: req.project.archive });
      if (!fs.existsSync(onDisk(req.project.archive, mask))) throw new CarAddError(`REDbridge didn't make the weathered mask set ${mask}.`);
      written.add(rel(onDisk(req.project.archive, mask)));
      masks.set(w.mask.toLowerCase(), mask);
      if (w.lods?.length) notes.push(`The far levels of detail read ${w.lods.map((m) => path.win32.basename(m)).join(", ")}, the game's: far away, the weathering's surfaces show through the game's own dust masks.`);
    }

    // 3. The meshes whose paint changed: a patch each, a new appearance on new materials.
    const shown = look.parts.filter((p) => !p.off);
    const meshUse = new Map<string, MaterialUse[]>(); // mesh@appearance -> materials
    const patchAppearance = new Map<string, string>(); // mesh@appearance -> the patch's appearance name
    const byMesh = new Map<string, Set<string>>(); // mesh -> its appearances to patch
    for (const p of shown) {
      const key = `${p.mesh}@${p.appearance}`;
      if (meshUse.has(key)) continue;
      let mats: MaterialUse[] = [];
      try {
        mats = (await meshMaterials(bridge, p.mesh, p.appearance))[0]?.materials ?? [];
      } catch {
        // A mesh EDGEmat can't read keeps its appearance.
      }
      meshUse.set(key, mats);
      if (mats.some((m) => (m.setup && setups.has(m.setup.toLowerCase())) || (m.mask && masks.has(m.mask.toLowerCase())))) {
        const set = byMesh.get(p.mesh) ?? new Set<string>();
        set.add(p.appearance);
        byMesh.set(p.mesh, set);
      }
    }
    const patches: { patch: string; target: string }[] = [];
    for (const [mesh, appearances] of byMesh) {
      log(`patching ${path.win32.basename(mesh)}`);
      const json = await readGameJson(req.call, mesh, work);
      const m = json.Data.RootChunk;
      const entries: Json[] = m.materialEntries ?? [];
      const local: Json[] = m.localMaterialBuffer?.materials ?? (m.preloadLocalMaterialInstances ?? []).map((h: Json) => h.Data);
      const external: Json[] = m.externalMaterials ?? [];
      const sample: Json = local[0];
      const mats: Json[] = [];
      const newEntries: Json[] = [];
      const renamed = new Map<string, string>();
      const apps: Json[] = [];
      for (const a of appearances) {
        const src = (m.appearances as Json[]).find((x) => val(x.Data?.name) === a);
        if (!src) throw new CarAddError(`${path.win32.basename(mesh)} has no appearance ${a}.`);
        for (const use of meshUse.get(`${mesh}@${a}`) ?? []) {
          const setup = use.setup ? setups.get(use.setup.toLowerCase()) : undefined;
          const mask = use.mask ? masks.get(use.mask.toLowerCase()) : undefined;
          if ((!setup && !mask) || renamed.has(use.name)) continue;
          const e = entries.find((x) => val(x.name) === use.name);
          if (!e) continue;
          const isLocal = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
          // A local material copied whole; an external one (an .mi) as a local instance over it.
          const inst: Json = isLocal
            ? structuredClone(local[e.index])
            : { ...(sample ? structuredClone(sample) : { $type: "CMaterialInstance", cookingPlatform: "PLATFORM_None", enableMask: 0, metadata: null, resourceVersion: 4, audioTag: cn("None") }), baseMaterial: rp(val(external[e.index]?.DepotPath) ?? ""), values: [] };
          inst.values ??= [];
          if (setup) setValue(inst.values, "MultilayerSetup", "rRef:Multilayer_Setup", setup);
          if (mask) setValue(inst.values, "MultilayerMask", "rRef:Multilayer_Mask", mask);
          const name = `${n.tag}__${use.name}`;
          renamed.set(use.name, name);
          newEntries.push({ $type: "CMeshMaterialEntry", index: mats.length, isLocalInstance: 1, name: cn(name) });
          mats.push(inst);
        }
        const app = structuredClone(src);
        const name = `${n.tag}__${a}`;
        app.Data.name = cn(name);
        app.Data.chunkMaterials = ((src.Data.chunkMaterials ?? []) as Json[]).map((c) => cn(renamed.get(val(c)) ?? val(c)));
        apps.push(app);
        patchAppearance.set(`${mesh}@${a}`, name);
      }
      // What ArchiveXL needs of a patch: the new appearances and their materials, no shape (the wiki's patch mesh).
      m.appearances = apps;
      m.materialEntries = newEntries;
      m.localMaterialBuffer = { ...(m.localMaterialBuffer ?? {}), materials: mats, rawData: null, rawDataHeaders: [] };
      m.preloadLocalMaterialInstances = [];
      m.localMaterialInstances = [];
      m.externalMaterials = [];
      m.preloadExternalMaterials = [];
      m.renderResourceBlob = null;
      m.parameters = [];
      delete m.lodLevelInfo;
      const patch = toGame(n.folder, path.win32.basename(mesh));
      await write(patch, json);
      patches.push({ patch, target: mesh });
    }

    // 4. The decals: each a mesh of its own in its part's space.
    const decalComponents: Json[] = [];
    const decalMeshes: string[] = [];
    for (const d of look.decals ?? []) {
      const part = look.parts.find((p) => p.component === d.part);
      if (!part || part.off) {
        if (part?.off) notes.push(`The decal ${d.title} is on ${part.name}, which is off in this look: left out.`);
        continue;
      }
      const file = path.join(raw, d.patch);
      if (!fs.existsSync(file)) {
        notes.push(`The decal ${d.title}'s patch is missing on the Desk: left out.`);
        continue;
      }
      log(`making the decal ${d.title} on ${part.name}`);
      const meshPath = toGame(n.folder, "decals", `${d.id}.mesh`);
      const glb = onDisk(req.project.raw, meshPath.replace(/\.mesh$/, ".glb"));
      await patchInPart(file, part.at, glb);
      written.add(rel(glb));
      const meshFile = onDisk(req.project.archive, meshPath);
      fs.rmSync(meshFile, { force: true });
      const imported = (await req.call("project.import", { file: glb, rawDir: req.project.raw, archiveDir: req.project.archive, keep: false, template: DefaultTemplate })) as { ok: boolean; mesh?: { glbMaterials?: string[] } };
      if (!imported?.ok || !fs.existsSync(meshFile)) throw new CarAddError(`REDbridge did not import the decal ${d.title}'s mesh.`);
      const read = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
      if (!read?.json) throw new CarAddError(`REDbridge could not read the decal ${d.title}'s mesh.`);
      const mj = JSON.parse(read.json);
      const subs = imported.mesh?.glbMaterials?.length ? imported.mesh.glbMaterials : ["decal"];
      fitMesh(mj, ["decal"], subs.map(() => "decal"), "none");
      const inst = mj.Data.RootChunk.localMaterialBuffer?.materials?.[0] ?? mj.Data.RootChunk.preloadLocalMaterialInstances?.[0]?.Data;
      inst.baseMaterial = rp(d.mi);
      inst.values = [];
      await write(meshPath, mj);
      decalMeshes.push(meshPath);
      decalComponents.push({ d, part, mesh: meshPath });
    }

    // 5. The look's own .app: the game look it was made from, each part as the modder's look shows it.
    log(`writing the look's .app`);
    const appJson = await readGameJson(req.call, source.app, work);
    const appRoot = appJson.Data.RootChunk;
    const all: Json[] = appRoot.appearances ?? [];
    const own = all.find((a) => val(a.Data?.name) === source.appLook);
    if (!own) throw new CarAddError(`${source.app} has no look ${source.appLook}.`);
    const lookJson = structuredClone(own);
    // A look built on another (parentAppearance) is made whole: the parent's components under its own.
    const chain: Json[] = [];
    for (let p = val(own.Data.parentAppearance), k = 0; p && p !== "None" && k < 8; k++) {
      const parent = all.find((a) => val(a.Data?.name) === p);
      if (!parent) break;
      chain.unshift(parent);
      p = val(parent.Data.parentAppearance);
    }
    if (chain.length) {
      const names = new Set(((lookJson.Data.components ?? []) as Json[]).map((c) => val(c.name)));
      for (const parent of chain.reverse()) for (const c of (structuredClone(parent.Data.components ?? []) as Json[])) if (!names.has(val(c.name))) { lookJson.Data.components.push(c); names.add(val(c.name)); }
      lookJson.Data.parentAppearance = cn("None");
    }
    // Handles the look points at outside itself are copied in (the Type-66's look has none: checked 2026-12-14).
    const handles = handlesOf(appJson);
    const inside = new Set<string>();
    const walk = (x: Json, f: (o: Json) => void) => {
      if (Array.isArray(x)) x.forEach((y) => walk(y, f));
      else if (x && typeof x === "object") {
        f(x);
        for (const k of Object.keys(x)) walk(x[k], f);
      }
    };
    walk(lookJson, (o) => { if (o.HandleId != null) inside.add(String(o.HandleId)); });
    const nextId = handleIds(appJson);
    walk(lookJson, (o) => {
      if (o.HandleRefId != null && !inside.has(String(o.HandleRefId))) {
        const data = handles.get(String(o.HandleRefId));
        if (data) {
          const id = nextId();
          delete o.HandleRefId;
          o.HandleId = id;
          o.Data = structuredClone(data);
          inside.add(id);
        }
      }
    });
    lookJson.Data.name = cn(look.appLook);
    const components: Json[] = lookJson.Data.components ?? [];
    const inApp = new Set<string>();
    for (const c of components) {
      const part = look.parts.find((p) => p.component === val(c.name));
      if (!part) continue;
      inApp.add(part.component);
      fitComponent(c, part, patchAppearance.get(`${part.mesh}@${part.appearance}`) ?? part.appearance, notes);
    }
    // Parts the .ent holds, not the .app, can't change per look.
    const sourceParts = new Map(source.parts.map((p) => [p.component, p]));
    const fixed = look.parts.filter((p) => !inApp.has(p.component)).filter((p) => {
      const s = sourceParts.get(p.component);
      return !s || !!s.off !== !!p.off || s.appearance !== p.appearance || s.chunkMask !== p.chunkMask || patchAppearance.has(`${p.mesh}@${p.appearance}`);
    });
    if (fixed.length) notes.push(`${fixed.map((p) => p.name).join(", ")} ${fixed.length === 1 ? "is" : "are"} part of the car's .ent, not its looks: ${fixed.length === 1 ? "it shows" : "they show"} as the game has ${fixed.length === 1 ? "it" : "them"} in every look.`);
    // The decals, each bound to its part, as the game's stickers are.
    const sticker = components.find((c) => c.$type === "entMeshComponent" && /sticker/i.test(String(val(c.name))));
    for (const { d, part, mesh } of decalComponents) {
      const c: Json = sticker ? structuredClone(sticker) : {
        $type: "entMeshComponent", LODMode: "Appearance", autoHideDistance: 0, castLocalShadows: "Never", castRayTracedGlobalShadows: "Never",
        castRayTracedLocalShadows: "Default", castShadows: "Never", forceLODLevel: -1, forcedLodDistance: "Default", isReplicable: 0,
        motionBlurScale: 1, navigationImpact: { $type: "NavGenNavigationSetting", navmeshImpact: "Ignored" }, numInstances: 0, objectTypeID: "ROT_Static",
        order: 0, overrideMeshNavigationImpact: 1, renderSceneLayerMask: "Default", renderingPlane: "RPl_Scene", version: 0,
        visualScale: { $type: "Vector3", X: 1, Y: 1, Z: 1 },
      };
      Object.assign(c, {
        id: componentId(),
        isEnabled: 1,
        chunkMask: AllBits,
        name: cn(`${n.tag}_${d.id}`),
        mesh: rp(mesh),
        meshAppearance: cn("default"),
        localTransform: { $type: "WorldTransform", Orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 }, Position: { $type: "WorldPosition", x: { $type: "FixedPoint", Bits: 0 }, y: { $type: "FixedPoint", Bits: 0 }, z: { $type: "FixedPoint", Bits: 0 } } },
        parentTransform: {
          HandleId: nextId(),
          Data: {
            $type: "entHardTransformBinding",
            bindName: cn(part.component),
            enableMask: { $type: "entTagMask", excludedTags: { $type: "redTagList", tags: [cn("NoBinding")] }, hardTags: { $type: "redTagList", tags: [] }, softTags: { $type: "redTagList", tags: [] } },
            enabled: 1,
            slotName: cn("None"),
          },
        },
      });
      delete c.HandleId;
      components.push(c);
    }
    lookJson.Data.components = components;
    const deps: Json[] = lookJson.Data.resolvedDependencies ?? [];
    for (const m of decalMeshes) deps.push(rp(m, "Soft"));
    lookJson.Data.resolvedDependencies = deps;
    appRoot.appearances = [lookJson];
    const app = toGame(n.folder, `${look.appLook}.app`);
    await write(app, appJson);
    if (val(lookJson.Data.proxyMesh?.DepotPath) && val(lookJson.Data.proxyMesh.DepotPath) !== "0") notes.push(`Far away the game draws a stand-in of the whole car (its proxy mesh), ${plainLook(source)}'s: it shows that look's colors until the car is close.`);

    // 6. The record of this add; then the files every look of the project shares, made from all the records.
    const record: CarLookRecord = {
      kind: "car-look",
      format: 1,
      car: v.title,
      ...(v.record ? { vehicle: v.record } : {}),
      ent: v.ent,
      look: look.name,
      appLook: look.appLook,
      from: source.name,
      title,
      ...(n.record ? { record: n.record, textKey: n.textKey, unlock: unlock ?? true } : {}),
      app,
      entPatch: toGame(n.base, `${n.car}.ent`),
      patches,
      decals: decalMeshes,
      files: [...written, rel(recordFile)],
      added: new Date().toISOString(),
    };
    fs.mkdirSync(path.dirname(recordFile), { recursive: true });
    fs.writeFileSync(recordFile, JSON.stringify(record, null, 2));
    const shared = await writeShared(req.project, req.call, work, [mod]);
    if (!n.record) notes.push(`${v.title} was opened from its .ent, not a record, so no record names the look: spawn the car by its .ent and the look ${look.name}.`);
    else if (record.unlock) notes.push(`In the game it's ${n.record} ("${title}"). The mod's script makes it V's when a save loads: it's in the phone's vehicle list from then on, and stays V's in that save.`);
    else notes.push(`In the game it's ${n.record} ("${title}"), on the list of cars V can own. Nothing in the mod gives it to V: the game has to be told (VehicleSystem.EnablePlayerVehicle with that record), by a script or a quest of yours.`);
    notes.push(`Needs ArchiveXL 1.14 or later and TweakXL${record.unlock ? ", and redscript for the script" : ""}.`);
    return {
      unlock: !!record.unlock,
      appearance: look.name,
      ...(n.record ? { record: n.record } : {}),
      title,
      app,
      entity: record.entPatch,
      patches,
      decals: decalMeshes,
      recordFile,
      files: record.files,
      shared,
      replaced,
      notes,
    };
  } finally {
    fs.rmSync(path.join(raw, "work"), { recursive: true, force: true });
  }
}

// ---- the files the looks share ---------------------------------------------------------------------------------------

/** Every car look EDGEfab put in the project, from the records beside their files. */
export function carLooksInProject(project: ProjectFolders): (CarLookRecord & { file: string })[] {
  const out: (CarLookRecord & { file: string })[] = [];
  let mods: string[] = [];
  try {
    mods = fs.readdirSync(project.raw);
  } catch {
    return out;
  }
  for (const mod of mods) {
    const cars = path.join(project.raw, mod, "vehicles");
    if (!fs.existsSync(cars)) continue;
    for (const car of fs.readdirSync(cars)) {
      const dir = path.join(cars, car);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".edgefab.json"))) {
        try {
          const r = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as CarLookRecord;
          if (r.kind === "car-look") out.push({ ...r, file: path.join(dir, f) });
        } catch {
          // a record EDGEfab can't read names nothing
        }
      }
    }
  }
  return out.sort((a, b) => a.file.localeCompare(b.file));
}

const xlFile = (project: ProjectFolders) => path.join(project.dir, "source", "resources", `${slug(project.name, "mod")}.edgefab.archive.xl`);
const yamlFile = (project: ProjectFolders, mod: string) => path.join(project.dir, "source", "resources", "r6", "tweaks", mod, "edgefab_cars.yaml");
const scriptFile = (project: ProjectFolders, mod: string) => path.join(project.dir, "source", "resources", "r6", "scripts", mod, "edgefab_cars.reds");
const textsPath = (mod: string) => toGame(mod, "edgefab", "onscreens.en-us.json");

/**
 * The .ent patches, the .xl, the texts and the YAML, made again from every car look's record, so a second look or a
 * second car joins the first and a look taken out leaves nothing behind. Files of EDGEfab's own: no other tool's .xl,
 * onscreens file or YAML is touched (as EDGEhack does since its #4).
 */
export async function writeShared(project: ProjectFolders, call: BridgeCall, work: string, extraMods: string[] = []): Promise<string[]> {
  const looks = carLooksInProject(project);
  const out: string[] = [];
  const rel = (f: string) => path.relative(project.dir, f);

  // The .ent patches: one per car, the looks' entries in it.
  const byEnt = new Map<string, (CarLookRecord & { file: string })[]>();
  for (const l of looks) byEnt.set(l.entPatch, [...(byEnt.get(l.entPatch) ?? []), l]);
  for (const [entPatch, ls] of byEnt) {
    const json = await readGameJson(call, ls[0].ent, work);
    const e = json.Data.RootChunk;
    const sample = (e.appearances ?? [])[0];
    e.appearances = ls.map((l) => ({ ...(sample ? structuredClone(sample) : { $type: "entTemplateAppearance" }), name: cn(l.look), appearanceName: cn(l.appLook), appearanceResource: rp(l.app, "Soft") }));
    // Only the looks: no components, dependencies or includes, so the patch adds nothing else to the car (checked:
    // REDbridge writes it as 835 bytes and reads it back with the one entry).
    e.components = [];
    e.resolvedDependencies = [];
    e.includes = [];
    const file = onDisk(project.archive, entPatch);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
    out.push(rel(file));
  }

  // The texts: each look's name in the game, in a file of EDGEfab's own per mod folder.
  const named = looks.filter((l) => l.record && l.textKey);
  const modOf = (l: CarLookRecord) => l.entPatch.split("\\")[0];
  const mods = [...new Set([...looks.map(modOf), ...extraMods])];
  for (const m of mods) {
    const mine = named.filter((l) => modOf(l) === m);
    const file = onDisk(project.archive, textsPath(m));
    if (!mine.length) {
      fs.rmSync(file, { force: true });
      prune(project.archive, path.dirname(file));
      continue;
    }
    const json = {
      Header: { WolvenKitVersion: "8.16.0", WKitJsonVersion: "0.0.9", GameVersion: 2500, DataType: "CR2W" },
      Data: {
        Version: 195,
        BuildVersion: 0,
        RootChunk: {
          $type: "JsonResource",
          cookingPlatform: "PLATFORM_None",
          root: {
            HandleId: "0",
            // primaryKey 0: ArchiveXL makes the key from the secondary key (EDGEhack's texts, passed in the game).
            Data: { $type: "localizationPersistenceOnScreenEntries", entries: mine.map((l) => ({ $type: "localizationPersistenceOnScreenEntry", femaleVariant: l.title, maleVariant: "", primaryKey: "0", secondaryKey: l.textKey })) },
          },
        },
      },
    };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
    out.push(rel(file));
  }

  // The .xl: the patches and the texts.
  const xl = xlFile(project);
  if (!looks.length) {
    fs.rmSync(xl, { force: true });
    prune(project.dir, path.dirname(xl));
  } else {
    // Each patch file and the game file it goes into; a car's .ent patch once, however many looks it holds.
    const patches = new Map<string, string>();
    for (const l of looks) {
      for (const p of l.patches) patches.set(p.patch, p.target);
      patches.set(l.entPatch, l.ent);
    }
    const lines = ["# Made by EDGEfab: its car looks. ArchiveXL's resource patching adds them to the game's files, which stay as they are.", "resource:", "  patch:"];
    for (const [patch, target] of patches) lines.push(`    ${patch}:`, `      - ${target}`);
    const texts = mods.filter((m) => named.some((l) => modOf(l) === m)).map(textsPath);
    if (texts.length === 1) lines.push("localization:", "  onscreens:", `    en-us: ${texts[0]}`);
    else if (texts.length > 1) lines.push("localization:", "  onscreens:", "    en-us:", ...texts.map((t) => `      - ${t}`));
    fs.mkdirSync(path.dirname(xl), { recursive: true });
    fs.writeFileSync(xl, lines.join("\n") + "\n");
    out.push(rel(xl));
  }

  // The records, one YAML per mod folder.
  for (const m of mods) {
    const mine = named.filter((l) => modOf(l) === m);
    const file = yamlFile(project, m);
    if (!mine.length) {
      fs.rmSync(file, { force: true });
      prune(project.dir, path.dirname(file));
      continue;
    }
    const text = [
      "# Made by EDGEfab: its car looks, each a car of its own copied from the game's ($base).",
      ...mine.flatMap((l) => [`${l.record}:`, `  $base: ${l.vehicle}`, `  appearanceName: ${l.look}`, `  displayName: LocKey#${l.textKey}`]),
      "Vehicle.vehicle_list.list:",
      ...mine.map((l) => `  - !append-once ${l.record}`),
    ].join("\n") + "\n";
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    out.push(rel(file));
  }

  // The script that makes each car V's, one per mod folder; a look added without it isn't in it.
  for (const m of mods) {
    const mine = named.filter((l) => modOf(l) === m && l.unlock !== false);
    const file = scriptFile(project, m);
    if (!mine.length) {
      fs.rmSync(file, { force: true });
      prune(project.dir, path.dirname(file));
      continue;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, unlockScript(m, mine.map((l) => ({ record: l.record!, title: l.title }))));
    out.push(rel(file));
  }
  return out;
}

/**
 * The redscript that makes a mod's cars V's: the list in TweakDB only says which cars V can own, so without it a player
 * has the car in the game and no way to it (FVa4, 2026-12-15). Runs as a save's V arrives; unlocks only a car V hasn't
 * got, so a car is given once and the phone isn't told again on each load; a record that isn't there (no TweakXL) is
 * left alone. Only what the game's own scripts have, since one script that doesn't compile stops every mod's: compiled
 * with the game's scc.exe by scripts/carunlock-check.mjs (GameInstance.GetSystemRequestsHandler, tried for a main menu
 * test, isn't there without Codeware). The class is named for the mod, since two mods may each have one.
 */
export function unlockScript(mod: string, cars: { record: string; title: string }[]): string {
  // A title goes in a comment: on one line.
  const plain = (s: string) => s.replace(/[\r\n]+/g, " ");
  return [
    "// Made by EDGEfab: gives V this mod's cars when a save loads, if V hasn't them yet (the phone's vehicle list).",
    "// EDGEfab writes this file again with each car look added or taken out. Needs redscript.",
    `public class EDGEfabCars_${mod} extends ScriptableSystem {`,
    "",
    "  private func OnPlayerAttach(request: ref<PlayerAttachRequest>) -> Void {",
    "    if !IsDefined(request.owner as PlayerPuppet) {",
    "      return;",
    "    }",
    ...cars.flatMap((c) => [`    // ${plain(c.title)}`, `    this.GiveOnce("${c.record}");`]),
    "  }",
    "",
    "  private final func GiveOnce(car: String) -> Void {",
    "    let id: TweakDBID = TDBID.Create(car);",
    "    if !IsDefined(TweakDBInterface.GetVehicleRecord(id)) {",
    "      return;",
    "    }",
    "    let vehicles: ref<VehicleSystem> = GameInstance.GetVehicleSystem(this.GetGameInstance());",
    "    let owned: array<PlayerVehicle>;",
    "    vehicles.GetPlayerUnlockedVehicles(owned);",
    "    for vehicle in owned {",
    "      if Equals(vehicle.recordID, id) {",
    "        return;",
    "      }",
    "    }",
    "    vehicles.EnablePlayerVehicle(car, true, false);",
    "  }",
    "}",
    "",
  ].join("\n");
}

/** Removes the empty folders in and above `dir`, stopping at `root`. */
function prune(root: string, dir: string): void {
  const empty = (d: string): boolean => {
    let all = true;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory() && empty(path.join(d, e.name))) fs.rmdirSync(path.join(d, e.name));
      else all = false;
    }
    return all;
  };
  if (fs.existsSync(dir) && empty(dir)) fs.rmdirSync(dir);
  const top = path.resolve(root);
  for (let d = path.dirname(path.resolve(dir)); d.startsWith(top + path.sep); d = path.dirname(d)) {
    if (!fs.existsSync(d) || fs.readdirSync(d).length) break;
    fs.rmdirSync(d);
  }
}

/** Takes a look out of the project: its files and its record, then the shared files made again. */
export async function removeCarLook(project: ProjectFolders, folder: string, lookWords: string, call: BridgeCall, mod?: string): Promise<{ removed: string[]; shared: string[] }> {
  const v = readVehicleItem(folder);
  const look = findLook(v, lookWords) ?? v.looks.find((l) => l.made && l.made.title.toLowerCase() === lookWords.toLowerCase().trim());
  if (!look) throw new VehicleError(`${v.title} has no look ${lookWords}.`);
  const m = slug(mod ?? project.name, "mod");
  const n = namesOf(v, look, m);
  const recordFile = onDisk(project.raw, n.recordFile);
  if (!fs.existsSync(recordFile)) throw new CarAddError(`${plainLook(look)} isn't in ${project.name}.`);
  const last = JSON.parse(fs.readFileSync(recordFile, "utf8")) as CarLookRecord;
  const removed: string[] = [];
  for (const f of last.files ?? []) {
    const file = path.resolve(project.dir, f);
    if (file.startsWith(path.resolve(project.dir) + path.sep) && fs.existsSync(file)) {
      fs.rmSync(file, { force: true });
      removed.push(f);
    }
  }
  fs.rmSync(recordFile, { force: true });
  // An .ent patch with no looks left goes too.
  if (!carLooksInProject(project).some((l) => l.entPatch === last.entPatch)) fs.rmSync(onDisk(project.archive, last.entPatch), { force: true });
  // And the folders left empty, up to the project's own.
  for (const root of [project.archive, project.raw]) prune(root, onDisk(root, n.folder));
  const work = path.join(vehicleRaw(folder), "work", "project");
  try {
    return { removed, shared: await writeShared(project, call, work, [m]) };
  } finally {
    fs.rmSync(path.join(vehicleRaw(folder), "work"), { recursive: true, force: true });
  }
}
