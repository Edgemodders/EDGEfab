// The characters EDGEfab added to a project as NPCs (npc.ts), for the Project view: read from the record each add writes,
// source\raw\<mod>\characters\<name>\<name>.edgefab.json. Their game files sit in <mod>\characters\<name>\ (the .app, the
// .ent, the baked face's meshes), so the view's Meshes leaves that folder out.

import * as fs from "node:fs";
import * as path from "node:path";

export interface ProjectCharacter {
  /** Its name in the project's files. */
  name: string;
  /** Its name on the Desk. */
  title: string;
  /** The record, `<name>.edgefab.json` in source\raw. */
  recordFile: string;
  /** The TweakXL record it spawns by, `Character.<mod>_<name>`. */
  record: string;
  ent: string;
  app: string;
  /** The .ent on disk under source\archive. */
  entFile: string;
  /** The game folder holding its files, `<mod>\characters\<name>`. */
  folder: string;
  gender?: string;
  /** How many face parts were baked. */
  baked?: number;
  date?: string;
}

const MaxRecords = 2000;

function records(raw: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (out.length >= MaxRecords || depth > 24) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.name.toLowerCase().endsWith(".edgefab.json")) out.push(p);
    }
  };
  walk(raw, 0);
  return out;
}

/** The characters in a project, by name; a record that can't be read, or isn't a character's, is left out. */
export function projectCharacters(project: { raw: string; archive: string }): ProjectCharacter[] {
  const out: ProjectCharacter[] = [];
  for (const recordFile of records(project.raw)) {
    let r: { asset?: { name?: string; kind?: string }; record?: string; ent?: string; app?: string; gender?: string; face?: { baked?: unknown[] }; date?: string };
    try {
      r = JSON.parse(fs.readFileSync(recordFile, "utf8"));
    } catch {
      continue;
    }
    if (r.asset?.kind !== "character" || !r.record || !r.ent || !r.app) continue;
    const name = path.basename(recordFile, ".edgefab.json");
    out.push({
      name,
      title: r.asset.name ?? name,
      recordFile,
      record: r.record,
      ent: r.ent,
      app: r.app,
      entFile: path.join(project.archive, ...r.ent.split(/[\\/]+/)),
      folder: path.win32.dirname(r.ent),
      gender: r.gender,
      baked: Array.isArray(r.face?.baked) ? r.face.baked.length : undefined,
      date: r.date,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
