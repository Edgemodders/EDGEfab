// FVa2's second step (plan.md, "FVa in stages"): FM's weathering (core weather.ts) on a car's paint, in a look of
// the modder's own. A prop's part gets layers of its own; a car's paint can't: read on the Quadra Type-66 (game 2.5,
// 2026-12-14), the body, hood, trunk, mirrors, fuel cap and the doors all read one mask set (type66__ext01.mlmask),
// each panel in its own part of it, and its layered setups already hold 20 layers, the most the game's layered
// material takes (EDGEmat's design.md, "The material"). So weathering takes over the paint's own dust and grime
// layers (the Type-66's 17 and 18, "dust light"): their masks baked from the car's shape over every panel that reads
// the mask set, their surfaces the recipe's, in every setup that reads it (the body's, the doors' twin, the inner
// door panels'). The masks are baked at the set's largest layer (1024² on the Type-66), so FVa3 can write the whole
// set at one size (REDbridge #29). The game's files are only read: the setups' edits are PaintEdits beside the
// paint's, the masks PNGs in the look's folder; FVa3 writes them into a project.

import * as fs from "node:fs";
import * as path from "node:path";
import { applyLayerEdit, bridgeOver, meshMaterials, parseSetup, presetNames, readSetup, sameSetup, setupToJson, templateOf, type BridgeCall, type LayerPatch, type Setup } from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { slug } from "./config";
import { encodePng } from "./pixels";
import { findRecipe } from "./recipe";
import { bakeMask, DefaultWeatherAmount, history, loadWeatherModel, upscale, weatherRecipe, WeatherPresets, type WeatherRecipe } from "./weather";
import {
  ensureLibrary, findLook, plainLook, readVehicleItem, showLook, vehicleFile, vehicleRaw, VehicleError, viewIsCurrent,
  type CarWeatherLayer, type CarWeathering, type PaintEdit, type VehicleLook, type VehicleRecord,
} from "./vehicle";

const writeItem = (folder: string, v: VehicleRecord) => fs.writeFileSync(vehicleFile(vehicleRaw(folder)), JSON.stringify(v, null, 2));

/**
 * How the game's own cars wear each surface (read from its vehicle setups, 2026-12-15, game 2.5): the tiling, strength,
 * color and microblend. The paint's dust layers are stretched flat (matTile 0.01), so a rust surface laid in one kept
 * that and was one blurred patch over the whole car; and EDGEmat's color words chose a dust of 0.5 grey, near white in
 * the game, where the game's is 0.2 (FVa4's first run in the game). The color is left out where the surface hasn't it.
 */
const CarWear: { surface: RegExp; patch: LayerPatch }[] = [
  // ext_poor_01: rust at 27.69 with a fine broken edge.
  { surface: /\\rust_thick\\/i, patch: { matTile: 27.69, opacity: 1, colorScale: "null_null", microblend: "base\\surfaces\\microblends\\dust_fine.xbm", mbTile: 54.9, microblendContrast: 0.17, microblendNormalStrength: 0 } },
  // ext_poor_01_hood: a tan film.
  { surface: /\\dust_light\\/i, patch: { matTile: 103.39, opacity: 0.56, colorScale: "ce29f1_48e702", microblend: "base\\surfaces\\microblends\\spots_and_scrapes.xbm", mbTile: 29.9, microblendContrast: 0.47, microblendNormalStrength: 0 } },
  // av_bombus_ep1_01.
  { surface: /\\grime_film\\/i, patch: { matTile: 21.22, opacity: 1, colorScale: "9052a0_6e0add", microblend: "base\\surfaces\\microblends\\spots_and_scrapes.xbm", mbTile: 2, microblendContrast: 0.39, microblendNormalStrength: 0 } },
  // The usual tiling of old steel on the game's vehicles.
  { surface: /\\steel\\/i, patch: { matTile: 15.82, opacity: 1, microblend: "base\\surfaces\\microblends\\dust_fine.xbm", mbTile: 54.9, microblendContrast: 0.17, microblendNormalStrength: 0 } },
];

