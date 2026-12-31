// FSa, a kit read (plan.md, "Buildings"; the owner's yes, 2026-12-30). The game's buildings are put together from
// kits: about 27 styles, each 10 to 165 meshes named after it (`wat_kab_building_f_wall_w300_h400_aa`). This reads one
// style into an index: each piece's kind, storey, size, looks and how the city uses it.
//
// Read on game 2.51 (docs/testing.md, "FSa: checks"), and the same in nearly every style:
//   - a straight piece's pivot is its bottom corner at one end; it runs along -X by its width, 1 to 12 m on a 3 m grid;
//   - its outside faces +Y, its thickness (0.2 to 0.6 m) outside the pivot's line, so that line is the building's outline;
//   - a storey is 4 m, two in one piece 8 m; a ground floor's piece goes 0.2 to 1 m below its pivot, into the pavement;
//   - an outer corner is an L with both walls' outsides out, or a thin post that fills the gap at the pivot's end;
//   - a window's glass is a mesh of its own, 1.1 m up in Kabuki F, or in the window's `_merged` twin.
// Where the glass goes, and what is used at all, comes from the city itself: each style names a few places it stands
// (KitPlaces), and the sectors there are read. Nothing of the game's is kept in this repo: the index is made on the
// modder's PC, in EDGEfab's data folder, and read again after a game update. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { dataDir, slug } from "./config";
import { gameMeshes } from "./gameAssets";
import { drawPlaced, type PlacedThing } from "./placed";

export class KitError extends Error {}

type Vec3 = [number, number, number];

export interface KitStyle {
  /** The style's name in the game's files, which its meshes start with. */
  id: string;
  /** What EDGEfab calls it. */
  title: string;
  /** What it looks like, in a few words. */
  words: string;
  /** Looks whose name in the game isn't what they look like: their paint, read from their layers. */
  paint?: Record<string, string>;
  /** Places it stands in the city: the middle of a 120 m square. */
  places: [number, number][];
}

export type PieceKind =
  | "wall" | "window" | "door" | "shopfront" | "glass" | "balcony" | "pillar" | "band" | "roof" | "roof edge" | "floor" | "ceiling" | "stairs" | "railing" | "base" | "support" | "other";

export const PieceKinds: PieceKind[] = ["wall", "window", "door", "shopfront", "balcony", "pillar", "band", "roof edge", "roof", "floor", "ceiling", "stairs", "railing", "base", "support", "glass", "other"];

export interface PieceWith {
  mesh: string;
  /** From the piece's pivot, in its own directions, metres. */
  at: Vec3;
  /** Degrees about up, from the piece's. */
  turn: number;
  /** The share of the piece's copies that have it, 0 to 1. */
  share: number;
}

export interface KitPiece {
  mesh: string;
  /** Its name after the style's. */
  name: string;
  kind: PieceKind;
  /** A corner's piece: the building's outer corner, or an inner one. */
  corner?: "outer" | "inner";
  /** A corner's or a slanted piece's angle, when it isn't square. */
  angle?: number;
  storey: "ground" | "upper" | "top" | "any";
  /** Metres: along the wall, up, and out from it. */
  width: number;
  height: number;
  depth: number;
  box: { min: Vec3; max: Vec3 };
  /** The mesh's appearances. */
  looks: string[];
  solid: boolean;
  /** Broken or ruined: only when asked for. */
  broken?: true;
  /** A window with its glass in it (`_merged`). */
  whole?: true;
  /** Its copies in the style's places, and how many in each look. */
  used: number;
  usedLooks: Record<string, number>;
  /** What the city puts in it: a window's glass. */
  with?: PieceWith[];
}

export interface Kit {
  version: number;
  id: string;
  title: string;
  words: string;
  /** The game's files when it was read: an update changes them. */
  files?: number;
  /** Metres. */
  storey: number;
  /** The looks its pieces share, the most pieces first. */
  looks: { name: string; pieces: number; used: number }[];
  pieces: KitPiece[];
  /** Meshes of its name left out, and why: far stand-ins, merged blocks. */
  leftOut: number;
}

