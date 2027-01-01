// The props EDGEfab put in a project, for the Project view: each Add to Project leaves a record beside the model,
// source\raw\<mod>\props\<name>\<name>.edgefab.json (core/addToProject.ts), and Add to Project from the Library
// copies the same record from the Library item, noting it in source\library.json (core/library.ts). And the project's
// other meshes, such as a game mesh added in REDcode (the owner, 2026-12-15: each tool's Project view shows what the
// project holds for that tool, as EDGEmat's does). Materials and textures are EDGEmat's and REDcode's to show.

import * as fs from "node:fs";
import * as path from "node:path";
import { projectBuildings } from "./buildingPlace";
import { carLooksInProject } from "./carProject";
import { onDisk } from "./gamePath";
import { readNote } from "./library";
import type { WornRecord } from "./wornItem";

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
  /** What V equips, when the prop is worn (core/wornItem.ts). */
  worn?: WornRecord;
}

/** Where Project view looks, in plain words, for its empty state. */
export const ProjectPropsWhere = "meshes under source\\archive, and records named <name>.edgefab.json under source\\raw (Add to Project writes one beside each prop's model, in <mod>\\props\\<name>\\)";

/** A mesh in the project that isn't one of EDGEfab's own: added from the game in REDcode, or made another way. */
export interface ProjectMesh {
  /** Its game path. */
  mesh: string;
  file: string;
}

/** A car look EDGEfab put in the project. */
export interface ProjectCarLook {
  title: string;
  car: string;
  /** Its .app, on disk. */
  appFile: string;
  app: string;
  record?: string;
}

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

/**
 * The project's other meshes: every .mesh under source\archive but the ones EDGEfab wrote (a prop's own, a car look's
 * patches and decals, a building's weathered pieces and its solid, a worn prop's on V), by file name. A folder of thousands stops at MaxRecords.
 */
export function projectMeshes(project: { dir: string; name: string; raw: string; archive: string }, props: ProjectProp[]): ProjectMesh[] {
  const own = new Set(props.flatMap((p) => [p.mesh, ...Object.values(p.worn?.meshes ?? {})]).map((m) => m.toLowerCase()));
  for (const look of carLooksInProject(project)) for (const f of [...look.patches.map((p) => p.patch), ...look.decals]) own.add(f.toLowerCase());
  for (const b of projectBuildings(project)) for (const f of b.files) if (/^source\/archive\/.*\.mesh$/i.test(f)) own.add(f.slice("source/archive/".length).split("/").join("\\").toLowerCase());
  const out: ProjectMesh[] = [];
  const walk = (dir: string, depth: number) => {
    if (out.length >= MaxRecords || depth > 24) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file, depth + 1);
      else if (/\.mesh$/i.test(e.name)) {
        const mesh = path.relative(project.archive, file).split(path.sep).join("\\");
        if (!own.has(mesh.toLowerCase())) out.push({ mesh, file });
      }
    }
  };
  walk(project.archive, 0);
  return out.sort((a, b) => path.win32.basename(a.mesh).localeCompare(path.win32.basename(b.mesh)) || a.mesh.localeCompare(b.mesh));
}

/** The car looks EDGEfab put in the project (Change Look...'s Add to Project). */
export const projectCarLooks = (project: { dir: string; name: string; raw: string; archive: string }): ProjectCarLook[] =>
  carLooksInProject(project).map((l) => ({ title: l.title, car: l.car, app: l.app, appFile: onDisk(project.archive, l.app), record: l.record }));

/** The props EDGEfab put in the project, by their names there; a record that can't be read is left out. */
export function projectProps(project: { dir: string; raw: string; archive: string }): ProjectProp[] {
  const note = readNote(project.dir).items.filter((i) => i.by === "edgefab");
  const rel = (f: string) => path.relative(project.dir, f).split(path.sep).join("/").toLowerCase();
  const out: ProjectProp[] = [];
  for (const record of propRecords(project.raw)) {
    let r: { name?: string; asset?: { name?: string; license?: ProjectProp["license"] }; mesh?: string; entity?: string; collision?: string; added?: string; worn?: WornRecord };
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
      ...(r.worn?.items?.length ? { worn: r.worn } : {}),
      ...(from ? { library: { path: from.path, version: from.version } } : {}),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
