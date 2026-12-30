// A game prop in EDGEfab (FMd, plan.md "FM in stages"): Open in EDGEfab on a game .mesh puts it on the Desk as a
// <name>.prop.asset item, so Weather a Part and Put a Decal On work on it as on a made prop. Its parts are the
// mesh's material entries as its first appearance uses them; a decal entry is not a part. Read on the game's
// rich_airconditioner_a.mesh, 2026-12-10 (docs/testing.md, "FMd: checks"): WolvenKit's export (meshMaterials off)
// names every primitive's material "Default" and its nodes submesh_NN_LOD_n, so the entry comes from the
// appearance's chunkMaterials[NN]; UV0 is the layered body's own (0 to 1), which the game's masks and EDGEfab's
// weathering read. A layered part's own masks are exported too (a .masklist of PNGs), so its weathering goes on
// top of its own layers (EDGEmat #25 keeps them). The game's file is only read: what goes into a project is a copy
// at the prop's own path (Add to Project for a game prop, the next stage).

import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { NodeIO, type Document, type Material } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { deskDir, slug } from "./config";
import { ChunkInvisible } from "./decal";
import { freeFolder, type AssetRecord } from "./make";
import type { PreparedPart, PreparedSubmesh, PrepareResult } from "./prepare";
import { quiet } from "./quiet";
import { gameFile, type GamePart, type GameRecord } from "./gameRecord";
import { drawGameView, PlainColors } from "./gameView";
import { originOf } from "./record";

export { gameFile, readGame, isGameItem, type GamePart, type GameRecord } from "./gameRecord";

export class GamePropError extends Error {}

/** A game path as the archives know it: backslashes, lowercase, no leading slash. */
export const gamePath = (p: string) => p.trim().replace(/\//g, "\\").replace(/^\\+/, "").toLowerCase();

const value = (x: unknown): unknown => (x && typeof x === "object" && "$value" in (x as object) ? (x as { $value: unknown }).$value : x);
const depot = (x: unknown): string | undefined => {
  const d = (x as { DepotPath?: unknown } | undefined)?.DepotPath;
  const v = value(d);
  return typeof v === "string" && v ? v : undefined;
};

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The mesh's material entries, each with its material's base and values. */
function entriesOf(root: Json): { name: string; base: string; values: Record<string, unknown> }[] {
  const local: Json[] = root.localMaterialBuffer?.materials ?? [];
  const external: Json[] = root.externalMaterials ?? [];
  return (root.materialEntries ?? []).map((e: Json) => {
    const isLocal = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
    // Some meshes keep their materials in the older preload lists only (cargo_crate_a_destroyed), as EDGEmat reads them.
    const m: Json | undefined = isLocal ? (local[e.index] ?? root.preloadLocalMaterialInstances?.[e.index]?.Data) : undefined;
    const base = isLocal ? (depot(m?.baseMaterial) ?? "") : (depot(external[e.index]) ?? depot(root.preloadExternalMaterials?.[e.index]) ?? "");
    return { name: String(value(e.name)), base, values: valuesOf(m) };
  });
}

/** The settings a material instance gives, by name; a file it names as its game path. */
function valuesOf(m: Json | undefined): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const v of (m?.values ?? []) as Json[]) {
    const k = Object.keys(v).find((x) => x !== "$type");
    if (k) values[k] = depot(v[k]) ?? v[k];
  }
  return values;
}

const DecalBase = /decal/i;

/**
 * A part's name in plain words, from its entry: the words of the mesh's own name, single letters (variants a, b, ...)
 * and words like masksset dropped, so rich_airconditioner_b's entry rich_airconditioner_a_material_masksset is "body".
 */
function plainName(entry: string, mesh: string, kind: GamePart["kind"]): string {
  const stem = new Set(path.win32.basename(mesh, ".mesh").toLowerCase().split(/[_\s]+/));
  const words = entry
    .toLowerCase()
    .split(/[_\s]+/)
    .filter((w) => w && !stem.has(w) && w.length > 1 && !/^(ml|mi|material|materials|masksset|maskset|mask|mat|mt|\d+)$/.test(w));
  return words.join("_") || (kind === "decal" ? "decal" : "body");
}

