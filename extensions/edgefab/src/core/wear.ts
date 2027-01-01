// Where a worn thing sits on V (plan.md, "Wearables", FW1): a Desk prop placed on the game's female and male bodies,
// kept in the item's wear.json. The game stores a worn mesh where it sits on the body, so a place here is what the item
// needs later (FW2): each body has its own, since their wrists and hips aren't where the other's are.
//
// Space: the doll's (doll.ts), metres, up +Y, V's front -Z, V's left -X. A place puts the middle of the prop's box at
// `at`, turned by `turn` and sized by `size` round it.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { DollBodies, dollFile, reach, readDoll, type Doll, type DollBody, type Soup, type V3 } from "./doll";
import { drawPart, partMaterialsView, trianglesOf, type DrawView, type Tri } from "./partMaterials";
import { quiet } from "./quiet";
import { history, itemOf } from "./weather";

export class WearError extends Error {}

export type Q4 = [number, number, number, number];

export interface WearPlace {
  at: V3;
  /** A quaternion, x y z w. */
  turn: Q4;
  /** Against the prop's own size. */
  size: number;
}

export interface WearRecord {
  format: 1;
  spot: string;
  bodies: Partial<Record<DollBody, WearPlace>>;
  /** The prop's box when it was placed: another model since means the place is to be looked at. */
  box: { min: V3; max: V3 };
  date: string;
  /** What V is given (wornItem.ts): its name in the game (the prop's otherwise), what it says, Equipment-EX's slot. */
  item?: { title?: string; description?: string; slot?: string };
}

// ---- vectors ------------------------------------------------------------------------------------------------

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1));
/** `a` without what it has along `n`, made a unit. */
const across = (a: V3, n: V3): V3 => unit(sub(a, mul(n, dot(a, n))));

const qmul = (a: Q4, b: Q4): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qunit = (q: Q4): Q4 => {
  const n = Math.hypot(...q) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
const qinv = (q: Q4): Q4 => [-q[0], -q[1], -q[2], q[3]];
export const turned = (q: Q4, v: V3): V3 => {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q));
  return [r[0], r[1], r[2]];
};
const about = (axis: V3, degrees: number): Q4 => {
  const a = unit(axis), h = (degrees * Math.PI) / 360;
  return [a[0] * Math.sin(h), a[1] * Math.sin(h), a[2] * Math.sin(h), Math.cos(h)];
};
/** The turn that carries the prop's own x, y and z onto these. */
function onto(x: V3, y: V3, z: V3): Q4 {
  const [a, b, c, d, e, f, g, h, i] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  const t = a + e + i;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return qunit([(h - f) / s, (c - g) / s, (d - b) / s, s / 4]);
  }
  if (a > e && a > i) {
    const s = Math.sqrt(1 + a - e - i) * 2;
    return qunit([s / 4, (b + d) / s, (c + g) / s, (h - f) / s]);
  }
  if (e > i) {
    const s = Math.sqrt(1 + e - a - i) * 2;
    return qunit([(b + d) / s, s / 4, (f + h) / s, (c - g) / s]);
  }
  const s = Math.sqrt(1 + i - a - e) * 2;
  return qunit([(c + g) / s, (f + h) / s, s / 4, (d - b) / s]);
}

// ---- the spots -----------------------------------------------------------------------------------------------

/** How a thing sits: round a limb, flat on the skin, in front of the eyes, or over the head. */
type Sits = "round" | "on" | "eyes" | "over";

export interface WearSpot {
  id: string;
  title: string;
  /** For what, in a few words. */
  for: string;
  sits: Sits;
  /** The bone it moves with in the editor. */
  bone: string;
  /** The bones the game's own things there follow, for the worn mesh (FW2). Read from the game 2026-12-31 where said. */
  joints: Record<string, number>;
  /** The same spot on the other side. */
  other?: string;
}

const wrist = (side: "left" | "right"): WearSpot => ({
  id: `${side} wrist`, title: `${side === "left" ? "Left" : "Right"} wrist`, for: "a watch, a bracelet, a wrist computer", sits: "round",
  bone: side === "left" ? "LeftForeArm" : "RightForeArm",
  // As Dex's watch: three quarters on the last twist joint, the rest on the one before.
  joints: side === "left" ? { l_Wrist_2_JNT: 0.8, l_Wrist_1_JNT: 0.2 } : { r_Wrist_2_JNT: 0.8, r_Wrist_1_JNT: 0.2 },
  other: side === "left" ? "right wrist" : "left wrist",
});
const pair = (id: string, title: string, bone: string, s: Omit<WearSpot, "id" | "title" | "bone" | "joints" | "other">): WearSpot[] =>
  (["left", "right"] as const).map((side) => {
    const b = bone.replace("*", side === "left" ? "Left" : "Right");
    return { ...s, id: `${side} ${id}`, title: `${side === "left" ? "Left" : "Right"} ${title}`, bone: b, joints: { [b]: 1 }, other: `${side === "left" ? "right" : "left"} ${id}` };
  });

