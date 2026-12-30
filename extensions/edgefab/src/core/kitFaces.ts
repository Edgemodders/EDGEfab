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
}

const FaceVersion = 4;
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
export function cornerShape(box: KitPiece["box"]): CornerShape | undefined {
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
  const todo = [...new Set([...facadePieces(kit), ...tiles])].filter((p) => !faces.has(p.mesh));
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
    const high = tiles.has(p) ? Math.round(p.box.max[1] - p.box.min[1]) : Math.round(p.box.max[2]);
    // `floor`: a corner's far wall doesn't close a hole in its near one.
    const sides: { long: number; floor?: number; view: (x: number, y: number, z: number) => [number, number, number] }[] = [];
    if (tiles.has(p)) sides.push({ long: high, view: (x, y, z) => [x - p.box.min[0], y - p.box.min[1], z] });
    else if (p.corner) {
      // From both its streets, as far as its arms go.
      const c = cornerShape(p.box);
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
        if (kind) look(seen, t.points, kind, s.view, s.floor);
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
    faces.set(p.mesh, { window: Math.round((window / cells) * 100) / 100, open: Math.round((open / cells) * 100) / 100 });
  }
  fs.mkdirSync(kitsDir(), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify({ version: FaceVersion, files: kit.files, faces: [...faces] }));
  fs.renameSync(`${file}.tmp`, file);
  return faces;
}
