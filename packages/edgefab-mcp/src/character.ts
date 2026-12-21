// The Character Designer's MCP tools (docs/character-designer.md), registered from server.ts with one call: CD's code in
// files of its own (plan.md, "The Character Designer in the order"). Every feature ships in the UI and here together.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  characterControls, chooseControls, describeCharacter, dollInBox, findCharacter, findControl, listCharacters, newCharacter, randomize, setGender, startOver, usePreset, Doll,
  type CharacterGender, type DesignResult,
} from "../../../extensions/edgefab/src/core";
import { showInShadowBox } from "../../shadow-box/client/shadowBox";

type Call = (method: string, params: Record<string, unknown>) => Promise<unknown>;

interface ToolKit {
  version: string;
  text(value: unknown): CallToolResult;
  failure(e: unknown): CallToolResult;
  annotations: { reads: Record<string, boolean>; onThisPc: Record<string, boolean> };
  /** REDbridge's call, started the first time a tool needs the game's files. */
  call(): Promise<Call>;
}

/** The controls in words, by group: each its label, the choice it has now, and how many it could have. */
function controlsInWords(r: DesignResult, which?: string) {
  const one = which ? findControl(r.creator, which) : undefined;
  if (which && !one) throw new Error(`No control ${which}. The ${r.item.record.gender} creator's: ${r.creator.controls.map((c) => c.label).join(", ")}.`);
  const say = (c: { label: string; words?: string }) => (c.words && c.words !== c.label ? `${c.label} (${c.words})` : c.label);
  const states = r.controls.filter((s) => !one || s.slot === one.slot);
  const groups: Record<string, unknown[]> = {};
  for (const s of states) {
    const now = s.choices.find((c) => c.index === s.value);
    (groups[s.group] ??= []).push({
      control: s.label,
      ...(s.option ? { now: now ? say(now) : s.value, of: s.choices.length } : { now: "nothing to choose: another choice turns it off" }),
      // One control asked for: every choice it has, to pick from.
      ...(one && s.option ? { choices: s.choices.map((c) => ({ value: c.index, label: say(c) })) } : {}),
    });
  }
  return { character: r.item.title, gender: r.item.record.gender, said: r.said, presets: r.creator.presets.map((p) => p.name), groups };
}

const Gender = z.enum(["female", "male"]);

