// Weathering over a game material (GM8c: a clean prop is matched first, then rust and dirt go on as the game's own). A
// part matched on the Desk wears several of the game's surfaces, each cut by a mask, and its own normal map. A look
// that weathers it keeps all of them: the material's own masks first, then the weathering's, in one mask set, for
// EDGEmat's layerPart with `keep` (its #25). Read from what Add to Project just wrote, so the look follows the
// material the part wears now.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { decode, encodePng, type Pixels } from "./pixels";
import { upscale } from "./weather";

type Value = Record<string, unknown>;
/** The largest a mask set is made, in pixels a side. */
const Largest = 2048;

const pathOf = (x: unknown): string | undefined => {
  const p = (x as { DepotPath?: { $value?: unknown } | string } | undefined)?.DepotPath;
  const v = typeof p === "string" ? p : p?.$value;
  return typeof v === "string" && v ? v : undefined;
};

/** A file's root, from the project when it is there, else from the game. */
async function rootOf(call: BridgeCall, archive: string, gamePath: string): Promise<Record<string, any>> {
  const file = onDisk(archive, gamePath);
  const r = (await (fs.existsSync(file) ? call("cr2w.fileToJson", { file }) : call("cr2w.toJson", { path: gamePath }))) as { json?: string | null };
  if (!r?.json) throw new Error(`${path.win32.basename(gamePath)} couldn't be read`);
  return JSON.parse(r.json).Data.RootChunk;
}

/** What a material says along its chain, the nearest first: its setup, masks and normal map. */
export async function layersOf(call: BridgeCall, archive: string, mi: string): Promise<{ setup?: string; mask?: string; normal?: string; layers: number }> {
  let setup: string | undefined, mask: string | undefined, normal: string | undefined;
  let at: string | undefined = mi;
  for (let i = 0; i < 8 && at && /\.mi$/i.test(at); i++) {
    const root: Record<string, any> = await rootOf(call, archive, at);
    for (const v of (root.values ?? []) as Value[]) {
      setup ??= pathOf(v.MultilayerSetup);
      mask ??= pathOf(v.MultilayerMask);
      normal ??= pathOf(v.GlobalNormal);
    }
    at = pathOf({ DepotPath: root.baseMaterial?.DepotPath });
  }
  return { setup, mask, normal, layers: setup ? ((await rootOf(call, archive, setup)).layers ?? []).length : 0 };
}

/** The first `count` pictures of a mask set, the project's own or the game's. */
async function masksOf(call: BridgeCall, archive: string, mask: string, count: number): Promise<Pixels[]> {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-masks-"));
  try {
    const from = path.join(work, "archive"), to = path.join(work, "raw");
    const file = onDisk(from, mask);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.mkdirSync(to, { recursive: true });
    if (fs.existsSync(onDisk(archive, mask))) fs.copyFileSync(onDisk(archive, mask), file);
    else await call("archive.extract", { path: mask, outFile: file });
    const done = (await call("project.export", { file, archiveDir: from, rawDir: to, options: null })) as { written?: string[] };
    const list = (done.written ?? []).find((w) => w.toLowerCase().endsWith(".masklist"));
    if (!list) throw new Error("its masks couldn't be read");
    const listFile = onDisk(to, list);
    const files = fs.readFileSync(listFile, "utf8").split(/\r?\n/).filter(Boolean).map((f) => onDisk(path.dirname(listFile), f));
    if (files.length < count) throw new Error(`its material has ${count} layers and its mask set ${files.length}`);
    return files.slice(0, count).map((f) => decode(fs.readFileSync(f), "image/png"));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Puts a layered material's own masks before a look's weathering masks, in the project's raw folder: `list` is the
 * look's .masklist there (its first picture an empty base), `material` names its files. All at one size, which
 * REDbridge's import needs: the largest of them, so a match's shapes stay sharp. Answers how many layers came first.
 */
export async function putMasksUnder(req: { call: BridgeCall; archive: string; list: string; material: string; setup: { mask?: string; layers: number } }): Promise<{ own: number; files: string[] }> {
  const { list, material } = req;
  const dir = path.dirname(list);
  const weathering = fs.readFileSync(list, "utf8").split(/\r?\n/).filter(Boolean).slice(1).map((f) => decode(fs.readFileSync(onDisk(dir, f)), "image/png"));
  // One surface all over needs no mask of its own: white.
  const white: Pixels = { width: 1, height: 1, data: new Uint8Array(4).fill(255) };
  const own = req.setup.layers === 1 || !req.setup.mask ? [white] : await masksOf(req.call, req.archive, req.setup.mask, req.setup.layers);
  const size = Math.min(Largest, Math.max(...[...own, ...weathering].map((p) => Math.max(p.width, p.height))));
  const folder = path.join(dir, `${material}_layers`);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const names = [...own, ...weathering].map((p, i) => {
    const name = `${material}_layers/${material}_${i}.png`;
    fs.writeFileSync(path.join(dir, name), encodePng(p.width === size && p.height === size ? p : upscale(p, size)));
    return name;
  });
  fs.writeFileSync(list, `${names.join("\n")}\n`);
  return { own: own.length, files: names.map((n) => path.join(dir, n)) };
}

/** A look's layered material with the part's own normal map under it: its seams, bolts and vents stay as shapes. */
export async function putNormalUnder(call: BridgeCall, archive: string, mi: string, normal: string): Promise<void> {
  const file = path.isAbsolute(mi) ? mi : onDisk(archive, mi);
  const r = (await call("cr2w.fileToJson", { file })) as { json?: string | null };
  if (!r?.json) throw new Error("its material couldn't be read back");
  const json = JSON.parse(r.json);
  const root = json.Data.RootChunk;
  root.values = [
    ...((root.values ?? []) as Value[]).filter((v) => !("GlobalNormal" in v)),
    { $type: "rRef:ITexture", GlobalNormal: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: normal }, Flags: "Default" } },
  ];
  await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(json) });
}
