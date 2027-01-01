// Game materials on a Desk prop's parts (GM1, docs/plan.md "Game materials for a made prop"): a part made by Tripo
// wears a flat painted texture; the game's own materials look better in the game where one fits, such as its polished
// steel on a steel part. The choice is made on the Desk (the owner, 2026-12-18: the Desk is where changes are tried
// before they go anywhere) and kept in the item:
//
//   source\raw\<name>\game_materials\game_materials.json   { format, parts: { <material>: choice } }
//   source\raw\<name>\game_materials\view.glb             the model with the chosen parts drawn in them
//
// A choice is one of EDGEmat's (EDGEmat #12, edgemat-core 0.4): a game surface (an .mltemplate in a one-layer setup,
// with a color, tiling, roughness, metal and bumps as its presets name them) or a game material (.mi) as it is. Add to
// Project puts them on through EDGEmat's core (useSurface, useGameMaterial), and so do Add to Library and the Shadow
// Box's preview, which build through Add to Project. The model's own textures stay in the item untouched: taking a
// choice off puts the part back on them.

import * as fs from "node:fs";
import * as path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  bridgeOver, composeMaterial, defaultCacheDir, searchMicroblends, describeSurface, findSurface, nearestColors, parseColor, plainColorName, CloseColor, gameMaterials, materialFit, renderMaterials, searchGameMaterials, searchTemplates,
  useGameMaterial, useSurface, type BridgeCall, type Library, type RenderedMaterial, type Template,
} from "@edgemodders/edgemat-core";
import { isGameItem } from "./gameRecord";
import type { DrawnDecal } from "./drawnDecals";
import { withDrawing } from "./drawings";
import { SortSize, type PaintKind, type Where } from "./paintSort";
import { dropOldLive, keepLive, liveOf, readLive, withLive } from "./liveMaterial";
import { crop, decode, encodePng, resize, type Pixels } from "./pixels";
import { quiet } from "./quiet";
import { ensureLibrary } from "./vehicle";
import { itemOf, partOf } from "./weather";
import { putEdited } from "./editedFiles";
import { benchNormal, buildMatch } from "./matchBuild";

export class PartMaterialError extends Error {}

/** A game surface on a part, in a one-layer setup. Its presets by name, as EDGEmat's setup editor shows them. */
export interface SurfaceChoice {
  kind: "surface";
  /** The .mltemplate's game path. */
  surface: string;
  /** In plain words, for lists. */
  title: string;
  /** A color preset's name, or words or #rrggbb (the surface's closest); left out, the surface's own. */
  color?: string;
  /** The color in plain words, when it is one of the surface's presets. */
  colorTitle?: string;
  /**
   * The exact color (a #rrggbb in `color`), made on a copy of the surface in the project (EDGEmat's New colors,
   * edgemat-core 0.5): only kept when the surface has nothing close to it.
   */
  newColor?: boolean;
  /** How many times the surface repeats across the part's UV square; left out, from the part's size. */
  tile?: number;
  roughness?: string;
  metal?: string;
  bumps?: string;
}

/** A game material (.mi) as it is. */
export interface GameMiChoice {
  kind: "game";
  mi: string;
  title: string;
  /** Put on although it doesn't suit any shape (materialFit's why). */
  force?: boolean;
}

/** One surface in a worn material: its game path, its title, and a color (a preset's name, or #rrggbb made new). */
export interface ComposeSurface {
  surface: string;
  title: string;
  color?: string;
  colorTitle?: string;
}

/** A layer of wear over the base: how much of the part it covers, in EDGEmat's words ("patches", "light wear"...). */
export interface ComposeWear extends ComposeSurface {
  coverage: string;
  /** The game's microblend that places it, for a coverage short of "all" (EDGEmat needs one). */
  microblend?: string;
}

/**
 * A worn material (EDGEmat's composeMaterial on the part itself, edgemat-core 0.5): a base surface over the whole part
 * and wear over it, such as painted metal with rust in patches and dust as light wear. Colors no surface has close
 * are made on copies of the surfaces.
 */
export interface ComposeChoice {
  kind: "compose";
  title: string;
  base: ComposeSurface;
  layers: ComposeWear[];
}

/** One color region of a part's own picture and the surface it was given, largest region first. */
export interface MatchedRegion extends ComposeSurface {
  /** Its share of the part's picture, 0 to 1. */
  share: number;
  roughness?: string;
  metal?: string;
  /** How strong the surface's own bumps are: a flat part's surface is flattened (EDGEmat #31). */
  bumps?: string;
  /** Its color as it shows, #rrggbb, when `color` is a preset's name: for a swatch only. */
  hex?: string;
  /** What it was taken for on the part, when the part's things were sorted first (GM8, paintedOn.ts). */
  painted?: PaintKind;
  /** Its mask then, a PNG in game_materials\\masks named by its content, so the match builds again as it was. */
  mask?: string;
  /** The game's microblend that breaks up its edge (matchBuild.ts); left out, the game's plain one. */
  microblend?: string;
}

/**
 * A material matched to the part's own picture (GM6; EDGEmat's buildFromPicture, edgemat-core 0.6): each color region
 * of the painted texture a game surface, placed by masks made from the picture. Kept as the choices, not the files: the
 * same picture and choices build it again in any project.
 */
export interface MatchChoice {
  kind: "match";
  title: string;
  regions: MatchedRegion[];
  /** Words every surface had to fit, such as "metal painted". */
  words?: string;
  /** How far it is from the picture, as EDGEmat measures it (mean OKLab distance: under 0.02 looks the same, over 0.1 clearly differs). */
  difference?: number;
  /** The drawings on the part (graffiti, labels), as one mask in game_materials\\masks: what goes over it as a decal. */
  drawing?: string;
  /** Those swapped for one of the game's own decals (decalSwap.ts); empty when each swapped one was left out. */
  decals?: SwappedDecal[];
}

/** A drawing on a part, swapped for one of the game's own decals: which drawing, and what goes in its place. */
export interface SwappedDecal {
  /** The drawing's mask and the decal's picture laid into the part's texture (for a 3D view), in game_materials\\masks. */
  spot: string;
  overlay: string;
  /** How large, against what just fits the drawing's place. */
  scale: number;
  decal: Pick<DrawnDecal, "mi" | "title" | "world" | "box" | "width" | "height">;
}

/** One layer of an edited material: its number in the setup, its surface and color as they show. */
export interface EditedLayer extends ComposeSurface {
  layer: number;
  hex?: string;
  /** Its share of the part, 0 to 1. */
  share?: number;
}

/**
 * A material edited layer by layer in EDGEmat (GM7), from any of the others but a game .mi. Kept as its files
 * (editedFiles.ts), since no choices build it again; `layers` says what shows, the largest first.
 */
export interface EditedChoice {
  kind: "edited";
  title: string;
  layers: EditedLayer[];
  /** The drawings on the part, carried from the match it was edited from (MatchChoice.drawing). */
  drawing?: string;
  decals?: SwappedDecal[];
  /** Its folder under edited_materials. */
  files: string;
}

/** EDGEmat's coverage words, from most to least. */
export const CoverageWords = ["all", "most", "half", "patches", "light wear", "scratches", "specks"] as const;

/** The microblend a coverage gets unless one is named (game 2.5's names, in EDGEmat's library). */
export const DefaultMicroblends: Record<string, string> = {
  most: "dirt_stains", half: "dirt_stains", patches: "dirt_stains", "light wear": "edgewear_01", scratches: "scratches_random_01", specks: "spots_small",
};

/** Microblends worth offering for wear, in plain words. */
export const WearPatterns: { name: string; plain: string }[] = [
  { name: "dirt_stains", plain: "stains" },
  { name: "damp_stains_a", plain: "damp stains" },
  { name: "paint_patches", plain: "patches" },
  { name: "paint_chips", plain: "chips" },
  { name: "edgewear_01", plain: "worn edges" },
  { name: "scratches_random_01", plain: "scratches" },
  { name: "paint_scratches", plain: "paint scratches" },
  { name: "spots_small", plain: "small spots" },
  { name: "dots_01", plain: "dots" },
];

