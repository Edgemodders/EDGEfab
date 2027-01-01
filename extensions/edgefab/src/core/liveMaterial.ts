// EDGEmat's live material (its live.ts, REDcode #43): a layered material as a shader the 3D view runs per pixel, so a
// surface keeps its grain at any size, where the baked maps blur on a large part (the Kowloon building's walls are 9 m
// across one picture; the owner, 2026-12-25). REDcode draws it in place of the maps. So EDGEfab keeps it with the prop,
// for a view opened later, and lays a part's drawings into it, which are only in the baked color otherwise.
//
// Kept in game_materials\live: <key>.json, and its pictures as <hash>.png, each once. view.glb's material names its key.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import type { RenderedMaterial } from "@edgemodders/edgemat-core";
import { encodePng, resize, type Pixels } from "./pixels";

interface Picture { colour: boolean; repeat: boolean }
/** REDcode's LiveMaterial, version 1. */
export interface LiveMaterial {
  version: number;
  glsl: string;
  arrays: Record<string, Picture & { layers: Uint8Array[] }>;
  textures?: Record<string, Picture & { png: Uint8Array }>;
  uniforms: Record<string, number | number[]>;
}

/** Found by its shape: an edgemat-core before 0.6 has no `live` in its types. */
export const liveOf = (r: RenderedMaterial | undefined) => (r as { live?: LiveMaterial } | undefined)?.live;
/** `r` drawn by `live`; by its baked maps when there is none. */
export function withLive(r: RenderedMaterial, live: LiveMaterial | undefined): RenderedMaterial {
  const { live: _, ...maps } = r as RenderedMaterial & { live?: LiveMaterial };
  return (live ? { ...maps, live } : maps) as RenderedMaterial;
}

// ---- drawings laid over it ---------------------------------------------------------------------------------------------

const Mark = "\n// edgefab: the part's drawings over it\n";
const Entry = /\bvoid\s+edgematSurface\s*\(/;
const Under = "void edgefabUnder(";
const Over = `${Mark}uniform highp sampler2D edgefabOver;
void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal) {
  edgefabUnder(uv, color, roughness, metalness, normal);
  vec4 over = texture(edgefabOver, uv);
  color.rgb = mix(color.rgb, over.rgb, over.a);
}
`;

const Shine = `  vec4 shine = texture(edgefabOverShine, uv);
  roughness = mix(roughness, shine.r, shine.b);
  metalness = mix(metalness, shine.g, shine.b);
`;

/** The live material without the drawings `overLive` laid on it. */
export function bareLive(live: LiveMaterial): LiveMaterial {
  const at = live.glsl.indexOf(Mark);
  if (at < 0) return live;
  const { edgefabOver: _, edgefabOverShine: __, ...textures } = live.textures ?? {};
  return { ...live, glsl: live.glsl.slice(0, at).replace(Under, "void edgematSurface("), textures };
}

/**
 * The live material with see-through pictures over its color, the last on top. `under`: the part's baked color, put
 * where they are clear, so their edges blend into it and not into black. `shine`: the finish (roughness in red, metal in green)
 * that goes with them where its mask is. Undefined when its shader isn't one that can be
 * added to: the baked maps, which have the drawings, are shown then.
 */
export function overLive(live: LiveMaterial, overlays: Pixels[], under: Pixels, shine?: { finish: Pixels; mask: Pixels }): LiveMaterial | undefined {
  const bare = bareLive(live);
  if (live.version !== 1 || !Entry.test(bare.glsl)) return undefined;
  const side = Math.max(...overlays.map((o) => Math.max(o.width, o.height)));
  const fit = (p: Pixels) => (p.width === side && p.height === side ? p : resize(p, side, side));
  const data = Uint8Array.from(fit(under).data);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  for (const top of overlays.map(fit)) {
    for (let i = 0; i < data.length; i += 4) {
      const a = top.data[i + 3] / 255;
      if (!a) continue;
      const was = data[i + 3] / 255, all = a + was * (1 - a);
      for (let k = 0; k < 3; k++) data[i + k] = Math.round((top.data[i + k] * a + data[i + k] * was * (1 - a)) / all);
      data[i + 3] = Math.round(all * 255);
    }
  }
  const textures: NonNullable<LiveMaterial["textures"]> = { ...bare.textures, edgefabOver: { png: encodePng({ width: side, height: side, data }), colour: true, repeat: true } };
  let over = Over;
  if (shine) {
    const f = resize(shine.finish, side, side), m = resize(shine.mask, side, side), s = Uint8Array.from(f.data);
    for (let i = 0; i < s.length; i += 4) { s[i + 2] = m.data[i]; s[i + 3] = 255; }
    textures.edgefabOverShine = { png: encodePng({ width: side, height: side, data: s }), colour: false, repeat: true };
    over = Over.replace("uniform highp sampler2D edgefabOver;", "uniform highp sampler2D edgefabOver;\nuniform highp sampler2D edgefabOverShine;").replace(/}\n$/, `${Shine}}\n`);
  }
  return { ...bare, glsl: bare.glsl.replace(Entry, Under) + over, textures };
}

