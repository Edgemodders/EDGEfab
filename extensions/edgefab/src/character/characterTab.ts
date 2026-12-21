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
  type CharacterGender, type CharacterItem, type Creator,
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
  /** The tab's icon (EDGEfab's). */
  icon?: vscode.Uri;
}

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
  creator?: { groups: { name: string; controls: PageControl[] }[]; presets: string[]; changed: number };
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
  | { type: "startOver" };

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
  tabs.set(keyOf(folder), new CharacterTab(folder, hooks, panel));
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
    const options = { enableScripts: true, localResourceRoots: [] as vscode.Uri[] };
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
          choices: s.choices.map((c) => ({ index: c.index, label: c.label, ...(c.words ? { words: c.words } : {}) })),
        })),
    })).filter((g) => g.controls.length);
    return { groups, presets: creator.presets.map((p) => p.name), changed: Object.keys(choicesOf(item)).length };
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
      // The first time on this PC, the game's creator is read for the page's left side.
      const item = this.item();
      if (item && !keptCreator(item.record.gender) && !this.busy) void this.onMessage({ type: "read" });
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
      } else await this.change(m);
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
    setChoices(this.folder, choices, did, __VERSION__);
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
    // The doll beside follows: the other body's tab goes, this one's opens in its place.
    if (this.dollAnims) {
      const old = animsTabs(this.dollAnims);
      if (old.length) {
        await vscode.window.tabGroups.close(old, true);
        await this.showDoll();
      } else this.dollAnims = undefined;
    }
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
    const csp = `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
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
  .layout { display: grid; grid-template-columns: minmax(320px, 1.6fr) minmax(240px, 1fr) minmax(180px, 1fr); gap: 22px; align-items: start; max-width: 1240px; }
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
    <p class="later">The doll stands plain for now: your Body and Face choices are kept with the character, and seeing them on it comes next.</p>
    <details class="raw"><summary>Game files</summary><div id="raw"></div></details>
  </section>
  <section>
    <h2>Wardrobe</h2>
    <p class="later">Every clothing slot the game has comes here after that, each item by its icon and name, worn by the doll as you pick it.</p>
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
    reset.disabled = busy || !c.changed;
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
  window.addEventListener("message", (e) => { if (e.data.type === "state") { state = e.data.state; render(); } });
  vscode.postMessage({ type: "ready" });
</script>
</body>
</html>`;
  }
}
