// The Character Designer's MCP tools (docs/character-designer.md), registered from server.ts with one call: CD's code in
// files of its own (plan.md, "The Character Designer in the order"). Every feature ships in the UI and here together.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { describeCharacter, dollInBox, findCharacter, listCharacters, newCharacter, setGender, Doll, type CharacterGender } from "../../../extensions/edgefab/src/core";
import { showInShadowBox } from "../../shadow-box/client/shadowBox";

interface ToolKit {
  version: string;
  text(value: unknown): CallToolResult;
  failure(e: unknown): CallToolResult;
  annotations: { reads: Record<string, boolean>; onThisPc: Record<string, boolean> };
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
    "fab_character_set",
    {
      annotations: kit.annotations.onThisPc,
      description:
        "Changes a character on the Desk. So far: its gender, which puts the doll on the other base body (the extension's Female / Male in the Character tab, which redraws). " +
        "The same gender again changes nothing.",
      inputSchema: {
        character: z.string().describe("The character's name (fab_character_list) or its folder."),
        gender: Gender,
      },
    },
    async ({ character, gender }) => {
      try {
        const item = findCharacter(character);
        return text(describeCharacter(setGender(item.folder, gender as CharacterGender, kit.version)));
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
