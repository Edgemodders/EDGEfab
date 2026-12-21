// CDb, Body and Face (docs/character-designer.md): the game's own character creator, read from its four
// .inkcharcustomization files (Phantom Liberty's, which the game uses), as controls in plain words. Read 2026-12-21:
//
// - An option is one of three kinds: an appearance pick in an .app (skin color, hair color, scars), a morph pick (eyes,
//   nose, mouth, jaw, ears, breasts, nails), or a switcher whose choice names other options (hairstyle, piercings,
//   makeup, the hair color list of each hairstyle).
// - A control the player sees is a uiSlot: several options may fill one slot (each hairstyle has its own hair color
//   option, all in the slot hair_color), and the switchers decide which is in, sometimes through two levels
//   (cyberware picks the hairstyle list, the hairstyle the hair color list).
// - What is kept is the game's own preset form: an option's name and the index of its choice (a .charcustpreset's
//   values). A choice not kept is the option's default.

import * as fs from "node:fs";
import * as path from "node:path";
import { dataDir } from "../config";
import type { CharacterGender } from "./character";

/** REDbridge's call, as core gets it (bridge.ts's callOf). */
type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;

export type CreatorPart = "head" | "body" | "arms";
export type CreatorKind = "appearance" | "morph" | "switcher";

export interface CreatorChoice {
  /** The index a preset keeps. */
  index: number;
  /** The game's own label: "01", "02", ... */
  label: string;
  /** What it picks: an appearance's name, a morph's name, or a switcher's option names. */
  value: string | string[];
  /** The game's swatch, for colors: an OptionsIcons part, such as OptionsIcons.Pale. */
  icon?: string;
  /** Words from the swatch's name, for a numbered color ("Warm ivory" for 02): to say it and to find it by. */
  words?: string;
}

/** "OptionsIcons.WarmIvory" → "Warm ivory", "OptionsIcons.Thumb_nail_01_all_gradient_gold" → "Gradient gold". */
function swatchWords(icon: string): string | undefined {
  const words = icon
    .replace(/^OptionsIcons\./, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[_\s]+/)
    .filter((w) => w && !/^(thumb|nail|all|bla|\d+)$/i.test(w))
    .map((w) => w.toLowerCase());
  return words.length ? words.join(" ").replace(/^./, (c) => c.toUpperCase()) : undefined;
}

export interface CreatorOption {
  name: string;
  part: CreatorPart;
  kind: CreatorKind;
  slot: string;
  defaultIndex: number;
  choices: CreatorChoice[];
  /** The .app an appearance option picks in. */
  app?: string;
  /** Shown to the player in a new game (visible, NewGame, a name of its own). */
  visible: boolean;
  /** Left alone by Random (the file's excludedFromRandomize). */
  noRandom?: boolean;
  /**
   * Options sharing a link move together: the one marked linkController is chosen (skin_color), the others take its
   * index (the head's, the body's, the feet's and the neck's .app looks of that skin). Read 2026-12-21.
   */
  link?: string;
  linkController?: boolean;
}

export interface CreatorControl {
  slot: string;
  part: CreatorPart;
  /** The game's own words, in English. */
  label: string;
  /** Where the design's left area puts it. */
  group: CreatorGroup;
  kind: CreatorKind;
  /** The options that can fill it, in the file's order; the switchers decide which. */
  options: string[];
}

export interface Creator {
  format: typeof CreatorFormat;
  gender: CharacterGender;
  /** The .inkcharcustomization it was read from. */
  file: string;
  /** The game's files when it was read, to know when to read it again. */
  archives?: number;
  files?: number;
  controls: CreatorControl[];
  options: Record<string, CreatorOption>;
  /** The game's own presets: corpo, nomad, street. */
  presets: { name: string; file: string }[];
}

export const CreatorGroups = ["Skin", "Hair", "Eyes and brows", "Face", "Marks", "Makeup", "Body", "Arms", "Other"] as const;
export type CreatorGroup = (typeof CreatorGroups)[number];

/** 2: options carry their link (2026-12-21). */
const CreatorFormat = 2;

export const CreatorFiles: Record<CharacterGender, string[]> = {
  female: ["ep1\\gameplay\\gui\\fullscreen\\main_menu\\female_cco_ep1.inkcharcustomization", "base\\gameplay\\gui\\fullscreen\\main_menu\\female_cco.inkcharcustomization"],
  male: ["ep1\\gameplay\\gui\\fullscreen\\main_menu\\male_cco_ep1.inkcharcustomization", "base\\gameplay\\gui\\fullscreen\\main_menu\\male_cco.inkcharcustomization"],
};

