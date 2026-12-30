// Add Motion (docs/plan.md, "Simple motion", MOb): what moves by itself on a Desk prop, the whole of it or one of its
// parts, kept beside the model in motion.json. EDGEfab proposes the direction and the point it turns about from the
// part's shape; the modder changes what they like. Add to Project reads the plan made here (addToProject.ts,
// movingPropJson): the prop stays one mesh, and each moving part is a component of its own showing its submeshes.
//
// Axes and points are the game's: X side to side (the prop's own left is +X), Y front to back (its front is +Y), Z up,
// in metres from the prop's origin.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { quiet } from "./quiet";
import { addHistory } from "./fix";
import { readPrepared, type PrepareResult } from "./prepare";
import { itemOf, partOf, readWeather } from "./weather";
import { motionWords, readMotion, type Axis, type Motion, type MotionKind, type PlacedMotion, type Vec3 } from "./motion";
import type { Box } from "./addToProject";

export class MotionError extends Error {}

/** Where a turning thing turns: the middle of its weight (a fan's hub), the middle of its box, or the middle of a side. */
export type PivotPlace = "hub" | "middle" | "top" | "bottom" | "left" | "right" | "front" | "back";

export const PivotWords: Record<PivotPlace, string> = {
  hub: "Its hub, the middle of its shape",
  middle: "The middle of its box",
  top: "Its top edge",
  bottom: "Its bottom edge",
  left: "Its own left edge",
  right: "Its own right edge",
  front: "Its front edge",
  back: "Its back edge",
};

/** A motion on a prop, with what it turns about (a place on the part, or a point in metres). Bob and slide need none. */
export interface PropMotion extends Motion {
  pivot?: PivotPlace | Vec3;
}

export interface MotionRecord {
  /** The prop's height when points were given in metres: a prop made bigger takes them along. */
  height: number;
  /** The whole prop's motions. */
  whole: PropMotion[];
  /** A part's, by its material. */
  parts: Record<string, PropMotion[]>;
}

/** A 64-bit chunk mask holds this many submeshes. */
export const MaxChunks = 64;

export const motionFile = (raw: string) => path.join(raw, "motion.json");

export function readMotions(raw: string): MotionRecord {
  try {
    const r = JSON.parse(fs.readFileSync(motionFile(raw), "utf8")) as Partial<MotionRecord>;
    return { height: r.height ?? 0, whole: r.whole ?? [], parts: r.parts ?? {} };
  } catch {
    return { height: 0, whole: [], parts: {} };
  }
}

export function hasMotion(raw: string): boolean {
  const r = readMotions(raw);
  return !!r.whole.length || Object.values(r.parts).some((m) => m.length);
}

function write(raw: string, r: MotionRecord): void {
  for (const [m, list] of Object.entries(r.parts)) if (!list.length) delete r.parts[m];
  if (!r.whole.length && !Object.keys(r.parts).length) fs.rmSync(motionFile(raw), { force: true });
  else fs.writeFileSync(motionFile(raw), JSON.stringify(r, null, 2));
}

/** The record with its points at the prop's height now. */
function atHeight(r: MotionRecord, height: number): MotionRecord {
  const k = r.height > 0 && height > 0 ? height / r.height : 1;
  const scaled = (list: PropMotion[]) => list.map((m) => (Array.isArray(m.pivot) && Math.abs(k - 1) > 1e-6 ? { ...m, pivot: m.pivot.map((v) => v * k) as Vec3 } : m));
  return { height, whole: scaled(r.whole), parts: Object.fromEntries(Object.entries(r.parts).map(([m, l]) => [m, scaled(l)])) };
}

/** The parts' materials take the prop's new name (make.ts, renameInside). */
export function renameMotions(raw: string, renamed: (s: string) => string): void {
  if (!fs.existsSync(motionFile(raw))) return;
  const r = readMotions(raw);
  write(raw, { ...r, parts: Object.fromEntries(Object.entries(r.parts).map(([m, l]) => [renamed(m), l])) });
}

// ---- the shapes -------------------------------------------------------------------------------------------------

interface Shape {
  lo: Vec3;
  hi: Vec3;
  /** The middle of its surface, each triangle by its area: a rotor's hub, however its blades are drawn. */
  hub: Vec3;
}

