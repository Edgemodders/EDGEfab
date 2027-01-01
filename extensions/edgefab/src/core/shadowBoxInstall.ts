// Installing the Shadow Box (docs/shadow-box.md): the REDnode package from packages/shadow-box/app, built into EDGEfab,
// with its room's archive made here through REDbridge, into the game's REDnode apps folder. Offered when the box is first
// needed (the owner, 2027-01-01), never done unasked. One that something else put there (EDGEdeck, by hand) is left alone:
// its files may be links into a mod manager's library.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { makeBoxArchive } from "./shadowBoxAssets";

/** The app's files by name, put in by the build (tools/build/plugins.mjs, shadowBoxApp). */
declare const __SHADOW_BOX_APP__: Record<string, string>;

export class BoxInstallError extends Error {}

/** The box can't be put in a game whose folder isn't known. */
export const NoGameFolder = "The Shadow Box goes in your game's folder, and EDGEfab doesn't know where that is. Set Game Path in REDcode's settings (redcode.gamePath), then try again.";

const Manifest = "rednode-app.json";
/** Beside the app: EDGEfab put it there, so EDGEfab may bring it up to date. */
const Mark = "edgefab-install.json";

export interface BoxPlace {
  /** noGame: no game folder known. noRednode: REDnode isn't in the game. missing: the box isn't. here: it is. */
  state: "noGame" | "noRednode" | "missing" | "here";
  /** Where it is, or goes. */
  dir?: string;
  /** The one in the game, when it is there. */
  version?: string;
  /** EDGEfab's own install, with an older version than this EDGEfab brings. */
  older?: boolean;
  /** What this EDGEfab brings. */
  brings: string;
}

const numbers = (v: string) => v.split(/[.+-]/).map((x) => Number.parseInt(x, 10) || 0);
const isOlder = (a: string, b: string) => {
  const x = numbers(a), y = numbers(b), i = [0, 1, 2].find((n) => (x[n] ?? 0) !== (y[n] ?? 0));
  return i !== undefined && (x[i] ?? 0) < (y[i] ?? 0);
};

/** Whether the box is in this game folder. Only reads. */
export function shadowBoxPlace(game: string | undefined): BoxPlace {
  const brings = (JSON.parse(__SHADOW_BOX_APP__[Manifest]) as { version: string }).version;
  if (!game) return { state: "noGame", brings };
  const apps = path.join(game, "red4ext", "plugins", "REDnode", "apps");
  if (!fs.existsSync(apps)) return { state: "noRednode", brings };
  const dir = path.join(apps, "shadow-box");
  if (!fs.existsSync(dir)) return { state: "missing", dir, brings };
  let version = "0.0.0";
  try {
    version = (JSON.parse(fs.readFileSync(path.join(dir, Manifest), "utf8")) as { version?: string }).version ?? version;
  } catch {
    // no manifest, or a broken one: an install that was cut short
  }
  return { state: "here", dir, version, older: fs.existsSync(path.join(dir, Mark)) && isOlder(version, brings), brings };
}

/** Puts the box into the game, or brings EDGEfab's own install up to date. Takes seconds; the game may be running. */
export async function installShadowBox(req: { game: string | undefined; call: BridgeCall; log?: (line: string) => void }): Promise<{ dir: string; version: string; updated: boolean }> {
  const log = req.log ?? (() => undefined), at = shadowBoxPlace(req.game);
  if (at.state === "noGame") throw new BoxInstallError(NoGameFolder);
  if (at.state === "noRednode") throw new BoxInstallError("REDnode isn't in the game, and the Shadow Box runs on it. Install REDnode first.");
  const dir = at.dir!;
  if (at.state === "here" && !at.older) throw new BoxInstallError(`The Shadow Box ${at.version} is in the game already (${dir}).`);
  // All of it made first, so a failure leaves nothing half done in the game.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-shadow-box-"));
  try {
    log("Making the Shadow Box's room");
    const made = path.join(work, "app");
    for (const line of await makeBoxArchive({ work, appDir: made, call: req.call })) log(line);
    for (const [name, text] of Object.entries(__SHADOW_BOX_APP__)) fs.writeFileSync(path.join(made, name), text);
    fs.writeFileSync(path.join(made, Mark), JSON.stringify({ by: "EDGEfab", version: at.brings, made: new Date().toISOString() }, null, 2));
    log("Putting it in the game");
    fs.mkdirSync(dir, { recursive: true });
    // EDGEfab's mark first, so an install cut short can be finished; the manifest last: REDnode watches the folder and
    // starts the package by it, with every file in place.
    const order = (f: string) => (f === Mark ? 0 : f === Manifest ? 2 : 1);
    for (const f of fs.readdirSync(made).sort((a, b) => order(a) - order(b))) fs.copyFileSync(path.join(made, f), path.join(dir, f));
    return { dir, version: at.brings, updated: at.state === "here" };
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "EPERM" || code === "EACCES" || code === "EBUSY") throw new BoxInstallError(`Windows didn't let EDGEfab write to ${dir} (${code}). ${code === "EBUSY" ? "Close the game and try again." : "Is the game in a protected folder?"}`);
    throw e;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
