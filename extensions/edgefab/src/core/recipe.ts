// Weathering recipes (FMc, plan.md "FM in stages"): a part's weathering kept to use again, on any part of any prop.
//
// A recipe is what one Weather a Part takes: the kinds in layer order (weather.ts' WeatherPresets), how much, the seed
// and, if it has one, the game surface underneath. No masks: EDGEfab bakes them from each part's own shape when the
// recipe is put on it. A few starters come with EDGEfab; the modder's own live in the EDGE Library as
//
//   <name>.weathering.asset\
//     asset.json        the shared fields: format, id, name, kind "weathering", main "weathering.json", version, history, tools, license
//     weathering.json   { format, kinds, amount, seed, base?, detail, from? }
//
// The kind is in the Library's shared rules, draft 5 (EDGEbuilder #13, 2026-12-09); REDcode lists it as EDGEfab's (REDcode #47).
// No VS Code imports: the MCP server uses this too.

import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { slug } from "./config";
import { isInside, libraryAssets, safeFolder, type LibraryAsset } from "./library";
import { WeatherAmounts, WeatherBases, weatherFile, weatherRecipe, readWeather, itemOf, partOf } from "./weather";

export class RecipeError extends Error {}

/** One part's weathering, as Weather a Part takes it. */
export interface Weathering {
  /** The kinds, by id, in layer order. */
  kinds: string[];
  amount: number;
  seed: number;
  /** The game surface under the weathering (an .mltemplate path), when the recipe has one. */
  base?: string;
}

export interface WeatheringRecipe extends Weathering {
  /** In plain words: "Harbour rust". */
  title: string;
  /** What it looks like, for a tooltip. */
  detail: string;
  /** A starter that comes with EDGEfab, or one of the modder's in the Library. */
  from: "starter" | "library";
  /** For a starter, a short id; for a Library recipe, its asset.json id. */
  id: string;
  /** A Library recipe's folder and its path under the root, with `/`. */
  folder?: string;
  rel?: string;
  version?: number;
  /** Where a Library recipe was taken from: the prop, look and part. */
  took?: { prop: string; look: string; part: string };
}

const base = (id: string) => WeatherBases.find((b) => b.id === id)!.surface as string;

/** The starters: the six kinds put together as the game's own weathered props wear them (game 2.5's weathered setups:
 *  old steel under several rust layers, grime and dust in the hollows, paint worn through at the edges). */
export const StarterRecipes: WeatheringRecipe[] = [
  {
    id: "harbour-rust",
    title: "Harbour rust",
    detail: "Paint rusting at every edge, rust running down the sides, grime in the corners: a prop left out by the sea",
    kinds: ["rusty-edges", "rust-streaks", "grime"],
    amount: 0.8,
    seed: 1,
    base: base("paint"),
    from: "starter",
  },
  {
    id: "abandoned",
    title: "Abandoned",
    detail: "Old steel rusted all over, dust settled on top: years without a hand on it",
    kinds: ["rust-all-over", "dust"],
    amount: 0.8,
    seed: 1,
    base: base("steel"),
    from: "starter",
  },
  {
    id: "chipped-paint",
    title: "Chipped paint",
    detail: "Paint worn through to steel on the edges, a little rust washed down",
    kinds: ["worn-edges", "rust-streaks"],
    amount: 0.55,
    seed: 1,
    base: base("paint"),
    from: "starter",
  },
  {
    id: "lived-in",
    title: "Lived-in",
    detail: "Grime where hands and dirt gather, edges a little worn: in use every day",
    kinds: ["grime", "worn-edges"],
    amount: 0.3,
    seed: 1,
    base: base("paint"),
    from: "starter",
  },
  {
    id: "storage-dust",
    title: "Storage dust",
    detail: "Dust on everything that faces up, grime in the corners; over whatever surface the part has",
    kinds: ["dust", "grime"],
    amount: 0.55,
    seed: 1,
    from: "starter",
  },
];