/** Raised when the same files would sort differently: 2, a wall with a window in it is a window, not its glass. */
const KitVersion = 2;

/** The styles EDGEfab knows: where each stands was found by reading every sector of the city once (2026-12-30). */
export const KitStyles: KitStyle[] = [
  { id: "wat_kab_building_a", title: "Kabuki A", words: "worn concrete with peeling teal paint, long bands of glass, glazed balconies", places: [[-1080, 1500], [-540, 720], [-600, 840], [-780, -180]] },
  { id: "wat_kab_building_c", title: "Kabuki C", words: "plain grey concrete, slanted corners, teal shutters and sun blinds", paint: { pink: "a deep red" }, places: [[-780, 1020], [-600, 840], [-1380, 1380]] },
  { id: "wat_kab_building_d", title: "Kabuki D", words: "plain beige concrete, long open balconies, round corners, rusty ledges", places: [[-1140, 1740], [-480, 660], [-1140, 1560], [-480, 540]] },
  { id: "wat_kab_building_e", title: "Kabuki E", words: "green painted metal, round and barred windows, rounded bays, red columns", paint: { pink: "a deep red" }, places: [[-1080, 1560], [-420, 300], [-480, 660], [-1620, 1500]] },
  { id: "wat_kab_building_f", title: "Kabuki F", words: "teal plaster with louvred windows, a cream ground floor, awnings, curved tile roofs", paint: { pink: "a deep red" }, places: [[-480, 1320], [-540, 720], [-1200, 1980], [-600, 840]] },
  { id: "wat_lch_building_c", title: "Little China C", words: "smooth grey concrete, ribbon windows, round corners, slanted walls", paint: { pink: "a dusty red" }, places: [[-720, 1020], [-1440, 1140], [-1500, 1140], [-1080, -600]] },
  { id: "wat_lch_building_d", title: "Little China D", words: "a glass front in thin dusty red frames, round corners, arched and slanted panes", places: [[-1680, 1500], [-1860, -1860], [-1500, -1980], [-1380, 1020]] },
  { id: "wat_lch_building_e", title: "Little China E", words: "dark old apartment block, sash windows in rows, ribbed walls, heavy ledges", places: [[-1680, -660], [-1140, 1860], [-720, 960]] },
  { id: "wat_nhr_building_b", title: "Northside B", words: "pale green-grey concrete, barred factory windows, simple ledges", places: [[-960, 1860], [-1620, -1140]] },
  { id: "wat_nhr_building_c", title: "Northside C", words: "old brick and stained plaster, teal shutters, carved ledges, a grand doorway", places: [[-1500, -1080], [-1140, 2460], [-60, -1740]] },
  { id: "wat_awt_building_a", title: "Arasaka Waterfront A", words: "black panels with copper awnings and trims, few windows", places: [[-1320, 660], [-180, 60], [-540, 1260], [-180, -540]] },
  { id: "wat_awt_building_b", title: "Arasaka Waterfront B", words: "dark green panels, pale slanted sides, a clean warehouse look", places: [[-420, -1140], [-420, 1620], [-660, 3180], [-2100, 360]] },
  { id: "wbr_cha_building_a", title: "Charter Hill A", words: "mossy damaged concrete, shop fronts and glazed balconies, white railings, red trims", places: [[-2160, -1080], [-540, 720], [-1020, -240], [-2040, 1440]] },
  { id: "wbr_cha_building_b", title: "Charter Hill B", words: "dark walls under pale worn concrete bands, wide windows", places: [[-60, -300], [-1080, -1260], [-840, -300], [-660, -300]] },
  { id: "wbr_cha_building_c", title: "Charter Hill C", words: "beige and faded blue tiles, round corners, big curved roofs", places: [[360, -1260], [-540, 720], [-420, 600], [-900, -1380]] },
  { id: "cct_cpz_building_a", title: "Corpo Plaza A", words: "dark office tower, tall glass curtain walls, strips of windows, plain panels", places: [[-1140, 240], [-1620, -120], [-420, 1080], [-2160, 300]] },
  { id: "cct_cpz_building_c", title: "Corpo Plaza C", words: "glass tower with steel ribs, slanted glass, heavy girders", places: [[-480, 960], [-1860, -540], [-300, -60], [-540, 1140]] },
  { id: "hey_rey_building_a", title: "Vista del Rey A", words: "red plaster and white planks, stone steps, slanted white awnings, small homes", places: [[-1500, -1200], [-2460, 420], [-1140, -1020]] },
  { id: "hey_rey_building_b", title: "Vista del Rey B", words: "rusty dark metal and cream panels, small windows, rounded shop fronts", places: [[-2160, 420], [-1620, -1320], [-1140, -780], [-780, 780]] },
  { id: "pac_wwd_building_a", title: "West Wind Estate A", words: "mustard yellow motel walls, balconies, stairs, simple doors", places: [[-2100, -2340], [-1140, -660], [-2520, -2400], [360, -1380]] },
  { id: "std_rcr_house_a", title: "Rancho Coronado house", words: "white suburban house, orange balconies, pale siding, thin railings", places: [[1140, -3360], [180, -1920], [540, -2160], [-540, 1260]] },
  { id: "bls_ina_building_a", title: "Badlands A", words: "corrugated metal and dusty boards, a desert shack, sheet roofs", places: [[1200, -480], [1200, -3360], [2520, 0], [-300, -4860]] },
];

