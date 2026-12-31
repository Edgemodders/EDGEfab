// What a building kit's facade pieces show from the street (FSb, plan.md "Buildings"): how much of each is a window and
// how much is an open hole, measured from its triangles, since names alone don't say. Some styles call their windows
// walls, and a window with no pane put in it would leave the building open. Kept beside the kit. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { kitsDir, type Kit, type KitPiece } from "./kit";
import { keepMeshes, trianglesOf } from "./placed";
import type { MeshInfo } from "./vehicle";

export interface Face {
  /** The share of its front that is a window: glass, a painted-in room or a window's own material. */
  window: number;
  /** The share of its front with nothing there at all, its pane counted. */
  open: number;
  /** Where its top is, out from the wall's line, metres: its innermost surface, and how far out it goes everywhere. */
  top?: [number, number];
  /** An edge piece's share seen from the roof: 0 for one with a front only, which the game draws see-through there. */
  back?: number;
  /** A corner's outside along its X and Y, where its surfaces say so: a box alone can be read the wrong way round. */
  out?: [number, number];
}

const FaceVersion = 7;
/** Metres. */
const Step = 0.1;
const WindowMaterial = /glass|window|interior|blinds|curtain/i;

export interface CornerShape {
  /** The corner of the two walls' lines, from the piece's pivot. */
  at: [number, number];
  /** Which way each wall's outside faces along the piece's X and Y: 1 or -1. */
  out: [number, number];
  /** How far it runs along the wall that lies along X, and along the one that lies along Y. 0 for a post. */
  arms: [number, number];
}

/**
 * An outer corner's shape, read from its box: each style has its pivot at another end. On each axis the end at the
 * pivot's line is the open one; an end a little past the line is a wall's outside.
 */
export function cornerShape(box: KitPiece["box"], out?: [number, number]): CornerShape | undefined {
  const axis = (i: 0 | 1) => {
    const lo = box.min[i], hi = box.max[i];
    // A thin post: the wall's outside is on its longer side.
    if (hi - lo < 0.75) return hi > -lo ? { out: 1, over: hi, end: hi } : { out: -1, over: -lo, end: lo };
    if (hi < 0.03) return { out: -1, over: undefined, end: lo };
    if (lo > -0.03) return { out: 1, over: undefined, end: hi };
    if (hi < 1.6 && hi < -lo * 0.6) return { out: 1, over: hi, end: hi };
    if (-lo < 1.6 && -lo < hi * 0.6) return { out: -1, over: -lo, end: lo };
    return undefined;
  };
  // A ledge's corner reaches further out than a wall's.
  const x = axis(0), y = axis(1);
  if (!x || !y) return undefined;
  if (out && (x.out !== out[0] || y.out !== out[1])) {
    // Its surfaces face another way than its box suggests: the corner is at the box's end on that side.
    const end = (i: 0 | 1) => Math.round((out[i] > 0 ? box.max[i] : box.min[i]) * 20) / 20 + 0;
    const long = (i: 0 | 1) => Math.round((box.max[i] - box.min[i]) * 20) / 20;
    return { at: [end(0), end(1)], out, arms: [long(0), long(1)] };
  }
  const thick = (over: number | undefined, other: number | undefined, end: number) => over ?? other ?? Math.abs(end) - Math.floor(Math.abs(end) + 0.02);
  const tx = thick(x.over, y.over, x.end), ty = thick(y.over, x.over, y.end);
  const near = (v: number) => Math.round(v * 20) / 20 + 0;
  const at: [number, number] = [near(x.end - x.out * tx), near(y.end - y.out * ty)];
  const arm = (i: 0 | 1, out: number) => near(Math.max(0, out > 0 ? at[i] - box.min[i] : box.max[i] - at[i]));
  return { at, out: [x.out, y.out], arms: [arm(0, x.out), arm(1, y.out)] };
}

interface Seen {
  cols: number;
  rows: number;
  /** Front-most depth per cell, and what is there: 0 nothing, 1 wall, 2 window. */
  depth: Float32Array;
  what: Uint8Array;
}

