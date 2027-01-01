// One part's game material built from the part's own picture (GM6), through EDGEmat's Match a picture (buildFromPicture,
// edgemat-core 0.6). Used by the matching pass (matchMaterials.ts) to choose, and by Add to Project to build a kept
// match again (partMaterials.ts). EDGEmat's function is found by name, so EDGEfab still builds and runs with an older
// edgemat-core, where a match says what it needs.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as edgemat from "@edgemodders/edgemat-core";
import type { bridgeOver, Library } from "@edgemodders/edgemat-core";
import type { MatchChoice } from "./partMaterials";
import type { PaintedRegion } from "./paintedOn";
import { isWear, maskId } from "./paintSort";
import { decode, encodePng, resize } from "./pixels";
import { readPrepared } from "./prepare";

type Bridge = ReturnType<typeof bridgeOver>;

/** The picture given to EDGEmat, at most this many pixels a side: its masks are 1024 at most, and Tripo's 4096² only cost time. */
const PictureSize = 1024;

/** What this needs of edgemat-core 0.6's match (its MatchResult and BuildResult, as far as they are read here). */
interface Candidate {
  surface: string;
  title: string;
  color: { name: string; plain: string; hex: string };
  newColor?: boolean;
  roughness?: { name: string };
  metal?: { name: string };
  /** The bumps preset that keeps the part as flat or as bumpy as its own normal map (EDGEmat #31; left out by a core before it). */
  bumps?: { name: string };
}
export interface BuiltMatch {
  written: string[];
  mi: string;
  setup?: string;
  notes: string[];
  match: { regions: { index: number; share: number; color: { hex: string; plain: string }; candidates: Candidate[] }[] };
  layerList: { region: number; share: number; surface: string; color?: string; newColor?: boolean }[];
  difference?: { overall: number };
  /** The picture, and what was built, side by side (a PNG in EDGEmat's cache). */
  compare?: string;
}
type Build = (bridge: Bridge, lib: Library, dir: string, archive: string, req: Record<string, unknown>, folder?: string, progress?: (line: string) => void) => Promise<BuiltMatch>;

/** What breaks up the edge of wear: even, fine grain, so it thins out as specks (paintedOn.ts `thinWear` is measured on it). */
export const WearBlend = "base\\surfaces\\microblends\\stone_quartz_01.xbm";
/** It repeats this often for each time the wear's own surface does: grain of a few millimetres on a wall. */
const WearBlendTile = 3;

export const NeedsMatch = "Matching a part to its own picture needs EDGEmat's Match a picture (edgemat-core 0.6 or later), which this EDGEfab wasn't built with.";
const builder = (): Build | undefined => (edgemat as unknown as { buildFromPicture?: Build }).buildFromPicture;
export const canMatch = () => typeof builder() === "function";

/** The game's own surface behind a copy EDGEmat made of it in a project (`<folder>\edgemat\<file>`). */
export const gameSurface = (surface: string) => surface.replace(/\\edgemat\\([^\\]+)$/i, "\\$1");

export interface BuildMatchRequest {
  /** The item's source\raw\<name>. */
  raw: string;
  archive: string;
  /** The mesh's game path in that archive. */
  mesh: string;
  /** The part, by its material. */
  material: string;
  bridge: Bridge;
  lib: Library;
  /** A kept match, built again as it was; left out, the best is found. */
  choice?: MatchChoice;
  words?: string;
  /** What is painted on it, sorted (paintedOn.ts): the main surface first. Left out, EDGEmat splits the picture itself. */
  regions?: PaintedRegion[];
  roughness?: number;
  metal?: number;
  /** Where the part uses its texture, a PNG; left out, the whole picture counts. */
  used?: Buffer;
  /** The part's own normal map as a game texture (its game path), kept under the surfaces. */
  normal?: string;
  /** Surfaces to try for a region that comes out far from the picture. */
  tries?: number;
  progress?: (line: string) => void;
}

const textureOf = (raw: string, material: string, slot: "baseColor" | "normal" | "metallicRoughness"): string | undefined => {
  const file = readPrepared(raw)?.textures.find((t) => t.material === material && t.slot === slot)?.file;
  return file && fs.existsSync(file) ? file : undefined;
};

