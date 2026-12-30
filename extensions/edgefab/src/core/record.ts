// An item's asset.json, read the way the EDGE tools share it (EDGEbuilder's docs/library.md, draft 7): `from` is the
// game path of the game file an item was made from, a plain string, and nothing for the rest. Where EDGEfab's own
// items started (a file, a picture, Tripo's task, a game mesh or car) is in `madeFrom`.
//
// Until 2026-12-30 EDGEfab wrote that under `from`, as an object. An older item reads as a new one here, and its file
// is put right the next time anything is written to it.
import * as fs from "node:fs";
import * as path from "node:path";

type Shared = { from?: unknown; madeFrom?: unknown };

/** The shared `from` for where an item started: the game mesh's or the car's game path. */
export function gamePathOf(madeFrom: unknown): string | undefined {
  const game = (madeFrom as { game?: { mesh?: unknown; ent?: unknown } } | undefined)?.game;
  const p = game?.mesh ?? game?.ent;
  return typeof p === "string" && p ? p : undefined;
}

/** `from` and `madeFrom` for a record being written. */
export function originOf<T>(madeFrom: T): { from?: string; madeFrom: T } {
  const from = gamePathOf(madeFrom);
  return { ...(from ? { from } : {}), madeFrom };
}

/** A record as it is written now, from one written before. */
export function upgradeRecord<T>(record: T): T {
  const { from, madeFrom, ...rest } = record as Shared & Record<string, unknown>;
  if (!from || typeof from !== "object") return record;
  return { ...rest, ...originOf(madeFrom ?? from) } as T;
}

/** An item's asset.json; throws as readFileSync and JSON.parse do. */
export const readRecord = <T>(folder: string): T => upgradeRecord(JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8")) as T);
