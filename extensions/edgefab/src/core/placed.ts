// Many game meshes placed together, drawn as one GLB for REDcode's 3D view: a building kit's pieces laid out (FSa),
// and a building put together from them (FSb). Each mesh is exported once and each of its materials rendered once by
// EDGEmat's core, kept in EDGEfab's data folder (kits\meshes, kits\textures) for the next view; copies of a piece share
// its geometry in the file. The colors are close to the game's, not exact. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { Document, NodeIO, type Material, type Mesh, type Primitive, type Texture } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { copyToDocument, prune, unpartition } from "@gltf-transform/functions";
import { bridgeOver, renderMaterials, type BridgeCall, type Library, type RenderedMaterial } from "@edgemodders/edgemat-core";
import { slug } from "./config";
import { onDisk } from "./gamePath";
import { shineMap } from "./gameView";
import { quiet } from "./quiet";
import { ensureLibrary, meshInfo, plainKind, toGltfP, type MeshInfo } from "./vehicle";
export type { MeshInfo };

export interface PlacedThing {
  mesh: string;
  look: string;
  /** The game's metres: X right, Y forward, Z up. */
  at: [number, number, number];
  /** Degrees about up. */
  turn?: number;
  /** Stretched along its own X, Y and Z. */
  scale?: [number, number, number];
  /** Its name in the view: its node's, and its rows' in the 3D view's Submeshes list, so a click says what it is. */
  name: string;
}

export interface DrawPlacedRequest {
  call: BridgeCall;
  things: PlacedThing[];
  /** Where exported meshes and rendered materials are kept. */
  store: string;
  out: string;
  title: string;
  /** False: plain colors. */
  render?: boolean;
  /** Weathering on top of the things' own materials (buildingWeather.ts); only when they are rendered. */
  wear?: WearHook;
  log?: (line: string) => void;
}

/** Some of the things weathered: `of` gives a thing's weathering a name, `pictures` each material's, by `name@entry`. */
export interface Worn {
  of(t: PlacedThing): string | undefined;
  pictures: Map<string, Pictures>;
}
export type WearHook = (at: {
  bridge: ReturnType<typeof bridgeOver>;
  lib?: Library;
  /** EDGEmat's working folder, kept between draws. */
  dir: string;
  /** Scratch, gone after the draw. */
  work: string;
  store: string;
  texturesDir: string;
  infos: Map<string, MeshInfo>;
  chunksOf(mesh: string, look: string): string[];
  /** A rendered material's pictures put into the store. */
  keep(r: RenderedMaterial): Pictures | undefined;
  notes: string[];
  log(line: string): void;
}) => Promise<Worn>;

export interface DrawPlacedResult {
  view: string;
  drawn: number;
  meshes: number;
  /** Materials drawn with the game's own look, and those left a plain color. */
  rendered: number;
  plain: number;
  /** Materials drawn weathered. */
  worn: number;
  notes: string[];
}

/** Raised when what is kept of a mesh changes: 2, its materials read from the older preload lists too. */
const InfoVersion = 2;

/** What is kept of a mesh in `store`, or nothing when it was kept by an older EDGEfab. */
function keptInfo(file: string): MeshInfo | undefined {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    return j.version === InfoVersion ? { appearances: new Map(j.appearances), bases: new Map(j.bases) } : undefined;
  } catch {
    return undefined;
  }
}

export interface Pictures {
  color: string;
  normal?: string;
  shine?: string;
}

const glbIn = (store: string, mesh: string) => onDisk(path.join(store, "meshes"), mesh.replace(/\.mesh$/i, ".glb"));

