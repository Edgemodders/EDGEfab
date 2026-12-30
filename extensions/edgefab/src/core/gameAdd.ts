// Add to Project for a game prop (FMd step 3, plan.md "FM in stages"): the game's mesh copied into the project at the
// prop's own path, so the game's file is never replaced and every place the game uses it stays as it is.
//
//   source\archive\<mod>\props\<name>\<name>.mesh          the game's mesh, as it is, every appearance kept
//   ...\materials\<part>__<appearance>.mlsetup and .mi     each weathered part's layers (EDGEmat's layerPart)
//   ...\weathering\<look>\<part>.mlmask                    its own masks first, then the weathering's
//   ...\<name>.ent, <name>_<look>.ent                       the prop to place, in its own look and in each new one
//   source\raw\<mod>\props\<name>\<name>.edgefab.json      where it came from
//
// A layered part keeps its own layers (layerPart's keep, EDGEmat #25); a part on one material takes the base named in
// Weather a Part, as a made prop's does. The mesh carries its own collision (the air conditioner's: a box in its
// physics data), so the entity is an entPhysicalMeshComponent by default. Decals placed on a game prop stay on the
// Desk for now: the copy's geometry isn't imported again.

import * as fs from "node:fs";
import * as path from "node:path";
import { slug } from "./config";
import { readGame } from "./gameRecord";
import { putNormalUnder } from "./weatherOver";
import { readWeather } from "./weather";
import type { AssetRecord } from "./make";
import { readPrepared } from "./prepare";
import { hasMotion, planMotion } from "./propMotion";
import { boxOf, propEntityJson, onDisk, toGame, AddError, DefaultCollision, type AddRequest, type AddResult, type AddedLook } from "./addToProject";
import { readRecord } from "./record";

