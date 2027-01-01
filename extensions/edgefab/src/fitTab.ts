// The Fit on Body tab (docs/plan.md, "Wearables", FW1): a Desk prop on the game's own two dolls, put where it is worn and
// moved by hand. The page is webview/fit.ts (three.js, bundled to dist/fit.js); the places are core/wear.ts's, kept in the
// prop's wear.json at once, so an assistant's fab_wear and this tab show each other's work.

import * as vscode from "vscode";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  changeWear, describeWear, ExtraSlots, setWornItem, wornSlots, dollFile, DollBodies, DollClips, guessSpot, hasDoll, isInside, matchWear, mirrorWear, readWear, refitWear, restoreWear, setPlace, takeOff, wearAt, wearProp, WearSpots,
  type DollBody, type WearChange, type WearPlace, type WearRecord,
} from "./core";
import { dollsDir } from "./core/doll";
import { readRecord } from "./core/record";
import { buttons } from "./pictureTab";

declare const __VERSION__: string;

export interface FitTabHooks {
  /** Makes the dolls that are missing from the game's files (once; REDbridge). `step` hears how far it is. */
  makeDolls(step: (line: string) => void): Promise<void>;
  /** Something on the Desk changed. */
  changed(): void;
  icon?: vscode.Uri;
}

type FromPage =
  | { type: "ready" | "mirror" | "off" | "undo" | "redo" }
  | { type: "spot"; spot: string }
  | { type: "place"; body: DollBody; place: WearPlace }
  | { type: "change"; body: DollBody; change: WearChange }
  | { type: "match"; from: DollBody }
  | { type: "item"; title?: string; description?: string; slot?: string }
  | { type: "refit"; body: DollBody };

const tabs = new Map<string, FitTab>();
const keyOf = (folder: string) => path.resolve(folder).toLowerCase();

export function openFit(folder: string, hooks: FitTabHooks): void {
  const open = tabs.get(keyOf(folder));
  if (open) return open.show();
  tabs.set(keyOf(folder), new FitTab(folder, hooks));
}

/** Puts the tab back after a window reload; a prop that is gone closes it. */
export function restoreFit(panel: vscode.WebviewPanel, saved: unknown, hooks: FitTabHooks): void {
  const folder = (saved as { folder?: unknown } | undefined)?.folder;
  if (typeof folder !== "string" || !fs.existsSync(path.join(folder, "asset.json")) || tabs.has(keyOf(folder))) return panel.dispose();
  tabs.set(keyOf(folder), new FitTab(folder, hooks, panel));
}

/** Closes the tabs of props inside `folder`, before it moves or goes. Answers whether any were open. */
export function closeFitUnder(folder: string): boolean {
  let any = false;
  for (const tab of [...tabs.values()]) if (isInside(tab.folder, folder) || keyOf(tab.folder) === keyOf(folder)) {
    tab.dispose();
    any = true;
  }
  return any;
}

class FitTab {
  private readonly panel: vscode.WebviewPanel;
  private readonly watcher: vscode.FileSystemWatcher;
  private readonly raw: string;
  private busy?: string = "Opening...";
  private error?: string;
  private notes: string[] = [];
  private disposed = false;
  private readonly undone: (WearRecord | undefined)[] = [];
  private readonly done: (WearRecord | undefined)[] = [];
  /** One thing at a time, in the order it was asked. */
  private queue: Promise<void> = Promise.resolve();
  private posting = 0;
  private skin: Partial<Record<DollBody, string>> = {};
  private outOfDate = false;