/** A layer a weathering can take over: one of the paint's own dust or grime layers. */
const Grunge = /\\grunge\\/i;
const plainSurface = (p: string) => path.win32.basename(p, ".mltemplate").replace(/_/g, " ");
const maskSlug = (mask: string) => slug(path.win32.basename(mask, ".mlmask"), "paint");
/** The setup edit's file, as carLook.ts's paint edits name it, so painting and weathering share one file. */
const editFile = (look: VehicleLook, setup: string) => path.join("looks", look.appLook, `${slug(path.win32.basename(setup, ".mlsetup"), "paint")}.mlsetup.json`);

function ownLook(v: VehicleRecord, words: string): VehicleLook {
  const l = findLook(v, words) ?? v.looks.find((x) => x.made && x.made.title.toLowerCase() === words.toLowerCase().trim());
  if (!l) throw new VehicleError(`${v.title} has no look ${words}. Its looks: ${v.looks.map(plainLook).join(", ")}.`);
  if (!l.made) throw new VehicleError(`${plainLook(l)} is one of the game's looks, which stay as they are. Make a new look from it first (New Look from This One), then weather that.`);
  return l;
}

// ---- the paints a look can weather ---------------------------------------------------------------------------------

/** A mask set and what reads it in a look: the setups, the parts, and each (part, material entry) on it. */
interface PaintGroup {
  mask: string;
  setups: { setup: string; parts: Set<string> }[];
  parts: Set<string>;
  /** component|material entry, as the car's view names its nodes and materials. */
  picks: Set<string>;
  /** Some part on the outside wears it (not only the interior, wheels or engine). */
  outside: boolean;
  /** Far levels of detail's mask sets read with the same setups. */
  lods?: string[];
}

async function paintGroups(bridge: ReturnType<typeof bridgeOver>, look: VehicleLook): Promise<PaintGroup[]> {
  const groups = new Map<string, PaintGroup>();
  const read = new Map<string, Awaited<ReturnType<typeof meshMaterials>>>();
  // Every shown part, the interior's too: a part inside that reads the same mask set changes with it.
  for (const p of look.parts.filter((x) => !x.off)) {
    const key = `${p.mesh}@${p.appearance}`;
    let looks = read.get(key);
    if (!looks) {
      try {
        looks = await meshMaterials(bridge, p.mesh, p.appearance);
      } catch {
        looks = [];
      }
      read.set(key, looks);
    }
    for (const m of looks[0]?.materials ?? []) {
      if (!m.multilayered || !m.setup || !m.mask) continue;
      const k = m.mask.toLowerCase();
      const g = groups.get(k) ?? { mask: m.mask, setups: [], parts: new Set<string>(), picks: new Set<string>(), outside: false };
      let s = g.setups.find((x) => x.setup.toLowerCase() === m.setup!.toLowerCase());
      if (!s) g.setups.push((s = { setup: m.setup, parts: new Set<string>() }));
      s.parts.add(p.name);
      g.parts.add(p.name);
      g.picks.add(`${p.component}|${m.name}`);
      if (p.group === "body" || p.group === "extras") g.outside = true;
      groups.set(k, g);
    }
  }
  // A far level of detail's mask set (the Type-66's doors read type66_ext01_masksset_lod.mlmask on their far levels,
  // with the same setups) goes with the main set that shares its setups: not a paint of its own to weather.
  const all = [...groups.values()];
  const lod = (g: PaintGroup) => /_lod$/i.test(path.win32.basename(g.mask, ".mlmask"));
  for (const g of all.filter(lod)) {
    const main = all.find((m) => !lod(m) && m.setups.some((s) => g.setups.some((t) => t.setup.toLowerCase() === s.setup.toLowerCase())));
    if (main) (main.lods ??= []).push(g.mask);
  }
  // The paint on the most parts first: the body's.
  return all.filter((g) => !lod(g) || !all.some((m) => m.lods?.includes(g.mask))).sort((a, b) => b.parts.size - a.parts.size);
}

