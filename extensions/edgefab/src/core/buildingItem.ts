// A building on the Desk (FSb, plan.md "Buildings"): a <name>.building.asset item with its plan, every piece where it
// stands (building.json, what the next stages put into the world) and its view.glb for REDcode's 3D view. Made from
// words, changed by words, a piece at a time by hand, and the last change undone. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { changePlan, changesIn, describePlan, layOutBuilding, LookAreas, lookFor, planFromWords, readLooks, setLooks, Sides, swapsFor, type BuildingLayout, type BuildingPart, type BuildingPlan, type LookArea } from "./building";
import { weatheringGiven } from "./buildingWear";
import { weatheredBuilding } from "./buildingWeather";
import { deskDir, slug } from "./config";
import { findStyle, KitError, kitsDir, KitStyles, readKit, type Kit } from "./kit";
import { readFaces } from "./kitFaces";
import { drawPlaced } from "./placed";
import type { WeatheringRecipe } from "./recipe";
import { originOf } from "./record";

export interface BuildingRecord {
  format: 1;
  /** The words it was made from, then each change's, the last one last. */
  words: string[];
  plan: BuildingPlan;
  /** Metres. */
  height: number;
  parts: BuildingPart[];
  notes: string[];
  /** The plan before the last change, for Undo. */
  before?: { plan: BuildingPlan; words: string[] };
}

export const isBuildingItem = (folder: string) => folder.endsWith(".building.asset");
export const buildingName = (folder: string) => path.basename(folder).replace(/\.building\.asset$/, "");
export const buildingRaw = (folder: string) => path.join(folder, "source", "raw", buildingName(folder));
const fileOf = (folder: string) => path.join(buildingRaw(folder), "building.json");

export function readBuilding(folder: string): BuildingRecord {
  const f = fileOf(folder);
  if (!isBuildingItem(folder) || !fs.existsSync(f)) throw new KitError(`${folder} is not a building on the Desk (a <name>.building.asset folder).`);
  return JSON.parse(fs.readFileSync(f, "utf8")) as BuildingRecord;
}

/** The style whose flat roof a style without one wears. */
const RoofStyle = "wat_kab_building_c";

/** The plan's own fields an assistant may set. */
export type PlanFields = Partial<Omit<BuildingPlan, "sides" | "swaps" | "looks" | "weathering">> & {
  sides?: Partial<BuildingPlan["sides"]>;
  swaps?: Record<string, string>;
  /** Looks by part of the building; null: that part as the rest, or all of them. */
  looks?: Partial<Record<LookArea, string | null>> | null;
  /** A recipe by its name, or kinds, how much, and a seed; null: clean. */
  weathering?: { recipe?: string; kinds?: string[]; amount?: number; seed?: number } | null;
};

interface Work {
  call: BridgeCall;
  /** False: plain colors, in seconds. */
  render?: boolean;
  /** Weathering recipes to find by name (FMc's starters and the Library's). */
  recipes?: WeatheringRecipe[];
  /** Called when the new view is drawn, before it takes the old one's place: a tab showing that one closes. */
  ready?: () => unknown;
  log?: (line: string) => void;
}

export interface BuildingResult {
  folder: string;
  name: string;
  title: string;
  view: string;
  building: BuildingRecord;
  /** In plain words: the building, or what a change changed. */
  said: string[];
  drawn: number;
  notes: string[];
}

async function kitFor(work: Work, plan: BuildingPlan) {
  const kit = await readKit(work.call, plan.kit, { log: work.log });
  const faces = await readFaces(work.call, kit, { log: work.log });
  const roof = kit.id === RoofStyle ? kit : await readKit(work.call, RoofStyle, { log: work.log });
  return { kit, faces, roof };
}

/** Fields given by name put on a plan, each checked, so a wrong one is said and not drawn. */
function setFields(plan: BuildingPlan, f: PlanFields | undefined, recipes?: WeatheringRecipe[]): BuildingPlan {
  if (!f) return plan;
  const { sides, swaps, kit, looks: _looks, weathering, ...rest } = f;
  const next: BuildingPlan = { ...plan, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), sides: { ...plan.sides, ...sides }, swaps: { ...plan.swaps, ...swaps } };
  if (kit) {
    const style = findStyle(kit);
    if (!style) throw new KitError(`EDGEfab knows no building style called ${kit}. It knows: ${KitStyles.map((s) => s.title).join(", ")}.`);
    if (style.id !== plan.kit) Object.assign(next, { kit: style.id, look: f.look ?? "default", looks: undefined, swaps: swaps ?? {} });
  }
  if (weathering === null) delete next.weathering;
  else if (weathering) {
    try {
      next.weathering = weatheringGiven(weathering, next.weathering, recipes);
    } catch (e) {
      throw new KitError((e as Error).message);
    }
  }
  if (!(next.storeys >= 1 && next.storeys <= 60)) throw new KitError("A building has 1 to 60 storeys.");
  if (![next.width, next.depth].every((v) => v >= 4 && v <= 120)) throw new KitError("A building is 4 to 120 m wide and deep.");
  next.storeys = Math.round(next.storeys);
  return next;
}