/** "Rusty edges, Grime in the corners; heavy; over Painted metal". */
export function describeWeathering(w: Weathering): string {
  const kinds = w.kinds.map((k) => weatherRecipe(k)?.label ?? k).join(", ");
  const much = [...WeatherAmounts].sort((a, b) => Math.abs(a.amount - w.amount) - Math.abs(b.amount - w.amount))[0].label.toLowerCase();
  const under = w.base ? `; over ${WeatherBases.find((b) => b.surface === w.base)?.label ?? w.base.split("\\").pop()?.replace(/\.mltemplate$/, "")}` : "";
  return `${kinds}; ${much}${under}`;
}

function checkWeathering(w: Weathering): void {
  if (!w.kinds.length) throw new RecipeError("A recipe needs at least one kind of weathering.");
  for (const k of w.kinds) if (!weatherRecipe(k)) throw new RecipeError(`No weathering called ${k}.`);
  if (!(w.amount > 0 && w.amount <= 1)) throw new RecipeError("A recipe's amount is between 0 and 1.");
}

/** A Desk prop's part as it is weathered in a look, as a recipe's contents. */
export function weatheringOf(item: string, look: string, part: string): Weathering {
  const { name, raw, prepared } = itemOf(item);
  const p = partOf(prepared, part);
  const appearance = look.startsWith(`${name}_`) ? look : `${name}_${look}`;
  const entry = readWeather(raw).looks.find((l) => l.appearance === appearance);
  if (!entry) throw new RecipeError(`${name} has no look called ${look}.`);
  const parts = entry.parts[p.material];
  if (!parts?.layers.length) throw new RecipeError(`${p.name} isn't weathered in the look ${look}.`);
  return {
    kinds: parts.layers.map((l) => l.recipe),
    amount: parts.layers[0].amount,
    seed: parts.layers[0].seed,
    ...(parts.base ? { base: parts.base } : {}),
  };
}

/** A Desk prop's weathered part goes by a recipe's name from now on (after it was saved as that recipe). */
export function markRecipe(item: string, look: string, part: string, title: string): void {
  const { name, raw, prepared } = itemOf(item);
  const material = partOf(prepared, part).material;
  const appearance = look.startsWith(`${name}_`) ? look : `${name}_${look}`;
  const record = readWeather(raw);
  const entry = record.looks.find((l) => l.appearance === appearance)?.parts[material];
  if (!entry) return;
  entry.recipe = title;
  fs.writeFileSync(weatherFile(raw), JSON.stringify(record, null, 2));
}

// ---- in the Library -----------------------------------------------------------------------------------

const RecipeFile = "weathering.json";

/** A Library item of the kind weathering, read as a recipe; undefined when its weathering.json is missing or bad. */
export function readRecipe(a: LibraryAsset): WeatheringRecipe | undefined {
  try {
    const w = JSON.parse(fs.readFileSync(path.join(a.folder, RecipeFile), "utf8")) as Weathering & { detail?: string; from?: WeatheringRecipe["took"] };
    if (!Array.isArray(w.kinds) || typeof w.amount !== "number") return undefined;
    return {
      title: a.title,
      detail: w.detail ?? "",
      kinds: w.kinds,
      amount: w.amount,
      seed: typeof w.seed === "number" ? w.seed : 1,
      ...(w.base ? { base: w.base } : {}),
      from: "library",
      id: a.id ?? a.rel,
      folder: a.folder,
      rel: a.rel,
      version: a.version,
      ...(w.from ? { took: w.from } : {}),
    };
  } catch {
    return undefined;
  }
}

/** The modder's recipes in the Library. */
export function libraryRecipes(root: string): WeatheringRecipe[] {
  return libraryAssets(root, "weathering")
    .map(readRecipe)
    .filter((r): r is WeatheringRecipe => !!r)
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}

/** Every recipe on offer: the Library's first (the modder's own), then the starters. */
export function allRecipes(root?: string): WeatheringRecipe[] {
  return [...(root ? libraryRecipes(root) : []), ...StarterRecipes];
}

