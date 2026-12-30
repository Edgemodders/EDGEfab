// Make: a model from a GLB on disk or from Tripo, prepared, in a folder shaped like a Library asset item
// (docs/library.md, still a proposal): <name>.prop.asset/ with asset.json and source/raw/<name>/. Add to
// Project and the Library build on this folder.

import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { readSettings, renameFolder, slug, deskDir, type TripoPlan } from "./config";
import { prepareModel, readPrepared, type PrepareOptions, type PrepareResult } from "./prepare";
import { NodeIO } from "@gltf-transform/core";
import { quiet } from "./quiet";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { drawViews, readPictures, takeWhat, type PictureCall, type PictureTake } from "./picture";
import { generateModel, type TextToModel, type TripoCall, type TripoTask } from "./tripo";
import { packGltf } from "./packGltf";
import { blenderToGlb, ModelExtensions, needsBlender, type BlenderReport } from "./blender";
import { readWeather, renameWeather, weatherFile } from "./weather";
import { renamePartMaterials } from "./partMaterials";
import { renamePaintedOn } from "./paintedOn";
import { renameMotions } from "./propMotion";
import { isGameItem, notForGameProps } from "./gameRecord";
import { originOf, readRecord } from "./record";

/** Tripo's settings for a model from an item's pictures (the words and views come from the item). */
export type FromPictureRequest = Omit<TextToModel, "prompt" | "views">;

export type MakeRequest =
  | { from: "file"; file: string; name?: string }
  | { from: "tripo"; request: TextToModel; name?: string; plan?: TripoPlan }
  /** Make 3D: Tripo's multiview model from a picture of a Desk item drawn with drawPicture (`take`, default the last). */
  | { from: "picture"; item: string; take?: number; request?: FromPictureRequest; plan?: TripoPlan };

export interface MadeModel {
  /** The asset folder. */
  folder: string;
  name: string;
  /** The asset's record, as written to asset.json. */
  asset: AssetRecord;
  prepared: PrepareResult;
  /** Tripo's preview render, for a generated model. */
  preview?: string;
  /** For a .blend, .fbx or .obj: what Blender exported and left aside (also kept as blender.json). */
  blender?: BlenderReport;
}

/** asset.json, the fields docs/library.md proposes, filled as far as a made model knows them. */
export interface AssetRecord {
  format: 1;
  id: string;
  name: string;
  kind: "prop";
  main: string | null;
  version: number;
  /** The game path of the game file it was made from, as every EDGE tool writes it (core record.ts). */
  from?: string;
  /** Where it started. */
  madeFrom:
    /** `blender`: the version that turned a .blend, .fbx or .obj into the GLB. */
    | { file: string; blender?: string }
    /** A game mesh opened in EDGEfab (FMd, core gameProp.ts): its game path. */
    | { game: { mesh: string; file?: string } }
    | { picture: { words: string; model: string; take: number } }
    | {
        tripo: {
          task: string;
          prompt: string;
          model: string;
          credits?: number;
          /** In parts: the texture step's task. */
          textureTask?: string;
          parts?: boolean;
          quality?: { texture?: string; shape?: string };
          /** Made from this picture's four views (picture first). */
          picture?: { words: string; model: string; take: number };
        };
      };
  license: { source: "own" | "tripo" | "openai" | "game"; plan?: TripoPlan; terms?: string; note: string };
  history: { tool: string; did: string; date: string }[];
  tools: Record<string, string>;
  /** On the Desk only: where Add to Library put it (under the root, with `/`) and its version there. */
  library?: { path: string; version: number; date: string };
}

const TripoTerms = "https://www.tripo3d.ai/terms";

