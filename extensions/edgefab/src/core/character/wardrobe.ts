// CDc, the Wardrobe (docs/character-designer.md): the game's clothes by slot, each with its icon, worn by a character.
// Read from the game 2026-12-21:
//
// - The items are edgemat-core's loadItems (every Clothing record with its English name, entity, appearance and equip
//   area): 2,074 records, 1,903 with an appearance; the rest are templates, left out.
// - The base slots are the equip areas: HeadArmor, FaceArmor, ChestArmor (outer torso), InnerChest, LegArmor, Feet,
//   Outfit, UnderwearTop and UnderwearBottom.
// - An item's icon is a UIIcon record named clothing_<entity>_<appearance>_<Female|Male>_ (694 items) or the same with
//   TPP_ after it (1,169), outfit_ in place of clothing_ for outfits: a part of an .inkatlas, a UV rectangle on its
//   texture (the 1080p one in the atlas's second slot; the atlas's slots a static array, under Elements in JSON).
//   The record's own icon flat is the generic UIIcon.ItemIcon.
// - The inventory's check clips: ui_check_jacket, ui_check_pants, ui_check_boots, in both bodies' ui .anims.
//
// Equipment-EX's finer slots are not here yet: they exist only with the mod installed (its scripts add them), so they
// are read from an installed copy, which waits for the game folder's repair.

import * as fs from "node:fs";
import * as path from "node:path";
import { bridgeOver, itemMaterials, loadItems, searchItems, type ItemEntry } from "@edgemodders/edgemat-core";
import { dataDir } from "../config";
import { crop, decode, encodePng } from "../pixels";
import type { CharacterGender } from "./character";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;

export interface WardrobeSlot {
  /** EDGEfab's own name for it, kept in character.json. */
  id: string;
  label: string;
  /** The game's equip areas whose items go in it. */
  areas: string[];
  /** The inventory's clip for checking this slot, when the game has one. */
  clip?: string;
}

export const BaseSlots: WardrobeSlot[] = [
  { id: "head", label: "Head", areas: ["HeadArmor"] },
  { id: "face", label: "Face", areas: ["FaceArmor"] },
  { id: "outer_torso", label: "Outer Torso", areas: ["ChestArmor"], clip: "ui_check_jacket" },
  { id: "inner_torso", label: "Inner Torso", areas: ["InnerChest"], clip: "ui_check_jacket" },
  { id: "legs", label: "Legs", areas: ["LegArmor"], clip: "ui_check_pants" },
  { id: "feet", label: "Feet", areas: ["Feet"], clip: "ui_check_boots" },
  { id: "outfit", label: "Outfit", areas: ["Outfit"] },
  { id: "underwear_top", label: "Underwear Top", areas: ["UnderwearTop"] },
  { id: "underwear_bottom", label: "Underwear Bottom", areas: ["UnderwearBottom"] },
];

/** An icon: its UIIcon record, the atlas and the part in it. */
export interface IconRef {
  record: string;
  atlas: string;
  part: string;
}

export interface WardrobeItem {
  /** The TweakDB record, such as Items.Pants_01_basic_01. */
  id: string;
  /** Its name in the game, or the record's words when it has none. */
  name: string;
  slot: string;
  entity: string;
  appearance: string;
  icons: Partial<Record<CharacterGender, IconRef>>;
}

export interface Wardrobe {
  format: typeof WardrobeFormat;
  archives?: number;
  files?: number;
  items: WardrobeItem[];
}

const WardrobeFormat = 1;

export class WardrobeError extends Error {}

const characterDir = () => path.join(dataDir(), "character");
const wardrobeFile = () => path.join(characterDir(), "wardrobe.json");

const slotOfArea = (area: string) => BaseSlots.find((s) => s.areas.includes(area))?.id;

/** "Items.Pants_01_basic_01" → "Pants 01 basic 01", for an item the game gives no name. */
const recordWords = (id: string) => id.replace(/^Items\./, "").replace(/_/g, " ");

/**
 * The game's clothes in the base slots, with their icons: read through REDbridge (reads only) and kept in EDGEfab's
 * folder until the game's files change, so the next call is at once.
 */
