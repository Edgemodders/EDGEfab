// Match Materials in REDcode's 3D view (GM6b, REDcode #62): a section of EDGEfab's beside the model, a row per part
// with what it wears and why, a bar, and each part's material changed on the model as it is made. REDcode draws it from
// the data sent here and says which button was pressed. No VS Code imports, so scripts/matchlive-check.mjs runs it.
//
// The model shown is the prop's own (view.glb), which a pass never writes over: REDcode reads a changed file again and
// moves the camera back to the start. So Before is the model as made, and After is what its parts wear now.

import * as fs from "node:fs";
import type { MatchRow, PartChoice } from "./core";

export type RowState = "waiting" | "working" | "done" | "kept" | "failed";
export interface LiveButton { id: string; label: string }
export interface LiveRow {
  id: string;
  material: string;
  label: string;
  state: RowState;
  detail?: string;
  swatches?: string[];
  pictures?: { file: string; label: string }[];
  buttons?: LiveButton[];
}
export interface LiveSection { title: string; text?: string; progress?: number; buttons?: LiveButton[]; rows?: LiveRow[] }
export interface LiveEvent { file: string; button: string; row?: string }

/** REDcode's calls for it (after 0.10.20). */
export interface LiveApi {
  setModelMaterials(file: string, materials: Record<string, unknown>): Promise<void>;
  setModelSection(file: string, section: LiveSection | null): Promise<void>;
  updateModelRow(file: string, row: LiveRow): Promise<void>;
  onModelEvent(listener: (e: LiveEvent) => void): { dispose(): void };
}
export function liveApi(api: unknown): LiveApi | undefined {
  const a = api as Partial<LiveApi> | undefined;
  return a && [a.setModelMaterials, a.setModelSection, a.updateModelRow, a.onModelEvent].every((f) => typeof f === "function") ? (a as LiveApi) : undefined;
}

export const LiveButtons = {
  match: { id: "edgefab.match", label: "Match Materials" },
  stop: { id: "edgefab.stop", label: "Stop" },
  undo: { id: "edgefab.undo", label: "Undo" },
  box: { id: "edgefab.box", label: "Shadow Box" },
  part: { id: "edgefab.matchPart", label: "Match" },
  edit: { id: "edgefab.editPart", label: "Edit" },
  own: { id: "edgefab.ownPicture", label: "Own Picture" },
  painted: { id: "edgefab.paintedOn", label: "Painted On" },
  lock: { id: "edgefab.lockPart", label: "Lock" },
  unlock: { id: "edgefab.unlockPart", label: "Unlock" },
} as const;

/** Replace All as a checkbox: REDcode's sections have buttons only, so the box is in its label. */
export const replaceAllButton = (on: boolean): LiveButton => ({ id: "edgefab.replaceAll", label: `${on ? "\u2611" : "\u2610"} Replace All` });