export function freeFolder(base: string, name: string): { folder: string; name: string } {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name}_${n}`;
    const folder = path.join(base, `${candidate}.prop.asset`);
    if (!fs.existsSync(folder)) return { folder, name: candidate };
  }
}

const PictureNote = "So far a picture, drawn by OpenAI's GPT Image from your words (OpenAI's terms give you what it makes). Generate the 3D model next.";

const itemName = (folder: string) => path.basename(folder).replace(/\.prop\.asset$/, "");

/**
 * Picture first, step 1: the four views drawn from words, into a new Desk item, or another take into `item`.
 * With `from` (a take of `item`), a change: that picture changed by the words, the rest kept. The item waits on
 * the Desk until Make 3D.
 */
export async function drawPicture(
  words: string,
  opts: { version: string; item?: string; from?: number; clean?: boolean; name?: string; base?: string; call?: PictureCall },
): Promise<{ folder: string; name: string; take: PictureTake }> {
  let folder: string, name: string;
  if (opts.from !== undefined && !opts.item) throw new Error("A change needs the Desk item its picture is in.");
  if (opts.item) {
    folder = opts.item;
    name = itemName(folder);
    if (!fs.existsSync(path.join(folder, "asset.json"))) throw new Error(`There is no Desk item at ${folder}.`);
  } else {
    ({ folder, name } = freeFolder(opts.base ?? deskDir(), slug(opts.name ?? words)));
  }
  const raw = path.join(folder, "source", "raw", name);
  fs.mkdirSync(raw, { recursive: true });
  try {
    const take = await drawViews(words, raw, opts.call, { from: opts.from, clean: opts.clean });
    const assetFile = path.join(folder, "asset.json");
    const old: AssetRecord | undefined = fs.existsSync(assetFile) ? readRecord<AssetRecord>(folder) : undefined;
    const picture = { words: take.words, model: take.model, take: take.take };
    const did = take.from !== undefined ? `Changed picture ${take.from} into picture ${take.take}: "${take.words}"` : `Drew picture ${take.take} from "${take.words}"`;
    const asset: AssetRecord = old
      ? { ...old, ...originOf("tripo" in old.madeFrom ? old.madeFrom : { picture }), history: [...old.history, { tool: `EDGEfab ${opts.version}`, did, date: take.date }] }
      : {
          format: 1,
          id: randomUUID(),
          name: opts.name ?? words.trim(),
          kind: "prop",
          main: null,
          version: 1,
          madeFrom: { picture },
          license: { source: "openai", note: PictureNote },
          history: [{ tool: `EDGEfab ${opts.version}`, did, date: take.date }],
          tools: { edgefab: opts.version },
        };
    fs.writeFileSync(assetFile, JSON.stringify(asset, null, 2));
    return { folder, name, take };
  } catch (e) {
    if (!opts.item) fs.rmSync(folder, { recursive: true, force: true });
    throw e;
  }
}

export async function makeModel(
  req: MakeRequest,
  opts: {
    version: string;
    base?: string;
    prepare?: PrepareOptions;
    call?: TripoCall;
    onProgress?: (step: string, task?: TripoTask) => void;
    /** blender.exe for a .blend, .fbx or .obj; found as REDcode finds it when left out. */
    blender?: string;
  } = { version: "0.0.0" },
): Promise<MadeModel> {
  if (req.from === "file" && !(ModelExtensions as readonly string[]).includes(path.extname(req.file).toLowerCase())) {
    throw new Error(`EDGEfab makes props from ${ModelExtensions.join(", ")} files; ${path.basename(req.file)} is none of them.`);
  }
  const base = opts.base ?? deskDir();
  let folder: string, name: string;
  if (req.from === "picture") {
    folder = req.item;
    name = itemName(folder);
  } else {
    ({ folder, name } = freeFolder(base, slug(req.name ?? (req.from === "file" ? path.basename(req.file, path.extname(req.file)) : req.request.prompt))));
  }
  const raw = path.join(folder, "source", "raw", name);
  fs.mkdirSync(raw, { recursive: true });
  const progress = opts.onProgress ?? (() => undefined);

  let original: string;
  let madeFrom: AssetRecord["madeFrom"];
  let license: AssetRecord["license"];
  let preview: string | undefined;
  let did: string;
  let paidFor = false;
  let blender: BlenderReport | undefined;
  try {
    if (req.from === "file") {
      if (!fs.existsSync(req.file)) throw new Error(`There is no file at ${req.file}.`);
      const ext = path.extname(req.file).toLowerCase();
      const kept = path.join(raw, `original${ext === ".gltf" ? ".glb" : ext}`);
      if (ext === ".gltf") fs.writeFileSync(kept, packGltf(req.file)); // its data and pictures are files beside it
      else fs.copyFileSync(req.file, kept);
      if (needsBlender(req.file)) {
        // Blender reads the file where it is, so textures beside it are found; the copy is the record.
        progress(`Opening ${path.basename(req.file)} in Blender...`);
        original = path.join(raw, "from_blender.glb");
        blender = await blenderToGlb(req.file, original, { blender: opts.blender });
        fs.writeFileSync(path.join(raw, "blender.json"), JSON.stringify(blender, null, 2));
        madeFrom = { file: req.file, blender: blender.blender };
      } else {
        original = kept;
        madeFrom = { file: req.file };
      }
      license = { source: "own", note: "From a file on disk: record its source and terms (a store listing, your own work) before releasing it." };
      did = `Made from ${path.basename(req.file)}${blender ? ` (through Blender ${blender.blender})` : ""}`;
    } else {
      const plan = req.plan ?? readSettings().tripoPlan;
      if (!plan) throw new Error("Say first whether your Tripo plan is paid or free: on a free plan Tripo keeps the rights to the model (Tripo's terms, 5.2).");
      let request: TextToModel;
      let picture: { words: string; model: string; take: number } | undefined;
      if (req.from === "picture") {
        const takes = readPictures(raw)?.takes ?? [];
        const take = req.take !== undefined ? takes.find((t) => t.take === req.take) : takes.at(-1);
        if (!take) throw new Error(req.take !== undefined ? `${name} has no picture ${req.take}.` : `${name} has no picture yet: draw one first.`);
        picture = { words: take.words, model: take.model, take: take.take };
        // Tripo's multiview task takes no words; its record keeps the object's, not a change's ("make it red").
        request = { ...req.request, prompt: takeWhat(take), views: take.views };
      } else request = req.request;
      progress(request.views ? "Sending the four views to Tripo..." : "Asking Tripo for the model...");
      const made = await generateModel(request, raw, opts.call, (t, step) => progress(`Tripo${step === "texture" ? ", texturing the parts" : ""}: ${t.status}${t.progress !== undefined ? ` ${t.progress}%` : ""}`, t));
      original = path.join(raw, "original.glb");
      fs.renameSync(made.glb, original);
      paidFor = true;
      preview = made.preview;
      const quality = { ...(request.textureQuality ? { texture: request.textureQuality } : {}), ...(request.geometryQuality ? { shape: request.geometryQuality } : {}) };
      madeFrom = {
        tripo: {
          task: made.taskId,
          prompt: made.prompt,
          model: made.model,
          credits: made.credits,
          ...(made.textureTask ? { textureTask: made.textureTask } : {}),
          ...(request.parts ? { parts: true } : {}),
          ...(Object.keys(quality).length ? { quality } : {}),
          ...(picture ? { picture } : {}),
        },
      };
      license = plan === "paid"
        ? { source: "tripo", plan, terms: TripoTerms, note: "Made on a paid Tripo plan: the model is yours to use, change and release (Tripo's terms, 5.2.2)." }
        : { source: "tripo", plan, terms: TripoTerms, note: "Made on a free Tripo plan: Tripo keeps all rights to the model (Tripo's terms, 5.2.1). Don't release it in a mod." };
      did = picture ? `Made by Tripo from picture ${picture.take} ("${made.prompt}")` : `Made by Tripo from "${made.prompt}"`;
    }
    progress("Preparing it for the game...");
    const prepared = await prepareModel(original, raw, name, opts.prepare);
    const old: AssetRecord | undefined = req.from === "picture" ? readRecord<AssetRecord>(folder) : undefined;
    const asset: AssetRecord = {
      format: 1,
      id: old?.id ?? randomUUID(),
      name: old?.name ?? (req.from === "file" ? (req.name ?? path.basename(req.file, path.extname(req.file))) : req.from === "tripo" ? (req.name ?? req.request.prompt.trim()) : name),
      kind: "prop",
      main: old?.main ?? null, // the .ent's game path, once Add to Project has made it
      // A model made again from the same item's pictures is a new version of it.
      version: old && "tripo" in old.madeFrom ? old.version + 1 : (old?.version ?? 1),
      madeFrom,
      license,
      history: [...(old?.history ?? []), { tool: `EDGEfab ${opts.version}`, did, date: new Date().toISOString() }],
      tools: { edgefab: opts.version },
    };
    fs.writeFileSync(path.join(raw, "prepared.json"), JSON.stringify(prepared, null, 2));
    fs.writeFileSync(path.join(folder, "asset.json"), JSON.stringify(asset, null, 2));
    return { folder, name, asset, prepared, preview, ...(blender ? { blender } : {}) };
  } catch (e) {
    // Tripo's model cost credits: keep it, so it can be prepared again once the problem is fixed.
    if (paidFor) throw new Error(`${e instanceof Error ? e.message : String(e)} Tripo's model is kept at ${path.join(raw, "original.glb")}: Import a Model takes it again.`);
    // A picture item keeps its pictures; anything else made only now goes.
    if (req.from !== "picture") fs.rmSync(folder, { recursive: true, force: true });
    throw e;
  }
}