/** A look by its name in any case, or by words ("dirty green"); wrong is said with what there is. */
function lookNamed(kit: Kit, look: string): string {
  if (look === "default") return look;
  const found = kit.looks.find((l) => l.name.toLowerCase() === look.toLowerCase())?.name ?? lookFor(kit, look);
  if (!found) throw new KitError(`${kit.title} has no look ${look}. It has: ${kit.looks.filter((l) => l.pieces > 2).slice(0, 16).map((l) => l.name).join(", ")}.`);
  return found;
}

/** The looks given by name put on a plan, once its kit is read. */
function setLookFields(kit: Kit, plan: BuildingPlan, f: PlanFields | undefined): void {
  if (f?.look) plan.look = lookNamed(kit, f.look);
  if (!f || (f.looks === undefined && !f.look)) return;
  const looks = f.looks === null ? {} : { ...plan.looks };
  for (const [area, look] of Object.entries(f.looks ?? {})) {
    if (!LookAreas.some((a) => a.id === area)) throw new KitError(`A building has no part called ${area} to give a look. It has: ${LookAreas.map((a) => a.id).join(", ")}.`);
    if (look) looks[area as LookArea] = lookNamed(kit, look);
    else delete looks[area as LookArea];
  }
  setLooks(plan, looks);
}

/** Draws a layout and keeps both; the item's view and record change only once all of it is there. */
async function keep(folder: string, title: string, layout: BuildingLayout, work: Work, words: string[], before?: BuildingRecord["before"]) {
  const raw = buildingRaw(folder);
  fs.mkdirSync(raw, { recursive: true });
  const fresh = path.join(raw, "view.new.glb"), view = path.join(raw, "view.glb");
  try {
    const drawn = await drawPlaced({ call: work.call, things: layout.parts, store: kitsDir(), out: fresh, title, render: work.render, log: work.log, ...(layout.plan.weathering && work.render !== false ? { wear: weatheredBuilding(layout.parts, layout.plan.weathering) } : {}) });
    await work.ready?.();
    fs.renameSync(fresh, view);
    const record: BuildingRecord = { format: 1, words, plan: layout.plan, height: layout.height, parts: layout.parts, notes: layout.notes, ...(before ? { before } : {}) };
    fs.writeFileSync(`${fileOf(folder)}.tmp`, JSON.stringify(record, null, 1));
    fs.renameSync(`${fileOf(folder)}.tmp`, fileOf(folder));
    return { view, record, drawn };
  } finally {
    fs.rmSync(fresh, { force: true });
  }
}

export interface MakeBuildingRequest extends Work {
  /** "a four-storey Kabuki corner block with a shop on the ground floor". */
  words?: string;
  /** Fields set by name, over the words'. */
  plan?: PlanFields;
  name?: string;
  version: string;
  base?: string;
}

/** Make a Building: a plan from words, put together from one style's pieces, onto the Desk. */
export async function makeBuilding(req: MakeBuildingRequest): Promise<BuildingResult> {
  const words = req.words?.trim() ?? "";
  if (!words && !req.plan) throw new KitError("Say what the building is, such as: a four-storey Kabuki corner block with a shop on the ground floor.");
  const log = req.log ?? (() => undefined);
  const plan = setFields(planFromWords(words), req.plan, req.recipes);
  const { kit, faces, roof } = await kitFor(req, plan);
  const given = plan.weathering;
  readLooks(kit, plan, words, req.recipes);
  if (req.plan?.weathering !== undefined) plan.weathering = given; // the field wins over the words
  setLookFields(kit, plan, req.plan);
  log("laying it out");
  const layout = layOutBuilding(kit, faces, plan, roof);

  const base = req.base ?? deskDir();
  const wanted = req.name?.trim() || `${kit.title} building`;
  let n = 1, folder = "";
  do folder = path.join(base, `${slug(wanted, "building")}${n === 1 ? "" : `_${n}`}.building.asset`);
  while (fs.existsSync(folder) && n++);
  const title = n === 1 ? wanted : `${wanted} ${n}`;
  try {
    const { view, record, drawn } = await keep(folder, title, layout, req, words ? [words] : []);
    fs.writeFileSync(
      path.join(folder, "asset.json"),
      JSON.stringify(
        {
          format: 1, id: randomUUID(), name: title, kind: "building", main: null, version: 1,
          ...originOf({ game: { kit: kit.id }, ...(words ? { words } : {}) }),
          license: { source: "game", note: "Put together from the game's own pieces, CD PROJEKT RED's. It goes into a mod for the game; don't release its files outside a mod of the game." },
          history: [{ tool: `EDGEfab ${req.version}`, did: `Made from ${kit.title}'s pieces${words ? `: ${words}` : ""}`, date: new Date().toISOString() }],
          tools: { edgefab: req.version },
        },
        null,
        2,
      ),
    );
    return { folder, name: buildingName(folder), title, view, building: record, said: [describePlan(record.plan)], drawn: drawn.drawn, notes: [...record.notes, ...drawn.notes] };
  } catch (e) {
    fs.rmSync(folder, { recursive: true, force: true }); // made in this call
    throw e;
  }
}

