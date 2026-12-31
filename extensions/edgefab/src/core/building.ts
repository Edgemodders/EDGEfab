// FSb, a shell from words (plan.md, "Buildings"; the owner's yes, 2026-12-30): "a four-storey Kabuki corner block with a
// shop on the ground floor" becomes a plan (style, size, storeys, what faces the street, windows, balconies), and the
// plan a building's outside put together from that style's own pieces. Words are read here by rules, offline; an
// assistant gives the plan's fields itself. The same plan and seed always give the same building. No VS Code imports.
//
// The layout stands on what FSa read (kit.ts): the outline is the line every piece's pivot is on, thickness goes outside
// it, a piece runs along its own -X with its outside to +Y. Each side is cut into bays as wide as the style's main
// window, the same on every storey, so windows stand over windows.

import type { Kit, KitPiece } from "./kit";
import { findStyle, KitError, KitStyles, usable, type KitStyle } from "./kit";
import { cornerShape, edgePieces, roofTiles, type CornerShape, type Face } from "./kitFaces";
import type { PlacedThing } from "./placed";
import { describeBuildingWeathering, sameWeathering, weatheringFromWords, type BuildingWeathering } from "./buildingWear";
import type { WeatheringRecipe } from "./recipe";

export type Side = "front" | "right" | "back" | "left";
export const Sides: Side[] = ["front", "right", "back", "left"];
/** What a side is: on the street (shops and the door may stand there), windows only, or a plain wall. */
export type SideKind = "street" | "windows" | "plain";
export type Amount = "none" | "few" | "some" | "many";

/** The parts of a building that can wear a look of their own (FSc). */
export type LookArea = "ground" | "upper" | "balconies" | "roof";
export const LookAreas: { id: LookArea; label: string }[] = [
  { id: "ground", label: "ground floor" },
  { id: "upper", label: "upper floors" },
  { id: "balconies", label: "balconies" },
  { id: "roof", label: "roof and its edge" },
];

export interface BuildingPlan {
  /** The kit's id. */
  kit: string;
  look: string;
  /** Looks of a part of the building, over `look`. */
  looks?: Partial<Record<LookArea, string>>;
  /** What time and weather did to it (FSc); none is clean. */
  weathering?: BuildingWeathering;
  /** Metres along the front, and back from it. */
  width: number;
  depth: number;
  storeys: number;
  sides: Record<Side, SideKind>;
  /** Shop fronts on the street's ground floor: a door only, one shop, or all along. */
  shops: "none" | "one" | "all";
  windows: Amount;
  balconies: Amount;
  /** An edge round the roof. */
  edge: boolean;
  /** Another number, another building of the same plan. */
  seed: number;
  /** Pieces chosen by hand, by the place they stand in. */
  swaps: Record<string, string>;
}

/** One piece where it stands. */
export interface BuildingPart extends PlacedThing {
  /** The place's name, the same after a change: `front 2-3` is the front, second row up, third piece. */
  slot: string;
  role: "wall" | "window" | "door" | "shop" | "corner" | "balcony" | "roof" | "edge" | "glass" | "behind";
}

export interface BuildingLayout {
  plan: BuildingPlan;
  parts: BuildingPart[];
  /** One row of its own walls right under the ground floor's, for a street that slopes away (FSd); not drawn on the Desk. */
  base: BuildingPart[];
  /** Metres, to the roof. */
  height: number;
  notes: string[];
}

// ---------------------------------------------------------------- words

const Numbers: Record<string, number> = { a: 1, an: 1, one: 1, single: 1, two: 2, double: 2, three: 3, triple: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40 };
const Num = `(\\d+(?:\\.\\d+)?|${Object.keys(Numbers).sort((a, b) => b.length - a.length).join("|")})`;
const num = (w: string) => Numbers[w] ?? Number(w);
const Storey = "(?:storeys?|stor(?:y|ies)|floors?|levels?)";

/** Words that name a part of the city or a kind of building, and the styles that fit, the first the usual one. */
const Places: [RegExp, string[]][] = [
  [/\bkabuki\b/, ["wat_kab_building_f", "wat_kab_building_a", "wat_kab_building_d", "wat_kab_building_e", "wat_kab_building_c"]],
  [/\blittle china\b|\bchinatown\b/, ["wat_lch_building_e", "wat_lch_building_c", "wat_lch_building_d"]],
  [/\bnorthside\b|\bfactory\b|\bindustrial\b/, ["wat_nhr_building_b", "wat_nhr_building_c"]],
  [/\bbrick\b/, ["wat_nhr_building_c"]],
  [/\barasaka\b|\bwaterfront\b|\bwarehouse\b/, ["wat_awt_building_b", "wat_awt_building_a"]],
  [/\bcharter hill\b/, ["wbr_cha_building_b", "wbr_cha_building_a", "wbr_cha_building_c"]],
  [/\bcorpo\b|\boffices?\b|\bskyscraper\b|\bglass tower\b|\bcorporate\b/, ["cct_cpz_building_c", "cct_cpz_building_a"]],
  [/\bvista del rey\b|\bheywood\b/, ["hey_rey_building_b", "hey_rey_building_a"]],
  [/\bwest wind\b|\bpacifica\b|\bmotel\b/, ["pac_wwd_building_a"]],
  [/\brancho\b|\bcoronado\b|\bsuburban\b|\bhouse\b|\bvilla\b/, ["std_rcr_house_a"]],
  [/\bbadlands\b|\bshack\b|\bdesert\b|\bcabin\b/, ["bls_ina_building_a"]],
];

/** The style words ask for: its name, else the part of the city or kind of building, then what it looks like. */
export function styleFor(words: string): KitStyle | undefined {
  const w = ` ${words.toLowerCase().replace(/[^a-z0-9.]+/g, " ")} `;
  const named = [...KitStyles].sort((a, b) => b.title.length - a.title.length).find((s) => w.includes(` ${s.title.toLowerCase()} `) || w.includes(` ${s.id} `));
  if (named) return named;
  const place = Places.find(([r]) => r.test(w));
  const pool = place ? place[1].map((id) => KitStyles.find((s) => s.id === id)!) : KitStyles;
  // What it looks like, by words of its own: "teal", "brick", "rusty".
  const common = new Set(["with", "and", "the", "for", "windows", "window", "walls", "wall", "roof", "roofs", "balconies", "shop", "fronts", "ground", "floor", "small", "large", "long", "tall", "wide", "simple", "plain", "doors", "stairs", "building", "block", "tower", "apartment", "look", "few", "big", "round", "corners", "sides", "old", "rows"]);
  const mine = new Set(w.split(" ").filter((x) => x.length > 2 && !common.has(x)));
  const score = (s: KitStyle) => s.words.toLowerCase().split(/[^a-z]+/).filter((x) => mine.has(x)).length;
  const best = [...pool].sort((a, b) => score(b) - score(a))[0];
  return place || score(best) > 0 ? best : undefined;
}

