// Decals on a part (plan.md, "FM in stages", FMb). The game's props carry their decals as submeshes of their own mesh,
// each a flat patch lifted 1.5 to 2 mm off the surface, wearing an .mi on one of the game's mesh_decal shaders, and
// shown per appearance: in the others the submesh wears chunk_invisible.mi (medium_dumpster_a.mesh, read 2026-12-06
// and 2026-12-08). EDGEfab makes the patch: the part's triangles inside the decal's box, cut to the box, lifted 2 mm,
// with UVs across the decal's picture. A decal belongs to a look, as weathering does; Add to Project puts each patch in
// the mesh as a submesh of the first level of detail (decals vanish at a distance, as the game's do).
//
// The decals offered are the game's own .mi files on a mesh_decal shader (about 100, read by name through REDbridge
// and kept in EDGEfab's data folder). The game's world decals (decal.remt and its kin, about 1,700) and a picture of
// the modder's need a mesh decal material made for them: EDGEmat's to write (EDGEmat #23), not EDGEfab's.

import * as fs from "node:fs";
import * as path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { dataDir } from "./config";
import { decode, encodePng, resize } from "./pixels";
import { quiet } from "./quiet";
import { drawLookPreview, history, itemOf, lookSlug, partOf, readShape, readWeather, weatherFile, type LookDecal, type Model, type WeatherLook } from "./weather";

export class DecalError extends Error {}

// ---- the game's decals ------------------------------------------------------------------------------

/** One of the game's mesh decals: an .mi that can go on a submesh as it is. */
export interface GameDecal {
  mi: string;
  /** Its file name, and the same in words with what it is from. */
  name: string;
  title: string;
  /** What it is from: the folder that says it (graffiti, brands, medium dumpster, ...). */
  group: string;
  /** picture: a plain picture; recolor: a picture colored by a gradient; bumps: dents and edges only (a normal map);
   *  parallax: a picture with depth; glow: a picture that glows. */
  kind: "picture" | "recolor" | "bumps" | "parallax" | "glow";
  /** The shader under it. */
  base: string;
  /** The texture its picture comes from, with its size, so the decal keeps the picture's shape. */
  texture?: string;
  mask?: string;
  width?: number;
  height?: number;
}

interface Catalog {
  version: number;
  made: string;
  decals: GameDecal[];
}

const CatalogVersion = 1;
export const decalCatalogFile = () => path.join(dataDir(), "decals.json");
const MeshDecal = /\\mesh_decal[a-z0-9_]*\.mt$/i;
/** The game's "off": a submesh that wears it isn't drawn. */
export const ChunkInvisible = "base\\environment\\decoration\\electronics\\devices\\universal_device_marker\\chunk_invisible.mi";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pathOf = (r: Json | undefined): string | undefined => r?.DepotPath?.$value;
const Folders = new Set(["textures", "texture", "mesh", "materials", "material", "decals", "decal", "common", "generic"]);

function groupOf(mi: string): string {
  const dirs = mi.split("\\").slice(0, -1);
  const own = [...dirs].reverse().find((d) => !Folders.has(d.toLowerCase()) && !/^(base|ep1|environment|decoration|surfaces|masks)$/i.test(d));
  const bumps = dirs.some((d) => /decal_normals/i.test(d));
  return `${(own ?? "decals").replace(/_/g, " ")}${bumps && own !== "decal_normals" ? " (bumps)" : ""}`;
}

function titleOf(name: string): string {
  return name.replace(/\.mi$/i, "").replace(/^(z_)?(mesh_)?decals?_/i, "").replace(/_/g, " ").trim() || name;
}

function kindOf(base: string, values: Map<string, string>): GameDecal["kind"] {
  if (!values.has("DiffuseTexture") && values.has("NormalTexture")) return "bumps";
  if (/parallax/i.test(base)) return "parallax";
  if (/emissive/i.test(base)) return "glow";
  if (/gradientmap/i.test(base)) return "recolor";
  return "picture";
}

