// The Drawings tab (GM8): the drawings painted on one part, each by itself, and the game's own graffiti, signs and logos
// beside them, the most like it first. A click puts one in the drawing's place, seen at once on the prop in the 3D view.
// Opened from Painted On. What is chosen is kept with the prop (core decalSwap.ts), so the tab keeps nothing itself.

import * as vscode from "vscode";
import * as crypto from "node:crypto";
import * as path from "node:path";
import { drawnPicture, isInside, likeDrawing, type DrawnDecal, type PartDrawing } from "./core";
import { buttons } from "./pictureTab";

export interface DecalTabHooks {
  /** What is drawn on the part, looked at now. */
  drawings(): Promise<PartDrawing[]>;
  /** The game's own: read from its files the first time (about a minute), then kept. `step` hears how far it is. */
  decals(step: (line: string) => void): Promise<DrawnDecal[]>;
  /** Puts something in a drawing's place ("own" and "nothing" too) and shows it; answers whether the part waits for Match Materials. */
  swap(drawing: number, to: string, scale: number): Promise<{ waiting: boolean }>;
  /** Match Materials on this part. */
  match(): Promise<void>;
  icon?: vscode.Uri;
}

type FromPage =
  | { type: "ready" }
  | { type: "pick"; drawing: number }
  | { type: "search"; words: string }
  | { type: "swap"; to: string; scale?: number }
  | { type: "match" };

/** The most decals the page shows at once; words find the others. */
const Shown = 120;
const tabs = new Map<string, DecalTab>();
const keyOf = (folder: string, part: string) => `${path.resolve(folder).toLowerCase()}|${part}`;

export function openDecals(folder: string, title: string, part: string, hooks: DecalTabHooks): void {
  const open = tabs.get(keyOf(folder, part));
  if (open) return open.show();
  tabs.set(keyOf(folder, part), new DecalTab(folder, title, part, hooks));
}

/** Closes the tabs of props inside `folder`, before it moves or goes. */
export function closeDecalsUnder(folder: string): void {
  for (const tab of [...tabs.values()]) if (isInside(tab.folder, folder) || path.resolve(tab.folder).toLowerCase() === path.resolve(folder).toLowerCase()) tab.dispose();
}

class DecalTab {
  private readonly panel: vscode.WebviewPanel;
  private drawings: PartDrawing[] = [];
  private decals: DrawnDecal[] = [];
  private at = 1;
  private words = "";
  private busy: string | undefined = "Looking at the part...";
  /** While the game's drawings are read. */
  private reading: string | undefined;
  private error?: string;
  private waiting = false;
  private disposed = false;

