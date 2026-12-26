// The drawings on a matched part (GM8b, docs/plan.md "GM8 What's painted on a part"): graffiti, labels and signs painted
// into a part's picture, which its game material would wipe out. Each comes back as a decal, as the game does it: the
// part's own triangles under the drawing, lifted 2 mm, wearing the part's own picture cut out by the drawing's mask. It
// keeps the picture's place and shape, since the triangles keep their UVs. In a 3D view it is laid into the material's
// color, which looks the same.

import * as fs from "node:fs";
import * as path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import * as edgemat from "@edgemodders/edgemat-core";
import type { bridgeOver, RenderedMaterial } from "@edgemodders/edgemat-core";
import { choiceMask, partPicture } from "./matchBuild";
import { layIn, patchIn, placesOf } from "./drawnSpots";
import { maskFile, type DrawnNow } from "./paintedOn";
import { maskId } from "./paintSort";
import { partMaterialsDir, readPartMaterials, type SwappedDecal } from "./partMaterials";
import { bareLive, liveOf, overLive, withLive } from "./liveMaterial";
import { blank, decode, encodePng, resize, type Pixels } from "./pixels";
import { quiet } from "./quiet";
import { itemOf, readModel, type Model } from "./weather";

/** The largest a drawing's texture is made, in pixels a side. */
const DrawingSize = 2048;
/** How far off the surface it lies, in metres: the game's own decals' 1.5 to 1.8 mm (decal.ts). */
const Lift = 0.002;

type MakeDecal = (bridge: ReturnType<typeof bridgeOver>, archive: string, req: { from: { picture: string } | { mi: string }; folder: string; name: string }) => Promise<{ written: string[]; notes: string[] }>;
/** EDGEmat's meshDecal (its #23), found by name as matchBuild.ts finds its match: an older edgemat-core has none. */
const decalMaker = () => (edgemat as unknown as { meshDecal?: MakeDecal }).meshDecal;
export const canDrawOn = () => typeof decalMaker() === "function";
export const makeDecal: MakeDecal = (...a) => decalMaker()!(...a);

export interface Drawing { material: string; /** Its mask's id in game_materials\masks. */ mask: string }

/** The drawings that go on over the prop's game materials. */
export function drawingsOn(raw: string): Drawing[] {
  return Object.entries(readPartMaterials(raw).parts).flatMap(([material, c]) =>
    (c.kind === "match" || c.kind === "edited") && c.drawing && fs.existsSync(choiceMask(raw, c.drawing)) && partPicture(raw, material) ? [{ material, mask: c.drawing }] : []);
}

/** The drawings swapped for one of the game's own decals, by part. */
export function decalsOn(raw: string): { material: string; swap: SwappedDecal }[] {
  return Object.entries(readPartMaterials(raw).parts).flatMap(([material, c]) => (c.kind === "match" || c.kind === "edited" ? (c.decals ?? []) : []).map((swap) => ({ material, swap })));
}

/** Keeps the masks a part's drawings need with its game material, so Undo finds the ones from before; answers what the choice says of them. */
export function keepDrawn(raw: string, d: DrawnNow): { drawing?: string; decals?: SwappedDecal[] } {
  const ids = (d.decals ?? []).flatMap((s) => [s.spot, s.overlay]);
  if (d.drawing || ids.length) fs.mkdirSync(path.dirname(choiceMask(raw, "x")), { recursive: true });
  for (const id of ids) fs.copyFileSync(maskFile(raw, id), choiceMask(raw, id));
  if (d.drawing) fs.writeFileSync(choiceMask(raw, maskId(d.drawing)), d.drawing);
  return { ...(d.drawing ? { drawing: maskId(d.drawing) } : {}), ...(d.decals ? { decals: d.decals } : {}) };
}