/** The setup that names a paint: the one on the most parts. */
const mainSetup = (g: PaintGroup) => [...g.setups].sort((a, b) => b.parts.size - a.parts.size)[0].setup;

/** A paint group in plain words: its main setup's name and some of its parts. */
const plainPaint = (g: { setups: { setup: string }[] | string[]; parts: Set<string> | string[] }, main: string) => {
  const parts = [...g.parts];
  return `${path.win32.basename(main, ".mlsetup").replace(/_/g, " ")} (${parts.slice(0, 4).join(", ")}${parts.length > 4 ? ", ..." : ""})`;
};

/** Each setup of a group as the game has it. */
async function gameSetups(bridge: ReturnType<typeof bridgeOver>, g: PaintGroup): Promise<Map<string, Setup>> {
  const out = new Map<string, Setup>();
  for (const s of g.setups) out.set(s.setup.toLowerCase(), await readSetup(bridge, { gamePath: s.setup }));
  return out;
}

/** The mask set's layer count, its largest layer's side and its most usual one (the game's own dust is drawn at
 *  that), from the set exported once into `work`. */
async function maskSizes(call: BridgeCall, mask: string, work: string): Promise<{ count: number; size: number; usual: number }> {
  const archive = path.join(work, "archive");
  const raw = path.join(work, "raw");
  const file = onDisk(archive, mask);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await call("archive.extract", { path: mask, outFile: file });
  const done = (await call("project.export", { file, archiveDir: archive, rawDir: raw, options: null })) as { written?: string[] };
  const pngs = (done.written ?? []).filter((w) => /\.png$/i.test(w));
  let size = 512;
  const seen = new Map<number, number>();
  for (const w of pngs) {
    // A PNG's width and height are in its header, bytes 16 to 23.
    const head = Buffer.alloc(24);
    const fd = fs.openSync(onDisk(raw, w), "r");
    try {
      fs.readSync(fd, head, 0, 24, 0);
    } finally {
      fs.closeSync(fd);
    }
    const side = Math.max(head.readUInt32BE(16), head.readUInt32BE(20));
    size = Math.max(size, side);
    seen.set(side, (seen.get(side) ?? 0) + 1);
  }
  const usual = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 512;
  return { count: pngs.length, size: Math.min(2048, size), usual: Math.min(1024, Math.max(256, usual)) };
}

/** The layers weathering can take over: dust or grime in every setup that has the layer, the base (0) never. */
function slotsOf(setups: Setup[], count: number): { layer: number; was: string }[] {
  const out: { layer: number; was: string }[] = [];
  const most = Math.min(count || 20, Math.max(...setups.map((s) => s.layers.length)));
  for (let k = 1; k < most; k++) {
    const have = setups.filter((s) => k < s.layers.length);
    if (have.length && have.every((s) => Grunge.test(s.layers[k].material))) out.push({ layer: k, was: plainSurface(have[0].layers[k].material) });
  }
  return out;
}

export interface CarPaintToWeather {
  /** In plain words: its main setup's name and some parts. */
  paint: string;
  mask: string;
  setups: string[];
  parts: string[];
  /** The layers weathering can take over, and what each is in the game. */
  slots: { layer: number; was: string }[];
  /** The weathering on it in this look, if any. */
  weathering?: CarWeathering;
}

/** The paints of a look that weathering can go on (worn outside), body first, with the layers each can give. */
export async function carPaintsToWeather(call: BridgeCall, folder: string, lookName: string): Promise<CarPaintToWeather[]> {
  const v = readVehicleItem(folder);
  const look = ownLook(v, lookName);
  const bridge = bridgeOver(call);
  const out: CarPaintToWeather[] = [];
  for (const g of (await paintGroups(bridge, look)).filter((x) => x.outside)) {
    const setups = await gameSetups(bridge, g);
    const main = mainSetup(g);
    out.push({
      paint: plainPaint(g, main),
      mask: g.mask,
      setups: g.setups.map((s) => s.setup),
      parts: [...g.parts],
      slots: slotsOf([...setups.values()], 0),
      ...(look.weathering?.find((w) => w.mask.toLowerCase() === g.mask.toLowerCase()) ? { weathering: look.weathering!.find((w) => w.mask.toLowerCase() === g.mask.toLowerCase()) } : {}),
    });
  }
  return out;
}

