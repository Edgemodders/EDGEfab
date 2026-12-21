// The Character Designer (docs/character-designer.md): a character is a Desk item, <name>.character.asset, holding a
// record of the design (the game's own choices by name, the clothes by slot), not a pile of files, so it can be changed
// and made again. CDa: the item, its gender, and the doll it stands as.
//
// The doll (CDa) is the game's plain base body on the base rig, playing the clip the game's inventory plays: the
// default Idle state of base\gameplay\anim_graphs\player_paperdoll.animgraph plays UI_full_shot (read 2026-12-21;
// the design's first draft guessed fists_idle, which only the weapon branches play). REDcode's animation view draws
// that body grey for a clip on man_base.rig or woman_base.rig, which is where ui_female.anims and ui_male.anims sit.

import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { deskDir, slug } from "../config";

export type CharacterGender = "female" | "male";
export const CharacterGenders: readonly CharacterGender[] = ["female", "male"];

/** What the doll is for one gender: the clip it plays and the game's meshes it is made of. */
export interface DollBody {
  /** In plain words, for the page. */
  label: string;
  /** The .anims with the inventory's clips, on the rig below. */
  anims: string;
  /** The inventory idle, the paperdoll graph's default. */
  idle: string;
  /** Its length in seconds, as the .anims says. */
  idleSeconds: number;
  rig: string;
  /** The base body's meshes, as REDcode's animation view draws them (its animsGlb.ts): body, head, eyes. */
  meshes: string[];
}

const BS = "\\";
const g = (...parts: string[]) => parts.join(BS);

export const Doll: Record<CharacterGender, DollBody> = {
  female: {
    label: "Base female body",
    anims: g("base", "animations", "ui", "female", "ui_female.anims"),
    idle: "UI_full_shot",
    idleSeconds: 11.07,
    rig: g("base", "characters", "base_entities", "woman_base", "woman_base.rig"),
    meshes: [
      g("base", "characters", "common", "base_bodies", "woman_average", "t0_000_wa_base__full.mesh"),
      g("base", "characters", "head", "wa", "h0_000_wa_c__basehead", "h0_000_wa__basehead.mesh"),
      g("base", "characters", "head", "wa", "h0_000_wa_c__basehead", "he_000_wa__basehead.mesh"),
    ],
  },
  male: {
    label: "Base male body",
    anims: g("base", "animations", "ui", "male", "ui_male.anims"),
    idle: "UI_full_shot",
    idleSeconds: 14.57,
    rig: g("base", "characters", "base_entities", "man_base", "man_base.rig"),
    meshes: [
      g("base", "characters", "common", "base_bodies", "man_average", "t0_000_ma_base__full.mesh"),
      g("base", "characters", "head", "ma", "h0_000_ma_c__basehead", "h0_000_ma_c__basehead.mesh"),
      g("base", "characters", "head", "ma", "h0_000_ma_c__basehead", "he_000_ma_c__basehead.mesh"),
    ],
  },
};

export const genderWord = (gender: CharacterGender) => (gender === "female" ? "Female" : "Male");

/** The design, kept in character.json beside asset.json. Later stages add to it: the creator's choices (CDb), the clothes (CDc). */
export interface CharacterRecord {
  format: 1;
  gender: CharacterGender;
  /**
   * The creator's choices (CDb), in the game's preset form: an option's name and its choice's index, those changed from
   * the default only. Kept per gender, since the two creators differ: switching back finds the first one's face again.
   */
  choices?: Partial<Record<CharacterGender, Record<string, number>>>;
  /**
   * Where the choices came from, per gender: the game's .inkcharcustomization they were read with. Kept here, not as
   * asset.json's `from` (the Library's rule: the one game file an item is a copy of, which a character isn't).
   */
  creator?: Partial<Record<CharacterGender, string>>;
  /**
   * The clothes (CDc), by wardrobe slot (wardrobe.ts's BaseSlots ids): each an item's TweakDB record, such as
   * Items.Pants_01_basic_01. One outfit for both bodies: an item is the same record on either, its meshes per body.
   */
  clothes?: Record<string, string>;
}

/** asset.json, as every Desk and Library item has it. */
export interface CharacterAsset {
  format: 1;
  id: string;
  name: string;
  kind: "character";
  main: "character.json";
  version: number;
  /** The Library's shared fields (EDGEbuilder's docs/library.md): who made it and when. */
  madeBy: "edgefab";
  made: string;
  license: { source: "game"; note: string };
  history: { tool: string; did: string; date: string }[];
  tools: { edgefab: string };
}