export const WearSpots: readonly WearSpot[] = [
  wrist("left"), wrist("right"),
  ...pair("hip", "hip", "Hips", { for: "a gadget or a pouch, as if on a belt", sits: "on" }),
  { id: "belt front", title: "Belt, front", for: "a buckle", sits: "on", bone: "Hips", joints: { Hips: 1 } },
  { id: "belt back", title: "Belt, back", for: "a pouch, a tool", sits: "on", bone: "Hips", joints: { Hips: 1 } },
  { id: "eyes", title: "Eyes", for: "glasses, a visor", sits: "eyes", bone: "Head", joints: { Head: 1 } },
  { id: "head", title: "Top of the head", for: "a hat, a headset", sits: "over", bone: "Head", joints: { Head: 1 } },
  ...pair("ear", "ear", "Head", { for: "an earring, an earpiece", sits: "on" }),
  { id: "neck", title: "Neck", for: "a collar, a necklace", sits: "round", bone: "Neck", joints: { Neck: 1 } },
  { id: "chest", title: "Chest", for: "a badge, a radio", sits: "on", bone: "Spine3", joints: { Spine3: 1 } },
  { id: "back", title: "Back", for: "a pack", sits: "on", bone: "Spine3", joints: { Spine3: 1 } },
  ...pair("upper arm", "upper arm", "*Arm", { for: "an armband", sits: "round" }),
  ...pair("thigh", "thigh", "*UpLeg", { for: "a holster, a pouch", sits: "on" }),
  ...pair("ring finger", "ring finger", "*HandRing1", { for: "a ring", sits: "round" }),
];

const SpotWords: [RegExp, string][] = [
  [/watch\b|watches\b|bracelet|\bwrist/, "wrist"], [/holster|thigh|\bleg\b/, "thigh"], [/\brings?\b|finger/, "ring finger"], [/buckle/, "belt front"], [/\bbelt|\bhips?\b|pouch|waist/, "hip"],
  [/glasses|sunglass|\bshades\b|visor|goggle|\beyes?\b|\bface\b|\bmask\b/, "eyes"], [/earring|earpiece|\bears?\b/, "ear"], [/\bhat\b|\bcap\b|helmet|headset|headband|\bhead\b/, "head"], [/necklace|\bcollar|\bneck\b|choker|pendant/, "neck"],
  [/badge|\bchest\b/, "chest"], [/backpack|\bback\b/, "back"], [/armband|\barm\b/, "upper arm"],
];

/** The spot a prop's own name says ("Wristwatch", "Gadget pouch"), or none. */
export function guessSpot(name: string): WearSpot | undefined {
  try {
    return findSpot(name);
  } catch {
    return undefined;
  }
}

/** A spot by its name or words such as "watch on the right wrist"; the left where a side isn't said. */
export function findSpot(words: string): WearSpot {
  const w = words.trim().toLowerCase().replace(/[_-]/g, " ");
  const exact = WearSpots.find((s) => s.id === w || s.title.toLowerCase() === w);
  if (exact) return exact;
  const side = /\bright\b/.test(w) ? "right" : "left";
  for (const [re, id] of SpotWords) {
    if (!re.test(w)) continue;
    const s = WearSpots.find((x) => x.id === (id === "hip" && /\b(back|behind)\b/.test(w) ? "belt back" : id === "hip" && /\bfront\b/.test(w) ? "belt front" : id)) ?? WearSpots.find((x) => x.id === `${side} ${id}`);
    if (s) return s;
  }
  throw new WearError(`No spot called "${words}". The spots: ${WearSpots.map((s) => s.id).join(", ")}.`);
}

/** A spot on one body: where it is and which way things there face. */
export interface SpotFrame {
  /** The middle of the limb there, or of the body behind the skin. */
  middle: V3;
  /** Away from the body: the way the thing's front faces. */
  out: V3;
  /** Along the limb towards the hand or foot, or up. */
  along: V3;
  /** The way the thing's top points. */
  up: V3;
}

export function spotFrame(doll: Doll, spot: WearSpot): SpotFrame {
  const f = boneFrame(doll, spot);
  if (spot.sits !== "round") return f;
  // A bone isn't in the middle of its limb: halfway between the skin on either side is.
  return { ...f, middle: limbMiddle(doll, f) };
}

function limbMiddle(doll: Doll, f: SpotFrame): V3 {
  const u = across(f.out, f.along), v = cross(f.along, u);
  let middle = f.middle;
  for (let n = 0; n < 2; n++) {
    for (const d of [u, v]) {
      const a = reach(doll.skin, middle, d), b = reach(doll.skin, middle, mul(d, -1));
      if (Number.isFinite(a) && Number.isFinite(b)) middle = add(middle, mul(d, (a - b) / 2));
    }
  }
  return middle;
}

