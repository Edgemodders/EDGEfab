// CDd, the design into the game as an NPC (docs/character-designer.md, "From a designed V to an NPC"): its parts as
// the game's own .app looks, merged into one NPC look; an .ent; a TweakXL Character record; written into a project.
// Read from the game 2026-12-21:
//
// - The creator's options name the .app looks V wears: the head (h0_000__basehead.app, its look by skin color), the face
//   rig with its jaw slot, light blocking and face animations (h0_000__basehead_face_rig_ep1.app), the eyes, brows,
//   lashes, teeth, hair (each hairstyle its own .app), the body (t0_000_base__full.app), the feet, scars, tattoos. A
//   hidden option linked to a shown one (skin_color) takes its index. First person, photo mode, proxies and the censored
//   variants are left out: an NPC is seen in third person.
// - A worn item's own .app look for the body (edgemat-core's itemMaterials): V's garments (pwa, pma).
// - A plain NPC (base\characters\entities\citizen\citizen__default_wa.ent and _ma.ent) is an NPCPuppet .ent of 108
//   components, none visual, whose appearances name .app looks; its .app look holds every visible part.
//
// The face is baked (faceBake.ts, the owner's decision 5): every morph target part a plain mesh with the design's
// shapes, the face rig built from V's per-face rigs. Unverified until the game can be run: the baked face moving and
// talking, V's garments without garment support, the record's $base.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { bridgeOver, itemMaterials } from "@edgemodders/edgemat-core";
import { slug } from "../config";
import { onDisk, toGame, type ProjectFolders } from "../addToProject";
import { handlesOf, readGameJson } from "../vehicle";
import { choicesOf, clothesOf, genderWord, readCharacter, type CharacterGender, type CharacterItem } from "./character";
import { activeOptions, readCreator, valueOf, type Creator } from "./creator";
import { findItem, readWardrobe, BaseSlots, type Wardrobe } from "./wardrobe";
import { bakeGlb, baseFaceRig, composeFaceRig, exportMorph, facePicks, rigModelSpace, type FaceFeature } from "./faceBake";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;
type Json = any;

export class NpcError extends Error {}

/** One .app look the NPC wears, and what put it there. */
export interface NpcPart {
  app: string;
  look: string;
  /** In words: "Skin Tone (head)", "Comfy rocker aramid-weave slim-fits". */
  from: string;
}

/** The plain NPC each body is made from, and the Character record its own copies. */
export const NpcBase: Record<CharacterGender, { ent: string; app: string; record: string }> = {
  female: {
    ent: toGame("base", "characters", "entities", "citizen", "citizen__default_wa.ent"),
    app: toGame("base", "characters", "appearances", "citizen", "citizen__default_wa.app"),
    // A friendly woman of the base game's (q000's traveller), on a citizen .ent. Unverified which behaves best.
    record: "Character.q000_traveller_female",
  },
  male: {
    ent: toGame("base", "characters", "entities", "citizen", "citizen__default_ma.ent"),
    app: toGame("base", "characters", "appearances", "citizen", "citizen__default_ma.app"),
    record: "Character.mq021_doctor",
  },
};

/** The face's animation graph the game's own citizens use (citizen__default_wa.app's face_rig; man_average for men). */
export const NpcFaceGraph: Record<CharacterGender, string> = {
  female: toGame("base", "animations", "facial", "_facial_graphs", "woman_average_sermo.animgraph"),
  male: toGame("base", "animations", "facial", "_facial_graphs", "man_average_sermo.animgraph"),
};

/**
 * An entVisualControllerComponent for a look, shaped as the plain NPC's own (`from`, its look's components), listing
 * every component with a mesh (its name, mesh and mesh appearance). The citizen's cooked data and far proxy are its
 * look's, so they're left out.
 */
export function visualController(from: Json[], components: Json[], id: string): Json | undefined {
  const shape = from.find((c) => c.$type === "entVisualControllerComponent");
  if (!shape) return undefined;
  const out = structuredClone(shape);
  delete out.cookedAppearanceData;
  delete out.meshProxy;
  out.id = id;
  out.appearanceDependency = components
    .filter((c) => c.mesh?.DepotPath && c.$type !== "entVisualControllerComponent")
    .map((c) => ({
      $type: "entVisualControllerDependency",
      appearanceName: { $type: "CName", $storage: "string", $value: String(val(c.meshAppearance) ?? "default") },
      componentName: { $type: "CName", $storage: "string", $value: String(val(c.name)) },
      mesh: structuredClone(c.mesh),
    }));
  return out;
}

