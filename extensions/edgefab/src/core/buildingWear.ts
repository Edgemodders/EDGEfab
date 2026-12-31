// FSc, a building's weathering in its plan (plan.md, "Buildings"; the owner's yes, 2026-12-30): which kinds there are,
// how the game's kits wear each surface, and the words for them. FM's six kinds and its recipes work here too, so a
// recipe of the modder's goes on a prop and on a building; three kinds are a building's own. Where the weathering goes
// is baked from the building's shape in buildingWeather.ts. No VS Code imports.

import type { WeatheringRecipe } from "./recipe";
import { WeatherAmounts } from "./weather";

/** A building's weathering, as its plan holds it: the same plan always gives the same dirt. */
export interface BuildingWeathering {
  /** The kinds, by id, in layer order. */
  kinds: string[];
  /** 0 to 1. */
  amount: number;
  seed: number;
  /** The recipe it came from, by its name. */
  recipe?: string;
}

/** How strongly each rule puts a kind on a building, 0 to 1. */
export interface BuildingWhere {
  /** Corners, ledges' and frames' edges. */
  edges?: number;
  /** Where walls meet ledges and frames, and in recesses. */
  crevices?: number;
  /** What looks up. */
  tops?: number;
  /** Below ledges and edges, running down. */
  streaks?: number;
  patches?: number;
  /** The foot of the walls, up from the street. */
  foot?: number;
}

/** A layer as the game's kits wear the surface, in metres, since each kit's textures have their own scale. */
export interface BuildingWearLayer {
  /** The surface repeats each so many metres. */
  tile: number;
  opacity: number;
  /** A color preset of the surface; the surface's own when it hasn't it. */
  color?: string;
  microblend: string;
  mbTile: number;
  contrast: number;
  mbNormal?: number;
  /** The mask at its strongest, 0 to 1. Under 1 the microblend shows through and breaks the layer up, as in the kits. */
  most: number;
}

export interface BuildingKind {
  id: string;
  label: string;
  detail: string;
  surface: string;
  where: BuildingWhere;
  /** How much of it shows where the wall's own surface is metal, and where it is anything else. */
  metal: number;
  other: number;
  wear: BuildingWearLayer;
}

const surface = (p: string) => `base\\surfaces\\materials\\${p}.mltemplate`;
const blend = (p: string) => `base\\surfaces\\microblends\\${p}.xbm`;

/**
 * The surfaces, tilings and microblends are the ones the kits' own setups wear (eleven kits read, game 2.5): grime with
 * leaks running down each 2 to 5 m, damaged concrete behind a cracked edge, rust with a scraped one.
 */