/** How many of EDGEmat's steps a part takes, about: only for how far the bar moves while one is worked on. */
const StepsPerPart = 10;
const MaxPicture = 4 * 1024 * 1024;
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** The colors of a choice, for its swatches. */
export function swatchesOf(c: PartChoice | undefined): string[] {
  const of: { color?: string; hex?: string }[] = !c || c.kind === "game" ? [] : c.kind === "match" ? c.regions : c.kind === "compose" ? [c.base, ...c.layers] : c.kind === "edited" ? c.layers : [c];
  return of.map((s) => s.hex ?? s.color ?? "").filter((h) => /^#[0-9a-f]{6}$/i.test(h)).slice(0, 8);
}

/** What the last pass said of a part, kept while its 3D view is open. */
export type Told = Map<string, MatchRow>;

export interface PropState {
  parts: { name: string; material: string }[];
  chosen: Record<string, PartChoice>;
  plain: (c: PartChoice) => string;
  canUndo: boolean;
  /** What is painted on each part that was looked at, in plain words ("Rust 19%, Drawing 3%"), by material (GM8). */
  painted?: Record<string, string>;
  /** Each part's own picture beside what it wears now, by material (core partPictures.ts). */
  pictures?: Record<string, string>;
  /** Locked parts, by material. */
  locked?: string[];
  /** Whether Match Materials matches parts again that have a game material. */
  replaceAll?: boolean;
}

/** The section when nothing runs: what each part wears, with what can be done about it. */
export function restingSection(p: PropState, told?: Told, text?: string): LiveSection {
  const rows = p.parts.slice(0, 64).map((part): LiveRow => {
    const c = p.chosen[part.material];
    const last = told?.get(part.material);
    const on = p.painted?.[part.material];
    const base = { id: part.material, material: part.material, label: short(part.name, 120) };
    if (p.locked?.includes(part.material)) return { ...base, state: c ? "done" : "kept", detail: short(`Locked: ${c ? p.plain(c) : "its own picture"}`, 300), swatches: swatchesOf(c), ...(c ? comparePicture(p.pictures?.[part.material]) : {}), buttons: [LiveButtons.unlock] };
    if (c) {
      const said = last?.state === "done" ? last : undefined;
      return { ...base, state: "done", detail: short(`${p.plain(c)}${said?.seconds ? `, ${said.seconds} s` : ""}${on ? `. Painted on it: ${on}` : ""}`, 300), swatches: swatchesOf(c), ...comparePicture(p.pictures?.[part.material] ?? said?.compare), buttons: [...(c.kind === "game" ? [] : [LiveButtons.edit]), ...(on && c.kind === "match" ? [LiveButtons.painted] : []), LiveButtons.own, LiveButtons.lock] };
    }
    if (last?.state === "failed") return { ...base, state: "failed", detail: short(`Left as it was: ${last.why ?? "the log says why"}`, 300), buttons: [LiveButtons.part, LiveButtons.lock] };
    const why = last?.state === "kept" && last.why && last.why !== "not asked for" && !last.keeps ? `Its own picture: ${last.why}` : "Its own picture";
    return { ...base, state: "kept", detail: short(why, 300), buttons: [LiveButtons.part, LiveButtons.lock] };
  });
  const n = p.parts.filter((x) => p.chosen[x.material]).length;
  return {
    title: "Match Materials",
    text: short(text ?? (n ? `${n} of ${p.parts.length} parts wear game materials` : `${p.parts.length} part${p.parts.length === 1 ? "" : "s"} in the model's own pictures`), 300),
    buttons: [LiveButtons.match, replaceAllButton(!!p.replaceAll), ...(p.canUndo ? [LiveButtons.undo] : []), ...(n ? [LiveButtons.box] : [])],
    rows,
  };
}

/** The painted picture beside what the part wears, when REDcode would take it. */
function comparePicture(file?: string): Pick<LiveRow, "pictures"> {
  try {
    if (file && fs.statSync(file).size <= MaxPicture) return { pictures: [{ file, label: "painted, now" }] };
  } catch {
    // cleaned away, or made again under another name
  }
  return {};
}

/** A row while a pass runs. */
export function runningRow(row: MatchRow): LiveRow {
  const detail = row.state === "done" ? `${row.made ?? ""}${row.seconds ? `, ${row.seconds} s` : ""}` : row.state === "working" ? row.step : row.state === "stopped" ? "Stopped before it" : row.why === "not asked for" ? "Its own picture" : row.why && `${row.state === "failed" ? "Left as it was" : "Its own picture"}: ${row.why}`;
  return {
    id: row.material, material: row.material, label: short(row.part, 120),
    state: row.state === "stopped" ? "kept" : row.state,
    ...(detail ? { detail: short(detail, 300) } : {}),
    swatches: row.state === "done" ? swatchesOf(row.choice as PartChoice | undefined) : [row.color].filter((h) => /^#[0-9a-f]{6}$/i.test(h)),
    ...(row.state === "done" ? comparePicture(row.compare) : {}),
  };
}

/**
 * One pass shown in one view. The calls go in order and never fail the pass: a tab closed half way ends the showing,
 * the matching goes on.
 */
export class LivePass {
  private queue: Promise<void> = Promise.resolve();
  private open = true;
  private started = false;
  private stopping = false;
  private last?: MatchRow[];
  private steps = new Map<string, number>();

  /** `resting`: the rows before the pass, for parts it leaves alone that wear a game material already. */
  constructor(private readonly api: LiveApi, readonly file: string, private readonly log: (line: string) => void, private readonly resting: LiveRow[] = []) {}

  private asRow(row: MatchRow): LiveRow {
    const was = row.state === "kept" ? this.resting.find((r) => r.id === row.material && r.state === "done") : undefined;
    return was ? { ...was, buttons: [] } : runningRow(row);
  }

  /** Whether the view still follows. */
  get following(): boolean {
    return this.open;
  }

  private send(what: () => Promise<void>): void {
    this.queue = this.queue.then(async () => {
      if (!this.open) return;
      try {
        await what();
      } catch (e) {
        this.open = false;
        this.log(`The 3D view stopped following: ${e instanceof Error ? e.message : String(e)}`);
      }
    });
  }

  private head(rows: MatchRow[]): LiveSection {
    const todo = rows.filter((r) => r.state !== "kept");
    const over = todo.filter((r) => r.state === "done" || r.state === "failed" || r.state === "stopped").length;
    const now = todo.find((r) => r.state === "working");
    const part = now ? Math.min(0.9, (this.steps.get(now.material) ?? 0) / StepsPerPart) : 0;
    return {
      title: "Match Materials",
      text: short(this.stopping ? `Stopping${now ? ` once ${now.part} is done` : ""}` : now ? `${now.part}, ${over + 1} of ${todo.length}` : `${over} of ${todo.length} done`, 300),
      progress: todo.length ? Math.min(1, (over + part) / todo.length) : 1,
      buttons: this.stopping ? [] : [LiveButtons.stop],
    };
  }

  /** Stop was pressed: said at once, since the part being worked on is finished first. */
  stop(): void {
    this.stopping = true;
    const head = this.last ? this.head(this.last) : { title: "Match Materials", text: "Stopping", progress: 0, buttons: [] };
    this.send(() => this.api.setModelSection(this.file, head));
  }

  /** Before the parts are looked at. */
  begin(text: string, parts: { name: string; material: string }[]): void {
    this.send(() => this.api.setModelSection(this.file, { title: "Match Materials", text, progress: 0, buttons: [LiveButtons.stop], rows: parts.slice(0, 64).map((p) => ({ id: p.material, material: p.material, label: short(p.name, 120), state: "waiting" })) }));
  }

  row(row: MatchRow, rows: MatchRow[]): void {
    if (row.state === "working") this.steps.set(row.material, (this.steps.get(row.material) ?? 0) + 1);
    this.last = rows;
    // Read now: the pass changes its rows in place.
    const head = this.head(rows), all = this.started ? undefined : rows.slice(0, 64).map((r) => this.asRow(r)), one = this.asRow(row);
    this.started = true;
    this.send(async () => {
      if (all) return this.api.setModelSection(this.file, { ...head, rows: all });
      await this.api.updateModelRow(this.file, one);
      await this.api.setModelSection(this.file, head);
    });
  }

  /** A part's material, put on it in place. */
  drawn(material: string, drawn: unknown): void {
    this.send(() => this.api.setModelMaterials(this.file, { [material]: drawn }));
  }

  /** The end: the section at rest, with what was done. Answers whether the view followed to the end. */
  async end(section: LiveSection): Promise<boolean> {
    this.send(() => this.api.setModelSection(this.file, section));
    await this.queue;
    return this.open;
  }
}