/** World proxies and sector meshes: far stand-ins for whole blocks, not props (_mproxy files, _proxyhelper folders too). */
export const NotAProp = /\\sectors\\|proxy|\\_external\\/i;

/**
 * The game's meshes whose path holds every word (by the longest word through REDbridge's search, then the rest),
 * world proxies left out, the shortest paths first: a prop to open by its name, such as "air conditioner".
 */
export async function findGameMeshes(call: BridgeCall, words: string, limit = 50): Promise<string[]> {
  // Game paths join words with _ or nothing ("airconditioner"); match both.
  const parts = words.toLowerCase().split(/[\s_\\/.]+/).filter(Boolean);
  if (!parts.length) throw new GamePropError("Say what to look for, such as air conditioner.");
  const joined = parts.join("");
  const seed = parts.length > 1 ? joined : parts[0];
  const search = async (q: string) => ((await call("archive.search", { query: q, limit: 5000 })) as { items?: { name: string }[] }).items ?? [];
  let items = await search(seed);
  if (!items.length && parts.length > 1) items = await search([...parts].sort((a, b) => b.length - a.length)[0]);
  const flat = (s: string) => s.toLowerCase().replace(/[_\s]/g, "");
  return [...new Set(items.map((i) => i.name))]
    .filter((n) => n.toLowerCase().endsWith(".mesh") && !NotAProp.test(n) && (flat(n).includes(joined) || parts.every((w) => n.toLowerCase().includes(w))))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, limit);
}

export interface OpenGameRequest {
  /** The game mesh's path, such as base\environment\...\rich_airconditioner_a.mesh. */
  mesh: string;
  /** REDbridge, with the game loaded. */
  call: BridgeCall;
  /** The Desk item's name; default the mesh's file name. */
  name?: string;
  /** A copy of the mesh on disk to read instead of the game's (a project's, under source\archive at `mesh`). Its
   *  setup and mask are read from the game, as the copy names them. */
  file?: string;
  version: string;
  /** Where the Desk is; default EDGEfab's (tests pass their own). */
  base?: string;
  log?: (line: string) => void;
}

export interface OpenGameResult {
  folder: string;
  name: string;
  asset: AssetRecord;
  prepared: PrepareResult;
  game: GameRecord;
}

/**
 * Open in EDGEfab on a game mesh: exported through REDbridge with every level of detail, each submesh's material
 * named by its entry, decals left out of the shape, each layered part's own masks beside it; a new Desk item.
 */
