// CDc's actions on a character: clothes put on and taken off by slot, kept in its record (clothesOf/setClothes).

import { clothesOf, readCharacter, setClothes, type CharacterItem } from "./character";
import { findItem, findSlot, readWardrobe, BaseSlots, WardrobeError, type Wardrobe, type WardrobeItem, type WardrobeSlot } from "./wardrobe";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;

export interface Worn {
  slot: WardrobeSlot;
  /** What it wears there; none when the slot is empty. */
  item?: WardrobeItem;
  /** A record kept that the game no longer has (a game update): said, not dropped. */
  missing?: string;
}

/** Every slot with what the clothes put in it. */
export function wornOf(w: Wardrobe, clothes: Record<string, string>): Worn[] {
  return BaseSlots.map((slot) => {
    const id = clothes[slot.id];
    if (!id) return { slot };
    const item = findItem(w, id);
    return item ? { slot, item } : { slot, missing: id };
  });
}

/** A pick: an item (its slot is the item's), or a slot with an item, or a slot with null to take it off. */
export interface DressPick {
  slot?: string;
  item?: string | null;
}

/** The clothes with picks applied, in order. Throws in plain words: no such slot or item, an item for another slot. */
export function dressIn(w: Wardrobe, clothes: Record<string, string>, picks: DressPick[]): { clothes: Record<string, string>; said: string[] } {
  const next = { ...clothes };
  const said: string[] = [];
  for (const p of picks) {
    const slot = p.slot ? findSlot(p.slot) : undefined;
    if (p.slot && !slot) throw new WardrobeError(`No slot ${p.slot}. The slots: ${BaseSlots.map((s) => s.label).join(", ")}.`);
    if (!p.item) {
      if (!slot) throw new WardrobeError("Name a slot to take off, or an item to put on.");
      if (next[slot.id]) said.push(`${slot.label} off`);
      delete next[slot.id];
      continue;
    }
    const item = findItem(w, p.item);
    if (!item) throw new WardrobeError(`The game has no clothing item ${p.item} (fab_character_wardrobe lists a slot's items).`);
    const into = BaseSlots.find((s) => s.id === item.slot)!;
    if (slot && slot.id !== into.id) throw new WardrobeError(`${item.name} goes in ${into.label}, not ${slot.label}.`);
    next[into.id] = item.id;
    said.push(`${item.name} in ${into.label}`);
  }
  return { clothes: next, said };
}

/** The history line for what dressIn said: "Wears Boots in Feet; took Legs off", never "Wears Legs off". */
export function dressedWords(said: string[]): string {
  const off = said.filter((s) => / off$/.test(s)).map((s) => s.replace(/ off$/, ""));
  const on = said.filter((s) => !/ off$/.test(s));
  return [on.length ? `Wears ${on.join(", ")}` : "", off.length ? `${on.length ? "took" : "Took"} ${off.join(", ")} off` : ""].filter(Boolean).join("; ");
}

export interface DressResult {
  item: CharacterItem;
  wardrobe: Wardrobe;
  worn: Worn[];
  said: string;
}

/** Puts clothes on and takes them off, kept in the character's record with a line in its history. */
export async function dress(call: Call, folder: string, picks: DressPick[], version: string): Promise<DressResult> {
  const item = readCharacter(folder);
  const wardrobe = await readWardrobe(call);
  const { clothes, said } = dressIn(wardrobe, clothesOf(item), picks);
  const now = said.length ? setClothes(folder, clothes, dressedWords(said), version) : item;
  return { item: now, wardrobe, worn: wornOf(wardrobe, clothesOf(now)), said: said.length ? `${now.title}: ${said.join(", ")}` : `${now.title}: nothing changed` };
}

/** What a character wears, read with the game's wardrobe. */
export async function characterWardrobe(call: Call, folder: string, opts: { log?: (line: string) => void } = {}): Promise<DressResult> {
  const item = readCharacter(folder);
  const wardrobe = await readWardrobe(call, opts);
  const worn = wornOf(wardrobe, clothesOf(item));
  return { item, wardrobe, worn, said: `${item.title} wears ${worn.filter((x) => x.item).length} of ${BaseSlots.length} slots` };
}
