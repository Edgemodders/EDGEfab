// F3c, Edit in Blender (plan.md, "F3 Blender sources, in stages"): a Desk prop opened in Blender's window, by hand,
// each save there taken back onto the Desk and prepared again. EDGEfab's own, not REDcode's, which works in a
// project only and imports each save straight over the project's mesh (the owner, 2026-11-29). No VS Code imports:
// the extension and the MCP server both run it.
//
// What Blender opens: the prop as the game gets it (level of detail 1 of its prepared model), one object per part
// named by its part, each with its own material and textures, at its real size, its front on Blender's front (-Y,
// glTF's +Z), without the back faces prepare added (they would be doubled) and without the glow EDGEfab painted on
// (put back after). The Blender file is kept in the item (edit.blend), so the next Edit in Blender opens it as the
// modder left it, modifiers and all.
//
// Each save in that window exports the visible meshes (core/blender.ts, the same export as Import a Model) to
// edit_saved.glb, which takeEdit prepares like any Blender model (turned half round to face forward, its objects'
// names as parts), keeps as edited.glb (the item's source from then on, so Fix Mesh starts from it) and puts the
// painted glow back on. The model before the first save is kept in before_edit/, for Undo Blender Edits.

import { notForGameProps } from "./gameRecord";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NodeIO, getBounds, type Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, prune } from "@gltf-transform/functions";
import { BlenderError, ExportPython, blenderToGlb, describeReport, findBlender, needsBlender, type BlenderReport } from "./blender";
import { BeforeFix, addHistory, describeLevels, itemOf, preparedFiles, type FixRecord } from "./fix";
import { keepPaintedGlow } from "./glow";
import { renameInside } from "./make";
import { prepareModel, readPrepared, type PrepareResult } from "./prepare";
import { quiet } from "./quiet";

/** The files of an edit, in the item's model folder (source/raw/<name>/). */
export const EditFiles = {
  /** The modder's Blender file, kept between sessions. */
  blend: "edit.blend",
  /** What a new Blender file starts from: the prop as Blender opens it. */
  start: "edit_start.glb",
  /** The last save, as Blender exported it, and Blender's report on it. */
  saved: "edit_saved.glb",
  report: "edit_saved.json",
  /** The last save taken: the item's source model from then on. */
  edited: "edited.glb",
  /** When editing started, how many saves were taken, and the prepared model's shape at the last one. */
  record: "edit.json",
  /** The model before the first save, for Undo Blender Edits. */
  before: "before_edit",
  /** The last save from Blender's window: taken (what EDGEfab said and checked) or refused (why). For an assistant
   *  that changed the prop through a Blender MCP server and can't see VS Code's message (F3d). */
  last: "edit_last.json",
} as const;

/** Files of an edit that stay out of the Library (the Library keeps the Blender file and the edited model). */
export const EditScratch = [EditFiles.before, EditFiles.start, EditFiles.saved, EditFiles.report, EditFiles.last, "edit.blend1"];

export interface EditRecord {
  /** When this Blender file was started from the prop. */
  started: string;
  /** The last save taken. */
  date?: string;
  saves: number;
  blender?: string;
  /** The prepared model's shape (its levels of detail and size) when the Blender file last matched it: when the
   *  prop changes otherwise (Fix Mesh, Set Size, Undo Fix), the Blender file is out of date. */
  shape: string;
}

export interface EditResult {
  folder: string;
  name: string;
  /** What changed, in plain sentences. */
  said: string[];
  prepared: PrepareResult;
  /** Things to know: glow that couldn't be kept, a fix that is gone. */
  notes: string[];
  /** Saves taken from Blender since the first one (the Desk's count). */
  saves: number;
  parts: { now: string[]; added: string[]; gone: string[] };
  /** What may be wrong with the new shape, in plain sentences (checkEdit): taken all the same, for the modder or the
   *  assistant to look at. */
  checks: string[];
  report?: BlenderReport;
}