export const BuildingKinds: BuildingKind[] = [
  {
    id: "peeling",
    label: "Peeling walls",
    detail: "Paint and plaster come off in patches, down to old concrete",
    surface: surface("concrete\\concrete_old\\concrete_old_damage_01_300"),
    where: { patches: 1, edges: 0.6, foot: 0.45 },
    metal: 0,
    other: 1,
    wear: { tile: 1.6, opacity: 1, color: "537dea_null", microblend: blend("cracks_concrete"), mbTile: 1.6, contrast: 0.2, mbNormal: -1, most: 0.8 },
  },
  {
    id: "worn-edges",
    label: "Worn edges",
    detail: "Corners, ledges and frames knocked down to rough concrete",
    surface: surface("concrete\\concrete_rough\\concrete_rough_damaged_01_300"),
    where: { edges: 1, patches: 0.12 },
    metal: 0.25,
    other: 1,
    wear: { tile: 1.3, opacity: 1, color: "537dea_null", microblend: blend("concrete_damage"), mbTile: 1.4, contrast: 0.2, mbNormal: -1, most: 0.85 },
  },
  {
    id: "rust-all-over",
    label: "Rust all over",
    detail: "Metal rusted in large patches; walls stained under it",
    surface: surface("grunge\\rust_thick\\rust_thick_flaky_01_300"),
    where: { patches: 1, edges: 0.8, streaks: 0.6, crevices: 0.4 },
    metal: 1.25,
    other: 0.55,
    wear: { tile: 1.6, opacity: 1, color: "642731_null", microblend: blend("spots_and_scrapes"), mbTile: 1.5, contrast: 0.2, most: 0.7 },
  },
  {
    id: "rusty-edges",
    label: "Rusty edges",
    detail: "Rust on metal frames, railings and trims, some running down",
    surface: surface("grunge\\rust_thick\\rust_thick_rough_01_300"),
    where: { edges: 1, crevices: 0.5, streaks: 0.6, patches: 0.2 },
    metal: 1.2,
    other: 0.45,
    wear: { tile: 1.4, opacity: 1, color: "642731_null", microblend: blend("edgewear_01"), mbTile: 1.4, contrast: 0.2, most: 0.7 },
  },
  {
    id: "rust-streaks",
    label: "Rust streaks",
    detail: "Rust washed down the walls from ledges, frames and the roof edge",
    surface: surface("grunge\\rust_thick\\rust_thick_smooth_01_300"),
    where: { streaks: 1, edges: 0.25 },
    metal: 1.1,
    other: 1,
    wear: { tile: 1.8, opacity: 0.75, color: "642731_null", microblend: blend("leaks_vertical"), mbTile: 2.6, contrast: 0.45, most: 0.6 },
  },
  {
    id: "grime",
    label: "Grime",
    detail: "Dark runs under ledges, windows and the roof edge, and in every recess",
    surface: surface("grunge\\grime_film\\grime_film_01_300"),
    where: { crevices: 0.9, streaks: 0.9, foot: 0.3 },
    metal: 1,
    other: 1,
    wear: { tile: 1.5, opacity: 0.85, color: "4b712e_4bc178", microblend: blend("leaks_vertical"), mbTile: 3.2, contrast: 0.45, most: 0.6 },
  },
  {
    id: "street-dirt",
    label: "Street dirt",
    detail: "Dirt splashed up the foot of the walls from the street",
    surface: surface("ground\\dirt_universal\\dirt_universal_01_300"),
    where: { foot: 1, crevices: 0.25 },
    metal: 1,
    other: 1,
    wear: { tile: 2, opacity: 0.9, color: "4b712e_4bc178", microblend: blend("dirt_stains"), mbTile: 2.4, contrast: 0.4, most: 0.65 },
  },
  {
    id: "dust",
    label: "Dust on top",
    detail: "Pale dust on ledges, sills, balconies and the roof",
    surface: surface("grunge\\dust_light\\dust_light_01_50"),
    where: { tops: 1, crevices: 0.25, foot: 0.25 },
    metal: 1,
    other: 1,
    wear: { tile: 2.2, opacity: 0.7, microblend: blend("dirt_stains"), mbTile: 2.4, contrast: 0.45, most: 0.6 },
  },
];

/** A building's own mixes, before FM's recipes: a wall wears concrete and grime where a prop wears steel and rust. */
export const BuildingRecipes: { id: string; title: string; detail: string; weathering: Omit<BuildingWeathering, "recipe"> }[] = [
  { id: "street-worn", title: "Street-worn", detail: "Grime under the ledges, dirt at its foot, edges a little knocked: a block people live in", weathering: { kinds: ["worn-edges", "grime", "street-dirt"], amount: 0.4, seed: 1 } },
  { id: "rust-belt", title: "Rust belt", detail: "Metal rusting, rust washed down the walls, grime over it: a works by the water", weathering: { kinds: ["rusty-edges", "rust-streaks", "grime", "street-dirt"], amount: 0.65, seed: 1 } },
  { id: "left-to-rot", title: "Left to rot", detail: "Walls peeling to the concrete, rust, grime and dust: empty for years", weathering: { kinds: ["peeling", "worn-edges", "rust-streaks", "grime", "street-dirt", "dust"], amount: 0.85, seed: 1 } },
];

export const buildingKind = (idOrLabel: string): BuildingKind | undefined => {
  const k = idOrLabel.trim().toLowerCase();
  return BuildingKinds.find((r) => r.id === k || r.label.toLowerCase() === k || r.id.replace(/-/g, " ") === k);
};

/** Kinds in the order they lie on the wall, whatever order they came in: what peels first, dust last. */
export const inOrder = (kinds: string[]): string[] => BuildingKinds.filter((k) => kinds.includes(k.id)).map((k) => k.id);

const much = (amount: number) => [...WeatherAmounts].sort((a, b) => Math.abs(a.amount - amount) - Math.abs(b.amount - amount))[0].label.toLowerCase();