/** A plan's fields from words, on top of the plan so far. */
function readWords(words: string, plan: BuildingPlan, fresh: boolean): void {
  const w = ` ${words.toLowerCase().replace(/[,;:!?()"]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim()} `;
  let m: RegExpExecArray | null;
  const has = (r: RegExp) => r.test(w);

  // Storeys: "two more floors", "a floor less", "taller", then "four storeys".
  if ((m = new RegExp(` (?:${Num} )?(?:more|extra|additional|another) ${Storey} `).exec(w)) || (m = new RegExp(` add (?:${Num} )?${Storey} `).exec(w))) plan.storeys += m[1] ? num(m[1]) : 1;
  else if ((m = new RegExp(` (?:${Num} )?(?:less|fewer) ${Storey} `).exec(w)) || (m = new RegExp(` ${Num} ${Storey} (?:less|fewer|lower) `).exec(w)) || (m = new RegExp(` (?:remove|take off) (?:${Num} )?${Storey} `).exec(w))) plan.storeys -= m[1] ? num(m[1]) : 1;
  else if ((m = new RegExp(` ${Num} ${Storey} (?:more|taller|higher|extra) `).exec(w))) plan.storeys += num(m[1]);
  else if ((m = new RegExp(` ${Num} ${Storey} `).exec(w))) plan.storeys = num(m[1]);
  else if (has(/ (?:taller|higher) /)) plan.storeys += Math.max(1, Math.round(plan.storeys / 3));
  else if (has(/ (?:shorter|lower) /)) plan.storeys -= Math.max(1, Math.round(plan.storeys / 3));
  else if (fresh && has(/ (?:tower|skyscraper|high rise|highrise) /)) plan.storeys = 12;
  else if (fresh && has(/ (?:tall|high) /)) plan.storeys = 8;
  else if (fresh && has(/ (?:low|small|tiny|shack|cabin|house|bungalow|warehouse) /)) plan.storeys = has(/ warehouse /) ? 2 : 1;
  plan.storeys = Math.max(1, Math.min(60, Math.round(plan.storeys)));

  // Size.
  const metres = "(?:m|metres?|meters?)";
  if ((m = new RegExp(` ${Num} ?${metres}? (?:by|x|×) ${Num} ?${metres}? `).exec(w)) || (m = /(\d+)x(\d+)/.exec(w))) [plan.width, plan.depth] = [num(m[1]), num(m[2])];
  if ((m = new RegExp(` ${Num} ?${metres} wide `).exec(w))) plan.width = num(m[1]);
  else if (has(/ (?:wider|longer) /)) plan.width += 6;
  else if (has(/ narrower /)) plan.width -= 6;
  else if (fresh && has(/ (?:wide|long|big|large|huge) /)) plan.width = 30;
  else if (fresh && has(/ (?:narrow|small|tiny|slim|shack|cabin) /)) plan.width = 9;
  if ((m = new RegExp(` ${Num} ?${metres} deep `).exec(w))) plan.depth = num(m[1]);
  else if (has(/ deeper /)) plan.depth += 6;
  else if (has(/ (?:shallower|less deep) /)) plan.depth -= 6;
  else if (fresh && has(/ (?:big|large|huge) /)) plan.depth = 18;
  else if (fresh && has(/ (?:small|tiny|shack|cabin) /)) plan.depth = 9;
  if (!fresh && has(/ bigger | larger /)) (plan.width += 6), (plan.depth += 6);
  if (!fresh && has(/ smaller /)) (plan.width -= 6), (plan.depth -= 6);
  plan.width = Math.max(4, Math.min(120, plan.width));
  plan.depth = Math.max(4, Math.min(120, plan.depth));

  // The street.
  if (has(/ corner (?:block|building|house|shop|store|plot|lot|apartment|bar) | on (?:a|the) corner | street corner /)) {
    plan.sides.front = plan.sides.right = "street";
    if (fresh && !has(/ (?:narrow|wide|long|deep|by) /)) plan.depth = plan.width;
  }
  if (has(/ (?:free ?standing|on all sides|all (?:four )?sides|every side) /)) plan.sides = { front: "street", right: "street", back: "street", left: "street" };
  if (has(/ (?:between (?:two )?(?:other )?buildings|in a row|terraced|infill|squeezed) /)) plan.sides.left = plan.sides.right = "plain";
  for (const s of Sides) {
    if (new RegExp(` (?:no windows (?:on|at|in) (?:the |its )?${s}|(?:plain|blank|bare) ${s}(?: side| wall)?|${s} (?:side |wall )?(?:plain|blank|bare)) `).test(w)) plan.sides[s] = "plain";
    else if (new RegExp(` windows (?:on|at|in) (?:the |its )?${s} `).test(w)) plan.sides[s] = "windows";
    else if (new RegExp(` ${s} (?:side )?(?:is )?(?:on|to|facing) (?:the |a )?street `).test(w)) plan.sides[s] = "street";
  }

  // The ground floor.
  if (has(/ (?:no|without|remove(?: the)?) (?:any )?(?:shops?|stores?|shop ?fronts?|store ?fronts?) /)) plan.shops = "none";
  else if (has(/ (?:shops|stores|shop ?fronts|store ?fronts|market|arcade|garages) | all along /)) plan.shops = "all";
  else if (has(/ (?:shop|store|storefront|shop ?front|bar|restaurant|diner|cafe|café|clinic|pharmacy|noodle|laundry|garage|bodega|club|ripperdoc) /)) plan.shops = "one";

  // Windows and balconies.
  const noWindowsOnOne = Sides.some((s) => new RegExp(` no windows (?:on|at|in) (?:the |its )?${s} `).test(w));
  if (has(/ (?:no|without) (?:any )?windows /) && !noWindowsOnOne) plan.windows = "none";
  else if (has(/ (?:more|many|lots of|plenty of|lot of) windows | all windows /)) plan.windows = fresh ? "many" : step(plan.windows, 1);
  else if (has(/ (?:fewer|less) windows /)) plan.windows = step(plan.windows, -1);
  else if (has(/ few windows /)) plan.windows = "few";
  if (has(/ (?:no|without|remove(?: the)?) (?:any )?balcon(?:y|ies) /)) plan.balconies = "none";
  else if (has(/ (?:many|lots of|plenty of|lot of) balconies | balconies (?:everywhere|on every|all over) /)) plan.balconies = "many";
  else if (has(/ more balconies /)) plan.balconies = step(plan.balconies, 1);
  else if (has(/ fewer balconies /)) plan.balconies = step(plan.balconies, -1);
  else if (has(/ (?:a few|few) balconies | a balcony /)) plan.balconies = "few";
  else if (has(/ balcon(?:y|ies) /)) plan.balconies = "some";

  // The roof.
  if (has(/ (?:no|without(?: a)?) (?:roof edge|parapet|ledge|roof ledge|edge) /)) plan.edge = false;
  else if (has(/ (?:roof edge|parapet|roof ledge) /)) plan.edge = true;
  if (has(/ (?:another (?:version|one|take|try)|different (?:version|one)|again|shuffle|new version) /)) plan.seed++;
}
const Amounts: Amount[] = ["none", "few", "some", "many"];
const step = (a: Amount, by: number): Amount => Amounts[Math.max(0, Math.min(3, Amounts.indexOf(a) + by))];

/** Words about wear: they pick between looks ("dirty green"), but alone they ask for weathering, not a look. */
const WearWord = /^(dirty|dirt|rusty|rusted|rust|worn|old|clean|damaged|broken|grime|grimy|dusty|dust|weathered|abandoned)$/;

/** What a look's paint is, when its name in the game says another color: Kabuki F's "pink" is a deep red. */
export const paintOf = (kit: string | undefined, look: string): string | undefined => KitStyles.find((s) => s.id === kit)?.paint?.[look.toLowerCase()];

/** A look in plain words, with its paint where the name misleads: "pink (a deep red)". */
const lookSaid = (kit: string, look: string): string => {
  const paint = paintOf(kit, look);
  return look.replace(/_/g, " ") + (paint ? ` (${paint})` : "");
};

type Looks = Pick<Kit, "looks"> & { id?: string };

/** The kit's look words ask for: one of its look names, or the closest that has every color word in it. */
export const lookFor = (kit: Looks, words: string): string | undefined => lookIn(kit, words)?.look;

/** The look, and the words that named it. */
function lookIn(kit: Looks, words: string): { look: string; by: string[] } | undefined {
  const w = words.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const list = [...new Set(w.split(" "))].filter((x) => x.length > 2 && !/^(windows?|walls?|doors?|floors?|roofs?|corners?|shops?|building|block|house|street|ground|tiles?|big|small|new|the|and|with)$/.test(x));
  if (/\b(default|usual|own) (look|colou?rs?|paint)\b/.test(w)) return { look: "default", by: [] };
  const scored = kit.looks
    .filter((l) => l.name !== "default" && !/^\d*$/.test(l.name))
    .map((l) => {
      const parts = l.name.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2);
      const by = parts.filter((x) => list.includes(x));
      return { l, by, hit: by.length, of: parts.length };
    })
    .filter((x) => x.by.some((y) => !WearWord.test(y)))
    .sort((a, b) => b.hit - a.hit || b.l.pieces - a.l.pieces || a.of - b.of);
  // One the kit has on two pieces only is not a look for a building.
  const most = kit.looks[0]?.pieces ?? 0;
  const wide = (l: { pieces: number }) => l.pieces >= Math.max(3, most * 0.12);
  const best = scored.find((x) => wide(x.l));
  // A name that isn't its color gives way to one that is: "pink" is the pink plaster, not the red paint called pink.
  const truer = best && paintOf(kit.id, best.l.name) && scored.find((x) => x.l.pieces >= 10 && !paintOf(kit.id, x.l.name) && best.by.every((y) => x.by.includes(y)));
  if (best) return { look: (truer || best).l.name, by: best.by };
  for (const l of kit.looks) {
    const by = paintOf(kit.id, l.name)?.split(" ").filter((x) => x.length > 2 && x !== "deep" && list.includes(x)) ?? [];
    if (by.length && wide(l)) return { look: l.name, by };
  }
  return undefined;
}