const readMask = (raw: string, d: Drawing) => decode(fs.readFileSync(choiceMask(raw, d.mask)), "image/png");
function readPicture(raw: string, material: string): Pixels {
  const file = partPicture(raw, material)!;
  return decode(fs.readFileSync(file), /\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png");
}

/** The part's picture, see-through where the drawing isn't. */
export function drawingPicture(raw: string, d: Drawing, size = DrawingSize): Pixels {
  const p = readPicture(raw, d.material);
  const k = Math.min(1, size / Math.max(p.width, p.height));
  const w = Math.max(1, Math.round(p.width * k)), h = Math.max(1, Math.round(p.height * k));
  const out = resize(p, w, h), m = resize(readMask(raw, d), w, h);
  const data = Uint8Array.from(out.data);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = m.data[i];
  return { width: w, height: h, data };
}

/** A matched part's color without its drawings, as last drawn: what another drawing is laid over without drawing it anew. */
export const bareColor = (raw: string, material: string) => path.join(partMaterialsDir(raw), "bare", `${material}.png`);

/** A rendered game material with its part's drawings laid into its color, for a 3D view. `keep`: its color without them too. */
export function withDrawing(raw: string, material: string, r: RenderedMaterial, keep = true): RenderedMaterial {
  if (!r.baseColor) return r;
  const live = liveOf(r);
  // One worn before may still have a drawing over it that is gone now.
  const bare = () => withLive(r, live && bareLive(live));
  const c = readPartMaterials(raw).parts[material];
  const d = drawingsOn(raw).find((x) => x.material === material);
  const decals = decalsOn(raw).filter((x) => x.material === material && fs.existsSync(choiceMask(raw, x.swap.overlay)));
  if (!d && !((c?.kind === "match" || c?.kind === "edited") && c.decals)) return bare();
  if (keep) {
    fs.mkdirSync(path.dirname(bareColor(raw, material)), { recursive: true });
    fs.writeFileSync(bareColor(raw, material), r.baseColor);
  }
  const overlays = decals.map((x) => decode(fs.readFileSync(choiceMask(raw, x.swap.overlay)), "image/png"));
  if (!d && !overlays.length) return bare();
  const at = decode(r.baseColor, "image/png");
  // A flat material may be drawn small; the drawing needs its lines.
  const side = Math.max(1024, at.width, at.height, ...overlays.map((o) => o.width));
  const base = at.width === side && at.height === side ? at : resize(at, side, side);
  const data = Uint8Array.from(base.data);
  for (const over of [...(d ? [drawingPicture(raw, d, side)] : []), ...overlays]) {
    const top = resize(over, side, side);
    for (let i = 0; i < data.length; i += 4) {
      const a = top.data[i + 3] / 255;
      if (a) for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] * (1 - a) + top.data[i + k] * a);
    }
  }
  // The live material is drawn in place of the color, so the drawings go into it too, in all the detail they have.
  const over = live && overLive(live, [...(d ? [drawingPicture(raw, d)] : []), ...overlays], base);
  return withLive({ ...r, baseColor: encodePng({ width: side, height: side, data }) }, over);
}

/** The same for a Desk item, by its folder, of a material still being edited. */
export const withItemDrawing = (item: string, material: string, r: RenderedMaterial) => withDrawing(itemOf(item).raw, material, r, false);

/** Whether a triangle (UVs) touches the mask: its box in the mask's pixels, its own area only. */
function touches(m: Pixels, a: number[], b: number[], c: number[]): boolean {
  const W = m.width, H = m.height;
  const x = [a[0], b[0], c[0]].map((v) => v * W), y = [a[1], b[1], c[1]].map((v) => v * H);
  const d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
  for (let py = Math.floor(Math.min(...y)); py <= Math.max(...y); py++) for (let px = Math.floor(Math.min(...x)); px <= Math.max(...x); px++) {
    // Pictures repeat past their edges, as glTF's do.
    const i = ((((py % H) + H) % H) * W + (((px % W) + W) % W)) * 4;
    if (m.data[i] < 40) continue;
    if (Math.abs(d) < 1e-9) return true;
    const u = ((y[1] - y[2]) * (px + 0.5 - x[2]) + (x[2] - x[1]) * (py + 0.5 - y[2])) / d;
    const v = ((y[2] - y[0]) * (px + 0.5 - x[2]) + (x[0] - x[2]) * (py + 0.5 - y[2])) / d;
    if (u > -0.15 && v > -0.15 && u + v < 1.15) return true;
  }
  return false;
}

/**
 * A drawing's patch as a GLB: in each level of detail, the part's triangles under it, lifted along their normals. Each
 * mesh is named by its level (LOD_1, ...). False when it lies on none of them.
 */
