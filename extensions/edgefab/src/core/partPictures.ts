// The small picture on a part's row in the 3D view: the picture that was painted on it beside what it wears now. Made
// from what the prop keeps (the part's own texture, and its game material as last drawn), so it is right after every
// change: a match, an edit in EDGEmat, a decal swapped, a material chosen by hand, a window reload. A match's own
// comparison (EDGEmat's) is only of that match, and an edit left the row with none (the owner, 2026-12-25).
//
// Kept in game_materials\pictures\<material>.<key>.png, the key being what it was made from.

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import type { RenderedMaterial } from "@edgemodders/edgemat-core";
import { partPicture } from "./matchBuild";
import { partMaterialsDir } from "./partMaterials";
import { blank, decode, encodePng, resize, type Pixels } from "./pixels";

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

const small = (p: Pixels): Pixels => resize(p, Half, Half);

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
    const key = createHash("sha1").update(r.baseColor).update(from ? `${from.size}:${from.mtimeMs}` : "plain").digest("hex").slice(0, 12);
    const file = path.join(dir, `${material}.${key}.png`);
    out[material] = file;
    if (fs.existsSync(file)) continue;
    // Reading a large texture takes a moment: the window gets a turn between parts.
    await new Promise((r) => setImmediate(r));
    const now = small(decode(r.baseColor, "image/png"));
    const was = own ? small(decode(fs.readFileSync(own), /\.jpe?g$/i.test(own) ? "image/jpeg" : "image/png")) : undefined;
    const side = was ? blank(Half * 2 + Gap, Half, [0, 0, 0, 0]) : blank(Half, Half, [0, 0, 0, 0]);
    const lay = (p: Pixels, x: number) => {
      for (let y = 0; y < Half; y++) side.data.set(p.data.subarray(y * Half * 4, (y + 1) * Half * 4), (y * side.width + x) * 4);
      for (let y = 0; y < Half; y++) for (let k = 0; k < Half; k++) side.data[(y * side.width + x + k) * 4 + 3] = 255;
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
