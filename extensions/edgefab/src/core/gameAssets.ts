// The game's meshes as a tree, for EDGEfab's Game Assets view (the owner, 2026-12-15: a game asset onto the Desk
// without going to REDcode's Game Assets and back; EDGEwave's view does the same for sounds). REDbridge lists every
// .mesh once (archive.list by extension, 106,793 on game 2.51, about 10 s); the world's own proxies and sectors are
// left out (48,000 stay), and the list is kept in EDGEfab's data folder, so the tree, its counts and its filter are
// local after that. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { dataDir } from "./config";
import { NotAProp } from "./gameProp";
import { compileFilter, type TreeFilter } from "./treeFilter";

const ListVersion = 1;
const Page = 5000;

interface MeshList {
  version: number;
  /** The game's archives and files when it was read: a game update changes them. */
  archives?: number;
  files?: number;
  meshes: string[];
}

export const gameMeshesFile = () => path.join(dataDir(), "game-meshes.json");

function readList(): MeshList | undefined {
  try {
    const l = JSON.parse(fs.readFileSync(gameMeshesFile(), "utf8")) as MeshList;
    return l.version === ListVersion && l.meshes?.length ? l : undefined;
  } catch {
    return undefined;
  }
}

/** The kept list, or undefined when the game's meshes haven't been read yet. */
export const keptGameMeshes = (): string[] | undefined => readList()?.meshes;

/** Every game mesh that can go on the Desk, sorted: the kept list, read again when the game's files changed or `rebuild`. */
export async function gameMeshes(call: BridgeCall, opts: { rebuild?: boolean; log?: (line: string) => void } = {}): Promise<string[]> {
  const info = (await call("bridge.info", {}).catch(() => ({}))) as { archives?: number; files?: number };
  const kept = opts.rebuild ? undefined : readList();
  if (kept && (info.files === undefined || (kept.files === info.files && kept.archives === info.archives))) return kept.meshes;
  const names = new Map<string, string>();
  for (let offset = 0; ; ) {
    const r = (await call("archive.list", { extension: ".mesh", offset, limit: Page })) as { total: number; items: { name: string }[] };
    for (const { name } of r.items) if (/\.mesh$/i.test(name) && !NotAProp.test(name)) names.set(name.toLowerCase(), name);
    offset += r.items.length;
    if (!r.items.length || offset >= r.total) break;
    opts.log?.(`reading them, ${Math.round((offset / r.total) * 100)}%`);
  }
  const meshes = [...names.keys()].sort().map((k) => names.get(k)!);
  if (meshes.length) {
    const file = gameMeshesFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const list: MeshList = { version: ListVersion, archives: info.archives, files: info.files, meshes };
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(list));
    fs.renameSync(`${file}.tmp`, file);
  }
  return meshes;
}

export type MeshNode = { kind: "folder"; path: string; name: string; meshes: number } | { kind: "mesh"; path: string; name: string };

interface Folder {
  path: string;
  folders: Map<string, Folder>;
  meshes: string[];
  count: number;
}

/** The meshes by folder, each folder with how many are under it; a run of folders with one folder each is one row. */
export class MeshTree {
  private readonly root: Folder = { path: "", folders: new Map(), meshes: [], count: 0 };
  private readonly byPath = new Map<string, Folder>([["", this.root]]);

  constructor(meshes: readonly string[]) {
    for (const mesh of meshes) {
      const parts = mesh.split("\\");
      let at = this.root;
      at.count++;
      for (const part of parts.slice(0, -1)) {
        let next = at.folders.get(part.toLowerCase());
        if (!next) {
          next = { path: at.path ? `${at.path}\\${part}` : part, folders: new Map(), meshes: [], count: 0 };
          at.folders.set(part.toLowerCase(), next);
          this.byPath.set(next.path.toLowerCase(), next);
        }
        next.count++;
        at = next;
      }
      at.meshes.push(mesh);
    }
  }

  get count(): number {
    return this.root.count;
  }

  children(folder = ""): MeshNode[] {
    const here = this.byPath.get(folder.toLowerCase());
    if (!here) return [];
    const folders = [...here.folders.values()]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((f): MeshNode => {
        let at = f;
        while (!at.meshes.length && at.folders.size === 1) at = [...at.folders.values()][0];
        return { kind: "folder", path: at.path, name: here.path ? at.path.slice(here.path.length + 1) : at.path, meshes: at.count };
      });
    const meshes = [...here.meshes].sort((a, b) => a.localeCompare(b)).map((m): MeshNode => ({ kind: "mesh", path: m, name: path.win32.basename(m) }));
    return [...folders, ...meshes];
  }
}

/** Letters a Game Assets search needs: shorter ones match too much of the game (REDcode's SearchMin). */
export const SearchMinLetters = 3;

/**
 * A Game Assets search's words, as REDcode's (its assetHits.ts `searchWords`): loose words that must all be in a path,
 * in any order, any case, a part of a name too ("osp" finds osprey). Undefined for nothing typed; `tooShort` under
 * SearchMinLetters letters.
 */
export function searchWords(query: string): { query: string; words: string[]; tooShort: boolean; test(path: string): boolean } | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/\//g, "\\");
  const words = query.trim().split(/\s+/).filter(Boolean).map(norm);
  if (!words.length) return undefined;
  return {
    query: query.trim(),
    words,
    tooShort: words.join("").length < SearchMinLetters,
    test: (p) => {
      const n = norm(p);
      return words.every((w) => n.includes(w));
    },
  };
}

/** The meshes a filter keeps (REDcode's Game Assets filter: words that must all be in the path, or * and ?). */
export function filterMeshes(meshes: readonly string[], pattern: string): { filter: TreeFilter; meshes: string[] } | undefined {
  const filter = compileFilter(pattern);
  return filter && { filter, meshes: meshes.filter((m) => filter.test(m)) };
}