export async function writeDrawingPatch(raw: string, glb: string, d: Drawing, file: string): Promise<boolean> {
  const io = new NodeIO().setLogger(quiet);
  const src = await io.read(glb);
  const mask = readMask(raw, d);
  const doc = new Document();
  const buffer = doc.createBuffer(), scene = doc.createScene();
  const material = doc.createMaterial("drawing");
  let any = false;
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh();
    const lod = /_LOD_(\d+)$/i.exec(mesh?.getName() || node.getName())?.[1];
    for (const prim of mesh?.listPrimitives() ?? []) {
      const pos = prim.getAttribute("POSITION"), nor = prim.getAttribute("NORMAL"), uv = prim.getAttribute("TEXCOORD_0"), tan = prim.getAttribute("TANGENT"), idx = prim.getIndices();
      if (prim.getMaterial()?.getName() !== d.material || !pos || !nor || !uv || !idx) continue;
      const map = new Map<number, number>();
      const P: number[] = [], N: number[] = [], T: number[] = [], U: number[] = [], I: number[] = [];
      for (let t = 0; t + 2 < idx.getCount(); t += 3) {
        const v = [0, 1, 2].map((k) => idx.getScalar(t + k));
        const [a, b, c] = v.map((i) => uv.getElement(i, [0, 0]));
        if (!touches(mask, a, b, c)) continue;
        for (const i of v) {
          let at = map.get(i);
          if (at === undefined) {
            at = map.size;
            map.set(i, at);
            const p = pos.getElement(i, [0, 0, 0]), n = nor.getElement(i, [0, 0, 0]);
            P.push(...p.map((x, k) => x + n[k] * Lift));
            N.push(...n);
            U.push(...uv.getElement(i, [0, 0]));
            T.push(...(tan ? tan.getElement(i, [0, 0, 0, 1]) : [1, 0, 0, 1]));
          }
          I.push(at);
        }
      }
      if (!I.length) continue;
      any = true;
      const acc = (type: "VEC2" | "VEC3" | "VEC4" | "SCALAR", array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
      const name = `LOD_${lod ?? 1}`;
      scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(doc.createPrimitive()
        .setAttribute("POSITION", acc("VEC3", new Float32Array(P))).setAttribute("NORMAL", acc("VEC3", new Float32Array(N)))
        .setAttribute("TANGENT", acc("VEC4", new Float32Array(T))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(U)))
        .setIndices(acc("SCALAR", new Uint32Array(I))).setMaterial(material))));
    }
  }
  if (!any) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await io.write(file, doc);
  return true;
}

/** A decal's picture laid into the part's texture where the drawing `spot` is, for a 3D view: a see-through PNG. */
export function overlayOf(model: Model, spot: Pixels, decal: SwappedDecal["decal"], picture: Pixels, scale: number, size: number): Buffer {
  const onto = blank(size, size, [0, 0, 0, 0]);
  for (const place of placesOf(model, spot)) layIn(onto, model, place, decal, picture, scale);
  return encodePng(onto);
}

/**
 * The patch of a game decal in a drawing's place, as a GLB: in each level of detail, the part's surface there cut to
 * the decal, lifted 2 mm. Each mesh is named by its level (LOD_1, ...). False when the part has no surface there.
 */
export async function writeSwapPatch(raw: string, glb: string, material: string, s: SwappedDecal, file: string): Promise<boolean> {
  const io = new NodeIO().setLogger(quiet);
  const src = await io.read(glb);
  const spot = decode(fs.readFileSync(choiceMask(raw, s.spot)), "image/png");
  const lods = [...new Set(src.getRoot().listMeshes().map((m) => /_LOD_(\d+)$/i.exec(m.getName())?.[1] ?? "1"))].sort((a, b) => +a - +b);
  const doc = new Document();
  const buffer = doc.createBuffer(), scene = doc.createScene(), mat = doc.createMaterial("decal");
  // Its place comes from the full model: a simpler level has the same texture in slightly other places.
  let places: ReturnType<typeof placesOf> | undefined;
  for (const lod of lods) {
    let model: Model;
    try {
      model = readModel(src, material, true, material, lod);
    } catch {
      continue; // the part isn't in this level
    }
    places ??= placesOf(model, spot);
    const parts = places.flatMap((p) => patchIn(model, p, s.decal, s.scale) ?? []);
    if (!parts.length) continue;
    const join = (pick: (p: (typeof parts)[number]) => Float32Array) => { const a = parts.map(pick), out = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
    const indices: number[] = [];
    let base = 0;
    for (const p of parts) {
      for (const i of p.indices) indices.push(i + base);
      base += p.positions.length / 3;
    }
    const acc = (type: "VEC2" | "VEC3" | "VEC4" | "SCALAR", array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    scene.addChild(doc.createNode(`LOD_${lod}`).setMesh(doc.createMesh(`LOD_${lod}`).addPrimitive(doc.createPrimitive()
      .setAttribute("POSITION", acc("VEC3", join((p) => p.positions))).setAttribute("NORMAL", acc("VEC3", join((p) => p.normals)))
      .setAttribute("TANGENT", acc("VEC4", join((p) => p.tangents))).setAttribute("TEXCOORD_0", acc("VEC2", join((p) => p.uvs)))
      .setIndices(acc("SCALAR", Uint32Array.from(indices))).setMaterial(mat))));
  }
  if (!scene.listChildren().length) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await io.write(file, doc);
  return true;
}
