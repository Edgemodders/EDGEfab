// game.json: what a Desk item opened from the game holds (FMd, core gameProp.ts). Kept apart from gameProp.ts so
// weather.ts and decal.ts read it without importing the opening code.

import * as fs from "node:fs";
import * as path from "node:path";

/** One material entry of the game mesh, as a part of the Desk item. */
export interface GamePart {
  /** The material entry's name in the mesh (the part's material on the Desk). */
  material: string;
  /** In plain words, unique in the item: "body", "glass", ... */
  name: string;
  /** layered: on multilayered.mt, itself or through a game .mi, with a setup and a mask; material: any other one
   *  material; decal: a mesh decal. */
  kind: "layered" | "material" | "decal";
  /** The material it sits on: multilayered.mt, a .mt, or a game .mi. */
  base: string;
  /** For a layered part: its setup and mask (game paths), how many layers the setup has, and its masks in layer
   *  order, exported as PNGs (relative to the item's raw folder). */
  setup?: string;
  mask?: string;
  /** Its own normal map under the layers (GlobalNormal), kept under a weathered look too. */
  normal?: string;
  layers?: number;
  masks?: string[];
}

/** game.json in the item's raw folder: where it came from and what it holds. */
export interface GameRecord {
  format: 1;
  /** The game mesh's path. */
  mesh: string;
  /** Its appearances: each submesh's material entry, by submesh. */
  appearances: { name: string; chunks: string[] }[];
  parts: GamePart[];
  /** Its levels of detail (1, 2, 4, ...), from the submeshes' names. */
  lods: number[];
  opened: string;
}

export const gameFile = (raw: string) => path.join(raw, "game.json");

export function readGame(raw: string): GameRecord | undefined {
  try {
    return JSON.parse(fs.readFileSync(gameFile(raw), "utf8")) as GameRecord;
  } catch {
    return undefined;
  }
}

/** Whether a Desk item (its raw folder) came from the game. */
export const isGameItem = (raw: string) => fs.existsSync(gameFile(raw));

/** The raw folder of a Desk item, from its .prop.asset folder. */
const rawOf = (item: string) => path.join(item, "source", "raw", path.basename(item).replace(/\.prop\.asset$/, ""));

/**
 * Refuses, in plain words, what doesn't suit a game prop: its shape and size are the game's, its materials are its
 * own, and it goes into a project as a copy of the game's mesh (FMd's next stage, not yet built).
 */
export function notForGameProps(item: string, what: "add" | "library" | "fix" | "edit" | "size" | "glow"): void {
  if (!isGameItem(rawOf(item))) return;
  const why = {
    add: "Add to Project takes it as a copy of the game's mesh with your looks as new appearances.",
    library: "Add to Library for a game prop comes later: Add to Project takes it now.",
    fix: "Fix Mesh is for made models: a game prop's shape is the game's.",
    edit: "Edit in Blender is for made models: a game prop's shape is the game's.",
    size: "A game prop keeps the game's size.",
    glow: "A game prop's glow is its game materials'.",
  }[what];
  throw new Error(`${path.basename(item).replace(/\.prop\.asset$/, "")} is from the game. ${why}`);
}
