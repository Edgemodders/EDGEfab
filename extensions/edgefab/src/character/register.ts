// The Character Designer's commands, registered from extension.ts with one call (plan.md, "The Character Designer in
// the order": CD's code in its own files, small hunks in shared ones).

import * as vscode from "vscode";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { genderWord, newCharacter, CharacterGenders, type CharacterGender } from "../core";
import { openCharacter, restoreCharacter, type CharacterTabHooks } from "./characterTab";

declare const __VERSION__: string;

export interface CharacterDeps {
  /** The Desk changed. */
  refreshDesk(): void;
  log(line: string): void;
  /** A Desk row's folder, when the row is a character (deskView's entryOf). */
  folderOf(item: unknown): string | undefined;
  /** REDbridge for a read of the game's files, with a progress note (extension.ts's withBridge). */
  withBridge<T>(title: string, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>): Promise<T>;
  /** REDcode's running REDbridge, for small reads with no progress note (icons); undefined without one. */
  quietBridge(): Promise<BridgeCall | undefined>;
}

export function registerCharacter(context: vscode.ExtensionContext, deps: CharacterDeps): void {
  const hooks: CharacterTabHooks = {
    changed: deps.refreshDesk,
    log: deps.log,
    withBridge: deps.withBridge,
    quietBridge: deps.quietBridge,
    icon: vscode.Uri.joinPath(context.extensionUri, "images", "icon.png"),
  };
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer("edgefab.character", {
      deserializeWebviewPanel: async (panel, state) => restoreCharacter(panel, state, hooks),
    }),
    vscode.commands.registerCommand("edgefab.newCharacter", async () => {
      const name = (await vscode.window.showInputBox({
        title: "EDGEfab: New Character",
        prompt: "Its name, such as Night market fixer. It stands on your Desk as the game's plain doll, to design from.",
        ignoreFocusOut: true,
        validateInput: (v) => (v.trim() ? null : "A name, please."),
      }))?.trim();
      if (!name) return;
      const picked = await vscode.window.showQuickPick(
        CharacterGenders.map((g) => ({ label: genderWord(g), description: g === "female" ? "the game's base female body" : "the game's base male body", gender: g as CharacterGender })),
        { title: `EDGEfab: ${name}'s body`, placeHolder: "Female or male? One click switches it later, in the Character tab.", ignoreFocusOut: true },
      );
      if (!picked) return;
      try {
        const item = newCharacter({ name, gender: picked.gender, version: __VERSION__ });
        deps.log(`New character ${item.title} (${picked.gender}): ${item.folder}`);
        deps.refreshDesk();
        openCharacter(item.folder, hooks);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEfab: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("edgefab.openCharacter", (item: unknown) => {
      const folder = typeof item === "string" ? item : deps.folderOf(item);
      if (folder) openCharacter(folder, hooks);
    }),
  );
}