/** Each part's shape in the prepared model's first level of detail, by its material, in the game's axes. */
let lastShapes: { key: string; shapes: Promise<Map<string, Shape>> } | undefined;
/** Read once while the file stands as it is: the 3D view asks again at every pick. */
function shapes(glb: string): Promise<Map<string, Shape>> {
  const at = fs.statSync(glb);
  const key = `${glb}|${at.mtimeMs}|${at.size}`;
  if (lastShapes?.key !== key) {
    const mine = { key, shapes: readShapes(glb) };
    mine.shapes.catch(() => lastShapes === mine && (lastShapes = undefined));
    lastShapes = mine;
  }
  return lastShapes.shapes;
}

async function readShapes(glb: string): Promise<Map<string, Shape>> {
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(glb);
  const out = new Map<string, Shape & { area: number }>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const lod = /_LOD_(\d+)$/i.exec(mesh.getName()) ?? /_LOD_(\d+)$/i.exec(node.getName());
    if (lod && lod[1] !== "1") continue;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION")?.getArray();
      const material = prim.getMaterial()?.getName();
      if (!pos || !material) continue;
      const s = out.get(material) ?? { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], hub: [0, 0, 0], area: 0 };
      out.set(material, s);
      // glTF (Y up, its front toward -Z) to the game (Z up, its front toward +Y). Node transforms aren't used, as in the import.
      const p = (i: number): Vec3 => [pos[i * 3], -pos[i * 3 + 2], pos[i * 3 + 1]];
      for (let i = 0; i < pos.length / 3; i++) p(i).forEach((v, a) => ((s.lo[a] = Math.min(s.lo[a], v)), (s.hi[a] = Math.max(s.hi[a], v))));
      const index = prim.getIndices()?.getArray();
      const n = index ? index.length : pos.length / 3;
      for (let t = 0; t + 2 < n; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => p(index ? index[t + k] : t + k));
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
        for (let k = 0; k < 3; k++) s.hub[k] += ((a[k] + b[k] + c[k]) / 3) * area;
        s.area += area;
      }
    }
  }
  for (const s of out.values()) s.hub = s.hub.map((v, a) => (s.area > 0 ? v / s.area : (s.lo[a] + s.hi[a]) / 2)) as Vec3;
  return out;
}

/** Several parts as one shape: its hub is its box's middle on the ground plan, since a prop turns about its own origin. */
function together(list: Shape[]): Shape {
  const lo = [0, 1, 2].map((a) => Math.min(...list.map((s) => s.lo[a]))) as Vec3;
  const hi = [0, 1, 2].map((a) => Math.max(...list.map((s) => s.hi[a]))) as Vec3;
  return { lo, hi, hub: lo.map((v, a) => (v + hi[a]) / 2) as Vec3 };
}

const sizeOf = (s: Shape) => s.hi.map((v, a) => v - s.lo[a]) as Vec3;

function pivotPoint(s: Shape, place: PivotPlace | Vec3): Vec3 {
  if (Array.isArray(place)) return place;
  if (place === "hub") return s.hub;
  const at = s.lo.map((v, a) => (v + s.hi[a]) / 2) as Vec3;
  if (place === "top") at[2] = s.hi[2];
  if (place === "bottom") at[2] = s.lo[2];
  if (place === "left") at[0] = s.hi[0];
  if (place === "right") at[0] = s.lo[0];
  if (place === "front") at[1] = s.hi[1];
  if (place === "back") at[1] = s.lo[1];
  return at;
}

const round = (v: number, to: number) => Math.round(v / to) * to;
const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A motion of this kind as EDGEfab would set it on a shape: the direction, the pivot, the speed and how far. */
function propose(s: Shape, kind: MotionKind, whole: boolean): PropMotion {
  const d = sizeOf(s);
  const axes: Axis[] = ["X", "Y", "Z"];
  const big = Math.max(...d);
  if (kind === "spin") {
    // A flat, roundish part (a fan's blades, a wheel, a dial) turns about its thin side; anything else on a turntable.
    const [thin, mid, long] = [0, 1, 2].sort((a, b) => d[a] - d[b]);
    const flat = !whole && d[thin] < 0.45 * d[mid] && d[mid] > 0.6 * d[long];
    const off = Math.max(...s.hub.map((v, a) => Math.abs(v - (s.lo[a] + s.hi[a]) / 2)));
    return { kind, axis: flat ? axes[thin] : "Z", speed: 45, pivot: !whole && off > 0.03 * big ? "hub" : "middle" };
  }
  // It hangs from its top and swings in its own plane: a sign's thin side is what it turns about.
  if (kind === "swing") return { kind, axis: d[0] < 0.6 * d[1] ? "X" : "Y", speed: 0.25, amount: 15, pivot: "top" };
  if (kind === "bob") return { kind, axis: "Z", speed: 0.25, amount: within(round(d[2] * 0.1, 0.01), 0.02, 0.15) };
  return { kind, axis: "X", speed: 0.2, amount: within(round(big * 0.25, 0.01), 0.02, 0.5) };
}

