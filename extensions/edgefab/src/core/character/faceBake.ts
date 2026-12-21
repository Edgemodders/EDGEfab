// CDd's face bake (the owner's decision 5, 2026-12-21): the design's face shapes applied to plain meshes, and the face
// rig that matches them, so the NPC has the face designed rather than V's base face. Read from the game 2026-12-21:
//
// - The creator's face shapes are morph target names: the eyes, nose, mouth, jaw and ears each choose one (h011, h021,
//   ... the region digit last: 1 eyes, 2 nose, 3 mouth, 4 jaw, 5 ears), "None" for the base. A .morphtarget names its
//   base mesh; REDbridge exports it as a GLB whose targets are named h011_eyes ... h215_ear (105 on V's female face),
//   with POSITION, NORMAL and TANGENT offsets. The eyes, brows, teeth and marks carry the same names.
// - Each face's joints sit elsewhere: V's head folders hold one skeleton rig per face (22 for the woman, 21 for the man,
//   h0_000 to h0_021 in player_female_average and player_man_average, the choice's index the folder's number). The RED
//   modding wiki's NPV guide ("fixing eye clipping in NPVs by replacing facial rigs") builds the NPC's rig from them: the
//   eyes choice's rig, then the jaw, ear, nose and mouth (mug) bones from those choices' rigs, by name.
// - The exported GLB's inverse bind matrices are C · inverse(rig model space) · C⁻¹ with C = (x, z, -y) (checked on rig
//   000 to 1e-7), so the combined rig's own give the baked meshes' bind pose.
//
// Unverified until the game: the baked face moving and talking as V's would; the facialSetup kept as V's.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO, type Node as GltfNode } from "@gltf-transform/core";
import { mat4, quat, vec3 } from "gl-matrix";
import type { CharacterGender } from "./character";
import { activeOptions, valueOf, type Creator } from "./creator";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;
type Json = any;

export const FaceFeatures = ["eyes", "nose", "mouth", "jaw", "ear"] as const;
export type FaceFeature = (typeof FaceFeatures)[number];

const HeadFolder: Record<CharacterGender, string> = {
  female: "base\\characters\\head\\player_base_heads\\player_female_average\\",
  male: "base\\characters\\head\\player_base_heads\\player_man_average\\",
};

/** The face's choices: each feature's index (its donor rig's folder) and the morph target names in force anywhere. */
export interface FacePicks {
  index: Record<FaceFeature, number>;
  /** Every morph name chosen (face, chest, nails), such as h051 or breast_big. */
  morphs: string[];
}

export function facePicks(creator: Creator, choices: Record<string, number>): FacePicks {
  const on = activeOptions(creator, choices);
  const index = Object.fromEntries(FaceFeatures.map((f) => [f, valueOf(creator, choices, f)])) as Record<FaceFeature, number>;
  const morphs: string[] = [];
  for (const o of Object.values(creator.options)) {
    if (o.kind !== "morph" || !on.has(o.name)) continue;
    const c = o.choices.find((x) => x.index === valueOf(creator, choices, o.name));
    if (typeof c?.value === "string" && c.value !== "None") morphs.push(c.value);
  }
  return { index, morphs };
}

const cname = (x: unknown): string => (x && typeof x === "object" && "$value" in x ? String((x as { $value: unknown }).$value) : String(x ?? ""));

/** V's per-face skeleton rigs for a body, by face index (the folder's number). */
export async function faceRigs(call: Call, gender: CharacterGender): Promise<string[]> {
  const found = ((await call("archive.search", { query: `${HeadFolder[gender]}h0_0`, limit: 5000 })) as { items?: { name: string }[] }).items ?? [];
  const rigs: string[] = [];
  for (const { name } of found) {
    const m = /\\h0_0(\d\d)_[^\\]+\\[^\\]+_skeleton\.rig$/i.exec(name);
    if (m && name.toLowerCase().startsWith(HeadFolder[gender].toLowerCase())) rigs[Number(m[1])] = name;
  }
  return rigs;
}

