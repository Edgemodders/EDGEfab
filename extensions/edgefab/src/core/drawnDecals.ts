// The game's own drawings (GM8, docs/plan.md "What's painted on a part"): its graffiti, signs, logos, lettering, posters
// and stickers, about a thousand decal materials, each with a small picture as it shows in the game. What a drawing
// painted on a part is swapped for. Read once per game through REDbridge, then kept:
//
//   <EDGEfab's data>\drawn_decals.json      each decal: its .mi, title, group, colors, the box its drawing fills
//   <EDGEfab's data>\drawn_decals\<id>.png  its picture, small
//
// Most are world decals (projected on a wall in a sector); EDGEmat's meshDecal writes the mesh decal a patch wears.
// Left out: an .mi whose texture the game doesn't ship (about a third, the game's own leftovers), one frame of an atlas
// (how a mesh decal takes one is unverified), and shaders no mesh decal matches.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { dataDir } from "./config";
import { DecalError } from "./decal";
import { decode, encodePng, resize, type Pixels } from "./pixels";

/** A decal's own look, as far as its picture needs it. */
interface Looks {
  texture: string;
  /** Recolored ones: where it shows, and the ramp its texture picks colors and see-through from. */
  mask?: string;
  gradient?: string;
  /** Its texture only says where: the tint shows there. */
  stencil?: true;
  /** What its colors are multiplied by, 0 to 1 in linear light. */
  tint?: [number, number, number];
}

export interface DrawnDecal extends Looks {
  mi: string;
  /** Its file name, and the same in words. */
  name: string;
  title: string;
  /** What it is from: graffiti, brands, signs, ... */
  group: string;
  /** Projected in the world: needs a mesh decal made for it. */
  world: boolean;
  /** Its picture's file, without .png. */
  id: string;
  /** Its texture's size, so it keeps its shape. */
  width: number;
  height: number;
  /** The box its drawing fills in the picture, 0 to 1: left, top, right, bottom. */
  box: [number, number, number, number];
  /** How much of that box it covers, 0 to 1. */
  fill: number;
  /** Its colors, the most first: #rrggbb and their share. */
  colors: { hex: string; share: number }[];
}

const CatalogVersion = 1;
/** The kept pictures' longest side, in pixels. */
const Small = 192;
const catalogFile = () => path.join(dataDir(), "drawn_decals.json");
export const drawnPicture = (d: Pick<DrawnDecal, "id">) => path.join(dataDir(), "drawn_decals", `${d.id}.png`);

const DrawingLike = /graffiti|lettering|\\signs?\\|signage|brand|symbol|sticker|poster|logo|corporation|number|black_market|unique|tags?\\/i;
const NotDrawings = /normal|dirt|leak|crack|damage|rust|wetness|blood|puddle|asphalt|road_mark|_nm\b/i;
const MeshShader = /^base\\materials\\mesh_decal[a-z0-9_]*\.mt$/i;
/** World decal shaders EDGEmat has a mesh decal for (its core's decal.ts), that show a picture. */
const WorldShader = /^base\\materials\\decal(?:_gradientmap_recolor|_gradientmap_recolor_emissive|_roughness|_normal_roughness|_normal_roughness_metalness|_normal_roughness_metalness_2|_parallax)?\.(?:mt|remt)$|^base\\fx\\_shaders\\decal_glitch\.mt$/i;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Material { shader: string; values: Map<string, Json[string]> }

/** An .mi's values down its chain, the nearest winning. */
async function readMaterial(call: BridgeCall, mi: string): Promise<Material | undefined> {
  const values: Material["values"] = new Map();
  for (let at = mi, n = 0; n < 6; n++) {
    const root = JSON.parse(((await call("cr2w.toJson", { path: at })) as { json: string }).json).Data.RootChunk as Json;
    for (const v of (root.values ?? []) as Json[]) {
      const key = Object.keys(v).find((k) => k !== "$type");
      if (key && !values.has(key)) values.set(key, v[key]);
    }
    const base = root.baseMaterial?.DepotPath?.$value as string | undefined;
    if (!base) return undefined;
    if (!/\.mi$/i.test(base)) return { shader: base, values };
    at = base;
  }
  return undefined;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toScreen = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const Linear = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));