export async function readWardrobe(call: Call, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<Wardrobe> {
  const info = (await call("bridge.info", {}).catch(() => ({}))) as { archives?: number; files?: number };
  const kept = opts.rebuild ? undefined : keptWardrobe();
  if (kept && (info.files === undefined || (kept.files === info.files && kept.archives === info.archives))) return kept;
  opts.log?.("Reading the game's clothes");
  fs.mkdirSync(characterDir(), { recursive: true });
  const entries: ItemEntry[] = await loadItems(bridgeOver(call), characterDir());
  opts.log?.("Reading their icons");
  const icons = new Map<string, IconRef>();
  // Clothes' icons are UIIcon.clothing_..., outfits' UIIcon.outfit_...
  for (const prefix of ["UIIcon.clothing_", "UIIcon.outfit_"])
  for (let offset = 0; ; ) {
    const r = (await call("tweakdb.records", { prefix, flats: ["atlasPartName", "atlasResourcePath"], limit: 5000, offset })) as {
      total: number;
      items: { path: string | null; flats?: { name: string; value: unknown }[] | Record<string, unknown> }[];
    };
    for (const rec of r.items ?? []) {
      if (!rec.path) continue;
      const flat = (n: string) => (Array.isArray(rec.flats) ? rec.flats.find((f) => f.name === n)?.value : (rec.flats as Record<string, unknown> | undefined)?.[n]);
      const atlas = flat("atlasResourcePath");
      const part = flat("atlasPartName");
      if (typeof atlas === "string" && typeof part === "string") icons.set(rec.path.toLowerCase(), { record: rec.path, atlas, part });
    }
    offset += r.items?.length ?? 0;
    if (!r.items?.length || offset >= r.total) break;
  }
  const iconFor = (e: ItemEntry, gender: CharacterGender): IconRef | undefined => {
    for (const kind of ["clothing", "outfit"]) {
      const stem = `uiicon.${kind}_${e.entityName}_${e.appearanceName}_${gender === "female" ? "female" : "male"}_`.toLowerCase();
      const hit = icons.get(stem) ?? icons.get(`${stem}tpp_`);
      if (hit) return hit;
    }
    return undefined;
  };
  const items: WardrobeItem[] = [];
  for (const e of entries) {
    const slot = slotOfArea(e.slot);
    if (!slot || !e.appearanceName || e.appearanceName === "None") continue;
    const female = iconFor(e, "female");
    const male = iconFor(e, "male");
    items.push({ id: e.id, name: e.name ?? recordWords(e.id), slot, entity: e.entityName, appearance: e.appearanceName, icons: { ...(female ? { female } : {}), ...(male ? { male } : {}) } });
  }
  const wardrobe: Wardrobe = { format: WardrobeFormat, archives: info.archives, files: info.files, items };
  fs.writeFileSync(`${wardrobeFile()}.tmp`, JSON.stringify(wardrobe));
  fs.renameSync(`${wardrobeFile()}.tmp`, wardrobeFile());
  return wardrobe;
}

/** The wardrobe as last read, or undefined when it hasn't been read on this PC yet. */
export function keptWardrobe(): Wardrobe | undefined {
  try {
    const w = JSON.parse(fs.readFileSync(wardrobeFile(), "utf8")) as Wardrobe;
    return w.format === WardrobeFormat ? w : undefined;
  } catch {
    return undefined;
  }
}

export const findSlot = (which: string): WardrobeSlot | undefined => {
  const w = which.trim().toLowerCase();
  return BaseSlots.find((s) => s.id === w || s.label.toLowerCase() === w || s.areas.some((a) => a.toLowerCase() === w));
};

/** A slot's items, by search words when given (edgemat-core's searchItems: the phrase first, the game's own before test records), else by name. */
export function slotItems(w: Wardrobe, slot: string, query?: string): WardrobeItem[] {
  const s = findSlot(slot);
  if (!s) throw new WardrobeError(`No slot ${slot}. The slots: ${BaseSlots.map((x) => x.label).join(", ")}.`);
  // The game's test records (TEST.ItemPass_LegArmor) aren't clothes to dress in.
  const mine = w.items.filter((i) => i.slot === s.id && !/^test\./i.test(i.id));
  if (!query?.trim()) return [...mine].sort((a, b) => a.name.localeCompare(b.name));
  const byId = new Map(mine.map((i) => [i.id, i]));
  const asEntries: ItemEntry[] = mine.map((i) => ({ id: i.id, name: i.name, entityName: i.entity, appearanceName: i.appearance, slot: s.label }));
  return searchItems(asEntries, query).map((e) => byId.get(e.id)!).filter(Boolean);
}

export const findItem = (w: Wardrobe, id: string): WardrobeItem | undefined => {
  const k = id.trim().toLowerCase().replace(/^(?!items\.)/, "items.");
  return w.items.find((i) => i.id.toLowerCase() === k);
};

// ---- icons ---------------------------------------------------------------------------------------------------------

const iconsDir = () => path.join(characterDir(), "icons");
export const iconFile = (part: string) => path.join(iconsDir(), `${part.replace(/[^\w.-]+/g, "_")}.png`);

interface AtlasParts {
  texture: string;
  parts: Record<string, { left: number; top: number; right: number; bottom: number }>;
}
const atlases = new Map<string, Promise<AtlasParts>>();
const atlasPixels = new Map<string, Promise<ReturnType<typeof decode>>>();

const cname = (x: unknown): string => (x && typeof x === "object" && "$value" in x ? String((x as { $value: unknown }).$value) : String(x ?? ""));

/** An atlas's parts, from its highest resolution slot (the 1080p texture when it has one). */
function readAtlas(call: Call, atlas: string): Promise<AtlasParts> {
  const known = atlases.get(atlas.toLowerCase());
  if (known) return known;
  const read = (async () => {
    const root = JSON.parse(((await call("cr2w.toJson", { path: atlas })) as { json: string }).json).Data.RootChunk;
    // A static array: WolvenKit's JSON keeps its items under Elements.
    const slots = (Array.isArray(root.slots) ? root.slots : (root.slots?.Elements ?? [])) as any[];
    const slot = slots.find((s) => /1080p/i.test(cname(s.texture?.DepotPath))) ?? slots[0];
    if (!slot) throw new WardrobeError(`${atlas} has no texture.`);
    const parts: AtlasParts["parts"] = {};
    for (const p of slot.parts ?? []) {
      const r = p.clippingRectInUVCoords ?? {};
      parts[cname(p.partName)] = { left: r.Left ?? 0, top: r.Top ?? 0, right: r.Right ?? 0, bottom: r.Bottom ?? 0 };
    }
    return { texture: cname(slot.texture?.DepotPath), parts };
  })();
  atlases.set(atlas.toLowerCase(), read);
  read.catch(() => atlases.delete(atlas.toLowerCase()));
  return read;
}

/**
 * An item's icon for one body, as a PNG in EDGEfab's folder: cut from its atlas the first time (the atlas's texture
 * read once a session), then kept. Undefined when the game has no icon for it.
 */
export async function itemIcon(call: Call, item: WardrobeItem, gender: CharacterGender): Promise<string | undefined> {
  const ref = item.icons[gender] ?? item.icons[gender === "female" ? "male" : "female"];
  if (!ref) return undefined;
  const out = iconFile(ref.part);
  if (fs.existsSync(out)) return out;
  const atlas = await readAtlas(call, ref.atlas);
  const rect = atlas.parts[ref.part];
  if (!rect || rect.right <= rect.left || rect.bottom <= rect.top) return undefined;
  let pixels = atlasPixels.get(atlas.texture.toLowerCase());
  if (!pixels) {
    pixels = (async () => {
      const png = path.join(characterDir(), "atlas", `${path.win32.basename(atlas.texture).replace(/\.xbm$/i, "")}.png`);
      if (!fs.existsSync(png)) {
        fs.mkdirSync(path.dirname(png), { recursive: true });
        await call("texture.toPng", { path: atlas.texture, outFile: png });
      }
      return decode(fs.readFileSync(png), "image/png");
    })();
    atlasPixels.set(atlas.texture.toLowerCase(), pixels);
    pixels.catch(() => atlasPixels.delete(atlas.texture.toLowerCase()));
  }
  const img = await pixels;
  const x = Math.round(rect.left * img.width);
  const y = Math.round(rect.top * img.height);
  const w = Math.max(1, Math.round((rect.right - rect.left) * img.width));
  const h = Math.max(1, Math.round((rect.bottom - rect.top) * img.height));
  fs.mkdirSync(iconsDir(), { recursive: true });
  fs.writeFileSync(`${out}.tmp`, encodePng(crop(img, x, y, w, h)));
  fs.renameSync(`${out}.tmp`, out);
  return out;
}

/** An item's meshes for each body, as the game's appearance files have them (edgemat-core's itemMaterials). */
export async function itemMeshes(call: Call, item: WardrobeItem): Promise<{ female: string[]; male: string[]; warnings: string[] }> {
  const m = await itemMaterials(bridgeOver(call), { id: item.id, name: item.name, entityName: item.entity, appearanceName: item.appearance, slot: item.slot });
  const of = (body: "feminine" | "masculine") => [...new Set(m.looks.filter((l) => l.body === body || l.body === "any").flatMap((l) => l.meshes.map((x) => x.mesh)))];
  return { female: of("feminine"), male: of("masculine"), warnings: m.warnings };
}
