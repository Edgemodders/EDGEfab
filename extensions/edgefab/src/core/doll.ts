// The dolls worn things are fitted on (plan.md, "Wearables", FW1): V's own two bodies, made from the game's files the
// first time and kept in EDGEfab's data folder, never committed.
//
// A doll is one GLB: V's body, arms, head and eyes (player_female_average, player_man_average) on the bones the game's
// inventory clips drive, with a few of those clips. A worn mesh is stored where it sits on the body in its standing pose
// (read 2026-12-31: V's sunglasses, Dex's watch, V's pouches), which is this skeleton's rest pose, so a place on the
// standing doll is the place in the worn mesh.
//
// The body is skinned to 187 joints, most of them muscle and twist joints no clip moves (the game drives them itself).
// A joint that stands still against its parent moves as the parent does, so each vertex's weights go to the nearest
// joint a clip moves: 71 joints, the same picture, four weights a vertex as the 3D view takes.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Document, NodeIO, type Node } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { dataDir } from "./config";
import { onDisk } from "./gamePath";
import { quiet } from "./quiet";

export type V3 = [number, number, number];
export type DollBody = "female" | "male";
export const DollBodies: readonly DollBody[] = ["female", "male"];

export class DollError extends Error {}

/** The clips a doll keeps, with what they are good for when fitting. */
export const DollClips: { clip: string; title: string; why: string }[] = [
  { clip: "UI_full_shot", title: "Inventory idle", why: "V as the inventory shows them" },
  { clip: "ui_expose_hand", title: "Shows a hand", why: "the arm lifted and the hand turned: for a wrist or a ring" },
  { clip: "ui_check_jacket", title: "Checks the jacket", why: "both arms across the chest" },
  { clip: "ui_check_pants", title: "Checks the hips", why: "hips and thighs turned: for a belt or a holster" },
  { clip: "ui_check_boots", title: "Checks the boots", why: "a leg lifted, the body bent" },
  { clip: "fists_idle", title: "Ready to fight", why: "arms up, shoulders and back tight" },
];

const BS = "\\";
const g = (...p: string[]) => p.join(BS);
const Characters = g("base", "characters");

interface DollSource {
  rigs: string[];
  headRig: string;
  skin: string[];
  /** The torso and legs, which get a dark top and shorts. */
  torso: string;
  eyes: string;
  anims: string;
}

const source = (sex: { dir: string; code: string; build: string; ui: string }): DollSource => {
  const base = g(Characters, "base_entities", `${sex.dir}_base`);
  const body = g(Characters, "common", "player_base_bodies", sex.build);
  const head = g(Characters, "head", "player_base_heads", sex.build, `h0_000_${sex.code}_c__basehead`);
  const torso = g(body, `t0_000_${sex.code}_base__full.mesh`);
  return {
    rigs: [g(base, `${sex.dir}_base.rig`), g(base, "deformations_rigs", `${sex.dir}_base_deformations.rig`)],
    headRig: g(head, `h0_000_${sex.code}_c__basehead_skeleton.rig`),
    torso,
    skin: [torso, ...["l", "r"].map((s) => g(body, "arms_hq", `a0_000_${sex.code}_base_hq__${s}.mesh`)), g(head, `h0_000_${sex.code}_c__basehead.mesh`)],
    eyes: g(head, `he_000_${sex.code}_c__basehead.mesh`),
    anims: g("base", "animations", "ui", sex.ui, `ui_${sex.ui}.anims`),
  };
};

const Sources: Record<DollBody, DollSource> = {
  female: source({ dir: "woman", code: "pwa", build: "player_female_average", ui: "female" }),
  male: source({ dir: "man", code: "pma", build: "player_man_average", ui: "male" }),
};

/** Raised when a doll made by an older EDGEfab should be made again. */
const DollVersion = 1;
export const dollsDir = () => path.join(dataDir(), "dolls");
export const dollFile = (body: DollBody) => path.join(dollsDir(), `${body}_v${DollVersion}.glb`);
export const hasDoll = (body: DollBody) => fs.existsSync(dollFile(body));

