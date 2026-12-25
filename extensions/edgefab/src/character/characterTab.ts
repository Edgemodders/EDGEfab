// The Character tab (docs/character-designer.md, "The tab"): one character on the Desk, its doll and, in later stages,
// the game's face and body choices (left) and its wardrobe (right). CDa: the doll, female or male, playing the
// inventory's idle. The stage is REDcode's animation view in the editor group beside this tab (the design's way C, the
// first stage's stopgap until the owner settles where the 3D lives); the game's own render is the Shadow Box.
// It redraws when character.json or asset.json changes, so a change an assistant makes (MCP fab_character) shows too.

import * as vscode from "vscode";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import {
  chooseIn, choicesOf, controlStates, dollInBox, findControl, genderWord, keptCreator, randomChoices, readCharacter, readCreator, readPreset, setChoices, setGender, CreatorGroups, Doll,
  clothesOf, dressIn, dressedWords, findItem, findSlot, iconFile, itemIcon, keptWardrobe, readWardrobe, setClothes, slotItems, wornOf,
  type CharacterGender, type CharacterItem, type Creator, type WardrobeItem,
} from "../core";
import { gameIsThere, NoGame, showInShadowBox } from "../../../../packages/shadow-box/client/shadowBox";

declare const __VERSION__: string;

const RedcodeId = "edgemodders.redcode-cyberpunk";

/** The EDGE tools' button states (media/buttons.css, EDGEfx's, as the Pictures tab reads it). Read once; missing leaves the buttons plain. */
let buttonsCss: string | undefined;
function buttons(): string {
  if (buttonsCss === undefined) {
    try {
      buttonsCss = fs.readFileSync(path.join(__dirname, "..", "media", "buttons.css"), "utf8");
    } catch {
      buttonsCss = "";
    }
  }
  return buttonsCss;
}

/** The part of REDcode's API (version 1) the doll needs: openAnimation, since REDcode 0.10.7. */
interface RedcodeAnimations {
  readonly apiVersion: 1;
  openAnimation?(path: string, animationName?: string): Promise<void>;
}

export interface CharacterTabHooks {
  /** Something on the Desk changed. */
  changed(): void;
  log(line: string): void;
  /** REDbridge for a read of the game's files, with a progress note. */
  withBridge<T>(title: string, run: (call: BridgeCall, step: (m: string) => void) => Promise<T>): Promise<T>;
  /** REDcode's running REDbridge, for small reads with no progress note (icons). */
  quietBridge(): Promise<BridgeCall | undefined>;
  /** The tab's icon (EDGEfab's). */
  icon?: vscode.Uri;
}

/** An item as the page shows it: its name and its icon once cut. */
interface PageItem {
  id: string;
  name: string;
  icon?: string;
}

/** How many items a slot's grid shows at a time. */
const ItemsPage = 60;

/** A control as the page draws it: its choices without the game's raw values. */
interface PageControl {
  slot: string;
  label: string;
  option?: string;
  value?: number;
  /** Changed from the game's default. */
  changed: boolean;
  choices: { index: number; label: string; words?: string }[];
}

interface PageState {
  title: string;
  gender: CharacterGender;
  doll: { body: string; clip: string; seconds: number; anims: string };
  /** Whether the doll is open in REDcode's view beside. */
  shown: boolean;
  /** The game's creator for this gender, grouped; absent until it has been read on this PC. */
  creator?: { groups: { name: string; controls: PageControl[] }[]; presets: string[]; changed: number; kept: number };
  /** The base slots and what each wears; absent until the game's clothes have been read on this PC. */
  wardrobe?: { slots: { id: string; label: string; item?: PageItem; missing?: string }[] };
  busy?: string;
  note?: string;
  error?: string;
}

type FromPage =
  | { type: "ready" }
  | { type: "gender"; gender: CharacterGender }
  | { type: "show" }
  | { type: "box" }
  | { type: "read" }
  | { type: "choose"; slot: string; option?: string; value: number }
  | { type: "preset"; name: string }
  | { type: "random" }
  | { type: "startOver" }
  | { type: "readWardrobe" }
  | { type: "items"; slot: string; query: string; offset: number }
  | { type: "wear"; item: string }
  | { type: "off"; slot: string };

const tabs = new Map<string, CharacterTab>();
const keyOf = (folder: string) => path.resolve(folder).toLowerCase();

/** Opens (or shows) the Character tab of a character on the Desk. */
export function openCharacter(folder: string, hooks: CharacterTabHooks): void {
  const open = tabs.get(keyOf(folder));
  if (open) return open.show();
  tabs.set(keyOf(folder), new CharacterTab(folder, hooks));
}