/** A character on the Desk, read back. */
export interface CharacterItem {
  folder: string;
  /** Its folder's name without .character.asset: lowercase, for files. */
  name: string;
  /** Its name in words. */
  title: string;
  asset: CharacterAsset;
  record: CharacterRecord;
}

export class CharacterError extends Error {}

export const CharacterSuffix = ".character.asset";
export const isCharacterFolder = (folder: string) => folder.toLowerCase().endsWith(CharacterSuffix);
const recordFile = (folder: string) => path.join(folder, "character.json");
const assetFile = (folder: string) => path.join(folder, "asset.json");

const LicenseNote =
  "Made from the game's own body, head and clothes, CD PROJEKT RED's. What it makes goes into a mod of the game; don't release the game's files outside one.";

function freeCharacterFolder(base: string, name: string): { folder: string; name: string } {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name}_${n}`;
    const folder = path.join(base, `${candidate}${CharacterSuffix}`);
    if (!fs.existsSync(folder)) return { folder, name: candidate };
  }
}

/** Written whole through a temporary file, so a reader never sees half of it. */
function writeJson(file: string, value: unknown): void {
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2));
  fs.renameSync(temp, file);
}

export interface NewCharacterRequest {
  /** Its name in words, such as "Night market fixer". */
  name: string;
  gender: CharacterGender;
  version: string;
  /** The Desk; default deskDir(). */
  base?: string;
}

/** A new character on the Desk, standing as the plain doll. */
export function newCharacter(req: NewCharacterRequest): CharacterItem {
  const title = req.name.trim();
  if (!title) throw new CharacterError("Give the character a name.");
  if (!CharacterGenders.includes(req.gender)) throw new CharacterError(`A character is female or male, not ${req.gender}.`);
  const base = req.base ?? deskDir();
  fs.mkdirSync(base, { recursive: true });
  const { folder } = freeCharacterFolder(base, slug(title, "character"));
  fs.mkdirSync(folder);
  const asset: CharacterAsset = {
    format: 1,
    id: randomUUID(),
    name: title,
    kind: "character",
    main: "character.json",
    version: 1,
    madeBy: "edgefab",
    made: new Date().toISOString(),
    license: { source: "game", note: LicenseNote },
    history: [{ tool: `EDGEfab ${req.version}`, did: `Made: ${genderWord(req.gender).toLowerCase()}, the plain doll`, date: new Date().toISOString() }],
    tools: { edgefab: req.version },
  };
  writeJson(recordFile(folder), { format: 1, gender: req.gender } satisfies CharacterRecord);
  writeJson(assetFile(folder), asset);
  return readCharacter(folder);
}

/** A character item read back. Throws in plain words when the folder isn't one. */
export function readCharacter(folder: string): CharacterItem {
  if (!isCharacterFolder(folder)) throw new CharacterError(`${folder} is not a character (a folder ending ${CharacterSuffix}).`);
  let asset: CharacterAsset;
  let record: CharacterRecord;
  try {
    asset = JSON.parse(fs.readFileSync(assetFile(folder), "utf8"));
    record = JSON.parse(fs.readFileSync(recordFile(folder), "utf8"));
  } catch {
    throw new CharacterError(`${path.basename(folder)} is missing its asset.json or character.json.`);
  }
  if (asset.kind !== "character") throw new CharacterError(`${path.basename(folder)} is a ${asset.kind}, not a character.`);
  if (!CharacterGenders.includes(record.gender)) throw new CharacterError(`${path.basename(folder)} names no gender EDGEfab knows (${String(record.gender)}).`);
  const name = path.basename(folder).slice(0, -CharacterSuffix.length);
  return { folder, name, title: asset.name ?? name, asset, record };
}

/** The characters on the Desk, newest first; folders that aren't whole are left out. */
export function listCharacters(base = deskDir()): CharacterItem[] {
  if (!fs.existsSync(base)) return [];
  const found: (CharacterItem & { at: number })[] = [];
  for (const dir of fs.readdirSync(base)) {
    if (!isCharacterFolder(dir)) continue;
    const folder = path.join(base, dir);
    try {
      found.push({ ...readCharacter(folder), at: fs.statSync(recordFile(folder)).mtimeMs });
    } catch {
      // half written, or not ours
    }
  }
  return found.sort((a, b) => b.at - a.at).map(({ at: _at, ...c }) => c);
}

/** A character by its name in words, its folder's name, or its folder. Throws, naming the Desk's characters, when there is none. */
export function findCharacter(which: string, base = deskDir()): CharacterItem {
  const w = which.trim();
  if (path.isAbsolute(w) && isCharacterFolder(w)) return readCharacter(w);
  const all = listCharacters(base);
  const key = slug(w, "");
  // Its folder's name first: two characters can share a name in words, never a folder.
  const byFolder = all.find((c) => c.name === w.toLowerCase() || c.name === key);
  if (byFolder) return byFolder;
  const byTitle = all.filter((c) => c.title.toLowerCase() === w.toLowerCase());
  if (byTitle.length === 1) return byTitle[0];
  if (byTitle.length > 1) throw new CharacterError(`${byTitle.length} characters are called ${w}: name one by its folder (${byTitle.map((c) => c.name).join(", ")}).`);
  throw new CharacterError(all.length ? `No character called ${w} on the Desk. Its characters: ${all.map((c) => c.title).join(", ")}.` : "There are no characters on the Desk yet: make one first.");
}

/** Switches the doll's gender. Answers the item as it is now; the same gender again changes nothing. */
export function setGender(folder: string, gender: CharacterGender, version: string): CharacterItem {
  if (!CharacterGenders.includes(gender)) throw new CharacterError(`A character is female or male, not ${gender}.`);
  const item = readCharacter(folder);
  if (item.record.gender === gender) return item;
  writeJson(recordFile(folder), { ...item.record, gender });
  item.asset.history.push({ tool: `EDGEfab ${version}`, did: `Gender: ${genderWord(gender).toLowerCase()}`, date: new Date().toISOString() });
  item.asset.tools = { ...item.asset.tools, edgefab: version };
  writeJson(assetFile(folder), item.asset);
  return readCharacter(folder);
}

/** The creator's choices kept for the character's gender now. */
export const choicesOf = (item: CharacterItem): Record<string, number> => item.record.choices?.[item.record.gender] ?? {};

/** Keeps the creator's choices for the character's gender now, `did` in its history. Answers the item as it is now. */
export function setChoices(folder: string, choices: Record<string, number>, did: string, version: string, creatorFile?: string): CharacterItem {
  const item = readCharacter(folder);
  const g = item.record.gender;
  const record: CharacterRecord = {
    ...item.record,
    choices: { ...item.record.choices, [g]: choices },
    ...(creatorFile ? { creator: { ...item.record.creator, [g]: creatorFile } } : {}),
  };
  writeJson(recordFile(folder), record);
  item.asset.history.push({ tool: `EDGEfab ${version}`, did, date: new Date().toISOString() });
  item.asset.tools = { ...item.asset.tools, edgefab: version };
  writeJson(assetFile(folder), item.asset);
  return readCharacter(folder);
}

/** The clothes the character wears, by slot. */
export const clothesOf = (item: CharacterItem): Record<string, string> => item.record.clothes ?? {};

/** Keeps the character's clothes, `did` in its history. Answers the item as it is now. */
export function setClothes(folder: string, clothes: Record<string, string>, did: string, version: string): CharacterItem {
  const item = readCharacter(folder);
  writeJson(recordFile(folder), { ...item.record, clothes } satisfies CharacterRecord);
  item.asset.history.push({ tool: `EDGEfab ${version}`, did, date: new Date().toISOString() });
  item.asset.tools = { ...item.asset.tools, edgefab: version };
  writeJson(assetFile(folder), item.asset);
  return readCharacter(folder);
}

/** A character in plain words, with the raw values one step away: for the page, the Desk and the MCP server. */
export function describeCharacter(item: CharacterItem) {
  const doll = Doll[item.record.gender];
  return {
    name: item.title,
    folder: item.folder,
    gender: item.record.gender,
    doll: {
      body: doll.label,
      plays: `${doll.idle}, the inventory's idle (${doll.idleSeconds} s, looping)`,
      anims: doll.anims,
      clip: doll.idle,
      rig: doll.rig,
      meshes: doll.meshes,
    },
    /** The creator's choices changed from the game's defaults, by option name (fab_character_creator says them in words). */
    choices: choicesOf(item),
    /** The clothes by slot, as TweakDB records (fab_character_wardrobe says them in words). */
    clothes: clothesOf(item),
    stage: "The game's face and body choices (CDb) and the clothes (CDc) are kept; seeing them on the doll comes next.",
  };
}

/** What the Shadow Box shows for the doll: the base body's own meshes, each at the floor's middle, so they fit together. */
export function dollInBox(item: CharacterItem): { mesh: string; title: string; key: string; size: { height: number; width: number } }[] {
  const doll = Doll[item.record.gender];
  return doll.meshes.map((mesh, i) => ({
    mesh,
    // One title for the panel; each piece its own key, so showing the doll again replaces it.
    title: i === 0 ? `${item.title} (${doll.label.toLowerCase()})` : `${item.title}, ${i === 1 ? "head" : "eyes"}`,
    key: `edgefab-character:${item.asset.id}:${i}`,
    size: { height: 1.8, width: 0.8 },
  }));
}