export type PartChoice = (SurfaceChoice | GameMiChoice | ComposeChoice | MatchChoice | EditedChoice) & {
  /** When, and who chose: "You", or an assistant's name. */
  set: string;
  by: string;
  /** Why it was chosen, in plain words, when an assistant chose it. */
  why?: string;
};

export interface PartMaterials {
  format: 1;
  /** By the part's material name (the prop's name, then the part's). */
  parts: Record<string, PartChoice>;
  /** Parts the modder locked, by material: what they wear stays, a game material or their own picture, until unlocked. */
  locked?: string[];
}

export const isLocked = (r: PartMaterials, material: string) => !!r.locked?.includes(material);

export const partMaterialsDir = (raw: string) => path.join(raw, "game_materials");
export const partMaterialsFile = (raw: string) => path.join(partMaterialsDir(raw), "game_materials.json");
export const partMaterialsView = (raw: string) => path.join(partMaterialsDir(raw), "view.glb");

export function readPartMaterials(raw: string): PartMaterials {
  try {
    const r = JSON.parse(fs.readFileSync(partMaterialsFile(raw), "utf8")) as PartMaterials;
    if (r && typeof r.parts === "object") return { format: 1, parts: r.parts, ...(Array.isArray(r.locked) && r.locked.length ? { locked: r.locked } : {}) };
  } catch {
    // none yet
  }
  return { format: 1, parts: {} };
}

