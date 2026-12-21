// The Character Designer's commands, registered from extension.ts with one call (plan.md, "The Character Designer in
// the order": CD's code in its own files, small hunks in shared ones).

import * as vscode from "vscode";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import {
  addCharacterToLibrary, addCharacterToProject, genderWord, libraryFolders, libraryRoot, newCharacter, readCharacter, CharacterGenders,
  type CharacterGender, type ProjectFolders,
} from "../core";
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
  /** The open REDcode project, or one the modder picks (extension.ts's pickProject). */
  pickProject(): Promise<ProjectFolders | undefined>;
}

const say = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
    // CDd: the design into a project as an NPC of its own (its .app, .ent, name and TweakXL record).
    vscode.commands.registerCommand("edgefab.addCharacterToProject", async (item: unknown) => {
      const folder = typeof item === "string" ? item : deps.folderOf(item);
      if (!folder) return;
      const project = await deps.pickProject();
      if (!project) return;
      try {
        const who = readCharacter(folder);
        const r = await deps.withBridge(`EDGEfab: ${who.title} into ${project.name}`, (call, step) => addCharacterToProject({ folder, project, call, version: __VERSION__, log: step }));
        deps.log(`${who.title} into ${project.name}: ${r.names.record}, ${r.files.length} files`);
        for (const n of r.notes) deps.log(`  ${n}`);
        const pick = await vscode.window.showInformationMessage(
          `EDGEfab: ${who.title} is an NPC in ${project.name}: ${r.names.record}, ${r.parts.length} parts, its face baked (${r.face.baked.length} parts).${r.notes.length ? ` ${r.notes.join(" ")}` : ""} Pack the project to put it in the game.`,
          "Reveal Files",
        );
        if (pick) void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(path.join(project.dir, r.files[0])));
      } catch (e) {
        deps.log(`Add to Project: ${say(e)}`);
        void vscode.window.showErrorMessage(`EDGEfab: ${say(e)}`);
      }
    }),
    vscode.commands.registerCommand("edgefab.addCharacterToLibrary", async (item: unknown) => {
      const folder = typeof item === "string" ? item : deps.folderOf(item);
      if (!folder) return;
      const root = libraryRoot();
      if (!root) {
        const go = await vscode.window.showInformationMessage("EDGEfab: no EDGE Library is set up yet.", "Set Up the Library");
        if (go) void vscode.commands.executeCommand("edgefab.library.setRoot");
        return;
      }
      try {
        const who = readCharacter(folder);
        const there = (who.asset as { library?: { path: string } }).library;
        let rel: string | undefined;
        if (!there) {
          const picked = await vscode.window.showQuickPick(
            [{ label: "The Library's top folder", rel: "" }, ...libraryFolders(root).map((f) => ({ label: f, rel: f }))],
            { title: `EDGEfab: put ${who.title} in which Library folder?`, ignoreFocusOut: true },
          );
          if (!picked) return;
          rel = picked.rel;
        }
        const r = addCharacterToLibrary({ folder, root, rel, tool: `EDGEfab ${__VERSION__}` });
        deps.log(`${who.title} in the Library: ${r.rel}, version ${r.version}`);
        deps.refreshDesk();
        void vscode.window.showInformationMessage(`EDGEfab: ${who.title} is in the Library${r.updated ? `, updated to version ${r.version}` : ""}: ${r.rel}`);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEfab: ${say(e)}`);
      }
    }),
  );
}