/** An option the NPC leaves out: first person, photo mode, proxies, censored variants, a quest's bruises, the censor's underpants. */
const NotForNpc = /fpp|photomode|proxy|censored|finalscenebruises|underpants/i;
/**
 * V's arm cyberware, which the game switches by the arm's state, not by a choice (holstered launcher, mantis blades,
 * gorilla arms, monowire, and their gangs' previews): all active at once in the creator's file, so left out. Found
 * 2026-12-21: the first build gave the NPC every one of them.
 */
const ArmCyberware = /launcher|mantis|monowire|strong_?arms|_preview$/i;
/** Hidden body scars, always active in the file (quest-set, unverified): left out; the Body Scars control's own stay. */
const HiddenScars = (o: { name: string; visible: boolean }) => !o.visible && /^body_scars_\d+$/i.test(o.name);

/** The .app looks a character wears: the creator's choices in force, then its clothes, for its body. */
export async function npcParts(call: Call, item: CharacterItem, opts: { creator?: Creator; wardrobe?: Wardrobe } = {}): Promise<{ parts: NpcPart[]; notes: string[] }> {
  const gender = item.record.gender;
  const creator = opts.creator ?? (await readCreator(call, gender));
  const choices = choicesOf(item);
  const on = activeOptions(creator, choices);
  const parts: NpcPart[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  const add = (p: NpcPart) => {
    const key = `${p.app.toLowerCase()}@${p.look}`;
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(p);
  };
  const label = (slot: string) => creator.controls.find((c) => c.slot === slot)?.label ?? slot;
  // The feet: the game shows lifted or flat feet by the shoes; under shoes, neither (unverified on an NPC).
  const shod = !!clothesOf(item).feet;
  for (const o of Object.values(creator.options)) {
    if (o.kind !== "appearance" || !o.app || !on.has(o.name) || NotForNpc.test(o.name) || NotForNpc.test(o.app)) continue;
    if (ArmCyberware.test(o.name) || ArmCyberware.test(o.app) || HiddenScars(o)) continue;
    if (o.name === "lifted_feet" || (o.name === "flat_feet" && shod)) continue;
    const v = valueOf(creator, choices, o.name);
    const choice = o.choices.find((c) => c.index === v);
    const look = typeof choice?.value === "string" ? choice.value : undefined;
    if (!look || look === "None") continue;
    add({ app: o.app, look, from: o.visible ? label(o.slot) : `${label(o.slot)} (${o.name})` });
  }
  const clothes = Object.entries(clothesOf(item));
  if (clothes.length) {
    const wardrobe = opts.wardrobe ?? (await readWardrobe(call));
    const body = gender === "female" ? "feminine" : "masculine";
    for (const [slot, id] of clothes) {
      const it = findItem(wardrobe, id);
      if (!it) {
        notes.push(`${id} (${slot}) isn't in the game now: left out.`);
        continue;
      }
      const m = await itemMaterials(bridgeOver(call), { id: it.id, name: it.name, entityName: it.entity, appearanceName: it.appearance, slot: it.slot });
      const look = m.looks.find((l) => l.body === body) ?? m.looks.find((l) => l.body === "any");
      if (!look) {
        notes.push(`${it.name} has no look for a ${genderWord(gender).toLowerCase()} body: left out.`);
        continue;
      }
      add({ app: look.app, look: look.appAppearance, from: `${it.name} (${BaseSlots.find((s) => s.id === slot)?.label ?? slot})` });
    }
  }
  return { parts, notes };
}

const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const rp = (v: string, flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: flags });
const val = (x: Json) => (x && typeof x === "object" && "$value" in x ? x.$value : x);

function walk(x: Json, f: (o: Json) => void): void {
  if (Array.isArray(x)) x.forEach((y) => walk(y, f));
  else if (x && typeof x === "object") {
    f(x);
    for (const k of Object.keys(x)) walk(x[k], f);
  }
}