const AreaWords: [LookArea, string][] = [
  ["ground", "(?:ground floor|ground storey|ground level|first floor|street level|shop ?fronts?)"],
  ["upper", "(?:upper (?:floors?|storeys?|levels?)|floors above|storeys above)"],
  ["balconies", "balcon(?:y|ies)"],
  ["roof", "(?:roof(?: and its)?(?: edge| line)?|parapet|top edge)"],
];
const Joint = /^(?:with|and|a|an|the|in|of|on|but|its|is|are|has|have|to|painted|keep|make|for|no|some|few|many|more|round|along|at|from)$/;

/**
 * What words say about a building's looks and weathering, put on a plan once its kit is read: "pink with a green ground
 * floor", "dirty green", "abandoned". A word that named a look doesn't also weather it.
 */
export function readLooks(kit: Looks, plan: BuildingPlan, words: string, recipes?: WeatheringRecipe[]): void {
  let w = ` ${words.toLowerCase().replace(/[-_]/g, " ").replace(/[^a-z0-9., ]+/g, " ").replace(/[.,]/g, " , ").replace(/\s+/g, " ").trim()} `;
  const looks = { ...plan.looks };
  // The last place that is named with a look: "some balconies, the balconies in green".
  for (const [area, r] of AreaWords) for (const m of [...w.matchAll(new RegExp(` ${r}(?= )`, "g"))].reverse()) {
    // The words right before it ("a green ground floor"), else those after it ("the ground floor in green").
    const before: string[] = [], after: string[] = [];
    for (const x of w.slice(0, m.index).trim().split(" ").reverse()) {
      if (!x || x === "," || Joint.test(x) || before.length === 4) break;
      before.unshift(x);
    }
    const rest = w.slice(m.index! + m[0].length).trim().split(" ");
    while (rest.length && /^(?:in|is|are|painted|to|a|the)$/.test(rest[0])) rest.shift();
    for (const x of rest) {
      if (!x || x === "," || Joint.test(x) || after.length === 4) break;
      after.push(x);
    }
    const found = lookIn(kit, before.join(" ")) ?? lookIn(kit, after.join(" "));
    if (!found) continue;
    if (found.look === "default") delete looks[area];
    else looks[area] = found.look;
    const mine = before.length && lookIn(kit, before.join(" ")) ? before : after;
    w = w.replace(` ${mine.join(" ")} `, " ");
    break;
  }
  const whole = lookIn(kit, w);
  if (whole) {
    plan.look = whole.look;
    if (/ (?:all|whole|everywhere|all over) /.test(w)) for (const a of LookAreas) if (looks[a.id] === plan.looks?.[a.id]) delete looks[a.id];
    for (const x of whole.by) w = w.replace(` ${x} `, " ");
  }
  setLooks(plan, looks);
  const wear = weatheringFromWords(w, plan.weathering, recipes);
  if (wear === null) delete plan.weathering;
  else if (wear) plan.weathering = wear;
}

/** Looks by area kept only where they differ from the whole building's. */
export function setLooks(plan: BuildingPlan, looks: BuildingPlan["looks"]): void {
  const mine = Object.fromEntries(Object.entries(looks ?? {}).filter(([, l]) => l && l !== plan.look));
  if (Object.keys(mine).length) plan.looks = mine;
  else delete plan.looks;
}

/** The part of the building a piece is in, for its look. */
export const areaOf = (p: Pick<BuildingPart, "slot" | "role">): LookArea => (p.role === "balcony" ? "balconies" : p.role === "roof" || p.role === "edge" ? "roof" : / 1-/.test(p.slot) ? "ground" : "upper");

/** The kit's looks that change pieces of this building, with how many of them each does; `area`: of one part of it. */
export function looksOn(kit: Kit, parts: BuildingPart[], area?: LookArea): { name: string; pieces: number; of: number; used: number }[] {
  const mine = parts.filter((p) => p.role !== "glass" && p.role !== "behind" && (!area || areaOf(p) === area));
  const pieces = new Map(kit.pieces.map((p) => [p.mesh, p]));
  return kit.looks
    .filter((l) => l.name !== "default")
    .map((l) => ({ name: l.name, used: l.used, of: mine.length, pieces: mine.filter((p) => { const k = pieces.get(p.mesh); return !!k && usable(k, l.name) !== "default"; }).length }))
    .filter((l) => l.pieces)
    .sort((a, b) => b.pieces - a.pieces || b.used - a.used);
}

export const newPlan = (kit: string, seed = 1): BuildingPlan => ({
  kit, look: "default", width: 18, depth: 12, storeys: 4,
  sides: { front: "street", right: "windows", back: "windows", left: "windows" },
  shops: "none", windows: "some", balconies: "none", edge: true, seed, swaps: {},
});

const AmountWords: Record<Amount, string> = { none: "no", few: "a few", some: "some", many: "many" };

/** What two plans differ in, in plain words. */
export function changesIn(a: BuildingPlan, b: BuildingPlan): string[] {
  const said: string[] = [];
  const st = (n: number) => `${n} ${n === 1 ? "storey" : "storeys"}`;
  if (a.kit !== b.kit) said.push(`in ${KitStyles.find((s) => s.id === b.kit)?.title ?? b.kit}`);
  if (a.storeys !== b.storeys) said.push(st(b.storeys));
  if (a.width !== b.width || a.depth !== b.depth) said.push(`${b.width} by ${b.depth} m`);
  for (const s of Sides) if (a.sides[s] !== b.sides[s]) said.push(b.sides[s] === "street" ? `the ${s} on the street` : b.sides[s] === "plain" ? `a plain ${s}` : `windows on the ${s}`);
  if (a.shops !== b.shops) said.push(b.shops === "none" ? "no shops" : b.shops === "one" ? "a shop on the ground floor" : "shops along the street");
  if (a.windows !== b.windows) said.push(`${AmountWords[b.windows]} windows`);
  if (a.balconies !== b.balconies) said.push(`${AmountWords[b.balconies]} balconies`);
  if (a.edge !== b.edge) said.push(b.edge ? "an edge round the roof" : "no edge round the roof");
  if (a.look !== b.look) said.push(b.look === "default" ? "its usual look" : `the look ${lookSaid(b.kit, b.look)}`);
  for (const { id, label } of LookAreas) if (a.looks?.[id] !== b.looks?.[id]) said.push(b.looks?.[id] ? `its ${label} ${lookSaid(b.kit, b.looks[id]!)}` : `its ${label} as the rest`);
  if (!b.weathering && a.weathering) said.push("clean, no weathering");
  if (b.weathering && !sameWeathering(a.weathering, b.weathering)) {
    const now = a.weathering, but = (w: BuildingWeathering) => ({ ...b.weathering!, amount: w.amount, seed: w.seed });
    said.push(
      now && sameWeathering(now, but(now)) && now.seed !== b.weathering.seed ? "another version of its weathering"
      : now && sameWeathering(now, but(now)) ? `${b.weathering.amount > now.amount ? "more" : "less"} of its weathering, ${Math.round(b.weathering.amount * 100)}%`
      : `weathered (${describeBuildingWeathering(b.weathering)})`,
    );
  }
  if (a.seed !== b.seed) said.push("another version");
  return said;
}