function boneFrame(doll: Doll, spot: WearSpot): SpotFrame {
  const bone = (n: string): V3 => {
    const b = doll.bones.get(n);
    if (!b) throw new WearError(`The game's skeleton has no ${n}.`);
    return b;
  };
  const side = spot.id.startsWith("right") ? "Right" : "Left", s = side === "Left" ? -1 : 1;
  const up: V3 = [0, 1, 0];
  const between = (a: V3, b: V3, t: number) => add(a, mul(sub(b, a), t));
  if (/wrist/.test(spot.id)) {
    const from = bone(`${side}ForeArm`), hand = bone(`${side}Hand`), along = unit(sub(hand, from));
    const index = bone(`${side}HandIndex1`), pinky = bone(`${side}HandPinky1`);
    // A watch's twelve points at the little finger's side: away from the eyes that read it with the arm held across.
    const pinkySide = across(sub(pinky, index), along);
    return { middle: between(from, hand, 0.92), along, up: pinkySide, out: mul(cross(along, pinkySide), -s) };
  }
  if (/finger/.test(spot.id)) {
    const from = bone(`${side}HandRing1`), to = bone(`${side}HandRing2`), along = unit(sub(to, from));
    const pinkySide = across(sub(bone(`${side}HandPinky1`), bone(`${side}HandIndex1`)), along);
    return { middle: between(from, to, 0.45), along, up: pinkySide, out: mul(cross(along, pinkySide), -s) };
  }
  if (/upper arm/.test(spot.id)) {
    const from = bone(`${side}Arm`), to = bone(`${side}ForeArm`), along = unit(sub(to, from));
    return { middle: between(from, to, 0.45), along, up: mul(along, -1), out: across([s, 0, 0], along) };
  }
  if (/thigh/.test(spot.id)) {
    const from = bone(`${side}UpLeg`), to = bone(`${side}Leg`), along = unit(sub(to, from));
    return { middle: between(from, to, 0.4), along, up: mul(along, -1), out: across([s, 0, 0], along) };
  }
  if (spot.id === "neck") {
    const from = bone("Neck"), to = bone("Head"), along = unit(sub(to, from));
    return { middle: between(from, to, 0.35), along, up: along, out: across([0, 0, -1], along) };
  }
  if (spot.bone === "Head") {
    const head = bone("Head"), eyes = doll.eyes;
    if (spot.sits === "eyes") return { middle: [0, eyes, head[2]], along: up, up, out: [0, 0, -1] };
    if (spot.sits === "over") return { middle: [0, eyes, head[2]], along: up, up, out: [0, 0, -1] };
    return { middle: [0, eyes - 0.025, head[2] + 0.005], along: up, up, out: [s, 0, 0] };
  }
  if (spot.bone === "Hips") {
    const hips = bone("Hips"), middle: V3 = [0, hips[1] + 0.055, hips[2]];
    return { middle, along: up, up, out: spot.id === "belt front" ? [0, 0, -1] : spot.id === "belt back" ? [0, 0, 1] : [s, 0, 0] };
  }
  const chest = bone("Spine3");
  return spot.id === "back" ? { middle: chest, along: up, up, out: [0, 0, 1] } : { middle: [-0.085, chest[1] + 0.03, chest[2]], along: up, up, out: [0, 0, -1] };
}

// ---- the prop -----------------------------------------------------------------------------------------------

export interface WearProp {
  /** The model to show. */
  file: string;
  min: V3;
  max: V3;
  soup: Soup;
}

const Full = (name: string) => !/_LOD_[248]$/i.test(name);
const middleOf = (p: { min: V3; max: V3 }): V3 => mul(add(p.min, p.max), 0.5);
const sizeOf = (p: { min: V3; max: V3 }): V3 => sub(p.max, p.min);

const props = new Map<string, Promise<WearProp>>();
export async function wearProp(item: string): Promise<WearProp> {
  const { raw, prepared } = itemOf(item);
  const worn = partMaterialsView(raw);
  const file = fs.existsSync(worn) ? worn : prepared.view && fs.existsSync(prepared.view) ? prepared.view : path.join(raw, "view.glb");
  if (!fs.existsSync(file)) throw new WearError("This prop has no model to place yet.");
  const key = `${file}|${fs.statSync(file).mtimeMs}`;
  let p = props.get(key);
  if (!p) {
    p = (async () => {
      const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(file);
      const tris: number[] = [], min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
      for (const node of doc.getRoot().listNodes()) {
        const mesh = node.getMesh();
        if (!mesh || !Full(mesh.getName() || node.getName())) continue;
        const m = node.getWorldMatrix();
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute("POSITION"), idx = prim.getIndices();
          if (!pos) continue;
          const v = [0, 0, 0], n = idx ? idx.getCount() : pos.getCount();
          for (let i = 0; i < n; i++) {
            pos.getElement(idx ? idx.getScalar(i) : i, v);
            for (let r = 0; r < 3; r++) {
              const x = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r];
              tris.push(x);
              min[r] = Math.min(min[r], x);
              max[r] = Math.max(max[r], x);
            }
          }
        }
      }
      if (!tris.length) throw new WearError("This prop's model is empty.");
      return { file, min, max, soup: Float64Array.from(tris) };
    })();
    props.clear();
    props.set(key, p);
    p.catch(() => props.delete(key));
  }
  return p;
}