/** The last save from Blender's window, taken or refused (EditFiles.last). */
export interface LastEdit {
  date: string;
  taken: boolean;
  /** Taken: what changed. Refused: why, and that the prop is as it was. */
  said: string[];
  notes: string[];
  checks: string[];
  parts?: { now: string[]; added: string[]; gone: string[] };
  saves?: number;
}

export class EditError extends Error {}

const readJson = <T>(file: string): T | undefined => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
};

/** The prepared model's shape, for telling when the Blender file no longer matches it. Rename and glow don't change it. */
function shapeOf(p: PrepareResult): string {
  const s = [p.submeshes.map((x) => `${x.lod}:${x.triangles}:${x.vertices}`).sort().join(","), Math.round(p.size.height * 1000)].join("|");
  return createHash("sha256").update(s).digest("hex").slice(0, 16);
}

/** Whether a Desk prop was edited in Blender (Undo Blender Edits can put it back), and its Blender file. */
export function editState(folder: string): { edited: boolean; record?: EditRecord; blend?: string } {
  const { raw } = itemOf(folder);
  const blend = path.join(raw, EditFiles.blend);
  return {
    edited: fs.existsSync(path.join(raw, EditFiles.before, "prepared.json")),
    record: readJson<EditRecord>(path.join(raw, EditFiles.record)),
    ...(fs.existsSync(blend) ? { blend } : {}),
  };
}

/** Drops the triangles that are another's back face (the same corners wound the other way), keeping the first. */
function dropBackFaces(prim: Primitive): number {
  const pos = prim.getAttribute("POSITION")!.getArray()!;
  const n = pos.length / 3;
  const indices = prim.getIndices();
  const idx = indices ? Array.from(indices.getArray()!) : Array.from({ length: n }, (_, i) => i);
  const at = (v: number) => `${Math.round(pos[3 * v] * 1e5)},${Math.round(pos[3 * v + 1] * 1e5)},${Math.round(pos[3 * v + 2] * 1e5)}`;
  // A triangle by its corners in winding order, started at the smallest, so a turn of the same triangle matches.
  const cycle = (a: string, b: string, c: string) => {
    const r = [a, b, c];
    const k = r.indexOf([...r].sort()[0]);
    return [r[k], r[(k + 1) % 3], r[(k + 2) % 3]].join(";");
  };
  const fronts = new Map<string, number>();
  const kept: number[] = [];
  let dropped = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [at(idx[t]), at(idx[t + 1]), at(idx[t + 2])];
    const back = cycle(a, c, b);
    const waiting = fronts.get(back) ?? 0;
    if (waiting > 0) {
      fronts.set(back, waiting - 1);
      dropped++;
      continue;
    }
    const front = cycle(a, b, c);
    fronts.set(front, (fronts.get(front) ?? 0) + 1);
    kept.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  if (!dropped || !indices) return 0;
  indices.setArray(new Uint32Array(kept));
  compactPrimitive(prim);
  return dropped;
}

/**
 * The prop as Blender opens it, from its prepared model to look at (view.glb, which has the textures): level of
 * detail 1, an object per part named by the part, its materials named the same, its front turned to glTF's +Z
 * (Blender's front), the back faces prepare added and the painted glow taken off.
 */