/** Puts a Character tab back after the window reloads; a character that is gone closes it. */
export function restoreCharacter(panel: vscode.WebviewPanel, saved: unknown, hooks: CharacterTabHooks): void {
  const folder = typeof (saved as { folder?: unknown } | undefined)?.folder === "string" ? (saved as { folder: string }).folder : undefined;
  if (!folder || !fs.existsSync(path.join(folder, "character.json")) || tabs.has(keyOf(folder))) {
    panel.dispose();
    return;
  }
  const tab = new CharacterTab(folder, hooks, panel);
  tabs.set(keyOf(folder), tab);
  // REDcode's own tabs come back at the same time: give its view a moment to open before the idle is set on it.
  setTimeout(() => void tab.adoptDoll().catch(() => undefined), 2000);
}

/** Closes the Character tabs of characters inside `folder` (or that folder itself), before it moves or goes. */
export function closeCharactersUnder(folder: string): boolean {
  const under = keyOf(folder);
  let any = false;
  for (const tab of [...tabs.values()]) {
    const k = keyOf(tab.folder);
    if (k === under || k.startsWith(under + path.sep)) {
      tab.dispose();
      any = true;
    }
  }
  return any;
}

/** REDcode's API when it is installed, activated here on the modder's click (its own start is over by then). */
async function redcodeAnimations(): Promise<RedcodeAnimations | undefined> {
  const ext = vscode.extensions.getExtension<RedcodeAnimations>(RedcodeId);
  if (!ext) return undefined;
  const api = ext.isActive ? ext.exports : await ext.activate().then((a) => a, () => undefined);
  return api?.apiVersion === 1 ? api : undefined;
}

/** A swatch's words that only respell the game's label ("Liliac" and "Lilac") aren't shown beside it. */
function nearlySame(a: string, b: string): boolean {
  const x = a.toLowerCase().replace(/[^a-z]/g, "");
  const y = b.toLowerCase().replace(/[^a-z]/g, "");
  if (!x || !y) return false;
  if (x === y) return true;
  if (Math.abs(x.length - y.length) > 2) return false;
  // Edit distance, at most 2 counts as the same.
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[y.length] <= 2;
}

/** The tabs REDcode opened for one .anims (its editor names them by the file). */
function animsTabs(anims: string): vscode.Tab[] {
  const name = path.win32.basename(anims).toLowerCase();
  return vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => {
    const input = t.input as { uri?: vscode.Uri } | undefined;
    return !!input?.uri && path.posix.basename(input.uri.path).toLowerCase() === name;
  });
}

class CharacterTab {
  private readonly panel: vscode.WebviewPanel;
  private readonly watcher: vscode.FileSystemWatcher;
  private busy?: string;
  private note?: string;
  private error?: string;
  /** The .anims this tab opened in REDcode, so a gender switch can close it. */
  private dollAnims?: string;
  private disposed = false;