/** An .app look made whole: its parents' components under its own, handles it points at outside itself copied in. */
function wholeLook(appJson: Json, look: string): Json | undefined {
  const root = appJson.Data.RootChunk;
  const all: Json[] = root.appearances ?? [];
  const own = all.find((a) => val(a.Data?.name) === look);
  if (!own) return undefined;
  const data = structuredClone(own.Data);
  const names = new Set(((data.components ?? []) as Json[]).map((c) => val(c.name)));
  for (let p = val(own.Data.parentAppearance), k = 0; p && p !== "None" && k < 8; k++) {
    const parent = all.find((a) => val(a.Data?.name) === p);
    if (!parent) break;
    for (const c of structuredClone(parent.Data.components ?? []) as Json[]) if (!names.has(val(c.name))) { data.components.push(c); names.add(val(c.name)); }
    for (const d of parent.Data.resolvedDependencies ?? []) data.resolvedDependencies = [...(data.resolvedDependencies ?? []), d];
    p = val(parent.Data.parentAppearance);
  }
  const handles = handlesOf(appJson);
  const inside = new Set<string>();
  walk(data.components, (o) => { if (o.HandleId != null) inside.add(String(o.HandleId)); });
  walk(data.components, (o) => {
    if (o.HandleRefId != null && !inside.has(String(o.HandleRefId))) {
      const h = handles.get(String(o.HandleRefId));
      if (h) {
        const id = String(o.HandleRefId);
        delete o.HandleRefId;
        o.HandleId = id;
        o.Data = structuredClone(h);
        inside.add(id);
      }
    }
  });
  return data;
}

/** A component's handles numbered from `next` up, so components from several files can share one. */
function renumber(c: Json, next: () => string): void {
  const map = new Map<string, string>();
  walk(c, (o) => {
    if (o.HandleId != null) {
      const id = next();
      map.set(String(o.HandleId), id);
      o.HandleId = id;
    }
  });
  walk(c, (o) => {
    if (o.HandleRefId != null && map.has(String(o.HandleRefId))) o.HandleRefId = map.get(String(o.HandleRefId));
  });
}

/** A fresh component id (a CRUID), the same for the same name in the same character, so adding again keeps it. */
const componentId = (seed: string) => BigInt("0x" + createHash("sha1").update(seed).digest("hex").slice(0, 15)).toString();

export interface NpcNames {
  mod: string;
  /** The character's name in files and records: lowercase, no spaces. */
  name: string;
  folder: string;
  app: string;
  ent: string;
  look: string;
  record: string;
  textKey: string;
  texts: string;
  /** In the project's source\resources: */
  xl: string;
  yaml: string;
  /** In source\raw: what was added, for adding again and for the Project view. */
  recordFile: string;
}

export function npcNames(item: CharacterItem, mod: string): NpcNames {
  const m = slug(mod, "mod");
  const name = item.name;
  const folder = toGame(m, "characters", name);
  return {
    mod: m,
    name,
    folder,
    app: toGame(folder, `${name}.app`),
    ent: toGame(folder, `${name}.ent`),
    look: name,
    record: `Character.${m}_${name}`,
    textKey: `EDGEfab-${m}-${name}-name`,
    texts: toGame(folder, `${name}.onscreens.json`),
    xl: `${m}_${name}.character.archive.xl`,
    yaml: path.join("r6", "tweaks", m, `${name}.yaml`),
    recordFile: path.join(m, "characters", name, `${name}.edgefab.json`),
  };
}

export interface NpcAddRequest {
  /** The character's Desk folder. */
  folder: string;
  project: ProjectFolders;
  call: Call;
  version: string;
  /** The mod folder in the project; default the project's name. */
  mod?: string;
  log?: (line: string) => void;
}

export interface NpcAddResult {
  names: NpcNames;
  parts: NpcPart[];
  /** Every file written, relative to the project folder. */
  files: string[];
  notes: string[];
  /** The face bake: each part baked with the shapes it took, the rig's game path, and each feature's donor rig. */
  face: { baked: string[]; rig?: string; donors?: Record<FaceFeature, string> };
}