/** The game's mesh decals: read once through REDbridge (about 10 seconds), then kept in EDGEfab's data folder. */
export async function gameDecals(call: BridgeCall, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<GameDecal[]> {
  const file = decalCatalogFile();
  if (!opts.rebuild) {
    try {
      const c = JSON.parse(fs.readFileSync(file, "utf8")) as Catalog;
      if (c.version === CatalogVersion && c.decals?.length) return c.decals;
    } catch {
      // not read yet
    }
  }
  opts.log?.("Reading the game's decals");
  const found = (await call("archive.search", { query: "decal", limit: 20000 })) as { items?: { name: string }[] };
  const mis = (found.items ?? []).map((i) => i.name).filter((n) => /\.mi$/i.test(n) && n.toLowerCase() !== ChunkInvisible);
  // Each .mi's shader, through any .mi it is made over, and the textures it and those set.
  const read = new Map<string, { base: string; values: Map<string, string> }>();
  async function resolve(mi: string, depth = 0): Promise<{ base: string; values: Map<string, string> }> {
    const known = read.get(mi.toLowerCase());
    if (known) return known;
    let base = "", values = new Map<string, string>();
    try {
      const j = JSON.parse(((await call("cr2w.toJson", { path: mi })) as { json: string }).json).Data.RootChunk as Json;
      base = pathOf(j.baseMaterial) ?? "";
      for (const v of (j.values ?? []) as Json[]) {
        const key = Object.keys(v).find((k) => k !== "$type");
        const tex = key ? pathOf(v[key]) : undefined;
        if (key && tex) values.set(key, tex);
      }
      if (/\.mi$/i.test(base) && depth < 4) {
        const under = await resolve(base, depth + 1);
        base = under.base;
        values = new Map([...under.values, ...values]);
      }
    } catch {
      // unreadable: left out
    }
    const r = { base, values };
    read.set(mi.toLowerCase(), r);
    return r;
  }
  const decals: GameDecal[] = [];
  for (const mi of mis) {
    const r = await resolve(mi);
    if (!MeshDecal.test(r.base)) continue;
    const name = mi.split("\\").pop()!.replace(/\.mi$/i, "");
    const texture = r.values.get("DiffuseTexture") ?? r.values.get("NormalTexture") ?? r.values.get("MaskTexture");
    decals.push({ mi, name, title: titleOf(name), group: groupOf(mi), kind: kindOf(r.base, r.values), base: r.base, texture, mask: r.values.get("MaskTexture") });
  }
  // Each picture's size, read from its texture's header (not its pixels).
  for (const d of decals) {
    if (!d.texture) continue;
    try {
      const doc = (await call("cr2w.open", { path: d.texture })) as { doc: string };
      try {
        const nodes = (await call("cr2w.getNodes", { doc: doc.doc, paths: ["width", "height"] })) as { value?: unknown }[];
        const w = Number(nodes[0]?.value), h = Number(nodes[1]?.value);
        if (w > 0 && h > 0) Object.assign(d, { width: w, height: h });
      } finally {
        await call("cr2w.close", { doc: doc.doc }).catch(() => undefined);
      }
    } catch {
      // its shape stays square
    }
  }
  decals.sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ version: CatalogVersion, made: new Date().toISOString(), decals } satisfies Catalog, null, 1));
  return decals;
}

/** A decal by its .mi path, its file name, or words in its title or group. */
export function findDecal(decals: GameDecal[], words: string): GameDecal {
  const k = words.trim().toLowerCase();
  const exact = decals.find((d) => d.mi.toLowerCase() === k || d.name.toLowerCase() === k || d.title.toLowerCase() === k);
  if (exact) return exact;
  const all = k.split(/\s+/);
  const some = decals.filter((d) => all.every((w) => `${d.title} ${d.group} ${d.name}`.toLowerCase().includes(w)));
  if (some.length === 1) return some[0];
  if (some.length) throw new DecalError(`${some.length} decals match "${words}": ${some.slice(0, 8).map((d) => `${d.title} (${d.group})`).join(", ")}${some.length > 8 ? ", ..." : ""}. Say which.`);
  throw new DecalError(`No game decal matches "${words}". fab_decal with action 'list' shows them.`);
}

// ---- placing one ------------------------------------------------------------------------------------

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};

/** The sides a decal is put on from, in a prepared model's axes (Y up, its front facing -Z). Left and right as you
 *  face its front. up: the way a picture's top points on that side. */
export const DecalSides: { id: string; label: string; dir: V3; up: V3 }[] = [
  { id: "front", label: "Front", dir: [0, 0, -1], up: [0, 1, 0] },
  { id: "back", label: "Back", dir: [0, 0, 1], up: [0, 1, 0] },
  { id: "left", label: "Left side (as you face its front)", dir: [1, 0, 0], up: [0, 1, 0] },
  { id: "right", label: "Right side (as you face its front)", dir: [-1, 0, 0], up: [0, 1, 0] },
  { id: "top", label: "Top", dir: [0, 1, 0], up: [0, 0, 1] },
];

