// Edit on a part's row (GM7): the part's game material open in EDGEmat's setup editor, in the pane beside the prop's
// 3D view. Edits show on the model as they are made (EDGEmat's API draws the ones not saved yet), a save is taken back
// to the Desk, and closing the tab without one puts the model back. Which part a tab belongs to is read from its file
// (core editPart.ts), so a tab VS Code restores with the window works on.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { editDirOf, editingDir, editMeshFile, editSetupFile, openedPartEdit, openPartEdit, readPartEdit, takePartEdit, withItemDrawing, type TakenEdit } from "./core";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import type { LiveApi } from "./matchLive";

const SetupEditor = "edgemat.setup";

/** What this uses of EDGEmat's API (version 1). */
interface EdgematDraws {
  renderMaterials(req: { mesh: string; materials: string[] }): Promise<Record<string, unknown>>;
  onDidChangeMaterials(listener: (e: { mesh?: string }) => void): vscode.Disposable;
}

export interface PartEditHooks {
  edgemat(): Promise<unknown>;
  live(): LiveApi | undefined;
  /** The prop's own model, which its 3D view shows. */
  viewOf(item: string): string | undefined;
  withBridge<T>(title: string, quiet: boolean, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>): Promise<T>;
  /** Whether the prop's materials are being matched, so a save waits. */
  busy(item: string): boolean;
  /** Before the prop's drawn view is written over. */
  release(item: string): Promise<void>;
  /** The Desk and the open 3D view brought to what the part wears now. */
  changed(item: string, taken?: TakenEdit): Promise<void>;
  log(line: string): void;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PartEdits implements vscode.Disposable {
  /** By editing folder: the watch on its setup's file. */
  private readonly watched = new Map<string, vscode.Disposable>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Parts whose model shows edits not saved yet. */
  private readonly shown = new Set<string>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private taking: Promise<void> = Promise.resolve();
  private listening = false;
  private api?: EdgematDraws;
  private drawing = false;
  private drawAgain = false;

  constructor(private readonly hooks: PartEditHooks) {
    this.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs((e) => {
      this.follow();
      // EDGEmat says a layer changed before VS Code marks its tab: the first change after a save is drawn from here.
      if (e.changed.some((t) => t.isDirty && this.tabs().some((o) => o.tab === t && !this.shown.has(o.dir)))) void this.draw();
    }));
    this.follow();
  }
  dispose(): void {
    for (const d of [...this.subscriptions, ...this.watched.values()]) d.dispose();
    for (const t of this.timers.values()) clearTimeout(t);
  }

  private tabs(): { tab: vscode.Tab; dir: string; column: vscode.ViewColumn }[] {
    return vscode.window.tabGroups.all.flatMap((g) => g.tabs.flatMap((tab) => {
      const dir = tab.input instanceof vscode.TabInputCustom && tab.input.viewType === SetupEditor && tab.input.uri.scheme === "file" ? editDirOf(tab.input.uri.fsPath) : undefined;
      return dir ? [{ tab, dir, column: g.viewColumn }] : [];
    }));
  }
  /** The parts of a prop open in EDGEmat. */
  openParts(item: string): string[] {
    const same = (a: string) => path.resolve(a).toLowerCase() === path.resolve(item).toLowerCase();
    return [...new Set(this.tabs().flatMap(({ dir }) => { const e = readPartEdit(dir); return e && same(e.item) ? [e.part] : []; }))];
  }

  /** The materials of a prop with edits its open 3D view already shows and no save has. */
  unsaved(item: string): Set<string> {
    const same = (a: string) => path.resolve(a).toLowerCase() === path.resolve(item).toLowerCase();
    return new Set(this.tabs().flatMap(({ dir, tab }) => {
      const e = tab.isDirty && this.shown.has(dir) ? readPartEdit(dir) : undefined;
      return e && same(e.item) ? [e.material] : [];
    }));
  }