/** The donor order of the wiki's NPV rig: the eyes' rig first, then each feature's bones by name; later wins. */
const Donors: [string, FaceFeature][] = [["_jaw_", "jaw"], ["_ear_", "ear"], ["_nose_", "nose"], ["_mug_", "mouth"], ["_eye_", "eyes"]];

/** The face rig for these choices: the eyes' rig with the other features' bones taken from theirs. */
export async function composeFaceRig(call: Call, gender: CharacterGender, picks: FacePicks): Promise<{ rig: Json; donors: Record<FaceFeature, string> }> {
  const rigs = await faceRigs(call, gender);
  const pick = (f: FaceFeature) => rigs[picks.index[f]] ?? rigs[0];
  const donors = Object.fromEntries(FaceFeatures.map((f) => [f, pick(f)])) as Record<FaceFeature, string>;
  if (!donors.eyes) throw new Error(`V's ${gender} face rigs aren't in the game's files.`);
  const read = new Map<string, Json>();
  const json = async (p: string) => {
    if (!read.has(p)) read.set(p, JSON.parse(((await call("cr2w.toJson", { path: p })) as { json: string }).json));
    return read.get(p)!;
  };
  const rig = structuredClone(await json(donors.eyes));
  const root = rig.Data.RootChunk;
  const names: string[] = root.boneNames.map(cname);
  for (const [part, feature] of Donors) {
    if (donors[feature] === donors.eyes && feature !== "eyes") continue;
    const from = (await json(donors[feature])).Data.RootChunk;
    const fromNames: string[] = from.boneNames.map(cname);
    names.forEach((n, i) => {
      if (!n.includes(part)) return;
      const k = fromNames.indexOf(n);
      if (k >= 0) root.boneTransforms[i] = structuredClone(from.boneTransforms[k]);
    });
  }
  return { rig, donors };
}

/** A rig's bones in model space, by name (game space). */
export function rigModelSpace(rigRoot: Json): Map<string, mat4> {
  const names: string[] = rigRoot.boneNames.map(cname);
  const world: mat4[] = [];
  const out = new Map<string, mat4>();
  rigRoot.boneTransforms.forEach((t: Json, i: number) => {
    const local = mat4.fromRotationTranslationScale(
      mat4.create(),
      quat.fromValues(t.Rotation.i, t.Rotation.j, t.Rotation.k, t.Rotation.r),
      vec3.fromValues(t.Translation.X, t.Translation.Y, t.Translation.Z),
      vec3.fromValues(t.Scale.X, t.Scale.Y, t.Scale.Z),
    );
    const p = rigRoot.boneParentIndexes[i];
    world[i] = p >= 0 && world[p] ? mat4.multiply(mat4.create(), world[p], local) : local;
    out.set(names[i], world[i]);
  });
  return out;
}

/** A matrix's inverse; a singular one (none in a rig) gives identity rather than null. */
const inverse = (m: mat4): mat4 => mat4.invert(mat4.create(), m) ?? mat4.create();