export function decalSide(idOrLabel = "front"): (typeof DecalSides)[number] {
  const k = idOrLabel.trim().toLowerCase();
  const s = DecalSides.find((x) => x.id === k || x.label.toLowerCase() === k || x.label.toLowerCase().startsWith(k));
  if (!s) throw new DecalError(`No side called ${idOrLabel}: ${DecalSides.map((x) => x.id).join(", ")}.`);
  return s;
}

/** A clipped corner: its place and the surface's smooth normal there. */
interface Corner {
  p: V3;
  n: V3;
}

/** Cuts a polygon to the side of a plane where dot(p - o, axis) * sign <= limit. */
function clip(poly: Corner[], local: (p: V3) => number, limit: number): Corner[] {
  const out: Corner[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = local(a.p) - limit, db = local(b.p) - limit;
    if (da <= 0) out.push(a);
    if ((da <= 0) !== (db <= 0)) {
      const t = da / (da - db);
      out.push({ p: add(a.p, add(b.p, a.p, -1), t), n: unit(add(a.n, add(b.n, a.n, -1), t)) });
    }
  }
  return out;
}

export interface Patch {
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  tangents: Float32Array<ArrayBuffer>;
  uvs: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  /** Where it sits: the point hit and the decal's facing. */
  center: V3;
  normal: V3;
  /** Another part's triangle in front of that spot, seen from the side placed from, and how far in front (metres). */
  hidden?: { tri: number; by: number };
  /** How far the spot is set back from the part's own frontmost point on that side, in metres (a recess). */
  setBack: number;
  /** The deepest seam or groove laid flat under the decal, in metres; absent when it follows the surface throughout. */
  bridged?: number;
  /** The part's own surface in front of the spot over some of the decal (a shelf's lip): how far in front, in metres,
   *  and the share of the decal behind it. That piece is left out; seen from that side it is hidden. */
  ahead?: { by: number; share: number };
}

/**
 * The patch: the part's triangles facing the decal within its box (width × height across, a few centimetres deep),
 * cut to the box, lifted along the decal's facing, with UVs across the picture (its top along `up`).
 */