/** The way a ring's hole goes through a prop: a line through its middle that meets nothing. None for a solid thing. */
function holeOf(p: WearProp): V3 | undefined {
  const c = middleOf(p);
  for (const axis of [[1, 0, 0], [0, 0, 1], [0, 1, 0]] as V3[]) if (reach(p.soup, c, axis) === Infinity && reach(p.soup, c, mul(axis, -1)) === Infinity) return axis;
  return undefined;
}

/**
 * The side of a ring that shows: a watch's dial or a ring's stone is wider than the band and stands out from it. The
 * prop's front when no side does.
 */
function faceOf(p: WearProp, hole: V3): V3 {
  const c = middleOf(p), front: V3 = hole[2] ? [0, 1, 0] : [0, 0, -1];
  const sides = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3[]).filter((d) => !dot(d, hole));
  const points = spread(p.soup, 3000).map((v) => sub(v, c));
  const size = sides.map((d) => {
    let lo = Infinity, hi = -Infinity, far = 0;
    for (const v of points) {
      const along = dot(v, hole), out = dot(v, d);
      if (out <= 0 || Math.hypot(...sub(sub(v, mul(hole, along)), mul(d, out))) > out * 0.6) continue;
      [lo, hi, far] = [Math.min(lo, along), Math.max(hi, along), Math.max(far, out)];
    }
    return far ? (hi - lo) * far : 0;
  });
  const most = Math.max(...size), at = sides.findIndex((d) => dot(d, front) === 1);
  return most > size[at] * 1.15 ? sides[size.indexOf(most)] : front;
}

// ---- starting places -----------------------------------------------------------------------------------------

export interface Placed {
  place: WearPlace;
  notes: string[];
}

/** Round a limb: the hole along it, the front away from the body, no smaller than the limb where it has an inside. */
function goRound(doll: Doll, f: SpotFrame, p: WearProp, spot: WearSpot): Placed {
  const hole = holeOf(p) ?? (spot.id === "neck" ? ([0, 1, 0] as V3) : ([1, 0, 0] as V3));
  const front = faceOf(p, hole);
  // The thing's top as it stands; lying on its back, the side away from whoever looks at it.
  const top: V3 = front[1] ? [0, 0, front[1]] : [0, 1, 0];
  const third = cross(hole, front);
  const out = across(f.out, f.along);
  let turn: Q4 = [0, 0, 0, 1], best = -Infinity;
  for (const sign of [1, -1]) {
    // hole -> along, front -> out, and the third axis follows; then each of the prop's own axes is one of the three.
    const h = mul(f.along, sign), t = cross(h, out);
    const image = (v: V3): V3 => add(add(mul(h, dot(v, hole)), mul(out, dot(v, front))), mul(t, dot(v, third)));
    const score = dot(image(top), f.up) + 0.1 * sign;
    if (score > best) [best, turn] = [score, onto(image([1, 0, 0]), image([0, 1, 0]), image([0, 0, 1]))];
  }
  const size = fitRound(doll, f, p, turn);
  const notes = size
    ? size.factor === 1 ? [] : [`Made ${percent(size.factor)} of its size, so it goes round the ${spot.title.toLowerCase().replace(/^(left|right) /, "")} (${cm(size.limb)} at its widest there).`]
    : ["No hole was found through its middle, so it keeps its size and its turn is a guess: turn it round the limb."];
  return { place: { at: f.middle, turn, size: size?.factor ?? 1 }, notes };
}

/** How big a ring must be to clear the limb all round by a millimetre. Undefined when it has no inside. */
function fitRound(doll: Doll, f: SpotFrame, p: WearProp, turn: Q4): { factor: number; limb: number } | undefined {
  const u = across(f.out, f.along), v = cross(f.along, u), back = qinv(turn), c = middleOf(p);
  const ratios: number[] = [];
  let widest = 0;
  for (let a = 0; a < 360; a += 15) {
    const r = (a * Math.PI) / 180, d = add(mul(u, Math.cos(r)), mul(v, Math.sin(r)));
    const inside = reach(p.soup, c, turned(back, d)), skin = reach(doll.skin, f.middle, d);
    if (!Number.isFinite(skin)) continue;
    widest = Math.max(widest, skin);
    if (Number.isFinite(inside) && inside > 1e-4) ratios.push((skin + 0.001) / inside);
  }
  if (ratios.length < 12 || !holeOf(p)) return undefined;
  ratios.sort((a, b) => a - b);
  // All but the worst tenth: a clasp that reaches in shouldn't size the whole ring.
  const factor = Math.round(ratios[Math.floor((ratios.length - 1) * 0.9)] * 1000) / 1000;
  return { factor: Math.abs(factor - 1) < 0.02 ? 1 : factor, limb: widest * 2 };
}