/** Not pieces to build with: far stand-ins, blocks merged into one mesh, shadow and occlusion helpers. */
const LeftOut = /_mc$|proxy|merged_mesh|occlu|_occ$|shadow|_v\d+_part_/;
const has = (n: string, r: RegExp) => r.test(n);
const round = (v: number, step: number) => Math.round(v / step) * step + 0;
const r2 = (v: number) => Math.round(v * 100) / 100 + 0;

/** What a piece is, from its name's words and its box. */
export function pieceOf(style: string, mesh: string, box: { min: Vec3; max: Vec3 }): Pick<KitPiece, "name" | "kind" | "corner" | "angle" | "storey" | "width" | "height" | "depth" | "broken" | "whole"> {
  const file = path.win32.basename(mesh, ".mesh").toLowerCase();
  const name = file.startsWith(`${style}_`) ? file.slice(style.length + 1) : file;
  const n = `_${name}_`;
  const width = r2(box.max[0] - box.min[0]), depth = r2(box.max[1] - box.min[1]), height = r2(box.max[2] - box.min[2]);
  let kind: PieceKind;
  if (has(n, /_glass|window_plane|_window_int/) || (has(n, /window/) && height < 3 && depth < 0.2) || (has(n, /[a-z]_[a-z]{2}_window_/) && height < 2.8)) kind = "glass";
  else if (has(n, /basement|foundation|_base_/)) kind = "base";
  else if (has(n, /stair/)) kind = "stairs";
  else if (has(n, /balcony|gallery|porch/)) kind = "balcony";
  else if (has(n, /railing|handrail|balustrade|fence|_rail_|barrier/)) kind = "railing";
  else if (has(n, /parapet|facade_top|roof_cornice|wall_a_top|wall_top|roof_(top|end|ledge|simple)|roof_a_end|gutter|^_(top|slope)_[a-c]/)) kind = "roof edge";
  else if (has(n, /cornice|ledge|stripe|_deco_|siding|hang_|_cover_|_dec_/)) kind = "band";
  else if (has(n, /roof/)) kind = "roof";
  else if (has(n, /cell?ing|ceiling/) && !has(n, /support/)) kind = "ceiling";
  else if (has(n, /support|beam|connector|grid|holder/)) kind = "support";
  else if (has(n, /shutter|garage|shop/)) kind = "shopfront";
  else if (has(n, /door|entrance/)) kind = "door";
  else if (has(n, /window|blinds/)) kind = "window";
  else if (has(n, /floor/)) kind = "floor";
  else if (has(n, /pillar|pilar|column|_post/) || (has(n, /corner/) && width < 1 && depth < 1)) kind = "pillar";
  else if (has(n, /wall|facade|filler|[ug]f_|_mf_|corner|panel|shield|_[a-z]_\d+m_/)) kind = "wall";
  else kind = "other";

  let corner: KitPiece["corner"];
  if (has(n, /concave|inside/)) corner = "inner";
  else if (has(n, /convex|outside/)) corner = "outer";
  // An unnamed L: a square outline with its outside past the pivot's line is an outer corner.
  else if (has(n, /corner/)) corner = box.max[1] > 0.03 && box.min[1] < -0.5 ? "outer" : box.min[1] < -0.5 ? "inner" : "outer";
  const turned = /_a(\d\d)_/.exec(n);
  const angle = turned && turned[1] !== "90" ? Number(turned[1]) : undefined;

  const wallish = kind === "wall" || kind === "window" || kind === "door" || kind === "shopfront" || kind === "pillar";
  const storey: KitPiece["storey"] =
    has(n, /_gf_/) || (kind === "base") ? "ground"
    : has(n, /_[um]f_/) ? "upper"
    : kind === "roof edge" || kind === "roof" ? "top"
    : wallish && height > 3 && box.min[2] < -0.15 ? "ground"
    : "any";
  return {
    name, kind, storey, width, height, depth,
    ...(corner ? { corner } : {}),
    ...(angle ? { angle } : {}),
    ...(has(n, /destro|broken|damaged|ruin/) ? { broken: true as const } : {}),
    ...(has(n, /_merged_/) ? { whole: true as const } : {}),
  };
}