export function makePatch(m: Model, opts: { side: (typeof DecalSides)[number]; at: [number, number]; width: number; height: number; turn: number; lift: number }): Patch {
  const { side } = opts;
  const P = (i: number): V3 => [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]];
  const T = m.tris.length / 3;
  const partTris: number[] = [];
  for (let t = 0; t < T; t++) if (m.inPart[t]) partTris.push(t);
  if (!partTris.length) throw new DecalError("That part has no surface to put a decal on.");

  // The spot: across the part as seen from that side, left to right and bottom to top.
  const right = cross(side.up, side.dir);
  let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity, d1 = -Infinity;
  for (const t of partTris) for (let k = 0; k < 3; k++) {
    const p = P(m.tris[t * 3 + k]);
    r0 = Math.min(r0, dot(p, right)); r1 = Math.max(r1, dot(p, right));
    u0 = Math.min(u0, dot(p, side.up)); u1 = Math.max(u1, dot(p, side.up));
    d1 = Math.max(d1, dot(p, side.dir));
  }
  const across = r0 + opts.at[0] * (r1 - r0), upAt = u0 + opts.at[1] * (u1 - u0);
  const origin = add(add(scale(right, across), side.up, upAt), side.dir, d1 + 1);
  const ray = scale(side.dir, -1);

  // How far along the ray it meets a triangle, or Infinity.
  const meet = (t: number): number => {
    const a = P(m.tris[t * 3]), b = P(m.tris[t * 3 + 1]), c = P(m.tris[t * 3 + 2]);
    const e1 = add(b, a, -1), e2 = add(c, a, -1);
    const h = cross(ray, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return Infinity;
    const f = 1 / det, s = add(origin, a, -1), u = f * dot(s, h);
    if (u < 0 || u > 1) return Infinity;
    const q = cross(s, e1), v = f * dot(ray, q);
    if (v < 0 || u + v > 1) return Infinity;
    const d = f * dot(e2, q);
    return d > 1e-6 ? d : Infinity;
  };
  // The first of the part's triangles the ray meets.
  let best = Infinity, hitTri = -1;
  for (const t of partTris) {
    const d = meet(t);
    if (d < best) { best = d; hitTri = t; }
  }
  if (hitTri < 0) {
    // What is there instead, for the message: the first of the model's triangles the ray meets.
    let other = -1, near = Infinity;
    for (let t = 0; t < T; t++) {
      const d = meet(t);
      if (d < near) { near = d; other = t; }
    }
    throw Object.assign(new DecalError("The part isn't there from that side at that spot: try another spot or side."), { hitTri: other });
  }
  const center = add(origin, ray, best);
  // Another part in front of it, more than 1 cm: the decal would sit behind that part (a recess behind glass, shelves).
  let hidden: Patch["hidden"];
  for (let t = 0; t < T; t++) {
    if (m.inPart[t]) continue;
    const d = meet(t);
    if (d < best - 0.01 && (!hidden || best - d > hidden.by)) hidden = { tri: t, by: best - d };
  }

  // The surface's normal at a triangle's corner: its neighbours' faces there, area-weighted, those within 30° of its
  // own only, so a hard edge stays hard (a box's faces flat) and a dense, noisy surface comes out smooth.
  const around = new Map<number, number[]>();
  for (const t of partTris) for (let k = 0; k < 3; k++) {
    const i = m.tris[t * 3 + k];
    const list = around.get(i);
    if (list) list.push(t);
    else around.set(i, [t]);
  }
  const areaN = (t: number): V3 => {
    const a = P(m.tris[t * 3]), b = P(m.tris[t * 3 + 1]), c = P(m.tris[t * 3 + 2]);
    return cross(add(b, a, -1), add(c, a, -1)); // twice the area, along the face normal
  };
  const Smooth = Math.cos((30 * Math.PI) / 180);
  const N = (t: number, i: number): V3 => {
    const own: V3 = [m.fn[t * 3], m.fn[t * 3 + 1], m.fn[t * 3 + 2]];
    let s: V3 = [0, 0, 0];
    for (const o of around.get(i) ?? [t]) if (dot([m.fn[o * 3], m.fn[o * 3 + 1], m.fn[o * 3 + 2]], own) >= Smooth) s = add(s, areaN(o));
    return dot(s, s) > 0 ? unit(s) : own;
  };

  // The decal's facing: the part's surface around the spot (area-weighted), turned towards the side it came from.
  const reach = Math.max(opts.width, opts.height) / 2;
  let facing: V3 = [0, 0, 0];
  const fnOf = (t: number): V3 => [m.fn[t * 3], m.fn[t * 3 + 1], m.fn[t * 3 + 2]];
  const hitN = fnOf(hitTri);
  const toward = dot(hitN, side.dir) < 0 ? -1 : 1;
  for (const t of partTris) {
    const a = P(m.tris[t * 3]), b = P(m.tris[t * 3 + 1]), c = P(m.tris[t * 3 + 2]);
    const cen: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (Math.hypot(...add(cen, center, -1)) > reach) continue;
    const f = scale(fnOf(t), toward);
    if (dot(f, scale(hitN, toward)) < 0.3) continue;
    facing = add(facing, cross(add(b, a, -1), add(c, a, -1)), toward);
  }
  const n = dot(facing, facing) > 0 ? unit(facing) : unit(scale(hitN, toward));

  // Its frame: the picture's top along the side's up, laid on the surface, then turned.
  let up0 = unit(add(side.up, n, -dot(side.up, n)));
  if (dot(up0, up0) === 0) up0 = unit(add(right, n, -dot(right, n)));
  const th = (opts.turn * Math.PI) / 180;
  const up = unit(add(scale(up0, Math.cos(th)), cross(n, up0), Math.sin(th)));
  const rt = cross(up, n);
  const hw = opts.width / 2, hh = opts.height / 2;
  const depth = Math.min(0.15, Math.max(0.02, 0.25 * Math.max(opts.width, opts.height)));
  const lx = (p: V3) => dot(add(p, center, -1), rt);
  const ly = (p: V3) => dot(add(p, center, -1), up);
  const lz = (p: V3) => dot(add(p, center, -1), n);

  // How far in front of the spot the part's own surface may come and still be the surface the decal is on: beyond it is
  // something in front (a shelf's lip across the vending machine's back wall, 2026-12-11). A piece of the decal
  // there floated on the lip with a gap under it, so it is left out, and the decal is said to be partly hidden.
  const bridge = Math.min(0.02, Math.max(0.005, 0.1 * Math.max(opts.width, opts.height)));
  const aheadLimit = Math.max(bridge, 0.01);
  let aheadArea = 0, aheadBy = 0;
  // The part's triangles under the decal, cut to its box: those facing it, and the steep ones (a groove's walls), kept
  // aside in case a seam is bridged.
  const cut: { poly: Corner[]; facing: number }[] = [];
  for (const t of partTris) {
    const facingDot = dot(scale(fnOf(t), toward), n);
    if (facingDot < -0.2) continue;
    const ids = [m.tris[t * 3], m.tris[t * 3 + 1], m.tris[t * 3 + 2]];
    let poly: Corner[] = ids.map((i) => ({ p: P(i), n: scale(N(t, i), toward) }));
    const zs = poly.map((c) => lz(c.p));
    // In front of the spot, past the decal's depth (a shelf, the cans before the vending machine's back wall): only
    // counted, for the word on what hides it.
    const inFront = Math.min(...zs) > aheadLimit && Math.min(...zs) < 1;
    if (!inFront && (Math.max(...zs) < -depth || Math.min(...zs) > depth)) continue;
    const xs = poly.map((c) => lx(c.p)), ys = poly.map((c) => ly(c.p));
    if (Math.min(...xs) > hw || Math.max(...xs) < -hw || Math.min(...ys) > hh || Math.max(...ys) < -hh) continue;
    poly = clip(poly, lx, hw);
    poly = clip(poly, (p) => -lx(p), hw);
    poly = clip(poly, ly, hh);
    poly = clip(poly, (p) => -ly(p), hh);
    if (poly.length < 3) continue;
    const ahead = Math.max(...poly.map((c) => lz(c.p)));
    if (ahead > aheadLimit) {
      if (facingDot >= 0.2) {
        let a = 0;
        for (let k = 1; k + 1 < poly.length; k++) a += Math.abs(dot(cross(add(poly[k].p, poly[0].p, -1), add(poly[k + 1].p, poly[0].p, -1)), n)) / 2;
        aheadArea += a;
        aheadBy = Math.max(aheadBy, ahead);
      }
      continue;
    }
    cut.push({ poly, facing: facingDot });
  }

  // A seam or groove under a decal on a flat surface (panels meeting, the vending machine's back, 2026-12-11): the
  // groove's walls don't face the decal and were left out, so the picture was cut along the seam. When most of the
  // decal's area is one flat surface, corners up to `bridge` below it are raised to it, walls included, as a sticker
  // lies over a seam; a bump keeps its shape (a screw head doesn't lift the whole sticker). A curved surface (a car's
  // body, a barrel) has no such plane and keeps its shape; a deep recess or a tall rib stays as it is.
  const flatArea = (poly: Corner[]) => {
    let a = 0;
    for (let k = 1; k + 1 < poly.length; k++) a += dot(cross(add(poly[k].p, poly[0].p, -1), add(poly[k + 1].p, poly[0].p, -1)), n) / 2;
    return Math.abs(a);
  };
  const Flat = Math.cos((10 * Math.PI) / 180);
  const levels = cut.filter((c) => c.facing >= Flat).map((c) => ({ z: c.poly.reduce((s, x) => s + lz(x.p), 0) / c.poly.length, a: flatArea(c.poly) })).sort((a, b) => a.z - b.z);
  const facingArea = cut.filter((c) => c.facing >= 0.2).reduce((s, c) => s + flatArea(c.poly), 0);
  let level = 0;
  {
    const half = levels.reduce((s, l) => s + l.a, 0) / 2;
    let run = 0;
    for (const l of levels) if ((run += l.a) >= half) { level = l.z; break; }
  }
  // Within 1.5 mm of one level: a drum 30 cm across has only 40% of a 15 cm decal there, flat panels nearly all of it.
  const onLevel = levels.filter((l) => Math.abs(l.z - level) <= 0.0015).reduce((s, l) => s + l.a, 0);
  const flat = facingArea > 0 && onLevel / facingArea >= 0.6;
  const within = (poly: Corner[]) => poly.every((c) => Math.abs(lz(c.p) - level) <= bridge);
  let bridged = 0;

  const pos: number[] = [], nrm: number[] = [], tan: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const { poly: original, facing: facingDot } of cut) {
    const lay = flat && within(original);
    if (!lay && facingDot < 0.2) continue;
    const raised = (c: Corner) => Math.max(0, level - lz(c.p));
    const poly = lay ? original.map((c) => (raised(c) > 0 ? { p: add(c.p, n, raised(c)), n } : c)) : original;
    // A wall laid flat is a sliver, or folds back over the decal: those add nothing.
    const wound = dot(cross(add(poly[1].p, poly[0].p, -1), add(poly[2].p, poly[0].p, -1)), n) >= 0;
    if (lay && (flatArea(poly) < 1e-9 || (facingDot < 0.2 && !wound))) continue;
    if (lay) for (const c of original) bridged = Math.max(bridged, raised(c));
    const base = pos.length / 3;
    poly.forEach((c, k) => {
      const p = add(c.p, n, opts.lift);
      pos.push(...p);
      nrm.push(...c.n);
      // glTF's tangent: the picture's left to right on the surface; w 1, so cross(normal, tangent) is its top.
      const tg = unit(add(rt, c.n, -dot(rt, c.n)));
      tan.push(...tg, 1);
      uv.push(lx(original[k].p) / opts.width + 0.5, 0.5 - ly(original[k].p) / opts.height);
    });
    // The cut polygon is convex: a fan, wound as the triangle was (facing the decal).
    for (let k = 1; k + 1 < poly.length; k++) idx.push(base, wound ? base + k : base + k + 1, wound ? base + k + 1 : base + k);
  }
  if (!idx.length) throw new DecalError("Nothing of the part faces that way under the decal: try another spot or side.");
  if (idx.length / 3 > 20000) throw new DecalError("The decal covers too much of a detailed part: make it smaller.");
  return {
    positions: Float32Array.from(pos), normals: Float32Array.from(nrm), tangents: Float32Array.from(tan), uvs: Float32Array.from(uv), indices: Uint32Array.from(idx),
    center, normal: n, ...(hidden ? { hidden } : {}),
    // The ray starts 1 m out from the part's frontmost point on that side.
    setBack: Math.max(0, best - 1),
    // Only a step a sticker would show is worth a word: under 1 mm is the surface's own noise.
    ...(bridged >= 0.001 ? { bridged } : {}),
    // Over 5% of the decal behind the part's own surface: worth a word.
    ...(aheadArea / (opts.width * opts.height) > 0.05 ? { ahead: { by: aheadBy, share: Math.min(1, aheadArea / (opts.width * opts.height)) } } : {}),
  };
}