/**
 * Set Size: the prepared model scaled to `height` metres (the game's GLB and the one to look at), for a model that
 * came with no real size (Tripo's in parts) or the wrong one. Add to Project again carries it over.
 */
export async function setSize(folder: string, height: number, opts: { version: string }): Promise<PrepareResult> {
  if (!(height > 0 && height <= 100)) throw new Error("A height in metres, above 0 and up to 100.");
  notForGameProps(folder, "size");
  const name = itemName(folder);
  const raw = path.join(folder, "source", "raw", name);
  const preparedFile = path.join(raw, "prepared.json");
  // Its own files, wherever the item was made (a copy must never change the original's).
  const prepared = readPrepared(raw);
  if (!prepared) throw new Error(`${name} isn't a model yet: make it first.`);
  const k = height / prepared.size.height;
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  for (const file of [prepared.glb, prepared.view].filter((f): f is string => !!f && fs.existsSync(f))) {
    const doc = await io.read(file);
    for (const a of new Set(doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives().map((p) => p.getAttribute("POSITION")!)))) {
      const v = [0, 0, 0];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v);
        a.setElement(i, [v[0] * k, v[1] * k, v[2] * k]);
      }
    }
    await io.write(file, doc);
  }
  prepared.size = { height: prepared.size.height * k, width: prepared.size.width * k, depth: prepared.size.depth * k };
  delete prepared.sizeUnknown;
  prepared.notes = [...prepared.notes.filter((n) => !/^Tripo gave no real size|^Scaled to .* tall/.test(n)), `Scaled to ${+height.toFixed(3)} m tall.`];
  fs.writeFileSync(preparedFile, JSON.stringify(prepared, null, 2));
  const assetFile = path.join(folder, "asset.json");
  const asset = readRecord<AssetRecord>(folder);
  asset.history.push({ tool: `EDGEfab ${opts.version}`, did: `Set its size to ${+height.toFixed(3)} m tall`, date: new Date().toISOString() });
  fs.writeFileSync(assetFile, JSON.stringify(asset, null, 2));
  return prepared;
}