interface Copy {
  mesh: string;
  look: string;
  p: Vec3;
  /** Degrees about up. */
  yaw: number;
}

/** The map's most detailed sectors are cells of 64 m. */
const Cell = 64;
const yawOf = (q: number[]) => (((2 * Math.atan2(q[2], q[3]) * 180) / Math.PI) % 360 + 360) % 360;

/** Every upright, unscaled copy of a mesh `keep` takes, in 120 m squares of the city. */
async function copiesAt(call: BridgeCall, places: [number, number][], keep: (mesh: string) => boolean, log: (line: string) => void): Promise<Copy[]> {
  const sectors = new Set<string>();
  for (const [x, y] of places) {
    const r = (await call("sector.find", { box: { min: [x - 60, y - 60, -200], max: [x + 60, y + 60, 600] }, kinds: ["exterior"], levels: [0] })) as { sectors: { path: string; grid?: number[] | null }[] };
    // A sector streams in from far away; what stands in it is in its own cell of the map, 64 m a side.
    const near = (cell: number, at: number) => cell * Cell < at + 60 && (cell + 1) * Cell > at - 60;
    for (const s of r.sectors) if (!s.grid || (near(s.grid[0], x) && near(s.grid[1], y))) sectors.add(s.path);
  }
  const out: Copy[] = [];
  let done = 0;
  for (const s of sectors) {
    if (++done % 20 === 0) log(`reading how the city uses it, ${Math.round((done / sectors.size) * 100)}%`);
    const r = (await call("sector.nodes", { path: s, kinds: ["worldInstancedMeshNode", "worldCookedStaticMeshNode", "worldMeshNode", "worldStaticMeshNode"] }).catch(() => ({ items: [] }))) as {
      items: { resource: string | null; appearance: string | null; transform: Pose; instances: Pose[] | null }[];
    };
    for (const n of r.items) {
      if (!n.resource || !keep(n.resource.toLowerCase())) continue;
      for (const t of n.instances ?? [n.transform]) {
        if (Math.abs(t.rotation[0]) > 0.01 || Math.abs(t.rotation[1]) > 0.01) continue;
        if (t.scale && t.scale.some((v) => Math.abs(v - 1) > 0.02)) continue;
        out.push({ mesh: n.resource.toLowerCase(), look: n.appearance || "default", p: t.position as Vec3, yaw: yawOf(t.rotation) });
      }
    }
  }
  return out;
}
interface Pose { position: number[]; rotation: number[]; scale?: number[] | null }