/** A patch as a GLB of one mesh, one primitive, its material named `material`. */
export async function writePatch(patch: Patch, file: string, material: string): Promise<void> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(patch.positions).setBuffer(buffer))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(patch.normals).setBuffer(buffer))
    .setAttribute("TANGENT", doc.createAccessor().setType("VEC4").setArray(patch.tangents).setBuffer(buffer))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(patch.uvs).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(patch.indices).setBuffer(buffer))
    .setMaterial(doc.createMaterial(material));
  doc.createScene().addChild(doc.createNode(material).setMesh(doc.createMesh(material).addPrimitive(prim)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await new NodeIO().setLogger(quiet).write(file, doc);
}

export interface DecalRequest {
  /** The Desk item's folder. */
  item: string;
  /** The part, by its name or its material. */
  part: string;
  /** The game decal: its .mi path, file name, or words in its name (gameDecals lists them). */
  decal: string;
  /** front (default), back, left, right or top; left and right as you face its front. */
  side?: string;
  /** Across that side of the part, 0 to 1: left to right, bottom to top. The middle by default. */
  at?: [number, number];
  /** Its width in metres (0.3 by default); its height follows the picture's shape unless given. */
  width?: number;
  height?: number;
  /** Turned this many degrees on the surface, anticlockwise as you look at it. */
  turn?: number;
  /** The look it goes in ("weathered" by default); the original look never shows it. */
  look?: string;
  call: BridgeCall;
  version?: string;
}

export interface DecalResult {
  look: WeatherLook;
  decal: LookDecal;
  triangles: number;
  /** When another part sits in front of the spot, seen from the side placed from: that part and how far in front, in
   *  metres. The decal is placed all the same (a recess behind glass may be meant), and a note says so. */
  hidden?: { part: string; by: number };
  /** How far the spot is set back from the part's frontmost point on that side, in metres: over 5 cm, a note says it
   *  sits in a recess, where it may be in shadow in the game. */
  setBack: number;
  /** The deepest seam or groove the decal lies flat over, in metres, as a sticker over a join; absent when none. */
  bridged?: number;
  /** Part of the decal behind the part's own surface in front of the spot (a shelf's lip): how far in front, in
   *  metres, and the share behind it (0 to 1). That piece is left out, and a note says so. */
  ahead?: { by: number; share: number };
  notes: string[];
}

/** Puts a game decal on a part, in a look: its patch, a picture for the preview, and the look's preview again. */
export async function placeDecal(req: DecalRequest): Promise<DecalResult> {
  const { name, raw, prepared } = itemOf(req.item);
  const part = partOf(prepared, req.part);
  const decals = await gameDecals(req.call);
  const decal = findDecal(decals, req.decal);
  const side = decalSide(req.side);
  const at: [number, number] = [Math.min(1, Math.max(0, req.at?.[0] ?? 0.5)), Math.min(1, Math.max(0, req.at?.[1] ?? 0.5))];
  const width = req.width ?? 0.3;
  if (!(width > 0.01 && width <= 10)) throw new DecalError("A decal is between 1 cm and 10 m wide.");
  const height = req.height ?? (decal.width && decal.height ? (width * decal.height) / decal.width : width);
  const turn = req.turn ?? 0;
  const notes: string[] = [];

  const model = await readShape(prepared.glb, part.material, false);
  const patch = makePatch(model, { side, at, width, height, turn, lift: 0.002 });
  // What sits in front: every read lists the whole model's triangles in the same order, so the part whose read flags
  // that triangle is the one.
  let hidden: DecalResult["hidden"];
  if (patch.hidden) {
    const materials = prepared.parts?.length ? prepared.parts.map((p) => partOf(prepared, p.name)) : prepared.materials.map((mat) => ({ name: mat, material: mat }));
    let by = "another part";
    for (const other of materials) {
      if (other.material === part.material) continue;
      if ((await readShape(prepared.glb, other.material, false)).inPart[patch.hidden.tri]) {
        by = other.name;
        break;
      }
    }
    hidden = { part: by, by: round(patch.hidden.by) };
    notes.push(
      `Seen from the ${side.id}, ${by} sits ${Math.round(patch.hidden.by * 100)} cm in front of that spot: ${part.name} is set back there, so the decal may be hidden behind ${by}. Try another spot, or put it on ${by}.`,
    );
  } else if (patch.setBack > 0.05)
    notes.push(`That spot is ${Math.round(patch.setBack * 100)} cm back from the ${side.id} of ${part.name}, in a recess: in the game it may sit in shadow. Try another spot, or make it bigger.`);

  const look = lookSlug(req.look ?? "weathered");
  const appearance = `${name}_${look}`;
  const record = readWeather(raw);
  let entry = record.looks.find((l) => l.appearance === appearance);
  if (!entry) {
    entry = { appearance, parts: {}, made: new Date().toISOString() };
    record.looks.push(entry);
  }
  const taken = new Set((entry.decals ?? []).map((d) => d.id));
  let k = 1;
  while (taken.has(`decal_${k}`)) k++;
  const id = `decal_${k}`;
  const folder = path.join(raw, "weathering", look);
  const patchFile = `decals/${id}.glb`;
  await writePatch(patch, path.join(folder, patchFile), id);

  const picture = (await decalPicture(req.call, decal, path.join(folder, "decals", `${id}.png`), notes)) ? `decals/${id}.png` : undefined;

  const placed: LookDecal = { id, mi: decal.mi, title: decal.title, part: part.material, side: side.id, at, width: round(width), height: round(height), turn, patch: patchFile, ...(picture ? { picture } : {}) };
  entry.decals = [...(entry.decals ?? []), placed];
  entry.made = new Date().toISOString();
  await drawLookPreview(prepared, raw, entry);
  fs.mkdirSync(path.dirname(weatherFile(raw)), { recursive: true });
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
  history(req.item, `put the decal ${decal.title} on ${part.name} (${side.id}) in the look ${look}`, req.version);
  notes.push("Add to Project carries it into the game: a patch on the part, shown in this look only.");
  if (patch.bridged) notes.push(`It lies flat over a seam or groove there, up to ${Math.max(1, Math.round(patch.bridged * 1000))} mm deep, as a sticker would.`);
  const ahead = patch.ahead ? { by: round(patch.ahead.by), share: Math.round(patch.ahead.share * 100) / 100 } : undefined;
  if (ahead)
    notes.push(`About ${Math.round(ahead.share * 100)}% of it is hidden from the ${side.id} behind something of ${part.name}'s own, up to ${Math.max(1, Math.round(ahead.by * 100))} cm in front of that spot (a shelf, its lip, or what stands in front). Try a spot higher or lower, or make it smaller.`);
  return { look: entry, decal: placed, triangles: patch.indices.length / 3, ...(hidden ? { hidden } : {}), setBack: round(patch.setBack), ...(patch.bridged ? { bridged: round(patch.bridged) } : {}), ...(ahead ? { ahead } : {}), notes };
}

const round = (x: number) => Math.round(x * 1000) / 1000;

/**
 * A picture of a game decal for a preview, written to `png`: its own picture, its mask as its see-through, at most
 * 512 across. False when it has none to show (dents only) or it couldn't be read; notes say so in plain words.
 */
export async function decalPicture(call: BridgeCall, decal: GameDecal, png: string, notes: string[]): Promise<boolean> {
  let made = false;
  if (decal.texture && decal.kind !== "bumps") {
    try {
      fs.mkdirSync(path.dirname(png), { recursive: true });
      await call("texture.toPng", { path: decal.texture, outFile: png });
      let pic = decode(fs.readFileSync(png), "image/png");
      if (decal.mask) {
        const maskPng = png.replace(/\.png$/i, "_mask.png");
        await call("texture.toPng", { path: decal.mask, outFile: maskPng });
        const mask = resize(decode(fs.readFileSync(maskPng), "image/png"), pic.width, pic.height);
        for (let i = 0; i < pic.width * pic.height; i++) pic.data[i * 4 + 3] = Math.round((pic.data[i * 4 + 3] * mask.data[i * 4]) / 255);
        fs.rmSync(maskPng, { force: true });
      }
      if (pic.width > 512) pic = resize(pic, 512, Math.max(1, Math.round((512 * pic.height) / pic.width)));
      fs.writeFileSync(png, encodePng(pic));
      made = true;
    } catch {
      notes.push("Its picture couldn't be read for the preview, so the preview shows it as a flat patch.");
    }
  }
  if (decal.kind === "recolor") notes.push(`${decal.title} is colored in the game by its gradient: the preview shows its picture uncolored.`);
  if (decal.kind === "bumps") notes.push(`${decal.title} is dents and edges only: the preview shows where it goes, the game shows its bumps.`);
  return made;
}

/**
 * The prepared model with decal patches added, for the import: each patch a mesh of its own, named as the prepared
 * model's submeshes are (submesh_NN_LOD_1, after the last), so WolvenKit's import puts it in the first level of
 * detail only; a patch with a mesh per level (LOD_1, LOD_2, ...; a part's drawing) goes in each. Its material is its
 * entry's name in the game mesh. Answers the added submeshes' materials, in order.
 */
export async function glbWithDecals(src: string, out: string, patches: { file: string; material: string }[]): Promise<string[]> {
  const added: string[] = [];
  const io = new NodeIO().setLogger(quiet);
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new DecalError("The prepared model has no scene.");
  const buffer = root.listBuffers()[0] ?? doc.createBuffer();
  let next = 0;
  for (const n of root.listNodes()) {
    const m = /^submesh_(\d+)_LOD_/i.exec(n.getMesh()?.getName() ?? n.getName());
    if (m) next = Math.max(next, Number(m[1]) + 1);
  }
  for (const p of patches) {
    const meshes = (await io.read(p.file)).getRoot().listMeshes().filter((m) => m.listPrimitives().length);
    if (!meshes.length) throw new DecalError(`A decal's patch is empty: ${p.file}`);
    const material = doc.createMaterial(p.material);
    for (const mesh of meshes) {
      const srcPrim = mesh.listPrimitives()[0];
      const prim = doc.createPrimitive();
      for (const sem of srcPrim.listSemantics()) {
        const a = srcPrim.getAttribute(sem)!;
        prim.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(a.getArray()!.slice()).setBuffer(buffer));
      }
      prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(srcPrim.getIndices()!.getArray()!.slice()).setBuffer(buffer));
      prim.setMaterial(material);
      const nodeName = `submesh_${String(next++).padStart(2, "0")}_LOD_${/^LOD_(\d+)$/.exec(mesh.getName())?.[1] ?? 1}`;
      scene.addChild(doc.createNode(nodeName).setMesh(doc.createMesh(nodeName).addPrimitive(prim)));
      added.push(p.material);
    }
  }
  await io.write(out, doc);
  return added;
}

