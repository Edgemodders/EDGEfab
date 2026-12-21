// The Character Designer's MCP tools (docs/character-designer.md), registered from server.ts with one call: CD's code in
// files of its own (plan.md, "The Character Designer in the order"). Every feature ships in the UI and here together.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  characterControls, chooseControls, describeCharacter, dollInBox, findCharacter, findControl, listCharacters, newCharacter, randomize, setGender, startOver, usePreset, Doll,
  characterWardrobe, dress, findItem, itemIcon, itemMeshes, slotItems, BaseSlots,
  addCharacterToLibrary, addCharacterToProject, libraryRoot, projectFolders,
  type CharacterGender, type DesignResult, type DressResult,
} from "../../../extensions/edgefab/src/core";

/** What a character wears, slot by slot, in words. */
const wornInWords = (r: DressResult) => ({
  character: r.item.title,
  gender: r.item.record.gender,
  said: r.said,
  slots: r.worn.map((x) => ({ slot: x.slot.label, wears: x.item ? { item: x.item.id, name: x.item.name } : x.missing ? `${x.missing}, not in the game now` : "nothing" })),
});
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
    "fab_character_wardrobe",
    {
      annotations: kit.annotations.reads,
      description:
        `A character's Wardrobe: the game's clothes in its base slots (${BaseSlots.map((s) => s.label).join(", ")}). ` +
        "With only character: each slot and what the character wears there. With slot: that slot's items, each its record (such as Items.Pants_01_basic_01) and its name in the game, " +
        "by query words when given (the phrase first, the game's own before test records), else by name, limit at a time from offset. " +
        "With item: that item's meshes for each body (the woman's and the man's) and its icon as a PNG file for the character's body. " +
        "Read from the game's files through REDbridge the first time (about 10 seconds; the game need not run), then kept. Put clothes on with fab_character_set's wear.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        slot: z.string().optional().describe("A slot by name, such as Legs or Outer Torso."),
        query: z.string().optional().describe("With slot: words to search its items by, such as 'leather jacket'."),
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(200).optional(),
        item: z.string().optional().describe("An item's record, such as Items.Pants_01_basic_01: its meshes per body and its icon."),
      },
    },
    async ({ character, slot, query, offset, limit, item }) => {
      try {
        const who = findCharacter(character);
        const call = await kit.call();
        const r = await characterWardrobe(call, who.folder);
        if (item) {
          const it = findItem(r.wardrobe, item);
          if (!it) throw new Error(`The game has no clothing item ${item}.`);
          const meshes = await itemMeshes(call, it);
          const icon = await itemIcon(call, it, who.record.gender).catch(() => undefined);
          return text({ item: it.id, name: it.name, slot: BaseSlots.find((s) => s.id === it.slot)?.label, meshes, icon: icon ?? "the game has no icon for it" });
        }
        if (slot) {
          const all = slotItems(r.wardrobe, slot, query);
          const from = offset ?? 0;
          const n = limit ?? 50;
          return text({ slot, query, total: all.length, offset: from, items: all.slice(from, from + n).map((i) => ({ item: i.id, name: i.name })) });
        }
        return text(wornInWords(r));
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
        "One of these per call, gender first if both. The doll does not show Body and Face choices yet; they are kept with the character, in the game's own preset form. " +
        "wear puts clothes on (items from fab_character_wardrobe, each into its own slot, replacing what was there) and take_off empties slots by name; both together are one change, done in that order. " +
        "Clothes are one outfit for both bodies.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        gender: Gender.optional(),
        choose: z.array(z.object({ control: z.string(), value: z.union([z.number().int(), z.string()]) })).optional(),
        preset: z.string().optional().describe("corpo, nomad or street"),
        random: z.boolean().optional(),
        start_over: z.boolean().optional(),
        wear: z.array(z.string()).optional().describe("Items' records, such as Items.Pants_01_basic_01."),
        take_off: z.array(z.string()).optional().describe("Slots by name, such as Legs."),
      },
    },
    async ({ character, gender, choose, preset, random, start_over, wear, take_off }) => {
      try {
        let item = findCharacter(character);
        if (gender) item = setGender(item.folder, gender as CharacterGender, kit.version);
        const dressing = !!(wear?.length || take_off?.length);
        const asks = [choose?.length, preset, random, start_over, dressing].filter(Boolean).length;
        if (asks > 1) throw new Error("One of choose, preset, random, start_over or wear and take_off per call.");
        if (!asks) {
          if (!gender) throw new Error("Nothing to change: pass gender, choose, preset, random, start_over, wear or take_off.");
          return text(describeCharacter(item));
        }
        if (dressing) {
          const picks = [...(wear ?? []).map((i) => ({ item: i })), ...(take_off ?? []).map((s) => ({ slot: s, item: null }))];
          return text(wornInWords(await dress(await kit.call(), item.folder, picks, kit.version)));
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
    "fab_character_add",
    {
      annotations: kit.annotations.onThisPc,
      description:
        "Puts a Desk character where it is used. to 'project': into a WolvenKit project as an NPC of its own: an .app with one look made of the game's own looks its design names " +
        "(V's head by skin tone, face rig, hair, eyes, brows, teeth, makeup, cyberware, piercings, body, arms, nails, and its clothes for its body), an .ent copied from the game's plain citizen with that look, " +
        "its name in the game, and a TweakXL Character record (Character.<mod>_<name>, by $base on a friendly civilian of the game's) that spawns it; adding again replaces them. " +
        "The face is baked: each morph target part (head, eyes, brows, teeth, marks, the chest) a plain mesh with the design's shapes, and the face rig built from V's per-face rigs (the eyes' rig, then the jaw, ear, nose and mouth bones from theirs), so the eyes sit right. " +
        "A first add takes about a minute (each part exported and imported through REDbridge). Pack the project to put it in the game; unverified in the game so far. " +
        "to 'library': into the EDGE Library as <name>.character.asset (in folder, under the Library's root), or updated where it is, one version up.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        to: z.enum(["project", "library"]),
        project: z.string().optional().describe("With to 'project': the WolvenKit project's folder (with its .cpmodproj) or the .cpmodproj."),
        mod: z.string().optional().describe("With to 'project': the mod folder in it; default the project's name."),
        folder: z.string().optional().describe("With to 'library': a folder under the Library's root, with /, such as Development/Characters."),
      },
    },
    async ({ character, to, project, mod, folder }) => {
      try {
        const item = findCharacter(character);
        if (to === "library") {
          const root = libraryRoot();
          if (!root) throw new Error("No EDGE Library is set up yet (in VS Code: EDGEfab's Library view, Set Up the Library).");
          return text(addCharacterToLibrary({ folder: item.folder, root, rel: folder, tool: `EDGEfab ${kit.version}` }));
        }
        if (!project) throw new Error("Pass project: the WolvenKit project's folder.");
        const p = projectFolders(project);
        if (!p) throw new Error(`${project} is not a WolvenKit project (no .cpmodproj).`);
        const r = await addCharacterToProject({ folder: item.folder, project: p, call: await kit.call(), version: kit.version, mod });
        return text({ record: r.names.record, ent: r.names.ent, app: r.names.app, parts: r.parts.map((x) => x.from), face: r.face, files: r.files, notes: r.notes });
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