/** The glass (or its like) the city puts within each piece, by the share of the piece's copies that have it. */
function withOf(pieces: KitPiece[], copies: Copy[], glass: Map<string, { min: Vec3; max: Vec3 }>): void {
  const cell = 8;
  const near = new Map<string, Copy[]>();
  const keyOf = (p: Vec3) => p.map((v) => Math.floor(v / cell)).join();
  for (const c of copies) if (glass.has(c.mesh)) near.set(keyOf(c.p), [...(near.get(keyOf(c.p)) ?? []), c]);
  const byMesh = new Map<string, Copy[]>();
  for (const c of copies) byMesh.set(c.mesh, [...(byMesh.get(c.mesh) ?? []), c]);
  for (const piece of pieces) {
    if (piece.kind === "glass" || piece.whole || !["window", "door", "wall", "shopfront"].includes(piece.kind)) continue;
    const mine = byMesh.get(piece.mesh.toLowerCase()) ?? [];
    const found = new Map<string, { n: number; w: PieceWith }>();
    for (const c of mine) {
      const cos = Math.cos((c.yaw * Math.PI) / 180), sin = Math.sin((c.yaw * Math.PI) / 180);
      const seen = new Set<string>();
      const g = c.p.map((v) => Math.floor(v / cell));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const o of near.get([g[0] + dx, g[1] + dy, g[2] + dz].join()) ?? []) {
          const d = [o.p[0] - c.p[0], o.p[1] - c.p[1], o.p[2] - c.p[2]];
          const at: Vec3 = [round(d[0] * cos + d[1] * sin, 0.05), round(-d[0] * sin + d[1] * cos, 0.05), round(d[2], 0.05)];
          const turn = round((o.yaw - c.yaw + 720) % 360, 5) % 360;
          const box = turnedBox(glass.get(o.mesh)!, at, turn);
          if (!inside(box, piece.box, 0.12)) continue;
          const key = `${o.mesh}|${at.map((v) => v.toFixed(2)).join()}|${turn}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const f = found.get(key) ?? { n: 0, w: { mesh: o.mesh, at: at.map(r2) as Vec3, turn, share: 0 } };
          f.n++;
          found.set(key, f);
        }
      }
    }
    const list = [...found.values()].map((f) => ({ ...f.w, share: r2(f.n / mine.length) })).sort((a, b) => b.share - a.share);
    // One for each opening: of those that overlap (two kinds of glass for one window), the more usual.
    const kept: PieceWith[] = [];
    for (const w of list) {
      if (w.share < 0.1) break;
      const box = turnedBox(glass.get(w.mesh)!, w.at, w.turn);
      if (!kept.some((k) => overlaps(box, turnedBox(glass.get(k.mesh)!, k.at, k.turn)))) kept.push(w);
    }
    if (kept.length) piece.with = kept;
  }
}

function turnedBox(b: { min: Vec3; max: Vec3 }, at: Vec3, turn: number): { min: Vec3; max: Vec3 } {
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
  const xs: number[] = [], ys: number[] = [];
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) {
    xs.push(at[0] + x * c - y * s);
    ys.push(at[1] + x * s + y * c);
  }
  return { min: [Math.min(...xs), Math.min(...ys), at[2] + b.min[2]], max: [Math.max(...xs), Math.max(...ys), at[2] + b.max[2]] };
}
const inside = (a: { min: Vec3; max: Vec3 }, b: { min: Vec3; max: Vec3 }, tol: number) => [0, 1, 2].every((i) => a.min[i] >= b.min[i] - tol && a.max[i] <= b.max[i] + tol);
const overlaps = (a: { min: Vec3; max: Vec3 }, b: { min: Vec3; max: Vec3 }) => [0, 2].every((i) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]) > 0.1);

export const kitsDir = () => path.join(dataDir(), "kits");
const kitFile = (id: string) => path.join(kitsDir(), `${id}.json`);

/** A style by its id, its title or words of it ("kabuki f"). */
export function findStyle(words: string): KitStyle | undefined {
  const w = words.trim().toLowerCase();
  if (!w) return undefined;
  return KitStyles.find((s) => s.id === w || s.title.toLowerCase() === w) ?? KitStyles.find((s) => w.split(/\s+/).every((x) => `${s.title} ${s.words} ${s.id}`.toLowerCase().includes(x)));
}

/** A kit as last read, or undefined. */
export function keptKit(id: string): Kit | undefined {
  try {
    const k = JSON.parse(fs.readFileSync(kitFile(id), "utf8")) as Kit;
    return k.version === KitVersion ? k : undefined;
  } catch {
    return undefined;
  }
}

/** A style's kit: the kept one, read again after a game update or with `rebuild`. */
export async function readKit(call: BridgeCall, id: string, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<Kit> {
  const log = opts.log ?? (() => undefined);
  const style = KitStyles.find((s) => s.id === id);
  if (!style) throw new KitError(`EDGEfab knows no building kit called ${id}. It knows: ${KitStyles.map((s) => s.title).join(", ")}.`);
  const info = (await call("bridge.info", {}).catch(() => ({}))) as { files?: number };
  const kept = opts.rebuild ? undefined : keptKit(id);
  if (kept && (info.files === undefined || kept.files === info.files)) return { ...kept, title: style.title, words: style.words };

  log(`reading ${style.title}'s pieces`);
  const start = `\\${id}_`;
  const all = (await gameMeshes(call, { log })).filter((m) => m.toLowerCase().includes(start) && !/\\int\\/i.test(m));
  const use = all.filter((m) => !LeftOut.test(path.win32.basename(m, ".mesh").toLowerCase()));
  if (!use.length) throw new KitError(`The game has none of ${style.title}'s pieces (${id}).`);
  const pieces: KitPiece[] = [];
  for (let i = 0; i < use.length; i += 200) {
    const r = (await call("mesh.infoMany", { paths: use.slice(i, i + 200) })) as { path: string; bounds?: { min: Vec3; max: Vec3 }; appearances?: string[]; hasCollision?: boolean }[];
    for (const m of r) {
      if (!m.bounds) continue;
      const box = { min: m.bounds.min.map(r2) as Vec3, max: m.bounds.max.map(r2) as Vec3 };
      pieces.push({ mesh: m.path, ...pieceOf(id, m.path, box), box, looks: m.appearances ?? [], solid: !!m.hasCollision, used: 0, usedLooks: {} });
    }
  }

  const mine = new Map(pieces.map((p) => [p.mesh.toLowerCase(), p]));
  const glassName = /\\architecture\\.*(window|glass)/;
  const copies = await copiesAt(call, style.places, (m) => mine.has(m) || glassName.test(m), log);
  for (const c of copies) {
    const p = mine.get(c.mesh);
    if (!p) continue;
    p.used++;
    p.usedLooks[c.look] = (p.usedLooks[c.look] ?? 0) + 1;
  }
  // The glass can be the style's own, or one every style shares.
  const glass = new Map<string, { min: Vec3; max: Vec3 }>();
  for (const p of pieces) if (p.kind === "glass") glass.set(p.mesh.toLowerCase(), p.box);
  const shared = [...new Set(copies.map((c) => c.mesh).filter((m) => !mine.has(m) && !/_building_|_house_/.test(m)))];
  if (shared.length) {
    const r = (await call("mesh.infoMany", { paths: shared })) as { path: string; bounds?: { min: Vec3; max: Vec3 } }[];
    for (const m of r) if (m.bounds && pieceOf("", m.path, m.bounds).kind === "glass") glass.set(m.path.toLowerCase(), m.bounds);
  }
  withOf(pieces, copies, glass);

  const looks = new Map<string, { pieces: number; used: number }>();
  for (const p of pieces) for (const l of p.looks) {
    const e = looks.get(l) ?? { pieces: 0, used: 0 };
    e.pieces++;
    e.used += p.usedLooks[l] ?? 0;
    looks.set(l, e);
  }
  const heights = pieces.filter((p) => ["wall", "window"].includes(p.kind) && p.height > 2.5).map((p) => Math.round(p.box.max[2]));
  const order = (p: KitPiece) => PieceKinds.indexOf(p.kind);
  const kit: Kit = {
    version: KitVersion, id, title: style.title, words: style.words, files: info.files,
    storey: heights.filter((h) => h === 3).length > heights.length / 2 ? 3 : 4,
    looks: [...looks].map(([name, e]) => ({ name, ...e })).sort((a, b) => b.pieces - a.pieces),
    pieces: pieces.sort((a, b) => order(a) - order(b) || Number(!!a.corner) - Number(!!b.corner) || b.used - a.used || a.name.localeCompare(b.name)),
    leftOut: all.length - use.length,
  };
  fs.mkdirSync(kitsDir(), { recursive: true });
  fs.writeFileSync(`${kitFile(id)}.tmp`, JSON.stringify(kit));
  fs.renameSync(`${kitFile(id)}.tmp`, kitFile(id));
  return kit;
}

export interface PieceQuery {
  kind?: PieceKind;
  storey?: KitPiece["storey"];
  corner?: "outer" | "inner" | "none";
  width?: number;
  look?: string;
  /** The city's places use it. */
  used?: boolean;
  broken?: boolean;
}

/** A kit's pieces that answer every question asked; broken ones only when asked for. */
export const findPieces = (kit: Kit, q: PieceQuery = {}): KitPiece[] =>
  kit.pieces.filter(
    (p) =>
      (!q.kind || p.kind === q.kind) &&
      (!q.storey || p.storey === q.storey || p.storey === "any") &&
      (!q.corner || (p.corner ?? "none") === q.corner) &&
      (q.width === undefined || Math.abs(p.width - q.width) < 0.3) &&
      (!q.look || p.looks.some((l) => l.toLowerCase() === q.look!.toLowerCase())) &&
      (!q.used || p.used > 0) &&
      !!p.broken === !!q.broken,
  );

/** A kit in a few words, or only some kinds of it: "25 walls, 18 windows, 6 doors, ...". */
export function describeKit(kit: Kit, kinds?: PieceKind[]): string {
  const plural: Partial<Record<PieceKind, string>> = { glass: "panes of glass", stairs: "stairs", "roof edge": "roof edges", balcony: "balconies", railing: "railings" };
  return PieceKinds.map((k) => ({ k, n: kit.pieces.filter((p) => p.kind === k && !p.broken).length }))
    .filter((x) => x.n && x.k !== "other" && (!kinds?.length || kinds.includes(x.k)))
    .map(({ k, n }) => `${n} ${n === 1 ? k : (plural[k] ?? `${k}s`)}`)
    .join(", ");
}

export interface KitSheet {
  view: string;
  look: string;
  /** Each piece on the sheet, by kind, the front ones first. */
  rows: { kind: PieceKind; pieces: string[] }[];
  /** Pieces asked for that aren't on it. */
  left: number;
  rendered: number;
  plain: number;
  notes: string[];
}

/** The most pieces on a sheet: more take minutes to draw the first time. */
const SheetPieces = 48;
/** Metres between pieces, between kinds on one line, and between lines. */
const PieceGap = 1, KindGap = 4, LineGap = 3;

/**
 * Where each piece stands on a sheet: lines filled from the left, one kind after another, at the width that makes the
 * sheet about square, so the 3D view starts as near as it can. `at` is the piece's left front corner.
 */
export function layOut(kinds: { width: number; depth: number }[][]): { x: number; y: number }[][] {
  const at = (room: number) => {
    let x = 0, y = 0, deep = 0, wide = 0;
    const places = kinds.map((list) => {
      if (x > 0) x += KindGap - PieceGap;
      return list.map((p) => {
        if (x > 0 && x + p.width > room) {
          y += deep + LineGap;
          x = deep = 0;
        }
        const place = { x, y };
        x += p.width + PieceGap;
        deep = Math.max(deep, p.depth);
        wide = Math.max(wide, x - PieceGap);
        return place;
      });
    });
    return { places, side: Math.max(wide, y + deep) };
  };
  let best = at(20);
  for (let room = 24; room <= 160; room += 4) {
    const next = at(room);
    if (next.side < best.side) best = next;
  }
  return best.places;
}

/**
 * A kit's pieces side by side, kind after kind, each window with its glass, for the 3D view. The ones the city uses
 * most of each kind, up to 48; `kinds` shows only those kinds, all of them up to the same number.
 */
export async function drawKit(call: BridgeCall, kit: Kit, opts: { look?: string; kinds?: PieceKind[]; render?: boolean; log?: (line: string) => void } = {}): Promise<KitSheet> {
  const look = opts.look ? kit.looks.find((l) => l.name.toLowerCase() === opts.look!.toLowerCase())?.name : "default";
  if (!look) throw new KitError(`${kit.title} has no look ${opts.look}. It has: ${kit.looks.slice(0, 12).map((l) => l.name).join(", ")}.`);
  const all = findPieces(kit).filter((p) => p.kind !== "glass" && p.kind !== "other");
  const asked = all.filter((p) => (opts.kinds?.length ? opts.kinds.includes(p.kind) : true));
  if (!asked.length) throw new KitError(`${kit.title} has no ${opts.kinds?.join(" or ") ?? "pieces"}.`);
  // A share for each kind, the most used first, then the rest of the room by use.
  const byKind = PieceKinds.map((k) => asked.filter((p) => p.kind === k).sort((a, b) => b.used - a.used)).filter((l) => l.length);
  const each = Math.max(2, Math.floor(SheetPieces / byKind.length));
  const chosen = new Set(byKind.flatMap((l) => l.slice(0, each)));
  for (const p of [...asked].sort((a, b) => b.used - a.used)) if (chosen.size < SheetPieces) chosen.add(p);

  const things: PlacedThing[] = [];
  const rows: KitSheet["rows"] = [];
  const shown = byKind.map((l) => l.filter((p) => chosen.has(p))).filter((l) => l.length);
  const places = layOut(shown);
  for (const [k, row] of shown.entries()) {
    // The outside faces +Y and the 3D view's front is -Y, so each piece is turned half round.
    for (const [i, p] of row.entries()) {
      const at: Vec3 = [places[k][i].x + p.box.max[0], places[k][i].y + p.box.max[1], 0];
      things.push({ mesh: p.mesh, look: usable(p, look), at, turn: 180, name: p.name });
      for (const w of p.with ?? []) if (w.share >= 0.5) things.push({ mesh: w.mesh, look: "default", at: [at[0] - w.at[0], at[1] - w.at[1], at[2] + w.at[2]], turn: 180 + w.turn, name: `${p.name} glass` });
    }
    rows.push({ kind: row[0].kind, pieces: row.map((p) => p.name) });
  }
  const out = path.join(kitsDir(), `${kit.id}${look === "default" ? "" : `_${slug(look)}`}${opts.kinds?.length ? `_${slug(opts.kinds.join(" "))}` : ""}.glb`);
  const r = await drawPlaced({ call, things, store: kitsDir(), out, title: `${kit.title} pieces`, render: opts.render, log: opts.log });
  return { view: r.view, look, rows, left: asked.length - chosen.size, rendered: r.rendered, plain: r.plain, notes: r.notes };
}

/** The look a piece has for the one asked: its own by that name, any case, else its default. */
export const usable = (p: KitPiece, look: string) => p.looks.find((l) => l.toLowerCase() === look.toLowerCase()) ?? "default";