// ---- kept with the prop ------------------------------------------------------------------------------------------------

const dirOf = (raw: string) => path.join(raw, "game_materials", "live");
const hashOf = (b: Uint8Array | string) => createHash("sha1").update(b).digest("hex").slice(0, 16);

/** Keeps a live material with the prop; answers the key readLive takes. */
export function keepLive(raw: string, live: LiveMaterial): string {
  const dir = dirOf(raw);
  fs.mkdirSync(dir, { recursive: true });
  const put = (b: Uint8Array) => {
    const name = `${hashOf(b)}.png`, file = path.join(dir, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, b);
    return name;
  };
  const json = JSON.stringify({
    ...live,
    arrays: Object.fromEntries(Object.entries(live.arrays).map(([k, a]) => [k, { ...a, layers: a.layers.map(put) }])),
    textures: Object.fromEntries(Object.entries(live.textures ?? {}).map(([k, t]) => [k, { ...t, png: put(t.png) }])),
  });
  const key = hashOf(json), file = path.join(dir, `${key}.json`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, json);
  return key;
}

interface Kept { arrays: Record<string, Picture & { layers: string[] }>; textures: Record<string, Picture & { png: string }> }

/** The live material kept under `key`; undefined when it, or one of its pictures, isn't there. */
export function readLive(raw: string, key: unknown): LiveMaterial | undefined {
  if (typeof key !== "string" || !/^[0-9a-f]+$/.test(key)) return undefined;
  try {
    const dir = dirOf(raw);
    const kept = JSON.parse(fs.readFileSync(path.join(dir, `${key}.json`), "utf8")) as Omit<LiveMaterial, "arrays" | "textures"> & Kept;
    const get = (name: string) => new Uint8Array(fs.readFileSync(path.join(dir, path.basename(name))));
    return {
      ...kept,
      arrays: Object.fromEntries(Object.entries(kept.arrays).map(([k, a]) => [k, { ...a, layers: a.layers.map(get) }])),
      textures: Object.fromEntries(Object.entries(kept.textures).map(([k, t]) => [k, { ...t, png: get(t.png) }])),
    };
  } catch {
    return undefined;
  }
}

/** Removes the kept live materials no part wears now. */
export function dropOldLive(raw: string, keys: string[]): void {
  const dir = dirOf(raw);
  if (!fs.existsSync(dir)) return;
  const used = new Set<string>();
  for (const key of keys) {
    used.add(`${key}.json`);
    const kept = JSON.parse(fs.readFileSync(path.join(dir, `${key}.json`), "utf8")) as Kept;
    for (const a of Object.values(kept.arrays)) a.layers.forEach((f) => used.add(f));
    for (const t of Object.values(kept.textures)) used.add(t.png);
  }
  for (const f of fs.readdirSync(dir)) if (!used.has(f)) fs.rmSync(path.join(dir, f), { force: true });
}
