// CDb's actions on a character: one control chosen, a game preset put on, Random, Start Over. Each keeps the choices
// in the character's record (choicesOf/setChoices) with a line in its history; the creator is read through REDbridge.

import { choicesOf, genderWord, readCharacter, setChoices, type CharacterItem } from "./character";
import { chooseIn, controlStates, findControl, randomChoices, readCreator, readPreset, CreatorError, type ControlState, type Creator } from "./creator";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;

export interface DesignResult {
  item: CharacterItem;
  creator: Creator;
  controls: ControlState[];
  /** In words, for a message or an assistant. */
  said: string;
}

/** How many controls are off the game's default: the Character tab's dots. A preset also keeps options no control shows; those don't count. */
export function changedControls(creator: Creator, choices: Record<string, number>): number {
  return controlStates(creator, choices).filter((s) => !!s.option && s.option in choices && choices[s.option] !== creator.options[s.option]?.defaultIndex).length;
}

const result = (item: CharacterItem, creator: Creator, said: string): DesignResult => ({ item, creator, controls: controlStates(creator, choicesOf(item)), said });

/** The character's controls as they stand, read with the creator of its gender. */
export async function characterControls(call: Call, folder: string, opts: { log?: (line: string) => void } = {}): Promise<DesignResult> {
  const item = readCharacter(folder);
  const creator = await readCreator(call, item.record.gender, opts);
  return result(item, creator, `${item.title}: ${genderWord(item.record.gender).toLowerCase()}, ${Object.keys(choicesOf(item)).length} choices changed from the game's defaults`);
}

/** Several controls at once, each `which` (a slot, a label or an option) to `value` (an index or a label such as "05"), in order. */
export async function chooseControls(call: Call, folder: string, picks: { which: string; value: number | string }[], version: string): Promise<DesignResult> {
  const item = readCharacter(folder);
  const creator = await readCreator(call, item.record.gender);
  let choices = choicesOf(item);
  const words: string[] = [];
  for (const p of picks) {
    choices = chooseIn(creator, choices, p.which, p.value);
    const c = findControl(creator, p.which)!;
    const state = controlStates(creator, choices).find((s) => s.slot === c.slot);
    words.push(`${c.label} ${state?.choices.find((x) => x.index === state.value)?.label ?? p.value}`);
  }
  const now = setChoices(folder, choices, `Chose ${words.join(", ")}`, version, creator.file);
  return result(now, creator, `${now.title}: ${words.join(", ")}`);
}

/** One of the game's own presets for the character's gender (corpo, nomad, street) in place of its choices. */
export async function usePreset(call: Call, folder: string, preset: string, version: string): Promise<DesignResult> {
  const item = readCharacter(folder);
  const creator = await readCreator(call, item.record.gender);
  const p = creator.presets.find((x) => x.name.toLowerCase() === preset.trim().toLowerCase());
  if (!p) throw new CreatorError(`The ${item.record.gender} creator's presets are ${creator.presets.map((x) => x.name).join(", ")}, not ${preset}.`);
  const values = await readPreset(call, p.file);
  // Only what the creator knows, and only what differs from its default: the record stays short.
  const choices: Record<string, number> = {};
  for (const [name, v] of Object.entries(values)) if (creator.options[name] && creator.options[name].defaultIndex !== v) choices[name] = v;
  const now = setChoices(folder, choices, `The game's ${p.name} preset`, version, creator.file);
  return result(now, creator, `${now.title} wears the game's ${p.name} preset (${Object.keys(choices).length} choices)`);
}

/** Every control Random may change, at random. */
export async function randomize(call: Call, folder: string, version: string, random?: () => number): Promise<DesignResult> {
  const item = readCharacter(folder);
  const creator = await readCreator(call, item.record.gender);
  const now = setChoices(folder, randomChoices(creator, random), "Random", version, creator.file);
  return result(now, creator, `${now.title}, at random`);
}

/** Back to the game's defaults for the character's gender. */
export async function startOver(call: Call, folder: string, version: string): Promise<DesignResult> {
  const item = readCharacter(folder);
  const creator = await readCreator(call, item.record.gender);
  const now = setChoices(folder, {}, "Start over: the game's defaults", version, creator.file);
  return result(now, creator, `${now.title} is back on the game's defaults`);
}