/** Removes a file or folder; one held open (a 3D tab showing it, on Windows) is left, the choice itself still made. */
function tryRemove(target: string): boolean {
  try {
    fs.rmSync(target, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

export function writePartMaterials(raw: string, r: PartMaterials): void {
  if (!Object.keys(r.parts).length) {
    if (!tryRemove(partMaterialsDir(raw))) {
      tryRemove(partMaterialsFile(raw));
      tryRemove(partMaterialsView(raw));
    }
    if (!r.locked?.length) return;
  }
  fs.mkdirSync(partMaterialsDir(raw), { recursive: true });
  fs.writeFileSync(partMaterialsFile(raw), JSON.stringify(r, null, 2));
}

/** Rename on the Desk: the parts' material names take the new name too (make.ts renameInside). */
export function renamePartMaterials(raw: string, renamed: (s: string) => string): void {
  const r = readPartMaterials(raw);
  if (!Object.keys(r.parts).length && !r.locked) return;
  writePartMaterials(raw, { format: 1, parts: Object.fromEntries(Object.entries(r.parts).map(([m, c]) => [renamed(m), c])), ...(r.locked ? { locked: r.locked.map(renamed) } : {}) });
  // A match's masks of what each part uses (GM6), and its colors under its drawings (GM8), are named by the parts too.
  for (const dir of ["used", "bare", "bare_finish"].map((d) => path.join(partMaterialsDir(raw), d))) if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
    const to = `${renamed(path.basename(f, ".png"))}.png`;
    if (to !== f) fs.renameSync(path.join(dir, f), path.join(dir, to));
  }
  // The view names its materials by the parts: drawn again by the next change.
  tryRemove(partMaterialsView(raw));
}

/** A choice in plain words: "polished steel, dark grey". */
export function plainChoice(c: PartChoice | SurfaceChoice | GameMiChoice | ComposeChoice | MatchChoice | EditedChoice): string {
  if (c.kind === "game") return `${c.title} (a game material)`;
  const one = (s: ComposeSurface) => [s.title, s.colorTitle ?? s.color].filter(Boolean).join(", ");
  if (c.kind === "match" || c.kind === "edited") {
    // The two largest say what it is; the rest are counted.
    const of: ComposeSurface[] = c.kind === "match" ? c.regions : c.layers;
    const rest = of.length - 2;
    // The surface's name without its file's numbers: "enameled", not "enameled hq 01 30".
    const plain = (s: ComposeSurface) => one({ ...s, title: s.title.replace(/\s+(hq|\d{2,})\b/gi, "") || s.title });
    return `${of.slice(0, 2).map(plain).join(" with ")}${rest > 0 ? ` and ${rest} more` : ""} (${c.kind === "match" ? "matched" : "edited"})`;
  }
  const pattern = (m?: string) => (m ? `, ${WearPatterns.find((p) => p.name === m)?.plain ?? m.replace(/_/g, " ")}` : "");
  if (c.kind === "compose") return `${one(c.base)}, with ${c.layers.map((l) => `${one(l)} (${l.coverage}${pattern(l.microblend)})`).join(" and ")}`;
  return [c.title, c.colorTitle ?? c.color, c.tile ? `${c.tile} repeats` : undefined].filter(Boolean).join(", ");
}

function deskProp(item: string): { name: string; raw: string; prepared: ReturnType<typeof itemOf>["prepared"] } {
  const it = itemOf(item);
  if (isGameItem(it.raw)) throw new PartMaterialError(`${it.name} is a game prop: its parts wear the game's materials already. Weather a Part changes their look.`);
  return it;
}

// ---- what can go on a part ------------------------------------------------------------------------------------------

export interface SurfaceFound {
  surface: string;
  title: string;
  category: string;
  group: string;
  /**
   * Its color presets, its own first: the game's name, in plain words, and a swatch. Many surfaces share the game's
   * palette of about 900 presets, so only the first 12 are listed, and `nearest` answers the closest to a color asked.
   */
  colors: { name: string; plain: string; hex: string }[];
  /** How many presets it has in all. */
  colorCount: number;
  /** With `near`: its presets closest to that color, closest first, with how far each is (0 the same). */
  nearest?: { name: string; plain: string; hex: string; distance: number }[];
}

export interface MaterialFound {
  mi: string;
  title: string;
  base: string;
  glow: boolean;
  glass: boolean;
}

function surfaceFound(t: Template, near?: string): SurfaceFound {
  const info = describeSurface(t);
  const all = info.colors.map((c) => ({ name: c.name, plain: c.plain, hex: c.hex }));
  const first = info.defaultColor?.name;
  const target = near ? parseColor(near) : undefined;
  return {
    surface: t.path, title: t.title, category: t.category, group: t.group,
    colors: [...all.filter((c) => c.name === first), ...all.filter((c) => c.name !== first)].slice(0, 12),
    colorCount: all.length,
    ...(target ? { nearest: nearestColors(info, target, 6).map((c) => ({ name: c.name, plain: c.plain, hex: c.hex, distance: +c.distance.toFixed(3) })) } : {}),
  };
}

async function library(call: BridgeCall, log: (line: string) => void): Promise<Library> {
  const { lib, error } = await ensureLibrary(bridgeOver(call), log);
  if (!lib) throw new PartMaterialError(`EDGEmat's library of the game's surfaces couldn't be read: ${error ?? "it isn't built"}. Opening EDGEmat once builds it.`);
  return lib;
}

/**
 * The game's surfaces and materials that fit some words ("polished steel", "rubber", "brushed aluminium"), for a
 * person picking or an assistant matching. Surfaces come from EDGEmat's library; materials (.mi) from EDGEmat's list
 * of those that suit any shape, read from the game once per version (about a minute the first time).
 */
export async function findPartMaterials(req: { words: string; call: BridgeCall; materials?: boolean; near?: string; limit?: number; log?: (line: string) => void }): Promise<{ surfaces: SurfaceFound[]; materials: MaterialFound[] }> {
  const log = req.log ?? (() => undefined);
  const limit = req.limit ?? 12;
  const lib = await library(req.call, log);
  const surfaces = searchTemplates(lib, req.words).slice(0, limit).map((t) => surfaceFound(t, req.near));
  let materials: MaterialFound[] = [];
  if (req.materials !== false) {
    const list = await gameMaterials(bridgeOver(req.call), defaultCacheDir(), (done, of) => done % 500 === 0 && log(`  reading the game's materials ${done}/${of}`));
    materials = searchGameMaterials(list, req.words, limit).map((m) => ({ mi: m.path, title: m.name, base: m.base, glow: m.glow, glass: m.glass }));
  }
  return { surfaces, materials };
}

// ---- choosing ------------------------------------------------------------------------------------------------------

export interface ChooseRequest {
  /** The Desk item's folder. */
  item: string;
  /** The part, by its plain name or its material's. */
  part: string;
  /** A game surface (its path, name or words) or a game .mi; undefined takes the part's choice off. */
  surface?: string;
  color?: string;
  tile?: number;
  roughness?: string;
  metal?: string;
  bumps?: string;
  mi?: string;
  force?: boolean;
  /** With a surface and a color the surface has nothing close to: that exact color, on a copy of the surface. */
  exact?: boolean;
  /** A worn material: a base surface and wear layers, each a surface (path or words) with an optional color. */
  compose?: { base: { surface: string; color?: string }; layers: { surface: string; color?: string; coverage?: string; microblend?: string }[] };
  call?: BridgeCall;
  by?: string;
  why?: string;
  log?: (line: string) => void;
}

/** One surface by its path, name or words; words fitting several are refused, naming them. */
function surfaceOf(lib: Library, words: string, what: string): Template {
  const found = findSurface(lib, words);
  if (found.template) return found.template;
  if (!found.candidates.length) throw new PartMaterialError(`No game surface fits "${words}" for ${what}. Try other words, such as "steel", "rust", "dirt" or "paint".`);
  throw new PartMaterialError(`"${words}" fits ${found.candidates.length} surfaces for ${what}; give one by its path: ${found.candidates.slice(0, 8).map((c) => `${c.title} (${c.path})`).join("; ")}.`);
}

/**
 * A color for a surface: a preset by its name or plain words is kept as the surface names it; words or #rrggbb take the
 * closest preset, kept by name so the game gets exactly that one, or with `exact` and nothing close (EDGEmat's
 * CloseColor), the exact color made on a copy of the surface.
 */
function colorFor(t: Template, color: string | undefined, exact: boolean): { color: { color?: string; colorTitle?: string; newColor?: boolean }; notes: string[] } {
  const notes: string[] = [];
  const want = color?.trim().toLowerCase();
  if (!want) return { color: {}, notes };
  const info = describeSurface(t);
  const named = info.colors.find((c) => c.name.toLowerCase() === want || c.plain.toLowerCase() === want);
  if (named) return { color: { color: named.name, colorTitle: named.plain }, notes };
  const target = parseColor(color!);
  if (!target) {
    notes.push(`${t.title} has no color called "${color}": the closest of its own is used.`);
    return { color: { color }, notes };
  }
  const close = nearestColors(info, target, 1)[0];
  if (exact && (!close || close.distance > CloseColor)) {
    const hexOf = `#${target.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
    notes.push(`${t.title} has nothing close to ${color}${close ? ` (its closest, ${close.plain} ${close.hex}, is too far)` : ""}: that color is made on a copy of the surface.`);
    return { color: { color: hexOf, colorTitle: `${plainColorName(target)}, exact`, newColor: true }, notes };
  }
  if (!close) return { color: { color }, notes };
  notes.push(`${t.title}'s closest color to ${color} is ${close.plain} (${close.hex}).`);
  return { color: { color: close.name, colorTitle: close.plain }, notes };
}

/**
 * The color a part keeps on the surface put under its weathering: its own painted color, the surface's closest or, with
 * none close, made new. Without it painted metal comes out in the surface's own white, whatever the prop's color
 * (EDGEweb's run of FMa in the game, 2026-12-29). Undefined for a bare metal, which shows its own.
 */
export async function colorUnderWear(req: { surface: string; painted: string; call: BridgeCall; log?: (line: string) => void }): Promise<{ color?: string; newColor?: boolean; plain?: string } | undefined> {
  if (/[\\/]metal[\\/]/i.test(req.surface)) return undefined;
  const t = findSurface(await library(req.call, req.log ?? (() => undefined)), req.surface).template;
  if (!t) return undefined;
  const c = colorFor(t, req.painted, true).color;
  return { color: c.color, ...(c.newColor ? { newColor: true } : {}), ...(c.colorTitle ? { plain: c.colorTitle } : {}) };
}

export interface ChooseResult {
  part: string;
  material: string;
  /** What it wears now; undefined: the model's own texture. */
  chosen?: PartChoice;
  /** When the words fit several surfaces: nothing is chosen, these are the ones to pick from. */
  candidates?: SurfaceFound[];
  notes: string[];
}

/** Gives a part a game surface or material, or takes it off. Checked against the game first; nothing is drawn here. */
export async function choosePartMaterial(req: ChooseRequest): Promise<ChooseResult> {
  const log = req.log ?? (() => undefined);
  const { raw, prepared } = deskProp(req.item);
  const { name: part, material } = partOf(prepared, req.part);
  const record = readPartMaterials(raw);
  if (isLocked(record, material)) throw new PartMaterialError(lockedWords(part));
  const notes: string[] = [];
  if (!req.surface && !req.mi && !req.compose) {
    const had = record.parts[material];
    delete record.parts[material];
    writePartMaterials(raw, record);
    if (had) tryRemove(partMaterialsView(raw));
    return { part, material, notes: had ? [`${part} is back on the model's own texture.`] : [`${part} had no game material.`] };
  }
  if ([req.surface, req.mi, req.compose].filter(Boolean).length > 1) throw new PartMaterialError("Give one of: a surface, a material (.mi), or a worn material (compose).");
  if (!req.call) throw new PartMaterialError("REDbridge is needed to check the game's surfaces and materials.");
  const stamp = { set: new Date().toISOString(), by: req.by ?? "You", ...(req.why ? { why: req.why } : {}) };
  let chosen: PartChoice;
  if (req.surface) {
    const lib = await library(req.call, log);
    const found = findSurface(lib, req.surface);
    if (!found.template) {
      if (!found.candidates.length) throw new PartMaterialError(`No game surface fits "${req.surface}". Try other words, such as "steel", "rubber", "plastic" or "leather".`);
      return { part, material, candidates: found.candidates.slice(0, 12).map((c) => surfaceFound(c, req.color)), notes: [`"${req.surface}" fits ${found.candidates.length} surfaces: pick one by its name or path.`] };
    }
    const t = found.template;
    const c = colorFor(t, req.color, !!req.exact);
    notes.push(...c.notes);
    chosen = {
      kind: "surface", surface: t.path, title: t.title,
      ...c.color, ...(req.tile ? { tile: req.tile } : {}),
      ...(req.roughness ? { roughness: req.roughness } : {}), ...(req.metal ? { metal: req.metal } : {}), ...(req.bumps ? { bumps: req.bumps } : {}),
      ...stamp,
    };
  } else if (req.compose) {
    const lib = await library(req.call, log);
    if (!req.compose.layers?.length) throw new PartMaterialError("A worn material needs at least one layer of wear over its base.");
    if (req.compose.layers.length > 4) throw new PartMaterialError("A worn material takes four layers of wear at most.");
    const one = (s: { surface: string; color?: string }, what: string): ComposeSurface => {
      const t = surfaceOf(lib, s.surface, what);
      // A color no surface has close is made new for a worn material (composeMaterial's newColors), so exact by default.
      const c = colorFor(t, s.color, true);
      notes.push(...c.notes);
      return { surface: t.path, title: t.title, ...c.color };
    };
    const base = one(req.compose.base, "its base");
    const layers = req.compose.layers.map((l, i) => {
      const cov = (l.coverage ?? "patches").trim().toLowerCase();
      if (!(CoverageWords as readonly string[]).includes(cov) && !/^\d+(\.\d+)?%?$/.test(cov)) throw new PartMaterialError(`"${l.coverage}" isn't a coverage: say ${CoverageWords.join(", ")}, or a percentage.`);
      // Short of all, EDGEmat places a layer by a microblend: the one named, else the coverage's own.
      let microblend: string | undefined;
      if (cov !== "all" && cov !== "100%") {
        const want = (l.microblend ?? DefaultMicroblends[cov] ?? "dirt_stains").trim();
        // By its name or path in the library's list; else words naming one (searchMicroblends splits names into words).
        const norm = want.toLowerCase().replace(/\s+/g, "_");
        const words = searchMicroblends(lib, want.replace(/_/g, " "));
        const hit = lib.microblends.find((m) => m.name.toLowerCase() === norm || m.path.toLowerCase() === want.toLowerCase()) ?? (words.length === 1 ? words[0] : undefined);
        if (!hit) throw new PartMaterialError(`No microblend called "${want}" for wear layer ${i + 1}. Some: ${WearPatterns.map((p) => p.name).join(", ")}.`);
        microblend = hit.name;
      }
      return { ...one(l, `wear layer ${i + 1}`), coverage: cov, ...(microblend ? { microblend } : {}) };
    });
    chosen = { kind: "compose", title: base.title, base, layers, ...stamp };
  } else {
    const mi = req.mi!.replace(/\//g, "\\");
    if (!/\.mi$/i.test(mi)) throw new PartMaterialError(`${req.mi} is not a game material: give an .mi's game path.`);
    const fit = await materialFit(bridgeOver(req.call), mi);
    if (!fit.fits && !req.force) throw new PartMaterialError(`${path.win32.basename(mi)} doesn't suit a made part: ${fit.why}`);
    if (!fit.fits) notes.push(`Put on although ${fit.why}`);
    chosen = { kind: "game", mi, title: path.win32.basename(mi, ".mi").replace(/_/g, " "), ...(req.force ? { force: true } : {}), ...stamp };
  }
  record.parts[material] = chosen;
  writePartMaterials(raw, record);
  return { part, material, chosen, notes };
}

// ---- into a project (Add to Project's step) --------------------------------------------------------------------------

/** What Add to Project put on each part, in its record, so the next add knows a part it gave a material. */
export interface AppliedPart {
  mi: string;
  title: string;
  files: string[];
}

/**
 * The Desk's choices on a project's copy of the prop's mesh: each part's entry pointed at its game material, the
 * files EDGEmat writes for a surface beside the mesh (`<mesh folder>\materials`). A part that can't take its choice
 * stays on the model's texture, said in a note.
 */
export async function applyPartMaterials(req: {
  raw: string;
  archive: string;
  mesh: string;
  materials: string[];
  partName: (material: string) => string;
  call: BridgeCall;
  /** Only these parts' choices, by material; left out, all of them. */
  only?: string[];
  /** The model's normal maps as game textures, by material, when the project has them; made for a match otherwise. */
  normals?: Record<string, string | undefined>;
  log?: (line: string) => void;
}): Promise<{ applied: Record<string, AppliedPart>; notes: string[] }> {
  const log = req.log ?? (() => undefined);
  const choices = Object.fromEntries(Object.entries(readPartMaterials(req.raw).parts).filter(([m]) => !req.only || req.only.includes(m)));
  const applied: Record<string, AppliedPart> = {};
  const notes: string[] = [];
  for (const m of Object.keys(choices)) if (!req.materials.includes(m)) notes.push(`A game material was chosen for ${req.partName(m)}, which the model no longer has: left out.`);
  const todo = Object.entries(choices).filter(([m]) => req.materials.includes(m));
  if (!todo.length) return { applied, notes };
  const bridge = bridgeOver(req.call);
  let lib: Library | undefined;
  let libError: string | undefined;
  if (todo.some(([, c]) => c.kind !== "game" && c.kind !== "edited")) {
    const got = await ensureLibrary(bridge, log);
    lib = got.lib;
    libError = got.error;
  }
  for (const [material, c] of todo) {
    const part = req.partName(material);
    log(`Putting ${plainChoice(c)} on ${part}`);
    try {
      let r: { written: string[]; mi: string; notes: string[] };
      if (c.kind === "surface") {
        if (!lib) throw new Error(`EDGEmat's library of the game's surfaces couldn't be read (${libError ?? "not built"})`);
        r = await useSurface(bridge, lib, req.archive, req.mesh, material, { surface: c.surface, color: c.color, newColor: c.newColor, tile: c.tile, roughness: c.roughness, metal: c.metal, bumps: c.bumps }, undefined, defaultCacheDir());
      } else if (c.kind === "compose") {
        if (!lib) throw new Error(`EDGEmat's library of the game's surfaces couldn't be read (${libError ?? "not built"})`);
        // On the part itself (every appearance that uses it); the raw folder isn't used by edgemat-core 0.5.
        r = await composeMaterial(bridge, lib, defaultCacheDir(), req.archive, path.join(path.dirname(req.archive), "raw"), {
          mesh: req.mesh, part: material, onPart: true,
          base: { surface: c.base.surface, color: c.base.color },
          layers: c.layers.map((l) => ({ surface: l.surface, color: l.color, coverage: l.coverage, microblend: l.microblend })),
        });
      } else if (c.kind === "match") {
        if (!lib) throw new Error(`EDGEmat's library of the game's surfaces couldn't be read (${libError ?? "not built"})`);
        const normal = req.normals?.[material] ?? (await benchNormal({ raw: req.raw, archive: req.archive, mesh: req.mesh, material, bridge }));
        r = await buildMatch({ raw: req.raw, archive: req.archive, mesh: req.mesh, material, bridge, lib, choice: c, normal });
      } else if (c.kind === "edited") {
        const normal = async () => req.normals?.[material] ?? (await benchNormal({ raw: req.raw, archive: req.archive, mesh: req.mesh, material, bridge }));
        r = await putEdited({ raw: req.raw, archive: req.archive, mesh: req.mesh, material, bridge, choice: c, normal });
      } else {
        r = await useGameMaterial(bridge, req.archive, req.mesh, material, c.mi, { force: c.force });
      }
      applied[material] = { mi: r.mi, title: plainChoice(c), files: r.written };
      for (const n of r.notes) notes.push(`${part}: ${n}`);
    } catch (e) {
      notes.push(`${part} stays on the model's texture: its game material (${plainChoice(c)}) couldn't go on: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { applied, notes };
}

// ---- seeing it on the Desk -------------------------------------------------------------------------------------------

/** glTF's one picture for shine: roughness in green, metal in blue (as gameView.ts draws a game prop). */
function shineMap(r: RenderedMaterial): Buffer | undefined {
  const rough = r.roughness ? decode(r.roughness, "image/png") : undefined;
  const metal = r.metalness ? decode(r.metalness, "image/png") : undefined;
  const size = rough ?? metal;
  if (!size) return undefined;
  const fit = (p: typeof rough) => (p && (p.width !== size.width || p.height !== size.height) ? resize(p, size.width, size.height) : p);
  const a = fit(rough), b = fit(metal);
  const data = new Uint8Array(size.width * size.height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = a ? a.data[i] : 178;
    data[i + 2] = b ? b.data[i] : 0;
    data[i + 3] = 255;
  }
  return encodePng({ width: size.width, height: size.height, data });
}

/**
 * The model with its chosen parts drawn in their game materials, as EDGEmat renders them from the files Add to
 * Project wrote (`mesh`, on disk in a project, such as the Shadow Box's preview project). The other parts keep the
 * model's own textures. Written to the item's game_materials\view.glb.
 */
export async function drawPartMaterials(req: { raw: string; view: string; mesh: string; call: BridgeCall; work: string; log?: (line: string) => void }): Promise<{ view: string; drawn: string[]; plain: string[]; notes: string[] }> {
  const log = req.log ?? (() => undefined);
  const choices = readPartMaterials(req.raw).parts;
  const names = Object.keys(choices);
  const notes: string[] = [];
  let made: Record<string, RenderedMaterial> = {};
  if (names.length) {
    try {
      const bridge = bridgeOver(req.call);
      const { lib } = await ensureLibrary(bridge, log);
      log("Drawing the game materials");
      made = await renderMaterials(bridge, lib, req.work, { mesh: req.mesh, materials: names }, (l) => log(`  ${l}`));
      for (const [m, r] of Object.entries(made)) made[m] = withDrawing(req.raw, names.find((n) => n.toLowerCase() === m.toLowerCase()) ?? m, r);
    } catch (e) {
      notes.push(`The game materials couldn't be drawn: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      fs.rmSync(req.work, { recursive: true, force: true });
    }
  }
  return paintParts({ raw: req.raw, view: req.view, made, names, notes });
}

/** The model with `names`' parts wearing their rendered game materials (`made`), written to the item's view.glb. */
export async function paintParts(req: { raw: string; view: string; made: Record<string, RenderedMaterial>; names: string[]; notes?: string[] }): Promise<{ view: string; drawn: string[]; plain: string[]; notes: string[] }> {
  const { names } = req;
  const notes = req.notes ?? [];
  const byName = new Map(Object.entries(req.made).map(([k, r]) => [k.toLowerCase(), r]));
  const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(req.view);
  const drawn: string[] = [], plain: string[] = [], keys: string[] = [];
  const texture = (name: string, png: Uint8Array) => doc.createTexture(name).setImage(new Uint8Array(png)).setMimeType("image/png");
  for (const mat of doc.getRoot().listMaterials()) {
    const name = mat.getName();
    if (!names.includes(name)) continue;
    const r = byName.get(name.toLowerCase());
    if (!r?.baseColor) {
      plain.push(name);
      continue;
    }
    // The part's own pictures go; the game material's take their place.
    mat.setBaseColorTexture(texture(`${name}_game_color`, r.baseColor)).setBaseColorFactor([1, 1, 1, 1]);
    mat.setNormalTexture(r.normal ? texture(`${name}_game_normal`, r.normal) : null);
    const shine = shineMap(r);
    if (shine) mat.setMetallicRoughnessTexture(texture(`${name}_game_shine`, shine)).setRoughnessFactor(1).setMetallicFactor(1);
    else mat.setMetallicRoughnessTexture(null).setRoughnessFactor(0.6).setMetallicFactor(0);
    mat.setOcclusionTexture(null);
    const live = liveOf(r);
    const key = live && keepLive(req.raw, live);
    if (key) keys.push(key);
    mat.setExtras({ ...mat.getExtras(), edgefabLive: key ?? "" });
    drawn.push(name);
  }
  for (const t of doc.getRoot().listTextures()) if (!t.listParents().some((p) => p.propertyType === "Material")) t.dispose();
  const out = partMaterialsView(req.raw);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
  dropOldLive(req.raw, keys);
  if (plain.length) notes.push(plain.length === 1 ? "One part's game material couldn't be drawn, so the 3D view shows its own texture there; in the game it wears the game material." : `${plain.length} parts' game materials couldn't be drawn, so the 3D view shows their own textures there; in the game they wear the game materials.`);
  return { view: out, drawn, plain, notes };
}

/**
 * The game materials the prop's parts wear, as last drawn (game_materials\view.glb), by material: EDGEmat's maps
 * again, and its live material where it made one, to put on the model in an open 3D view without drawing them anew.
 */
export async function wornMaterials(raw: string): Promise<Record<string, RenderedMaterial>> {
  const file = partMaterialsView(raw);
  const chosen = readPartMaterials(raw).parts;
  const out: Record<string, RenderedMaterial> = {};
  if (!Object.keys(chosen).length || !fs.existsSync(file)) return out;
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(file);
  const grey = (p: Pixels, channel: number) => {
    const data = new Uint8Array(p.width * p.height * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = data[i + 2] = p.data[i + channel];
      data[i + 3] = 255;
    }
    return encodePng({ width: p.width, height: p.height, data });
  };
  for (const mat of doc.getRoot().listMaterials()) {
    const name = mat.getName();
    const color = mat.getBaseColorTexture();
    // Only what paintParts drew: a part it couldn't draw wears the model's own picture there.
    if (!chosen[name] || !color?.getImage() || color.getName() !== `${name}_game_color`) continue;
    const shine = mat.getMetallicRoughnessTexture()?.getImage();
    const p = shine ? decode(shine, "image/png") : undefined;
    const normal = mat.getNormalTexture()?.getImage();
    out[name] = withLive({
      baseColor: color.getImage()!, ...(normal ? { normal } : {}),
      ...(p ? { roughness: grey(p, 1), metalness: grey(p, 2) } : {}),
      fidelity: "approximate",
    } as RenderedMaterial, readLive(raw, mat.getExtras().edgefabLive));
  }
  return out;
}

/** A GLB's own JSON, without reading its pictures and shapes; undefined when it isn't one. */
export function glbJson<T>(file: string): T | undefined {
  let fd: number | undefined;
  try {
    // A GLB starts with its JSON: 12 bytes of header, then that part's length and type.
    fd = fs.openSync(file, "r");
    const head = Buffer.alloc(20);
    fs.readSync(fd, head, 0, 20, 0);
    const json = Buffer.alloc(head.readUInt32LE(12));
    fs.readSync(fd, json, 0, json.length, 20);
    return JSON.parse(json.toString("utf8")) as T;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Whether the prop's game materials were last drawn before their live materials were kept with them: drawn again, they show sharp. */
export function drawnBeforeLive(raw: string): boolean {
  const g = glbJson<{ materials?: { name?: string; extras?: Record<string, unknown> }[]; images?: { name?: string }[]; textures?: { name?: string }[] }>(partMaterialsView(raw));
  const drawn = new Set([...(g?.images ?? []), ...(g?.textures ?? [])].map((x) => x.name));
  return (g?.materials ?? []).some((m) => drawn.has(`${m.name}_game_color`) && m.extras?.edgefabLive === undefined);
}

export const lockedWords = (part: string) => `${part} is locked, so its material stays as it is. Unlock it to change it.`;

/** Locks a part, so nothing changes what it wears, or unlocks it. */
export function lockPart(item: string, part: string, locked: boolean): { part: string; material: string } {
  const { raw, prepared } = deskProp(item);
  const { name, material } = partOf(prepared, part);
  const r = readPartMaterials(raw);
  const left = (r.locked ?? []).filter((m) => m !== material && prepared.materials.includes(m));
  if (locked) left.push(material);
  writePartMaterials(raw, { format: 1, parts: r.parts, ...(left.length ? { locked: left } : {}) });
  return { part: name, material };
}

/** A part back on its own picture, the other parts' game materials kept as they were drawn: nothing is drawn anew. */
export async function keepOwnPicture(item: string, part: string): Promise<{ part: string; material: string }> {
  const { raw, prepared } = deskProp(item);
  const { name, material } = partOf(prepared, part);
  const worn = await wornMaterials(raw);
  const record = readPartMaterials(raw);
  if (isLocked(record, material)) throw new PartMaterialError(lockedWords(name));
  if (!record.parts[material]) return { part: name, material };
  delete record.parts[material];
  delete worn[material];
  writePartMaterials(raw, record);
  tryRemove(partMaterialsView(raw));
  // With one missing (its view was never drawn), Open in 3D draws them all again when asked.
  const left = Object.keys(record.parts);
  if (left.length && left.every((m) => worn[m]) && prepared.view) await paintParts({ raw, view: prepared.view, made: worn, names: left });
  return { part: name, material };
}

// ---- the parts as an assistant needs them to match (GM4) -------------------------------------------------------------

/** One part of a Desk prop, read from its model and textures, for a person or an assistant choosing its game material. */
export interface PartLook {
  name: string;
  material: string;
  /** Its share of the model's surface, 0 to 1, and its triangles at full detail. */
  share?: number;
  triangles: number;
  /** Its own size in metres. */
  size: { width: number; height: number; depth: number };
  /** The average color of its painted texture where the part uses it, #rrggbb, and how much it varies (0 even to 1 wild). */
  color: string;
  variation: number;
  /** Tripo's metal and roughness maps averaged over the part (0 to 1); undefined when the model has none. */
  metal?: number;
  roughness?: number;
  /** The part by itself, drawn with its painted texture from the front and from three quarters, as a PNG (only when asked). */
  picture?: Buffer;
  /** Its painted texture, cropped to where the part uses it, the rest blacked out, as a PNG (only when asked). */
  texture?: Buffer;
  /** Where the part uses its texture, white on black, 512 square (only when asked): EDGEmat's `used`. */
  used?: Buffer;
  /** Where each place of its texture lies on the model (only when asked, with `used`), worked out when called. */
  where?: () => Where;
  /** What it wears now; undefined: the model's own texture. */
  chosen?: PartChoice;
  /** The modder locked it: what it wears stays. */
  locked?: boolean;
}

export interface Tri {
  /** Three corners, x y z each, in the model's space (glTF: Y up, the prop's front towards -Z). */
  p: number[];
  uv?: number[];
  /** Its material's painted texture and color factor (linear, glTF's). */
  look?: { tex?: Pixels; factor: number[]; through?: boolean };
}

/** One view of a drawing. */
export interface DrawView {
  /** Degrees round the model from its front, and up (below 0 looks down on it). */
  yaw: number;
  pitch: number;
  /** What to look at, and how many metres across the picture is; the whole of it otherwise. */
  at?: [number, number, number];
  across?: number;
}
const TwoViews: DrawView[] = [{ yaw: 0, pitch: 0 }, { yaw: -35, pitch: -22 }];

/**
 * Triangles drawn plainly in software (no GPU), one view beside another, `size` square each: a part from the front (the
 * prop's -Z) and from three quarters to its left and above, unless other views are asked for. Its painted texture
 * (nearest texel) under a light from the upper left; the background dark grey. Good enough to tell what a part is and
 * how it's painted, not a look render.
 */
export const drawPart = (geo: Tri[], size: number, views: DrawView[] = TwoViews): Buffer => encodePng(drawTris(geo, size, views, [38, 40, 43, 255]));

/** `icon`: lit from where the picture is seen, and what is see-through (glass, a decal round its picture) let through. */
function drawTris(geo: Tri[], size: number, views: DrawView[], behind: number[], icon = false): Pixels {
  const wide = size * views.length;
  const img = new Uint8Array(wide * size * 4);
  for (let i = 0; i < img.length; i += 4) img.set(behind, i);
  const light = (() => {
    const l = icon ? [0.3, 0.6, -0.75] : [-0.45, 0.6, -0.65];
    const n = Math.hypot(...l);
    return l.map((x) => x / n);
  })();
  views.forEach((how, view) => {
    const yaw = (how.yaw * Math.PI) / 180, pitch = (how.pitch * Math.PI) / 180;
    // Turned about Y, then tipped; seen along +Z from -Z, so the
    // screen's right is the model's -X.
    const turn = (x: number, y: number, z: number): number[] => {
      const x1 = x * Math.cos(yaw) - z * Math.sin(yaw), z1 = x * Math.sin(yaw) + z * Math.cos(yaw);
      const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch), z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
      return [-x1, y2, z2];
    };
    const pts = geo.map((t) => [turn(t.p[0], t.p[1], t.p[2]), turn(t.p[3], t.p[4], t.p[5]), turn(t.p[6], t.p[7], t.p[8])]);
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const tri of pts) for (const [x, y] of tri) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    if (x0 === Infinity) return;
    if (how.at && how.across) {
      const [cx, cy] = turn(...how.at), h = how.across / 2;
      [x0, y0, x1, y1] = [cx - h, cy - h, cx + h, cy + h];
    }
    const scale = (size * 0.9) / Math.max(x1 - x0, y1 - y0, 1e-6);
    const ox = view * size + size / 2 - ((x0 + x1) / 2) * scale, oy = size / 2 + ((y0 + y1) / 2) * scale;
    const depth = new Float32Array(size * size).fill(Infinity);
    pts.forEach((tri, ti) => {
      const s = tri.map(([x, y, z]) => [ox + x * scale, oy - y * scale, z]);
      // The face's light, on either side (Tripo's parts are often open sheets).
      const u = [tri[1][0] - tri[0][0], tri[1][1] - tri[0][1], tri[1][2] - tri[0][2]];
      const v = [tri[2][0] - tri[0][0], tri[2][1] - tri[0][1], tri[2][2] - tri[0][2]];
      const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(...nrm) || 1;
      const shade = 0.35 + 0.65 * Math.abs((nrm[0] * light[0] + nrm[1] * light[1] + nrm[2] * light[2]) / len);
      const d = (s[1][1] - s[2][1]) * (s[0][0] - s[2][0]) + (s[2][0] - s[1][0]) * (s[0][1] - s[2][1]);
      if (Math.abs(d) < 1e-9) return;
      const bx0 = Math.max(view * size, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), bx1 = Math.min(view * size + size - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0])));
      const by0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), by1 = Math.min(size - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
      const uv = geo[ti].uv;
      for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const a = ((s[1][1] - s[2][1]) * (px - s[2][0]) + (s[2][0] - s[1][0]) * (py - s[2][1])) / d;
          const b = ((s[2][1] - s[0][1]) * (px - s[2][0]) + (s[0][0] - s[2][0]) * (py - s[2][1])) / d;
          const c = 1 - a - b;
          if (a < 0 || b < 0 || c < 0) continue;
          const z = a * s[0][2] + b * s[1][2] + c * s[2][2];
          const at = y * size + (x - view * size);
          if (z >= depth[at]) continue;
          const factor = geo[ti].look?.factor ?? [0.7, 0.7, 0.7, 1];
          const tex = geo[ti].look?.tex;
          let through = icon && geo[ti].look?.through ? factor[3] : 1;
          let rgb = factor.slice(0, 3).map((f) => 255 * Math.pow(f, 1 / 2.2));
          if (tex && uv) {
            const tu = a * uv[0] + b * uv[2] + c * uv[4], tv = a * uv[1] + b * uv[3] + c * uv[5];
            const tx = Math.min(tex.width - 1, Math.max(0, Math.floor((tu - Math.floor(tu)) * tex.width)));
            const ty = Math.min(tex.height - 1, Math.max(0, Math.floor((tv - Math.floor(tv)) * tex.height)));
            const k = (ty * tex.width + tx) * 4;
            rgb = [0, 1, 2].map((q) => tex.data[k + q] * Math.pow(factor[q], 1 / 2.2));
            if (through < 1 || (icon && geo[ti].look?.through)) through *= tex.data[k + 3] / 255;
          }
          const out = (y * wide + x) * 4, under = (img[out + 3] / 255) * (1 - through), all = through + under;
          if (all <= 0) continue;
          if (through > 0.5) depth[at] = z;
          img.set([0, 1, 2].map((q) => (Math.min(255, rgb[q] * shade) * through + img[out + q] * under) / all).concat(all * 255), out);
        }
      }
    });
  });
  return { width: wide, height: size, data: img };
}