const io = () => new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);

/** One mesh's triangles on the doll's joints: full detail only. */
interface Skinned {
  position: number[];
  normal: number[];
  joints: number[];
  weights: number[];
  index: number[];
}

function gather(doc: Document, jointOf: (name: string, node: Node) => number, into: Skinned): void {
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(), skin = node.getSkin();
    if (!mesh || !skin) continue;
    if (!/_LOD_1$/i.test(mesh.getName() || node.getName()) && /_LOD_\d+$/i.test(mesh.getName() || node.getName())) continue;
    const to = skin.listJoints().map((j) => jointOf(j.getName(), j));
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION"), nrm = prim.getAttribute("NORMAL"), idx = prim.getIndices();
      if (!pos || !nrm) continue;
      const first = into.position.length / 3;
      const sets = [0, 1].map((k) => [prim.getAttribute(`JOINTS_${k}`), prim.getAttribute(`WEIGHTS_${k}`)] as const).filter(([j, w]) => j && w);
      const v = [0, 0, 0], j4 = [0, 0, 0, 0], w4 = [0, 0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        into.position.push(...pos.getElement(i, v));
        into.normal.push(...nrm.getElement(i, v));
        const sum = new Map<number, number>();
        for (const [ja, wa] of sets) {
          ja!.getElement(i, j4);
          wa!.getElement(i, w4);
          for (let c = 0; c < 4; c++) if (w4[c] > 0) sum.set(to[j4[c]], (sum.get(to[j4[c]]) ?? 0) + w4[c]);
        }
        const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const all = top.reduce((n, [, w]) => n + w, 0) || 1;
        while (top.length < 4) top.push([0, 0]);
        into.joints.push(...top.map(([k]) => k));
        into.weights.push(...top.map(([, w]) => w / all));
      }
      if (idx) for (let i = 0; i < idx.getCount(); i++) into.index.push(first + idx.getScalar(i));
      else for (let i = 0; i < pos.getCount(); i++) into.index.push(first + i);
    }
  }
}

/** Cuts every triangle that crosses a height in two or three, so the cloth ends in a straight line. */
function cutAt(m: Skinned, y: number): void {
  const index: number[] = [], made = new Map<string, number>();
  const high = (i: number) => m.position[i * 3 + 1] >= y;
  const between = (a: number, b: number): number => {
    const key = a < b ? `${a},${b}` : `${b},${a}`, was = made.get(key);
    if (was !== undefined) return was;
    const ya = m.position[a * 3 + 1], t = (y - ya) / (m.position[b * 3 + 1] - ya), at = m.position.length / 3;
    for (const list of [m.position, m.normal]) for (let k = 0; k < 3; k++) list.push(list[a * 3 + k] * (1 - t) + list[b * 3 + k] * t);
    const sum = new Map<number, number>();
    for (const [v, share] of [[a, 1 - t], [b, t]]) for (let k = 0; k < 4; k++) sum.set(m.joints[v * 4 + k], (sum.get(m.joints[v * 4 + k]) ?? 0) + m.weights[v * 4 + k] * share);
    const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4), all = top.reduce((n, [, w]) => n + w, 0) || 1;
    while (top.length < 4) top.push([0, 0]);
    m.joints.push(...top.map(([k]) => k));
    m.weights.push(...top.map(([, w]) => w / all));
    made.set(key, at);
    return at;
  };
  for (let t = 0; t < m.index.length; t += 3) {
    const tri = m.index.slice(t, t + 3), up = tri.filter(high).length;
    if (up === 0 || up === 3) {
      index.push(...tri);
      continue;
    }
    // The corner that is alone on its side, then the other two in order.
    const alone = tri.findIndex((i) => high(i) === (up === 1));
    const [a, b, c] = [tri[alone], tri[(alone + 1) % 3], tri[(alone + 2) % 3]], ab = between(a, b), ac = between(a, c);
    index.push(a, ab, ac, ab, b, c, ab, c, ac);
  }
  m.index = index;
}