export function registerCharacterTools(server: McpServer, kit: ToolKit): void {
  const { text, failure } = kit;

  server.registerTool(
    "fab_character_new",
    {
      annotations: kit.annotations.onThisPc,
      description:
        "The Character Designer: a new character on EDGEfab's Desk (a <name>.character.asset item), standing as the game's plain doll, female or male: the base body on the game's own rig, " +
        "playing the idle the game's inventory plays. It is a design to build an NPC from; V's own look stays the game's character creator. " +
        "So far a character holds its name and gender (stage CDa); the game's face and body choices and the wardrobe come in later stages. Ask the user female or male; don't guess.",
      inputSchema: {
        name: z.string().describe("Its name in words, such as 'Night market fixer'."),
        gender: Gender.describe("'female' or 'male': which base body the doll stands on."),
      },
    },
    async ({ name, gender }) => {
      try {
        return text(describeCharacter(newCharacter({ name, gender: gender as CharacterGender, version: kit.version })));
      } catch (e) {
        return failure(e);
      }
    },
  );

  server.registerTool(
    "fab_character_list",
    {
      annotations: kit.annotations.reads,
      description:
        "The characters on EDGEfab's Desk, newest first, each with its gender and its doll (the base body, the clip it plays and the game files it comes from). " +
        "With character: that one alone.",
      inputSchema: { character: z.string().optional().describe("A character's name, or its folder. Default: all of them.") },
    },
    async ({ character }) => {
      try {
        if (character) return text(describeCharacter(findCharacter(character)));
        const all = listCharacters();
        return text(all.length ? all.map(describeCharacter) : "No characters on the Desk yet: fab_character_new makes one.");
      } catch (e) {
        return failure(e);
      }
    },
  );

  server.registerTool(
    "fab_character_creator",
    {
      annotations: kit.annotations.reads,
      description:
        "A character's Body and Face: the game's own character creator for its gender, as the game names its controls (Skin Tone, Hairstyle, Hair Color, Eyes, Nose, Mouth, Jaw, Ears, Eye Color, Eyebrows, Cyberware, " +
        "Facial Scars, Facial Tattoos, Piercings, Teeth, the makeup, Chest, Body Tattoos, Nails, ...), by group, each with the choice it has now and how many it has. " +
        "Pass control for one control's every choice, each with its value (the index the game keeps) and its label as the game numbers it (\"01\", \"02\", ...), with the swatch's words for colors (\"02 (Warm ivory)\"). " +
        "Some controls follow others: each hairstyle has its own hair color list, and a control another choice turns off says so. " +
        "Read from the game's files through REDbridge the first time (a few seconds; the game need not run), then kept. Change them with fab_character_set.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        control: z.string().optional().describe("One control, by its name (\"Hair Color\") or slot: all its choices."),
      },
    },
    async ({ character, control }) => {
      try {
        const item = findCharacter(character);
        return text(controlsInWords(await characterControls(await kit.call(), item.folder), control));
      } catch (e) {
        return failure(e);
      }
    },
  );

  server.registerTool(
    "fab_character_set",
    {
      annotations: kit.annotations.onThisPc,
      description:
        "Changes a character on the Desk, as the Character tab does. gender puts the doll on the other base body (each gender keeps its own Body and Face choices). " +
        "choose sets Body and Face controls (fab_character_creator lists them): each { control, value } with value a choice's number from fab_character_creator, its label (\"05\"), or a color's words (\"warm ivory\"), applied in order, " +
        "so set a hairstyle before its hair color. preset puts on one of the game's own looks (corpo, nomad, street) in place of the choices; random picks every control the game's Randomize changes; start_over goes back to the game's defaults. " +
        "One of these per call, gender first if both. The doll does not show Body and Face choices yet; they are kept with the character, in the game's own preset form.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        gender: Gender.optional(),
        choose: z.array(z.object({ control: z.string(), value: z.union([z.number().int(), z.string()]) })).optional(),
        preset: z.string().optional().describe("corpo, nomad or street"),
        random: z.boolean().optional(),
        start_over: z.boolean().optional(),
      },
    },
    async ({ character, gender, choose, preset, random, start_over }) => {
      try {
        let item = findCharacter(character);
        if (gender) item = setGender(item.folder, gender as CharacterGender, kit.version);
        const asks = [choose?.length, preset, random, start_over].filter(Boolean).length;
        if (asks > 1) throw new Error("One of choose, preset, random or start_over per call.");
        if (!asks) {
          if (!gender) throw new Error("Nothing to change: pass gender, choose, preset, random or start_over.");
          return text(describeCharacter(item));
        }
        const call = await kit.call();
        const r = choose?.length
          ? await chooseControls(call, item.folder, choose.map((c) => ({ which: c.control, value: c.value })), kit.version)
          : preset
            ? await usePreset(call, item.folder, preset, kit.version)
            : random
              ? await randomize(call, item.folder, kit.version)
              : await startOver(call, item.folder, kit.version);
        return text(controlsInWords(r));
      } catch (e) {
        return failure(e);
      }
    },
  );

  server.registerTool(
    "fab_character_box",
    {
      annotations: kit.annotations.onThisPc,
      description:
        "Shows a character's doll in the Shadow Box, the running game's black room, drawn by the game itself: the base body's meshes, at rest (playing the idle in the box comes later). " +
        "Needs the game running with REDnode, a save loaded and the Shadow Box installed; it says so in plain words otherwise. The player presses F10 in the game to turn it with the mouse.",
      inputSchema: { character: z.string().describe("The character's name (fab_character_list) or its folder.") },
    },
    async ({ character }) => {
      try {
        const item = findCharacter(character);
        const r = await showInShadowBox("EDGEfab", dollInBox(item), { title: `${item.title}, the doll` });
        if (!r.ok) throw new Error(r.say);
        return text({ shown: item.title, meshes: Doll[item.record.gender].meshes, box: r.result });
      } catch (e) {
        return failure(e);
      }
    },
  );
}