export class CreatorError extends Error {}

/** The design's groups, by the slot's name (the creator's own groups are by camera, not by what a modder looks for). */
function groupOf(slot: string, part: CreatorPart): CreatorGroup {
  if (part === "arms") return "Arms";
  if (part === "body") return "Body";
  if (/^skin/.test(slot)) return "Skin";
  if (/^(hair|beard)/.test(slot)) return "Hair";
  if (/^(eyes_color|eyebrows|eyelash)/.test(slot)) return "Eyes and brows";
  if (/^(eyes|nose|mouth|jaw|ear)$/.test(slot)) return "Face";
  if (/^makeup/.test(slot)) return "Makeup";
  if (/^(cyberware|scars|facial_tattoo|piercings|teeth)/.test(slot)) return "Marks";
  return "Other";
}

/** A name for a slot with no text in the game: "makeupEyes_color" becomes "Makeup eyes color". */
const plainSlot = (slot: string) =>
  slot.replace(/_switcher$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

const cname = (x: unknown): string => (x && typeof x === "object" && "$value" in x ? String((x as { $value: unknown }).$value) : String(x ?? ""));
const kindOf = (type: string): CreatorKind | undefined =>
  type === "gameuiAppearanceInfo" ? "appearance" : type === "gameuiMorphInfo" ? "morph" : type === "gameuiSwitcherInfo" ? "switcher" : undefined;

/** The creator's file read into options and controls (no labels yet). Exported for the check. */
export function parseCreator(root: any, gender: CharacterGender, file: string): Omit<Creator, "format" | "archives" | "files"> & { labels: string[] } {
  const noRandom = new Set<string>((root.excludedFromRandomize ?? []).map(cname));
  const options: Record<string, CreatorOption> = {};
  const controls = new Map<string, CreatorControl & { key: string }>();
  const parts: [CreatorPart, any[]][] = [["head", root.headCustomizationOptions], ["body", root.bodyCustomizationOptions], ["arms", root.armsCustomizationOptions]];
  for (const [part, list] of parts) {
    for (const handle of list ?? []) {
      const o = handle?.Data;
      const kind = o && kindOf(o.$type);
      if (!kind) continue;
      const name = cname(o.name);
      const slot = cname(o.uiSlot) && cname(o.uiSlot) !== "None" ? cname(o.uiSlot) : name;
      const choices: CreatorChoice[] =
        kind === "appearance"
          ? (o.definitions ?? []).map((d: any) => {
              const icon = cname(d.icon);
              const real = /^OptionsIcons\.\w/.test(icon);
              const words = real ? swatchWords(icon) : undefined;
              return { index: d.index, label: cname(d.localizedName), value: cname(d.name), ...(real ? { icon } : {}), ...(words ? { words } : {}) };
            })
          : kind === "morph"
            ? (o.morphNames ?? []).map((m: any) => ({ index: m.index, label: cname(m.localizedName), value: cname(m.morphName) }))
            : (o.options ?? []).map((s: any) => ({ index: s.index, label: cname(s.localizedName), value: (s.names ?? []).map(cname) }));
      const label = cname(o.localizedName);
      const visible = !o.hidden && (o.editTags ?? []).map(cname).includes("NewGame") && !!label && label !== "None";
      const app = kind === "appearance" ? cname(o.resource?.DepotPath) : "";
      const link = cname(o.link);
      options[name] = {
        name, part, kind, slot, defaultIndex: o.defaultIndex ?? 0, choices, ...(app && app !== "0" ? { app } : {}), visible, ...(noRandom.has(name) ? { noRandom: true } : {}),
        ...(link && link !== "None" ? { link, ...(o.linkController ? { linkController: true } : {}) } : {}),
      };
      if (!visible) continue;
      const known = controls.get(slot);
      if (known) known.options.push(name);
      else controls.set(slot, { slot, part, label: plainSlot(slot), key: label, group: groupOf(slot, part), kind, options: [name] });
    }
  }
  const presets = (root.uiPresets ?? []).map((p: any) => ({ name: cname(p.name), file: cname(p.resource?.DepotPath) }));
  const list = [...controls.values()];
  return {
    gender,
    file,
    controls: list.map(({ key: _key, ...c }) => c),
    options,
    presets,
    labels: list.map((c) => c.key),
  };
}

const creatorFile = (gender: CharacterGender) => path.join(dataDir(), "character", `creator_${gender}.json`);

/**
 * The game's creator for one gender: read through REDbridge (reads only), its labels in English, and kept in EDGEfab's
 * folder until the game's files change (bridge.info's counts), so the next call is at once.
 */
export async function readCreator(call: Call, gender: CharacterGender, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<Creator> {
  const info = (await call("bridge.info", {}).catch(() => ({}))) as { archives?: number; files?: number };
  const kept = opts.rebuild ? undefined : keptCreator(gender);
  if (kept && (info.files === undefined || (kept.files === info.files && kept.archives === info.archives))) return kept;
  let root: any;
  let file = "";
  for (const f of CreatorFiles[gender]) {
    try {
      opts.log?.(`Reading the game's character creator: ${f}`);
      root = JSON.parse(((await call("cr2w.toJson", { path: f })) as { json: string }).json).Data.RootChunk;
      file = f;
      break;
    } catch {
      // Phantom Liberty's first; the base game's when it isn't there
    }
  }
  if (!root) throw new CreatorError(`The game's character creator isn't in its files (${CreatorFiles[gender].join(", ")}).`);
  const parsed = parseCreator(root, gender, file);
  // The controls' words and the choices' (colors are named, such as UI-CharacterCreation-15_pink_magenta), as the game
  // shows them in English. A choice with no label is numbered as the game numbers the others ("01" is the first).
  const choiceKeys = new Set<string>();
  for (const o of Object.values(parsed.options)) for (const c of o.choices) if (/^[A-Za-z]/.test(c.label) && c.label !== "None") choiceKeys.add(c.label);
  const keys = [...new Set([...parsed.labels.filter((k) => k && k !== "None"), ...choiceKeys])];
  const words: Record<string, { female?: string; male?: string } | null> = {};
  for (let i = 0; i < keys.length; i += 500) {
    Object.assign(words, await call("loc.get", { keys: keys.slice(i, i + 500), language: "en-us", projectDir: null }).catch(() => ({})));
  }
  const say = (key: string) => {
    const entry = words[key];
    return (gender === "female" ? entry?.female || entry?.male : entry?.male || entry?.female)?.trim() || undefined;
  };
  const controls = parsed.controls.map((c, i) => {
    const text = say(parsed.labels[i]);
    return text ? { ...c, label: text } : c;
  });
  for (const o of Object.values(parsed.options)) {
    for (const c of o.choices) {
      if (!c.label || c.label === "None") c.label = String(c.index + 1).padStart(2, "0");
      else if (choiceKeys.has(c.label)) c.label = say(c.label) ?? c.label.replace(/^UI-CharacterCreation-(\d+_)?/, "").replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase());
    }
  }
  const creator: Creator = { format: CreatorFormat, gender, file, archives: info.archives, files: info.files, controls, options: parsed.options, presets: parsed.presets };
  const out = creatorFile(gender);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(`${out}.tmp`, JSON.stringify(creator));
  fs.renameSync(`${out}.tmp`, out);
  return creator;
}

/** The creator as last read, or undefined when it hasn't been read on this PC yet. */
export function keptCreator(gender: CharacterGender): Creator | undefined {
  try {
    const c = JSON.parse(fs.readFileSync(creatorFile(gender), "utf8")) as Creator;
    return c.format === CreatorFormat && c.gender === gender ? c : undefined;
  } catch {
    return undefined;
  }
}

/** A choice's value for an option: the one kept, else the option's default; a linked option takes its controller's. */
export function valueOf(creator: Creator, choices: Record<string, number>, option: string): number {
  const o = creator.options[option];
  if (o?.link && !o.linkController) {
    const controller = Object.values(creator.options).find((x) => x.link === o.link && x.linkController);
    if (controller && controller.name !== option) return valueOf(creator, choices, controller.name);
  }
  return choices[option] ?? o?.defaultIndex ?? 0;
}

/**
 * The options in force: an option no switcher names is always in; one a switcher names is in when that switcher is in
 * and its choice names it. Switchers inside switchers (cyberware, then the hairstyle, then its hair color) follow.
 */
export function activeOptions(creator: Creator, choices: Record<string, number>): Set<string> {
  const namedBy = new Map<string, string[]>();
  for (const o of Object.values(creator.options)) {
    if (o.kind !== "switcher") continue;
    for (const c of o.choices) for (const n of c.value as string[]) namedBy.set(n, [...(namedBy.get(n) ?? []), o.name]);
  }
  const memo = new Map<string, boolean>();
  const isIn = (name: string, seen: Set<string>): boolean => {
    const known = memo.get(name);
    if (known !== undefined) return known;
    if (seen.has(name)) return false; // a loop in the file: count it out
    seen.add(name);
    const by = namedBy.get(name);
    const result =
      !by ||
      by.some((s) => {
        const sw = creator.options[s];
        if (!sw || !isIn(s, seen)) return false;
        const chosen = sw.choices.find((c) => c.index === valueOf(creator, choices, s));
        return !!chosen && (chosen.value as string[]).includes(name);
      });
    memo.set(name, result);
    return result;
  };
  return new Set(Object.keys(creator.options).filter((n) => isIn(n, new Set())));
}

/** A control as the page and an assistant see it: the option filling it now, its choice, and the choices it has. */
export interface ControlState {
  slot: string;
  label: string;
  group: CreatorGroup;
  kind: CreatorKind;
  /** The option filling it now; none when nothing does (a hair color with no hair). */
  option?: string;
  value?: number;
  choices: CreatorChoice[];
}

export function controlStates(creator: Creator, choices: Record<string, number>): ControlState[] {
  const on = activeOptions(creator, choices);
  return creator.controls.map((c) => {
    const option = c.options.find((o) => on.has(o));
    const o = option ? creator.options[option] : undefined;
    return { slot: c.slot, label: c.label, group: c.group, kind: c.kind, ...(o ? { option: o.name, value: valueOf(creator, choices, o.name), choices: o.choices } : { choices: [] }) };
  });
}

/** A control by its slot, its label in words, or one of its options' names. */
export function findControl(creator: Creator, which: string): CreatorControl | undefined {
  const w = which.trim().toLowerCase();
  return (
    creator.controls.find((c) => c.slot.toLowerCase() === w) ??
    creator.controls.find((c) => c.label.toLowerCase() === w) ??
    creator.controls.find((c) => c.options.some((o) => o.toLowerCase() === w))
  );
}

/**
 * The choices with one control changed: `which` a slot, a label or an option name, `value` a choice's index or its
 * label ("05"). Throws in plain words: no such control, nothing fills it now, no such choice.
 */
export function chooseIn(creator: Creator, choices: Record<string, number>, which: string, value: number | string): Record<string, number> {
  const control = findControl(creator, which);
  if (!control) throw new CreatorError(`The ${creator.gender} creator has no control ${which}. Its controls: ${creator.controls.map((c) => c.label).join(", ")}.`);
  const on = activeOptions(creator, choices);
  const option = control.options.includes(which) && on.has(which) ? which : control.options.find((o) => on.has(o));
  if (!option) throw new CreatorError(`${control.label} has nothing to choose with the character as it is (another choice turns it off, such as no hair for a hair color).`);
  const o = creator.options[option];
  const said = String(value).trim().toLowerCase();
  const pick =
    typeof value === "number"
      ? o.choices.find((c) => c.index === value)
      : (o.choices.find((c) => c.label.toLowerCase() === said) ?? o.choices.find((c) => c.words?.toLowerCase() === said));
  if (!pick) throw new CreatorError(`${control.label} has choices ${o.choices[0]?.label} to ${o.choices.at(-1)?.label}, not ${value}.`);
  return { ...choices, [option]: pick.index };
}

/** A preset file's choices (a .charcustpreset): the values it marks in force. */
export async function readPreset(call: Call, file: string): Promise<Record<string, number>> {
  const root = JSON.parse(((await call("cr2w.toJson", { path: file })) as { json: string }).json).Data.RootChunk;
  const out: Record<string, number> = {};
  for (const v of root.values ?? []) if (v.isActive) out[cname(v.optionName)] = v.value;
  return out;
}

/** Choices at random for every visible control the game lets Random change, as its creator's Randomize does (uniformly, not by its ratings). */
export function randomChoices(creator: Creator, random: () => number = Math.random): Record<string, number> {
  const out: Record<string, number> = {};
  // Switchers first, so what they switch in is chosen in its turn; a few rounds reach two levels down.
  for (let round = 0; round < 3; round++) {
    const on = activeOptions(creator, out);
    for (const c of creator.controls) {
      for (const name of c.options) {
        const o = creator.options[name];
        if (!on.has(name) || o.noRandom || !o.choices.length || name in out) continue;
        out[name] = o.choices[Math.floor(random() * o.choices.length)].index;
      }
    }
  }
  return out;
}