export const sameWeathering = (a?: BuildingWeathering, b?: BuildingWeathering): boolean =>
  a === b || (!!a && !!b && a.amount === b.amount && a.seed === b.seed && a.recipe === b.recipe && a.kinds.join() === b.kinds.join());

/** "Left to rot, heavy" or "peeling walls, grime, light". */
export function describeBuildingWeathering(w: BuildingWeathering): string {
  if (w.recipe) return `${w.recipe}, ${much(w.amount)}`;
  return `${w.kinds.map((k) => buildingKind(k)?.label.toLowerCase() ?? k).join(", ")}, ${much(w.amount)}`;
}

/** Weathering given by its fields (an assistant's, or a pick): each one checked, over what the building wears now. */
export function weatheringGiven(
  g: { recipe?: string; kinds?: string[]; amount?: number; seed?: number },
  now?: BuildingWeathering,
  recipes: Pick<WeatheringRecipe, "kinds" | "amount" | "seed" | "title">[] = [],
): BuildingWeathering {
  let w: BuildingWeathering | undefined = now && { ...now };
  if (g.recipe) {
    const name = g.recipe.trim().toLowerCase();
    const own = BuildingRecipes.find((r) => r.id === name || r.title.toLowerCase() === name), given = recipes.find((r) => r.title.toLowerCase() === name);
    if (!own && !given) throw new Error(`EDGEfab knows no weathering called ${g.recipe}. It knows: ${[...BuildingRecipes, ...recipes].map((r) => r.title).join(", ")}.`);
    w = own ? { ...own.weathering, seed: now?.seed ?? 1, recipe: own.title } : recipeOnBuilding(given!);
  }
  if (g.kinds) {
    const kinds = g.kinds.map((k) => {
      const found = buildingKind(k);
      if (!found) throw new Error(`EDGEfab knows no weathering ${k}. The kinds: ${BuildingKinds.map((x) => x.id).join(", ")}.`);
      return found.id;
    });
    if (!kinds.length) throw new Error("Name at least one kind of weathering, or give null to take it off.");
    w = { kinds: inOrder(kinds), amount: w?.amount ?? 0.55, seed: w?.seed ?? 1 };
  }
  if (!w) throw new Error("Say which weathering: a recipe by its name, or kinds.");
  if (g.amount !== undefined) {
    if (!(g.amount > 0 && g.amount <= 1)) throw new Error("The amount of weathering is over 0, up to 1.");
    w.amount = g.amount;
  }
  if (g.seed !== undefined) w.seed = Math.round(g.seed);
  return w;
}

/** A weathering recipe (FMc: a starter's or the modder's) as a building wears it: its base is a prop's, so left out. */
export function recipeOnBuilding(r: Pick<WeatheringRecipe, "kinds" | "amount" | "seed" | "title">): BuildingWeathering {
  return { kinds: inOrder(r.kinds), amount: r.amount, seed: r.seed, recipe: r.title };
}

// ---------------------------------------------------------------- words

const Words: [RegExp, string[]][] = [
  [/\brust(?:y|ed|ing)? (?:streaks?|stains?|runs?|leaks?)\b|\bstreaks of rust\b|\brust[- ]stained\b/, ["rust-streaks"]],
  [/\brust(?:y|ed)? (?:all over|everywhere)\b|\bcovered in rust\b|\bfully rusted\b/, ["rust-all-over", "rust-streaks"]],
  [/\brust(?:y|ed|ing)? (?:edges|railings|frames|trims?)\b/, ["rusty-edges"]],
  [/\brust(?:y|ed|ing)?\b/, ["rusty-edges", "rust-streaks"]],
  [/\b(?:grime|grimy|filthy|soot|sooty|smog|stained|stains|dirty|dirt|unwashed)\b/, ["grime", "street-dirt"]],
  [/\bdust(?:y)?\b/, ["dust"]],
  [/\b(?:peel(?:ing|ed)|crumbl(?:ing|ed)|flak(?:ing|ed)|bare patches)\b/, ["peeling"]],
  [/\b(?:worn|chipped|knocked|battered) (?:edges|corners|ledges)\b/, ["worn-edges"]],
  [/\b(?:mud|muddy|splashed)\b/, ["street-dirt"]],
];
const recipeWords: [RegExp, string][] = [
  [/\b(?:abandoned|derelict|ruined|decay(?:ed|ing)|rotting|rotten|neglected|condemned|run ?down|dilapidated|empty for years)\b/, "left-to-rot"],
  [/\b(?:weathered|weather it|weathering|worn|aged|lived[- ]in|shabby|scruffy|gritty|old)\b/, "street-worn"],
];