function start(doll: Doll, spot: WearSpot, p: WearProp): Placed {
  const f = spotFrame(doll, spot), s = sizeOf(p);
  if (spot.sits === "round") return goRound(doll, f, p, spot);
  // Upright, its front (-Z) the way the spot faces, its back on the skin.
  const z = mul(f.out, -1), y = across(f.up, z), turn = onto(cross(y, z), y, z);
  const skin = reach(doll.skin, f.middle, f.out);
  if (!Number.isFinite(skin)) throw new WearError(`No skin was found at the ${spot.title.toLowerCase()}.`);
  const to = (d: number): V3 => add(f.middle, mul(f.out, d));
  if (spot.sits === "eyes") return { place: { at: to(skin + 0.012 - s[2] / 2), turn, size: 1 }, notes: [] };
  if (spot.sits === "over") {
    // A hat is open underneath: the head goes into it, up to its crown. Anything else stands on the head.
    const top = f.middle[1] + reach(doll.skin, f.middle, [0, 1, 0]), c = middleOf(p);
    const crown = reach(p.soup, c, [0, 1, 0]), hat = Number.isFinite(crown) && reach(p.soup, c, [0, -1, 0]) === Infinity;
    // Halfway between brow and crown, where a hat's band goes.
    const brow: V3 = [0, f.middle[1] + 0.055, f.middle[2]], deep = (reach(doll.skin, brow, [0, 0, 1]) - reach(doll.skin, brow, [0, 0, -1])) / 2;
    return { place: { at: [f.middle[0], hat ? top + 0.005 - crown : top + s[1] / 2, brow[2] + deep], turn, size: 1 }, notes: [] };
  }
  // Its back rests on what stands out most behind it, pressed in 2 mm.
  const x = cross(y, z);
  let most = skin;
  for (const a of [-0.4, -0.2, 0, 0.2, 0.4]) for (const b of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const d = reach(doll.skin, add(f.middle, add(mul(x, a * s[0]), mul(y, b * s[1]))), f.out);
    // Not an arm hanging beside it, nor past the body's edge.
    if (Number.isFinite(d) && d < skin + 0.04) most = Math.max(most, d);
  }
  return { place: { at: to(most - 0.002 + s[2] / 2), turn, size: 1 }, notes: [] };
}

// ---- the record --------------------------------------------------------------------------------------------

export const wearFile = (raw: string) => path.join(raw, "wear.json");
const rawOf = (item: string) => itemOf(item).raw;

export function readWear(raw: string): WearRecord | undefined {
  try {
    const r = JSON.parse(fs.readFileSync(wearFile(raw), "utf8")) as WearRecord;
    return r.format === 1 && WearSpots.some((s) => s.id === r.spot) ? r : undefined;
  } catch {
    return undefined;
  }
}

