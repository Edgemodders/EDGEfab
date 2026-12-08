// The props EDGEfab put in a project, for the Project view: each Add to Project leaves a record beside the model,
// source\raw\<mod>\props\<name>\<name>.edgefab.json (core/addToProject.ts), and Add to Project from the Library
// copies the same record from the Library item, noting it in source\library.json (core/library.ts). Only EDGEfab's
// own props: the meshes, materials and textures themselves are REDcode's tree to show.

import * as fs from "node:fs";
import * as path from "node:path";
import { readNote } from "./library";

export interface ProjectProp {
  /** Its file name in the project. */
  name: string;
  /** Its name on the Desk when it was added. */
  title: string;
  /** The record, `<name>.edgefab.json`. */
  record: string;
  /** The prepared model beside it, for the 3D view. */
  glb?: string;
  /** Game paths. */
  mesh: string;
  entity: string;
  /** The same, on disk in the project's source\archive. */
  meshFile: string;
  entityFile: string;
  collision?: string;
  added?: string;
  license?: { source?: string; plan?: string; note?: string };
  /** When it came from the EDGE Library: its path there and version. */
  library?: { path: string; version?: number };
}

/** Where Project view looks, in plain words, for its empty state. */
export const ProjectPropsWhere = "records named <name>.edgefab.json under source\\raw (Add to Project writes one beside each prop's model, in <mod>\\props\\<name>\\)";

const MaxDepth = 10;
const MaxRecords = 2000;

/** The record files under a project's source\raw. Skips dot folders and EDGEfab's Desk-side scratch. */
export function propRecords(raw: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (out.length >= MaxRecords || depth > MaxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.name.toLowerCase().endsWith(".edgefab.json")) out.push(p);
    }
  };
  walk(raw, 0);
  return out;
}

const onDisk = (root: string, gamePath: string) => path.join(root, ...gamePath.split(/[\\/]+/));

/** The props EDGEfab put in the project, by their names there; a record that can't be read is left out. */
export function projectProps(project: { dir: string; raw: string; archive: string }): ProjectProp[] {
  const note = readNote(project.dir).items.filter((i) => i.by === "edgefab");
  const rel = (f: string) => path.relative(project.dir, f).split(path.sep).join("/").toLowerCase();
  const out: ProjectProp[] = [];
  for (const record of propRecords(project.raw)) {
    let r: { name?: string; asset?: { name?: string; license?: ProjectProp["license"] }; mesh?: string; entity?: string; collision?: string; added?: string };
    try {
      r = JSON.parse(fs.readFileSync(record, "utf8"));
    } catch {
      continue;
    }
    if (!r.mesh || !r.entity) continue;
    const name = r.name ?? path.basename(record, ".edgefab.json");
    const glb = path.join(path.dirname(record), `${name}.glb`);
    const me = rel(record);
    const from = note.find((i) => (i.files ?? []).some((f) => f.split(/[\\/]+/).join("/").toLowerCase() === me));
    out.push({
      name,
      title: r.asset?.name ?? name,
      record,
      glb: fs.existsSync(glb) ? glb : undefined,
      mesh: r.mesh,
      entity: r.entity,
      meshFile: onDisk(project.archive, r.mesh),
      entityFile: onDisk(project.archive, r.entity),
      collision: r.collision,
      added: r.added,
      license: r.asset?.license,
      ...(from ? { library: { path: from.path, version: from.version } } : {}),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