/** A model by itself on nothing, `size` square, for an item's icon: from three quarters, its edges smooth. */
export async function iconOf(file: string, size: number): Promise<Pixels> {
  const fine = 4, big = drawTris((await trianglesOf(file)).sort((a, b) => Number(!!a.look?.through) - Number(!!b.look?.through)), size * fine, [{ yaw: -35, pitch: -22 }], [0, 0, 0, 0], true), data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0, 0];
    for (let v = 0; v < fine; v++) for (let u = 0; u < fine; u++) {
      const k = ((y * fine + v) * big.width + x * fine + u) * 4, a = big.data[k + 3] / 255;
      for (let c = 0; c < 3; c++) sum[c] += big.data[k + c] * a;
      sum[3] += a;
    }
    if (sum[3]) data.set([sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], (sum[3] / (fine * fine)) * 255], (y * size + x) * 4);
  }
  return { width: size, height: size, data };
}

/** The triangles a material's primitives cover in UV space, as a mask `size` square (1 where the part uses the texture). */
export function uvMask(tris: number[][], size: number): Uint8Array {
  const mask = new Uint8Array(size * size);
  for (const [ax, ay, bx, by, cx, cy] of tris) {
    const p = [ax, ay, bx, by, cx, cy].map((v) => v * size);
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(p[0], p[2], p[4]))), Math.min(size - 1, Math.ceil(Math.max(p[0], p[2], p[4])))];
    const [y0, y1] = [Math.max(0, Math.floor(Math.min(p[1], p[3], p[5]))), Math.min(size - 1, Math.ceil(Math.max(p[1], p[3], p[5])))];
    const d = (p[3] - p[5]) * (p[0] - p[4]) + (p[4] - p[2]) * (p[1] - p[5]);
    if (Math.abs(d) < 1e-12) continue;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const a = ((p[3] - p[5]) * (px - p[4]) + (p[4] - p[2]) * (py - p[5])) / d;
        const b = ((p[5] - p[1]) * (px - p[4]) + (p[0] - p[4]) * (py - p[5])) / d;
        // A little slack, so thin islands still count.
        if (a >= -0.02 && b >= -0.02 && a + b <= 1.04) mask[y * size + x] = 1;
      }
    }
  }
  return mask;
}