  constructor(readonly folder: string, private readonly hooks: FitTabHooks, restored?: vscode.WebviewPanel) {
    this.raw = path.join(folder, "source", "raw", path.basename(folder, ".prop.asset"));
    const options = { enableScripts: true, localResourceRoots: [vscode.Uri.file(folder), vscode.Uri.file(dollsDir()), vscode.Uri.file(__dirname)] };
    if (restored) {
      this.panel = restored;
      this.panel.webview.options = options;
      this.panel.title = `Fit on Body: ${this.title()}`;
    } else this.panel = vscode.window.createWebviewPanel("edgefab.fit", `Fit on Body: ${this.title()}`, vscode.ViewColumn.Active, { ...options, retainContextWhenHidden: true });
    if (hooks.icon) this.panel.iconPath = hooks.icon;
    this.panel.webview.html = this.html();
    this.panel.webview.onDidReceiveMessage((m: FromPage) => this.onMessage(m));
    this.panel.onDidDispose(() => this.dispose());
    this.watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(folder), "source/raw/*/{wear.json,view.glb,prepared.json,game_materials/view.glb}"));
    let soon: NodeJS.Timeout | undefined;
    const again = () => {
      clearTimeout(soon);
      soon = setTimeout(() => this.busy || void this.post(), 250);
    };
    for (const on of [this.watcher.onDidChange, this.watcher.onDidCreate, this.watcher.onDidDelete]) on(again);
    this.run("Opening...", async () => {
      if (!DollBodies.every(hasDoll)) await hooks.makeDolls((line) => { this.busy = `${line}...`; void this.post(); });
      // A prop whose name says it starts there: a wristwatch on the wrist.
      const spot = readWear(this.raw) ? undefined : guessSpot(this.title());
      if (spot) this.notes = (await wearAt({ item: folder, spot: spot.id, version: __VERSION__ })).notes;
      if (spot) hooks.changed();
    });
  }

  show(): void {
    this.panel.reveal();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.watcher.dispose();
    tabs.delete(keyOf(this.folder));
    this.panel.dispose();
  }

  private title(): string {
    try {
      return readRecord<{ name?: string }>(this.folder).name ?? path.basename(this.folder, ".prop.asset");
    } catch {
      return path.basename(this.folder, ".prop.asset");
    }
  }

  /** `busy` is said only for what takes a moment: a move by the handles is not. */
  private run(busy: string | undefined, work: () => Promise<void> | void): void {
    this.queue = this.queue.then(async () => {
      if (this.disposed) return;
      if (busy) {
        this.busy = busy;
        void this.post();
      }
      this.error = undefined;
      try {
        await work();
      } catch (e) {
        this.error = e instanceof Error ? e.message : String(e);
      }
      this.busy = undefined;
      await this.post();
    });
  }

  /** A change that can be undone. */
  private change(busy: string | undefined, work: () => Promise<unknown> | unknown): void {
    this.run(busy, async () => {
      const before = readWear(this.raw);
      this.notes = [];
      await work();
      this.done.push(before);
      if (this.done.length > 200) this.done.shift();
      this.undone.length = 0;
      if (before?.spot !== readWear(this.raw)?.spot) this.hooks.changed();
    });
  }

  private onMessage(m: FromPage): void {
    const item = this.folder, version = __VERSION__;
    if (m.type === "ready") return void this.post();
    if (m.type === "undo" || m.type === "redo") {
      const [from, to] = m.type === "undo" ? [this.done, this.undone] : [this.undone, this.done];
      if (!from.length) return;
      return this.run(undefined, () => {
        if (!from.length) return;
        const now = readWear(this.raw);
        restoreWear(item, from.pop());
        to.push(now);
        this.notes = [];
        this.hooks.changed();
      });
    }
    if (m.type === "spot") return this.change("Putting it there...", async () => { this.notes = (await wearAt({ item, spot: m.spot, version })).notes; });
    if (m.type === "place") return this.change(undefined, () => setPlace({ item, body: m.body, place: m.place }));
    if (m.type === "change") return this.change(undefined, () => changeWear({ item, body: m.body, change: m.change }));
    if (m.type === "mirror") return this.change("Moving it to the other side...", () => mirrorWear(item, version));
    if (m.type === "refit") return this.change(undefined, () => refitWear(item, m.body));
    if (m.type === "match") return this.change("Putting it on the other body...", async () => {
      await matchWear({ item, from: m.from });
      this.notes = [`The ${m.from === "female" ? "male" : "female"} body wears it in the same place now.`];
    });
    if (m.type === "item") return this.change(undefined, () => setWornItem(item, { title: m.title, description: m.description, slot: m.slot }));
    if (m.type === "off") return this.change(undefined, () => takeOff(item, version));
  }

  private async post(): Promise<void> {
    if (this.disposed) return;
    const turn = ++this.posting, r = readWear(this.raw);
    const uri = (f: string) => `${this.panel.webview.asWebviewUri(vscode.Uri.file(f)).toString()}?v=${Math.round(fs.statSync(f).mtimeMs)}`;
    const send = async (look: boolean) => {
      let model: string | undefined, middle: number[] | undefined, across: number | undefined, error = this.error;
      try {
        const p = await wearProp(this.folder);
        model = uri(p.file);
        middle = [0, 1, 2].map((i) => (p.min[i] + p.max[i]) / 2);
        across = Math.hypot(...[0, 1, 2].map((i) => p.max[i] - p.min[i]));
      } catch (e) {
        error ??= e instanceof Error ? e.message : String(e);
      }
      if (this.disposed || turn !== this.posting) return;
      const dolls = Object.fromEntries(DollBodies.filter(hasDoll).map((b) => [b, uri(dollFile(b))]));
      await this.panel.webview.postMessage({ type: "state", look, state: {
        title: this.title(), spots: WearSpots.map(({ id, title, for: what, bone, sits }) => ({ id, title, for: what, bone, round: sits === "round" })), clips: DollClips, spot: r?.spot, bodies: r?.bodies ?? {}, dolls, model, middle, across,
        skin: this.skin, notes: this.notes, busy: this.busy, error, outOfDate: this.outOfDate, undo: this.done.length > 0,
        item: r && { ...r.item, ...wornSlots(r), own: !!r.item?.slot }, slots: ExtraSlots, redo: this.undone.length > 0,
      } });
    };
    this.skin = {};
    await send(false);
    if (!r || this.busy || this.disposed || turn !== this.posting || !DollBodies.every(hasDoll)) return;
    // How it meets the skin takes a moment to measure: after the handles have let go for a little.
    await new Promise((done) => setTimeout(done, 200));
    if (this.disposed || turn !== this.posting) return;
    const d = await describeWear(this.folder).catch(() => undefined);
    if (!d || turn !== this.posting) return;
    this.skin = Object.fromEntries(Object.entries(d.bodies).map(([b, v]) => [b, (v as { skin: string }).skin]));
    this.outOfDate = !!d.outOfDate;
    await send(false);
  }

  private html(): string {
    const nonce = crypto.randomBytes(16).toString("base64"), web = this.panel.webview;
    const csp = `default-src 'none'; img-src data: blob: ${web.cspSource}; connect-src blob: data: ${web.cspSource}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
    const step = (label: string, by: string, tip: string) => `<button data-by="${by}" title="${tip}">${label}</button>`;
    const text = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  :root { --accent: var(--vscode-focusBorder); --muted: var(--vscode-descriptionForeground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html, body { height: 100%; }
  body { margin: 0; padding: 0; display: flex; overflow: hidden; color: var(--vscode-foreground); background: var(--vscode-editor-background); font: var(--vscode-font-size) / 1.45 var(--vscode-font-family); }
  #view { flex: 1; min-width: 0; position: relative; }
  #view canvas { position: absolute; inset: 0; display: block; outline: none; }
  #over { position: absolute; left: 12px; top: 12px; z-index: 1; display: flex; gap: 6px; flex-wrap: wrap; }
  #over button:disabled { opacity: 1; color: var(--muted); }
  aside { width: 292px; flex: none; overflow-y: auto; padding: 14px 16px 20px; border-left: 1px solid var(--line); background: var(--vscode-sideBar-background, transparent); }
  h1 { font-size: 1.15em; font-weight: 600; margin: 0 0 10px; overflow-wrap: anywhere; }
  h2 { font-size: .9em; font-weight: 600; margin: 16px 0 6px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  button, select, input, textarea { font: inherit; border-radius: 2px; }
  button { border: 1px solid transparent; padding: 5px 11px; cursor: pointer; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button:disabled { opacity: .5; cursor: default; }
  textarea { resize: vertical; display: block; }
  #item label { margin-top: 6px; }
  select, input, textarea { width: 100%; padding: 5px 7px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--line)); }
  select { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); }
  select:focus-visible, input:focus-visible, textarea:focus-visible { outline: 1px solid var(--accent); }
  input:disabled, select:disabled { opacity: .5; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; }
  .row.fill > button { flex: 1; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .steps { display: grid; grid-template-columns: 1fr auto auto; gap: 5px 6px; align-items: center; }
  .steps button { min-width: 34px; padding: 3px 8px; }
  label { display: block; color: var(--muted); font-size: .92em; }
  .muted { color: var(--muted); font-size: .92em; margin: 5px 0 0; }
  #status { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); min-height: 4.5em; }
  #status > div + div { margin-top: 5px; }
  .error { color: var(--vscode-errorForeground); white-space: pre-wrap; }
  .spinner { display: inline-block; vertical-align: -2px; margin-right: 8px; width: 14px; height: 14px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: spin .9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
  @media (max-width: 560px) { body { flex-direction: column; } #view { min-height: 45%; } aside { width: auto; border-left: 0; border-top: 1px solid var(--line); } }
</style>
<style nonce="${nonce}">${buttons()}</style>
</head>
<body data-folder="${text(this.folder)}">
<div id="view" aria-label="V wearing the prop">
  <div id="over">
    <button id="move" title="Move it with the arrows (W). Shift: steps of 5 mm">Move</button>
    <button id="turn" title="Turn it with the rings (E). Shift: steps of 15 degrees">Turn</button>
    <button id="resize" title="Make it bigger or smaller (R)">Size</button>
    <button id="axes" title="What the handles follow: the prop as it is turned, or V standing (Q)">Its Own Axes</button>
    <button id="close" title="Look closely at it (F)">Look Close</button>
    <button id="whole" title="See all of V (A)">All of V</button>
    <button id="undo" title="Undo (Ctrl+Z)">Undo</button>
    <button id="redo" title="Redo (Ctrl+Y)">Redo</button>
  </div>
</div>
<aside>
  <h1>${text(this.title())}</h1>
  <div class="row fill" role="group" aria-label="V's body">
    <button id="female" title="V's female body: the prop has a place of its own on each">Female</button>
    <button id="male" title="V's male body: the prop has a place of its own on each">Male</button>
  </div>
  <h2><label for="spot">Worn on</label></h2>
  <select id="spot"></select>
  <p class="muted" id="for"></p>
  <h2>Nudge</h2>
  <div class="steps">
    <span>Away from the skin</span>${step("−", "out:-0.2", "2 mm closer (Shift: 1 cm)")}${step("+", "out:0.2", "2 mm further off (Shift: 1 cm)")}
    <span>Along</span>${step("−", "along:-0.5", "5 mm towards the body on an arm, a leg or a finger; down elsewhere (Shift: 2.5 cm)")}${step("+", "along:0.5", "5 mm towards the hand or foot; up elsewhere (Shift: 2.5 cm)")}
    <span>Around</span>${step("−", "around:-5", "5 degrees round the arm, the waist or the head, turning with it (Shift: 25)")}${step("+", "around:5", "5 degrees the other way round (Shift: 25)")}
  </div>
  <h2>Place</h2>
  <div class="grid">
    <div><label for="left">To V's left, cm</label><input id="left" type="number" step="0.1"></div>
    <div><label for="up">Up, cm</label><input id="up" type="number" step="0.1"></div>
    <div><label for="forward">Forward, cm</label><input id="forward" type="number" step="0.1"></div>
    <div><label for="size">Size, %</label><input id="size" type="number" step="1" min="1"></div>
  </div>
  <h2><label for="pose">Try it moving</label></h2>
  <div class="row"><select id="pose"></select><button id="pause" title="Hold the movement where it is, or go on">Pause</button></div>
  <p class="muted" id="why"></p>
  <div id="item">
  <h2>In the game</h2>
  <label for="name">Its name</label><input id="name" type="text" maxlength="80" title="What the inventory calls it; the prop's own name when this is empty">
  <label for="about">What it says</label><textarea id="about" rows="2" maxlength="400" title="Its description in the inventory. It can stay empty"></textarea>
  <label for="slot">Equipment-EX slot</label><select id="slot" title="The slot it takes when Equipment-EX is installed"></select>
  <p class="muted" id="without"></p>
  </div>
  <h2>Change</h2>
  <div class="row">
    <button id="mirror" title="The same place on V's other side, on both bodies">Mirror</button>
    <button id="match">Match on Male</button>
    <button id="refit" title="Sized to the arm, finger or neck where it is now, and put in its middle">Fit Size</button>
    <button id="again" title="Puts it on the spot again, as it was at first">Start Over</button>
    <button id="off" title="V no longer wears it; the prop itself stays as it is">Take Off</button>
  </div>
  <div id="status" role="status" aria-live="polite"></div>
</aside>
<script nonce="${nonce}" src="${web.asWebviewUri(vscode.Uri.file(path.join(__dirname, "fit.js")))}"></script>
</body>
</html>`;
  }
}
