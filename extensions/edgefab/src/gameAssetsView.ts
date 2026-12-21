// The Game Assets view: the game's meshes by folder, so a game asset goes onto the Desk without a trip to REDcode
// (the owner, 2026-12-15). As REDcode's view (folders, the same filter) and EDGEwave's (its own kind of file only).
// A click shows the mesh in REDcode, the + puts it on the Desk. The list is core/gameAssets.ts's, read once.

import * as vscode from "vscode";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { filterMeshes, gameMeshes, keptGameMeshes, MeshTree, type MeshNode } from "./core";
import { OpenRows } from "./viewQuery";

type Note = { kind: "note"; text: string; tip?: string };
export type GameAssetNode = MeshNode | Note;

/** A Game Assets row's mesh, for the commands the row carries. */
export const gameMeshOf = (item: unknown): string | undefined =>
  item && typeof item === "object" && (item as GameAssetNode).kind === "mesh" ? (item as { path: string }).path : undefined;

/** Up to this many matches, the filtered folders open by themselves, as in REDcode. */
const ExpandUpTo = 300;

type WithBridge = <T>(title: string, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>) => Promise<T>;

export class GameAssetsView implements vscode.TreeDataProvider<GameAssetNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private reading: Promise<string[]> | undefined;
  private whole: MeshTree | undefined;
  private filtered: { pattern: string; tree: MeshTree } | undefined;
  private tree: vscode.TreeView<GameAssetNode> | undefined;
  /** A folder's open state, kept across a filter (VS Code forgets it once the filter has hidden the folder). */
  private readonly open = new OpenRows<GameAssetNode>((r) => (r.kind === "folder" ? r.path.toLowerCase() : undefined), () => !!this.filtered);

  constructor(
    private readonly withBridge: WithBridge,
    /** REDcode's REDbridge, when it has one. */
    private readonly redcodeCall: () => Promise<BridgeCall | undefined>,
    private readonly log: (line: string) => void,
  ) {}

  register(): vscode.Disposable {
    this.tree = vscode.window.createTreeView("edgefab.gameAssets", { treeDataProvider: this, showCollapseAll: true });
    return vscode.Disposable.from(this.tree, this.changed, ...this.open.watch(this.tree));
  }

  /**
   * The game's meshes: the kept list at once, with no REDbridge, checked against the game once REDcode's is up; read
   * on the view's first look when there is none. A failed read is tried again at the next.
   */
  private meshes(rebuild = false): Promise<string[]> {
    if (rebuild) this.reading = undefined;
    if (!this.reading && !rebuild) {
      const kept = keptGameMeshes();
      if (kept) {
        this.reading = Promise.resolve(kept);
        void this.checkKept(kept);
      }
    }
    this.reading ??= this.withBridge("EDGEfab: the game's meshes", (call, step) => gameMeshes(call, { rebuild, log: step })).catch((e) => {
      this.reading = undefined;
      throw e;
    });
    return this.reading;
  }

  /** Reads the list again when the game's files changed since it was kept, such as after a game update. */
  private async checkKept(kept: string[]): Promise<void> {
    try {
      const call = await this.redcodeCall();
      if (!call) return;
      const now = await gameMeshes(call, { log: this.log });
      if (now.length === kept.length && now.every((m, i) => m === kept[i])) return;
      this.reading = Promise.resolve(now);
      this.whole = undefined;
      await this.setFilter(this.filtered?.pattern);
    } catch (e) {
      this.log(`Game Assets: the kept list couldn't be checked: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async refresh(): Promise<void> {
    this.whole = undefined;
    this.meshes(true).catch(() => undefined);
    await this.setFilter(this.filtered?.pattern);
  }

  async askFilter(): Promise<void> {
    const pattern = await vscode.window.showInputBox({
      title: "EDGEfab: Filter the Game Assets",
      prompt: "Words that must all be in the path (cargo crate), or a pattern with * and ? (ep1\\*crate*.mesh)",
      value: this.filtered?.pattern ?? "",
    });
    if (pattern !== undefined) await this.setFilter(pattern);
  }

  async setFilter(pattern?: string): Promise<void> {
    try {
      const r = pattern?.trim() ? filterMeshes(await this.meshes(), pattern) : undefined;
      this.filtered = r && { pattern: r.filter.pattern, tree: new MeshTree(r.meshes) };
      // The mark beside the title and on a line above the rows, as every view's (viewQuery.ts).
      if (this.tree) {
        // The whole list is read only with a filter on: clearing it must clear the mark even when a read fails.
        const text = r ? `Filter: ${r.filter.pattern} (${r.meshes.length.toLocaleString("en-US")} of ${(await this.meshes()).length.toLocaleString("en-US")})` : undefined;
        this.tree.description = text;
        this.tree.message = text;
      }
    } catch (e) {
      this.log(`Game Assets: ${e instanceof Error ? e.message : String(e)}`);
    }
    await vscode.commands.executeCommand("setContext", "edgefab.gameAssetsFiltered", !!this.filtered);
    this.changed.fire();
  }

  async getChildren(node?: GameAssetNode): Promise<GameAssetNode[]> {
    if (node && node.kind !== "folder") return [];
    try {
      const tree = this.filtered?.tree ?? (this.whole ??= new MeshTree(await this.meshes()));
      const rows = tree.children(node?.path);
      return rows.length || node ? rows : [{ kind: "note", text: this.filtered ? "Nothing passes the filter" : "The game's files hold no mesh", tip: this.filtered ? `Nothing passes the filter "${this.filtered.pattern}": try fewer words, or Clear the Filter.` : undefined }];
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      this.log(`Game Assets: ${why}`);
      return [{ kind: "note", text: `Can't read the game's files: ${why}` }];
    }
  }

  getTreeItem(node: GameAssetNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "note") {
      const t = new vscode.TreeItem(node.text, C.None);
      t.iconPath = new vscode.ThemeIcon("info");
      t.tooltip = node.tip;
      return t;
    }
    const f = this.filtered;
    if (node.kind === "folder") {
      const t = new vscode.TreeItem(node.name, f ? (f.tree.count <= ExpandUpTo ? C.Expanded : C.Collapsed) : this.open.state(node, C.Collapsed));
      // Filtered and plain folders differ in their children, so their ids must too.
      t.id = `${f ? `f:${f.pattern}:` : ""}${node.path.toLowerCase()}`;
      t.description = node.meshes.toLocaleString("en-US");
      t.tooltip = `${node.path}\n${node.meshes.toLocaleString("en-US")} mesh${node.meshes === 1 ? "" : "es"}`;
      t.iconPath = new vscode.ThemeIcon("folder");
      t.contextValue = "gamefolder";
      return t;
    }
    const t = new vscode.TreeItem(node.name, C.None);
    t.id = `${f ? `f:${f.pattern}:` : ""}${node.path.toLowerCase()}`;
    t.tooltip = `${node.path}\nClick to see it in REDcode; + puts it on EDGEfab's Desk.`;
    t.iconPath = new vscode.ThemeIcon("symbol-structure");
    t.contextValue = "gamemesh";
    t.command = { command: "edgefab.showMesh", title: "View in REDcode", arguments: [node] };
    return t;
  }
}