/** How near a pixel's middle a part's surface has to be to touch it, in pixels. */
const Touch = 0.75;
/** Where each pixel of a part's texture lies on the model, for sortPaint. */
function whereOn(tris: Tri[]): Where {
  const S = SortSize, pos = new Float32Array(S * S * 3), facing = new Uint8Array(S * S).fill(255), at = new Float32Array(S * S * 2), on = new Uint8Array(S * S), piece = new Int32Array(S * S), off = new Float32Array(S * S).fill(Touch);
  // Triangles that share a corner of the texture are one piece of it.
  const up = Int32Array.from(tris, (_, t) => t), corner = new Map<string, number>();
  const root = (t: number): number => { while (up[t] !== t) t = up[t] = up[up[t]]; return t; };
  tris.forEach(({ uv }, t) => { for (let o = 0; uv && o < 6; o += 2) { const k = `${Math.round(uv[o] * 65536)},${Math.round(uv[o + 1] * 65536)}`, was = corner.get(k); if (was === undefined) corner.set(k, t); else up[root(t)] = root(was); } });
  for (const [t, { p, uv }] of tris.entries()) {
    if (!uv) continue;
    const [e, f] = [3, 6].map((o) => [0, 1, 2].map((k) => p[o + k] - p[k])), c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const k = c.reduce((m, v, x) => (Math.abs(v) > Math.abs(c[m]) ? x : m), 0), way = k * 2 + (c[k] < 0 ? 1 : 0);
    const q = uv.map((v) => v * S), d = (q[3] - q[5]) * (q[0] - q[4]) + (q[4] - q[2]) * (q[1] - q[5]);
    if (Math.abs(d) < 1e-9) continue;
    const span = (o: number) => [Math.max(0, Math.floor(Math.min(q[o], q[o + 2], q[o + 4])) - 1), Math.min(S - 1, Math.ceil(Math.max(q[o], q[o + 2], q[o + 4])) + 1)];
    const [x0, x1] = span(0), [y0, y1] = span(1), slack = 1 / Math.sqrt(Math.abs(d));
    // How far each corner is from the side across from it, in pixels.
    const tall = [[2, 4], [4, 0], [0, 2]].map(([m, o]) => Math.abs(d) / Math.max(1e-6, Math.hypot(q[m] - q[o], q[m + 1] - q[o + 1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const a = ((q[3] - q[5]) * (x + 0.5 - q[4]) + (q[4] - q[2]) * (y + 0.5 - q[5])) / d, b = ((q[5] - q[1]) * (x + 0.5 - q[4]) + (q[0] - q[4]) * (y + 0.5 - q[5])) / d, r = 1 - a - b;
      const i = y * S + x;
      const [da, db, dr] = [a * tall[0], b * tall[1], r * tall[2]], away = Math.max(0, -da, -db, -dr);
      if (away < off[i]) {
        off[i] = away;
        on[i] = away ? 1 : 2;
        piece[i] = root(t);
        const w = [a, b, r].map((v) => Math.max(0.05, v)), sum = w[0] + w[1] + w[2];
        for (let o = 0; o < 2; o++) at[i * 2 + o] = Math.max(0, Math.min(1, (w[0] * uv[o] + w[1] * uv[2 + o] + w[2] * uv[4 + o]) / sum));
      }
      // One it lies in goes before one it only touches.
      if (Math.min(a, b, r) < (facing[i] < 6 ? 0 : -slack)) continue;
      for (let o = 0; o < 3; o++) pos[i * 3 + o] = a * p[o] + b * p[3 + o] + r * p[6 + o];
      facing[i] = way;
    }
  }
  return { pos, facing, uv: at, on, piece };
}

/** A mask as a picture, white where it is 1. */
function maskPicture(mask: Uint8Array, size: number): Buffer {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i] ? 255 : 0;
    data.set([v, v, v, 255], i * 4);
  }
  return encodePng({ width: size, height: size, data });
}

const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

/**
 * Each part of a Desk prop as its model and textures show it (GM4): size, triangles, the painted color it averages and
 * how much it varies, Tripo's metal and roughness, and with `pictures` the part's own texture as a PNG, `pictureSize`
 * square (default 384), blacked out where the part doesn't use it, so an assistant sees what the part is painted as.
 * Read offline from the item; nothing is changed.
 */
export async function describeParts(item: string, opts: { pictures?: boolean; pictureSize?: number; used?: boolean } = {}): Promise<PartLook[]> {
  const { raw, prepared } = deskProp(item);
  const file = prepared.view && fs.existsSync(prepared.view) ? prepared.view : prepared.glb;
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(file);
  const choices = readPartMaterials(raw).parts;
  const size = opts.pictureSize ?? 384;
  const out: PartLook[] = [];
  for (const material of prepared.materials) {
    const info = prepared.parts?.find((p) => p.material === material);
    const name = info?.name ?? (material.startsWith(`${path.basename(raw)}_`) ? material.slice(path.basename(raw).length + 1) : material);
    const mat = doc.getRoot().listMaterials().find((m) => m.getName() === material);
    // Its full-detail geometry (LOD 1, or all of it in a GLB without levels): the box and the UV triangles.
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const tris: number[][] = [];
    const geo: Tri[] = [];
    let triangles = 0;
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh || /_LOD_[248]$/i.test(mesh.getName() || node.getName())) continue;
      const world = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMaterial() !== mat) continue;
        const pos = prim.getAttribute("POSITION");
        const uv = prim.getAttribute("TEXCOORD_0");
        const idx = prim.getIndices();
        if (!pos) continue;
        const v = [0, 0, 0];
        const wp: number[][] = [];
        for (let i = 0; i < pos.getCount(); i++) {
          pos.getElement(i, v);
          const w = [0, 1, 2].map((r) => world[r] * v[0] + world[4 + r] * v[1] + world[8 + r] * v[2] + world[12 + r]);
          wp.push(w);
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], w[k]);
            hi[k] = Math.max(hi[k], w[k]);
          }
        }
        const n = idx ? idx.getCount() : pos.getCount();
        triangles += n / 3;
        const a = [0, 0], b = [0, 0], c = [0, 0];
        for (let t = 0; t + 2 < n; t += 3) {
          const [i0, i1, i2] = idx ? [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)] : [t, t + 1, t + 2];
          if (uv) {
            uv.getElement(i0, a);
            uv.getElement(i1, b);
            uv.getElement(i2, c);
            tris.push([a[0], a[1], b[0], b[1], c[0], c[1]]);
          }
          geo.push({ p: [...wp[i0], ...wp[i1], ...wp[i2]], uv: uv ? [a[0], a[1], b[0], b[1], c[0], c[1]] : undefined });
        }
      }
    }
    const box = lo[0] === Infinity ? { width: 0, height: 0, depth: 0 } : { width: +(hi[0] - lo[0]).toFixed(3), height: +(hi[1] - lo[1]).toFixed(3), depth: +(hi[2] - lo[2]).toFixed(3) };

    // The painted color, averaged where the part uses its texture (its factor alone without one).
    const factor = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
    const colorTex = mat?.getBaseColorTexture();
    // glTF's factor is linear and the picture isn't: brought to the picture's before the two are multiplied.
    const tint = factor.slice(0, 3).map((f) => Math.pow(f, 1 / 2.2));
    let color = hex(tint.map((f) => 255 * f));
    let variation = 0;
    let picture: Buffer | undefined, texture: Buffer | undefined, used: Buffer | undefined;
    let pix: Pixels | undefined;
    if (colorTex?.getImage()) {
      pix = decode(colorTex.getImage()!, colorTex.getMimeType());
      // Where the part is on its texture (glTF's UVs run top to bottom like the picture's rows): the picture is cropped
      // to that, so a part using a corner of a shared texture still fills it.
      const M = 512;
      const full = tris.length ? uvMask(tris, M) : new Uint8Array(M * M).fill(1);
      if (opts.used) used = maskPicture(full, M);
      let [bx0, by0, bx1, by1] = [M, M, -1, -1];
      for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (full[y * M + x]) [bx0, by0, bx1, by1] = [Math.min(bx0, x), Math.min(by0, y), Math.max(bx1, x), Math.max(by1, y)];
      if (bx1 < 0) [bx0, by0, bx1, by1] = [0, 0, M - 1, M - 1];
      const cx = Math.floor((bx0 / M) * pix.width), cy = Math.floor((by0 / M) * pix.height);
      const cw = Math.max(1, Math.ceil(((bx1 + 1) / M) * pix.width) - cx), ch = Math.max(1, Math.ceil(((by1 + 1) / M) * pix.height) - cy);
      const scale = size / Math.max(cw, ch);
      const w = Math.max(1, Math.round(cw * scale)), h = Math.max(1, Math.round(ch * scale));
      const small = resize(crop(pix, cx, cy, cw, ch), w, h);
      // The mask at the crop's pixels, read from the whole texture's.
      const mask = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const mx = Math.min(M - 1, Math.floor(((cx + ((x + 0.5) / w) * cw) / pix.width) * M));
          const my = Math.min(M - 1, Math.floor(((cy + ((y + 0.5) / h) * ch) / pix.height) * M));
          mask[y * w + x] = full[my * M + mx];
        }
      }
      const sum = [0, 0, 0], sq = [0, 0, 0];
      let count = 0;
      for (let i = 0; i < w * h; i++) {
        if (!mask[i]) {
          small.data.set([0, 0, 0, 255], i * 4);
          continue;
        }
        for (let k = 0; k < 3; k++) {
          const c = small.data[i * 4 + k] * tint[k];
          sum[k] += c;
          sq[k] += c * c;
        }
        count++;
      }
      if (count) {
        const mean = sum.map((s) => s / count);
        color = hex(mean);
        variation = +Math.min(1, Math.sqrt(sq.reduce((n, s, k) => n + s / count - mean[k] * mean[k], 0) / 3) / 64).toFixed(2);
      }
      if (opts.pictures) texture = encodePng(small);
    }
    for (const t of geo) t.look = { tex: pix, factor };
    if (opts.pictures) picture = drawPart(geo, size);
    // Tripo's ORM: roughness in green, metal in blue, times the factors.
    let metal: number | undefined, roughness: number | undefined;
    const orm = mat?.getMetallicRoughnessTexture();
    if (orm?.getImage()) {
      const o = resize(decode(orm.getImage()!, orm.getMimeType()), 128, 128);
      const mask = tris.length ? uvMask(tris, 128) : new Uint8Array(128 * 128).fill(1);
      let r = 0, m = 0, count = 0;
      for (let i = 0; i < 128 * 128; i++) {
        if (!mask[i]) continue;
        r += o.data[i * 4 + 1] / 255;
        m += o.data[i * 4 + 2] / 255;
        count++;
      }
      if (count) {
        roughness = +((r / count) * (mat?.getRoughnessFactor() ?? 1)).toFixed(2);
        metal = +((m / count) * (mat?.getMetallicFactor() ?? 1)).toFixed(2);
      }
    } else if (mat) {
      roughness = +mat.getRoughnessFactor().toFixed(2);
      metal = +mat.getMetallicFactor().toFixed(2);
    }
    out.push({ name, material, share: info?.share, triangles, size: box, color, variation, metal, roughness, ...(picture ? { picture } : {}), ...(texture ? { texture } : {}), ...(used ? { used, where: () => whereOn(geo) } : {}), ...(choices[material] ? { chosen: choices[material] } : {}), ...(isLocked(readPartMaterials(raw), material) ? { locked: true } : {}) });
  }
  return out;
}