/** Each mesh exported once into `store`, with its appearances and materials' bases; one that can't be read is a note. */
export async function keepMeshes(call: BridgeCall, wanted: string[], store: string, opts: { log?: (line: string) => void; notes?: string[] } = {}): Promise<Map<string, MeshInfo>> {
  const log = opts.log ?? (() => undefined);
  const infoOf = (m: string) => onDisk(path.join(store, "meshes"), m.replace(/\.mesh$/i, ".json"));
  const infos = new Map<string, MeshInfo>();
  const work = path.join(store, `reading-${process.pid}-${Date.now().toString(36)}`);
  const archive = path.join(work, "archive"), exported = path.join(work, "raw");
  const missing: string[] = [];
  for (const mesh of new Set(wanted)) {
    const known = fs.existsSync(glbIn(store, mesh)) ? keptInfo(infoOf(mesh)) : undefined;
    if (known) infos.set(mesh, known);
    else missing.push(mesh);
  }
  try {
    for (const [n, mesh] of missing.entries()) {
      if (n % 10 === 0) log(`reading piece ${n + 1} of ${missing.length}`);
      const file = onDisk(archive, mesh);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      try {
        await call("archive.extract", { path: mesh, outFile: file });
        const read = (await call("cr2w.fileToJson", { file })) as { json: string | null };
        if (!read.json) throw new Error("unreadable");
        const info = meshInfo(JSON.parse(read.json).Data.RootChunk);
        await call("project.export", { file, archiveDir: archive, rawDir: exported, options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
        const out = onDisk(exported, mesh.replace(/\.mesh$/i, ".glb"));
        if (!fs.existsSync(out)) throw new Error("no model exported");
        fs.mkdirSync(path.dirname(glbIn(store, mesh)), { recursive: true });
        fs.copyFileSync(out, glbIn(store, mesh));
        fs.writeFileSync(infoOf(mesh), JSON.stringify({ version: InfoVersion, appearances: [...info.appearances], bases: [...info.bases] }));
        infos.set(mesh, info);
      } catch (e) {
        opts.notes?.push(`${path.win32.basename(mesh)} couldn't be read (${e instanceof Error ? e.message : String(e)}): left out of the view.`);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return infos;
}

export interface PieceTriangles {
  /** The submesh. */
  chunk: number;
  /** Nine numbers a triangle. */
  points: Float32Array;
  /** Six a triangle, when it has UVs. */
  uv?: Float32Array;
}

/** A kept mesh's first level of detail: its triangles in the game's metres (X right, Y forward, Z up), by submesh. */
export async function trianglesOf(store: string, mesh: string): Promise<PieceTriangles[]> {
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(glbIn(store, mesh));
  const out: PieceTriangles[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    const named = m ? /^submesh_(\d+)_LOD_(\d+)$/i.exec(m.getName() || node.getName()) : null;
    if (!m || !named) continue;
    for (const p of m.listPrimitives()) {
      const at = p.getAttribute("POSITION"), tex = p.getAttribute("TEXCOORD_0"), idx = p.getIndices();
      if (!at) continue;
      const n = idx ? idx.getCount() : at.getCount();
      const points = new Float32Array(n * 3), uv = tex ? new Float32Array(n * 2) : undefined, v = [0, 0, 0], t = [0, 0];
      for (let i = 0; i < n; i++) {
        const k = idx ? idx.getScalar(i) : i;
        at.getElement(k, v);
        points.set([v[0], -v[2], v[1]], i * 3);
        if (uv) uv.set(tex!.getElement(k, t) as number[], i * 2);
      }
      out.push({ chunk: Number(named[1]), points, ...(uv ? { uv } : {}) });
    }
  }
  return out;
}

/**
 * EDGEmat's own working folder for these draws, kept between them: the game's masks, surface textures and microblends
 * it exports are the slow part. Its finished bakes are copied into the store, so those go once they are read.
 */
export const edgematDir = (store: string) => path.join(store, "edgemat");
function tidyBakes(store: string): void {
  for (const sub of ["bakes", "setups"]) {
    const dir = path.join(edgematDir(store), sub);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      // Another window's draw may have just written one.
      try {
        const file = path.join(dir, f);
        if (Date.now() - fs.statSync(file).mtimeMs > 20_000) fs.rmSync(file, { force: true });
      } catch {
        // gone already
      }
    }
  }
}

export async function drawPlaced(req: DrawPlacedRequest): Promise<DrawPlacedResult> {
  const log = req.log ?? (() => undefined);
  const texturesDir = path.join(req.store, "textures");
  const work = path.join(req.store, `work-${process.pid}-${Date.now().toString(36)}`);
  const notes: string[] = [];
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  try {
    // 1. Each mesh once.
    const infos = await keepMeshes(req.call, req.things.map((t) => t.mesh), req.store, { log, notes });
    const chunksOf = (mesh: string, look: string) => {
      const a = infos.get(mesh)!.appearances;
      return a.get(look) ?? a.get("default") ?? [...a.values()][0] ?? [];
    };
    // A material two pieces share (an .mi of the style's) is one material; a mesh's own is its own.
    const keyOf = (mesh: string, entry: string) => {
      const base = infos.get(mesh)!.bases.get(entry) ?? "";
      return /\.mi$/i.test(base) ? base.toLowerCase() : `${mesh.toLowerCase()}@${entry}`;
    };

    // 2. Each material once.
    const pictures = new Map<string, Pictures>();
    let worn: Worn | undefined;
    if (req.render !== false) {
      const bridge = bridgeOver(req.call);
      const got = await ensureLibrary(bridge, log);
      const lib: Library | undefined = got.lib;
      if (!lib) notes.push(`EDGEmat's material library couldn't be built (${got.error}), so layered paint shows plain.`);
      const kept = (key: string) => path.join(texturesDir, `${slug(path.win32.basename(key).replace(/\.mi$/, ""), "material")}_${createHash("sha1").update(key).digest("hex").slice(0, 10)}.json`);
      const keep = (bytes: Uint8Array) => {
        const f = `${createHash("sha1").update(bytes).digest("hex").slice(0, 16)}.png`;
        fs.mkdirSync(texturesDir, { recursive: true });
        if (!fs.existsSync(path.join(texturesDir, f))) fs.writeFileSync(path.join(texturesDir, f), bytes);
        return f;
      };
      const keepAll = (r: RenderedMaterial): Pictures | undefined => {
        if (!r.baseColor) return undefined;
        const shine = shineMap(r);
        return { color: keep(r.baseColor), ...(r.normal ? { normal: keep(r.normal) } : {}), ...(shine ? { shine: keep(shine) } : {}) };
      };
      const tried = new Set<string>();
      const ready = (key: string) => {
        if (tried.has(key) || pictures.has(key)) return true;
        try {
          const j = JSON.parse(fs.readFileSync(kept(key), "utf8")) as { library?: string; pictures: Pictures | null };
          if (j.library !== lib?.key) return false;
          if (j.pictures) pictures.set(key, j.pictures);
          tried.add(key);
          return true;
        } catch {
          return false;
        }
      };
      const pairs = [...new Set(req.things.filter((t) => infos.has(t.mesh)).map((t) => `${t.mesh}@${t.look}`))];
      let at = 0;
      for (const pair of pairs) {
        at++;
        const cut = pair.indexOf("@");
        const mesh = pair.slice(0, cut), look = pair.slice(cut + 1);
        const entries = [...new Set(chunksOf(mesh, look))];
        if (entries.every((e) => ready(keyOf(mesh, e)))) continue;
        log(`drawing the materials, ${at} of ${pairs.length}`);
        let made: Awaited<ReturnType<typeof renderMaterials>> = {};
        const problems: string[] = [];
        try {
          const appearance = infos.get(mesh)!.appearances.has(look) ? look : "default";
          made = await renderMaterials(bridge, lib, edgematDir(req.store), { mesh, appearance }, (l) => {
            problems.push(l);
            log(`  ${path.win32.basename(mesh)}: ${l}`);
          });
        } catch (e) {
          problems.push(e instanceof Error ? e.message : String(e));
          log(`  ${path.win32.basename(mesh)}: not drawn (${problems.at(-1)})`);
        }
        for (const entry of entries) {
          const key = keyOf(mesh, entry);
          if (tried.has(key)) continue;
          tried.add(key);
          const r = made[entry];
          const p = (r && keepAll(r)) ?? null;
          if (p) pictures.set(key, p);
          if (lib && !problems.length) {
            fs.mkdirSync(texturesDir, { recursive: true });
            fs.writeFileSync(kept(key), JSON.stringify({ library: lib.key, material: key, pictures: p }));
          }
        }
      }
      if (req.wear) worn = await req.wear({ bridge, lib, dir: edgematDir(req.store), work, store: req.store, texturesDir, infos, chunksOf, keep: keepAll, notes, log });
    }

    // 3. All of it in one file: a glTF mesh per piece and look, a node per copy.
    log("putting it together");
    const doc = new Document().setLogger(quiet);
    doc.createBuffer();
    const root = doc.createNode(req.title);
    doc.createScene(req.title).addChild(root);
    const prims = new Map<string, Map<number, Primitive[]>>();
    const materials = new Map<string, Material>();
    const textures = new Map<string, Texture>();
    const made = new Map<string, Mesh>();
    const rendered = new Set<string>(), weathered = new Set<string>(), plain = new Set<string>();
    const picture = (f: string) => {
      const t = textures.get(f) ?? doc.createTexture(path.basename(f, ".png")).setImage(new Uint8Array(fs.readFileSync(path.join(texturesDir, f)))).setMimeType("image/png");
      textures.set(f, t);
      return t;
    };
    let drawn = 0;
    for (const t of req.things) {
      const info = infos.get(t.mesh);
      if (!info) continue;
      const wear = worn?.of(t);
      const key = `${t.mesh}@${t.look}@${t.name}@${wear ?? ""}`;
      let mesh = made.get(key);
      if (!mesh) {
        let byChunk = prims.get(t.mesh);
        if (!byChunk) {
          const src = await io.read(glbIn(req.store, t.mesh));
          byChunk = new Map();
          for (const node of src.getRoot().listNodes()) {
            const m = node.getMesh();
            const named = m ? /^submesh_(\d+)_LOD_(\d+)$/i.exec(m.getName() || node.getName()) : null;
            if (!m || !named) continue;
            const list = m.listPrimitives();
            const map = copyToDocument(doc, src, list);
            byChunk.set(Number(named[1]), list.map((p) => map.get(p) as Primitive));
          }
          prims.set(t.mesh, byChunk);
        }
        const chunks = chunksOf(t.mesh, t.look);
        mesh = doc.createMesh(path.win32.basename(t.mesh, ".mesh"));
        for (const [i, list] of byChunk) {
          const entry = chunks[i] ?? "";
          const base = info.bases.get(entry) ?? "";
          if (/chunk_invisible/i.test(base)) continue;
          const dirty = wear ? worn!.pictures.get(`${wear}@${entry}`) : undefined;
          const matKey = dirty ? `${wear}@${entry}` : keyOf(t.mesh, entry);
          // The 3D view names a row by its material, so each piece has its own, on the same pictures.
          const own = `${t.name}@${matKey}`;
          let mat = materials.get(own);
          if (!mat) {
            const p = dirty ?? pictures.get(matKey);
            const kind = plainKind(base, entry);
            const decal = /decal/i.test(`${base} ${entry}`);
            mat = doc.createMaterial(t.name).setMetallicFactor(kind.metal).setRoughnessFactor(kind.rough);
            if (p) {
              (dirty ? weathered : rendered).add(matKey);
              mat.setBaseColorTexture(picture(p.color));
              if (p.normal) mat.setNormalTexture(picture(p.normal));
              if (p.shine) mat.setMetallicRoughnessTexture(picture(p.shine)).setRoughnessFactor(1).setMetallicFactor(1);
              if (decal) mat.setAlphaMode("BLEND");
            } else {
              plain.add(matKey);
              mat.setBaseColorFactor(kind.color);
              if (kind.blend) mat.setAlphaMode("BLEND").setDoubleSided(true);
            }
            materials.set(own, mat);
          }
          for (const p of list) {
            const c = p.clone().setMaterial(mat);
            c.setAttribute("COLOR_0", null); // the game's vertex colors are its shaders' data, not colors
            mesh.addPrimitive(c);
          }
        }
        made.set(key, mesh);
      }
      if (!mesh.listPrimitives().length) continue;
      const half = ((t.turn ?? 0) * Math.PI) / 360;
      const node = doc.createNode(t.name).setMesh(mesh).setTranslation(toGltfP(t.at)).setRotation([0, Math.sin(half), 0, Math.cos(half)]);
      if (t.scale) node.setScale([t.scale[0], t.scale[2], t.scale[1]]);
      root.addChild(node);
      drawn++;
    }
    if (!drawn) throw new Error(`Nothing of ${req.title} could be drawn.${notes.length ? ` ${notes[0]}` : ""}`);
    await doc.transform(unpartition(), prune({ keepAttributes: true }));
    fs.mkdirSync(path.dirname(req.out), { recursive: true });
    await io.write(req.out, doc);
    return { view: req.out, drawn, meshes: made.size, rendered: rendered.size, plain: plain.size, worn: weathered.size, notes };
  } finally {
    tidyBakes(req.store);
    fs.rmSync(work, { recursive: true, force: true });
  }
}