/** Game space (Z up) to the exported GLB's (Y up): (x, y, z) → (x, z, -y). */
const C = mat4.fromValues(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const Ci = inverse(C);
const toGltf = (m: mat4) => mat4.multiply(mat4.create(), mat4.multiply(mat4.create(), C, m), Ci);

/** Whether two matrices differ by more than a little. */
const differs = (a: mat4, b: mat4) => [...a].some((x, i) => Math.abs(x - b[i]) > 1e-6);

export interface BakeResult {
  /** The morph target names applied. */
  applied: string[];
  /** The joints given the combined rig's bind pose. */
  joints: number;
}

/**
 * Bakes a morph target GLB (REDbridge's export) in place: the chosen targets added to its positions, normals and
 * tangents, every target taken out; joints that moved between rig 000 and the combined rig given their new bind pose.
 */
export async function bakeGlb(file: string, morphs: string[], rigs?: { base: Map<string, mat4>; face: Map<string, mat4> }): Promise<BakeResult> {
  const io = new NodeIO();
  const doc = await io.read(file);
  const applied = new Set<string>();
  const wanted = (name: string) => morphs.some((m) => name === m || name.startsWith(`${m}_`));
  for (const mesh of doc.getRoot().listMeshes()) {
    const names: string[] = (mesh.getExtras() as { targetNames?: string[] })?.targetNames ?? [];
    for (const prim of mesh.listPrimitives()) {
      const targets = prim.listTargets();
      targets.forEach((t, k) => {
        // A target's own name (glTF-Transform's, written as the mesh's targetNames), else the extras' list.
        const name = t.getName() || names[k] || "";
        if (!wanted(name)) return;
        applied.add(name);
        for (const sem of ["POSITION", "NORMAL", "TANGENT"]) {
          const base = prim.getAttribute(sem);
          const delta = t.getAttribute(sem);
          if (!base || !delta) continue;
          const a = base.getArray()!.slice();
          const d = delta.getArray()!;
          const bs = base.getElementSize();
          const ds = delta.getElementSize();
          for (let v = 0; v < base.getCount(); v++) for (let c = 0; c < Math.min(3, ds); c++) a[v * bs + c] += d[v * ds + c];
          if (sem !== "POSITION") {
            for (let v = 0; v < base.getCount(); v++) {
              const l = Math.hypot(a[v * bs], a[v * bs + 1], a[v * bs + 2]) || 1;
              for (let c = 0; c < 3; c++) a[v * bs + c] /= l;
            }
          }
          base.setArray(a);
        }
      });
      for (const t of targets) {
        prim.removeTarget(t);
        t.dispose();
      }
    }
    mesh.setWeights([]);
    mesh.setExtras({ ...(mesh.getExtras() as object), targetNames: undefined });
  }
  let joints = 0;
  if (rigs) {
    for (const skin of doc.getRoot().listSkins()) {
      const list = skin.listJoints();
      const ibm = skin.getInverseBindMatrices();
      if (!ibm) continue;
      const arr = ibm.getArray()!.slice();
      const moved = new Map<GltfNode, mat4>();
      list.forEach((node, j) => {
        const was = rigs.base.get(node.getName());
        const now = rigs.face.get(node.getName());
        if (!was || !now || !differs(was, now)) return;
        const world = toGltf(now);
        moved.set(node, world);
        arr.set(inverse(world), j * 16);
        joints++;
      });
      ibm.setArray(arr);
      // The moved joints' nodes too, each relative to its parent's world (moved or as it was).
      const worldOf = (n: GltfNode): mat4 => moved.get(n) ?? (n.getWorldMatrix() as unknown as mat4);
      for (const [node, world] of moved) {
        const parent = node.getParentNode();
        const local = parent ? mat4.multiply(mat4.create(), inverse(worldOf(parent)), world) : world;
        node.setMatrix([...local] as unknown as Parameters<GltfNode["setMatrix"]>[0]);
      }
    }
  }
  await io.write(file, doc);
  return { applied: [...applied], joints };
}

/** The game's rig 000 for a body, in model space: the bind pose REDbridge's export has. */
export async function baseFaceRig(call: Call, gender: CharacterGender): Promise<Map<string, mat4>> {
  const rigs = await faceRigs(call, gender);
  return rigModelSpace(JSON.parse(((await call("cr2w.toJson", { path: rigs[0] })) as { json: string }).json).Data.RootChunk);
}

/** A morph target exported to a GLB in a scratch project folder: its base mesh's path and the GLB. */
export async function exportMorph(call: Call, morph: string, work: string): Promise<{ baseMesh: string; glb: string }> {
  const archive = path.join(work, "source", "archive");
  const raw = path.join(work, "source", "raw");
  const file = path.join(archive, ...morph.split("\\"));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(raw, { recursive: true });
  await call("archive.extract", { path: morph, outFile: file });
  const mt = JSON.parse(((await call("cr2w.fileToJson", { file })) as { json: string }).json).Data.RootChunk;
  const r = (await call("project.export", { file, archiveDir: archive, rawDir: raw, meshBinary: true })) as { ok: boolean; written?: string[] };
  const glb = (r.written ?? []).map((f) => path.join(raw, f)).find((f) => /\.glb$/i.test(f));
  if (!r.ok || !glb) throw new Error(`REDbridge couldn't export ${morph}.`);
  return { baseMesh: cname(mt.baseMesh?.DepotPath), glb };
}