const copy = (p: BuildingPlan): BuildingPlan => ({ ...p, sides: { ...p.sides }, swaps: { ...p.swaps }, ...(p.looks ? { looks: { ...p.looks } } : {}), ...(p.weathering ? { weathering: { ...p.weathering, kinds: [...p.weathering.kinds] } } : {}) });

/** A new building's plan from words. Its looks and weathering come once its kit is read: `readLooks`. */
export function planFromWords(words: string, opts: { kit?: string; seed?: number } = {}): BuildingPlan {
  const style = opts.kit ? findStyle(opts.kit) : styleFor(words);
  if (opts.kit && !style) throw new KitError(`EDGEfab knows no building style called ${opts.kit}. It knows: ${KitStyles.map((s) => s.title).join(", ")}.`);
  const plan = newPlan((style ?? KitStyles.find((s) => s.id === "wat_kab_building_f")!).id, opts.seed);
  readWords(words, plan, true);
  return plan;
}

/** A plan changed by words. `said` is empty when nothing in them was understood. */
export function changePlan(plan: BuildingPlan, words: string, kit?: Pick<Kit, "id" | "looks">, recipes?: WeatheringRecipe[]): { plan: BuildingPlan; said: string[] } {
  const next = copy(plan);
  const style = styleFor(words);
  const named = style && (Places.some(([r]) => r.test(words.toLowerCase())) || words.toLowerCase().includes(style.title.toLowerCase()));
  if (named && style.id !== plan.kit) {
    next.kit = style.id;
    next.look = "default";
    delete next.looks;
    next.swaps = {};
  }
  // "another version of the weathering" is about the weathering, not the building.
  const again = / ?\b(?:another|a different|a new|other|new|different) (?:version of (?:the |its )?)?(?:weathering|dirt|grime|rust|wear)\b|\bweather it (?:again|differently)\b/i;
  if (next.weathering && again.test(words)) {
    next.weathering.seed++;
    words = words.replace(again, " ");
  }
  readWords(words, next, false);
  if (kit && kit.id === next.kit) readLooks(kit, next, words, recipes);
  // A piece put somewhere by hand stays while its place does.
  if (next.width !== plan.width || next.depth !== plan.depth || next.seed !== plan.seed) next.swaps = {};
  return { plan: next, said: changesIn(plan, next) };
}

// ---------------------------------------------------------------- layout

type Vec2 = [number, number];
const turned = ([x, y]: Vec2, turn: number): Vec2 => {
  const c = Math.round(Math.cos((turn * Math.PI) / 180)), s = Math.round(Math.sin((turn * Math.PI) / 180));
  return [x * c - y * s + 0, x * s + y * c + 0];
};
/** A piece's turn on each side: its -X runs along the side, its +Y faces out. */
const Turn: Record<Side, number> = { front: 180, right: 270, back: 0, left: 90 };

