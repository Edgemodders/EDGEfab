// The small picture on a part's row in the 3D view: the picture that was painted on it beside what it wears now. Made
// from what the prop keeps (the part's own texture, and its game material as last drawn), so it is right after every
// change: a match, an edit in EDGEmat, a decal swapped, a material chosen by hand, a window reload. A match's own
// comparison (EDGEmat's) is only of that match, and an edit left the row with none (the owner, 2026-12-25).
//
// A part may use a corner of its texture, the rest white (a Tripo atlas): the picture is then of that corner, what the
// part doesn't use left clear (EDGEweb's run, 2026-12-28: the vending machine's rows were mostly white).
//
// Kept in game_materials\pictures\<material>.<key>.png, the key being what it was made from.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import type { RenderedMaterial } from "@edgemodders/edgemat-core";
import { partPicture } from "./matchBuild";
import { partMaterialsDir } from "./partMaterials";
import { blank, crop, decode, encodePng, resize, type Pixels } from "./pixels";

/** Each half, and the gap between them, in pixels. */
const Half = 256, Gap = 8;
const dirOf = (raw: string) => path.join(partMaterialsDir(raw), "pictures");
/** `<material>.<key>.png`; the key has no dot. */
const materialOf = (file: string) => file.replace(/\.[0-9a-f]+\.png$/, "");

/** The pictures kept, by material: what the rows show until partPictures has looked again. */
export function keptPartPictures(raw: string): Record<string, string> {
  try {
    return Object.fromEntries(fs.readdirSync(dirOf(raw)).filter((f) => /\.[0-9a-f]+\.png$/.test(f)).map((f) => [materialOf(f), path.join(dirOf(raw), f)]));
  } catch {
    return {};
  }
}

/** Where a part uses its texture, as matching keeps it (white on black). */
const usedFile = (raw: string, material: string) => path.join(partMaterialsDir(raw), "used", `${material}.png`);

interface Window { x: number; y: number; size: number }
/** The square of the texture the part fills best, as large as it may be: 0 to 1. */
export function fullestWindow(used: Pixels): Window {
  const n = 64, u = resize(used, n, n), sum = new Uint32Array((n + 1) * (n + 1));
  for (let y = 0; y < n; y++) for (let x = 0, row = 0; x < n; x++) { row += u.data[(y * n + x) * 4]; sum[(y + 1) * (n + 1) + x + 1] = sum[y * (n + 1) + x + 1] + row; }
  let best: Window & { full: number } = { x: 0, y: 0, size: 1, full: 0 };
  for (const s of [64, 48, 32, 22, 16]) {
    for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
      const full = (sum[(y + s) * (n + 1) + x + s] - sum[y * (n + 1) + x + s] - sum[(y + s) * (n + 1) + x] + sum[y * (n + 1) + x]) / (255 * s * s);
      if (full > best.full + 1e-6) best = { x: x / n, y: y / n, size: s / n, full };
    }
    if (best.full > 0.6) break;
  }
  return { x: best.x, y: best.y, size: best.size };
}
const small = (p: Pixels, w: Window): Pixels =>
  resize(w.size === 1 ? p : crop(p, Math.floor(w.x * p.width), Math.floor(w.y * p.height), Math.floor(w.size * p.width), Math.floor(w.size * p.height)), Half, Half);

/**
 * The pictures of every part in `worn` (wornMaterials), the ones already right taken as they are. `made` hears each new
 * one as it is ready. Pictures of parts that wear nothing now, or something else, go.
 */
export async function partPictures(raw: string, worn: Record<string, RenderedMaterial>, made?: (material: string, file: string) => void): Promise<Record<string, string>> {
  const dir = dirOf(raw), kept = keptPartPictures(raw), out: Record<string, string> = {};
  for (const [material, r] of Object.entries(worn)) {
    if (!r.baseColor) continue;
    const own = partPicture(raw, material);
    const from = own ? fs.statSync(own) : undefined;
    const mask = fs.existsSync(usedFile(raw, material)) ? fs.readFileSync(usedFile(raw, material)) : undefined;
    const key = createHash("sha1").update("2").update(mask ?? "").update(r.baseColor).update(from ? `${from.size}:${from.mtimeMs}` : "plain").digest("hex").slice(0, 12);
    const file = path.join(dir, `${material}.${key}.png`);
    out[material] = file;
    if (fs.existsSync(file)) continue;
    // Reading a large texture takes a moment: the window gets a turn between parts.
    await new Promise((r) => setImmediate(r));
    const used = mask && decode(mask, "image/png");
    const at = used ? fullestWindow(used) : { x: 0, y: 0, size: 1 };
    const shown = used && small(used, at);
    const now = small(decode(r.baseColor, "image/png"), at);
    const was = own ? small(decode(fs.readFileSync(own), /\.jpe?g$/i.test(own) ? "image/jpeg" : "image/png"), at) : undefined;
    const side = was ? blank(Half * 2 + Gap, Half, [0, 0, 0, 0]) : blank(Half, Half, [0, 0, 0, 0]);
    const lay = (p: Pixels, x: number) => {
      for (let y = 0; y < Half; y++) side.data.set(p.data.subarray(y * Half * 4, (y + 1) * Half * 4), (y * side.width + x) * 4);
      for (let y = 0; y < Half; y++) for (let k = 0; k < Half; k++) side.data[(y * side.width + x + k) * 4 + 3] = shown ? shown.data[(y * Half + k) * 4] : 255;
    };
    if (was) lay(was, 0);
    lay(now, was ? Half + Gap : 0);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, encodePng(side));
    made?.(material, file);
  }
  for (const f of Object.values(kept)) if (!Object.values(out).includes(f)) fs.rmSync(f, { force: true });
  return out;
}