/** Takes a decal off a look; a look left with nothing in it goes. */
export async function removeDecal(item: string, look: string, id: string, version?: string): Promise<{ look?: WeatherLook }> {
  const { name, raw, prepared } = itemOf(item);
  const appearance = look.startsWith(`${name}_`) ? look : `${name}_${lookSlug(look)}`;
  const record = readWeather(raw);
  const entry = record.looks.find((l) => l.appearance === appearance);
  const decal = entry?.decals?.find((d) => d.id === id);
  if (!entry || !decal) throw new DecalError(`${name} has no decal ${id} in the look ${look}.`);
  const folder = path.join(raw, "weathering", appearance.slice(name.length + 1));
  for (const f of [decal.patch, decal.picture]) if (f) fs.rmSync(path.join(folder, f), { force: true });
  entry.decals = entry.decals!.filter((d) => d !== decal);
  let kept: WeatherLook | undefined = entry;
  if (!Object.keys(entry.parts).length && !entry.decals.length) {
    record.looks = record.looks.filter((l) => l !== entry);
    fs.rmSync(folder, { recursive: true, force: true });
    kept = undefined;
  } else await drawLookPreview(prepared, raw, entry);
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
  history(item, `took the decal ${decal.title} off the look ${appearance.slice(name.length + 1)}`, version);
  return { look: kept };
}