function random(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Odd ones, taken only when a style has nothing else for the place. */
const Odd = /dest|opened|cap_|filler|interior|drywall|2sided|double_sided|frame|transition|shield|hole|_end|step|_left|_right|tri_|basement|_bm_|_bps|nowindows|spidertank|pipes|panels|deco|anim|slope|gate|modern|addon|obl|_lod/;

/** A straight piece and the whole metres it takes along the wall. */
interface Straight {
  p: KitPiece;
  w: number;
  /** Its right end from the pivot, whole metres (0 in most styles). */
  hi: number;
  face: Face;
}

interface Tier {
  /** Metres. */
  high: number;
  walls: Straight[];
  windows: Straight[];
  doors: Straight[];
  shops: Straight[];
  corners: { p: KitPiece; shape: CornerShape; face?: Face }[];
}

const straightOf = (p: KitPiece): { w: number; hi: number } | undefined => {
  const lo = Math.round(p.box.min[0]), hi = Math.round(p.box.max[0]);
  if (hi - lo < 1 || Math.abs(p.box.min[0] - lo) > 0.12 || Math.abs(p.box.max[0] - hi) > 0.12) return undefined;
  return { w: hi - lo, hi };
};

const family = (name: string) => /_([a-z]{1,2})(?:_merged)?$/.exec(name)?.[1] ?? "";
const holed = (s: { face?: Face }) => (s.face?.open ?? 0) > 0.03;

function tierOf(kit: Kit, faces: Map<string, Face>, ground: boolean, high: number): Tier {
  const all = kit.pieces.filter(
    (p) => !p.broken && !p.angle && Math.abs(p.box.max[2] - high) < 0.3 && (ground ? p.storey !== "upper" : p.storey !== "ground") && (ground || p.box.min[2] > -0.45),
  );
  const straight = (test: (p: KitPiece, f: Face) => boolean): Straight[] => {
    const l = all.flatMap((p) => {
      const s = straightOf(p), f = faces.get(p.mesh);
      return !p.corner && s && f && p.box.max[1] < 1.3 && p.box.min[1] > -1.6 && test(p, f) ? [{ p, ...s, face: f }] : [];
    });
    return l;
  };
  const windowed = (p: KitPiece, f: Face) => (p.kind === "window" || f.window >= 0.08) && p.kind !== "door" && p.kind !== "shopfront" && f.open < 0.6;
  const doors = straight((p) => p.kind === "door");
  return {
    high,
    walls: straight((p, f) => p.kind === "wall" && f.window < 0.08 && f.open <= 0.03),
    windows: straight(windowed),
    doors: doors.length ? doors : straight((p, f) => ground && p.kind === "wall" && f.open > 0.2 && f.open < 0.7 && !Odd.test(p.name.replace(/gate/, ""))),
    shops: straight((p) => p.kind === "shopfront" || (ground && p.kind === "door" && /double|large|garage/.test(p.name) && p.width > 2.5)),
    corners: all.flatMap((p) => {
      const shape = p.corner === "outer" && ["wall", "window", "pillar"].includes(p.kind) ? cornerShape(p.box, faces.get(p.mesh)?.out) : undefined;
      return shape && (faces.get(p.mesh)?.open ?? 0) < 0.12 ? [{ p, shape, face: faces.get(p.mesh) }] : [];
    }),
  };
}

/** The heights a style's straight walls and windows come in, the best to build with first. */
function heightsOf(kit: Kit, faces: Map<string, Face>, ground: boolean): number[] {
  const n = new Map<number, { used: number; windows: boolean }>();
  for (const p of kit.pieces) {
    if (p.broken || p.corner || p.angle || !["wall", "window", ...(ground ? ["door", "shopfront"] : [])].includes(p.kind) || p.box.max[2] < 2.8 || p.box.max[2] > 8.3) continue;
    if (ground ? p.storey !== "ground" : p.storey === "ground") continue;
    if (!straightOf(p) || Odd.test(p.name)) continue;
    const h = Math.round(p.box.max[2]);
    const e = n.get(h) ?? { used: 0, windows: false };
    e.used += p.used;
    e.windows ||= p.kind === "window" || (p.kind === "wall" && (faces.get(p.mesh)?.window ?? 0) >= 0.08);
    n.set(h, e);
  }
  // One storey to a piece gives any number of storeys, so it comes first when it has windows.
  const score = ([h, e]: [number, { used: number; windows: boolean }]) => Math.log2(1 + e.used) + (e.windows ? 10 : 0) + (h <= 4 ? 4 : 0);
  return [...n].sort((a, b) => score(b) - score(a)).map(([h]) => h);
}

/** The best of a list for a place, by the city's own use, one family of pieces, and the seed. */
function pick<T extends { p: KitPiece; face?: Face }>(list: T[], key: string, near = "", loose = 1): T | undefined {
  const score = (t: T) =>
    Math.log2(1 + t.p.used) * 0.6 + (t.p.used ? 2 : 0) - (Odd.test(t.p.name) ? 6 : 0) - (holed(t) ? 3 : 0) + (near && family(t.p.name) === near ? 3 : 0) + (t.p.whole ? 0.5 : 0) + random(`${key}|${t.p.mesh}`) * 3 * loose;
  return [...list].sort((a, b) => score(b) - score(a))[0];
}

/** Pieces that fill whole metres exactly, the fewest; undefined when their widths can't. */
function fill(walls: Map<number, Straight>, metres: number): Straight[] | undefined {
  if (metres === 0) return [];
  if (metres < 0 || Math.abs(metres - Math.round(metres)) > 0.01) return undefined;
  const n = Math.round(metres);
  const best: (number[] | undefined)[] = [[]];
  const widths = [...walls.keys()].sort((a, b) => b - a);
  for (let i = 1; i <= n; i++) {
    let b: number[] | undefined;
    for (const w of widths) {
      const r = w <= i ? best[i - w] : undefined;
      if (r && (!b || r.length + 1 < b.length)) b = [...r, w];
    }
    best[i] = b;
  }
  return best[n]?.sort((a, b) => b - a).map((w) => walls.get(w)!);
}

interface Bay {
  at: number;
  w: number;
  windows: boolean;
}

/** One row's pieces along a side, with what each is. */
type Row = { s: Straight; at: number; role: "wall" | "window" | "door" | "shop"; bay?: number }[];

interface Chosen {
  tier: Tier;
  walls: Map<number, Straight>;
  windows: Map<number, Straight>;
  doors?: Straight;
  shops: Map<number, Straight>;
  corner?: Tier["corners"][number];
}

/**
 * A building's plan laid out: every piece, where it stands and its turn. The front is on -Y with the middle of the
 * building at 0, the ground at 0. The plan comes back with the size it got: whole pieces only.
 */
export function layOutBuilding(kit: Kit, faces: Map<string, Face>, wanted: BuildingPlan, borrowed?: Kit): BuildingLayout {
  const plan = copy(wanted);
  const notes: string[] = [];
  const key = (s: string) => `${plan.kit}|${plan.seed}|${s}`;

  // 1. The rows: how high each is, and its pieces.
  const upHeights = heightsOf(kit, faces, false), groundHeights = heightsOf(kit, faces, true);
  const pickHigh = (list: number[], other: number[]) => list[0] ?? other[0];
  const storey = kit.storey;
  const upHigh = pickHigh(upHeights, groundHeights);
  if (!upHigh) throw new KitError(`${kit.title} has no walls EDGEfab can build with.`);
  const groundHigh = pickHigh(groundHeights.includes(upHigh) ? [upHigh] : groundHeights, [upHigh]);
  const up = usableTier(kit, faces, false, upHigh);
  let ground = tierOf(kit, faces, true, groundHigh);
  if (!ground.walls.length && !ground.windows.length) ground = { ...up, doors: ground.doors, shops: ground.shops };
  const rows: { high: number; ground: boolean }[] = [{ high: ground.high, ground: true }];
  const storeysIn = (h: number) => Math.max(1, Math.round(h / storey - 0.2));
  let left = plan.storeys - storeysIn(ground.high);
  while (left > 0) {
    rows.push({ high: up.high, ground: false });
    left -= storeysIn(up.high);
  }
  if (left < 0) {
    plan.storeys -= left;
    notes.push(`${kit.title}'s pieces are two storeys high, so it has ${plan.storeys} storeys.`);
  }

  // 2. The pieces for this building: one main window, and what goes with it.
  const main = pick(up.windows.filter((s) => s.w <= 6 && s.w >= 2).length ? up.windows.filter((s) => s.w <= 6 && s.w >= 2) : up.windows, key("window"));
  const choose = (tier: Tier, name: string, near: string): Chosen => {
    const by = (list: Straight[], what: string) => {
      const m = new Map<number, Straight>();
      for (const w of new Set(list.map((s) => s.w))) m.set(w, pick(list.filter((s) => s.w === w), key(`${name}-${what}-${w}`), near, 0.4)!);
      return m;
    };
    const walls = by(tier.walls, "wall");
    // Odd walls (ends, steps) only when the usual ones leave a style with nothing.
    const plain = new Map([...walls].filter(([, s]) => !Odd.test(s.p.name)));
    return { tier, walls: plain.size ? plain : walls, windows: by(tier.windows, "window"), doors: pick(tier.doors.filter((s) => s.w <= 6), key(`${name}-door`), near, 0.6), shops: by(tier.shops, "shop") };
  };
  const near = main ? family(main.p.name) : "";
  const upper = choose(up, "up", near), low = choose(ground, "ground", near);
  if (main) upper.windows.set(main.w, main);
  // One of the same size that comes in the look asked for, where the one picked doesn't: a look few pieces have.
  const wearing = <T extends { p: KitPiece; face?: Face }>(now: T, list: T[], what: string, ground: boolean): T => {
    const look = plan.looks?.[ground ? "ground" : "upper"] ?? plan.look;
    if (look === "default" || usable(now.p, look) !== "default") return now;
    const holes = holed(now);
    return pick(list.filter((s) => usable(s.p, look) !== "default" && (holes || !holed(s)) && !Odd.test(s.p.name)), key(what), near, 0.4) ?? now;
  };
  for (const c of new Set([upper, low])) {
    const g = c === low, name = g ? "ground" : "up";
    for (const [w, s] of c.walls) c.walls.set(w, wearing(s, c.tier.walls.filter((x) => x.w === w), `${name}-wall-${w}`, g));
    for (const [w, s] of c.windows) c.windows.set(w, wearing(s, c.tier.windows.filter((x) => x.w === w), `${name}-window-${w}`, g));
    for (const [w, s] of c.shops) c.shops.set(w, wearing(s, c.tier.shops.filter((x) => x.w === w), `${name}-shop-${w}`, g));
    if (c.doors) c.doors = wearing(c.doors, c.tier.doors.filter((x) => x.w === c.doors!.w), `${name}-door`, g);
  }
  /** `like`: metres the corners above take along a side, which this row's must match by whole metres. */
  const cornerFor = (tier: Tier, name: string, like?: number) => {
    const whole = (c: { shape: CornerShape }) => c.shape.arms.every((a) => Math.abs(a - Math.round(a)) < 0.03);
    const fits = tier.corners.filter((c) => (like === undefined || Math.abs((2 * c.shape.arms[0] - like) - Math.round(2 * c.shape.arms[0] - like)) < 0.02) && c.shape.arms[0] === c.shape.arms[1] && c.shape.arms[0] <= 6);
    const pool = fits.filter(whole).length ? fits.filter(whole) : fits;
    const best = pick(pool, key(`${name}-corner`), near, 0.6);
    return best && wearing(best, pool.filter((c) => c.shape.arms[0] === best.shape.arms[0]), `${name}-corner`, tier === ground);
  };
  const armOf = (c: Chosen) => c.corner?.shape.arms[0] ?? 0;
  upper.corner = cornerFor(up, "up");
  low.corner = cornerFor(ground, "ground", 2 * armOf(upper)) ?? (ground.high === up.high ? upper.corner : undefined);
  if (!low.corner && Math.abs(2 * armOf(upper) - Math.round(2 * armOf(upper))) > 0.02) {
    // Its corner takes part of a metre and the ground floor has none to match: both do without.
    upper.corner = undefined;
    low.corner = cornerFor(ground, "ground", 0);
  }

  // 3. The size: the nearest whose sides fill with whole pieces, on every row.
  const unit = main?.w ?? [...upper.walls.keys()].sort((a, b) => b - a).find((w) => w <= 6) ?? 3;
  const baysOf = (c: Chosen, long: number, side: Side): Bay[] | undefined => {
    const inner = long - 2 * armOf(c);
    if (inner < 0) return undefined;
    for (let n = Math.floor(inner / unit + 0.001); n >= 0; n--) {
      const rest = Math.round((inner - n * unit) * 100) / 100;
      const half = fill(c.walls, rest / 2);
      const [a, b] = half ? [rest / 2, rest / 2] : fill(c.walls, rest) ? [rest, 0] : [-1, -1];
      if (a < 0) continue;
      const bays: Bay[] = [];
      if (a) bays.push({ at: armOf(c), w: a, windows: false });
      for (let i = 0; i < n; i++) bays.push({ at: armOf(c) + a + i * unit, w: unit, windows: windowed(i, n, plan.windows, plan.sides[side]) });
      if (b) bays.push({ at: long - armOf(c) - b, w: b, windows: false });
      return bays;
    }
    return undefined;
  };
  // Its bays under the storeys above's, or its own when its pieces can't keep to those.
  const rowOf = (c: Chosen, long: number, side: Side, row: number): Row | undefined => filled(c, long, side, row, baysOf(upper, long, side)) ?? filled(c, long, side, row, baysOf(c, long, side));
  const filled = (c: Chosen, long: number, side: Side, row: number, bays: Bay[] | undefined): Row | undefined => {
    if (!bays) return undefined;
    const isGround = row === 0;
    const out: Row = [];
    const wallsAt = (at: number, w: number, bay?: number): boolean => {
      const l = fill(c.walls, w);
      if (!l) return false;
      for (const s of l) {
        out.push({ s, at, role: "wall", bay });
        at += s.w;
      }
      return true;
    };
    /** A bay filled by one piece, by copies of it, or by it with walls beside it. */
    const put = (list: Map<number, Straight>, role: "window" | "door" | "shop", bay: Bay, n: number): boolean => {
      const exact = list.get(bay.w);
      if (exact) return !!out.push({ s: exact, at: bay.at, role, bay: n });
      for (const w of [...list.keys()].filter((x) => x < bay.w).sort((a, b) => b - a)) {
        const s = list.get(w)!;
        if (role !== "door" && Math.abs(bay.w % w) < 0.01) {
          for (let at = bay.at; at < bay.at + bay.w - 0.01; at += w) out.push({ s, at, role, bay: n });
          return true;
        }
        const rest = bay.w - w;
        const mark = out.length;
        if (fill(c.walls, rest / 2)) {
          wallsAt(bay.at, rest / 2, n);
          out.push({ s, at: bay.at + rest / 2, role, bay: n });
          return wallsAt(bay.at + rest / 2 + w, rest / 2, n);
        }
        out.push({ s, at: bay.at, role, bay: n });
        if (wallsAt(bay.at + w, rest, n)) return true;
        out.length = mark;
      }
      return false;
    };
    const start = armOf(c), end = long - armOf(c);
    // The bays of the storeys above that this row has room for; the rest is wall.
    const mine = bays.filter((b) => b.at >= start - 0.01 && b.at + b.w <= end + 0.01);
    const first = mine[0]?.at ?? end, last = mine.length ? mine[mine.length - 1].at + mine[mine.length - 1].w : end;
    if (!wallsAt(start, first - start)) return undefined;
    const street = isGround && plan.sides[side] === "street";
    const open = mine.filter((b) => b.w >= 2);
    const doorBay = street && side === "front" ? open[Math.floor(open.length / 2)] : undefined;
    const shopBays = new Set<Bay>();
    if (street && plan.shops !== "none") {
      const rest = open.filter((b) => b !== doorBay);
      if (plan.shops === "all") rest.forEach((b) => shopBays.add(b));
      else if (side === "front") rest.slice(0, Math.max(1, Math.round(6 / unit))).forEach((b) => shopBays.add(b));
    }
    for (const [n, b] of mine.entries()) {
      if (b === doorBay && c.doors && put(new Map([[c.doors.w, c.doors]]), "door", b, n)) continue;
      if (shopBays.has(b) && put(c.shops, "shop", b, n)) continue;
      if ((b.windows || shopBays.has(b)) && put(c.windows, "window", b, n)) continue;
      if (wallsAt(b.at, b.w, n)) continue;
      if (put(c.windows, "window", b, n)) continue;
      return undefined;
    }
    if (!wallsAt(last, end - last)) return undefined;
    return out;
  };
  const sized = (want: number, sides: Side[]): number => {
    const base = 2 * armOf(upper) % 1;
    for (let d = 0; d <= 12; d++) for (const n of d ? [Math.round(want) - d, Math.round(want) + d] : [Math.round(want)]) {
      const long = n + base;
      if (long >= 2 && sides.every((s) => rowOf(upper, long, s, 1) && rowOf(low, long, s, 0))) return long;
    }
    throw new KitError(`${kit.title}'s pieces don't fill a wall about ${Math.round(want)} m long. Try another width.`);
  };
  plan.width = sized(plan.width, ["front", "back"]);
  plan.depth = sized(plan.depth, ["right", "left"]);

  // 4. Every piece where it stands.
  const parts: BuildingPart[] = [], base: BuildingPart[] = [];
  const W = plan.width / 2, D = plan.depth / 2;
  const startOf: Record<Side, Vec2> = { front: [-W, -D], right: [W, -D], back: [W, D], left: [-W, D] };
  const swapped = (slot: string, p: KitPiece): KitPiece => {
    const other = plan.swaps[slot] ? kit.pieces.find((x) => x.name === plan.swaps[slot]) : undefined;
    if (!other) return p;
    const a = straightOf(p), b = straightOf(other);
    return p.corner || (a && b && a.w === b.w) ? other : p;
  };
  const place = (p: KitPiece, slot: string, role: BuildingPart["role"], at: [number, number, number], turn: number, stretch = 1): void => {
    const name = `${slot} ${p.name}`;
    const scale = stretch === 1 ? {} : { scale: [stretch, 1, 1] as [number, number, number] };
    parts.push({ slot, role, mesh: p.mesh, look: usable(p, plan.looks?.[areaOf({ slot, role })] ?? plan.look), at, turn, ...scale, name });
    if (!p.whole) for (const w of p.with ?? []) {
      if (w.share < 0.5) continue;
      const [x, y] = turned([w.at[0] * stretch, w.at[1]], turn);
      parts.push({ slot, role: "glass", mesh: w.mesh, look: "default", at: [at[0] + x, at[1] + y, at[2] + w.at[2]], turn: (turn + w.turn) % 360, ...(w.turn % 180 ? {} : scale), name: `${name} glass` });
    }
  };
  /**
   * A straight piece on a side, `along` metres from the side's start and `inward` of its line. With no corner piece, the
   * front and the back reach `past` both ends, over the sides' thickness, so no notch is left at the corner.
   */
  const onSide = (s: Side, p: KitPiece, along: number, z: number, slot: string, role: BuildingPart["role"], inward = 0, past = 0, facing?: "in"): void => {
    const run = turned([-1, 0], Turn[s]), out = turned([0, 1], Turn[s]), hi = Math.round(p.box.max[0]);
    const reach = s === "front" || s === "back" ? past : 0, stretch = 1 + (2 * reach) / plan.width;
    // Turned about, it runs the other way: its pivot is at its far end.
    const k = (facing ? along - Math.round(p.box.min[0]) : along + hi) * stretch - reach;
    place(p, slot, role, [startOf[s][0] + run[0] * k - out[0] * inward, startOf[s][1] + run[1] * k - out[1] * inward, z], (Turn[s] + (facing ? 180 : 0)) % 360, stretch);
  };
  /** A corner where a side starts, meeting the side before it. */
  const atCorner = (s: Side, p: KitPiece, shape: CornerShape, z: number, slot: string, role: BuildingPart["role"]): void => {
    const before = Sides[(Sides.indexOf(s) + 3) % 4];
    const outs = [turned([0, 1], Turn[s]), turned([0, 1], Turn[before])];
    const same = (a: Vec2, b: Vec2) => a[0] === b[0] && a[1] === b[1];
    for (const turn of [0, 90, 180, 270]) {
      const x = turned([shape.out[0], 0], turn), y = turned([0, shape.out[1]], turn);
      if (!((same(x, outs[0]) && same(y, outs[1])) || (same(x, outs[1]) && same(y, outs[0])))) continue;
      const c = turned(shape.at, turn);
      place(p, slot, role, [startOf[s][0] - c[0], startOf[s][1] - c[1], z], turn);
      return;
    }
  };

  /** The same place a row further down, in plain wall. */
  const under = (put: () => void): void => {
    const from = parts.length;
    put();
    for (const p of parts.splice(from)) base.push({ ...p, slot: `base ${p.slot}`, name: `base ${p.name}`, role: p.role === "corner" || p.role === "glass" ? p.role : "wall" });
  };

  let z = 0, bare = 0;
  const balcony = pickBalcony(kit, key("balcony"), unit);
  /** On each side and row, the first bay a balcony fits, for a building too narrow for every second one. */
  const spare = new Map<string, () => void>();
  for (const [r, row] of rows.entries()) {
    const c = row.ground ? low : upper;
    const thick = Math.max(0, ...[...c.walls.values(), ...c.windows.values()].slice(0, 1).map((x) => Math.min(0.8, x.p.box.max[1])));
    for (const s of Sides) {
      const long = s === "front" || s === "back" ? plan.width : plan.depth;
      if (c.corner) {
        const slot = `${s} ${r + 1}-0`, p = swapped(slot, c.corner.p);
        const shape = cornerShape(p.box, faces.get(p.mesh)?.out) ?? c.corner.shape;
        atCorner(s, p, shape, z, slot, "corner");
        if (r === 0) under(() => atCorner(s, p, shape, -row.high, slot, "corner"));
      }
      const line = rowOf(c, long, s, r) ?? [];
      let taken = 0;
      for (const [n, e] of line.entries()) {
        const past = c.corner ? 0 : thick;
        const slot = `${s} ${r + 1}-${n + 1}`, p = swapped(slot, e.s.p);
        onSide(s, p, e.at, z, slot, e.role, 0, past);
        if (r === 0) {
          let at = e.at;
          for (const b of e.role === "wall" ? [e.s] : fill(c.walls, e.s.w) ?? fill(upper.walls, e.s.w) ?? [e.s]) {
            under(() => onSide(s, b.p, at, -row.high, slot, "wall", 0, past));
            at += b.w;
          }
        }
        // An opening with nothing in it would show an empty shell: a plain wall stands behind it.
        if ((faces.get(p.mesh)?.open ?? 0) > 0.015) {
          const back = fill(c.walls, e.s.w) ?? fill(upper.walls, e.s.w);
          let at = e.at;
          for (const b of back ?? []) {
            onSide(s, b.p, at, z, slot, "behind", Math.max(0.35, b.p.box.max[1] + 0.1), past);
            at += b.w;
          }
          if (!back) bare++;
        }
        // A balcony as wide as two windows takes a pair of them.
        const pair = balcony && balcony.w > e.s.w ? line.find((o) => o.role === "window" && Math.abs(o.at - e.at - e.s.w) < 0.01 && o.s.w === e.s.w) : undefined;
        const fits = balcony && e.role === "window" && e.at >= taken && (balcony.w === e.s.w || (pair && balcony.w === 2 * e.s.w));
        if (!row.ground && balcony && fits && plan.sides[s] !== "plain" && !spare.has(`${s} ${r}`)) {
          const foot = z;
          spare.set(`${s} ${r}`, () => onSide(s, balcony.p, e.at, foot, slot, "balcony", 0, past));
        }
        if (!row.ground && balcony && fits && plan.sides[s] !== "plain" && balconied(e.bay ?? n, r, plan.balconies, /middle/.test(balcony.p.name))) {
          onSide(s, balcony.p, e.at, z, slot, "balcony", 0, past);
          taken = e.at + balcony.w;
        }
      }
    }
    z += row.high;
  }
  if (plan.balconies !== "none" && balcony && !parts.some((p) => p.role === "balcony")) {
    if (!spare.size) notes.push(`No side of it has room for one of ${kit.title}'s balconies.`);
    for (const [place, put] of spare) if (plan.balconies !== "few" || place.startsWith("front")) put();
  }
  if (plan.balconies !== "none" && !balcony) notes.push(`${kit.title} has no balcony that fits its windows.`);
  if (bare) notes.push(`${bare} openings have nothing behind them.`);
  if (plan.shops !== "none" && !low.shops.size) notes.push(`${kit.title} has no shop fronts: its ground floor windows stand in for them.`);
  if (plan.sides.front === "street" && !low.doors) notes.push(`${kit.title} has no door piece.`);

  // 5. The roof, and an edge round it.
  const lid = plan.edge ? edgeRound(kit, faces, plan, key, near, z, onSide, atCorner) : undefined;
  // The walls' tops can stand out from the walls' line: the roof goes out to them, never past the ones further in.
  const last = rows.length, tops = parts.flatMap((p) => (p.role !== "behind" && p.role !== "glass" && p.role !== "balcony" && p.slot.includes(` ${last}-`) ? [faces.get(p.mesh)?.top ?? []] : [])).filter((t) => t.length === 2);
  const out = lid || !tops.length ? 0 : Math.max(0, Math.min(1, Math.max(...tops.map((t) => t[0]!)), Math.min(...tops.map((t) => t[1]!)) - 0.02));
  roofOver(kit, faces, borrowed, plan, key, z + (lid === undefined ? 0 : lid + 0.02), Math.round(out * 100) / 100, parts, notes);
  return { plan, parts, base, height: z, notes };
}

/** The storeys' pieces, or the ground floor's for a style that has only those. */
function usableTier(kit: Kit, faces: Map<string, Face>, ground: boolean, high: number): Tier {
  const t = tierOf(kit, faces, ground, high);
  return t.walls.length || t.windows.length ? t : tierOf(kit, faces, true, high);
}

/** Whether a bay has a window: from the middle out, so a side looks the same from both ends. */
function windowed(i: number, n: number, amount: Amount, side: SideKind): boolean {
  const from = Math.abs(i - (n - 1) / 2) + (n % 2 ? 0 : 0.5);
  const a = side === "plain" ? "none" : amount;
  if (a === "none") return false;
  if (a === "many") return true;
  if (a === "few") return Math.round(from) % 3 === (n < 3 ? Math.round(from) % 3 : 1);
  return n < 4 || Math.round(from) % 3 !== 2;
}

/** `joined`: made to run on along a side, with no ends of its own. */
const balconied = (bay: number, row: number, amount: Amount, joined: boolean): boolean => amount === "many" || (joined && amount !== "none") || (amount === "some" ? bay % 2 === 1 : amount === "few" && (bay + row) % 4 === 1);

function pickBalcony(kit: Kit, key: string, unit: number): { p: KitPiece; w: number } | undefined {
  // One named 6 m and 3 m wide is half of a balcony, with one end.
  const whole = (name: string, w: number) => Number(/_[wl](\d+)/.exec(name)?.[1] ?? w * 100) === w * 100;
  const list = kit.pieces.flatMap((p) => {
    const lo = Math.round(p.box.min[0]), hi = Math.round(p.box.max[0]);
    return p.kind === "balcony" && !p.broken && !p.corner && !p.angle && hi === 0 && (-lo === unit || -lo === 2 * unit) && whole(p.name, -lo) && p.box.min[1] > -0.5 && p.box.max[1] > 0.8 && p.box.max[2] > 0.7 && p.box.max[2] < 4.2 && !/support|floor|window|roof|porch|_left|_right/.test(p.name) ? [{ p, w: hi - lo }] : [];
  });
  // An open one before a bay two storeys share or that needs a lid.
  const open = list.filter((b) => b.p.box.max[2] < 1.7), slim = list.filter((b) => b.p.box.max[1] < 3);
  return pick(open.length ? open : slim.length ? slim : list, key);
}

/** Flat tiles over the whole outline, each stretched a little so that whole ones fill it. */
function roofOver(kit: Kit, faces: Map<string, Face>, borrowed: Kit | undefined, plan: BuildingPlan, key: (s: string) => string, top: number, out: number, parts: BuildingPart[], notes: string[]): void {
  const width = plan.width + 2 * out, depth = plan.depth + 2 * out;
  // Some have holes in them: a broken roof, or half a floor.
  const flat = (k: Kit) => roofTiles(k).filter((p) => (faces.get(p.mesh)?.open ?? 0) < 0.01);
  let from = kit, tiles = flat(kit);
  if (!tiles.length && borrowed) {
    from = borrowed;
    tiles = flat(borrowed);
    if (tiles.length) notes.push(`${kit.title} has no flat roof of its own: it wears ${borrowed.title}'s.`);
  }
  if (!tiles.length) {
    notes.push(`${kit.title} has no flat roof piece, so its top is open.`);
    return;
  }
  const rank = (p: KitPiece) => (p.kind === "roof" ? 0 : p.kind === "floor" ? 1 : 2);
  const kind = Math.min(...tiles.map(rank));
  const cost = (size: number) => [width, depth].reduce((c, l) => c + Math.abs(l / (Math.max(1, Math.round(l / size)) * size) - 1), 0) - size * 0.004;
  const p = tiles.filter((t) => rank(t) === kind).sort((a, b) => cost(Math.round(a.width)) - cost(Math.round(b.width)) || b.used - a.used || random(key(a.name)) - random(key(b.name)))[0];
  const nx = Math.max(1, Math.round(width / p.width)), ny = Math.max(1, Math.round(depth / p.width));
  const w = width / nx, d = depth / ny;
  const sx = w / (p.box.max[0] - p.box.min[0]), sy = d / (p.box.max[1] - p.box.min[1]);
  // A hair under the walls' top, so the two never flicker through each other.
  const z = top - p.box.max[2] - 0.02;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const at: [number, number, number] = [-width / 2 + i * w - p.box.min[0] * sx, -depth / 2 + j * d - p.box.min[1] * sy, z];
    const even = Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005;
    parts.push({ slot: `roof ${i + 1}-${j + 1}`, role: "roof", mesh: p.mesh, look: from === kit ? usable(p, plan.looks?.roof ?? plan.look) : "default", at, turn: 0, ...(even ? {} : { scale: [sx, sy, 1] as [number, number, number] }), name: `roof ${i + 1}-${j + 1} ${p.name}` });
  }
}