function looksOf(m: Material): Looks | undefined {
  const tex = (n: string) => m.values.get(n)?.DepotPath?.$value as string | undefined;
  const num = (n: string, or: number) => (m.values.has(n) ? Number(m.values.get(n)) : or);
  const texture = tex("DiffuseTexture");
  if (!texture || !/\.xbm$/i.test(texture)) return undefined;
  // One frame of an atlas.
  if (num("SubUVx", 1) > 1 || num("SubUVy", 1) > 1 || num("AnimationFramesWidth", 1) > 1 || num("AnimationFramesHeight", 1) > 1) return undefined;
  const region = m.values.get("SubRegion");
  if (region && (Number(region.X) > 0 || Number(region.Y) > 0 || Number(region.Z) > 0 || Number(region.W) > 0)) return undefined;
  if (["UVScaleX", "UVScaleY"].some((n) => num(n, 1) !== 1)) return undefined;
  if (num("DiffuseAlpha", 1) < 0.3) return undefined;
  const recolor = /gradientmap|glitch/i.test(m.shader);
  const gradient = recolor ? tex("GradientMap") : undefined;
  if (recolor && !gradient) return undefined;
  const c = m.values.get("DiffuseColor");
  const tint = c && [c.Red, c.Green, c.Blue].some((x) => Number(x) < 250) ? ([c.Red, c.Green, c.Blue].map((x) => toLinear(Number(x) / 255)) as [number, number, number]) : undefined;
  const stencil = !recolor && num("DiffuseTextureAsMaskTexture", 0) > 0;
  // One with depth has no mesh decal that takes its texture as a mask.
  if (stencil && /parallax/i.test(m.shader)) return undefined;
  return { texture, ...(stencil ? { stencil } : {}), ...(recolor && tex("MaskTexture") ? { mask: tex("MaskTexture") } : {}), ...(gradient ? { gradient } : {}), ...(tint ? { tint } : {}) };
}

/** The textures being written now: two decals wanting the same one wait for it, or one would read it half written. */
const writing = new Map<string, Promise<unknown>>();
/** A game texture's pixels. Ramps are shared by many decals, so they are kept while the list is made. */
async function readTexture(call: BridgeCall, dir: string, xbm: string): Promise<Pixels> {
  const file = path.join(dir, `${createHash("sha1").update(xbm.toLowerCase()).digest("hex").slice(0, 16)}.png`);
  if (writing.has(file)) await writing.get(file);
  else if (!fs.existsSync(file)) {
    const made = call("texture.toPng", { path: xbm, outFile: file });
    writing.set(file, made);
    try {
      await made;
    } finally {
      writing.delete(file);
    }
  }
  return decode(fs.readFileSync(file), "image/png");
}

/** Its picture as it shows: colored, see-through where the surface shows. `size`: its longest side at most. */
async function paint(call: BridgeCall, dir: string, d: Looks, size: number): Promise<{ picture: Pixels; width: number; height: number }> {
  const full = await readTexture(call, dir, d.texture);
  const k = Math.min(1, size / Math.max(full.width, full.height));
  const w = Math.max(1, Math.round(full.width * k)), h = Math.max(1, Math.round(full.height * k));
  const src = resize(full, w, h);
  const mask = d.mask ? resize(await readTexture(call, dir, d.mask), w, h) : undefined;
  const ramp = d.gradient ? await readTexture(call, dir, d.gradient) : undefined;
  // The ramp at each of the texture's 256 values, between its pixels as the game reads it (some are 4 pixels wide).
  const at = new Uint8Array(1024);
  if (ramp) {
    const row = Math.floor(ramp.height / 2) * ramp.width;
    for (let v = 0; v < 256; v++) {
      const u = Math.min(ramp.width - 1, Math.max(0, (v / 255) * ramp.width - 0.5)), a = Math.floor(u), b = Math.min(ramp.width - 1, a + 1);
      for (let c = 0; c < 4; c++) at[v * 4 + c] = Math.round(ramp.data[(row + a) * 4 + c] * (1 - (u - a)) + ramp.data[(row + b) * 4 + c] * (u - a));
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    const v = src.data[i];
    const [s, o] = ramp ? [at, v * 4] : [src.data, i];
    for (let c = 0; c < 3; c++) {
      const own = d.stencil ? 255 : s[o + c];
      data[i + c] = d.tint ? Math.round(255 * toScreen(Linear[own] * d.tint[c])) : own;
    }
    data[i + 3] = d.stencil ? v : Math.round((s[o + 3] * (mask ? mask.data[i] : 255)) / 255);
  }
  return { picture: { width: w, height: h, data }, width: full.width, height: full.height };
}

/** The box a see-through picture fills, how much of it, and its main colors; undefined when it is empty. */
export function lookOver(p: Pixels): Pick<DrawnDecal, "box" | "fill" | "colors"> | undefined {
  let x0 = p.width, y0 = p.height, x1 = -1, y1 = -1, sum = 0;
  const bins = new Map<number, [number, number, number, number]>();
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const i = (y * p.width + x) * 4, a = p.data[i + 3];
    if (a < 64) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    sum += a / 255;
    const [r, g, b] = [p.data[i], p.data[i + 1], p.data[i + 2]];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const at = bins.get(key);
    if (at) { at[0] += r; at[1] += g; at[2] += b; at[3]++; }
    else bins.set(key, [r, g, b, 1]);
  }
  if (x1 < 0) return undefined;
  // Neighbouring bins are one color: the biggest take the ones near them.
  const all = [...bins.values()].map(([r, g, b, n]) => ({ c: [r / n, g / n, b / n], n })).sort((a, b) => b.n - a.n);
  const main: typeof all = [];
  for (const b of all) {
    const near = main.find((m) => Math.hypot(...m.c.map((v, k) => v - b.c[k])) < 60);
    if (near) {
      near.c = near.c.map((v, k) => (v * near.n + b.c[k] * b.n) / (near.n + b.n));
      near.n += b.n;
    } else main.push({ c: [...b.c], n: b.n });
  }
  const total = all.reduce((s, b) => s + b.n, 0);
  const colors = main.sort((a, b) => b.n - a.n).slice(0, 4).filter((m, i) => !i || m.n / total > 0.04)
    .map((m) => ({ hex: `#${m.c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`, share: Math.round((m.n / total) * 100) / 100 }));
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { box: [round(x0 / p.width), round(y0 / p.height), round((x1 + 1) / p.width), round((y1 + 1) / p.height)], fill: round(sum / ((x1 + 1 - x0) * (y1 + 1 - y0))), colors };
}