/**
 * The weathering words ask for, over what the building wears now: a weathering, null for none, undefined when they say
 * nothing about it. `recipes`: the modder's and FM's, found by their names.
 */
export function weatheringFromWords(words: string, now?: BuildingWeathering, recipes: (Pick<WeatheringRecipe, "kinds" | "amount" | "seed" | "title"> & { from?: string })[] = []): BuildingWeathering | null | undefined {
  const w = ` ${words.toLowerCase().replace(/[^a-z0-9.\- ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  if (/ (?:clean|spotless|brand new|like new|pristine|unweathered|freshly painted|no weathering|without (?:any |the )?weathering|weathering off|not weathered|(?:remove|take off|take away) (?:the |its |all )?(?:the )?weathering) /.test(w)) return null;
  // "no rust": that much of it comes off.
  const off = Words.filter(([r]) => new RegExp(` (?:no|without(?: any| the)?|not|remove(?: the)?|less of the|take off the) (?:${r.source}) `).test(w)).flatMap(([, k]) => k);
  if (off.length) {
    const kinds = (now?.kinds ?? []).filter((k) => !off.includes(k) && !(off.some((o) => o.startsWith("rust")) && k.startsWith("rust")));
    if (!now) return undefined;
    return kinds.length ? { kinds, amount: now.amount, seed: now.seed } : null;
  }
  const amount = / (?:lightly|slightly|a little|a bit|a touch|barely|light|faint) /.test(w) ? 0.3 : / (?:heavily|very|really|badly|covered|thick|heavy|extremely|filthy) /.test(w) ? 0.85 : undefined;
  if (now && / more (?:weather(?:ed|ing)|worn|dirt|dirty|rust|rusty|grime|grimy|wear) | dirtier | rustier | grimier | more of it /.test(w)) return { ...now, amount: Math.min(1, Math.round((now.amount + 0.2) * 100) / 100) };
  if (now && / less (?:weather(?:ed|ing)|worn|dirt|dirty|rust|rusty|grime|grimy|wear) | cleaner /.test(w)) return { ...now, amount: Math.max(0.1, Math.round((now.amount - 0.2) * 100) / 100) };
  const own = BuildingRecipes.find((r) => w.includes(` ${r.title.toLowerCase()} `) || w.includes(` ${r.id.replace(/-/g, " ")} `));
  // FM's starters are a prop's mixes: a word that is one of them and a building's own state too means the building's.
  const mix = recipeWords.find(([r]) => r.test(w));
  const given = own ? undefined : recipes.find((r) => !(r.from === "starter" && mix?.[0].test(r.title.toLowerCase())) && r.title.trim().length > 2 && w.includes(` ${r.title.toLowerCase().replace(/[^a-z0-9.\- ]+/g, " ").trim()} `));
  const seed = now?.seed ?? 1;
  if (own) return { ...own.weathering, amount: amount ?? own.weathering.amount, seed, recipe: own.title };
  if (given) return { ...recipeOnBuilding(given), amount: amount ?? given.amount };
  let rest = w;
  const kinds: string[] = [];
  for (const [r, k] of Words) {
    if (!r.test(rest)) continue;
    rest = rest.replace(new RegExp(r.source, "g"), " ");
    kinds.push(...k);
  }
  if (kinds.length) {
    const more = now && / (?:add|also|with some|and some|plus|as well|too) /.test(w);
    if (more && kinds.every((k) => now.kinds.includes(k)) && amount === undefined) return now; // it has them
    return { kinds: inOrder([...kinds, ...(more ? now.kinds : [])]), amount: amount ?? (more ? now.amount : 0.55), seed };
  }
  if (!mix) return undefined;
  const r = BuildingRecipes.find((x) => x.id === mix[1])!;
  return { ...r.weathering, amount: amount ?? r.weathering.amount, seed, recipe: r.title };
}