function writeWear(raw: string, r: WearRecord): void {
  const temp = `${wearFile(raw)}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(r, null, 2));
  fs.renameSync(temp, wearFile(raw));
}

const spotOf = (r: WearRecord) => WearSpots.find((s) => s.id === r.spot)!;
const need = (raw: string): WearRecord => {
  const r = readWear(raw);
  if (!r) throw new WearError("It isn't on V yet: pick a spot first.");
  return r;
};
const bodiesWithDolls = () => DollBodies.filter((b) => fs.existsSync(dollFile(b)));
const checked = (p: WearPlace): WearPlace => {
  if (![...p.at, ...p.turn, p.size].every(Number.isFinite)) throw new WearError("A place needs numbers.");
  if (Math.hypot(...p.at) > 5) throw new WearError("That is more than 5 m away from the body.");
  return { at: p.at.map((x) => round(x, 5)) as V3, turn: qunit(p.turn).map((x) => round(x, 6)) as Q4, size: round(Math.min(100, Math.max(0.01, p.size)), 4) };
};
const round = (x: number, n: number) => +x.toFixed(n) + 0;
const percent = (x: number) => `${Math.round(x * 100)}%`;
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

/** Puts a Desk prop on V at a spot, on each body whose doll is made. */
export async function wearAt(req: { item: string; spot: string; version?: string }): Promise<{ record: WearRecord; notes: string[] }> {
  const raw = rawOf(req.item), spot = findSpot(req.spot), p = await wearProp(req.item);
  const bodies: WearRecord["bodies"] = {}, notes: string[] = [];
  const made = bodiesWithDolls();
  if (!made.length) throw new WearError("The dolls aren't made yet.");
  for (const body of made) {
    const r = start(await readDoll(body), spot, p);
    bodies[body] = checked(r.place);
    for (const n of r.notes) notes.push(`${body === "female" ? "Female" : "Male"}: ${n}`);
  }
  const was = readWear(raw);
  const record: WearRecord = { format: 1, spot: spot.id, bodies, box: { min: p.min, max: p.max }, date: new Date().toISOString(), ...keptItem(was, spot.id) };
  writeWear(raw, record);
  history(req.item, `put on V: ${spot.title.toLowerCase()}`, req.version);
  return { record, notes };
}

/** The item's own words stay with the prop; a slot picked by hand only while it is worn in the same place. */
function keptItem(was: WearRecord | undefined, spot: string): Pick<WearRecord, "item"> {
  if (!was?.item) return {};
  const { slot, ...words } = was.item;
  const item = { ...words, ...(slot && was.spot === spot ? { slot } : {}) };
  return Object.keys(item).length ? { item } : {};
}

/** The item's name, description and Equipment-EX slot; an empty one goes back to what it is by itself, one left out stays. */
export function setWornItem(item: string, change: { title?: string; description?: string; slot?: string }): WearRecord {
  const raw = rawOf(item), r = need(raw);
  const said = Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined));
  const now = Object.fromEntries(Object.entries({ ...r.item, ...said }).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v));
  const next: WearRecord = { ...r, item: Object.keys(now).length ? now : undefined, date: new Date().toISOString() };
  writeWear(raw, next);
  return next;
}

/** One body's place, as the editor's handles leave it. */
export function setPlace(req: { item: string; body: DollBody; place: WearPlace }): WearRecord {
  const raw = rawOf(req.item), r = need(raw);
  const next: WearRecord = { ...r, bodies: { ...r.bodies, [req.body]: checked(req.place) }, date: new Date().toISOString() };
  writeWear(raw, next);
  return next;
}

/** Puts a record back as it was (the editor's undo); none takes it off. */
export function restoreWear(item: string, record: WearRecord | undefined): void {
  const raw = rawOf(item);
  if (record) writeWear(raw, record);
  else fs.rmSync(wearFile(raw), { force: true });
}

/** Changes in words an assistant or a stepper uses. Distances in centimetres, turns in degrees. */
export interface WearChange {
  left?: number;
  up?: number;
  forward?: number;
  /** Away from the body; less than 0 presses it in. */
  out?: number;
  /** Towards the hand or foot on a limb; up on the torso and the head. */
  along?: number;
  /** Round the limb, the waist or the head, the thing turning with it. */
  around?: number;
  /** Turned where it sits, about its own middle: about the line up, left to right, and front to back, as V stands. */
  turnUp?: number;
  turnSide?: number;
  turnFront?: number;
  /** Times its size now. */
  grow?: number;
  /** Against the prop's own size. */
  size?: number;
}

/** How far the skin is from the spot's middle line on the way to a point, and that way. */
function skinUnder(doll: Doll, f: SpotFrame, at: V3): { from: V3; out: V3; far: number; skin: number } {
  const from = add(f.middle, mul(f.along, dot(sub(at, f.middle), f.along)));
  const d = sub(at, from), far = Math.hypot(...d), out = far > 1e-4 ? mul(d, 1 / far) : f.out;
  return { from, out, far, skin: reach(doll.skin, from, out) };
}

export async function changeWear(req: { item: string; body?: DollBody; change: WearChange }): Promise<WearRecord> {
  const raw = rawOf(req.item), r = need(raw), spot = spotOf(r), c = req.change;
  const bodies = { ...r.bodies };
  for (const body of req.body ? [req.body] : DollBodies) {
    const now = bodies[body];
    if (!now) continue;
    const doll = await readDoll(body), f = spotFrame(doll, spot);
    let { at, turn, size } = now;
    at = add(at, [-(c.left ?? 0) / 100, (c.up ?? 0) / 100, -(c.forward ?? 0) / 100]);
    if (c.along) at = add(at, mul(f.along, c.along / 100));
    if (c.around) {
      const before = skinUnder(doll, f, at), q = about(f.along, c.around);
      at = add(f.middle, turned(q, sub(at, f.middle)));
      turn = qmul(q, turn);
      // As near to the skin as it was: a waist isn't round.
      const now2 = skinUnder(doll, f, at);
      if (before.far > 1e-3 && Number.isFinite(before.skin) && Number.isFinite(now2.skin)) at = add(at, mul(now2.out, now2.skin - before.skin));
    }
    if (c.out) at = add(at, mul(spot.sits === "round" ? across(turned(turn, faceOf(await wearProp(req.item), holeOf(await wearProp(req.item)) ?? [1, 0, 0])), f.along) : skinUnder(doll, f, at).out, c.out / 100));
    for (const [axis, by] of [[[0, 1, 0], c.turnUp], [[1, 0, 0], c.turnSide], [[0, 0, -1], c.turnFront]] as [V3, number | undefined][]) if (by) turn = qmul(about(axis, by), turn);
    size = c.size ?? size * (c.grow ?? 1);
    bodies[body] = checked({ at, turn, size });
  }
  const next: WearRecord = { ...r, bodies, date: new Date().toISOString() };
  writeWear(raw, next);
  return next;
}

/** A ring moved along its limb takes the limb's middle and size where it is now. */
export async function refitWear(item: string, body?: DollBody): Promise<WearRecord> {
  const raw = rawOf(item), r = need(raw), spot = spotOf(r), p = await wearProp(item);
  if (spot.sits !== "round" || !holeOf(p)) throw new WearError("Only a thing that goes round an arm, a finger or the neck is sized to it.");
  const bodies = { ...r.bodies };
  for (const b of body ? [body] : DollBodies) {
    const now = bodies[b];
    if (!now) continue;
    const doll = await readDoll(b), f = spotFrame(doll, spot);
    const here = { ...f, middle: add(f.middle, mul(f.along, dot(sub(now.at, f.middle), f.along))) };
    here.middle = limbMiddle(doll, here);
    const fits = fitRound(doll, here, p, now.turn);
    if (!fits) throw new WearError("The arm or finger couldn't be measured there.");
    bodies[b] = checked({ at: here.middle, turn: now.turn, size: fits.factor });
  }
  const next: WearRecord = { ...r, bodies, date: new Date().toISOString() };
  writeWear(raw, next);
  return next;
}

/** The same place on the other side: mirrored, the thing itself not. */
export async function mirrorWear(item: string, version?: string): Promise<WearRecord> {
  const raw = rawOf(item), r = need(raw), spot = spotOf(r);
  const mirrored = (p: WearPlace): WearPlace => ({ at: [-p.at[0], p.at[1], p.at[2]], turn: [p.turn[0], -p.turn[1], -p.turn[2], p.turn[3]], size: p.size });
  const bodies: WearRecord["bodies"] = {};
  for (const b of DollBodies) if (r.bodies[b]) bodies[b] = checked(mirrored(r.bodies[b]!));
  const next: WearRecord = { ...r, spot: spot.other ?? spot.id, bodies, date: new Date().toISOString() };
  writeWear(raw, next);
  history(item, `moved to V's ${WearSpots.find((s) => s.id === next.spot)!.title.toLowerCase()}`, version);
  return next;
}

