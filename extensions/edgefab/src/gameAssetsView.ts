// The Game Assets view: the game's meshes by folder, so a game asset goes onto the Desk without a trip to REDcode
// (the owner, 2026-12-15). As REDcode's view (folders, the same filter and search) and EDGEwave's (its own kind of file
// only). A click shows the mesh in REDcode, the + puts it on the Desk. The list is core/gameAssets.ts's, read once.
//
// Search and Filter as every EDGE tool's side bar views (the owner's rule, 2026-12-20; EDGEweb's CLAUDE.md), and as
// REDcode's Game Assets has them (the owner, 2026-12-21: "EDGEfab's Game Assets view should behave the same as REDcode
// and other occurrences of Game Asset views"): Search decides what is in the view, the meshes whose path holds every
// word and the clothing items whose in-game name, id or slot does, each item opening to the meshes it wears per body
// (edgemat-core's item index, shared with REDcode and EDGEmat); Filter narrows whatever is shown.

import * as vscode from "vscode";
import { bridgeOver, defaultCacheDir, itemMaterials, loadItems, searchItems, type BridgeCall, type ItemEntry } from "@edgemodders/edgemat-core";
import { compileFilter, filterMeshes, gameMeshes, keptGameMeshes, MeshTree, searchWords, SearchMinLetters, type MeshNode } from "./core";
import { OpenRows } from "./viewQuery";

type Body = "feminine" | "masculine" | "any";
const BodyNames: Record<Body, string> = { feminine: "Feminine", masculine: "Masculine", any: "Any body" };

type Note = { kind: "note"; key: string; text: string; tip?: string; icon?: string };
type Group = { kind: "group"; which: "items" | "meshes"; label: string };
type ItemRow = { kind: "item"; item: ItemEntry };
type BodyRow = { kind: "body"; item: ItemEntry; body: Body };
/** A mesh an item wears: a mesh row like any other, with the item, body and appearances it was found under. */
type WornMesh = { kind: "mesh"; path: string; name: string; worn: { item: string; body: Body; appearances: string[] } };
export type GameAssetNode = MeshNode | WornMesh | Note | Group | ItemRow | BodyRow;

/** A Game Assets row's mesh, for the commands the row carries. */
export const gameMeshOf = (item: unknown): string | undefined =>
  item && typeof item === "object" && (item as GameAssetNode).kind === "mesh" ? (item as { path: string }).path : undefined;

/** Up to this many matches, the filtered or found folders open by themselves, as in REDcode. */
const ExpandUpTo = 300;
/** The item hits kept, in edgemat-core's order (whole-phrase hits first), as REDcode's MaxItems. */
const MaxItems = 20;

type WithBridge = <T>(title: string, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>) => Promise<T>;
type Worn = "reading" | { bodies: { body: Body; meshes: { path: string; appearances: string[] }[] }[]; warnings: string[] } | { error: string };

interface Search {
  words: NonNullable<ReturnType<typeof searchWords>>;
  meshes?: string[];
  items?: ItemEntry[];
  itemsFound?: number;
  itemsFailed?: string;
  error?: string;
  worn: Map<string, Worn>;
}

const num = (n: number) => n.toLocaleString("en-US");
const plain = (path: string) => path.split("\\").pop() ?? path;