  /** Opens a part's material, or brings its tab forward when it is open and still what the part wears. */
  async open(item: string, part: string): Promise<void> {
    const held = openedPartEdit(item, part);
    const there = held && this.tabs().find((t) => t.dir === held);
    let dir = held;
    if (!there) {
      // A tab on what the part wore before: closed first, VS Code asking about edits not saved.
      for (const t of this.tabs()) {
        const e = readPartEdit(t.dir);
        if (e && e.part === part && path.resolve(e.item).toLowerCase() === path.resolve(item).toLowerCase() && !(await vscode.window.tabGroups.close(t.tab))) return;
      }
      await this.taking;
      dir = (await this.hooks.withBridge(`EDGEfab: opening ${part} in EDGEmat`, false, (call, step) => openPartEdit({ item, part, call, log: step }))).dir;
    }
    const edit = readPartEdit(dir!)!;
    // In the 3D view's own pane (a tab restored with the window, or moved there) it would cover the model.
    const covers = there && vscode.window.tabGroups.activeTabGroup.viewColumn === there.column && !there.tab.isActive;
    await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(editSetupFile(dir!, edit)), SetupEditor, { viewColumn: there ? there.column : vscode.ViewColumn.Beside, preview: false });
    if (covers) await vscode.commands.executeCommand("workbench.action.moveEditorToRightGroup");
  }

  /** Watches the setups with a tab in this window, and finishes with those closed. */
  private follow(): void {
    const open = new Map(this.tabs().map((t) => [t.dir, t]));
    for (const dir of open.keys()) {
      if (this.watched.has(dir)) continue;
      const edit = readPartEdit(dir);
      if (!edit) continue;
      const file = editSetupFile(dir, edit);
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)));
      const saved = () => {
        clearTimeout(this.timers.get(dir));
        // EDGEmat writes it through REDbridge: read once it has settled.
        this.timers.set(dir, setTimeout(() => this.take(dir), 300));
      };
      w.onDidChange(saved);
      w.onDidCreate(saved);
      this.watched.set(dir, w);
      void this.listen();
    }
    for (const [dir, w] of this.watched) {
      if (open.has(dir)) continue;
      w.dispose();
      this.watched.delete(dir);
      clearTimeout(this.timers.get(dir));
      // Saved on the way out, perhaps: taken once more (nothing when it is as it was), then the folder goes.
      const edit = readPartEdit(dir);
      this.take(dir);
      this.taking = this.taking.then(async () => {
        if (this.shown.delete(dir) && edit) await this.hooks.changed(edit.item).catch(() => undefined);
        await wait(1000);
        if (!this.tabs().some((t) => t.dir === dir)) fs.rmSync(dir, { recursive: true, force: true });
      }).catch((e) => this.hooks.log(`Tidying ${dir}: ${message(e)}`));
    }
  }

  /** A save, taken back to the Desk; one after another. */
  private take(dir: string): void {
    this.taking = this.taking.then(async () => {
      const edit = readPartEdit(dir);
      if (!edit) return;
      while (this.hooks.busy(edit.item)) await wait(500);
      try {
        const taken = await this.hooks.withBridge(`EDGEfab: ${edit.part}'s edits`, true, (call, step) =>
          takePartEdit({ dir, call, beforeView: () => this.hooks.release(edit.item), log: step }));
        if (!taken.changed) return;
        // Changed again since the save, the model goes on showing that.
        if (!this.tabs().some((t) => t.dir === dir && t.tab.isDirty)) this.shown.delete(dir);
        this.hooks.log(`${taken.part} wears ${taken.plain}`);
        for (const n of taken.notes) this.hooks.log(`  Note: ${n}`);
        await this.hooks.changed(taken.item, taken);
        // Changed again while the save was being taken: what was saved has just been put over it.
        if (this.tabs().some((t) => t.dir === dir && t.tab.isDirty)) void this.draw();
        vscode.window.setStatusBarMessage(`$(check) EDGEfab: ${taken.part} wears your edits`, 4000);
      } catch (e) {
        this.hooks.log(`${edit.part}'s edits weren't taken: ${message(e)}`);
        void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
      }
    });
  }

  private async listen(): Promise<void> {
    if (this.listening) return;
    this.listening = true;
    const api = (await this.hooks.edgemat().catch(() => undefined)) as Partial<EdgematDraws> | undefined;
    if (typeof api?.onDidChangeMaterials !== "function" || typeof api.renderMaterials !== "function") {
      this.listening = false;
      return;
    }
    this.api = api as EdgematDraws;
    this.subscriptions.push(this.api.onDidChangeMaterials(() => void this.draw()));
  }

  /** The edits not saved yet, put on the model in its open 3D view. The latest wins: a drag asks many times. */
  private async draw(): Promise<void> {
    const api = this.api;
    if (!api) return;
    if (this.drawing) {
      this.drawAgain = true;
      return;
    }
    this.drawing = true;
    try {
      do {
        this.drawAgain = false;
        for (const { dir, tab } of this.tabs()) {
          // Undone to what is saved, it is drawn once more.
          if (!tab.isDirty && !this.shown.has(dir)) continue;
          const live = this.hooks.live(), edit = readPartEdit(dir);
          const view = edit && this.hooks.viewOf(edit.item);
          if (!live || !edit || !view || this.hooks.busy(edit.item)) continue;
          const drawn = (await api.renderMaterials({ mesh: editMeshFile(dir, edit), materials: [edit.material] }))[edit.material];
          if (!drawn || !this.tabs().some((t) => t.dir === dir)) continue;
          if (tab.isDirty) this.shown.add(dir);
          else this.shown.delete(dir);
          await live.setModelMaterials(view, { [edit.material]: withItemDrawing(edit.item, edit.material, drawn as Parameters<typeof withItemDrawing>[2]) }).catch(() => undefined); // not open in 3D
        }
      } while (this.drawAgain);
    } catch (e) {
      this.hooks.log(`The model couldn't follow the edits: ${message(e)}`);
    } finally {
      this.drawing = false;
    }
  }
}

/** Editing folders left by a window that ended without closing them, a week old: gone. */
export function tidyEditing(open: (dir: string) => boolean): void {
  try {
    for (const d of fs.readdirSync(editingDir())) {
      const dir = path.join(editingDir(), d);
      if (!open(dir) && Date.now() - fs.statSync(dir).mtimeMs > 7 * 24 * 3600 * 1000) fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // none yet, or one held open
  }
}