const Plain = new Set(["base", "ep1", "surfaces", "textures", "texture", "decals", "decal", "materials", "material", "environment", "decoration", "common", "generic", "mesh", "unique"]);
const words = (s: string) => s.replace(/_/g, " ").trim();
const groupOf = (mi: string) => words([...mi.split("\\").slice(0, -1)].reverse().find((d) => !Plain.has(d.toLowerCase()) && d.length > 2) ?? "decals");
const titleOf = (name: string) => words(name.replace(/^(?:z_)?(?:mesh_)?decals?_/i, "").replace(/(?:_mesh)?_decal$/i, "")) || name;

/** Of two with the same picture: the plain one before one that glows or flickers, then the shorter name. */
const plainer = (a: string, b: string) => {
  const odd = (s: string) => Number(/emissive|glitch/i.test(s));
  return odd(a) - odd(b) || a.length - b.length || (a < b ? -1 : 1);
};

let known: DrawnDecal[] | undefined, knownIn: string | undefined;

/** The game's drawings: read once (about a minute), then kept in EDGEfab's data folder. */
export async function drawnDecals(call: BridgeCall, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<DrawnDecal[]> {
  const file = catalogFile();
  if (!opts.rebuild) {
    if (known && knownIn === file) return known;
    try {
      const c = JSON.parse(fs.readFileSync(file, "utf8")) as { version: number; decals: DrawnDecal[] };
      if (c.version === CatalogVersion && c.decals?.length) return (knownIn = file), (known = c.decals);
    } catch {
      // not read yet
    }
  }
  opts.log?.("Reading the game's drawings, once (about a minute)");
  const found = (await call("archive.search", { query: "decal", limit: 40000 })) as { items?: { name: string }[] };
  const mis = [...new Set((found.items ?? []).map((i) => i.name))].filter((n) => /\.mi$/i.test(n) && DrawingLike.test(n) && !NotDrawings.test(n)).sort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-drawn-"));
  fs.mkdirSync(path.dirname(drawnPicture({ id: "x" })), { recursive: true });
  const seen = new Map<string, { decal: DrawnDecal; png: Buffer }>();
  let next = 0, done = 0;
  const one = async (mi: string) => {
    const m = await readMaterial(call, mi);
    const world = !!m && WorldShader.test(m.shader);
    const looks = m && (world || MeshShader.test(m.shader)) ? looksOf(m) : undefined;
    if (!looks) return;
    const { picture, width, height } = await paint(call, dir, looks, Small);
    const over = lookOver(picture);
    if (!over) return;
    const name = path.win32.basename(mi).replace(/\.mi$/i, "");
    const id = createHash("sha1").update(mi.toLowerCase()).digest("hex").slice(0, 16);
    // Many differ only in how they glow or wear: the same picture is offered once.
    const same = createHash("sha1").update(picture.data).digest("hex");
    const other = seen.get(same);
    if (other && plainer(other.decal.mi, mi) < 0) return;
    seen.set(same, { decal: { mi, name, title: titleOf(name), group: groupOf(mi), world, id, ...looks, width, height, ...over }, png: other?.png ?? encodePng(picture) });
  };
  try {
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (next < mis.length) {
        const mi = mis[next++];
        // A texture the game doesn't ship, or a file that can't be read: left out.
        await one(mi).catch(() => undefined);
        if (++done % 50 === 0) opts.log?.(`Reading the game's drawings: ${done} of ${mis.length}`);
      }
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const out = [...seen.values()].map((x) => x.decal);
  if (!out.length) throw new DecalError("None of the game's drawings could be read. Check that REDbridge finds the game.");
  for (const x of seen.values()) fs.writeFileSync(drawnPicture(x.decal), x.png);
  out.sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title) || (a.mi < b.mi ? -1 : 1));
  fs.writeFileSync(file, JSON.stringify({ version: CatalogVersion, made: new Date().toISOString(), decals: out }, null, 1));
  knownIn = file;
  return (known = out);
}

/** Its picture larger, for a 3D view: read from the game again. */
export async function drawnLarge(call: BridgeCall, d: DrawnDecal, size = 1024): Promise<Pixels> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-drawn-"));
  try {
    return (await paint(call, dir, d, size)).picture;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