/** Makes a doll from the game's files through REDbridge (a few seconds), or answers the one that is kept. */
export async function makeDoll(call: BridgeCall, body: DollBody, opts: { fresh?: boolean; log?: (line: string) => void } = {}): Promise<string> {
  const out = dollFile(body);
  if (fs.existsSync(out) && !opts.fresh) return out;
  const log = opts.log ?? (() => undefined);
  const s = Sources[body];
  fs.mkdirSync(dollsDir(), { recursive: true });
  const work = fs.mkdtempSync(path.join(dollsDir(), "making-"));
  const archive = path.join(work, "archive"), raw = path.join(work, "raw");
  const exported = async (gp: string, ext: string, options: Record<string, unknown>): Promise<Document> => {
    const file = onDisk(archive, gp);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await call("archive.extract", { path: gp, outFile: file });
    await call("project.export", { file, archiveDir: archive, rawDir: raw, options });
    const glb = onDisk(raw, gp.replace(/\.\w+$/, ext));
    if (!fs.existsSync(glb)) throw new DollError(`REDbridge didn't export ${path.win32.basename(gp)}, which the doll is made of.`);
    return io().read(glb);
  };
  try {
    log(`Making V's ${body} doll from the game's files`);
    const anims = await exported(s.anims, ".anims.glb", {});
    const doc = new Document();
    const buffer = doc.createBuffer();
    const scene = doc.createScene("doll");

    // The skeleton: the clips' own, in its rest pose.
    const copies = new Map<Node, Node>();
    const copy = (n: Node): Node => {
      const c = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
      copies.set(n, c);
      for (const child of n.listChildren()) c.addChild(copy(child));
      return c;
    };
    for (const top of (anims.getRoot().getDefaultScene() ?? anims.getRoot().listScenes()[0]).listChildren()) scene.addChild(copy(top));
    const joints = [...copies.values()].filter((n) => n.getName() && n.listParents().length);
    const numberOf = new Map(joints.map((n, i) => [n.getName(), i]));
    const jointOf = (name: string, node: Node): number => {
      for (let n: Node | null = node, at = name; n; n = n.getParentNode(), at = n?.getName() ?? "") {
        const i = numberOf.get(at);
        if (i !== undefined) return i;
      }
      return numberOf.get("Root") ?? 0;
    };
    const inverse = new Float32Array(joints.length * 16);
    joints.forEach((n, i) => inverse.set(rigidInverse(n.getWorldMatrix()), i * 16));
    const skin = doc.createSkin("doll").setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(inverse).setBuffer(buffer));
    for (const n of joints) skin.addJoint(n);

    const paint = (name: string, rgb: V3, rough: number) => doc.createMaterial(name).setBaseColorFactor([...rgb, 1]).setRoughnessFactor(rough).setMetallicFactor(0).setDoubleSided(true);
    const add = (name: string, m: Skinned, index: number[], material: ReturnType<typeof paint>) => {
      if (!index.length) return;
      const acc = (type: "VEC3" | "VEC4" | "SCALAR", a: Float32Array | Uint16Array | Uint32Array) => doc.createAccessor().setType(type).setArray(a as Float32Array<ArrayBuffer>).setBuffer(buffer);
      const prim = doc.createPrimitive()
        .setAttribute("POSITION", acc("VEC3", new Float32Array(m.position)))
        .setAttribute("NORMAL", acc("VEC3", new Float32Array(m.normal)))
        .setAttribute("JOINTS_0", acc("VEC4", new Uint16Array(m.joints)))
        .setAttribute("WEIGHTS_0", acc("VEC4", new Float32Array(m.weights)))
        .setIndices(acc("SCALAR", new Uint32Array(index)))
        .setMaterial(material);
      scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin));
    };
    const empty = (): Skinned => ({ position: [], normal: [], joints: [], weights: [], index: [] });
    const skinColor = paint("doll_skin", [0.42, 0.4, 0.39], 0.75), cloth = paint("doll_cloth", [0.06, 0.065, 0.075], 0.9);
    const hips = heightOf(joints, "Hips"), chest = heightOf(joints, "Spine3");
    for (const mesh of s.skin) {
      const m = empty();
      gather(await exported(mesh, ".glb", { rigs: [...s.rigs, ...(mesh.includes("\\head\\") ? [s.headRig] : [])], meshMaterials: false }), jointOf, m);
      if (!m.index.length) throw new DollError(`${path.win32.basename(mesh)} has no body in it.`);
      if (mesh !== s.torso) {
        add(path.win32.basename(mesh, ".mesh"), m, m.index, skinColor);
        continue;
      }
      // A shop's mannequin: a dark top and shorts, which show the waist, where a belt goes.
      const plain: number[] = [], worn: number[] = [], edges = [hips - 0.19, hips + 0.05, chest - 0.16, chest + 0.02];
      for (const y of edges) cutAt(m, y);
      for (let t = 0; t < m.index.length; t += 3) {
        const y = (m.position[m.index[t] * 3 + 1] + m.position[m.index[t + 1] * 3 + 1] + m.position[m.index[t + 2] * 3 + 1]) / 3;
        const dressed = (y > edges[0] && y < edges[1]) || (y > edges[2] && y < edges[3]);
        (dressed ? worn : plain).push(m.index[t], m.index[t + 1], m.index[t + 2]);
      }
      add("torso", m, plain, skinColor);
      add("torso_cloth", m, worn, cloth);
    }
    const eyes = empty();
    gather(await exported(s.eyes, ".glb", { rigs: [...s.rigs, s.headRig], meshMaterials: false }), jointOf, eyes);
    add("eyes", eyes, eyes.index, paint("doll_eyes", [0.75, 0.75, 0.75], 0.3));

    for (const { clip } of DollClips) {
      const from = anims.getRoot().listAnimations().find((a) => a.getName().toLowerCase() === clip.toLowerCase());
      if (!from) continue;
      const to = doc.createAnimation(clip);
      for (const c of from.listChannels()) {
        const target = c.getTargetNode(), sampler = c.getSampler(), p = c.getTargetPath();
        const node = target && copies.get(target);
        const input = sampler?.getInput(), output = sampler?.getOutput();
        if (!node || !sampler || !p || !input?.getArray() || !output?.getArray()) continue;
        const keep = (a: NonNullable<typeof input>) => doc.createAccessor().setType(a.getType()).setArray(a.getArray()!.slice() as Float32Array<ArrayBuffer>).setNormalized(a.getNormalized()).setBuffer(buffer);
        const s2 = doc.createAnimationSampler().setInput(keep(input)).setOutput(keep(output)).setInterpolation(sampler.getInterpolation());
        to.addSampler(s2).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(p).setSampler(s2));
      }
    }
    const part = path.join(work, "doll.glb");
    await io().write(part, doc);
    fs.renameSync(part, out);
    return out;
  } finally {
    // The folder this call made.
    fs.rmSync(work, { recursive: true, force: true });
  }
}