/** The part's painted texture, as the item keeps it. */
export const partPicture = (raw: string, material: string) => textureOf(raw, material, "baseColor");
/** Its painted roughness (green) and metal (blue), when the model came with them. */
export const partFinish = (raw: string, material: string) => textureOf(raw, material, "metallicRoughness");

/** Words that say what a thing is made of, to EDGEmat's kinds of surface. */
const Kinds: [RegExp, string][] = [
  [/\b(metal\w*|steel|iron|alumini?um|brass|bronze|copper|chrome\w*|gold\w*|silver|titanium|rust\w*|tin|oil drum|barrel)\b/i, "metal"],
  [/\b(wood\w*|oak|pine|ebony|plywood|planks?|timber|log)\b/i, "wood"],
  [/\b(plastic\w*|rubber\w*|vinyl|polymer|foam|tyres?|tires?)\b/i, "plastic"],
  [/\b(fabric|cloth|leather\w*|canvas|denim|cotton|wool\w*|silk|velvet|cushions?|upholster\w*)\b/i, "fabric"],
  [/\b(concrete|cement|plaster|stucco|buildings?|houses?|walls?|walled|facade|apartments?|storefront|tower block)\b/i, "concrete"],
  [/\b(stone|marble)\b/i, "stone"],
  [/\b(bricks?)\b/i, "brick"],
  [/\b(tiles?|tiled|ceramic|porcelain)\b/i, "tile"],
  [/\b(paint\w*|enamel\w*|lacquer\w*)\b/i, "paint"],
  [/\b(carpet|rug)\b/i, "carpet"],
];
/**
 * The kinds of surface a part may take, as words for EDGEmat: what its own name says, else what the prop was asked for
 * as, else metal, paint and plastic. Without them the closest color wins whatever it is made of: a vending machine came
 * out in knitted polyester (2026-12-22).
 */
export function kindsFor(part: string, words: string[]): string {
  const said = (text: string) => Kinds.filter(([re]) => re.test(text.replace(/_/g, " "))).map(([, k]) => k);
  const own = said(part);
  const found = own.length ? own : said(words.join(" "));
  // Metal is painted as often as not.
  if (found.includes("metal") && !found.includes("paint")) found.push("paint");
  return (found.length ? [...new Set(found)] : ["metal", "paint", "plastic"]).join(" ");
}

/**
 * The part's own normal map as a game texture at the mesh's bench, where Add to Project hasn't made it: at most 2048
 * a side, to be drawn and thrown away. Answers its game path. The part's entry is EDGEmat's plain material until its
 * game material goes on.
 */