export async function addGameProp(req: AddRequest): Promise<AddResult> {
  const log = req.log ?? (() => undefined);
  const collision = req.collision ?? DefaultCollision;
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, "");
  const itemRaw = path.join(req.item, "source", "raw", itemName);
  const game = readGame(itemRaw);
  if (!game) throw new AddError(`${itemName} has no game.json: open it from the game again.`);
  const asset = readRecord<AssetRecord>(req.item);
  const name = slug(req.name ?? itemName, "prop");
  const mod = slug(req.mod ?? req.project.name, "mod");
  const folder = toGame(mod, "props", name);
  const mesh = toGame(folder, `${name}.mesh`);
  const entity = toGame(folder, `${name}.ent`);
  const meshFile = onDisk(req.project.archive, mesh);
  const recordDir = onDisk(req.project.raw, folder);
  const record = path.join(recordDir, `${name}.edgefab.json`);
  const replaced = fs.existsSync(record);
  const notes: string[] = [];
  const written = new Set<string>();
  const rel = (f: string) => path.relative(req.project.dir, f);
  const first = game.appearances[0]?.name ?? "default";

  // 1. The game's mesh, fresh each time, so a look made again doesn't pile on the last one.
  log(`Copying ${game.mesh} from the game`);
  fs.mkdirSync(path.dirname(meshFile), { recursive: true });
  // A project's own mesh, one the game doesn't have, is copied from the project it was opened from.
  const own = (asset.madeFrom as { game?: { file?: string } }).game?.file;
  await req.call("archive.extract", { path: game.mesh, outFile: meshFile }).catch((e) => {
    if (!own || !fs.existsSync(own)) throw e;
    fs.copyFileSync(own, meshFile);
    notes.push(`The game has no ${path.win32.basename(game.mesh)}: copied from ${own}.`);
  });
  if (!fs.existsSync(meshFile)) throw new AddError(`The game has no mesh at ${game.mesh}.`);
  written.add(rel(meshFile));
  const read = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
  if (!read.json) throw new AddError(`REDbridge couldn't read ${game.mesh}.`);
  const root = JSON.parse(read.json).Data.RootChunk;
  const hasPhysics = JSON.stringify(root.parameters ?? []).includes("physicsData");
  const box = boxOf(root);
  if (collision === "physical" && !hasPhysics) notes.push("The game's mesh has no collision of its own, so V may walk through it: try the box collision setting.");

  // What moves by itself (MOb): the mesh's submeshes by the entry each wears in its first appearance.
  const parts = readPrepared(itemRaw);
  const chunks = ((root.appearances?.[0]?.Data?.chunkMaterials ?? []) as unknown[]).map((c) => String((c as { $value?: string })?.$value ?? c));
  const motionNotes: string[] = [];
  const plan = parts && hasMotion(itemRaw)
    ? await planMotion({ raw: itemRaw, glb: parts.glb, height: parts.size.height, name, chunks, partName: (m) => game.parts.find((p) => p.material === m)?.name ?? m, notes: motionNotes })
    : undefined;
  if (plan && collision !== "none") motionNotes.push(plan.solid ? "What moves isn't solid, but the game's own collision still stands where it rests." : "It moves, so it isn't solid: V walks through it.");
  notes.push(...(plan?.words ?? []).map((w) => `In the game ${w}.`), ...motionNotes);

  // 2. The prop in its own look.
  const entityFile = onDisk(req.project.archive, entity);
  await req.call("cr2w.fromJson", { outFile: entityFile, json: JSON.stringify(propEntityJson(mesh, name, collision, box, first, plan)) });
  written.add(rel(entityFile));

  // 3. Each look: its parts layered through EDGEmat as a new appearance, an entity to place it.
  const looks: AddedLook[] = [];
  for (const look of readWeather(itemRaw).looks) {
    const suffix = look.appearance.slice(itemName.length + 1);
    const appearance = `${name}_${suffix}`;
    const added: AddedLook = { appearance, entity: toGame(folder, `${name}_${suffix}.ent`), parts: [], decals: [], skipped: [] };
    looks.push(added);
    for (const [material, part] of Object.entries(look.parts)) {
      if (!req.layerPart) {
        added.skipped.push({ part: material, why: "EDGEmat's layered materials aren't here (EDGEmat 0.4 or later)" });
        continue;
      }
      const gamePart = game.parts.find((p) => p.material === material);
      const keep = !!part.own;
      if (!keep && !part.base) {
        added.skipped.push({ part: material, why: gamePart?.kind === "layered" ? "it was weathered before its own layers could be kept: weather it again" : "it wears one game material, not layers: pick a base surface for it in Weather a Part" });
        continue;
      }
      const partFiles: string[] = [];
      const toRaw = onDisk(req.project.raw, toGame(folder, "weathering", suffix));
      try {
        const from = path.join(itemRaw, "weathering", suffix);
        fs.mkdirSync(path.join(toRaw, `${material}_layers`), { recursive: true });
        for (const f of fs.readdirSync(path.join(from, `${material}_layers`))) fs.copyFileSync(path.join(from, `${material}_layers`, f), path.join(toRaw, `${material}_layers`, f));
        const list = path.join(toRaw, `${material}.masklist`);
        fs.copyFileSync(path.join(from, `${material}.masklist`), list);
        partFiles.push(list, ...fs.readdirSync(path.join(toRaw, `${material}_layers`)).map((f) => path.join(toRaw, `${material}_layers`, f)));
        for (const f of partFiles) written.add(rel(f));
        await req.call("project.import", { file: list, rawDir: req.project.raw, archiveDir: req.project.archive });
        const mask = toGame(folder, "weathering", suffix, `${material}.mlmask`);
        partFiles.push(onDisk(req.project.archive, mask));
        if (!fs.existsSync(onDisk(req.project.archive, mask))) throw new Error("REDbridge didn't make its .mlmask");
        written.add(rel(onDisk(req.project.archive, mask)));
        const r = await req.layerPart({
          mesh,
          part: material,
          appearance,
          ...(keep ? { keep: true } : { base: { surface: part.base! } }),
          layers: part.layers.map((l) => ({ surface: l.surface })),
          mask,
        });
        if (keep && r.kept !== undefined && r.kept !== part.own) throw new Error(`EDGEmat kept ${r.kept} of its own layers, and its mask has ${part.own}: weather it again`);
        if (keep && r.kept === undefined) throw new Error("this EDGEmat can't keep a part's own layers yet (EDGEmat #25, in EDGEmat 0.4)");
        for (const f of r.written ?? []) written.add(rel(path.isAbsolute(f) ? f : onDisk(req.project.archive, f)));
        const mi = (r.written ?? []).find((f) => /\.mi$/i.test(f));
        if (keep && gamePart?.normal && mi) await putNormalUnder(req.call, req.project.archive, mi, gamePart.normal);
        for (const n of r.notes ?? []) notes.push(`${appearance}: ${n}`);
        added.parts.push(material);
      } catch (e) {
        for (const f of partFiles) {
          fs.rmSync(f, { force: true });
          written.delete(rel(f));
        }
        fs.rmSync(path.join(toRaw, `${material}_layers`), { recursive: true, force: true });
        added.skipped.push({ part: material, why: e instanceof Error ? e.message : String(e) });
      }
    }
    if (look.decals?.length) notes.push(`The look ${suffix}: its ${look.decals.length} decal${look.decals.length === 1 ? "" : "s"} stay on the Desk for now; a game prop's decals go into the project in a later step.`);
    if (added.parts.length) {
      const lookEntity = onDisk(req.project.archive, added.entity);
      await req.call("cr2w.fromJson", { outFile: lookEntity, json: JSON.stringify(propEntityJson(mesh, name, collision, box, appearance, plan)) });
      written.add(rel(lookEntity));
      notes.push(`The look ${suffix} is ${added.entity}: place it as the prop in that look (${added.parts.length} part${added.parts.length === 1 ? "" : "s"} weathered).`);
    }
    for (const s of added.skipped) notes.push(`The look ${suffix}: ${s.part} stays unweathered, since ${s.why}.`);
  }
  notes.push(`A copy of the game's ${path.win32.basename(game.mesh)}: the game's own file stays as it is, and so does every place the game uses it.`);

  // 4. Where it came from.
  fs.mkdirSync(recordDir, { recursive: true });
  written.add(rel(record));
  const out = {
    name,
    asset: { id: asset.id, name: asset.name, from: asset.from, madeFrom: asset.madeFrom, license: asset.license },
    game: game.mesh,
    mesh,
    entity,
    collision,
    materials: [],
    swapped: [],
    looks: looks.filter((l) => l.parts.length).map((l) => ({ appearance: l.appearance, entity: l.entity, parts: l.parts, decals: [] })),
    ...(plan ? { motion: plan.words } : {}),
    ...(motionNotes.length ? { motionNotes } : {}),
    added: new Date().toISOString(),
    files: [...written],
  };
  fs.writeFileSync(record, JSON.stringify(out, null, 2));
  return { mesh, entity, raw: "", record, collision, materials: [], files: [...written], replaced, kept: [], texturesKept: 0, swapped: [], looks, motion: plan?.words ?? [], motionNotes, solid: collision !== "none" && (!plan || !!plan.solid), notes };
}
