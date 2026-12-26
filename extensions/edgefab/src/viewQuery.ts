// Search and Filter in EDGEfab's side bar views, as every EDGE tool has them (the owner's word, 2026-12-20; the shared
// rule is EDGEweb's CLAUDE.md, Conventions, "Search and Filter in the tools' side bar views"):
//
//   Filter... ($(filter))  narrows what the view shows, in place, keeping its tree: exactly what was typed, in a row's
//                           name or path, every word required in any order (or a pattern with * and ?). It never adds
//                           rows, and stays on, marked in the header, until Clear the Filter. Every browsing view has it.
//   Search... ($(search))  decides what the view shows: loose words, partial names and meanings, over more than names
//                           (only a view with more than names to search has it). Its hits stay until Clear the Search,
//                           and Filter narrows them.
//
// Both show in the view's header at once, each with its own Clear; clearing one keeps the other; an empty list says
// which of the two emptied it. One of these per view; the view says what each row is matched by.

import * as vscode from "vscode";
import { compileFilter, type TreeFilter } from "./core/treeFilter";

/** Words a search ranks by but doesn't require. */
const StopWords = new Set(["the", "and", "with", "for", "from", "its", "has", "are", "was", "not", "but", "all", "any", "one", "this", "that"]);

export class ViewQuery {
  filter: TreeFilter | undefined;
  search: { text: string; words: string[] } | undefined;
  private tree: vscode.TreeView<unknown> | undefined;

  /** `key` names the context keys (edgefab.<key>Filtered, edgefab.<key>Searched); `what` the rows, in plain words. */
  constructor(private readonly key: string, private readonly what: string, private readonly changed: () => void) {}

  attach<T>(tree: vscode.TreeView<T>): void {
    this.tree = tree as vscode.TreeView<unknown>;
    void this.contexts();
  }

  async askFilter(): Promise<void> {
    const pattern = await vscode.window.showInputBox({
      title: `EDGEfab: Filter the ${this.what}`,
      prompt: "Words that must all be in the name or path, in any order (cargo crate), or a pattern with * and ?",
      value: this.filter?.pattern ?? "",
    });
    if (pattern !== undefined) this.setFilter(pattern);
  }

  setFilter(pattern?: string): void {
    this.filter = pattern?.trim() ? compileFilter(pattern) : undefined;
    void this.contexts();
    this.changed();
  }

  async askSearch(prompt: string): Promise<void> {
    const text = await vscode.window.showInputBox({ title: `EDGEfab: Search the ${this.what}`, prompt, value: this.search?.text ?? "" });
    if (text !== undefined) this.setSearch(text);
  }

  setSearch(text?: string): void {
    // Every word typed counts, one letter too: a search clears only by Clear the Search, or by nothing typed. Words are
    // the letters and digits between anything else, so quotes, brackets, - and . never stay in one (review round 5:
    // "neon sign" typed in quotes found nothing).
    const words = (text ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    this.search = words.length ? { text: text!.trim(), words } : undefined;
    void this.contexts();
    this.changed();
  }

  /** What is on now, as one string; "" with neither. For row ids, and for OpenRows to know when neither is on. */
  get now(): string {
    return `${this.search ? `s:${this.search.text}:` : ""}${this.filter ? `f:${this.filter.pattern}:` : ""}`;
  }

  /**
   * Whether a row passes the filter: every typed word in one of its names or paths (`texts`, each on its own, so words
   * or a * pattern never span two of them).
   */
  passes(texts: (string | undefined)[]): boolean {
    if (!this.filter) return true;
    return texts.some((t) => !!t && this.filter!.test(t));
  }

  /**
   * How well a row answers the search; 0 is no hit. Each word is matched loosely (a part of a word, in any order, with
   * anything but letters and digits not counting, so "neon-sign" finds "Neon sign" and "neonsign"), and every
   * meaningful word must be there: short words and words such as "a" or "the" only rank the hits (review round 3:
   * "a rusty barrel" found everything). The score is how many of the words a row holds.
   */
  score(texts: (string | undefined)[]): number {
    if (!this.search) return 1;
    const hay = texts.filter(Boolean).join(" ").toLowerCase();
    const strip = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "");
    const flat = strip(hay);
    const has = (w: string) => hay.includes(w) || (!!strip(w) && flat.includes(strip(w)));
    const words = this.search.words;
    const meaningful = words.filter((w) => strip(w).length >= 3 && !StopWords.has(w));
    if (!(meaningful.length ? meaningful : words).every(has)) return 0;
    return words.filter(has).length;
  }