/** One body's place carried to the other: the same against its spot there, and as near to the skin. */
export async function matchWear(req: { item: string; from: DollBody }): Promise<WearRecord> {
  const raw = rawOf(req.item), r = need(raw), spot = spotOf(r), to: DollBody = req.from === "female" ? "male" : "female";
  const place = r.bodies[req.from];
  if (!place) throw new WearError(`It has no place on V's ${req.from} body.`);
  const a = await readDoll(req.from), b = await readDoll(to), fa = spotFrame(a, spot), fb = spotFrame(b, spot);
  const frame = (f: SpotFrame): Q4 => {
    const x = across(f.out, f.along);
    return onto(x, f.along, cross(x, f.along));
  };
  const q = qmul(frame(fb), qinv(frame(fa)));
  let at = add(fb.middle, turned(q, sub(place.at, fa.middle)));
  let size = place.size;
  const ua = skinUnder(a, fa, place.at), ub = skinUnder(b, fb, at);
  if (spot.sits === "round") {
    // A ring grows with the limb it goes round.
    const p = await wearProp(req.item), sa = fitRound(a, fa, p, place.turn), sb = fitRound(b, fb, p, qmul(q, place.turn));
    if (sa && sb) size *= sb.factor / sa.factor;
  } else if (Number.isFinite(ua.skin) && Number.isFinite(ub.skin)) at = add(at, mul(ub.out, ub.skin - ua.skin + (ua.far - ub.far)));
  const next: WearRecord = { ...r, bodies: { ...r.bodies, [to]: checked({ at, turn: qmul(q, place.turn), size }) }, date: new Date().toISOString() };
  writeWear(raw, next);
  return next;
}

export function takeOff(item: string, version?: string): boolean {
  const raw = rawOf(item);
  if (!fs.existsSync(wearFile(raw))) return false;
  fs.rmSync(wearFile(raw));
  history(item, "taken off V", version);
  return true;
}

/** In a line, for the Desk: "Worn on the left wrist". */
export function wearWords(raw: string): string | undefined {
  const r = readWear(raw);
  if (!r) return undefined;
  const title = spotOf(r).title;
  const where = { Eyes: "Worn over the eyes", "Top of the head": "Worn on the head", Neck: "Worn round the neck", "Belt, front": "Worn on the belt, in front", "Belt, back": "Worn on the belt, behind" }[title] ?? `Worn on the ${title.toLowerCase()}`;
  const only = DollBodies.filter((b) => r.bodies[b]);
  return only.length === 1 ? `${where}, ${only[0]} body only` : where;
}

/** Whether the prop's shape or size has changed since it was placed. */
export async function wearOutOfDate(item: string): Promise<boolean> {
  const r = readWear(rawOf(item));
  if (!r) return false;
  const p = await wearProp(item);
  return [...p.min, ...p.max].some((x, i) => Math.abs(x - [...r.box.min, ...r.box.max][i]) > 0.001);
}

/** A place in numbers a person can use, for an assistant. */
export async function describeWear(item: string): Promise<{ spot: string; title: string; words: string; bodies: Record<string, unknown>; bone: string; outOfDate?: string } | undefined> {
  const raw = rawOf(item), r = readWear(raw);
  if (!r) return undefined;
  const spot = spotOf(r), p = await wearProp(item), s = sizeOf(p);
  const bodies: Record<string, unknown> = {};
  for (const b of DollBodies) {
    const w = r.bodies[b];
    if (!w || !fs.existsSync(dollFile(b))) continue;
    const doll = await readDoll(b);
    const gap = await skinGap(doll, p, w);
    bodies[b] = {
      heightCm: round(w.at[1] * 100, 1), leftCm: round(-w.at[0] * 100, 1), forwardCm: round(-w.at[2] * 100, 1),
      size: percent(w.size), sizeCm: `${s.map((x) => (x * w.size * 100).toFixed(1)).join(" x ")} (its own width, height, depth)`,
      skin: gap,
    };
  }
  return { spot: spot.id, title: spot.title, words: wearWords(raw)!, bone: spot.bone, bodies, ...((await wearOutOfDate(item)) ? { outOfDate: "The model changed since it was placed: look at it, or put it on the spot again." } : {}) };
}