export interface ChangeBuildingRequest extends Work {
  folder: string;
  /** "two more floors", "no balconies", "another version". */
  words?: string;
  plan?: PlanFields;
}

const titleOf = (folder: string): string => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8")) as { name?: string }).name ?? buildingName(folder);
  } catch {
    return buildingName(folder);
  }
};

const Examples = "Try: two more floors, wider, shops along the street, many balconies, plain back, no roof edge, another version, a color or style by name, a green ground floor, rusty, abandoned, or clean.";

/** Change Building: by words, by fields, or both; the one before is kept for Undo. */
export async function changeBuilding(req: ChangeBuildingRequest): Promise<BuildingResult> {
  const was = readBuilding(req.folder);
  let plan = was.plan;
  if (req.words?.trim()) {
    const kit = await readKit(req.call, was.plan.kit, { log: req.log });
    const read = changePlan(was.plan, req.words, kit, req.recipes);
    plan = read.plan;
    if (plan.kit !== was.plan.kit) readLooks(await readKit(req.call, plan.kit, { log: req.log }), plan, req.words, req.recipes);
    if (!read.said.length && !req.plan) throw new KitError(`EDGEfab found nothing to change in "${req.words.trim()}". ${Examples}`);
  }
  plan = setFields(plan, req.plan, req.recipes);
  const { kit, faces, roof } = await kitFor(req, plan);
  setLookFields(kit, plan, req.plan);
  for (const [slot, piece] of Object.entries(req.plan?.swaps ?? {})) {
    const choices = swapsFor(kit, was, slot);
    if (!choices.length) throw new KitError(`${titleOf(req.folder)} has no wall, window, door or corner at "${slot}".`);
    if (!choices.some((c) => c.piece.name === piece)) throw new KitError(`${piece} doesn't fit at "${slot}". These do: ${choices.map((c) => c.piece.name).join(", ")}.`);
  }
  const layout = layOutBuilding(kit, faces, plan, roof);
  const said = [...changesIn(was.plan, layout.plan), ...Object.entries(req.plan?.swaps ?? {}).map(([slot, p]) => `${p} at ${slot}`)];
  if (!said.length) throw new KitError(`That leaves ${titleOf(req.folder)} as it is: ${describePlan(was.plan)}. ${kit.title}'s pieces come in whole sizes, so a small change of width may not show.`);
  return redraw(req, layout, [...was.words, ...(req.words?.trim() ? [req.words.trim()] : [])], said, { plan: was.plan, words: was.words });
}

/** Undo: the plan before the last change; undone again, the change is back. */
export async function undoBuilding(req: Work & { folder: string }): Promise<BuildingResult> {
  const was = readBuilding(req.folder);
  if (!was.before) throw new KitError(`${titleOf(req.folder)} has no change to undo.`);
  const { kit, faces, roof } = await kitFor(req, was.before.plan);
  const layout = layOutBuilding(kit, faces, was.before.plan, roof);
  return redraw(req, layout, was.before.words, ["the last change undone", describePlan(layout.plan)], { plan: was.plan, words: was.words });
}

async function redraw(req: Work & { folder: string }, layout: BuildingLayout, words: string[], said: string[], before: BuildingRecord["before"]): Promise<BuildingResult> {
  const title = titleOf(req.folder);
  const { view, record, drawn } = await keep(req.folder, title, layout, req, words, before);
  return { folder: req.folder, name: buildingName(req.folder), title, view, building: record, said, drawn: drawn.drawn, notes: [...record.notes, ...drawn.notes] };
}

/** A slot in plain words: "front, 2nd storey up, piece 3". */
export function slotWords(slot: string): string {
  const m = /^(front|right|back|left) (\d+)-(\d+)$/.exec(slot);
  if (!m || !(Sides as string[]).includes(m[1])) return slot;
  return `${m[1]}, row ${m[2]}, ${m[3] === "0" ? "its corner" : `piece ${m[3]}`}`;
}