/** Every JSON file under a folder. */
const jsonFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsonFiles(path.join(dir, e.name)) : e.name.endsWith(".json") ? [path.join(dir, e.name)] : []));

/**
 * The files inside an item take its name: the game's model (`<name>.glb`), its textures (`<name>_<part>_<slot>`),
 * and its materials' names, in both models and in prepared.json. Without this a renamed prop goes into a project
 * as `<new>.mesh` with materials still named after the old one (the owner, 2026-11-17). What the files are named
 * now is read from the model's own file, so an item renamed before this existed is put right too.
 */
export async function renameInside(raw: string, name: string): Promise<void> {
  const prepared = readPrepared(raw);
  if (!prepared) return; // Only pictures so far.
  const was = path.basename(prepared.glb, ".glb");
  if (was === name) return;
  const renamed = (s: string) => (s === was ? name : s.startsWith(`${was}_`) ? name + s.slice(was.length) : s);
  if (isGameItem(raw)) {
    // A game prop (FMd): its materials are the game mesh's entries and its masks are named by them, so they keep
    // their names; only the model's file and the looks' appearances (<prop>_<look>) take the new name.
    const to = path.join(raw, `${name}.glb`);
    if (fs.existsSync(to)) throw new Error(`Can't rename: ${to} is already there.`);
    fs.renameSync(prepared.glb, to);
    const preparedFile = path.join(raw, "prepared.json");
    const record = JSON.parse(fs.readFileSync(preparedFile, "utf8")) as PrepareResult;
    fs.writeFileSync(preparedFile, JSON.stringify({ ...record, glb: to }, null, 2));
    const looks = readWeather(raw);
    if (looks.looks.length) {
      for (const l of looks.looks) l.appearance = renamed(l.appearance);
      fs.writeFileSync(weatherFile(raw), JSON.stringify(looks, null, 2));
    }
    return;
  }
  const files = new Map<string, string>();
  for (const e of fs.readdirSync(raw, { withFileTypes: true })) {
    if (!e.isFile()) continue;
    const ext = path.extname(e.name);
    const stem = e.name.slice(0, e.name.length - ext.length);
    if (e.name === `${was}.glb` || stem.startsWith(`${was}_`)) files.set(e.name, renamed(stem) + ext);
  }
  for (const to of files.values()) if (fs.existsSync(path.join(raw, to))) throw new Error(`Can't rename: ${path.join(raw, to)} is already there.`);
  // The materials' names inside both models, then the files, then the record.
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  for (const file of [prepared.glb, prepared.view].filter((f): f is string => !!f && fs.existsSync(f))) {
    const doc = await io.read(file);
    for (const m of doc.getRoot().listMaterials()) m.setName(renamed(m.getName()));
    for (const t of doc.getRoot().listTextures()) t.setName(renamed(t.getName()));
    await io.write(file, doc);
  }
  for (const [from, to] of files) fs.renameSync(path.join(raw, from), path.join(raw, to));
  // win32: both kinds of slash, whatever made the record.
  const base = (v: string) => path.win32.basename(v);
  const fix = (v: unknown, key?: string): unknown => {
    if (typeof v === "string") {
      if (key === "material" || key === "materials") return renamed(v);
      if (base(v) === v) return v;
      // A file of the item: under its new name, and in the item itself (a copied item's record still says where it was made).
      const here = path.join(raw, files.get(base(v)) ?? base(v));
      return fs.existsSync(here) ? here : v;
    }
    if (Array.isArray(v)) return v.map((x) => fix(x, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x, k)]));
    return v;
  };
  const preparedFile = path.join(raw, "prepared.json");
  fs.writeFileSync(preparedFile, JSON.stringify(fix(JSON.parse(fs.readFileSync(preparedFile, "utf8"))), null, 2));
  // Weathered looks name their appearance and parts by the prop too, and so do the parts' game materials.
  await renameWeather(raw, was, name);
  renamePartMaterials(raw, renamed);
  renamePaintedOn(raw, renamed);
  renameMotions(raw, renamed);
}