export class GameAssetsView implements vscode.TreeDataProvider<GameAssetNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private reading: Promise<string[]> | undefined;
  private whole: MeshTree | undefined;
  private filtered: { pattern: string; test: (s: string) => boolean; tree: MeshTree; count: number } | undefined;
  private search: Search | undefined;
  private hitTree: { key: string; tree: MeshTree } | undefined;
  private items: Promise<ItemEntry[]> | undefined;
  private tree: vscode.TreeView<GameAssetNode> | undefined;
  /** A folder's open state, kept across a filter or search (VS Code forgets it once either has hidden the folder). */
  private readonly open = new OpenRows<GameAssetNode>(
    (r) => (r.kind === "folder" ? r.path.toLowerCase() : r.kind === "group" ? `group:${r.which}` : r.kind === "item" ? `item:${r.item.id}` : r.kind === "body" ? `item:${r.item.id}:${r.body}` : undefined),
    () => this.idBase(),
  );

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
      if (this.search) await this.setSearch(this.search.words.query);
    } catch (e) {
      this.log(`Game Assets: the kept list couldn't be checked: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async refresh(): Promise<void> {
    this.whole = undefined;
    this.meshes(true).catch(() => undefined);
    await this.setFilter(this.filtered?.pattern);
    if (this.search) await this.setSearch(this.search.words.query);
  }

  // ---- filter --------------------------------------------------------------------------------------------------------

  async askFilter(): Promise<void> {
    const pattern = await vscode.window.showInputBox({
      title: "EDGEfab: Filter the Game Assets",
      prompt: this.search
        ? "Narrows the search's hits: words that must all be in the path or an item's name (cargo crate), or a pattern with * and ?"
        : "Words that must all be in the path (cargo crate), or a pattern with * and ? (ep1\\*crate*.mesh)",
      value: this.filtered?.pattern ?? "",
    });
    if (pattern !== undefined) await this.setFilter(pattern);
  }

  async setFilter(pattern?: string): Promise<void> {
    try {
      const filter = pattern?.trim() ? compileFilter(pattern) : undefined;
      if (!filter) this.filtered = undefined;
      else if (this.search) {
        // Over the hits only: the whole game isn't read for a filter on a search.
        this.filtered = { pattern: filter.pattern, test: (s) => filter.test(s), tree: new MeshTree([]), count: 0 };
      } else {
        const r = filterMeshes(await this.meshes(), filter.pattern)!;
        this.filtered = { pattern: r.filter.pattern, test: (s) => r.filter.test(s), tree: new MeshTree(r.meshes), count: r.meshes.length };
      }
    } catch (e) {
      this.log(`Game Assets: ${e instanceof Error ? e.message : String(e)}`);
    }
    await this.redraw();
  }

  // ---- search --------------------------------------------------------------------------------------------------------

  async askSearch(): Promise<void> {
    const query = await vscode.window.showInputBox({
      title: "EDGEfab: Search the Game Assets",
      prompt: `Loose words in a mesh's path ("osp" finds osprey), or a clothing item's name in the game ("aramid jacket"). At least ${SearchMinLetters} letters.`,
      value: this.search?.words.query ?? "",
    });
    if (query !== undefined) await this.setSearch(query);
  }

  /** Puts the search's hits in the view; nothing typed clears it and keeps the filter, which goes back to the whole game. */
  async setSearch(query?: string): Promise<void> {
    const words = query ? searchWords(query) : undefined;
    const filterPattern = this.filtered?.pattern;
    if (!words) {
      this.search = undefined;
      // The filter narrows the whole game again, read once.
      if (filterPattern) return this.setFilter(filterPattern);
      return this.redraw();
    }
    const s: Search = { words, worn: new Map() };
    this.search = s;
    if (filterPattern) await this.setFilter(filterPattern); // the filter now narrows the hits
    if (words.tooShort) return this.redraw();
    // Item names: at once when loaded, else after the first load (about 15 s), behind the view.
    void this.itemIndex().then(
      (all) => {
        if (this.search !== s) return;
        const hits = searchItems(all, words.query).filter((i) => i.name || i.id.startsWith("Items."));
        s.itemsFound = hits.length;
        s.items = hits.slice(0, MaxItems);
        void this.redraw();
      },
      (e) => {
        if (this.search !== s) return;
        s.itemsFailed = e instanceof Error ? e.message : String(e);
        this.log(`Game Assets: item names couldn't be loaded: ${s.itemsFailed}`);
        void this.redraw();
      },
    );
    await this.redraw();
    try {
      const all = await this.meshes();
      if (this.search !== s) return;
      s.meshes = all.filter((m) => words.test(m));
    } catch (e) {
      if (this.search !== s) return;
      s.error = e instanceof Error ? e.message : String(e);
      s.meshes = [];
    }
    await this.redraw();
  }

  /** The game's clothing items, loaded once (edgemat-core's cache in EDGEmat's folder, shared with REDcode and EDGEmat). */
  private itemIndex(): Promise<ItemEntry[]> {
    this.items ??= this.withBridge("EDGEfab: the game's clothing items", (call) => loadItems(bridgeOver(call), defaultCacheDir())).catch((e) => {
      this.items = undefined;
      throw e;
    });
    return this.items;
  }

  /** An item's meshes per body, read once when it is opened (about half a second), kept with the search. */
  private async readWorn(s: Search, item: ItemEntry): Promise<void> {
    if (s.worn.has(item.id)) return;
    s.worn.set(item.id, "reading");
    try {
      const call = (await this.redcodeCall()) ?? undefined;
      const m = call ? await itemMaterials(bridgeOver(call), item) : await this.withBridge("EDGEfab: the item's meshes", (c) => itemMaterials(bridgeOver(c), item));
      const bodies: { body: Body; meshes: { path: string; appearances: string[] }[] }[] = [];
      for (const look of m.looks) {
        let group = bodies.find((g) => g.body === look.body);
        if (!group) bodies.push((group = { body: look.body as Body, meshes: [] }));
        for (const x of look.meshes) {
          const had = group.meshes.find((g) => g.path.toLowerCase() === x.mesh.toLowerCase());
          if (had) {
            if (!had.appearances.includes(x.appearance)) had.appearances.push(x.appearance);
          } else group.meshes.push({ path: x.mesh, appearances: [x.appearance] });
        }
      }
      for (const w of m.warnings) this.log(`Game Assets: ${item.id}: ${w}`);
      s.worn.set(item.id, { bodies, warnings: m.warnings });
    } catch (e) {
      s.worn.set(item.id, { error: e instanceof Error ? e.message : String(e) });
    }
    if (this.search === s) this.changed.fire();
  }

  // ---- the header ----------------------------------------------------------------------------------------------------

  /** The search's hits under the filter: the meshes by path, the items by in-game name or id (not their meshes' paths). */
  private shownHits(s: Search): { meshes: string[]; items: ItemEntry[] } {
    const f = this.filtered;
    const name = (i: ItemEntry) => [i.name ?? "", i.id, `${i.name ?? ""} ${i.id}`];
    return {
      meshes: (s.meshes ?? []).filter((m) => !f || f.test(m)),
      items: (s.items ?? []).filter((i) => !f || name(i).some((x) => x && f.test(x))),
    };
  }

  private async redraw(): Promise<void> {
    this.open.queryChanged();
    const s = this.search;
    const f = this.filtered;
    if (this.tree) {
      const parts: string[] = [];
      let shown: number | undefined;
      let total: number | undefined;
      if (s) {
        const notes: string[] = [];
        if (s.words.tooShort) notes.push(`at least ${SearchMinLetters} letters`);
        else {
          if (!s.meshes) notes.push("reading");
          if (!s.items && !s.itemsFailed) notes.push("loading item names");
          if (s.itemsFailed) notes.push("no item names");
        }
        parts.push(`Search: "${s.words.query}"${notes.length ? ` (${notes.join(", ")})` : ""}`);
        if (!notes.length && s.meshes) {
          const hits = this.shownHits(s);
          shown = hits.meshes.length + hits.items.length;
          total = s.meshes.length + (s.items?.length ?? 0);
        }
      } else if (f) {
        shown = f.count;
        total = (await this.meshes().catch(() => [])).length || undefined;
      }
      if (f) parts.push(`Filter: ${f.pattern}`);
      const text = parts.length ? `${parts.join(" · ")}${shown !== undefined && total !== undefined && (f || s) ? (f ? ` (${num(shown)} of ${num(total)})` : ` (${num(total)})`) : ""}` : undefined;
      this.tree.description = text;
      this.tree.message = text;
    }
    await vscode.commands.executeCommand("setContext", "edgefab.gameAssetsFiltered", !!f);
    await vscode.commands.executeCommand("setContext", "edgefab.gameAssetsSearched", !!s);
    this.changed.fire();
  }

  // ---- rows ----------------------------------------------------------------------------------------------------------

  /** Changes with the search and the filter, so VS Code doesn't reuse an old row's open state. */
  private idBase(): string {
    return `${this.search ? `s:${this.search.words.query}:` : ""}${this.filtered ? `f:${this.filtered.pattern}:` : ""}`;
  }

  private hitMeshTree(meshes: string[]): MeshTree {
    const key = `${meshes.length}:${meshes[0] ?? ""}:${meshes.at(-1) ?? ""}`;
    if (this.hitTree?.key !== key) this.hitTree = { key, tree: new MeshTree(meshes) };
    return this.hitTree.tree;
  }

  private searchRoot(s: Search): GameAssetNode[] {
    if (s.words.tooShort) return [{ kind: "note", key: "short", text: `Give the search at least ${SearchMinLetters} letters` }];
    const { meshes, items } = this.shownHits(s);
    const rows: GameAssetNode[] = [];
    if (!s.items && !s.itemsFailed) rows.push({ kind: "note", key: "items", text: "Loading item names", icon: "loading~spin", tip: "The first time for a game version takes about 15 seconds. Meshes come at once." });
    if (s.itemsFailed) rows.push({ kind: "note", key: "items-failed", text: "Item names couldn't be loaded", icon: "warning", tip: s.itemsFailed });
    if (items.length) rows.push({ kind: "group", which: "items", label: `Items (${num(items.length)}${(s.itemsFound ?? 0) > MaxItems && !this.filtered ? ` of ${num(s.itemsFound!)}` : ""})` });
    if (!s.meshes) rows.push({ kind: "note", key: "meshes", text: "Searching the game's meshes", icon: "loading~spin" });
    else if (meshes.length) rows.push({ kind: "group", which: "meshes", label: `Meshes (${num(meshes.length)})` });
    if (s.error) rows.push({ kind: "note", key: "error", text: "The game's meshes couldn't be read", icon: "error", tip: s.error });
    if (!rows.length) {
      const found = (s.meshes?.length ?? 0) + (s.items?.length ?? 0);
      rows.push(
        found === 0
          ? { kind: "note", key: "empty", text: "The search found nothing", tip: `The search "${s.words.query}" found nothing: try other words, or Clear the Search.` }
          : { kind: "note", key: "empty", text: "Nothing passes the filter", tip: `Nothing the search found passes the filter "${this.filtered!.pattern}": try fewer words, or Clear the Filter.` },
      );
    }
    return rows;
  }

  private async wornRows(s: Search, item: ItemEntry, body?: Body): Promise<GameAssetNode[]> {
    await this.readWorn(s, item);
    const w = s.worn.get(item.id);
    if (!w || w === "reading") return [{ kind: "note", key: `${item.id}:reading`, text: "Reading its meshes", icon: "loading~spin" }];
    if ("error" in w) return [{ kind: "note", key: `${item.id}:error`, text: "Its meshes couldn't be read", icon: "error", tip: w.error }];
    // An item the filter keeps (by its name or id) shows every mesh it wears.
    const shown = w.bodies.filter((b) => b.meshes.length);
    if (!shown.length) return [{ kind: "note", key: `${item.id}:none`, text: "No meshes found for this item", tip: w.warnings.join("; ") || undefined }];
    const rows = (b: (typeof shown)[number]): GameAssetNode[] =>
      b.meshes.map((m): WornMesh => ({ kind: "mesh", path: m.path, name: plain(m.path), worn: { item: item.id, body: b.body, appearances: m.appearances } }));
    if (body) return rows(shown.find((b) => b.body === body) ?? { body, meshes: [] });
    if (shown.length === 1) return rows(shown[0]);
    return shown.map((b): BodyRow => ({ kind: "body", item, body: b.body }));
  }

  async getChildren(node?: GameAssetNode): Promise<GameAssetNode[]> {
    if (node && (node.kind === "mesh" || node.kind === "note")) return [];
    try {
      const s = this.search;
      if (s) {
        if (!node) return this.searchRoot(s);
        const hits = this.shownHits(s);
        if (node.kind === "group") return node.which === "items" ? hits.items.map((item): ItemRow => ({ kind: "item", item })) : this.hitMeshTree(hits.meshes).children();
        if (node.kind === "item") return this.wornRows(s, node.item);
        if (node.kind === "body") return this.wornRows(s, node.item, node.body);
        return this.hitMeshTree(hits.meshes).children(node.path);
      }
      if (node && node.kind !== "folder") return [];
      const tree = this.filtered?.tree ?? (this.whole ??= new MeshTree(await this.meshes()));
      const rows = tree.children(node?.path);
      return rows.length || node
        ? rows
        : [
            this.filtered
              ? { kind: "note", key: "empty", text: "Nothing passes the filter", tip: `Nothing passes the filter "${this.filtered.pattern}": try fewer words, or Clear the Filter.` }
              : { kind: "note", key: "empty", text: "The game's files hold no mesh" },
          ];
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      this.log(`Game Assets: ${why}`);
      return [{ kind: "note", key: "error", text: `Can't read the game's files: ${why}` }];
    }
  }

  getTreeItem(node: GameAssetNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    const base = this.idBase();
    switch (node.kind) {
      case "note": {
        const t = new vscode.TreeItem(node.text, C.None);
        t.id = `${base}note:${node.key}`;
        t.iconPath = new vscode.ThemeIcon(node.icon ?? "info");
        t.tooltip = node.tip;
        return t;
      }
      case "group": {
        const t = new vscode.TreeItem(node.label, this.open.state(node, C.Expanded));
        t.id = `${base}group:${node.which}`;
        t.iconPath = new vscode.ThemeIcon(node.which === "items" ? "tag" : "symbol-structure");
        t.tooltip = node.which === "items" ? "Clothing items whose name in the game, record or slot holds every word. Open one for the meshes it wears." : "Meshes whose path holds every word.";
        return t;
      }
      case "item": {
        const t = new vscode.TreeItem(node.item.name ?? node.item.id, this.open.state(node, C.Collapsed));
        t.id = `${base}item:${node.item.id}`;
        t.iconPath = new vscode.ThemeIcon("tag");
        t.description = [node.item.name ? node.item.id : "", node.item.slot].filter(Boolean).join("  ");
        t.tooltip = `${node.item.name ?? node.item.id}\n${node.item.id}${node.item.slot ? `\n${node.item.slot}` : ""}\nOpen it for the meshes it wears.`;
        return t;
      }
      case "body": {
        const t = new vscode.TreeItem(BodyNames[node.body], this.open.state(node, C.Expanded));
        t.id = `${base}item:${node.item.id}:${node.body}`;
        t.iconPath = new vscode.ThemeIcon("person");
        return t;
      }
      case "folder": {
        const opens = this.search ? this.shownHits(this.search).meshes.length <= ExpandUpTo : this.filtered ? this.filtered.count <= ExpandUpTo : false;
        const t = new vscode.TreeItem(node.name, this.open.state(node, opens ? C.Expanded : C.Collapsed));
        // Filtered, found and plain folders differ in their children, so their ids must too.
        t.id = `${base}${node.path.toLowerCase()}`;
        t.description = num(node.meshes);
        t.tooltip = `${node.path}\n${num(node.meshes)} mesh${node.meshes === 1 ? "" : "es"}`;
        t.iconPath = new vscode.ThemeIcon("folder");
        t.contextValue = "gamefolder";
        return t;
      }
      case "mesh": {
        const worn = "worn" in node ? node.worn : undefined;
        const t = new vscode.TreeItem(node.name, C.None);
        t.id = `${base}${worn ? `item:${worn.item}:${worn.body}:` : ""}${node.path.toLowerCase()}`;
        if (worn) t.description = `appearance ${worn.appearances.join(", ")}`;
        t.tooltip = `${node.path}${worn ? `\n${BodyNames[worn.body]}, appearance ${worn.appearances.join(", ")}` : ""}\nClick to see it in REDcode; + puts it on EDGEfab's Desk.`;
        t.iconPath = new vscode.ThemeIcon("symbol-structure");
        t.contextValue = "gamemesh";
        t.command = { command: "edgefab.showMesh", title: "View in REDcode", arguments: [node] };
        return t;
      }
    }
  }
}