/** The group a request names: a part that wears it, a setup's or the mask set's file name; default the body's. */
function pickGroup(groups: PaintGroup[], look: VehicleLook, words?: string): PaintGroup {
  const outside = groups.filter((g) => g.outside);
  if (!outside.length) throw new VehicleError(`No part on the outside of ${plainLook(look)} wears a layered paint to weather.`);
  if (!words?.trim()) return outside[0];
  const w = words.toLowerCase().trim();
  const base = (p: string, ext: string) => path.win32.basename(p, ext).toLowerCase();
  const byFile =
    outside.find((g) => base(g.mask, ".mlmask") === w.replace(/\.mlmask$/, "") || g.mask.toLowerCase() === w) ??
    outside.find((g) => g.setups.some((s) => base(s.setup, ".mlsetup") === w.replace(/\.mlsetup$/, "") || s.setup.toLowerCase() === w));
  if (byFile) return byFile;
  const flat = (s: string) => s.toLowerCase().replace(/[\s_\-]+/g, "");
  const part = look.parts.find((p) => p.name.toLowerCase() === w || p.component.toLowerCase() === w || flat(p.name) === flat(w));
  // A part reads several (a door: its paint, the inner panel's): the one on the most parts, the car's paint.
  const byPart = part ? outside.find((g) => g.parts.has(part.name)) : undefined;
  if (byPart) return byPart;
  throw new VehicleError(`${plainLook(look)} has no paint ${words} to weather. Its paints: ${outside.map((g) => plainPaint(g, mainSetup(g))).join("; ")}.`);
}

// ---- weathering -----------------------------------------------------------------------------------------------------

export interface CarWeatherRequest {
  folder: string;
  look: string;
  /** The kinds of weathering (weather.ts's ids or labels), in layer order. */
  kinds?: string[];
  /** Or a weathering recipe (core recipe.ts: a starter's or the Library's), by its title or id: its kinds, amount and
   *  seed. Its base surface, for a prop's own painted texture, isn't used: a car keeps its paint. */
  recipe?: string;
  /** The Library's root, for the modder's own recipes. */
  libraryRoot?: string;
  amount?: number;
  seed?: number;
  /** Which paint: a part that wears it, a setup's or mask set's file name; default the body's. */
  paint?: string;
  call: BridgeCall;
  log?: (line: string) => void;
  version?: string;
}

export interface CarWeatherResult {
  look: string;
  /** The paint in plain words, and its mask set. */
  paint: string;
  mask: string;
  parts: string[];
  layers: CarWeatherLayer[];
  changed: string[];
  notes: string[];
}

/**
 * Weathers one of a look's paints: each kind takes over one of the paint's own dust or grime layers, in every setup
 * that reads the paint's mask set, its mask baked from the car's shape over every panel on that set. Bakes over the
 * look's view (drawn first if another look is shown). Draw the look again after (showLook) to see it.
 */