/** A recipe by its title, a starter's id, a Library recipe's id, or its path under the Library. */
export function findRecipe(which: string, root?: string): WeatheringRecipe {
  const k = which.trim().toLowerCase().replace(/\\/g, "/");
  const all = allRecipes(root);
  const found =
    all.find((r) => r.title.toLowerCase() === k || r.id.toLowerCase() === k || r.rel?.toLowerCase() === k) ??
    all.find((r) => r.rel?.toLowerCase().endsWith(`/${k}`) || path.posix.basename(r.rel ?? "").toLowerCase() === `${slug(k, "")}.weathering.asset`);
  if (!found) throw new RecipeError(`No weathering recipe called ${which}. There are: ${all.map((r) => r.title).join(", ")}.`);
  return found;
}

export interface SaveRecipeRequest {
  root: string;
  /** In plain words; also its folder's name. A recipe of the same name in the Library is updated, one version up. */
  title: string;
  weathering: Weathering;
  /** The Library folder for a new recipe (under the root, with `/`); "" the root. */
  folder?: string;
  detail?: string;
  /** Where it was taken from. */
  took?: WeatheringRecipe["took"];
  /** Who saved it, for the history: "EDGEfab 0.2.2". */
  tool: string;
}

export interface SaveRecipeResult {
  recipe: WeatheringRecipe;
  updated: boolean;
}

/** Save a recipe in the Library: a new item, or the same-named recipe updated in place. */
export function saveRecipe(req: SaveRecipeRequest): SaveRecipeResult {
  const root = path.resolve(req.root);
  if (!fs.existsSync(root)) throw new RecipeError(`The Library's folder is missing: ${root}`);
  const title = req.title.trim();
  const name = slug(title, "");
  if (!name) throw new RecipeError("Give the recipe a name of letters and digits.");
  checkWeathering(req.weathering);
  if (StarterRecipes.some((s) => s.title.toLowerCase() === title.toLowerCase())) throw new RecipeError(`${title} is one of EDGEfab's starters: give yours another name.`);
  const existing = libraryRecipes(root).find((r) => r.title.toLowerCase() === title.toLowerCase());
  let folder: string;
  if (existing?.folder) folder = existing.folder;
  else {
    const parent = path.join(root, ...safeFolder(req.folder).split("/").filter(Boolean));
    folder = path.join(parent, `${name}.weathering.asset`);
    for (let n = 2; fs.existsSync(folder); n++) folder = path.join(parent, `${name}_${n}.weathering.asset`);
  }
  if (!isInside(folder, root)) throw new RecipeError("That folder is outside the Library.");
  const now = new Date().toISOString();
  let asset: Record<string, unknown> = {};
  try {
    asset = JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8"));
  } catch {
    // a new recipe
  }
  const version = existing ? (existing.version ?? 1) + 1 : 1;
  const history = Array.isArray(asset.history) ? (asset.history as unknown[]) : [];
  const record = {
    format: 1,
    id: typeof asset.id === "string" ? asset.id : randomUUID(),
    // An update keeps the name as first given; a name differing only in case finds it.
    name: existing ? existing.title : title,
    kind: "weathering",
    // No game path: the shared rules name the item's own file (EDGEbuilder #13).
    main: RecipeFile,
    version,
    license: { source: "own", note: "Made with EDGEfab from the game's own surfaces: the recipe is yours; the surfaces stay the game's." },
    history: [...history, { tool: req.tool, did: existing ? `Updated, version ${version}` : "Saved as a weathering recipe", date: now }],
    tools: { ...((asset.tools as Record<string, string>) ?? {}), edgefab: req.tool.replace(/^EDGEfab /, "") },
  };
  const w = req.weathering;
  const contents = {
    format: 1,
    kinds: w.kinds,
    amount: w.amount,
    seed: w.seed,
    ...(w.base ? { base: w.base } : {}),
    detail: req.detail ?? describeWeathering(w),
    ...(req.took ? { from: req.took } : {}),
  };
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "asset.json"), JSON.stringify(record, null, 2));
  fs.writeFileSync(path.join(folder, RecipeFile), JSON.stringify(contents, null, 2));
  const saved = libraryRecipes(root).find((r) => r.folder && path.resolve(r.folder) === path.resolve(folder));
  if (!saved) throw new RecipeError("The recipe was written but can't be read back.");
  return { recipe: saved, updated: !!existing };
}