// ---- on the Desk --------------------------------------------------------------------------------------------------

/** One thing that can move: the whole prop, or a part. */
export interface MotionTarget {
  /** The part's name; undefined for the whole prop. */
  part?: string;
  material?: string;
  /** Metres: side to side, front to back, tall. */
  size: Vec3;
  motions: PropMotion[];
  /** Each kind as EDGEfab would set it here. */
  proposed: Record<MotionKind, PropMotion>;
}

const Kinds: MotionKind[] = ["spin", "swing", "bob", "slide"];
/** Moving first, then turning, so a thing that floats and turns does both about itself. */
const Order: MotionKind[] = ["slide", "bob", "swing", "spin"];

const names = (p: PrepareResult): { name: string; material: string }[] => (p.parts?.length ? p.parts.map((x) => ({ name: x.name, material: x.material })) : p.materials.map((m) => ({ name: m, material: m })));

/** A motion put with the ones a thing has: one of each kind, in the order they go. */
const withMotion = (list: PropMotion[], m: PropMotion) => [...list.filter((x) => x.kind !== m.kind), m].sort((a, b) => Order.indexOf(a.kind) - Order.indexOf(b.kind));

const tooMany = (p: PrepareResult) => p.submeshes.length > MaxChunks;
const TooManyWords = (n: number) => `This prop is ${n} pieces in the game (its parts times its levels of detail). The game can move one part of a prop by itself up to ${MaxChunks}. The whole prop can move.`;

/** The whole prop and its parts, with what moves and what EDGEfab proposes. */
export async function describeMotions(folder: string): Promise<{ whole: MotionTarget; parts: MotionTarget[]; partsCant?: string }> {
  const { raw, prepared } = itemOf(folder);
  const r = atHeight(readMotions(raw), prepared.size.height);
  const found = await shapes(prepared.glb);
  if (!found.size) throw new MotionError("The prop's model has no parts to read.");
  const all = together([...found.values()]);
  const target = (s: Shape, motions: PropMotion[], whole: boolean) => ({ size: sizeOf(s), motions, proposed: Object.fromEntries(Kinds.map((k) => [k, propose(s, k, whole)])) as Record<MotionKind, PropMotion> });
  const parts = names(prepared).filter((p) => found.has(p.material));
  return {
    whole: target(all, r.whole, true),
    // One part is the whole prop.
    parts: parts.length < 2 ? [] : parts.map((p) => ({ part: p.name, material: p.material, ...target(found.get(p.material)!, r.parts[p.material] ?? [], false) })),
    ...(tooMany(prepared) ? { partsCant: TooManyWords(prepared.submeshes.length) } : {}),
  };
}

export interface AddMotionRequest {
  /** The Desk item's folder. */
  item: string;
  /** The part; left out, the whole prop. */
  part?: string;
  /** What is left out is what EDGEfab proposes for the part's shape. */
  motion: { kind: MotionKind } & Partial<PropMotion>;
  version: string;
}

/** Sets a motion on the prop or a part. One of each kind: the same kind again replaces it, another goes with it. */
export async function addMotion(req: AddMotionRequest): Promise<{ part?: string; motion: PropMotion; motions: PropMotion[]; words: string }> {
  const { raw, prepared } = itemOf(req.item);
  const kind = req.motion.kind;
  if (!Kinds.includes(kind)) readMotion(req.motion as Motion); // says which there are
  const d = await describeMotions(req.item);
  const part = req.part ? partOf(prepared, req.part) : undefined;
  if (part && d.partsCant) throw new MotionError(d.partsCant);
  const target = part ? (d.parts.find((p) => p.material === part.material) ?? d.whole) : d.whole;
  // A prop of one part moves whole.
  const onPart = part && target !== d.whole;
  const given = Object.fromEntries(Object.entries(req.motion).filter(([, v]) => v !== undefined)) as { kind: MotionKind } & Partial<PropMotion>;
  const m: PropMotion = { ...target.proposed[kind], ...given };
  readMotion(m);
  if (m.axis && !["X", "Y", "Z"].includes(m.axis)) throw new MotionError(`"${m.axis}" isn't a direction: X, Y or Z.`);
  if (typeof m.pivot === "string" && !(m.pivot in PivotWords)) throw new MotionError(`"${m.pivot}" isn't a place to turn about: ${Object.keys(PivotWords).join(", ")}, or a point in metres.`);
  if (Array.isArray(m.pivot) && (m.pivot.length !== 3 || !m.pivot.every(Number.isFinite))) throw new MotionError("A point to turn about is three numbers in metres: side to side, front to back, up.");
  if (kind === "bob" || kind === "slide") delete m.pivot;
  if (kind === "spin") delete m.amount;
  if (!m.reverse) delete m.reverse;
  const r = atHeight(readMotions(raw), prepared.size.height);
  const list = withMotion(onPart ? (r.parts[part.material] ?? []) : r.whole, m);
  if (onPart) r.parts[part.material] = list;
  else r.whole = list;
  write(raw, r);
  const words = `${onPart ? part.name : "it"} ${motionWords(m)}`;
  addHistory(req.item, `Motion: ${words}`, req.version);
  return { ...(onPart ? { part: part.name } : {}), motion: m, motions: list, words };
}