/**
 * Rename: a Desk item's name, its folder's to match (`<slug>.prop.asset`, `_2` when taken), and the files inside
 * (the model, its textures, its materials' names). The paths its records keep (prepared.json, the pictures')
 * follow. Its id stays, so the Library still knows it; a project it was added to keeps the old name until Add to
 * Project again.
 */
export async function renameItem(folder: string, title: string, opts: { version: string }): Promise<{ folder: string; name: string; renamed: boolean }> {
  title = title.trim();
  if (!title) throw new Error("A name, please.");
  const assetFile = path.join(folder, "asset.json");
  if (!fs.existsSync(assetFile)) throw new Error(`There is no Desk item at ${folder}.`);
  const old = itemName(folder);
  const wanted = slug(title);
  let target = folder;
  let name = old;
  if (wanted !== old) {
    ({ folder: target, name } = freeFolder(path.dirname(folder), wanted));
    await renameFolder(folder, target);
    const oldRaw = path.join(folder, "source", "raw", old);
    const newRaw = path.join(target, "source", "raw", name);
    if (fs.existsSync(path.join(target, "source", "raw", old))) fs.renameSync(path.join(target, "source", "raw", old), newRaw);
    // Its records keep absolute paths: they follow the move.
    if (fs.existsSync(newRaw)) {
      const from = [oldRaw, JSON.stringify(oldRaw).slice(1, -1)];
      const to = [newRaw, JSON.stringify(newRaw).slice(1, -1)];
      for (const f of jsonFiles(newRaw)) {
        let text = fs.readFileSync(f, "utf8");
        const before = text;
        for (let i = 0; i < from.length; i++) text = text.split(from[i]).join(to[i]);
        if (text !== before) fs.writeFileSync(f, text);
      }
    }
  }
  await renameInside(path.join(target, "source", "raw", name), name);
  const asset = readRecord<AssetRecord>(target);
  const was = asset.name;
  asset.name = title;
  asset.history.push({ tool: `EDGEfab ${opts.version}`, did: `Renamed from "${was}" to "${title}"`, date: new Date().toISOString() });
  fs.writeFileSync(path.join(target, "asset.json"), JSON.stringify(asset, null, 2));
  return { folder: target, name, renamed: target !== folder };
}