/**
 * A whole model drawn as drawPart draws one part (front and three quarters), every material with its own texture: to
 * look at a Desk prop, or its game materials' view, without the game or REDcode. Full detail only.
 */
export async function drawModel(file: string, size = 384): Promise<Buffer> {
  return drawPart(await trianglesOf(file), size);
}

/** A model's triangles at full detail, each with its material's color, to draw. */
export async function trianglesOf(file: string): Promise<Tri[]> {
  const doc = await new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).read(file);
  const looks = new Map<unknown, Tri["look"]>();
  const lookOf = (mat: ReturnType<NonNullable<ReturnType<typeof doc.getRoot>>["listMaterials"]>[number] | null): Tri["look"] => {
    if (!mat) return undefined;
    if (!looks.has(mat)) {
      const t = mat.getBaseColorTexture();
      looks.set(mat, { tex: t?.getImage() ? decode(t.getImage()!, t.getMimeType()) : undefined, factor: mat.getBaseColorFactor(), through: mat.getAlphaMode() !== "OPAQUE" });
    }
    return looks.get(mat);
  };
  const geo: Tri[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || /_LOD_[248]$/i.test(mesh.getName() || node.getName())) continue;
    const world = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const uv = prim.getAttribute("TEXCOORD_0");
      const idx = prim.getIndices();
      const look = lookOf(prim.getMaterial());
      const v = [0, 0, 0];
      const wp: number[][] = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        wp.push([0, 1, 2].map((r) => world[r] * v[0] + world[4 + r] * v[1] + world[8 + r] * v[2] + world[12 + r]));
      }
      const n = idx ? idx.getCount() : pos.getCount();
      const a = [0, 0], b = [0, 0], c = [0, 0];
      for (let t = 0; t + 2 < n; t += 3) {
        const [i0, i1, i2] = idx ? [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)] : [t, t + 1, t + 2];
        if (uv) {
          uv.getElement(i0, a);
          uv.getElement(i1, b);
          uv.getElement(i2, c);
        }
        geo.push({ p: [...wp[i0], ...wp[i1], ...wp[i2]], uv: uv ? [a[0], a[1], b[0], b[1], c[0], c[1]] : undefined, look });
      }
    }
  }
  return geo;
}