  constructor(readonly folder: string, private readonly title: string, private readonly part: string, private readonly hooks: DecalTabHooks) {
    this.panel = vscode.window.createWebviewPanel("edgefab.drawings", `Drawings: ${title}`, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false }, {
      enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.file(path.dirname(drawnPicture({ id: "x" })))],
    });
    if (hooks.icon) this.panel.iconPath = hooks.icon;
    this.panel.webview.html = this.html();
    this.panel.webview.onDidReceiveMessage((m: FromPage) => void this.onMessage(m));
    this.panel.onDidDispose(() => this.dispose());
    void this.run(undefined, () => this.read());
  }

  show(): void {
    this.panel.reveal();
    if (!this.busy) void this.run("Looking at the part again...", () => this.read());
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    tabs.delete(keyOf(this.folder, this.part));
    this.panel.dispose();
  }

  private async read(): Promise<void> {
    this.drawings = await this.hooks.drawings();
    if (!this.drawings.some((d) => d.n === this.at)) this.at = 1;
    if (this.decals.length || !this.drawings.length) return;
    // The part's own can be looked at while the game's are read.
    this.reading = "Reading the game's drawings, about a minute the first time...";
    this.post();
    try {
      this.decals = await this.hooks.decals((line) => { this.reading = `${line}...`; this.post(); });
    } finally {
      this.reading = undefined;
    }
  }

  private async run(what: string | undefined, work: () => Promise<void>): Promise<void> {
    if (what) this.busy = what;
    this.error = undefined;
    this.post();
    try {
      await work();
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.busy = undefined;
    this.post();
  }

  private async onMessage(m: FromPage): Promise<void> {
    if (m.type === "ready") return this.post();
    if (m.type === "search") {
      this.words = m.words;
      return this.post();
    }
    if (this.busy) return;
    if (m.type === "pick") {
      this.at = m.drawing;
      return this.post();
    }
    if (m.type === "match") return this.run("Matching the part's materials...", async () => {
      await this.hooks.match();
      this.waiting = false;
      await this.read();
    });
    const name = m.to === "own" ? "Putting its own picture back" : m.to === "nothing" ? "Leaving it out" : `Putting ${this.decals.find((d) => d.mi === m.to)?.title ?? "it"} there`;
    await this.run(`${name}...`, async () => {
      this.waiting = (await this.hooks.swap(this.at, m.to, m.scale ?? 1)).waiting;
      await this.read();
    });
  }

  private post(): void {
    if (this.disposed) return;
    const now = this.drawings.find((d) => d.n === this.at);
    const list = likeDrawing(this.decals, now, this.words);
    const cm = (v: number) => (v >= 1 ? `${v.toFixed(2)} m` : `${Math.max(1, Math.round(v * 100))} cm`);
    void this.panel.webview.postMessage({
      type: "state",
      title: this.title, part: this.part, at: this.at, busy: this.reading ?? this.busy, error: this.error, waiting: this.waiting, total: list.length,
      drawings: this.drawings.map((d) => ({
        n: d.n, picture: `data:image/png;base64,${d.picture.toString("base64")}`, size: `${cm(d.width)} by ${cm(d.height)}${d.places > 1 ? `, in ${d.places} places` : ""}`,
        now: d.now === undefined ? "Its own picture" : d.now === null ? "Left out" : d.now.title, mi: d.now?.mi, scale: d.now?.scale ?? 1, own: d.now === undefined, out: d.now === null,
      })),
      decals: list.slice(0, Shown).map((d) => ({ mi: d.mi, title: d.title, group: d.group, picture: this.panel.webview.asWebviewUri(vscode.Uri.file(drawnPicture(d))).toString() })),
    });
  }

  private html(): string {
    const nonce = crypto.randomBytes(16).toString("base64");
    const csp = `default-src 'none'; img-src data: ${this.panel.webview.cspSource}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  :root { --accent: var(--vscode-focusBorder); --muted: var(--vscode-descriptionForeground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px 20px 24px; color: var(--vscode-foreground); background: var(--vscode-editor-background); font: var(--vscode-font-size) / 1.45 var(--vscode-font-family); }
  h1 { font-size: 1.25em; font-weight: 600; margin: 0 0 12px; letter-spacing: .02em; }
  h1 small { color: var(--muted); font-weight: 400; margin-left: 6px; }
  h2 { font-size: 1em; font-weight: 600; margin: 18px 0 8px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  button { font: inherit; border: 1px solid transparent; padding: 6px 14px; cursor: pointer; border-radius: 2px; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button.main { color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button:disabled { opacity: .5; cursor: default; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 10px; }
  #decals { margin-top: 12px; }
  #drawings { grid-template-columns: repeat(auto-fill, minmax(150px, 190px)); }
  .card { display: flex; flex-direction: column; gap: 4px; padding: 6px; text-align: left; border: 1px solid var(--line); background: var(--vscode-sideBar-background, transparent); color: inherit; min-width: 0; }
  .card[aria-current="true"] { border-color: var(--accent); box-shadow: inset 0 3px 0 var(--accent); }
  .card img { width: 100%; height: 104px; object-fit: contain; background: #808080; }
  .card span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card .m { color: var(--muted); font-size: .88em; }
  input { flex: 1; min-width: 180px; max-width: 420px; padding: 6px 8px; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, var(--line)); border-radius: 2px; }
  input:focus-visible { outline: 1px solid var(--accent); }
  #status { display: flex; align-items: center; gap: 10px; min-height: 2.4em; margin-top: 10px; }
  .error { color: var(--vscode-errorForeground); white-space: pre-wrap; }
  .muted { color: var(--muted); }
  .spinner { width: 14px; height: 14px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: spin .9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>
<style nonce="${nonce}">${buttons()}</style>
</head>
<body>
<h1 id="title">Drawings</h1>
<div class="grid" id="drawings" role="list" aria-label="The drawings painted on this part"></div>
<div id="status" role="status" aria-live="polite"></div>
<div class="row">
  <button id="own" title="The picture that was painted on it, as a decal of its own">Own Picture</button>
  <button id="out" title="Nothing goes there: the plain material shows">Leave Out</button>
  <button id="smaller" title="The decal a fifth smaller">Smaller</button>
  <button id="larger" title="The decal a quarter larger">Larger</button>
</div>
<h2>The game's own</h2>
<div class="row">
  <input id="search" type="search" placeholder="Search: tyger claws, danger, arasaka, skull..." aria-label="Search the game's drawings">
  <span class="muted" id="count"></span>
</div>
<div class="grid" id="decals" role="list" aria-label="The game's drawings"></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 100);
  }, true);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let s = { drawings: [], decals: [] };
  let drawn = "";
  const swap = (to, scale) => vscode.postMessage({ type: "swap", to, scale });
  function card(picture, title, more, current, tip, click) {
    const b = el("button", "card"), img = el("img");
    img.src = picture; img.alt = ""; img.loading = "lazy";
    b.setAttribute("role", "listitem"); b.setAttribute("aria-current", String(current));
    b.title = tip; b.disabled = !!s.busy; b.onclick = click;
    b.append(img, el("span", "", title), el("span", "m", more));
    return b;
  }
  function render() {
    const now = s.drawings.find((d) => d.n === s.at);
    $("title").textContent = "";
    $("title").append("Drawings", el("small", "", s.title + ", " + s.part));
    $("drawings").replaceChildren(...s.drawings.map((d) => card(d.picture, d.now, d.size, d.n === s.at, "Drawing " + d.n + ": pick what goes in its place below", () => vscode.postMessage({ type: "pick", drawing: d.n }))));
    $("own").disabled = !!s.busy || !now || now.own;
    $("out").disabled = !!s.busy || !now || now.out;
    $("smaller").disabled = !!s.busy || !now || !now.mi || now.scale <= 0.26;
    $("larger").disabled = !!s.busy || !now || !now.mi || now.scale >= 3.9;
    const st = $("status");
    st.textContent = "";
    if (s.busy) st.append(el("span", "spinner"), el("span", "", s.busy));
    else if (s.error) st.append(el("span", "error", s.error));
    else if (!s.drawings.length) st.append(el("span", "muted", "No drawings were found on this part. If something on it is one, say so with Painted On."));
    else if (s.waiting) {
      const b = el("button", "main", "Match Materials");
      b.title = "Gives this part its game material, with the decals on it";
      b.onclick = () => vscode.postMessage({ type: "match" });
      st.append(el("span", "", "Kept. It shows once this part has a matched material."), b);
    } else st.append(el("span", "muted", now && now.mi ? "In its place now: " + now.now + (Math.abs(now.scale - 1) > 0.01 ? ", at " + Math.round(now.scale * 100) + "% of its size" : "") : now && now.out ? "Left out: the plain material shows there. Click one of the game's to put it there." : "Click one of the game's to put it in this drawing's place."));
    $("count").textContent = s.busy && !s.decals.length ? "" : s.total > s.decals.length ? "The closest " + s.decals.length + " of " + s.total : s.total + (s.total === 1 ? " drawing" : " drawings");
    // The grid is made again only when it changes, so a click doesn't scroll it back.
    const key = JSON.stringify([s.decals.map((d) => d.mi), now && now.mi, !!s.busy]);
    if (key !== drawn) {
      drawn = key;
      $("decals").replaceChildren(...s.decals.map((d) => card(d.picture, d.title, d.group, !!now && d.mi === now.mi, d.title + " (" + d.group + ")", () => swap(d.mi, 1))));
    }
  }
  const cur = () => s.drawings.find((d) => d.n === s.at);
  $("own").onclick = () => swap("own");
  $("out").onclick = () => swap("nothing");
  $("smaller").onclick = () => swap(cur().mi, Math.max(0.25, cur().scale * 0.8));
  $("larger").onclick = () => swap(cur().mi, Math.min(4, cur().scale * 1.25));
  let timer;
  $("search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => vscode.postMessage({ type: "search", words: $("search").value }), 150); });
  window.addEventListener("message", (e) => { if (e.data.type === "state") { s = e.data; render(); } });
  vscode.postMessage({ type: "ready" });
</script>
</body>
</html>`;
  }
}