export async function openGameMesh(req: OpenGameRequest): Promise<OpenGameResult> {
  const mesh = gamePath(req.mesh);
  if (!mesh.endsWith(".mesh")) throw new GamePropError(`Open in EDGEfab takes a game .mesh; ${req.mesh} is not one.`);
  const log = req.log ?? (() => undefined);
  const { folder, name } = freeFolder(req.base ?? deskDir(), slug(req.name ?? path.win32.basename(mesh, ".mesh")));
  const raw = path.join(folder, "source", "raw", name);
  const work = path.join(raw, "game");
  const archive = path.join(work, "archive");
  const exported = path.join(work, "raw");
  fs.mkdirSync(exported, { recursive: true });
  // What a project's copy names is the project's own file when it has one there, else the game's.
  const projectArchive = req.file && req.file.replace(/\//g, "\\").toLowerCase().endsWith(mesh.toLowerCase()) ? req.file.slice(0, -mesh.length) : undefined;
  const take = async (from: string, outFile: string) => {
    const own = projectArchive && onDisk(projectArchive, from);
    if (own && fs.existsSync(own)) fs.copyFileSync(own, outFile);
    else await req.call("archive.extract", { path: from, outFile });
  };
  try {
    // 1. The mesh, as it is in the game, and its JSON.
    const meshFile = onDisk(archive, mesh);
    fs.mkdirSync(path.dirname(meshFile), { recursive: true });
    log(`reading ${req.file ?? mesh}`);
    if (req.file) {
      if (!fs.existsSync(req.file)) throw new GamePropError(`There is no file at ${req.file}.`);
      fs.copyFileSync(req.file, meshFile);
    } else {
      try {
        await req.call("archive.extract", { path: mesh, outFile: meshFile });
      } catch (e) {
        throw new GamePropError(`The game has no mesh at ${mesh} (${e instanceof Error ? e.message : String(e)}).`);
      }
    }
    if (!fs.existsSync(meshFile)) throw new GamePropError(`The game has no mesh at ${mesh}.`);
    const read = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
    if (!read.json) throw new GamePropError(`REDbridge couldn't read ${mesh}.`);
    const root: Json = JSON.parse(read.json).Data.RootChunk;
    const appearances = ((root.appearances ?? []) as Json[]).map((a) => {
      const d = a.Data ?? a;
      return { name: String(value(d.name)), chunks: ((d.chunkMaterials ?? []) as unknown[]).map((c) => String(value(c))) };
    });
    if (!appearances.length) throw new GamePropError(`${mesh} has no appearances.`);
    const entries = entriesOf(root);

    // 2. The parts: the entries the first appearance uses.
    const used = new Set(appearances[0].chunks.map((c) => c.toLowerCase()));
    const parts: GamePart[] = [];
    const names = new Set<string>();
    let decals = 0;
    // An entry may sit on a game .mi, itself on another, down to the shader: the cargo crate's paint is ml_cargo_crates.mi
    // over multilayered.mt (EDGEweb's run, 2026-12-15: read one step deep, it wasn't offered its own layers).
    const chainOf = async (e: { base: string; values: Record<string, unknown> }) => {
      const chain = [e.base];
      let values = e.values;
      for (let at = e.base; /\.mi$/i.test(at) && chain.length < 8; ) {
        const own = projectArchive && onDisk(projectArchive, at);
        const r = (await (own && fs.existsSync(own) ? req.call("cr2w.fileToJson", { file: own }) : req.call("cr2w.toJson", { path: at })).catch(() => ({}))) as { json?: string | null };
        if (!r.json) break;
        const m = JSON.parse(r.json).Data.RootChunk as Json;
        values = { ...valuesOf(m), ...values };
        at = depot(m.baseMaterial) ?? "";
        if (!at || chain.includes(at)) break;
        chain.push(at);
      }
      return { chain, values };
    };
    for (const e of entries) {
      if (!used.has(e.name.toLowerCase())) continue;
      const { chain, values } = await chainOf(e);
      // The game's "off": a submesh that wears it isn't drawn in this look, so it is no part to work on.
      if (chain.some((c) => c.toLowerCase() === ChunkInvisible)) continue;
      // The shader says what it is; when a .mi on the way couldn't be read, the entry's own base is all there is.
      const shader = chain[chain.length - 1];
      const layered = /multilayered\.mt$/i.test(shader);
      const decal = DecalBase.test(/\.mt$/i.test(shader) ? path.win32.basename(shader) : e.base);
      const kind: GamePart["kind"] = layered ? "layered" : decal ? "decal" : "material";
      if (kind === "decal") decals++;
      let plain = plainName(e.name, mesh, kind);
      for (let n = 2; names.has(plain); n++) plain = `${plainName(e.name, mesh, kind)}_${n}`;
      names.add(plain);
      const part: GamePart = { material: e.name, name: plain, kind, base: e.base };
      if (layered) {
        part.setup = typeof values.MultilayerSetup === "string" ? values.MultilayerSetup : undefined;
        part.mask = typeof values.MultilayerMask === "string" ? values.MultilayerMask : undefined;
        part.normal = typeof values.GlobalNormal === "string" ? values.GlobalNormal : undefined;
      }
      parts.push(part);
    }

    // 3. Each layered part's own setup (how many layers) and masks.
    for (const p of parts.filter((x) => x.kind === "layered")) {
      if (p.setup) {
        const setupFile = onDisk(archive, p.setup);
        fs.mkdirSync(path.dirname(setupFile), { recursive: true });
        await take(p.setup, setupFile);
        const s = (await req.call("cr2w.fileToJson", { file: setupFile })) as { json: string | null };
        p.layers = s.json ? (JSON.parse(s.json).Data.RootChunk.layers ?? []).length : undefined;
      }
      if (p.mask) {
        const maskFile = onDisk(archive, p.mask);
        fs.mkdirSync(path.dirname(maskFile), { recursive: true });
        await take(p.mask, maskFile);
        const done = (await req.call("project.export", { file: maskFile, archiveDir: archive, rawDir: exported, options: null })) as { written?: string[] };
        const list = (done.written ?? []).find((w) => w.toLowerCase().endsWith(".masklist"));
        if (list) {
          const listFile = onDisk(exported, list);
          // Paths in a .masklist are relative to it; kept relative to the item's raw folder.
          p.masks = fs
            .readFileSync(listFile, "utf8")
            .split(/\r?\n/)
            .filter(Boolean)
            .map((f) => path.relative(raw, onDisk(path.dirname(listFile), f)).split(path.sep).join("/"));
        }
      }
      if (p.layers !== undefined && p.masks && p.masks.length !== p.layers) log(`${p.material}: its setup has ${p.layers} layers and its mask ${p.masks.length}`);
    }

    // 4. The shape: every level, each submesh's material named by its entry; decals left out.
    log("exporting the mesh");
    await req.call("project.export", { file: meshFile, archiveDir: archive, rawDir: exported, options: { meshBinary: true, meshMaterials: false, meshLodFilter: false } });
    const glbFrom = onDisk(exported, mesh.replace(/\.mesh$/, ".glb"));
    if (!fs.existsSync(glbFrom)) throw new GamePropError(`REDbridge exported no model for ${mesh}.`);
    const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
    const doc = await io.read(glbFrom);
    const kindOf = new Map(parts.map((p) => [p.material.toLowerCase(), p]));
    const materials = new Map<string, Material>();
    const submeshes: PreparedSubmesh[] = [];
    const lods = new Set<number>();
    const triangles = new Map<string, number>();
    for (const node of doc.getRoot().listNodes()) {
      const m = node.getMesh();
      if (!m) continue;
      const named = /^submesh_(\d+)_LOD_(\d+)$/i.exec(m.getName() || node.getName());
      const chunk = named ? appearances[0].chunks[Number(named[1])] : undefined;
      const part = chunk ? kindOf.get(chunk.toLowerCase()) : undefined;
      if (!named || !part || part.kind === "decal") {
        node.dispose();
        continue;
      }
      const lod = Number(named[2]);
      lods.add(lod);
      let mat = materials.get(part.material);
      if (!mat) {
        // The shape's own copy keeps plain colors; the preview is drawn apart (gameView.ts).
        const c = PlainColors[materials.size % PlainColors.length];
        mat = doc.createMaterial(part.material).setBaseColorFactor([c[0], c[1], c[2], 1]).setMetallicFactor(part.kind === "layered" ? 0.3 : 0).setRoughnessFactor(0.6);
        materials.set(part.material, mat);
      }
      for (const prim of m.listPrimitives()) {
        prim.setMaterial(mat);
        // The game's vertex colors are data for its shaders (all 0 on the air conditioner), not colors: a viewer
        // multiplies them in and draws the prop black (EDGEweb's FMd run, 2026-12-10).
        const colors = prim.getAttribute("COLOR_0");
        if (colors) {
          prim.setAttribute("COLOR_0", null);
          if (!colors.listParents().some((p) => p.propertyType === "Primitive")) colors.dispose();
        }
        const count = (prim.getIndices()?.getCount() ?? prim.getAttribute("POSITION")!.getCount()) / 3;
        if (lod === 1) triangles.set(part.material, (triangles.get(part.material) ?? 0) + count);
        submeshes.push({ name: m.getName(), lod, material: part.material, vertices: prim.getAttribute("POSITION")!.getCount(), triangles: count, attributes: prim.listSemantics() });
      }
    }
    for (const mat of doc.getRoot().listMaterials()) if (!materials.has(mat.getName()) || materials.get(mat.getName()) !== mat) mat.dispose();
    for (const mesh of doc.getRoot().listMeshes()) if (!mesh.listParents().some((p) => p.propertyType === "Node")) mesh.dispose();
    if (!submeshes.length) throw new GamePropError(`${mesh} has no parts to work on: only decals.`);
    const glb = path.join(raw, `${name}.glb`);
    await io.write(glb, doc);
    const view = path.join(raw, "view.glb");
    const drawn = await drawGameView({
      call: req.call, mesh: req.file ?? mesh, appearance: appearances[0].name, chunks: appearances[0].chunks, parts,
      exported: glbFrom, out: view, work: path.join(raw, "work", "materials"), log,
    });
    fs.rmSync(path.join(raw, "work"), { recursive: true, force: true });
    const size = sizeOf(doc);

    // 5. The records.
    const total = [...triangles.values()].reduce((a, b) => a + b, 0) || 1;
    const shaped = parts.filter((p) => p.kind !== "decal" && materials.has(p.material));
    const preparedParts: PreparedPart[] = shaped.map((p) => ({ name: p.name, material: p.material, pieces: 1, triangles: triangles.get(p.material) ?? 0, share: Math.round(((triangles.get(p.material) ?? 0) / total) * 1000) / 1000 }));
    const notes = [
      req.file
        ? `Read from your project's copy of ${mesh} (${req.file}), with its ${appearances.length} appearance${appearances.length === 1 ? "" : "s"} and ${lods.size} level${lods.size === 1 ? "" : "s"} of detail. Add to Project starts from the game's own file.`
        : `From the game: ${mesh}, with its ${appearances.length} appearance${appearances.length === 1 ? "" : "s"} and ${lods.size} level${lods.size === 1 ? "" : "s"} of detail. The game's file stays as it is: a look you make goes into your project on a copy.`,
      ...(decals ? [`Its ${decals} decal${decals === 1 ? " is" : "s are"} left out of the shape here; ${decals === 1 ? "it stays" : "they stay"} on the copy.`] : []),
      ...shaped.filter((p) => p.kind === "layered").map((p) => `${p.name} is layered (${p.layers ?? "?"} game surfaces through its own mask): weathering goes on top of them.`),
      drawn.rendered.length
        ? `Its preview is drawn in the game's materials (its ${appearances[0].name} appearance) by EDGEmat's rendering, close to the game's, not exact.`
        : `Its preview has plain colors: the game's materials couldn't be drawn (${drawn.problem}). Click it on the Desk to see the mesh in REDcode.`,
    ];
    const prepared: PrepareResult = { glb, submeshes, size, materials: shaped.map((p) => p.material), textures: [], glow: [], view, parts: preparedParts, notes };
    const game: GameRecord = { format: 1, mesh, appearances, parts, lods: [...lods].sort((a, b) => a - b), opened: new Date().toISOString() };
    const asset: AssetRecord = {
      format: 1,
      id: randomUUID(),
      name: req.name ?? path.win32.basename(mesh, ".mesh"),
      kind: "prop",
      main: null,
      version: 1,
      ...originOf({ game: { mesh, ...(req.file ? { file: req.file } : {}) } }),
      license: { source: "game", note: "The game's own mesh, CD PROJEKT RED's. A look made on it goes into a mod for the game, on a copy; don't release the mesh outside a mod of the game." },
      history: [{ tool: `EDGEfab ${req.version}`, did: `Opened from the game: ${mesh}`, date: new Date().toISOString() }],
      tools: { edgefab: req.version },
    };
    fs.writeFileSync(path.join(raw, "prepared.json"), JSON.stringify(prepared, null, 2));
    fs.writeFileSync(gameFile(raw), JSON.stringify(game, null, 2));
    fs.writeFileSync(path.join(folder, "asset.json"), JSON.stringify(asset, null, 2));
    // The extracted copies are only needed to read; the exported masks and model stay.
    fs.rmSync(archive, { recursive: true, force: true });
    return { folder, name, asset, prepared, game };
  } catch (e) {
    fs.rmSync(folder, { recursive: true, force: true });
    throw e;
  }
}

function sizeOf(doc: Document): PrepareResult["size"] {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m || !/_LOD_1$/i.test(m.getName())) continue;
    for (const prim of m.listPrimitives()) {
      const pos = prim.getAttribute("POSITION")!;
      const a = pos.getMin([]), b = pos.getMax([]);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], a[k]);
        hi[k] = Math.max(hi[k], b[k]);
      }
    }
  }
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return { height: r(hi[1] - lo[1]), width: r(hi[0] - lo[0]), depth: r(hi[2] - lo[2]) };
}