export async function weatherCar(req: CarWeatherRequest): Promise<CarWeatherResult> {
  const log = req.log ?? (() => undefined);
  let v = readVehicleItem(req.folder);
  let look = ownLook(v, req.look);
  const notes: string[] = [];

  // What to lay on.
  let kinds = req.kinds ?? [];
  let amount = req.amount;
  let seed = req.seed;
  let recipeTitle: string | undefined;
  if (req.recipe) {
    const r = findRecipe(req.recipe, req.libraryRoot);
    kinds = r.kinds;
    amount ??= r.amount;
    seed ??= r.seed;
    recipeTitle = r.title;
    if (r.base) notes.push(`${r.title} names a surface for under the weathering (for a prop's own painted texture): the car keeps its paint.`);
  }
  if (!kinds.length) throw new VehicleError("Pick at least one kind of weathering, or a recipe.");
  const recipes: WeatherRecipe[] = kinds.map((k) => {
    const found = weatherRecipe(k);
    if (!found) throw new VehicleError(`No weathering called ${k}. There are: ${WeatherPresets.map((p) => p.label).join(", ")}.`);
    return found;
  });
  amount ??= DefaultWeatherAmount;
  seed ??= 1;

  const bridge = bridgeOver(req.call);
  const { lib } = await ensureLibrary(bridge, log);
  if (!lib) throw new VehicleError("Weathering a car's paint needs EDGEmat's material library (the game's surfaces), which couldn't be built here.");

  // Which paint, and the layers it can give.
  const groups = await paintGroups(bridge, look);
  const group = pickGroup(groups, look, req.paint);
  const main = mainSetup(group);
  const paintWords = plainPaint(group, main);
  const games = await gameSetups(bridge, group);
  const raw = vehicleRaw(req.folder);
  const work = path.join(raw, "work", "weather");
  fs.rmSync(work, { recursive: true, force: true });
  let sizes: { count: number; size: number; usual: number };
  try {
    sizes = await maskSizes(req.call, group.mask, work);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const slots = slotsOf([...games.values()], sizes.count);
  if (!slots.length)
    throw new VehicleError(
      `${paintWords} has no dust or grime layers of its own to turn into weathering, and a car's paint can't take new layers here (its layered material holds at most 20). Weathering on this paint waits for a later step.`,
    );
  let use = recipes;
  if (recipes.length > slots.length) {
    if (!req.recipe)
      throw new VehicleError(
        `${paintWords} has ${slots.length} dust or grime layer${slots.length === 1 ? "" : "s"} to turn into weathering (${slots.map((s) => `layer ${s.layer}, ${s.was}`).join("; ")}), so it takes ${slots.length} kind${slots.length === 1 ? "" : "s"} at most: pick fewer.`,
      );
    use = recipes.slice(0, slots.length);
    notes.push(`${paintWords} has room for ${slots.length} kind${slots.length === 1 ? "" : "s"} of weathering: ${recipeTitle}'s ${recipes.slice(slots.length).map((r) => r.label).join(", ")} left out.`);
  }

  // The shape: the look's view, drawn first if another look is shown.
  const view = path.join(raw, "view.glb");
  if (!viewIsCurrent(req.folder, v, look)) {
    log(`drawing ${plainLook(look)} to bake on`);
    await showLook(req.folder, look.name, { call: req.call, log });
    v = readVehicleItem(req.folder);
    look = ownLook(v, req.look);
  }
  log(`reading the car's shape (${group.parts.size} parts on ${path.win32.basename(group.mask)})`);
  const model = await loadWeatherModel(view, (node, material) => group.picks.has(`${node}|${material}`), paintWords);

  // The masks: baked and written at the set's largest size (1024² on the Type-66), so the set can be written at one
  // size. Baked at its usual 512² and scaled up, the rust's edge was soft in the game at 4K (FVa4's first run).
  const dir = path.join("looks", look.appLook, "weathering", maskSlug(group.mask));
  fs.rmSync(path.join(raw, dir), { recursive: true, force: true });
  fs.mkdirSync(path.join(raw, dir), { recursive: true });
  const layers: CarWeatherLayer[] = use.map((recipe, i) => {
    const slot = slots[i];
    log(`baking ${recipe.label} at ${sizes.size}² into layer ${slot.layer}`);
    const baked = bakeMask(model, recipe, { size: sizes.size, amount, seed });
    const file = path.join(dir, `layer_${slot.layer}.png`);
    fs.writeFileSync(path.join(raw, file), encodePng(baked.mask.width === sizes.size ? baked.mask : upscale(baked.mask, sizes.size)));
    if (baked.coverage < 0.01) notes.push(`${recipe.label} found almost nowhere to go on the car. Try more weathering, or another kind.`);
    return {
      layer: slot.layer, was: slot.was, recipe: recipe.id, label: recipe.label, surface: recipe.surface, amount: amount!, seed: seed!,
      file: file.split(path.sep).join("/"), coverage: Math.round(baked.coverage * 1000) / 1000,
    };
  });

  // The setups: each layer taken over gets the kind's surface, fully on (the mask says where); a layer taken before
  // and not now goes back to the game's.
  const before = look.weathering?.find((w) => w.mask.toLowerCase() === group.mask.toLowerCase());
  const changed: string[] = [];
  for (const s of group.setups) {
    const game = games.get(s.setup.toLowerCase())!;
    const edit = look.paints?.find((p) => p.setup.toLowerCase() === s.setup.toLowerCase());
    let setup: Setup = edit ? parseSetup(JSON.parse(fs.readFileSync(onDisk(raw, edit.file), "utf8"))) : game;
    for (const l of before?.layers ?? []) if (l.layer < setup.layers.length && l.layer < game.layers.length) setup.layers[l.layer] = { ...game.layers[l.layer] };
    const on: string[] = [];
    for (const l of layers) {
      if (l.layer >= setup.layers.length) continue;
      setup = applyLayerEdit(setup, l.layer, { material: l.surface, opacity: 1 }, lib).setup;
      // Worn as the game's own cars wear the surface (CarWear).
      const wear = { ...(CarWear.find((w) => w.surface.test(l.surface))?.patch ?? { matTile: 12 }) };
      const template = templateOf(lib, l.surface);
      if (wear.colorScale && template && !presetNames(template, "colorScale").includes(wear.colorScale)) delete wear.colorScale;
      setup = applyLayerEdit(setup, l.layer, wear, lib).setup;
      on.push(`layer ${l.layer} ${l.label}`);
    }
    saveEdit(req.folder, look, s.setup, group.mask, [...s.parts], setup, edit);
    if (on.length) changed.push(`${path.win32.basename(s.setup, ".mlsetup")} (${[...s.parts].join(", ")}): ${on.join(", ")}`);
  }

  const entry: CarWeathering = {
    mask: group.mask,
    setups: group.setups.map((s) => s.setup),
    parts: [...group.parts],
    size: sizes.size,
    layers,
    ...(group.lods?.length ? { lods: group.lods } : {}),
    ...(recipeTitle ? { recipe: recipeTitle } : {}),
    made: new Date().toISOString(),
  };
  look.weathering = [...(look.weathering ?? []).filter((w) => w !== before), entry];
  writeItem(req.folder, v);
  history(req.folder, `weathered ${paintWords} (${recipeTitle ? `the recipe ${recipeTitle}: ` : ""}${layers.map((l) => l.label).join(", ")}) in the look ${plainLook(look)}`, req.version);
  const others = groups.filter((g) => g.outside && g !== group);
  if (others.length) notes.push(`Other paints on the car keep theirs: ${others.map((g) => plainPaint(g, mainSetup(g))).join("; ")}. Weather one by naming it or a part that wears it.`);
  notes.push(`The weathering takes over ${paintWords}'s own ${layers.map((l) => `${l.was} (layer ${l.layer})`).join(" and ")}, on every panel that reads its mask set. The view shows EDGEmat's rendering; the game shows the surfaces once the look goes into a project (the next step).`);
  return { look: look.name, paint: paintWords, mask: group.mask, parts: [...group.parts], layers, changed, notes };
}

/** Writes a setup edit into the look, as carLook.ts's paint edits are kept (look is changed in place). */
function saveEdit(folder: string, look: VehicleLook, setupPath: string, mask: string, parts: string[], setup: Setup, edit?: PaintEdit): void {
  const raw = vehicleRaw(folder);
  const file = edit?.file ?? editFile(look, setupPath);
  fs.mkdirSync(path.dirname(path.join(raw, file)), { recursive: true });
  fs.writeFileSync(path.join(raw, file), JSON.stringify(setupToJson(setup), null, 2));
  if (edit) {
    edit.parts = parts;
    return;
  }
  (look.paints ??= []).push({ setup: setupPath, mask, file: file.split(path.sep).join("/"), parts, changes: [] });
}

export interface CarUnweatherResult {
  look: string;
  changed: string[];
  notes: string[];
}

/** Takes a look's weathering off (one paint's, or all): its layers back as the game has them, its masks gone. */
export async function unweatherCar(folder: string, lookName: string, call: BridgeCall, paint?: string): Promise<CarUnweatherResult> {
  const v = readVehicleItem(folder);
  const look = ownLook(v, lookName);
  const all = look.weathering ?? [];
  const w = paint?.toLowerCase().trim();
  const flat = (s: string) => s.toLowerCase().replace(/[\s_\-]+/g, "");
  const gone = all.filter(
    (x) =>
      !w ||
      path.win32.basename(x.mask, ".mlmask").toLowerCase() === w.replace(/\.mlmask$/, "") ||
      x.setups.some((s) => path.win32.basename(s, ".mlsetup").toLowerCase() === w.replace(/\.mlsetup$/, "")) ||
      x.parts.some((p) => flat(p) === flat(w)),
  );
  if (!gone.length) return { look: look.name, changed: [], notes: [paint ? `${plainLook(look)}'s paint ${paint} isn't weathered.` : `${plainLook(look)} isn't weathered.`] };
  const bridge = bridgeOver(call);
  const raw = vehicleRaw(folder);
  const changed: string[] = [];
  for (const x of gone) {
    for (const s of x.setups) {
      const edit = look.paints?.find((p) => p.setup.toLowerCase() === s.toLowerCase());
      if (!edit || !fs.existsSync(onDisk(raw, edit.file))) continue;
      const game = await readSetup(bridge, { gamePath: s });
      const setup = parseSetup(JSON.parse(fs.readFileSync(onDisk(raw, edit.file), "utf8")));
      for (const l of x.layers) if (l.layer < setup.layers.length && l.layer < game.layers.length) setup.layers[l.layer] = { ...game.layers[l.layer] };
      if (!edit.changes.length && sameSetup(setup, game)) {
        // Only the weathering had changed it: the edit goes.
        fs.rmSync(onDisk(raw, edit.file), { force: true });
        look.paints = look.paints!.filter((p) => p !== edit);
      } else fs.writeFileSync(onDisk(raw, edit.file), JSON.stringify(setupToJson(setup), null, 2));
    }
    fs.rmSync(path.join(raw, "looks", look.appLook, "weathering", maskSlug(x.mask)), { recursive: true, force: true });
    changed.push(`${path.win32.basename(x.mask, ".mlmask")} (${x.parts.slice(0, 4).join(", ")}${x.parts.length > 4 ? ", ..." : ""}): ${x.layers.map((l) => `layer ${l.layer} back to ${l.was}`).join(", ")}`);
  }
  look.weathering = all.filter((x) => !gone.includes(x));
  if (!look.weathering.length) delete look.weathering;
  if (look.paints && !look.paints.length) delete look.paints;
  writeItem(folder, v);
  return { look: look.name, changed, notes: [] };
}

/** A look's weathering in plain words, for the Desk and fab_vehicle_look. */
export function describeCarWeathering(look: VehicleLook): string[] {
  return (look.weathering ?? []).map(
    (w) => `Weathering on ${path.win32.basename(w.mask, ".mlmask")} (${w.parts.slice(0, 3).join(", ")}${w.parts.length > 3 ? ", ..." : ""})${w.recipe ? `, ${w.recipe}` : ""}: ${w.layers.map((l) => `${l.label} (layer ${l.layer}, was ${l.was})`).join(", ")}`,
  );
}