/** An edge all round. A deep one with a front and a lid but no back is made for a roof level with its top: how high that is. */
function edgeRound(
  kit: Kit, faces: Map<string, Face>, plan: BuildingPlan, key: (s: string) => string, near: string, top: number,
  onSide: (s: Side, p: KitPiece, along: number, z: number, slot: string, role: BuildingPart["role"], inward?: number, past?: number, facing?: "in") => void,
  atCorner: (s: Side, p: KitPiece, shape: CornerShape, z: number, slot: string, role: BuildingPart["role"]) => void,
): number | undefined {
  const base = edgePieces(kit);
  // Straight ones by family, so a side is one kind of edge all along.
  const straight = base.flatMap((p) => {
    const s = !p.corner ? straightOf(p) : undefined;
    return s && p.box.max[1] > 0.05 && p.box.max[1] < 2 ? [{ p, ...s, face: { window: 0, open: 0 } }] : [];
  });
  if (!straight.length) return undefined;
  const stem = (n: string) => n.replace(/_?[lw]_?\d+/g, "").replace(/_h\d+/g, "").replace(/_corner|_convex|_a?90/g, "");
  const kinds = new Map<string, Straight[]>();
  for (const s of straight) kinds.set(stem(s.p.name), [...(kinds.get(stem(s.p.name)) ?? []), s]);
  const usedBy = (l: Straight[]) => l.reduce((a, s) => a + s.p.used, 0);
  for (const [name, list] of [...kinds].sort((a, b) => Math.log2(1 + usedBy(b[1])) - Math.log2(1 + usedBy(a[1])) + (random(key(b[0])) - random(key(a[0]))) * 2)) {
    const by = new Map<number, Straight>();
    for (const w of new Set(list.map((s) => s.w))) by.set(w, pick(list.filter((s) => s.w === w), key(`edge-${w}`), near, 0.3)!);
    const corners = base.flatMap((p) => {
      const shape = p.corner === "outer" && Math.abs(p.box.max[2] - list[0].p.box.max[2]) < 0.15 ? cornerShape(p.box) : undefined;
      return shape && shape.arms[0] === shape.arms[1] && shape.arms[0] <= 6 ? [{ p, shape }] : [];
    });
    const like = corners.filter((c) => stem(c.p.name) === name);
    for (const corner of [...(like.length ? like : corners), undefined]) {
      const arm = corner?.shape.arms[0] ?? 0;
      const runs = Sides.map((s) => fill(by, Math.round(((s === "front" || s === "back" ? plan.width : plan.depth) - 2 * arm) * 100) / 100));
      if (runs.some((r) => !r)) continue;
      for (const [i, s] of Sides.entries()) {
        if (corner) atCorner(s, corner.p, corner.shape, top, `edge ${s}-0`, "edge");
        let at = arm;
        for (const [n, e] of runs[i]!.entries()) {
          onSide(s, e.p, at, top, `edge ${s}-${n + 1}`, "edge", 0, corner ? 0 : e.p.box.max[1]);
          at += e.w;
        }
      }
      const kind = [...by.values()], open = kind.some((s) => (faces.get(s.p.mesh)?.back ?? 1) < 0.5);
      if (!open || list[0].p.box.max[2] < 0.1) return undefined;
      const lid = kind.every((s) => s.p.box.max[1] > 1 && (faces.get(s.p.mesh)?.top?.[0] ?? 1) < 0.1);
      if (lid) return Math.min(...kind.map((s) => s.p.box.max[2]));
      // Seen from the roof there would be nothing there: the same wall again, facing in.
      for (const s of Sides) {
        let at = 0;
        for (const [n, e] of (fill(by, s === "front" || s === "back" ? plan.width : plan.depth) ?? []).entries()) {
          onSide(s, e.p, at, top, `edge ${s}-in-${n + 1}`, "edge", 0, 0, "in");
          at += e.w;
        }
      }
      return undefined;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------- by hand

/** The pieces that can stand in a place instead: as wide and as high. */
export function swapsFor(kit: Kit, layout: Pick<BuildingLayout, "parts">, slot: string): { piece: KitPiece; now: boolean }[] {
  const part = layout.parts.find((p) => p.slot === slot && !["glass", "behind", "balcony"].includes(p.role));
  const now = part ? kit.pieces.find((p) => p.mesh === part.mesh) : undefined;
  if (!part || !now || part.role === "roof" || part.role === "edge") return [];
  const ground = / 1-/.test(slot), w = straightOf(now)?.w, arms = now.corner ? cornerShape(now.box)?.arms.join() : undefined;
  return kit.pieces
    .filter((p) => {
      if (Math.abs(p.box.max[2] - now.box.max[2]) > 0.3 || p.angle || (!ground && p.storey === "ground" && now.storey !== "ground")) return false;
      if (now.corner) return p.corner === "outer" && p.kind !== "roof edge" && cornerShape(p.box)?.arms.join() === arms;
      return !p.corner && ["wall", "window", "door", "shopfront"].includes(p.kind) && straightOf(p)?.w === w && p.box.max[1] < 2.6;
    })
    .map((piece) => ({ piece, now: piece === now }))
    .sort((a, b) => Number(b.now) - Number(a.now) || b.piece.used - a.piece.used);
}

/** A plan in one line: "4 storeys, 18 by 12 m, Kabuki F, shops along the street, some balconies". */
export function describePlan(plan: BuildingPlan): string {
  const style = KitStyles.find((s) => s.id === plan.kit)?.title ?? plan.kit;
  const m = (v: number) => String(Math.round(v * 10) / 10);
  const plain = Sides.filter((s) => plan.sides[s] === "plain");
  return [
    `${plan.storeys} ${plan.storeys === 1 ? "storey" : "storeys"}`, `${m(plan.width)} by ${m(plan.depth)} m`, style,
    ...(plan.look !== "default" ? [lookSaid(plan.kit, plan.look)] : []),
    ...LookAreas.flatMap(({ id, label }) => (plan.looks?.[id] ? [`its ${label} ${lookSaid(plan.kit, plan.looks[id]!)}`] : [])),
    ...(plan.shops === "one" ? ["a shop"] : plan.shops === "all" ? ["shops along the street"] : []),
    ...(plan.windows !== "some" ? [`${AmountWords[plan.windows]} windows`] : []),
    ...(plan.balconies !== "none" ? [`${AmountWords[plan.balconies]} balconies`] : []),
    ...(plain.length ? [`plain ${plain.join(" and ")}`] : []),
    ...(plan.weathering ? [`weathered (${describeBuildingWeathering(plan.weathering)})`] : []),
  ].join(", ");
}