  constructor(readonly folder: string, private readonly hooks: CharacterTabHooks, restored?: vscode.WebviewPanel) {
    // The clothes' icons, cut from the game's atlases into EDGEfab's folder (wardrobe.ts's iconFile).
    const options = { enableScripts: true, localResourceRoots: [vscode.Uri.file(path.dirname(iconFile("x")))] };
    if (restored) {
      this.panel = restored;
      this.panel.webview.options = options;
    } else {
      this.panel = vscode.window.createWebviewPanel("edgefab.character", "Character", vscode.ViewColumn.Active, { ...options, retainContextWhenHidden: true });
    }
    if (hooks.icon) this.panel.iconPath = hooks.icon;
    this.panel.title = `Character: ${this.item()?.title ?? path.basename(folder)}`;
    this.panel.webview.html = this.html();
    this.panel.webview.onDidReceiveMessage((m: FromPage) => void this.onMessage(m));
    this.panel.onDidDispose(() => this.dispose());
    this.watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(folder), "{character.json,asset.json}"));
    const redraw = () => (fs.existsSync(path.join(this.folder, "character.json")) ? this.post() : this.dispose());
    this.watcher.onDidChange(redraw);
    this.watcher.onDidCreate(redraw);
    this.watcher.onDidDelete(redraw);
  }

  show(): void {
    this.panel.reveal();
    this.post();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.watcher.dispose();
    tabs.delete(keyOf(this.folder));
    this.panel.dispose();
  }

  private item(): CharacterItem | undefined {
    try {
      return readCharacter(this.folder);
    } catch {
      return undefined;
    }
  }

  private post(): void {
    if (this.disposed) return;
    const item = this.item();
    if (!item) return this.dispose();
    this.panel.title = `Character: ${item.title}`;
    const doll = Doll[item.record.gender];
    const state: PageState = {
      title: item.title,
      gender: item.record.gender,
      doll: { body: doll.label, clip: doll.idle, seconds: doll.idleSeconds, anims: doll.anims },
      shown: !!this.dollAnims && animsTabs(this.dollAnims).length > 0,
      creator: this.creatorState(item),
      wardrobe: this.wardrobeState(item),
      busy: this.busy,
      note: this.note,
      error: this.error,
    };
    void this.panel.webview.postMessage({ type: "state", state });
  }

  /** The creator of the character's gender, as last read on this PC (the page offers to read it when there is none). */
  private creatorState(item: CharacterItem): PageState["creator"] {
    const creator = keptCreator(item.record.gender);
    if (!creator) return undefined;
    const kept = choicesOf(item);
    const states = controlStates(creator, kept);
    const groups = CreatorGroups.map((name) => ({
      name,
      controls: states
        .filter((s) => s.group === name)
        .map((s) => ({
          slot: s.slot,
          label: s.label,
          option: s.option,
          value: s.value,
          changed: !!s.option && s.option in kept && kept[s.option] !== creator.options[s.option]?.defaultIndex,
          choices: s.choices.map((c) => ({ index: c.index, label: c.label, ...(c.words && !nearlySame(c.words, c.label) ? { words: c.words } : {}) })),
        })),
    })).filter((g) => g.controls.length);
    // The count is the dots: controls off the game's default. Choices of options no control shows (a preset sets them) only keep Start Over on.
    const changed = groups.reduce((n, g) => n + g.controls.filter((c) => c.changed).length, 0);
    return { groups, presets: creator.presets.map((p) => p.name), changed, kept: Object.keys(kept).length };
  }

  /** An item for the page: its icon's webview address when it has been cut (the rest come as icon messages). */
  private pageItem(i: WardrobeItem, gender: CharacterGender): PageItem {
    const ref = i.icons[gender] ?? i.icons[gender === "female" ? "male" : "female"];
    const file = ref ? iconFile(ref.part) : undefined;
    return { id: i.id, name: i.name, ...(file && fs.existsSync(file) ? { icon: this.panel.webview.asWebviewUri(vscode.Uri.file(file)).toString() } : {}) };
  }

  /** The base slots and what the character wears in each, as last read on this PC. */
  private wardrobeState(item: CharacterItem): PageState["wardrobe"] {
    const w = keptWardrobe();
    if (!w) return undefined;
    const worn = wornOf(w, clothesOf(item));
    const missing = worn.filter((x) => x.item && !this.pageItem(x.item, item.record.gender).icon).map((x) => x.item!);
    if (missing.length) void this.cutIcons(missing, item.record.gender);
    return {
      slots: worn.map((x) => ({ id: x.slot.id, label: x.slot.label, ...(x.item ? { item: this.pageItem(x.item, item.record.gender) } : {}), ...(x.missing ? { missing: x.missing } : {}) })),
    };
  }

  /** Icons cut one after another through REDcode's REDbridge, each sent to the page as it is ready. Quietly none without a bridge. */
  private cutting = Promise.resolve();
  private cutIcons(items: WardrobeItem[], gender: CharacterGender): Promise<void> {
    this.cutting = this.cutting.then(async () => {
      const call = await this.hooks.quietBridge().catch(() => undefined);
      if (!call) return;
      for (const i of items) {
        if (this.disposed) return;
        try {
          const file = await itemIcon(call, i, gender);
          if (file) void this.panel.webview.postMessage({ type: "icon", id: i.id, uri: this.panel.webview.asWebviewUri(vscode.Uri.file(file)).toString() });
        } catch (e) {
          this.hooks.log(`Icon of ${i.id}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    });
    return this.cutting;
  }

  /** A slot's items for the page's grid, a page at a time, by search words when given. */
  private sendItems(m: Extract<FromPage, { type: "items" }>): void {
    const item = this.item();
    const w = keptWardrobe();
    if (!item || !w) return;
    const all = slotItems(w, m.slot, m.query);
    const shown = all.slice(m.offset, m.offset + ItemsPage);
    const gender = item.record.gender;
    const page = shown.map((i) => this.pageItem(i, gender));
    void this.panel.webview.postMessage({ type: "items", slot: m.slot, query: m.query, offset: m.offset, total: all.length, items: page });
    const uncut = shown.filter((_, k) => !page[k].icon);
    if (uncut.length) void this.cutIcons(uncut, gender);
    if (m.offset === 0 && !m.query) void this.playSlotClip(m.slot);
  }

  /** The doll beside plays a slot's check clip, as the game's inventory does, when the doll is open and the slot has one. */
  private async playSlotClip(slot: string): Promise<void> {
    const item = this.item();
    const s = findSlot(slot);
    if (!item || !s || !this.dollAnims || !animsTabs(this.dollAnims).length) return;
    const api = await redcodeAnimations();
    const doll = Doll[item.record.gender];
    await api?.openAnimation?.(doll.anims, s.clip ?? doll.idle).catch(() => undefined);
    this.panel.reveal(this.panel.viewColumn, true);
  }

  private async readWardrobe(): Promise<void> {
    this.busy = "Reading the game's clothes and their icons...";
    this.post();
    const w = await this.hooks.withBridge("EDGEfab: reading the game's clothes", (call, step) => readWardrobe(call, { rebuild: true, log: step }));
    this.hooks.log(`Wardrobe: ${w.items.length} items`);
  }

  /** An item put on (its slot is the item's) or a slot emptied, kept in the character's record. */
  private wear(m: Extract<FromPage, { type: "wear" | "off" }>): void {
    const item = this.item();
    const w = keptWardrobe();
    if (!item || !w) return;
    const picks = m.type === "wear" ? [{ item: m.item }] : [{ slot: m.slot, item: null }];
    const { clothes, said } = dressIn(w, clothesOf(item), picks);
    if (!said.length) return;
    setClothes(this.folder, clothes, dressedWords(said), __VERSION__);
    this.hooks.log(`${item.title}: ${said.join(", ")}`);
    this.note = `${said.join(", ")}.`;
    this.hooks.changed();
    if (m.type === "wear") {
      const worn = findItem(w, m.item);
      if (worn) void this.playSlotClip(worn.slot);
    }
  }

  /** The kept creator for the character's gender, read through REDbridge first when there is none. */
  private async creator(item: CharacterItem): Promise<Creator> {
    const kept = keptCreator(item.record.gender);
    if (kept) return kept;
    return this.readCreator(item);
  }

  private async readCreator(item: CharacterItem): Promise<Creator> {
    this.busy = "Reading the game's character creator...";
    this.post();
    const creator = await this.hooks.withBridge(`EDGEfab: reading the game's ${item.record.gender} character creator`, (call, step) => readCreator(call, item.record.gender, { rebuild: true, log: step }));
    this.hooks.log(`Character creator (${item.record.gender}): ${creator.controls.length} controls from ${creator.file}`);
    return creator;
  }

  private async onMessage(m: FromPage): Promise<void> {
    if (m.type === "ready") {
      this.post();
      // The first time on this PC, the game's creator (the left side) and clothes (the right) are read, one after the other.
      const item = this.item();
      if (item && !this.busy)
        void (async () => {
          if (!keptCreator(item.record.gender)) await this.onMessage({ type: "read" });
          if (!keptWardrobe()) await this.onMessage({ type: "readWardrobe" });
        })();
      return;
    }
    // A slot's grid asks while anything else runs: it only reads what is kept.
    if (m.type === "items") {
      try {
        this.sendItems(m);
      } catch (e) {
        this.error = e instanceof Error ? e.message : String(e);
        this.post();
      }
      return;
    }
    if (this.busy) return;
    this.error = undefined;
    this.note = undefined;
    try {
      if (m.type === "gender") await this.switchGender(m.gender);
      else if (m.type === "show") await this.showDoll();
      else if (m.type === "box") await this.seeInGame();
      else if (m.type === "read") {
        const item = this.item();
        if (item) await this.readCreator(item);
      } else if (m.type === "readWardrobe") await this.readWardrobe();
      else if (m.type === "wear" || m.type === "off") this.wear(m);
      else await this.change(m);
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.hooks.log(`Character: ${this.error}`);
    } finally {
      this.busy = undefined;
      this.post();
    }
  }

  /** A choice, a preset, Random or Start Over: kept in the character's record, its history saying what changed. */
  private async change(m: Extract<FromPage, { type: "choose" | "preset" | "random" | "startOver" }>): Promise<void> {
    const item = this.item();
    if (!item) return;
    const creator = await this.creator(item);
    let choices = choicesOf(item);
    let did: string;
    if (m.type === "choose") {
      choices = chooseIn(creator, choices, m.option ?? m.slot, m.value);
      const control = findControl(creator, m.slot);
      const state = controlStates(creator, choices).find((s) => s.slot === m.slot);
      const choice = state?.choices.find((c) => c.index === state.value);
      did = `Chose ${control?.label ?? m.slot} ${choice?.label ?? m.value}${choice?.words && choice.words !== choice.label ? ` (${choice.words})` : ""}`;
    } else if (m.type === "preset") {
      const p = creator.presets.find((x) => x.name === m.name);
      if (!p) return;
      this.busy = `Putting on the game's ${p.name} preset...`;
      this.post();
      const values = await this.hooks.withBridge(`EDGEfab: the game's ${p.name} preset`, (call) => readPreset(call, p.file));
      choices = {};
      for (const [name, v] of Object.entries(values)) if (creator.options[name] && creator.options[name].defaultIndex !== v) choices[name] = v;
      did = `The game's ${p.name} preset`;
    } else if (m.type === "random") {
      choices = randomChoices(creator);
      did = "Random";
    } else {
      choices = {};
      did = "Start over: the game's defaults";
    }
    setChoices(this.folder, choices, did, __VERSION__, creator.file);
    this.hooks.log(`${item.title}: ${did}`);
    this.note = `${did}.`;
    this.hooks.changed();
  }

  private async switchGender(gender: CharacterGender): Promise<void> {
    const before = this.item();
    if (!before || before.record.gender === gender) return;
    const now = setGender(this.folder, gender, __VERSION__);
    this.hooks.log(`${now.title} is ${genderWord(gender).toLowerCase()} now`);
    this.hooks.changed();
    if (!keptCreator(gender)) await this.readCreator(now);
    // The doll beside follows: the other body's tab goes, this one's opens in its place. Found by its file, so a doll
    // opened before a window reload follows too.
    const old = animsTabs(Doll[before.record.gender].anims);
    if (old.length) await this.showDoll();
    else this.dollAnims = undefined;
  }

  /** After a window reload: a doll tab REDcode brought back is this tab's again, playing the idle (REDcode reopens it on the file's first clip). */
  async adoptDoll(): Promise<void> {
    const item = this.item();
    if (!item) return;
    const doll = Doll[item.record.gender];
    if (!animsTabs(doll.anims).length) return;
    const api = await redcodeAnimations();
    if (typeof api?.openAnimation !== "function") return;
    this.dollAnims = doll.anims;
    await api.openAnimation(doll.anims, doll.idle).catch(() => undefined);
    this.panel.reveal(this.panel.viewColumn, true);
    this.post();
  }

  /** The doll in REDcode's animation view, in the group beside this tab, playing the inventory's idle. */
  private async showDoll(): Promise<void> {
    const item = this.item();
    if (!item) return;
    const api = await redcodeAnimations();
    if (typeof api?.openAnimation !== "function") {
      const pick = await vscode.window.showInformationMessage(
        "EDGEfab: the doll stands in REDcode's 3D view, and REDcode 0.10.7 or later isn't installed and on.",
        "Find REDcode",
      );
      if (pick) void vscode.commands.executeCommand("workbench.extensions.search", RedcodeId);
      return;
    }
    const doll = Doll[item.record.gender];
    // One doll at a time: the other body's tab goes, whoever opened it.
    const other = Doll[item.record.gender === "female" ? "male" : "female"].anims;
    const stale = animsTabs(other);
    if (stale.length) await vscode.window.tabGroups.close(stale, true);
    this.busy = "Opening the doll in REDcode's 3D view...";
    this.post();
    const here = this.panel.viewColumn ?? vscode.ViewColumn.One;
    // REDcode opens it in the active group: make that the group beside, made if there is none.
    await vscode.commands.executeCommand(here === vscode.ViewColumn.One ? "workbench.action.focusSecondEditorGroup" : "workbench.action.focusFirstEditorGroup");
    await api.openAnimation(doll.anims, doll.idle);
    this.dollAnims = doll.anims;
    this.hooks.log(`Doll of ${item.title}: ${doll.anims}, ${doll.idle}`);
    this.note = `The ${doll.label.toLowerCase()} is beside this tab, playing the inventory's idle. Drag to turn it, scroll to zoom.`;
    this.panel.reveal(here, true);
  }

  /** The doll in the Shadow Box, drawn by the game: the plain body at rest (playing the idle there is a REDnode request). */
  private async seeInGame(): Promise<void> {
    const item = this.item();
    if (!item) return;
    if (!gameIsThere()) throw new Error(NoGame);
    this.busy = "Showing the doll in the Shadow Box...";
    this.post();
    const r = await showInShadowBox("EDGEfab", dollInBox(item), { title: `${item.title}, the doll` });
    if (!r.ok) throw new Error(r.say);
    this.hooks.log(`Shadow Box: ${item.title}'s doll (${Doll[item.record.gender].meshes.join(", ")})`);
    this.note = "In the Shadow Box at rest, without the idle (the game plays it once a character stands there, a later stage). Press F10 in the game to turn it.";
  }

  private html(): string {
    const nonce = crypto.randomBytes(16).toString("base64");
    const csp = `default-src 'none'; img-src ${this.panel.webview.cspSource}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
    const folder = JSON.stringify(this.folder).replace(/</g, "\\u003c");
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  :root { --gap: 14px; --accent: var(--vscode-focusBorder); --muted: var(--vscode-descriptionForeground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px 22px 28px; color: var(--vscode-foreground); background: var(--vscode-editor-background); font: var(--vscode-font-size) / 1.45 var(--vscode-font-family); }
  header { display: flex; align-items: center; gap: var(--gap); flex-wrap: wrap; margin-bottom: 18px; }
  h1 { font-size: 1.25em; font-weight: 600; margin: 0; letter-spacing: .02em; }
  h1 small { color: var(--muted); font-weight: 400; margin-left: 6px; }
  .spacer { flex: 1; }
  button { font: inherit; border: 1px solid transparent; padding: 6px 14px; cursor: pointer; border-radius: 2px; color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button:hover:not(:disabled) { background: var(--vscode-button-hoverBackground); }
  button.secondary { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button.secondary:hover:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground); }
  button:disabled { opacity: .5; cursor: default; }
  button:focus-visible { outline: 1px solid var(--accent); outline-offset: 2px; }
  .gender { display: inline-flex; border: 1px solid var(--line); border-radius: 2px; }
  .gender button { border-radius: 0; color: var(--vscode-foreground); background: transparent; padding: 5px 16px; }
  .gender button[aria-pressed="true"] { color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  .layout { display: grid; grid-template-columns: minmax(320px, 1.5fr) minmax(220px, .9fr) minmax(300px, 1.4fr); gap: 22px; align-items: start; max-width: 1400px; }
  .tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  .tools .count { color: var(--muted); font-size: .9em; }
  select { font: inherit; color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border: 1px solid var(--vscode-dropdown-border, var(--line)); padding: 3px 4px; border-radius: 2px; min-width: 0; }
  select:focus-visible { outline: 1px solid var(--accent); }
  .group { margin: 12px 0 4px; font-weight: 600; color: var(--vscode-charts-yellow, var(--vscode-foreground)); }
  .row { display: grid; grid-template-columns: minmax(110px, 1fr) auto minmax(120px, 1.4fr) auto; gap: 6px; align-items: center; padding: 2px 0; }
  .row .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row button { padding: 2px 8px; color: var(--vscode-foreground); background: transparent; border-color: var(--line); }
  .row.none { color: var(--muted); }
  .row.changed .name::after { content: " •"; color: var(--vscode-charts-yellow, var(--accent)); }
  .slot { display: grid; grid-template-columns: 44px 1fr auto; gap: 8px; align-items: center; width: 100%; text-align: left; padding: 4px 6px; margin: 0 0 4px; color: var(--vscode-foreground); background: transparent; border: 1px solid var(--line); }
  .slot[aria-expanded="true"] { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent); }
  .slot .pic, .tile .pic { width: 44px; height: 44px; object-fit: contain; background: rgba(128,128,128,.12); border-radius: 2px; }
  .slot .what { overflow: hidden; }
  .slot .what b { display: block; font-weight: 600; }
  .slot .what span { display: block; color: var(--muted); font-size: .9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .slot .off { padding: 2px 8px; }
  .picker { margin: 4px 0 12px; padding: 8px; border: 1px solid var(--line); border-radius: 2px; }
  .picker input { width: 100%; font: inherit; padding: 4px 6px; margin-bottom: 8px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--line)); border-radius: 2px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
  .tile { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 4px; color: var(--vscode-foreground); background: transparent; border: 1px solid var(--line); font-size: .85em; }
  .tile .pic { width: 64px; height: 64px; }
  .tile span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-align: center; }
  .tile[aria-current="true"] { border-color: var(--accent); }
  .more { margin-top: 8px; color: var(--muted); display: flex; gap: 10px; align-items: center; }
  @media (max-width: 820px) { .layout { grid-template-columns: 1fr; } }
  section { border: 1px solid var(--line); padding: 14px 16px; border-radius: 2px; }
  h2 { font-size: .9em; font-weight: 600; margin: 0 0 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  .doll { border-color: var(--accent); }
  .doll .body { font-size: 1.1em; font-weight: 600; margin-bottom: 4px; }
  .doll .plays { margin-bottom: 14px; }
  .actions { display: flex; gap: 10px; flex-wrap: wrap; }
  .raw { margin-top: 14px; color: var(--muted); font-size: .88em; }
  .raw summary { cursor: pointer; }
  .raw code { word-break: break-all; }
  .later { color: var(--muted); }
  .status { display: flex; align-items: center; gap: 10px; margin-top: 14px; min-height: 1.6em; }
  .error { color: var(--vscode-errorForeground); white-space: pre-wrap; }
  .spinner { width: 14px; height: 14px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>
<style nonce="${nonce}">${buttons()}</style>
</head>
<body>
<header>
  <h1 id="title">Character</h1>
  <div class="gender" role="group" aria-label="Body">
    <button id="female" title="The doll on the game's base female body">Female</button>
    <button id="male" title="The doll on the game's base male body">Male</button>
  </div>
  <span class="spacer"></span>
  <button id="show" class="main" title="Opens the doll in REDcode's 3D view beside this tab, playing the idle the game's inventory plays. Drag to turn it, scroll to zoom.">Show Doll</button>
  <button id="box" class="secondary" title="Shows the doll in the Shadow Box, drawn by the game itself. Needs the game running with REDnode and the Shadow Box installed.">See in Game</button>
</header>
<div class="status" id="status" role="status" aria-live="polite"></div>
<div class="layout">
  <section>
    <h2>Body and Face</h2>
    <div id="creator"></div>
  </section>
  <section class="doll">
    <h2>The Doll</h2>
    <div class="body" id="body"></div>
    <div class="plays" id="plays"></div>
    <p class="later">The doll stands plain for now: your Body and Face choices and the clothes are kept with the character, and seeing them on it comes next. Picking a slot plays its check clip on the doll, as the game's inventory does.</p>
    <details class="raw"><summary>Game files</summary><div id="raw"></div></details>
  </section>
  <section>
    <h2>Wardrobe</h2>
    <div id="wardrobe"></div>
  </section>
</div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const folder = ${folder};
  vscode.setState({ folder });
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 100);
  }, true);
  let state;
  function render() {
    if (!state) return;
    $("title").textContent = "";
    $("title").append("Character", el("small", "", state.title));
    for (const g of ["female", "male"]) $(g).setAttribute("aria-pressed", String(state.gender === g));
    const busy = !!state.busy;
    for (const id of ["female", "male", "show", "box"]) $(id).disabled = busy;
    $("body").textContent = state.doll.body;
    $("plays").textContent = "Plays the game's inventory idle, " + state.doll.seconds.toFixed(1) + " seconds, looping." + (state.shown ? " Open beside this tab." : "");
    $("raw").textContent = "";
    const raw = el("div");
    raw.append(el("code", "", state.doll.anims), document.createTextNode(", clip "), el("code", "", state.doll.clip));
    $("raw").append(raw);
    const status = $("status");
    status.textContent = "";
    if (busy) status.append(el("span", "spinner"), el("span", "", state.busy));
    else if (state.error) status.append(el("span", "error", state.error));
    else if (state.note) status.append(el("span", "", state.note));
    renderCreator(busy);
    renderWardrobe(busy);
  }

  // A choice's words in a list: "05" or "02 · Warm ivory".
  const said = (c) => (c.words && c.words !== c.label ? c.label + " \\u00b7 " + c.words : c.label);
  function renderCreator(busy) {
    const box = $("creator");
    // Keep the page's scroll where it was while the list is drawn again.
    const top = window.scrollY;
    box.textContent = "";
    const c = state.creator;
    if (!c) {
      const p = el("p", "later", "The game's own character creator goes here: skin, hair, eyes, the face's shapes, marks, makeup and body, as the game names them. It is read from the game's files once on this PC.");
      const read = el("button", "secondary", "Read Creator");
      read.title = "Reads the game's character creator for this body through REDbridge (a few seconds, the game need not run).";
      read.disabled = busy;
      read.onclick = () => vscode.postMessage({ type: "read" });
      box.append(p, read);
      return;
    }
    const tools = el("div", "tools");
    const preset = el("select");
    preset.title = "Puts on one of the game's own looks from its character creator, in place of your choices.";
    preset.append(new Option("Preset...", ""), ...c.presets.map((p) => new Option(p[0].toUpperCase() + p.slice(1), p)));
    preset.disabled = busy;
    preset.onchange = () => { if (preset.value) vscode.postMessage({ type: "preset", name: preset.value }); };
    const random = el("button", "secondary", "Random");
    random.title = "Every choice the game's Randomize changes, at random.";
    random.disabled = busy;
    random.onclick = () => vscode.postMessage({ type: "random" });
    const reset = el("button", "secondary", "Start Over");
    reset.title = "Back to the game's defaults for this body.";
    reset.disabled = busy || !c.kept;
    reset.onclick = () => vscode.postMessage({ type: "startOver" });
    tools.append(preset, random, reset, el("span", "count", c.changed ? c.changed + " changed from the game's defaults" : "The game's defaults"));
    box.append(tools);
    for (const g of c.groups) {
      box.append(el("div", "group", g.name));
      for (const ctl of g.controls) {
        const row = el("div", "row");
        const name = el("span", "name", ctl.label);
        name.title = ctl.label + (ctl.option ? " (" + ctl.option + ")" : "");
        const at = ctl.choices.findIndex((x) => x.index === ctl.value);
        const none = ctl.choices.length <= 1;
        if (none) row.classList.add("none");
        if (ctl.changed) row.classList.add("changed");
        const pick = (i) => vscode.postMessage({ type: "choose", slot: ctl.slot, option: ctl.option, value: ctl.choices[i].index });
        const prev = el("button", "", "\\u25c0");
        prev.title = "The choice before";
        prev.setAttribute("aria-label", ctl.label + ": the choice before");
        prev.disabled = busy || none;
        prev.onclick = () => pick((at - 1 + ctl.choices.length) % ctl.choices.length);
        const list = el("select");
        list.setAttribute("aria-label", ctl.label);
        if (!ctl.choices.length) list.append(new Option("Nothing to choose now", ""));
        else for (const x of ctl.choices) list.append(new Option(said(x), String(x.index)));
        if (at >= 0) list.value = String(ctl.value);
        list.disabled = busy || none;
        if (none) list.title = ctl.choices.length ? "One choice only, with the character as it is" : "Another choice turns this off, such as no hair for a hair color";
        list.onchange = () => vscode.postMessage({ type: "choose", slot: ctl.slot, option: ctl.option, value: Number(list.value) });
        const next = el("button", "", "\\u25b6");
        next.title = "The next choice";
        next.setAttribute("aria-label", ctl.label + ": the next choice");
        next.disabled = busy || none;
        next.onclick = () => pick((at + 1) % ctl.choices.length);
        row.append(name, prev, list, next);
        box.append(row);
      }
    }
    window.scrollTo(0, top);
  }
  $("female").onclick = () => vscode.postMessage({ type: "gender", gender: "female" });
  $("male").onclick = () => vscode.postMessage({ type: "gender", gender: "male" });
  $("show").onclick = () => vscode.postMessage({ type: "show" });
  $("box").onclick = () => vscode.postMessage({ type: "box" });
  // ---- the Wardrobe: the slots, and one slot's items open below it ----
  // The slot open, its search words, the items the extension sent, and icons as they are cut (by item id).
  let open = { slot: undefined, query: "", items: [], total: 0 };
  const icons = {};
  const pic = (item) => {
    const img = el("img", "pic");
    img.alt = "";
    const uri = item && (icons[item.id] || item.icon);
    if (uri) img.src = uri;
    img.dataset.item = item ? item.id : "";
    return img;
  };
  function askItems(offset) {
    vscode.postMessage({ type: "items", slot: open.slot, query: open.query, offset });
  }
  let searchTimer;
  function renderWardrobe(busy) {
    const box = $("wardrobe");
    const w = state.wardrobe;
    const focused = document.activeElement && document.activeElement.id === "itemsearch";
    box.textContent = "";
    if (!w) {
      const p = el("p", "later", "Every clothing slot the game has goes here, each item by its icon and name. The game's clothes are read from its files once on this PC.");
      const read = el("button", "secondary", "Read Clothes");
      read.title = "Reads the game's clothes and their icons through REDbridge (about 10 seconds, the game need not run).";
      read.disabled = busy;
      read.onclick = () => vscode.postMessage({ type: "readWardrobe" });
      box.append(p, read);
      return;
    }
    for (const s of w.slots) {
      const row = el("button", "slot");
      row.setAttribute("aria-expanded", String(open.slot === s.id));
      row.title = s.item ? s.item.name + " (" + s.item.id + "). Click to change it." : "Click to pick one of the game's items for " + s.label + ".";
      const what = el("div", "what");
      what.append(el("b", "", s.label), el("span", "", s.item ? s.item.name : s.missing ? "Not in the game now: " + s.missing : "Nothing"));
      row.append(pic(s.item), what);
      if (s.item) {
        const off = el("button", "off", "Off");
        off.title = "Takes " + s.item.name + " off";
        off.disabled = busy;
        off.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "off", slot: s.id }); };
        row.append(off);
      } else row.append(el("span"));
      row.onclick = () => {
        if (open.slot === s.id) open = { slot: undefined, query: "", items: [], total: 0 };
        else { open = { slot: s.id, query: "", items: [], total: 0 }; askItems(0); }
        render();
      };
      box.append(row);
      if (open.slot !== s.id) continue;
      const picker = el("div", "picker");
      const search = el("input");
      search.id = "itemsearch";
      search.placeholder = "Search " + s.label + " by name or words";
      search.setAttribute("aria-label", "Search " + s.label);
      search.value = open.query;
      search.oninput = () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { open.query = search.value; open.items = []; askItems(0); }, 250);
      };
      const grid = el("div", "grid");
      for (const it of open.items) {
        const tile = el("button", "tile");
        tile.title = it.name + " (" + it.id + ")";
        tile.setAttribute("aria-current", String(!!s.item && s.item.id === it.id));
        tile.disabled = busy;
        tile.append(pic(it), el("span", "", it.name));
        tile.onclick = () => vscode.postMessage({ type: "wear", item: it.id });
        grid.append(tile);
      }
      const more = el("div", "more");
      more.append(el("span", "", open.items.length + " of " + open.total));
      if (open.items.length < open.total) {
        const next = el("button", "secondary", "Show More");
        next.onclick = () => askItems(open.items.length);
        more.append(next);
      }
      picker.append(search, grid, more);
      box.append(picker);
      if (focused) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
    }
  }
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "state") {
      // Another body has its own icons: an open slot's items are asked again.
      const switched = state && state.gender !== m.state.gender;
      state = m.state;
      render();
      if (switched && open.slot) { open.items = []; askItems(0); }
    } else if (m.type === "items" && m.slot === open.slot && m.query === open.query) {
      open.items = m.offset === 0 ? m.items : open.items.concat(m.items);
      open.total = m.total;
      render();
    } else if (m.type === "icon") {
      icons[m.id] = m.uri;
      for (const img of document.querySelectorAll("img.pic")) if (img.dataset.item === m.id) img.src = m.uri;
    }
  });
  vscode.postMessage({ type: "ready" });
</script>
</body>
</html>`;
  }
}