/** Triangles seen from one side, onto a sheet of cells `along` by `up`. */
function look(seen: Seen, points: Float32Array, what: 1 | 2, view: (x: number, y: number, z: number) => [number, number, number], floor = -Infinity): void {
  for (let i = 0; i + 8 < points.length; i += 9) {
    const a = view(points[i], points[i + 1], points[i + 2]), b = view(points[i + 3], points[i + 4], points[i + 5]), c = view(points[i + 6], points[i + 7], points[i + 8]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-6) continue; // edge on
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) / Step - 0.5)), x1 = Math.min(seen.cols - 1, Math.ceil(Math.max(a[0], b[0], c[0]) / Step));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) / Step - 0.5)), y1 = Math.min(seen.rows - 1, Math.ceil(Math.max(a[1], b[1], c[1]) / Step));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) * Step, py = (y + 0.5) * Step;
      const u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area;
      const v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area;
      const w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
      const d = u * a[2] + v * b[2] + w * c[2], k = y * seen.cols + x;
      if (d < floor || (seen.what[k] && seen.depth[k] >= d)) continue;
      seen.depth[k] = d;
      seen.what[k] = what;
    }
  }
}

/** Pieces a layout can put in a facade: upright, square or straight, one or two storeys, not broken. */
export const facadePieces = (kit: Kit): KitPiece[] =>
  kit.pieces.filter(
    (p) =>
      !p.broken && !p.angle && ["wall", "window", "door", "shopfront"].includes(p.kind) &&
      p.box.max[2] > 2.8 && p.box.max[2] < 8.4 && p.width > 0.8 && p.width < 12.5 && (p.corner ? true : p.depth < 2.6),
  );

/** Square flat pieces a roof can be tiled with. */
export const roofTiles = (kit: Kit): KitPiece[] =>
  kit.pieces.filter((p) => {
    const w = p.box.max[0] - p.box.min[0], d = p.box.max[1] - p.box.min[1];
    return ["roof", "floor", "ceiling"].includes(p.kind) && !p.broken && !p.corner && !p.angle && w > 2.8 && Math.abs(w - d) < 0.15 && p.box.max[2] - p.box.min[2] < 0.45 && !/hole|_r\d|end|dest|stairs|grid/.test(p.name);
  });

const EdgeOdd = /hole|_end|gutter|deco|cap_|slope|roof_top|drywall|basement|pocket|spidertank/;

/** What can stand round a roof: ledges, parapets and low walls, corners too. */
export const edgePieces = (kit: Kit): KitPiece[] =>
  kit.pieces.filter(
    (p) => !p.broken && !p.angle && !EdgeOdd.test(p.name) && (p.kind === "roof edge" || (p.kind === "wall" && p.box.max[2] < 2.3)) && p.box.max[2] < 2.6 && p.box.max[2] - p.box.min[2] > 0.15 && p.box.min[1] > -3.2,
  );

/** A piece's top 5 cm from above: per 10 cm along it, the innermost and the outermost surface. */
function topOf(p: KitPiece, triangles: { points: Float32Array }[]): [number, number] | undefined {
  const from = p.box.max[2] - 0.05, cols = Math.max(1, Math.round((p.box.max[0] - p.box.min[0]) / Step));
  const lo = new Float32Array(cols).fill(Infinity), hi = new Float32Array(cols).fill(-Infinity);
  for (const { points } of triangles) for (let i = 0; i + 8 < points.length; i += 9) {
    // What of the triangle is above the line.
    const ring: [number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const a = i + k * 3, b = i + ((k + 1) % 3) * 3, za = points[a + 2] - from, zb = points[b + 2] - from;
      if (za >= 0) ring.push([points[a], points[a + 1]]);
      if (za >= 0 !== zb >= 0) {
        const t = za / (za - zb);
        ring.push([points[a] + (points[b] - points[a]) * t, points[a + 1] + (points[b + 1] - points[a + 1]) * t]);
      }
    }
    for (let k = 0; k < ring.length; k++) {
      const [x0, y0] = ring[k], [x1, y1] = ring[(k + 1) % ring.length];
      const c0 = (Math.min(x0, x1) - p.box.min[0]) / Step, c1 = (Math.max(x0, x1) - p.box.min[0]) / Step;
      for (let c = Math.max(0, Math.ceil(c0 - 0.5)); c < cols && c + 0.5 <= c1; c++) {
        const y = y0 + ((y1 - y0) * ((c + 0.5) * Step + p.box.min[0] - x0)) / (x1 - x0 || 1);
        lo[c] = Math.min(lo[c], y);
        hi[c] = Math.max(hi[c], y);
      }
    }
  }
  const inner = [...lo].filter(Number.isFinite).sort((a, b) => a - b), outer = [...hi].filter(Number.isFinite);
  const cm = (v: number) => Math.round(v * 100) / 100;
  return inner.length ? [cm(inner[Math.floor(inner.length * 0.75)]), cm(Math.min(...outer))] : undefined;
}