async function writeStart(name: string, raw: string, prepared: PrepareResult, out: string): Promise<{ parts: string[]; backFaces: number }> {
  const view = prepared.view && fs.existsSync(prepared.view) ? prepared.view : undefined;
  if (!view) throw new EditError(`${name} has no model with textures to open (view.glb): make it again first.`);
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(view);
  const root = doc.getRoot();
  const prefix = `${name}_`;
  const plain = (material: string) => (material.startsWith(prefix) ? material.slice(prefix.length) : material);
  const painted = new Set(prepared.glow.filter((g) => g.painted).map((g) => g.material));
  const parts: string[] = [];
  let backFaces = 0;
  for (const node of [...root.listNodes()]) {
    const mesh = node.getMesh();
    if (!mesh || !/_LOD_1$/.test(mesh.getName())) {
      if (mesh) mesh.dispose();
      node.dispose();
      continue;
    }
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial();
      if (material?.getDoubleSided()) backFaces += dropBackFaces(prim);
      prim.setAttribute("TANGENT", null);
      // Turned half round about the up axis: glTF's -Z (the game's forward) to +Z (Blender's front).
      for (const semantic of ["POSITION", "NORMAL"]) {
        const a = prim.getAttribute(semantic);
        if (!a) continue;
        const v = a.getArray()!.slice();
        for (let i = 0; i < v.length; i += 3) {
          v[i] = -v[i];
          v[i + 2] = -v[i + 2];
        }
        a.setArray(v);
      }
      if (material) {
        if (painted.has(material.getName())) {
          material.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null);
          material.setExtension("KHR_materials_emissive_strength", null);
        }
        material.setName(plain(material.getName()));
      }
    }
    const part = plain(mesh.listPrimitives()[0]?.getMaterial()?.getName() ?? mesh.getName());
    node.setName(part);
    mesh.setName(part);
    parts.push(part);
  }
  await doc.transform(prune({ keepAttributes: true }));
  root.getAsset().generator = "EDGEfab, Edit in Blender";
  await io.write(out, doc);
  return { parts, backFaces };
}

/**
 * The files Blender opens for a Desk prop: its Blender file when it has one, else a new one started from the prop
 * (edit_start.glb, written each time, as the prop is now). `stale` when the prop changed since the Blender file last matched it (Fix Mesh, Set Size); with
 * `fresh`, the Blender file goes and a new one starts from the prop as it is now.
 */
export async function editFiles(folder: string, opts: { fresh?: boolean } = {}): Promise<{ folder: string; name: string; raw: string; blend: string; start: string; saved: string; report: string; stale: boolean; started: boolean }> {
  const { raw, name } = itemOf(folder);
  const prepared = readPrepared(raw);
  if (!prepared) throw new EditError(`${name} isn't a model yet: make it first.`);
  const file = (f: string) => path.join(raw, f);
  const blend = file(EditFiles.blend);
  const record = readJson<EditRecord>(file(EditFiles.record));
  if (opts.fresh) for (const f of [EditFiles.blend, "edit.blend1"]) fs.rmSync(file(f), { force: true });
  let started = false;
  let stale = false;
  // Always the prop as it is now: a new Blender file starts from it, and an assistant's Blender can too (fab_edit).
  await writeStart(name, raw, prepared, file(EditFiles.start));
  if (!fs.existsSync(blend)) {
    const now: EditRecord = { started: new Date().toISOString(), saves: record?.saves ?? 0, shape: shapeOf(prepared), ...(record?.blender ? { blender: record.blender } : {}) };
    fs.writeFileSync(file(EditFiles.record), JSON.stringify(now, null, 2));
    started = true;
  } else stale = !record || record.shape !== shapeOf(prepared);
  return { folder, name, raw, blend, start: file(EditFiles.start), saved: file(EditFiles.saved), report: file(EditFiles.report), stale, started };
}

type Box = { min: number[]; max: number[] };

/** Each part's box at full detail (level 1), from the prepared game model: its submesh_NN_LOD_1 nodes, by material. */
async function partBoxes(p: PrepareResult): Promise<Map<string, Box>> {
  const boxes = new Map<string, Box>();
  if (!p.parts?.length || !fs.existsSync(p.glb)) return boxes;
  const partOf = new Map(p.parts.map((x) => [x.material, x.name]));
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(p.glb);
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh() || !/_LOD_1$/.test(node.getName())) continue;
    const material = node.getMesh()!.listPrimitives()[0]?.getMaterial()?.getName();
    const part = material ? partOf.get(material) : undefined;
    if (!part) continue;
    const b = getBounds(node);
    const had = boxes.get(part);
    boxes.set(part, had ? { min: had.min.map((v, i) => Math.min(v, b.min[i])), max: had.max.map((v, i) => Math.max(v, b.max[i])) } : { min: [...b.min], max: [...b.max] });
  }
  return boxes;
}