  /**
   * The header's mark, `shown` of `total` rows: both states at once. Call after each change of what is listed.
   * Cleared when neither is on. It is the view's description, beside its title in the header: unlike a message, it
   * doesn't hide the view's welcome buttons when nothing is listed, so the mark stays while the state does (review
   * round 4: an empty Desk with a filter on showed no mark).
   */
  mark(shown?: number, total?: number): void {
    if (!this.tree) return;
    const parts = [
      ...(this.search ? [`Search: "${this.search.text}"`] : []),
      ...(this.filter ? [`Filter: ${this.filter.pattern}`] : []),
    ];
    const text = parts.length ? `${parts.join(" · ")}${shown !== undefined && total ? ` (${shown} of ${total})` : ""}` : undefined;
    this.tree.description = text;
    // The whole state on a line above the rows as well: beside the title it is cut short while the pointer is over the
    // view and the buttons take the header (EDGEweb's run of 2026-12-21). Not with nothing listed, where a message would
    // hide the view's welcome buttons; the description stays then.
    this.tree.message = text && total !== 0 ? text : undefined;
  }

  /** What an empty list says, short so a side bar's width holds it: which of the two emptied it (`hits`: the rows before the filter). */
  emptyNote(hits: number): string | undefined {
    if (this.search && hits === 0) return "The search found nothing";
    if (this.filter) return "Nothing passes the filter";
    return undefined;
  }

  /** The same in full, for the note's tooltip. */
  emptyTip(hits: number): string | undefined {
    if (this.search && hits === 0) return `The search "${this.search.text}" found nothing: try other words, or Clear the Search.`;
    if (this.filter) return `Nothing passes the filter "${this.filter.pattern}": try fewer words, or Clear the Filter.`;
    return undefined;
  }

  private async contexts(): Promise<void> {
    await vscode.commands.executeCommand("setContext", `edgefab.${this.key}Filtered`, !!this.filter);
    await vscode.commands.executeCommand("setContext", `edgefab.${this.key}Searched`, !!this.search);
  }
}

/**
 * Which rows the modder opened or closed, kept by the view itself: VS Code forgets a row's state once a filter or a
 * search has hidden it, so a folder that was open came back folded after Clear the Filter (EDGEfx's finding, its
 * efccda6). Given back as each row is drawn again. `key` names a row; undefined for rows that don't open.
 *
 * While a filter or search is on, the view opens rows by its own rules, except a row the modder opened or folded
 * since: that stays as they left it (the owner, 2026-12-25: "folded stays folded, in every tool"), through other words
 * and through one of the two cleared. Only a filter or search started with neither on starts afresh (the owner, the
 * same day: folded "even if you change the filter's words or clear it, until you start a new filter that finds
 * something inside it"). A row folded then stays folded once it is cleared too; one opened then doesn't stay open (it
 * was opened to look at what passed), as in EDGEdeck.
 */
export class OpenRows<T> {
  private readonly open = new Map<string, boolean>();
  /** The same since a filter or search came on; empty with neither. */
  private during = new Map<string, boolean>();

  /** `query`: what filter and search are on, as one string; "" with neither. */
  constructor(private readonly key: (row: T) => string | undefined, private readonly query: () => string) {}

  /** Listens to a tree's expand and collapse; answers what to dispose. */
  watch(tree: vscode.TreeView<T>): vscode.Disposable[] {
    return [tree.onDidExpandElement((e) => this.set(e.element, true)), tree.onDidCollapseElement((e) => this.set(e.element, false))];
  }

  private set(row: T, open: boolean): void {
    const k = this.key(row);
    if (k === undefined) return;
    const now = this.now();
    now.set(k, open);
    if (now !== this.open && !open) this.open.set(k, false);
  }

  /** The states that count now: the view's own, or those since a filter or search came on. */
  private now(): Map<string, boolean> {
    if (this.query()) return this.during;
    this.during.clear();
    return this.open;
  }

  /** Call when a filter or search changes: one cleared and another set while the view isn't drawn still starts afresh. */
  queryChanged(): void {
    this.now();
  }

  /** A row's state: as the modder left it, else `fallback` (what the view itself would do). */
  state(row: T, fallback: vscode.TreeItemCollapsibleState): vscode.TreeItemCollapsibleState {
    const k = this.key(row);
    const was = k === undefined ? undefined : this.now().get(k);
    return was === undefined ? fallback : was ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
  }
}