const heightOf = (joints: Node[], name: string): number => {
  const n = joints.find((j) => j.getName() === name);
  if (!n) throw new DollError(`The game's skeleton has no ${name}.`);
  return n.getWorldTranslation()[1];
};

/** The inverse of a turn and a move (bones have no size). */
function rigidInverse(m: readonly number[]): number[] {
  const t = [m[12], m[13], m[14]];
  const d = (c: number) => -(m[c] * t[0] + m[c + 1] * t[1] + m[c + 2] * t[2]);
  return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, d(0), d(4), d(8), 1];
}

// ---- a doll read back, standing -----------------------------------------------------------------------------

/** Triangles to measure against: nine numbers each. */
export type Soup = Float64Array;

/** A bone of V's as a mesh stores it: its rest pose undone (the game's own axes, Z up), and where it is. */
export interface WornBone {
  name: string;
  matrix: unknown;
  at: V3;
}

const bonesFile = (body: DollBody) => path.join(dollsDir(), `${body}_bones_v1.json`);

/**
 * Every bone V's own body, arms and head are skinned to, for a worn mesh (wornItem.ts): the twist joints of the wrists
 * too, which the doll leaves out. Read from the game once and kept beside the dolls.
 */
export async function bodyBones(call: BridgeCall, body: DollBody): Promise<Map<string, WornBone>> {
  const file = bonesFile(body);
  if (!fs.existsSync(file)) {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-bones-")), all = new Map<string, WornBone>();
    try {
      for (const [n, mesh] of Sources[body].skin.entries()) {
        const out = path.join(work, `${n}.json`);
        await call("cr2w.toJson", { path: mesh, outFile: out });
        const root = JSON.parse(fs.readFileSync(out, "utf8")).Data.RootChunk as { boneNames: { $value: string }[]; boneRigMatrices: Record<"X" | "Y" | "Z" | "W", Record<"X" | "Y" | "Z", number>>[] };
        root.boneNames.forEach((b, i) => {
          const m = root.boneRigMatrices[i];
          if (!m || all.has(b.$value)) return;
          const at = (["X", "Y", "Z"] as const).map((r) => -(m.W.X * m[r].X + m.W.Y * m[r].Y + m.W.Z * m[r].Z)) as V3;
          all.set(b.$value, { name: b.$value, matrix: m, at });
        });
      }
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
    if (!all.size) throw new DollError(`V's ${body} body has no bones in the game's files.`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify([...all.values()]));
    fs.renameSync(`${file}.tmp`, file);
  }
  return new Map((JSON.parse(fs.readFileSync(file, "utf8")) as WornBone[]).map((b) => [b.name, b]));
}

export interface Doll {
  body: DollBody;
  /** Where each bone stands, in metres: up is +Y, its left is -X, its front is -Z. */
  bones: Map<string, V3>;
  /** Its skin, for rays. */
  skin: Soup;
  /** The height its eyes are at. */
  eyes: number;
}

const kept = new Map<string, Promise<Doll>>();

export function readDoll(body: DollBody): Promise<Doll> {
  const file = dollFile(body);
  if (!fs.existsSync(file)) return Promise.reject(new DollError(`V's ${body} doll isn't made yet: it needs REDbridge and the game's files once.`));
  const key = `${file}|${fs.statSync(file).mtimeMs}`;
  let doll = kept.get(key);
  if (!doll) {
    doll = (async () => {
      const doc = await io().read(file);
      const bones = new Map<string, V3>();
      for (const j of doc.getRoot().listSkins()[0].listJoints()) bones.set(j.getName(), j.getWorldTranslation() as V3);
      const tris: number[] = [];
      let low = Infinity, high = -Infinity;
      for (const mesh of doc.getRoot().listMeshes()) {
        const eyes = mesh.getName() === "eyes";
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute("POSITION")!, idx = prim.getIndices()!, v = [0, 0, 0];
          for (let i = 0; i < idx.getCount(); i++) {
            pos.getElement(idx.getScalar(i), v);
            if (eyes) [low, high] = [Math.min(low, v[1]), Math.max(high, v[1])];
            else tris.push(v[0], v[1], v[2]);
          }
        }
      }
      return { body, bones, skin: Float64Array.from(tris), eyes: (low + high) / 2 };
    })();
    kept.clear(); // one file a body at most, and an older one is never asked for again
    kept.set(key, doll);
    doll.catch(() => kept.delete(key));
  }
  return doll;
}

/** How far a ray goes before it meets a triangle, from either side; Infinity when it meets none. */
export function reach(soup: Soup, from: V3, dir: V3, pick: "first" | "last" = "first"): number {
  let best = pick === "first" ? Infinity : -Infinity;
  for (let i = 0; i < soup.length; i += 9) {
    const e1x = soup[i + 3] - soup[i], e1y = soup[i + 4] - soup[i + 1], e1z = soup[i + 5] - soup[i + 2];
    const e2x = soup[i + 6] - soup[i], e2y = soup[i + 7] - soup[i + 1], e2z = soup[i + 8] - soup[i + 2];
    const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const tx = from[0] - soup[i], ty = from[1] - soup[i + 1], tz = from[2] - soup[i + 2];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > 1e-6 && (pick === "first" ? t < best : t > best)) best = t;
  }
  return Number.isFinite(best) ? best : Infinity;
}