/** How far apart two boxes are (0 when they touch or overlap). */
const gapOf = (a: Box, b: Box) => Math.hypot(...[0, 1, 2].map((i) => Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i])));

/** Each part's gap to the nearest other part, and that part. */
function gaps(boxes: Map<string, Box>): Map<string, { gap: number; nearest: string }> {
  const out = new Map<string, { gap: number; nearest: string }>();
  for (const [name, box] of boxes) {
    let best = { gap: Infinity, nearest: "" };
    for (const [other, b] of boxes) if (other !== name) {
      const g = gapOf(box, b);
      if (g < best.gap) best = { gap: g, nearest: other };
    }
    if (best.nearest) out.set(name, best);
  }
  return out;
}

const fullDetail = (p: PrepareResult) => p.submeshes.filter((s) => s.lod === 1).reduce((a, s) => a + s.triangles, 0);
const cm = (m: number) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`);

/**
 * What may be wrong with a prop's new shape, in plain sentences, from the prepared model before and after (F3d: an
 * assistant changing a prop through a Blender MCP server can't see it as the modder does, so EDGEfab looks for the
 * usual slips). Nothing here refuses the save: prepare already refuses what the game can't take (a part without UVs).
 * - A part that doesn't touch the rest, when it is new or touched it before: a handle that ended up beside the prop.
 * - Much heavier: over three times the triangles at full detail and over 50,000 (a subdivision left on).
 * - Much bigger or smaller: under 0.8 or over 1.25 times as tall (a size slip in metres and centimetres).
 */
export async function checkEdit(old: PrepareResult, now: PrepareResult, boxesBefore?: Map<string, Box>): Promise<string[]> {
  const checks: string[] = [];
  const before = gaps(boxesBefore ?? (await partBoxes(old).catch(() => new Map<string, Box>())));
  const after = gaps(await partBoxes(now).catch(() => new Map<string, Box>()));
  const apart = Math.max(0.01, 0.01 * now.size.height);
  for (const [part, g] of after) {
    if (g.gap <= apart) continue;
    const was = before.get(part);
    if (was && was.gap > apart) continue; // apart before too: meant so
    checks.push(`${part} doesn't touch the rest: it is ${cm(g.gap)} from ${g.nearest}. If it should be attached, move it in Blender and save again.`);
  }
  const t0 = fullDetail(old), t1 = fullDetail(now);
  if (t0 && t1 > 3 * t0 && t1 > 50_000) checks.push(`It has ${(t1 / t0).toFixed(1)} times the triangles it had at full detail (${t0.toLocaleString("en-US")} to ${t1.toLocaleString("en-US")}): check nothing was subdivided by mistake.`);
  const ratio = now.size.height / old.size.height;
  if (ratio > 1.25 || ratio < 0.8) checks.push(`It is ${now.size.height.toFixed(2)} m tall now, ${ratio.toFixed(2)} times what it was (${old.size.height.toFixed(2)} m): check the size is meant (Blender works in metres).`);
  return checks;
}

/** The last save from Blender's window, taken or refused, as an assistant asks for it (fab_edit 'last'). `waiting`:
 *  Blender saved after it, and that save is still being taken (or nothing is watching that Blender). */
export function lastEdit(folder: string): (LastEdit & { waiting: boolean }) | undefined {
  const { raw } = itemOf(folder);
  const last = readJson<LastEdit>(path.join(raw, EditFiles.last));
  const saved = path.join(raw, EditFiles.saved);
  const savedAt = fs.existsSync(saved) ? fs.statSync(saved).mtimeMs : 0;
  if (!last) return savedAt ? { date: new Date(savedAt).toISOString(), taken: false, said: [], notes: [], checks: [], waiting: true } : undefined;
  return { ...last, waiting: savedAt > Date.parse(last.date) };
}