export async function benchNormal(req: { raw: string; archive: string; mesh: string; material: string; bridge: Bridge }): Promise<string | undefined> {
  const file = textureOf(req.raw, req.material, "normal");
  if (!file) return undefined;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-normal-"));
  try {
    const p = decode(fs.readFileSync(file), /\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png");
    const scale = Math.min(1, 2048 / Math.max(p.width, p.height));
    const normal = path.join(work, "normal.png");
    fs.writeFileSync(normal, encodePng(scale < 1 ? resize(p, Math.round(p.width * scale), Math.round(p.height * scale)) : p));
    // EDGEmat cuts a file name at 40 letters, so parts whose long names begin alike would write over each other's: a
    // folder of its own for each of those.
    const meshFolder = path.win32.dirname(req.mesh);
    const cut = edgemat.materialSlug(req.material).length < req.material.length;
    const folder = cut ? `${meshFolder}\\normal_${createHash("sha1").update(req.material).digest("hex").slice(0, 8)}` : meshFolder;
    const r = await edgemat.materialsFromModel(req.bridge, {
      project: { archive: req.archive, raw: path.join(path.dirname(req.archive), "raw") },
      materials: [{ name: req.material, normal }], mesh: req.mesh, folder, flipNormalGreen: true,
    });
    return normalOf(r.materials.find((m) => m.name === req.material)?.textures);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
/** The normal map among a material's textures, as EDGEmat names them. */
export const normalOf = (textures?: string[]) => textures?.find((t) => /_n\d*\.xbm$/i.test(t));

/**
 * The part's own normal map under a layered material (multilayered.mt's GlobalNormal): its seams, bolts and vents stay
 * as shapes, which a surface that repeats over the part has none of.
 */
async function keepShapes(bridge: Bridge, archive: string, mi: string, normal: string): Promise<void> {
  const file = path.join(archive, ...mi.split("\\"));
  const read = (await bridge.fileToJson(file)) as { json?: string | null };
  if (!read?.json) throw new Error("its material couldn't be read back");
  const json = JSON.parse(read.json);
  const root = json.Data.RootChunk;
  root.values = [
    ...(root.values ?? []).filter((v: Record<string, unknown>) => !("GlobalNormal" in v)),
    { $type: "rRef:ITexture", GlobalNormal: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: normal }, Flags: "Default" } },
  ];
  await bridge.fromJson(file, { json: JSON.stringify(json) });
}

/** The microblends of a built setup's layers, by their place in it: EDGEmat's `given` regions wear the plain one. */
async function blendLayers(bridge: Bridge, archive: string, setup: string, blends: (string | undefined)[]): Promise<void> {
  const file = path.join(archive, ...setup.split("\\"));
  const read = (await bridge.fileToJson(file)) as { json?: string | null };
  if (!read?.json) throw new Error("its layers couldn't be read back");
  const json = JSON.parse(read.json);
  const layers = json.Data.RootChunk.layers as Record<string, unknown>[];
  blends.forEach((blend, i) => {
    if (!blend || !layers[i]) return;
    layers[i].microblend = { DepotPath: { $type: "ResourcePath", $storage: "string", $value: blend }, Flags: "Default" };
    layers[i].mbTile = (Number(layers[i].matTile) || 1) * WearBlendTile;
    layers[i].microblendContrast = 0.5;
    layers[i].microblendNormalStrength = 0;
  });
  await bridge.fromJson(file, { json: JSON.stringify(json) });
}

export async function buildMatch(req: BuildMatchRequest): Promise<BuiltMatch> {
  const build = builder();
  if (!build) throw new Error(NeedsMatch);
  const picture = partPicture(req.raw, req.material);
  if (!picture) throw new Error("it has no painted picture to match, only a plain color");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-match-"));
  try {
    const p = decode(fs.readFileSync(picture), /\.jpe?g$/i.test(picture) ? "image/jpeg" : "image/png");
    const scale = Math.min(1, PictureSize / Math.max(p.width, p.height));
    const file = path.join(work, "picture.png");
    fs.writeFileSync(file, encodePng(scale < 1 ? resize(p, Math.round(p.width * scale), Math.round(p.height * scale)) : p));
    // The part's own bumps, so a flat part gets a flat surface (EDGEmat #31; a core before it leaves this unread).
    const normal = textureOf(req.raw, req.material, "normal");
    // A kept match keeps its own mask of what the part uses, so its regions come out as they did.
    const kept = path.join(req.raw, "game_materials", "used", `${req.material}.png`);
    const usedFile = path.join(work, "used.png");
    if (req.used) fs.writeFileSync(usedFile, req.used);
    else if (fs.existsSync(kept)) fs.copyFileSync(kept, usedFile);
    const c = req.choice;
    // The things on it as they were sorted: EDGEmat matches each from its own mask (EDGEmat #32).
    const given = c
      ? c.regions.every((r) => r.mask) ? c.regions.map((r) => ({ mask: choiceMask(req.raw, r.mask!), kind: isWear(r.painted ?? "base") ? "wear" : "paint" })) : undefined
      : req.regions?.map((r, i) => {
        const mask = path.join(work, `region${i}.png`);
        fs.writeFileSync(mask, r.mask);
        return { mask, kind: r.kind, ...(r.words ? { words: r.words } : {}) };
      });
    const built = await build(
      req.bridge, req.lib, edgemat.defaultCacheDir(), req.archive,
      {
        file, mesh: req.mesh, part: req.material, onPart: true,
        ...(fs.existsSync(usedFile) ? { used: usedFile } : {}),
        ...(normal ? { normal } : {}),
        ...(given ? { given } : {}),
        ...((c?.words ?? req.words) ? { words: c?.words ?? req.words } : {}),
        ...(req.roughness !== undefined ? { roughness: req.roughness } : {}),
        ...(req.metal !== undefined ? { metal: req.metal } : {}),
        ...(c
          ? { choices: c.regions.map((r, i) => ({ region: i + 1, surface: r.surface, ...(r.color ? { color: r.color } : {}), ...(r.roughness ? { roughness: r.roughness } : {}), ...(r.metal ? { metal: r.metal } : {}), ...(r.bumps ? { bumps: r.bumps } : {}) })) }
          : { tries: req.tries ?? 1 }),
      },
      undefined,
      req.progress ?? (() => undefined),
    );
    const blends = built.layerList.map((l) => (c ? c.regions : req.regions)?.[l.region - 1]?.microblend);
    if (built.setup && blends.some(Boolean)) await blendLayers(req.bridge, req.archive, built.setup, blends);
    if (req.normal) await keepShapes(req.bridge, req.archive, built.mi, req.normal);
    return built;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** A kept match's masks. */
export const choiceMask = (raw: string, id: string) => path.join(raw, "game_materials", "masks", `${id}.png`);

/**
 * A panel in another color is the same material as the rest of its part: painted metal beside painted metal, not the
 * plastic sheet whose color came closest (EDGEweb's run of GM8 step 10, 2026-12-29). Answers the choice with the main
 * surface in those places, in their own colors, to be built again; undefined when there is nothing to change.
 */
export function inMainSurface(c: MatchChoice, b: BuiltMatch, given?: PaintedRegion[]): MatchChoice | undefined {
  const main = c.regions[0];
  let changed = false;
  const regions = c.regions.map((r, i) => {
    const l = b.layerList[i];
    if (!i || !given?.[l.region - 1]?.same || r.surface.toLowerCase() === main.surface.toLowerCase()) return r;
    const own = b.match.regions.find((x) => x.index + 1 === l.region)?.color;
    if (!own) return r;
    changed = true;
    const { hex: _, ...rest } = r;
    return { ...rest, surface: main.surface, title: main.title, color: own.hex, colorTitle: `${own.plain}, new`, roughness: main.roughness, metal: main.metal, bumps: main.bumps };
  });
  return changed ? { ...c, regions } : undefined;
}

/** What a build chose, to keep on the Desk; `given` what it was built from, when the things on the part were sorted. */
export function choiceOf(b: BuiltMatch, words?: string, given?: PaintedRegion[]): MatchChoice {
  const regions = b.layerList.map((l) => {
    const r = b.match.regions.find((x) => x.index + 1 === l.region);
    const surface = gameSurface(l.surface);
    const from = r?.candidates.find((c) => c.surface.toLowerCase() === surface.toLowerCase());
    return {
      surface,
      title: from?.title ?? path.win32.basename(surface, ".mltemplate").replace(/_/g, " "),
      // A new color is kept as the color itself, so it is made again wherever the prop goes.
      ...(l.newColor ? { color: r?.color.hex, colorTitle: `${r?.color.plain}, new` } : l.color ? { color: l.color, colorTitle: from?.color.name === l.color ? from.color.plain : undefined } : {}),
      share: l.share,
      ...(!l.newColor && from?.color.hex ? { hex: from.color.hex } : {}),
      ...(from?.roughness ? { roughness: from.roughness.name } : {}),
      ...(from?.metal ? { metal: from.metal.name } : {}),
      ...(from?.bumps ? { bumps: from.bumps.name } : {}),
      ...(given?.[l.region - 1] ? { painted: given[l.region - 1].painted, mask: maskId(given[l.region - 1].mask), ...(given[l.region - 1].microblend ? { microblend: given[l.region - 1].microblend } : {}) } : {}),
    };
  });
  return { kind: "match", title: regions[0]?.title ?? "matched", regions, ...(words ? { words } : {}), ...(b.difference ? { difference: b.difference.overall } : {}) };
}
