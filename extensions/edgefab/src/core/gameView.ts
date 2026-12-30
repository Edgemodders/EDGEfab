// A game prop's 3D preview (view.glb) in the game's own materials, as EDGEmat's core renders them (renderMaterials,
// which REDcode's 3D view uses on a mesh and vehicle.ts on a car): color, bumps, shine, and the prop's decals over it.
// Until 2026-12-15 the preview had plain colors, and the owner took it for an older viewer: a weathered look was judged
// over grey. Close to the game's, not exact. A material that can't be rendered keeps its plain color, and says so.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO, type Material } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { bridgeOver, renderMaterials, type BridgeCall, type RenderedMaterial } from "@edgemodders/edgemat-core";
import type { GamePart } from "./gameRecord";
import { decode, encodePng, resize } from "./pixels";
import { quiet } from "./quiet";
import { ensureLibrary } from "./vehicle";

/** Plain colors by part, for what can't be rendered. */
export const PlainColors: [number, number, number][] = [
  [0.72, 0.74, 0.76],
  [0.55, 0.6, 0.66],
  [0.8, 0.72, 0.6],
  [0.6, 0.66, 0.56],
  [0.7, 0.6, 0.7],
];

export interface GameViewRequest {
  call: BridgeCall;
  /** The mesh's game path, or a project's copy on disk: what its materials are read from. */
  mesh: string;
  appearance: string;
  /** That appearance's material per submesh. */
  chunks: string[];
  parts: GamePart[];
  /** The mesh as REDbridge exported it, every submesh in it. */
  exported: string;
  /** Where the view goes. */
  out: string;
  /** A folder for the renderer's files, removed after. */
  work: string;
  log?: (line: string) => void;
}

export interface GameViewResult {
  /** The material entries drawn with their own pictures, and those left plain (a decal left plain isn't drawn). */
  rendered: string[];
  plain: string[];
  /** Why, when nothing could be rendered. */
  problem?: string;
}

/** glTF's one picture for shine: roughness in green, metal in blue. */
export function shineMap(r: Pick<RenderedMaterial, "roughness" | "metalness">): Buffer | undefined {
  const rough = r.roughness ? decode(r.roughness, "image/png") : undefined;
  const metal = r.metalness ? decode(r.metalness, "image/png") : undefined;
  const size = rough ?? metal;
  if (!size) return undefined;
  const fit = (p: typeof rough) => (p && (p.width !== size.width || p.height !== size.height) ? resize(p, size.width, size.height) : p);
  const a = fit(rough), b = fit(metal);
  const data = new Uint8Array(size.width * size.height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = a ? a.data[i] : 178;
    data[i + 2] = b ? b.data[i] : 0;
    data[i + 3] = 255;
  }
  return encodePng({ width: size.width, height: size.height, data });
}

export async function drawGameView(req: GameViewRequest): Promise<GameViewResult> {
  const log = req.log ?? (() => undefined);
  const kinds = new Map(req.parts.map((p) => [p.material.toLowerCase(), p.kind]));
  let made: Record<string, RenderedMaterial> = {};
  let problem: string | undefined;
  try {
    const bridge = bridgeOver(req.call);
    const { lib, error } = await ensureLibrary(bridge, log);
    if (!lib && error) problem = error;
    log("drawing its materials");
    made = await renderMaterials(bridge, lib, req.work, { mesh: req.mesh, appearance: req.appearance }, (l) => log(`  ${l}`));
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e);
    log(`its materials couldn't be drawn: ${problem}`);
  } finally {
    fs.rmSync(req.work, { recursive: true, force: true });
  }
  const byName = new Map(Object.entries(made).map(([k, r]) => [k.toLowerCase(), r]));

  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(req.exported);
  const materials = new Map<string, Material>();
  const rendered = new Set<string>(), plain = new Set<string>();
  const texture = (name: string, png: Uint8Array) => doc.createTexture(name).setImage(new Uint8Array(png)).setMimeType("image/png");
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m) continue;
    const named = /^submesh_(\d+)_LOD_(\d+)$/i.exec(m.getName() || node.getName());
    const entry = named ? req.chunks[Number(named[1])] : undefined;
    const kind = entry ? kinds.get(entry.toLowerCase()) : undefined;
    const r = entry ? byName.get(entry.toLowerCase()) : undefined;
    // A decal with no picture would be a solid patch over the prop.
    if (!entry || !kind || (kind === "decal" && !r?.baseColor)) {
      if (entry && kind) plain.add(entry);
      node.dispose();
      continue;
    }
    let mat = materials.get(entry);
    if (!mat) {
      mat = doc.createMaterial(entry).setRoughnessFactor(0.6).setMetallicFactor(0);
      if (r?.baseColor) {
        rendered.add(entry);
        mat.setBaseColorTexture(texture(`${entry}_color`, r.baseColor));
        if (r.normal) mat.setNormalTexture(texture(`${entry}_normal`, r.normal));
        const shine = shineMap(r);
        if (shine) mat.setMetallicRoughnessTexture(texture(`${entry}_shine`, shine)).setRoughnessFactor(1).setMetallicFactor(1);
        if (kind === "decal") mat.setAlphaMode("BLEND");
      } else {
        plain.add(entry);
        const c = PlainColors[materials.size % PlainColors.length];
        mat.setBaseColorFactor([...c, 1]).setMetallicFactor(kind === "layered" ? 0.3 : 0);
      }
      materials.set(entry, mat);
    }
    for (const prim of m.listPrimitives()) {
      prim.setMaterial(mat);
      // The game's vertex colors are data for its shaders, not colors (EDGEweb's FMd run, 2026-12-10).
      const colors = prim.getAttribute("COLOR_0");
      if (colors) {
        prim.setAttribute("COLOR_0", null);
        if (!colors.listParents().some((p) => p.propertyType === "Primitive")) colors.dispose();
      }
    }
  }
  const root = doc.getRoot();
  for (const mat of root.listMaterials()) if (materials.get(mat.getName()) !== mat) mat.dispose();
  for (const mesh of root.listMeshes()) if (!mesh.listParents().some((p) => p.propertyType === "Node")) mesh.dispose();
  fs.mkdirSync(path.dirname(req.out), { recursive: true });
  await io.write(req.out, doc);
  return { rendered: [...rendered], plain: [...plain], ...(rendered.size ? {} : { problem: problem ?? "none of its materials has a picture to draw" }) };
}