const resources = (project: ProjectFolders) => path.join(project.dir, "source", "resources");

/** A morph target component made a plain skinned mesh on `mesh`, as a game NPC's head is (entGarmentSkinnedMeshComponent). */
function plainComponent(c: Json, mesh: string): Json {
  const { morphResource: _m, tags: _t, ...rest } = c;
  return {
    ...rest,
    $type: "entGarmentSkinnedMeshComponent",
    LODMode: "Appearance",
    forcedLodDistance: "Default",
    mesh: rp(mesh),
    navigationImpact: { $type: "NavGenNavigationSetting", navmeshImpact: "Ignored" },
    order: 0,
    overrideMeshNavigationImpact: 1,
    useProxyMeshAsShadowMesh: 0,
  };
}

/**
 * The face bake, in place on the look's components: every morph target part exported, the design's shapes applied,
 * imported over its own base mesh as `<folder>\face\<morph>.mesh`, its component a plain mesh; the face rig combined and
 * written as `<folder>\face\<name>_skeleton.rig`, face_rig pointing at it.
 */
async function bakeFace(r: NpcAddRequest & { item: CharacterItem; names: NpcNames; components: Json[]; work: string; files: string[]; rel: (f: string) => string; log: (line: string) => void }): Promise<{ notes: string[]; baked: string[]; rig?: string; donors?: Record<FaceFeature, string> }> {
  const notes: string[] = [];
  const morphs = r.components.filter((c) => c.$type === "entMorphTargetSkinnedMeshComponent");
  if (!morphs.length) return { notes, baked: [] };
  const gender = r.item.record.gender;
  const creator = await readCreator(r.call, gender);
  const picks = facePicks(creator, choicesOf(r.item));
  r.log("Baking the face");
  const { rig, donors } = await composeFaceRig(r.call, gender, picks);
  const rigPath = toGame(r.names.folder, "face", `${r.names.name}_skeleton.rig`);
  const rigFile = onDisk(r.project.archive, rigPath);
  fs.mkdirSync(path.dirname(rigFile), { recursive: true });
  await r.call("cr2w.fromJson", { outFile: rigFile, json: JSON.stringify(rig) });
  r.files.push(r.rel(rigFile));
  const rigs = { base: await baseFaceRig(r.call, gender), face: rigModelSpace(rig.Data.RootChunk) };
  const baked: string[] = [];
  const done = new Map<string, string>();
  for (const c of morphs) {
    const morph = String(val(c.morphResource?.DepotPath) ?? "");
    if (!morph) continue;
    let mesh = done.get(morph.toLowerCase());
    if (!mesh) {
      const stem = path.win32.basename(morph).replace(/\.morphtarget$/i, "");
      const exp = await exportMorph(r.call, morph, path.join(r.work, "bake", stem));
      const result = await bakeGlb(exp.glb, picks.morphs, rigs);
      // Into the project's raw folder at the baked mesh's path, then imported over the morph target's own base mesh.
      mesh = toGame(r.names.folder, "face", `${stem}.mesh`);
      const glb = onDisk(r.project.raw, mesh.replace(/\.mesh$/i, ".glb"));
      fs.mkdirSync(path.dirname(glb), { recursive: true });
      fs.copyFileSync(exp.glb, glb);
      const imported = (await r.call("project.import", { file: glb, rawDir: r.project.raw, archiveDir: r.project.archive, keep: false, template: exp.baseMesh })) as { ok: boolean };
      const meshFile = onDisk(r.project.archive, mesh);
      if (!imported.ok || !fs.existsSync(meshFile)) throw new NpcError(`REDbridge couldn't import the baked ${stem} over ${exp.baseMesh}.`);
      r.files.push(r.rel(glb), r.rel(meshFile));
      done.set(morph.toLowerCase(), mesh);
      baked.push(`${stem}: ${result.applied.length ? result.applied.join(", ") : "the base shape"}${result.joints ? `, ${result.joints} joints moved` : ""}`);
    }
    r.components[r.components.indexOf(c)] = plainComponent(c, mesh);
  }
  const faceRig = r.components.find((c) => c.$type === "entAnimatedComponent" && val(c.name) === "face_rig");
  if (faceRig) faceRig.rig = rp(rigPath);
  else notes.push("The look has no face_rig: the baked face keeps V's rig.");
  r.log(`Face baked: ${baked.length} parts, rig from ${FaceFeaturesWords(donors)}`);
  return { notes, baked, rig: rigPath, donors };
}

