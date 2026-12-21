// The Library view: the EDGE Library's folders, the modder's own, with the asset items in them (EDGEfab's props,
// and other tools' items, shown but not EDGEfab's to change) and model files kept to convert later (GLB, FBX,
// .blend). Each prop shows its version, game path, size and license in plain words.

import * as vscode from "vscode";
import * as fs from "node:fs";
import * as path from "node:path";
import { describeWeathering, libraryFolder, libraryRoot, readPictures, readPrepared, readRecipe, readWeather, recordedLibraryRoot, type LibraryAsset, type PrepareResult } from "./core";
import { sourceWords } from "./deskView";
import { OpenRows, ViewQuery } from "./viewQuery";

export type LibraryNode =
  | { kind: "folder"; rel: string; name: string }
  | { kind: "asset"; asset: LibraryAsset }
  | { kind: "file"; file: string; name: string }
  | { kind: "line"; label: string; detail?: string; icon: string; tooltip?: string };

/** Under a search or filter, a folder with this many rows or fewer showing opens by itself. */
const OpenUpTo = 40;
/** How deep a search or filter looks: the Library's own walk (core/library.ts) goes 16 levels. */
const MaxDepth = 16;
const depthOf = (rel: string) => rel.split("/").filter(Boolean).length;

const metres = (n: number) => (n >= 1 ? `${n.toFixed(2)} m` : `${Math.round(n * 100)} cm`);

const KindWords: Record<string, string> = {
  mesh: "a game mesh",
  ent: "a game entity",
  app: "a game appearance",
  mi: "a game material",
  mlsetup: "a game material setup",
  xbm: "a game texture",
  sound: "a sound (EDGEwave)",
  quickhack: "a quickhack (EDGEhack)",
};

/** A Library prop's prepared model, from its own sources. */
export function preparedOf(a: LibraryAsset): PrepareResult | undefined {
  return readPrepared(path.join(a.folder, "source", "raw", a.name));
}

/** The GLB REDcode's 3D view opens for a Library prop: its view.glb, with textures. */
export function viewOf(a: LibraryAsset): string | undefined {
  const raw = path.join(a.folder, "source", "raw", a.name);
  return [path.join(raw, "view.glb"), path.join(raw, "original.glb")].find((f) => fs.existsSync(f));
}