/** Records a save from Blender's window that wasn't taken: why, and that the prop is as it was. */
export function recordRefused(folder: string, message: string): void {
  const { raw } = itemOf(folder);
  const last: LastEdit = { date: new Date().toISOString(), taken: false, said: [message], notes: [], checks: [] };
  fs.writeFileSync(path.join(raw, EditFiles.last), JSON.stringify(last, null, 2));
}

/** The prepared files moved from `from` into `raw` (prepare wrote them beside each other), their record pointing there. */
function moveIn(from: string, raw: string): void {
  for (const f of fs.readdirSync(from)) {
    const to = path.join(raw, f);
    fs.rmSync(to, { force: true });
    fs.renameSync(path.join(from, f), to);
  }
}

/**
 * Takes a model back as a Desk prop's new shape: a save from Blender (edit_saved.glb), or any model file (a GLB, or
 * a .blend, .fbx or .obj through Blender in the background), such as one an assistant made in Blender (F3d). It is
 * prepared like any Blender model; its size is what it is in the file; the painted glow goes back on. The prop as it
 * was before the first one is kept for Undo Blender Edits. If prepare refuses it (a part without UVs), the prop
 * stays as it was.
 */
export async function takeEdit(folder: string, file: string, opts: { version: string; blender?: string; report?: BlenderReport }): Promise<EditResult> {
  const { raw, name } = itemOf(folder);
  const old = readPrepared(raw);
  if (!old) throw new EditError(`${name} isn't a model yet: make it first.`);
  if (!fs.existsSync(file)) throw new EditError(`There is no file at ${file}.`);
  const p = (f: string) => path.join(raw, f);
  // Where each part sat, read before the new model's files take the old ones' place (for checkEdit).
  const boxesBefore = await partBoxes(old).catch(() => new Map<string, Box>());

  // A .blend, .fbx or .obj through Blender first, as Import a Model does.
  let glb = file;
  let report = opts.report;
  const work = fs.mkdtempSync(path.join(raw, ".edit-"));
  try {
    if (needsBlender(file)) {
      glb = path.join(work, "from_file.glb");
      try {
        report = await blenderToGlb(file, glb, { blender: opts.blender ?? (await findBlender()) });
      } catch (e) {
        throw new EditError(`${e instanceof Error ? e.message : String(e)} ${name} is as it was.`);
      }
    } else if (!/\.(glb|gltf)$/i.test(file)) throw new EditError(`Edit in Blender takes back a .glb, .gltf, .blend, .fbx or .obj, not ${path.basename(file)}.`);

    // Prepared aside first, so a model prepare refuses leaves the prop as it was.
    const out = path.join(work, "prepared");
    let prepared: PrepareResult;
    try {
      prepared = await prepareModel(glb, out, name, { by: "other" });
    } catch (e) {
      throw new EditError(`${e instanceof Error ? e.message : String(e)} ${name} is as it was: change it in Blender and save again.`);
    }
    const kept = path.join(work, "edited.glb");
    fs.copyFileSync(glb, kept);

    const record = readJson<EditRecord>(p(EditFiles.record));
    const fix = readJson<FixRecord>(p("fix.json"));
    const notes: string[] = [];
    // The first save: the prop as it was, fixed or not, kept for Undo. A fix from before this Blender file is in it.
    const before = p(EditFiles.before);
    const first = !fs.existsSync(path.join(before, "prepared.json"));
    if (first) {
      fs.rmSync(before, { recursive: true, force: true });
      fs.mkdirSync(before, { recursive: true });
      for (const f of preparedFiles(raw, old)) fs.copyFileSync(f, path.join(before, path.basename(f)));
      for (const f of ["fixed.glb", "fix.json"]) if (fs.existsSync(p(f))) fs.renameSync(p(f), path.join(before, f));
      if (fs.existsSync(p(BeforeFix))) fs.renameSync(p(BeforeFix), path.join(before, BeforeFix));
    } else if (fix) {
      // Fix Mesh ran on an earlier save; this Blender file was started before it unless it was started again since.
      if (!(record?.started && fix.date <= record.started)) notes.push("Fix Mesh ran on your last save, and this save from Blender doesn't have its changes: Fix Mesh again if you want them.");
      for (const f of ["fixed.glb", "fix.json"]) fs.rmSync(p(f), { force: true });
      fs.rmSync(p(BeforeFix), { recursive: true, force: true });
    }

    // The new model in place of the old; the old one's files it doesn't use go once the painted glow is back on.
    const oldFiles = preparedFiles(raw, old);
    moveIn(out, raw);
    fs.rmSync(p(EditFiles.edited), { force: true });
    fs.renameSync(kept, p(EditFiles.edited));
    // Its record points at the item, where the files now are.
    const here = (f: string) => p(path.basename(f));
    prepared.glb = here(prepared.glb);
    if (prepared.view) prepared.view = here(prepared.view);
    prepared.textures = prepared.textures.map((t) => ({ ...t, file: here(t.file) }));
    prepared.glow = prepared.glow.map((g) => (g.texture ? { ...g, texture: here(g.texture) } : g));
    // Where the prop came from stays in its notes: the half turn this prepare made only undoes the start GLB's
    // (EDGEfab's own round trip), and the size it was scaled to holds while Blender kept it.
    const facing = (n: string) => n.startsWith("Turned ");
    const scaled = (n: string) => n.startsWith("Scaled to ");
    const sameSize = Math.abs(prepared.size.height - old.size.height) <= 0.01 * old.size.height;
    prepared.notes = [...(old.notes ?? []).filter(facing), ...(sameSize ? (old.notes ?? []).filter(scaled) : []), ...prepared.notes.filter((n) => !facing(n))];
    if (old.sizeUnknown) {
      prepared.sizeUnknown = true;
      prepared.notes = [...prepared.notes, "It has no real size yet (Tripo gives none for models in parts): set its size before adding it to a project."];
    }
    fs.writeFileSync(p("prepared.json"), JSON.stringify(prepared, null, 2));
    notes.push(...(await keepPaintedGlow(folder, old.glow.filter((g) => g.painted))));
    const now = readPrepared(raw)!;
    const used = new Set(preparedFiles(raw, now).map((f) => f.toLowerCase()));
    for (const f of oldFiles) if (!used.has(f.toLowerCase())) fs.rmSync(f, { force: true });

    const was = old.parts?.map((x) => x.name) ?? [];
    const parts = now.parts?.map((x) => x.name) ?? [];
    const added = parts.filter((x) => !was.includes(x));
    const gone = was.filter((x) => !parts.includes(x));
    const said: string[] = [];
    const blender = report?.blender ? `Blender ${report.blender}` : "Blender";
    said.push(
      parts.length
        ? `Took your save from ${blender}: ${parts.length} part${parts.length === 1 ? "" : "s"}${added.length ? `, added: ${added.join(", ")}` : ""}${gone.length ? `, gone: ${gone.join(", ")}` : ""}.`
        : `Took your save from ${blender}.`,
    );
    if (Math.abs(now.size.height - old.size.height) > 0.01 * old.size.height) said.push(`Now ${now.size.height.toFixed(2)} m tall (it was ${old.size.height.toFixed(2)} m).`);
    const levels = describeLevels(old, now);
    if (levels) said.push(levels);
    if (report) said.push(...describeReport(report).slice(1));
    const checks = await checkEdit(old, now, boxesBefore);

    const next: EditRecord = { started: record?.started ?? new Date().toISOString(), date: new Date().toISOString(), saves: (record?.saves ?? 0) + 1, shape: shapeOf(now), ...(report?.blender ? { blender: report.blender } : {}) };
    fs.writeFileSync(p(EditFiles.record), JSON.stringify(next, null, 2));
    const last: LastEdit = { date: new Date().toISOString(), taken: true, said, notes, checks, parts: { now: parts, added, gone }, saves: next.saves };
    fs.writeFileSync(p(EditFiles.last), JSON.stringify(last, null, 2));
    addHistory(folder, `Edited in ${blender}: ${said.join(" ")}${checks.length ? ` Check: ${checks.join(" ")}` : ""}`, opts.version);
    return { folder, name, said, prepared: now, notes, saves: next.saves, parts: { now: parts, added, gone }, checks, ...(report ? { report } : {}) };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Undo Blender Edits: the prop as it was before the first save from Blender taken back (fixed, if it was), and the
 * Blender file with the edits gone, so the next Edit in Blender starts from the prop again.
 */
export async function undoEdit(folder: string, opts: { version: string }): Promise<PrepareResult> {
  const { raw, name } = itemOf(folder);
  const before = path.join(raw, EditFiles.before);
  if (!fs.existsSync(path.join(before, "prepared.json"))) throw new EditError(`${name} hasn't been edited in Blender, so there is nothing to undo.`);
  const now = readPrepared(raw);
  for (const f of now ? preparedFiles(raw, now) : []) fs.rmSync(f, { force: true });
  for (const f of [EditFiles.edited, EditFiles.blend, "edit.blend1", EditFiles.record, EditFiles.start, EditFiles.saved, EditFiles.report, EditFiles.last, "fixed.glb", "fix.json"]) fs.rmSync(path.join(raw, f), { force: true });
  fs.rmSync(path.join(raw, BeforeFix), { recursive: true, force: true });
  for (const f of fs.readdirSync(before)) fs.renameSync(path.join(before, f), path.join(raw, f));
  fs.rmSync(before, { recursive: true, force: true });
  // Renamed since: the files put back take the item's name (a fix kept inside them too).
  await renameInside(raw, name);
  if (fs.existsSync(path.join(raw, BeforeFix))) await renameInside(path.join(raw, BeforeFix), name);
  addHistory(folder, "Undid Edit in Blender: the model as it was before", opts.version);
  return readPrepared(raw)!;
}

// Edit in Blender's script, run in Blender's window: blender [edit.blend] --disable-autoexec --python <this> --
// <edit.blend> <edit_start.glb> <edit_saved.glb> <edit_saved.json>. A new Blender file is started from the prop and
// saved at once; then each save of that file exports its visible meshes and says so on stdout ("EDGEfab: saved").
export const EditScript = String.raw`
import bpy, json, os, sys
from bpy.app.handlers import persistent
` + ExportPython + String.raw`
args = sys.argv[sys.argv.index("--") + 1:]
blend, start, saved, report_path = args[0], args[1], args[2], args[3]

def edgefab_same(a, b):
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))

if not bpy.data.filepath or not edgefab_same(bpy.data.filepath, blend):
    bpy.ops.wm.read_homefile(use_empty=True)
    wanted = {"filepath": start, "merge_vertices": True}
    known = set(bpy.ops.import_scene.gltf.get_rna_type().properties.keys())
    edgefab_run(bpy.ops.import_scene.gltf, **dict((k, v) for k, v in wanted.items() if k in known))
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    print("EDGEfab: started " + blend, flush=True)
else:
    print("EDGEfab: opened " + blend, flush=True)

@persistent
def edgefab_saved(*_):
    if not bpy.data.filepath or not edgefab_same(bpy.data.filepath, blend):
        return  # saved as another file: not the prop's
    part = saved[:-4] + ".part.glb"
    try:
        report = edgefab_export(part)
        os.replace(part, saved)
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(report, f)
        print("EDGEfab: saved " + saved, flush=True)
    except Exception as e:
        lines = str(e).strip().splitlines()
        print("EDGEfab: not saved: " + (lines[-1] if lines else "Blender could not export the GLB."), flush=True)

bpy.app.handlers.save_post.append(edgefab_saved)
`;

/** Writes Edit in Blender's script into `dir` and answers its path. */
export function writeEditScript(dir = path.join(os.tmpdir(), "edgefab-edit")): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "edit_in_blender.py");
  fs.writeFileSync(file, EditScript);
  return file;
}