const FaceFeaturesWords = (d: Record<FaceFeature, string>) =>
  Object.entries(d).map(([f, p]) => `${f} ${(/\\h0_0(\d\d)_/.exec(p) ?? ["", "?"])[1]}`).join(", ");

/** The design written into a project as an NPC: its .app, .ent, name, record and .xl. Adding again replaces them. */
export async function addCharacterToProject(req: NpcAddRequest): Promise<NpcAddResult> {
  const log = req.log ?? (() => undefined);
  const item = readCharacter(req.folder);
  const gender = item.record.gender;
  const n = npcNames(item, req.mod ?? req.project.name);
  const base = NpcBase[gender];
  const files: string[] = [];
  const rel = (f: string) => path.relative(req.project.dir, f);
  const work = path.join(req.folder, "work");
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  try {
    log("Reading the character's parts");
    const { parts, notes } = await npcParts(req.call, item);
    if (!parts.length) throw new NpcError(`${item.title} has no parts the game knows: read the creator again (Body and Face).`);

    // The look: every part's components, each name once, handles numbered apart.
    log(`Gathering ${parts.length} looks`);
    const template = await readGameJson(req.call, base.app, work);
    const components: Json[] = [];
    const names = new Set<string>();
    const deps = new Map<string, Json>();
    let counter = 1000;
    const next = () => String(counter++);
    const apps = new Map<string, Json>();
    for (const p of parts) {
      let json = apps.get(p.app.toLowerCase());
      if (!json) {
        json = await readGameJson(req.call, p.app, work);
        apps.set(p.app.toLowerCase(), json);
      }
      const look = wholeLook(json, p.look);
      if (!look) {
        notes.push(`${p.from}: ${p.app} has no look ${p.look}, left out.`);
        continue;
      }
      for (const c of (look.components ?? []) as Json[]) {
        const name = String(val(c.name));
        if (names.has(name)) continue;
        names.add(name);
        renumber(c, next);
        if (c.id != null) c.id = componentId(`${n.record}:${name}`);
        components.push(c);
      }
      for (const d of look.resolvedDependencies ?? []) deps.set(String(val(d.DepotPath)).toLowerCase(), d);
    }

    // The face baked (decision 5): each morph target part a plain mesh with the design's shapes, the face rig built
    // from the per-face rigs, so the joints match the shapes.
    const face = await bakeFace({ ...req, item, names: n, components, work, files, rel, log });
    notes.push(...face.notes);
    // The face's animation graph an NPC's: V's head brings the character creator's (paperdoll), which doesn't blink or
    // move in the world (EF16, 2026-12-25: her face bones stood at rest beside a citizen's).
    const faceRig = components.find((c) => c.$type === "entAnimatedComponent" && val(c.name) === "face_rig");
    if (faceRig) {
      faceRig.graph = rp(NpcFaceGraph[gender]);
      // The facial setup of the face the rig mostly comes from (the eyes' donor; each of V's faces has one beside its
      // skeleton), in place of V's own player setup.
      const eyes = face.donors?.eyes;
      if (eyes && /_skeleton\.rig$/i.test(eyes)) faceRig.facialSetup = rp(eyes.replace(/_skeleton\.rig$/i, "_rigsetup.facialsetup"));
    }

    // The .app: the plain NPC's, with this one look.
    const appJson = structuredClone(template);
    const root = appJson.Data.RootChunk;
    const wrapper = structuredClone(root.appearances[0]);
    // The look's visual controller, as every citizen look carries: without it the face's animation never starts (EF16,
    // 2026-12-25: the face at animation level 4, at rest; with it level 0, blinking and talking).
    const controller = visualController(wrapper.Data.components ?? [], components, componentId(`${n.record}:AppearanceVisualController`));
    if (controller) components.push(controller);
    else notes.push("The plain NPC's look has no visual controller to copy: the face may not move.");
    const def = wrapper.Data;
    def.name = cn(n.look);
    def.components = components;
    def.parentAppearance = cn("None");
    def.proxyMesh = rp("0", "Soft");
    def.proxyMeshAppearance = cn("None");
    def.resolvedDependencies = [...deps.values()];
    def.looseDependencies = [];
    def.partsMasks = [];
    def.partsOverrides = [];
    def.partsValues = [];
    def.visualTags = { $type: "redTagList", tags: [cn(genderWord(gender))] };
    def.inheritedVisualTags = { $type: "redTagList", tags: [] };
    root.appearances = [wrapper];
    const write = async (gamePath: string, json: Json) => {
      const file = onDisk(req.project.archive, gamePath);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await req.call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
      files.push(rel(file));
    };
    log("Writing its .app");
    await write(n.app, appJson);

    // The .ent: the plain NPC's, its appearances this one.
    log("Writing its .ent");
    const entJson = await readGameJson(req.call, base.ent, work);
    const ent = entJson.Data.RootChunk;
    const sample = ent.appearances?.[0];
    ent.appearances = [{ ...(sample ? structuredClone(sample) : { $type: "entTemplateAppearance" }), name: cn(n.look), appearanceName: cn(n.look), appearanceResource: rp(n.app, "Soft") }];
    ent.defaultAppearance = cn(n.look);
    await write(n.ent, entJson);

    // Its name in the game.
    await write(n.texts, {
      Header: { WolvenKitVersion: "8.16.0", WKitJsonVersion: "0.0.9", GameVersion: 2500, DataType: "CR2W" },
      Data: {
        Version: 195,
        BuildVersion: 0,
        RootChunk: {
          $type: "JsonResource",
          cookingPlatform: "PLATFORM_None",
          root: {
            HandleId: "0",
            // primaryKey 0: ArchiveXL makes the key from the secondary key (as EDGEhack's and the car looks' texts).
            Data: { $type: "localizationPersistenceOnScreenEntries", entries: [{ $type: "localizationPersistenceOnScreenEntry", femaleVariant: item.title, maleVariant: "", primaryKey: "0", secondaryKey: n.textKey }] },
          },
        },
      },
    });

    // The .xl and the record, files of the character's own.
    const xl = path.join(resources(req.project), n.xl);
    fs.mkdirSync(path.dirname(xl), { recursive: true });
    fs.writeFileSync(xl, [`# Made by EDGEfab: the character ${item.title}'s name.`, "localization:", "  onscreens:", `    en-us: ${n.texts}`].join("\n") + "\n");
    files.push(rel(xl));
    const yaml = path.join(resources(req.project), n.yaml);
    fs.mkdirSync(path.dirname(yaml), { recursive: true });
    fs.writeFileSync(
      yaml,
      [
        `# Made by EDGEfab: the character ${item.title}, an NPC of its own copied from the game's ${base.record} ($base).`,
        `${n.record}:`,
        `  $base: ${base.record}`,
        `  entityTemplatePath: ${n.ent}`,
        `  appearanceName: ${n.look}`,
        `  displayName: LocKey#${n.textKey}`,
        // The scanner shows fullDisplayName, which otherwise stays the base NPC's (EF16, 2026-12-25: "Nell Rees").
        `  fullDisplayName: LocKey#${n.textKey}`,
      ].join("\n") + "\n",
    );
    files.push(rel(yaml));

    // What was added, beside its files in source\raw.
    const record = path.join(req.project.raw, n.recordFile);
    fs.mkdirSync(path.dirname(record), { recursive: true });
    const added = { format: 1, asset: { id: item.asset.id, name: item.title, kind: "character" }, gender, record: n.record, ent: n.ent, app: n.app, parts, face: { baked: face.baked, rig: face.rig, donors: face.donors }, notes, by: `EDGEfab ${req.version}`, date: new Date().toISOString() };
    fs.writeFileSync(record, JSON.stringify(added, null, 2));
    files.push(rel(record));
    log(`${item.title} added: ${n.record}`);
    return { names: n, parts, files, notes, face: { baked: face.baked, rig: face.rig, donors: face.donors } };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