/** Only what is seen from above: a ceiling has nothing there. */
function upward(points: Float32Array): Float32Array {
  const up: number[] = [];
  for (let i = 0; i + 8 < points.length; i += 9)
    if ((points[i + 3] - points[i]) * (points[i + 7] - points[i + 1]) - (points[i + 4] - points[i + 1]) * (points[i + 6] - points[i]) > 0) up.push(...points.subarray(i, i + 9));
  return new Float32Array(up);
}

/** Which way a corner's surfaces face, when nearly all of them agree; one with two sides says nothing. */
function facing(triangles: { points: Float32Array }[]): [number, number] | undefined {
  const s = [0, 0, 0, 0];
  for (const { points: t } of triangles) for (let i = 0; i + 8 < t.length; i += 9) {
    const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2], vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz;
    s[x > 0 ? 0 : 1] += Math.abs(x);
    s[y > 0 ? 2 : 3] += Math.abs(y);
  }
  const way = (a: number, b: number) => (a > 4 * b ? 1 : b > 4 * a ? -1 : 0);
  const x = way(s[0], s[1]), y = way(s[2], s[3]);
  return x && y ? [x, y] : undefined;
}

/** How much of a piece can be seen from behind it, against its front's area. */
function backOf(p: KitPiece, triangles: { points: Float32Array }[]): number {
  let area = 0;
  for (const { points: t } of triangles) for (let i = 0; i + 8 < t.length; i += 9) {
    const n = (t[i + 5] - t[i + 2]) * (t[i + 6] - t[i]) - (t[i + 3] - t[i]) * (t[i + 8] - t[i + 2]);
    if (n < 0) area -= n / 2;
  }
  return Math.round((area / ((p.box.max[0] - p.box.min[0]) * (p.box.max[2] - p.box.min[2]))) * 100) / 100;
}

