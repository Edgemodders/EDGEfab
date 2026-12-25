// A character into the EDGE Library (docs/library.md): <name>.character.asset, the Desk item's asset.json and
// character.json as they are, by the Library's shared rules. The kind `character` is asked of EDGEbuilder's shared rules
// (as `weathering` came through EDGEbuilder #13) before characters are released into the Library.

import * as fs from "node:fs";
import * as path from "node:path";
import { assetById, safeFolder, LibraryError } from "../library";
import { readCharacter, CharacterSuffix } from "./character";

export interface CharacterLibraryResult {
  folder: string;
  /** Under the root, with `/`. */
  rel: string;
  version: number;
  /** The same character was there already (by its id): updated in place. */
  updated: boolean;
}

const writeJson = (file: string, value: unknown) => {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2));
  fs.renameSync(`${file}.tmp`, file);
};

/** Puts a Desk character in the Library, in `rel` (a folder under the root), or updates it where it is. */
export function addCharacterToLibrary(req: { folder: string; root: string; rel?: string; tool: string }): CharacterLibraryResult {
  const item = readCharacter(req.folder);
  if (!fs.existsSync(req.root)) throw new LibraryError(`The Library's folder ${req.root} isn't there.`);
  const known = assetById(req.root, item.asset.id);
  let dest = known?.kind === "character" ? known.folder : undefined;
  if (!dest) {
    const dir = path.join(req.root, ...safeFolder(req.rel ?? "").split("/").filter(Boolean));
    for (let n = 1; ; n++) {
      const candidate = path.join(dir, `${n === 1 ? item.name : `${item.name}_${n}`}${CharacterSuffix}`);
      if (!fs.existsSync(candidate)) {
        dest = candidate;
        break;
      }
    }
  }
  const version = (known?.version ?? 0) + 1;
  fs.mkdirSync(dest, { recursive: true });
  const date = new Date().toISOString();
  // The Library's line goes in the Desk item's history too, so the next version keeps every earlier one; the Desk's
  // note of where it went (`library`) stays out of the Library's copy.
  const history = [...item.asset.history, { tool: req.tool, did: known ? `Updated in the Library, version ${version}` : "Added to the Library", date }];
  const { library: _deskNote, ...asset } = item.asset as typeof item.asset & { library?: unknown };
  writeJson(path.join(dest, "asset.json"), { ...asset, version, history });
  writeJson(path.join(dest, "character.json"), item.record);
  const rel = path.relative(req.root, dest).split(path.sep).join("/");
  // The Desk item knows where it went, so Add to Library again updates that one.
  writeJson(path.join(req.folder, "asset.json"), { ...asset, history, library: { path: rel, version } });
  return { folder: dest, rel, version, updated: !!known };
}
