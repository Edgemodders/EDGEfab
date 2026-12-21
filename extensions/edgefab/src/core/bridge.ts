// REDbridge for EDGEfab: one call function, from whichever bridge is there (docs/tools-together.md, rule 4).
// In VS Code it is REDcode's (REDcodeApi.bridge()); the MCP server starts its own when it needs one, found
// as EDGEmat finds it (edgemat.* or redcode.* settings, PATH).

import * as fs from "node:fs";
import * as path from "node:path";
import { BridgeClient, isGameFolder, resolveBridge, resolveGame, vscodeUserSettings, type BridgeCall, type SettingsReader } from "@edgemodders/edgemat-core";

/**
 * The call function of a running BridgeClient (REDcode's or EDGEmat's copy). Its wrappers differ between
 * copies (EDGEmat's import has no template yet), so EDGEfab calls REDbridge's methods by name.
 */
export function callOf(client: unknown): BridgeCall {
  const c = client as { call?: (method: string, params?: Record<string, unknown>) => Promise<unknown> };
  if (typeof c?.call !== "function") throw new Error("That REDbridge client can't take calls by name.");
  return (method, params) => c.call!.call(client, method, params);
}

/** The game's folder, as REDbridge would be started for it; undefined when none is found. Doesn't search the drives. */
export async function gameFolder(): Promise<string | undefined> {
  try {
    const game = await resolveGame(vscodeUserSettings(), {}, false);
    return game && isGameFolder(game.path) ? game.path : undefined;
  } catch {
    return undefined;
  }
}

/**
 * REDbridge's executable's name on this system: REDbridge.exe on Windows, REDbridge on Linux (REDbridge's
 * linux-x64 zip holds it at its root; EDGEfab #14).
 */
export const BridgeExe = process.platform === "win32" ? "REDbridge.exe" : "REDbridge";

/**
 * REDbridge for tools outside VS Code: EDGEFAB_REDBRIDGE first (EDGEchat's plugin sets it, and the MCP server's key
 * store reads it too), then EDGEmat's and REDcode's settings, then PATH. A folder means REDbridge's executable in it.
 */
function bridgeChoice(settings: SettingsReader): { exe: string; dotnetRoot?: string } | undefined {
  const named = process.env.EDGEFAB_REDBRIDGE?.trim();
  if (named) {
    const exe = fs.existsSync(named) && fs.statSync(named).isDirectory() ? path.join(named, BridgeExe) : named;
    if (!fs.existsSync(exe)) throw new Error(`EDGEFAB_REDBRIDGE names ${named}, and there is no ${BridgeExe} there.`);
    return { exe, dotnetRoot: settings("edgemat.dotnetRoot")?.trim() || settings("redcode.dotnetRoot")?.trim() || undefined };
  }
  return resolveBridge(settings);
}

/** Starts a REDbridge with the game loaded, for tools outside VS Code. */
export async function startBridge(log: (line: string) => void = () => undefined): Promise<{ client: BridgeClient; call: BridgeCall }> {
  const settings = vscodeUserSettings();
  const game = await resolveGame(settings, {}, true);
  if (!game || !isGameFolder(game.path)) throw new Error("No Cyberpunk 2077 folder found. Set redcode.gamePath in VS Code.");
  const choice = bridgeChoice(settings);
  if (!choice) throw new Error(`${BridgeExe} not found. Set redcode.bridgePath in VS Code (or EDGEFAB_REDBRIDGE), or put REDbridge on PATH.`);
  log(`starting ${choice.exe} for ${game.path}`);
  const client = new BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
  client.on("log", (line: string) => log(`bridge | ${line}`));
  client.start();
  const info = await client.info();
  if (!info.gameLoaded) await client.load(game.path);
  return { client, call: callOf(client) };
}