/** Each facade piece's face, and each roof tile's from above, measured once and kept. */
export async function readFaces(call: BridgeCall, kit: Kit, opts: { log?: (line: string) => void } = {}): Promise<Map<string, Face>> {
  const file = path.join(kitsDir(), `${kit.id}_faces.json`);
  const faces = new Map<string, Face>();
  try {
    const k = JSON.parse(fs.readFileSync(file, "utf8")) as { version: number; files?: number; faces: [string, Face][] };
    if (k.version === FaceVersion && k.files === kit.files) for (const [m, f] of k.faces) faces.set(m, f);
  } catch {
    // Not measured yet.
  }
  const tiles = new Set(roofTiles(kit));
  const edges = new Set(edgePieces(kit).filter((p) => !p.corner));
  const todo = [...new Set([...facadePieces(kit), ...tiles, ...edges])].filter((p) => !faces.has(p.mesh));
  if (!todo.length) return faces;
  const panes = todo.flatMap((p) => (p.with ?? []).map((w) => w.mesh));
  opts.log?.(`looking at ${kit.title}'s walls and windows`);
  const infos = await keepMeshes(call, [...todo.map((p) => p.mesh), ...panes], kitsDir(), opts);
  const read = new Map<string, Awaited<ReturnType<typeof trianglesOf>>>();
  const triangles = async (mesh: string) => {
    const t = read.get(mesh) ?? (await trianglesOf(kitsDir(), mesh));
    read.set(mesh, t);
    return t;
  };
  const kindOf = (info: MeshInfo, chunk: number): 0 | 1 | 2 => {
    const entry = (info.appearances.get("default") ?? [...info.appearances.values()][0] ?? [])[chunk] ?? "";
    const words = `${entry} ${path.win32.basename(info.bases.get(entry) ?? "")}`;
    if (/decal|chunk_invisible/i.test(words)) return 0;
    return WindowMaterial.test(words) ? 2 : 1;
  };
  for (const p of todo) {
    const info = infos.get(p.mesh);
    if (!info) continue;
    if (edges.has(p)) {
      const all = await triangles(p.mesh);
      faces.set(p.mesh, { window: 0, open: 0, top: topOf(p, all), back: backOf(p, all) });
      continue;
    }
    const faced = p.corner ? facing(await triangles(p.mesh)) : undefined;
    const high = tiles.has(p) ? Math.round(p.box.max[1] - p.box.min[1]) : Math.round(p.box.max[2]);
    // `floor`: a corner's far wall doesn't close a hole in its near one.
    const sides: { long: number; floor?: number; view: (x: number, y: number, z: number) => [number, number, number] }[] = [];
    if (tiles.has(p)) sides.push({ long: high, view: (x, y, z) => [x - p.box.min[0], y - p.box.min[1], z] });
    else if (p.corner) {
      // From both its streets, as far as its arms go.
      const c = cornerShape(p.box, faced);
      if (!c) continue;
      const [cx, cy] = c.at, [sx, sy] = c.out;
      if (c.arms[0] >= 0.5) sides.push({ long: c.arms[0], floor: cy * sy - 0.8, view: (x, y, z) => [(cx - x) * sx, z, y * sy] });
      if (c.arms[1] >= 0.5) sides.push({ long: c.arms[1], floor: cx * sx - 0.8, view: (x, y, z) => [(cy - y) * sy, z, x * sx] });
      if (!sides.length) continue;
    } else {
      const x0 = p.box.max[0] > 0.6 ? Math.round(p.box.max[0]) : 0;
      sides.push({ long: Math.max(1, Math.round(p.width)), view: (x, y, z) => [x0 - x, z, y] });
    }
    let cells = 0, open = 0, window = 0;
    for (const s of sides) {
      const cols = Math.round(s.long / Step), rows = Math.round(high / Step);
      const seen: Seen = { cols, rows, depth: new Float32Array(cols * rows), what: new Uint8Array(cols * rows) };
      for (const t of await triangles(p.mesh)) {
        const kind = kindOf(info, t.chunk);
        if (kind) look(seen, tiles.has(p) ? upward(t.points) : t.points, kind, s.view, s.floor);
      }
      for (const w of p.with ?? []) {
        const pane = infos.get(w.mesh);
        if (!pane || w.share < 0.5) continue;
        const c = Math.cos((w.turn * Math.PI) / 180), n = Math.sin((w.turn * Math.PI) / 180);
        for (const t of await triangles(w.mesh)) look(seen, t.points, 2, (x, y, z) => s.view(w.at[0] + x * c - y * n, w.at[1] + x * n + y * c, w.at[2] + z));
      }
      cells += seen.what.length;
      for (const v of seen.what) {
        if (v === 0) open++;
        if (v === 2) window++;
      }
    }
    faces.set(p.mesh, { window: Math.round((window / cells) * 100) / 100, open: Math.round((open / cells) * 100) / 100, ...(faced ? { out: faced } : tiles.has(p) || p.corner ? {} : { top: topOf(p, await triangles(p.mesh)) }) });
  }
  fs.mkdirSync(kitsDir(), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify({ version: FaceVersion, files: kit.files, faces: [...faces] }));
  fs.renameSync(`${file}.tmp`, file);
  return faces;
}