/** Takes a motion off the prop or a part: one kind, or every one. */
export function removeMotion(req: { item: string; part?: string; kind?: MotionKind; version: string }): { removed: number } {
  const { raw, prepared } = itemOf(req.item);
  const r = atHeight(readMotions(raw), prepared.size.height);
  const part = req.part ? partOf(prepared, req.part) : undefined;
  const had = part ? (r.parts[part.material] ?? []) : r.whole;
  const left = req.kind ? had.filter((m) => m.kind !== req.kind) : [];
  if (part) r.parts[part.material] = left;
  else r.whole = left;
  write(raw, r);
  const removed = had.length - left.length;
  if (removed) addHistory(req.item, `Motion taken off ${part?.name ?? "it"}${req.kind ? ` (${req.kind})` : ""}`, req.version);
  return { removed };
}

/** What moves on a Desk prop, a line each, in plain words: "blades spins ..."; the whole prop is "it". */
export function motionsWords(raw: string, prepared: PrepareResult | undefined = readPrepared(raw)): string[] {
  const r = readMotions(raw);
  const name = (m: string) => prepared?.parts?.find((p) => p.material === m)?.name ?? m;
  const line = (who: string, list: PropMotion[]) => `${who} ${list.map(motionWords).join(" and ")}`;
  return [...(r.whole.length ? [line("it", r.whole)] : []), ...Object.entries(r.parts).filter(([, l]) => l.length).map(([m, l]) => line(name(m), l))];
}

// ---- in REDcode's 3D view -----------------------------------------------------------------------------------------

/** A motion as REDcode's setModelMotions takes it (its docs/api.md, "Simple motions"): the file's axes, Y up, metres. */
export interface ViewMotion {
  kind: MotionKind;
  axis: Vec3;
  speed: number;
  amount?: number;
  pivot?: Vec3;
  reverse?: boolean;
}
export interface ViewMotions {
  whole?: ViewMotion[];
  parts?: Record<string, ViewMotion[]>;
}

/** What is being picked, not saved: a motion on a part, or on the whole prop without `material`. */
export interface MotionDraft {
  material?: string;
  motion?: PropMotion;
}

/** The game's axes in the file (Z up, its front +Y, to Y up, its front -Z): a turn, so what turns left still does. */
const inFile = ([x, y, z]: Vec3): Vec3 => [x, z, y === 0 ? 0 : -y];
const Along: Record<Axis, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

function viewMotion(s: Shape, motion: PropMotion): ViewMotion {
  const m = readMotion(motion);
  const turns = m.kind === "spin" || m.kind === "swing";
  return {
    kind: m.kind,
    axis: inFile(Along[m.axis]),
    speed: m.speed,
    ...(m.kind === "spin" ? {} : { amount: m.amount }),
    ...(turns ? { pivot: inFile(pivotPoint(s, motion.pivot ?? "middle")) } : {}),
    ...(m.reverse ? { reverse: true } : {}),
  };
}

/**
 * What moves on a Desk prop, for its model in REDcode's 3D view, or null when nothing does. With `look` (a weathered
 * look's folder name) its decals go along with the parts they lie on, as in the game. `draft` is a motion still being
 * picked, shown with the ones the thing has; with no motion, the thing at rest. A part the game can't move by itself stands still here too.
 */