export class LibraryView implements vscode.TreeDataProvider<LibraryNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  /**
   * Filter by an item's or file's name, kind and folder path; Search over what an item holds (a prop's title, the words
   * it was made from, its parts and looks, a recipe's weathering). Folders stay where something under them shows.
   */
  readonly query = new ViewQuery("library", "Library", () => this.forget());
  /** A folder's and an item's open state, kept across a filter or search. */
  readonly open = new OpenRows<LibraryNode>(
    (r) => (r.kind === "folder" ? `folder:${r.rel}` : r.kind === "asset" ? `asset:${r.asset.folder}` : undefined),
    () => !!this.query.filter || !!this.query.search,
  );
  /** Per query: how many rows show under a folder, at any depth (by its path), and an item's search words (by its folder). */
  private readonly folderShows = new Map<string, number>();
  private readonly words = new Map<string, string[]>();

  private forget(): void {
    this.folderShows.clear();
    this.words.clear();
    this.changed.fire();
  }

  refresh(): void {
    void vscode.commands.executeCommand("setContext", "edgefab.hasLibrary", !!libraryRoot());
    this.forget();
  }

  private assetPasses = (a: LibraryAsset) => this.query.passes([a.rel, a.title, `${a.name}.${a.kind}.asset`, a.kind]);
  private filePasses = (rel: string, name: string) => this.query.passes([rel ? `${rel}/${name}` : name]);

  /** What the Search looks through for an item: more than its name, read once per query. */
  private searchTexts(a: LibraryAsset): string[] {
    let w = this.words.get(a.folder);
    if (!w) {
      const raw = path.join(a.folder, "source", "raw", a.name);
      const recipe = a.kind === "weathering" ? readRecipe(a) : undefined;
      w = [
        a.title, a.name, a.kind, KindWords[a.kind],
        ...sourceWords(a.asset?.from),
        ...(a.kind === "prop" ? (readPictures(raw)?.takes ?? []).map((t) => t.words) : []),
        ...(a.kind === "prop" ? (preparedOf(a)?.parts ?? []).map((p) => p.name) : []),
        ...(a.kind === "prop" ? readWeather(raw).looks.map((l) => l.appearance) : []),
        a.asset?.license?.source,
        recipe ? describeWeathering(recipe) : undefined,
      ].filter((t): t is string => typeof t === "string" && !!t);
      this.words.set(a.folder, w);
    }
    return w;
  }

  /**
   * Whether an item or file shows: a search hit (when searching) that passes the filter by its own path or names. A
   * folder never lets its contents through: a pattern such as *meshes matches a folder's path, not the files in it
   * (review round 2), as in Game Assets.
   */
  private assetShows = (a: LibraryAsset) => (!this.query.search || this.query.score(this.searchTexts(a)) > 0) && this.assetPasses(a);
  private fileShows = (rel: string, name: string) => (!this.query.search || this.query.score([name]) > 0) && this.filePasses(rel, name);

  /**
   * How many items and files show under a folder, at any depth (a folder shows when it is more than 0), to the Library's
   * own depth (core/library.ts walks 16 levels). The depth is the folder's own, from its path, so a count kept by path
   * is the same whichever folder asked first (review round 4).
   */
  private folderCount(root: string, rel: string): number {
    const known = this.folderShows.get(rel);
    if (known !== undefined) return known;
    let n = 0;
    if (depthOf(rel) <= MaxDepth) {
      const here = libraryFolder(root, rel);
      n = here.assets.filter(this.assetShows).length + here.files.filter((f) => this.fileShows(rel, f.name)).length + here.folders.reduce((m, f) => m + this.folderCount(root, f.rel), 0);
    }
    this.folderShows.set(rel, n);
    return n;
  }

  /** How many items and files show in a folder, its own and below (the root: the whole Library). */
  private shownUnder(root: string, rel: string): number {
    const here = libraryFolder(root, rel);
    return here.assets.filter(this.assetShows).length + here.files.filter((f) => this.fileShows(rel, f.name)).length + here.folders.reduce((n, f) => n + this.folderCount(root, f.rel), 0);
  }

  /** How many items and files a folder holds at any depth, shown or not (kept per query, as folderCount is). */
  private allUnder(root: string, rel: string): number {
    const key = `all|${rel}`;
    const known = this.folderShows.get(key);
    if (known !== undefined) return known;
    let n = 0;
    if (depthOf(rel) <= MaxDepth) {
      const here = libraryFolder(root, rel);
      n = here.assets.length + here.files.length + here.folders.reduce((m, f) => m + this.allUnder(root, f.rel), 0);
    }
    this.folderShows.set(key, n);
    return n;
  }

  /** How many items the search found in the whole Library, filter aside (for which of the two emptied the list). */
  private searchHits(root: string, rel = ""): number {
    if (!this.query.search || depthOf(rel) > MaxDepth) return 0;
    const here = libraryFolder(root, rel);
    return here.assets.filter((a) => this.query.score(this.searchTexts(a)) > 0).length + here.files.filter((f) => this.query.score([f.name]) > 0).length
      + here.folders.reduce((n, f) => n + this.searchHits(root, f.rel), 0);
  }

  getChildren(node?: LibraryNode): LibraryNode[] {
    const root = libraryRoot();
    const q = this.query;
    if (!root) {
      const recorded = recordedLibraryRoot();
      // With no Library set up its welcome shows, which a header mark would hide.
      q.mark(undefined, recorded ? undefined : 0);
      return recorded ? [{ kind: "line", label: "The Library's folder is missing", detail: recorded, icon: "warning", tooltip: `${recorded}\nA drive may be unplugged. Set the Library Folder to choose another.` }] : [];
    }
    if (!node || node.kind === "folder") {
      const here = libraryFolder(root, node?.kind === "folder" ? node.rel : "");
      const on = !!q.filter || !!q.search;
      const out: LibraryNode[] = [
        ...here.folders.filter((f) => !on || this.folderCount(root, f.rel) > 0).map((f) => ({ kind: "folder" as const, rel: f.rel, name: f.name })),
        ...here.assets.filter((a) => !on || this.assetShows(a)).map((asset) => ({ kind: "asset" as const, asset })),
        ...here.files.filter((f) => !on || this.fileShows(here.rel, f.name)).map((f) => ({ kind: "file" as const, file: f.file, name: f.name })),
      ];
      if (!node) {
        const total = here.folders.length + here.assets.length + here.files.length;
        // Always marked here: an empty Library still shows a row ("Empty so far"), and its only welcome is for none set up.
        // Counted in items and model files, as the Desk and the Project view count rows.
        if (on) q.mark(this.shownUnder(root, ""), this.allUnder(root, ""));
        else q.mark();
        const note = !out.length && total && on ? q.emptyNote(q.search ? this.searchHits(root) : total) : undefined;
        if (note) out.push({ kind: "line", label: note, icon: "info", tooltip: q.emptyTip(q.search ? this.searchHits(root) : total) });
        else if (!out.length) out.push({ kind: "line", label: "Empty so far", detail: "Add to Library from the Desk", icon: "info", tooltip: root });
      }
      return out;
    }
    if (node.kind !== "asset") return [];
    const a = node.asset;
    const lines: LibraryNode[] = [];
    if (a.kind === "weathering") {
      const r = readRecipe(a);
      if (!r) return [{ kind: "line", label: "Its weathering.json can't be read", icon: "warning", tooltip: a.folder }];
      lines.push({ kind: "line", label: describeWeathering(r), icon: "beaker", tooltip: "Weather a Part offers it on any part of any prop; the masks are made from each part's own shape." });
      lines.push({ kind: "line", label: `Version ${r.version ?? 1}`, icon: "versions" });
      if (r.took) lines.push({ kind: "line", label: `From ${r.took.prop}'s ${r.took.part}`, detail: `the look ${r.took.look}`, icon: "history" });
      return lines;
    }
    if (a.kind !== "prop" || !a.asset) {
      lines.push({ kind: "line", label: `${KindWords[a.kind] ?? `a ${a.kind} item`}, from another EDGE tool`, icon: "info", tooltip: "EDGEfab shows it; the tool that made it changes it." });
      if (a.main) lines.push({ kind: "line", label: a.main, icon: "file", tooltip: "Its main file's game path" });
      return lines;
    }
    lines.push({ kind: "line", label: `Version ${a.version ?? 1}`, detail: a.asset.history.at(-1)?.date.slice(0, 10), icon: "versions", tooltip: a.asset.history.map((h) => `${h.date.slice(0, 10)} ${h.did}`).join("\n") });
    if (a.main) lines.push({ kind: "line", label: path.win32.basename(a.main), detail: path.win32.dirname(a.main), icon: "symbol-file", tooltip: `${a.main}\nThe entity to place: the same game path in every project` });
    const p = preparedOf(a);
    if (p) {
      lines.push({ kind: "line", label: `${metres(p.size.height)} tall`, detail: `${metres(p.size.width)} × ${metres(p.size.depth)}`, icon: "symbol-ruler" });
      if (p.parts?.length) lines.push({ kind: "line", label: `${p.parts.length} parts, a material each`, detail: p.parts.map((x) => x.name).join(", "), icon: "symbol-structure" });
      if (p.glow?.length) lines.push({ kind: "line", label: "Glows", icon: "lightbulb" });
    }
    const l = a.asset.license;
    if (l) {
      const label = l.source === "tripo" ? (l.plan === "free" ? "Tripo, free plan: not yours to release" : "Tripo, paid plan: yours") : l.source === "openai" ? "A picture by OpenAI: yours" : "From a file: record its source";
      lines.push({ kind: "line", label, icon: l.plan === "free" ? "warning" : "law", tooltip: l.note });
    }
    return lines;
  }

  getTreeItem(node: LibraryNode): vscode.TreeItem {
    if (node.kind === "line") {
      const t = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);
      t.description = node.detail;
      t.iconPath = new vscode.ThemeIcon(node.icon);
      t.tooltip = node.tooltip;
      return t;
    }
    if (node.kind === "folder") {
      // Filtered, folders open by themselves to show what passed (and their ids differ from the plain tree's).
      const q = this.query;
      const on = q.filter || q.search ? `${q.search ? `s:${q.search.text}:` : ""}${q.filter ? `f:${q.filter.pattern}:` : ""}` : "";
      // Under a search or filter a folder opens by itself only when few rows show in it (Game Assets caps it too).
      const root = libraryRoot();
      const open = !!on && !!root && this.folderCount(root, node.rel) <= OpenUpTo;
      const t = new vscode.TreeItem(node.name, on ? (open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed) : this.open.state(node, vscode.TreeItemCollapsibleState.Collapsed));
      if (on) t.id = `${on}${node.rel}`;
      t.iconPath = vscode.ThemeIcon.Folder;
      t.resourceUri = vscode.Uri.file(path.join(libraryRoot() ?? "", ...node.rel.split("/")));
      t.contextValue = "libfolder";
      return t;
    }
    if (node.kind === "file") {
      const t = new vscode.TreeItem(node.name, vscode.TreeItemCollapsibleState.None);
      t.resourceUri = vscode.Uri.file(node.file);
      t.iconPath = new vscode.ThemeIcon("file-binary");
      t.tooltip = `${node.file}\nA model kept to convert later`;
      // Every model file becomes a prop: GLB and glTF as they are, .blend, FBX and OBJ through Blender (F3a).
      // ("libmodel.glb" is the context value package.json's menus name: any model Make a Prop takes.)
      t.contextValue = /\.(glb|gltf|blend|fbx|obj)$/i.test(node.name) ? "libmodel.glb" : "libmodel";
      if (/\.(glb|gltf)$/i.test(node.name)) t.command = { command: "vscode.openWith", title: "Open in 3D", arguments: [vscode.Uri.file(node.file), "redcode.mesh"] };
      return t;
    }
    const a = node.asset;
    const t = new vscode.TreeItem(a.title, this.open.state(node, vscode.TreeItemCollapsibleState.Collapsed));
    t.description = a.kind === "prop" ? `v${a.version ?? 1}` : a.kind === "weathering" ? "weathering recipe" : a.kind;
    t.iconPath = new vscode.ThemeIcon(a.kind === "prop" ? "package" : a.kind === "weathering" ? "beaker" : "archive");
    t.tooltip = new vscode.MarkdownString(`**${a.title}**, ${a.kind}${a.version ? `, version ${a.version}` : ""}\n\n${a.folder}`);
    t.resourceUri = vscode.Uri.file(a.folder);
    t.contextValue = a.kind === "prop" && a.asset ? "libprop" : "libasset";
    if (a.kind === "prop" && a.asset && viewOf(a)) t.command = { command: "edgefab.library.view", title: "Open in 3D", arguments: [node] };
    return t;
  }
}

export const libraryAssetOf = (node: unknown): LibraryAsset | undefined => (node && typeof node === "object" && (node as LibraryNode).kind === "asset" ? (node as { asset: LibraryAsset }).asset : undefined);
export const libraryPathOf = (node: unknown): string | undefined => {
  if (!node || typeof node !== "object") return undefined;
  const n = node as LibraryNode;
  if (n.kind === "asset") return n.asset.folder;
  if (n.kind === "file") return n.file;
  if (n.kind === "folder") return path.join(libraryRoot() ?? "", ...n.rel.split("/"));
  return undefined;
};