/** The prop on a body, drawn plainly: the whole of V, then close from in front of the spot and from its side. */
export async function drawWorn(item: string, body: DollBody, size = 420): Promise<Buffer> {
  const raw = rawOf(item), r = need(raw), w = r.bodies[body];
  if (!w) throw new WearError(`It has no place on V's ${body} body.`);
  const doll = await readDoll(body), f = spotFrame(doll, spotOf(r)), p = await wearProp(item), c = middleOf(p);
  const geo: Tri[] = [...(await trianglesOf(dollFile(body)))];
  for (const t of await trianglesOf(p.file)) {
    const q = t.p.slice();
    for (let i = 0; i < 9; i += 3) [q[i], q[i + 1], q[i + 2]] = add(w.at, turned(w.turn, mul(sub([q[i], q[i + 1], q[i + 2]], c), w.size)));
    geo.push({ ...t, p: q });
  }
  const deg = 180 / Math.PI, flat = Math.hypot(f.out[0], f.out[2]);
  const yaw = Math.atan2(-f.out[0], -f.out[2]) * deg, pitch = Math.atan2(-f.out[1], flat) * deg;
  const across = Math.max(0.2, Math.hypot(...sizeOf(p)) * w.size * 1.6);
  const side = Math.abs(yaw) > 90 ? -65 : 65;
  const views: DrawView[] = [{ yaw: yaw * 0.6, pitch: -8 }, { yaw, pitch, at: w.at, across }, { yaw: yaw + (yaw > 0 ? -side : side), pitch: pitch * 0.3 - 10, at: w.at, across }];
  return drawPart(geo, size, views);
}

/** How the thing meets the skin: how deep its deepest point is, or how far off its nearest one. */
async function skinGap(doll: Doll, p: WearProp, w: WearPlace): Promise<string> {
  const c = middleOf(p), far = (Math.hypot(...sizeOf(p)) / 2) * w.size + 0.05;
  const near: number[] = [];
  for (let i = 0; i < doll.skin.length; i += 9) if (Math.hypot(doll.skin[i] - w.at[0], doll.skin[i + 1] - w.at[1], doll.skin[i + 2] - w.at[2]) < far + 0.05) for (let k = 0; k < 9; k++) near.push(doll.skin[i + k]);
  if (!near.length) return "not near the body";
  const soup = Float64Array.from(near);
  let deepest = 0, sunk = 0, count = 0, nearest = Infinity;
  for (const point of spread(p.soup, 1200)) {
    const v = add(w.at, turned(w.turn, mul(sub(point, c), w.size)));
    const { distance, inside } = toSkin(soup, v);
    count++;
    if (inside) {
      sunk++;
      deepest = Math.max(deepest, distance);
    } else nearest = Math.min(nearest, distance);
  }
  if (sunk / count > 0.001 && deepest > 0.0005) return `${percent(sunk / count)} of it is under the skin, ${cm(deepest)} at most`;
  return nearest < 0.002 ? "touches the skin" : `${cm(nearest)} off the skin at its nearest`;
}

/** Points spread evenly over a model's surface, the same ones each time. */
function spread(soup: Soup, count: number): V3[] {
  const areas: number[] = [];
  let all = 0;
  const corner = (i: number): V3 => [soup[i], soup[i + 1], soup[i + 2]];
  for (let i = 0; i < soup.length; i += 9) areas.push((all += Math.hypot(...cross(sub(corner(i + 3), corner(i)), sub(corner(i + 6), corner(i))))));
  const out: V3[] = [];
  for (let n = 0, t = 0; n < count; n++) {
    const at = ((n + 0.5) / count) * all;
    while (t < areas.length - 1 && areas[t] < at) t++;
    let u = (n * 0.7548776662466927) % 1, v = (n * 0.5698402909980532) % 1;
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const a = corner(t * 9);
    out.push(add(a, add(mul(sub(corner(t * 9 + 3), a), u), mul(sub(corner(t * 9 + 6), a), v))));
  }
  return out;
}

/** The distance to the nearest triangle, and whether the point is behind it. */
function toSkin(soup: Soup, v: V3): { distance: number; inside: boolean } {
  let best = Infinity, inside = false;
  for (let i = 0; i < soup.length; i += 9) {
    const a: V3 = [soup[i], soup[i + 1], soup[i + 2]], b: V3 = [soup[i + 3], soup[i + 4], soup[i + 5]], c: V3 = [soup[i + 6], soup[i + 7], soup[i + 8]];
    const q = nearestOn(a, b, c, v), d = sub(v, q), dd = dot(d, d);
    if (dd < best) {
      best = dd;
      inside = dot(d, cross(sub(b, a), sub(c, a))) < 0;
    }
  }
  return { distance: Math.sqrt(best), inside };
}

function nearestOn(a: V3, b: V3, c: V3, p: V3): V3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const k = 1 / (va + vb + vc);
  return add(a, add(mul(ab, vb * k), mul(ac, vc * k)));
}