/** The arguments that open a Desk prop's Blender file in Blender's window, with Edit in Blender's script. */
export function blenderEditArgs(files: { blend: string; start: string; saved: string; report: string }, script: string): string[] {
  return [...(fs.existsSync(files.blend) ? [files.blend] : []), "--disable-autoexec", "--python", script, "--", files.blend, files.start, files.saved, files.report];
}

export interface EditSession {
  folder: string;
  blend: string;
  process: ChildProcess;
  /** Stops watching: Blender stays open, its saves no longer come back. */
  stop(): void;
}

/**
 * Opens a Desk prop in Blender's window and takes each save back (takeEdit), one at a time: a save made while one
 * is being taken is taken after it. For the extension and the MCP server alike.
 */
export async function openInBlender(
  folder: string,
  opts: {
    version: string;
    blender?: string;
    fresh?: boolean;
    onTaken?: (r: EditResult) => void;
    onFailed?: (message: string) => void;
    onExit?: () => void;
    log?: (line: string) => void;
    /** For checks only: more Python files Blender runs after Edit in Blender's script (one that saves and quits). */
    alsoRun?: string[];
  },
): Promise<EditSession & { stale: boolean; started: boolean }> {
  notForGameProps(folder, "edit");
  const blender = opts.blender ?? (await findBlender());
  if (!blender) throw new BlenderError("Blender isn't found: install it (blender.org or Steam), or set EDGEfab's Blender Path (edgefab.blenderPath) to blender.exe.");
  const files = await editFiles(folder, { fresh: opts.fresh });
  fs.rmSync(files.saved, { force: true });
  const script = writeEditScript();
  const args = blenderEditArgs(files, script);
  if (opts.alsoRun?.length) args.splice(args.indexOf("--"), 0, ...opts.alsoRun.flatMap((f) => ["--python", f]));
  const child = spawn(blender, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: false });
  let watching = true;
  let busy = false;
  let again = false;
  // A refused save is recorded for fab_edit 'last' too: an assistant driving this Blender can't see the message.
  const refused = (m: string) => {
    try {
      recordRefused(folder, m);
    } catch {
      // the item was moved or deleted meanwhile: nothing to record into
    }
  };
  const take = async (): Promise<void> => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      do {
        again = false;
        const report = readJson<BlenderReport>(files.report);
        try {
          opts.onTaken?.(await takeEdit(folder, files.saved, { version: opts.version, blender, report }));
        } catch (e) {
          const m = e instanceof Error ? e.message : String(e);
          refused(m);
          opts.onFailed?.(m);
        }
      } while (again && watching);
    } finally {
      busy = false;
    }
  };
  let pending = "";
  const relay = (d: Buffer) => {
    pending += String(d);
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";
    for (const line of lines) {
      const said = line.trim();
      if (!said.startsWith("EDGEfab:") && !/error|traceback/i.test(said)) continue;
      opts.log?.(said);
      if (!watching) continue;
      if (said.startsWith("EDGEfab: saved ")) void take();
      else if (said.startsWith("EDGEfab: not saved: ")) {
        const m = `Blender couldn't export your save: ${said.slice("EDGEfab: not saved: ".length)} The prop is as it was.`;
        refused(m);
        opts.onFailed?.(m);
      }
    }
  };
  child.stdout?.on("data", relay);
  child.stderr?.on("data", relay);
  child.on("error", (e) => {
    opts.onFailed?.(`Blender did not start: ${e.message}`);
  });
  child.on("exit", () => {
    watching = false;
    opts.onExit?.();
  });
  return {
    folder,
    blend: files.blend,
    process: child,
    stale: files.stale,
    started: files.started,
    stop: () => {
      watching = false;
    },
  };
}