export async function viewMotions(folder: string, opts: { look?: string; draft?: MotionDraft } = {}): Promise<ViewMotions | null> {
  const { name, raw, prepared } = itemOf(folder);
  const r = atHeight(readMotions(raw), prepared.size.height);
  if (opts.draft) {
    const { material, motion } = opts.draft;
    const list = motion ? withMotion(material ? (r.parts[material] ?? []) : r.whole, motion) : [];
    if (material) r.parts[material] = list;
    else r.whole = list;
  }
  if (!r.whole.length && !Object.values(r.parts).some((l) => l.length)) return null;
  const found = await shapes(prepared.glb);
  if (!found.size) return null;
  const whole = r.whole.map((m) => viewMotion(together([...found.values()]), m));
  const parts: Record<string, ViewMotion[]> = {};
  if (!tooMany(prepared)) {
    for (const [material, list] of Object.entries(r.parts)) {
      const s = found.get(material);
      if (s && list.length) parts[material] = list.map((m) => viewMotion(s, m));
    }
    // A look's preview draws each decal as a patch with a material of its own (weather.ts, drawPreview).
    const look = opts.look ? readWeather(raw).looks.find((l) => l.appearance === `${name}_${opts.look}`) : undefined;
    for (const d of look?.decals ?? []) if (parts[d.part]) parts[`${look!.appearance}_${d.id}`] = parts[d.part];
  }
  if (!whole.length && !Object.keys(parts).length) return null;
  return { ...(whole.length ? { whole } : {}), ...(Object.keys(parts).length ? { parts } : {}) };
}

// ---- into the game ------------------------------------------------------------------------------------------------

/** What addToProject.ts writes: the submeshes that stand still and those of each moving part, as chunk masks. */
export interface MotionPlan {
  whole: PlacedMotion[];
  /** The chunk mask of what no part's motion moves; undefined when every part moves by itself. */
  still?: string;
  /** The box round what stands still; undefined when nothing does. */
  solid?: Box;
  parts: { name: string; chunks: string; motions: PlacedMotion[] }[];
  /** What moves, in plain words. */
  words: string[];
}

const AllChunks = (1n << 64n) - 1n;

/**
 * The plan for a prop's entity. `chunks` is each submesh's part (its material), in the mesh's order, every level of
 * detail; a decal's submesh has the part it lies on, so it moves along. `notes` takes what the modder should know, also
 * when nothing can move and there is no plan.
 */
export async function planMotion(req: { raw: string; glb: string; height: number; name: string; chunks: string[]; partName: (material: string) => string; notes: string[] }): Promise<MotionPlan | undefined> {
  const r = atHeight(readMotions(req.raw), req.height);
  const found = await shapes(req.glb);
  const notes = req.notes;
  const put = (s: Shape, list: PropMotion[]): PlacedMotion[] => list.map((m) => ({ motion: m, at: pivotPoint(s, m.pivot ?? "middle") }));
  const whole = put(together([...found.values()]), r.whole);
  const words = whole.length ? [`it ${r.whole.map(motionWords).join(" and ")}`] : [];
  const parts: MotionPlan["parts"] = [];
  let still = AllChunks;
  const moving = new Set<string>();
  for (const [material, list] of Object.entries(r.parts)) {
    const shape = found.get(material);
    const at = req.chunks.flatMap((c, i) => (c === material ? [i] : []));
    if (!shape || !at.length) {
      notes.push(`${req.partName(material)} has a motion, but the model has no such part now, so nothing of it moves.`);
      continue;
    }
    if (req.chunks.length > MaxChunks) {
      notes.push(`${req.partName(material)} stands still: ${TooManyWords(req.chunks.length)}`);
      continue;
    }
    const mask = at.reduce((m, i) => m | (1n << BigInt(i)), 0n);
    still &= ~mask;
    moving.add(material);
    parts.push({ name: `${req.name}_moving_${parts.length + 1}`, chunks: mask.toString(), motions: put(shape, list) });
    words.push(`${req.partName(material)} ${list.map(motionWords).join(" and ")}`);
  }
  if (!whole.length && !parts.length) return undefined;
  const rest = [...found].filter(([m]) => !moving.has(m)).map(([, s]) => s);
  let solid: Box | undefined;
  if (rest.length && !whole.length) {
    const s = together(rest);
    // A flat side still needs some thickness to stop V, as boxOf's.
    solid = { center: s.lo.map((v, a) => (v + s.hi[a]) / 2) as Vec3, half: s.lo.map((v, a) => Math.max((s.hi[a] - v) / 2, 0.01)) as Vec3 };
  }
  const low = r.whole.find((m) => m.kind === "bob" && (m.axis ?? "Z") === "Z");
  if (low?.amount) notes.push(`It dips ${Math.round(low.amount * 100)} cm below where you place it, so place it that much higher.`);
  return { whole, ...(rest.length ? { still: still.toString() } : {}), ...(solid ? { solid } : {}), parts, words };
}
