// The Desk view: EDGEfab's own scratch workspace, where models it made and prepared wait, each an asset
// folder (core/make.ts), until they go into a project or the Library. Each shows its size, levels of detail,
// textures and license in plain words.

import * as vscode from "vscode";
import * as fs from "node:fs";
import * as path from "node:path";
import { OpenRows, ViewQuery } from "./viewQuery";
import {
  describeLook, deskDir, editState, findLook, fixState, glowWords, lookChanges, ownLooks, plainLook, readPictures, readPrepared, readVehicleItem, readWeather, vehicleName, vehicleRaw,
  partMaterialsView, plainChoice, readPartMaterials, canUndoMatch, motionWords, readMotions, wearWords,
  buildingName, buildingRaw, describePlan, KitStyles, readBuilding, type BuildingRecord,
  type EditRecord, type MotionRecord, type PartChoice, type FixRecord, type PictureTake, type PrepareResult, type VehicleRecord, type WeatherLook,
} from "./core";
import { readRecord } from "./core/record";

const GroupWords: Record<string, string> = { body: "Body", glass: "Glass", wheels: "Wheels", lights: "Lights", interior: "Interior", extras: "Stickers and extras" };
const GroupIcons: Record<string, string> = { body: "symbol-structure", glass: "window", wheels: "circle-large-outline", lights: "lightbulb", interior: "home", extras: "tag" };

export interface DeskEntry {
  folder: string;
  /** asset.json's id. */
  id?: string;
  name: string;
  title: string;
  license?: { source: string; plan?: string; note: string };
  /** Where it started (core record.ts). */
  madeFrom?: Record<string, unknown>;
  prepared?: PrepareResult;
  preview?: string;
  /** The GLB REDcode's 3D view opens: prepare's view.glb (with textures), or the model as it came for older items. */
  model?: string;
  /** Its last four-view picture (picture first), when it has one. */
  picture?: PictureTake;
  /** Every picture's words, for the Search (a prop found by an older picture's words too). */
  pictureWords?: string[];
  /** Where Add to Library put it, under the Library's root, and its version there. */
  library?: { path: string; version: number };
  /** Its mesh fixed (Fix Mesh), while Undo Fix Mesh can put it back. */
  fixed?: FixRecord;
  /** Edited in Blender: its saves taken, and whether Undo Blender Edits can put it back. */
  edited?: { record?: EditRecord; undo: boolean; blend?: string };
  /** Weathered looks (FMa), the original look kept. */
  looks?: WeatherLook[];
  /** Game materials on its parts (GM1), by part material. */
  gameMaterials?: Record<string, PartChoice>;
  /** What moves by itself in the game (MOb). */
  motion?: MotionRecord;
  /** Where V wears it, in words (Fit on Body). */
  worn?: string;
  /** The last Match Materials can be undone (GM6). */
  matched?: boolean;
  /** Its parts the modder locked, by material. */
  lockedParts?: string[];
  /** A game car (FVa), a <name>.vehicle.asset item: its looks and parts. */
  vehicle?: VehicleRecord;
  /** A building put together from a game kit (FSb), a <name>.building.asset item. */
  building?: BuildingRecord;
}

/** Reads the asset folders on the Desk, newest first. */
export function listDesk(base = deskDir()): DeskEntry[] {
  if (!fs.existsSync(base)) return [];
  const entries: (DeskEntry & { at: number })[] = [];
  for (const dir of fs.readdirSync(base)) {
    if (dir.endsWith(".vehicle.asset")) {
      const folder = path.join(base, dir);
      try {
        const asset = readRecord<any>(folder);
        const vehicle = readVehicleItem(folder);
        const view = path.join(vehicleRaw(folder), "view.glb");
        entries.push({ folder, name: vehicleName(folder), title: asset.name ?? vehicle.title, license: asset.license, madeFrom: asset.madeFrom, vehicle, model: fs.existsSync(view) ? view : undefined, at: fs.statSync(folder).mtimeMs });
      } catch {
        // half written
      }
      continue;
    }
    if (dir.endsWith(".building.asset")) {
      const folder = path.join(base, dir);
      try {
        const asset = readRecord<any>(folder);
        const building = readBuilding(folder);
        const view = path.join(buildingRaw(folder), "view.glb");
        entries.push({ folder, id: asset.id, name: buildingName(folder), title: asset.name ?? buildingName(folder), license: asset.license, madeFrom: asset.madeFrom, building, model: fs.existsSync(view) ? view : undefined, at: fs.statSync(buildingRaw(folder)).mtimeMs });
      } catch {
        // half written
      }
      continue;
    }
    if (!dir.endsWith(".prop.asset")) continue;
    const folder = path.join(base, dir);
    const name = dir.slice(0, -".prop.asset".length);
    try {
      const asset = readRecord<any>(folder);
      const raw = path.join(folder, "source", "raw", name);
      const prepared = readPrepared(raw);
      const preview = ["preview.webp", "preview.png", "preview.jpg", "preview.jpeg"].map((f) => path.join(raw, f)).find((f) => fs.existsSync(f));
      const model = [prepared?.view, path.join(raw, "view.glb"), path.join(raw, "original.glb")].find((f): f is string => !!f && fs.existsSync(f));
      const takes = readPictures(raw)?.takes ?? [];
      const picture = takes.at(-1);
      const pictureWords = takes.map((t) => t.words).filter(Boolean);
      const fixed = prepared ? fixState(folder) : undefined;
      const state = prepared ? editState(folder) : undefined;
      const edited = state && (state.edited || state.record?.saves) ? { record: state.record, undo: state.edited, blend: state.blend } : undefined;
      const looks = prepared ? readWeather(raw).looks : [];
      const gameMaterials = prepared ? readPartMaterials(raw).parts : undefined;
      const lockedParts = prepared ? readPartMaterials(raw).locked : undefined;
      entries.push({ folder, id: asset.id, name, title: asset.name ?? name, license: asset.license, madeFrom: asset.madeFrom, prepared, preview, model, picture, pictureWords, library: asset.library, fixed, edited, looks, gameMaterials, lockedParts, motion: prepared ? readMotions(raw) : undefined, worn: prepared ? wearWords(raw) : undefined, matched: prepared ? canUndoMatch(raw) : false, at: fs.statSync(folder).mtimeMs });
    } catch {
      // not one of ours, or half written
    }
  }
  return entries.sort((a, b) => b.at - a.at);
}

type Item =
  | { kind: "desk"; entry: DeskEntry }
  | { kind: "line"; label: string; detail?: string; icon: string; tooltip?: string; open?: string }
  /** A made prop's parts (GM3): a row that opens to one row per part. */
  | { kind: "parts"; entry: DeskEntry; label: string; detail: string; tooltip: string }
  | { kind: "part"; entry: DeskEntry; material: string; name: string; share: number };

const metres = (n: number) => (n >= 1 ? `${n.toFixed(2)} m` : `${Math.round(n * 100)} cm`);

/**
 * The words a person would search a prop's source by: what it was made from (prompts, a picture's words), names, and
 * file names without their folders. Not ids, folders or settings: a Tripo task id or a "detailed" quality would give
 * false hits (the review of 2026-12-20).
 */
export function sourceWords(v: unknown, key = ""): string[] {
  if (typeof v === "string") {
    if (/^(prompt|words|text|what|title|name|description)$/i.test(key)) return [v];
    if (/^(file|mesh|ent|glb|model)$/i.test(key)) return [path.win32.basename(v).replace(/\.\w+$/, "").replace(/_/g, " ")];
    return [];
  }
  if (Array.isArray(v)) return v.flatMap((x) => sourceWords(x, key));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => sourceWords(x, k));
  return [];
}

/** What the Desk's Search looks through for a prop or car: more than its name. */
function searchTexts(e: DeskEntry): string[] {
  const gameProp = !e.vehicle && !e.building && !!e.madeFrom && "game" in e.madeFrom;
  return [
    e.title, e.name,
    ...sourceWords(e.madeFrom),
    ...(e.pictureWords ?? []),
    ...(e.prepared?.parts ?? []).map((p) => p.name),
    ...(e.looks ?? []).map((l) => l.appearance),
    ...Object.values(e.gameMaterials ?? {}).map(plainChoice),
    e.license?.source,
    ...(e.building ? ["building", describePlan(e.building.plan), ...e.building.words] : []),
    ...(e.vehicle ? ["car", e.vehicle.title, ...e.vehicle.looks.map((l) => l.name)] : []),
    gameProp ? "game prop" : undefined,
  ].filter((t): t is string => typeof t === "string" && !!t);
}

export class DeskView implements vscode.TreeDataProvider<Item> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  /** Filter by a prop's name; Search over the words it was made from, its parts, looks and materials. */
  readonly query = new ViewQuery("desk", "Desk", () => (this.open.queryChanged(), this.refresh()));
  /** A prop's and its parts row's open state, kept across a filter or search. */
  readonly open = new OpenRows<Item>(
    (r) => (r.kind === "desk" ? `desk:${r.entry.folder}` : r.kind === "parts" ? `parts:${r.entry.folder}` : undefined),
    () => this.query.now,
  );

  refresh(): void {
    this.changed.fire();
  }

  getChildren(item?: Item): Item[] {
    if (!item) {
      const all = listDesk();
      const q = this.query;
      const hits = q.search
        ? all.map((entry, i) => ({ entry, i, score: q.score(searchTexts(entry)) })).filter((h) => h.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map((h) => h.entry)
        : all;
      const shown = hits.filter((e) => q.passes([e.title, e.name]));
      q.mark(shown.length, all.length); // 0 of 0 clears it, so the Desk's welcome shows
      const note = !shown.length && all.length ? q.emptyNote(hits.length) : undefined;
      if (note) return [{ kind: "line", label: note, icon: "info", tooltip: q.emptyTip(hits.length) }];
      return shown.map((entry) => ({ kind: "desk", entry }));
    }
    if (item.kind === "parts") return (item.entry.prepared?.parts ?? []).map((x) => ({ kind: "part", entry: item.entry, material: x.material, name: x.name, share: x.share }));
    if (item.kind !== "desk") return [];
    const { entry } = item;
    const lines: Item[] = [];
    if (entry.building) return [...this.buildingLines(entry.building), ...this.licenseLine(entry)];
    if (entry.vehicle) return [...this.vehicleLines(entry, entry.vehicle), ...this.licenseLine(entry)];
    const p = entry.prepared;
    // A model says the picture it was made from (its record), not the newest one drawn since.
    const madeFrom = (entry.madeFrom as { tripo?: { picture?: { take: number; words: string } } } | undefined)?.tripo?.picture;
    if (p && madeFrom) {
      const newer = entry.picture && entry.picture.take !== madeFrom.take ? `Its newest picture is ${entry.picture.take}: open the Pictures to make it 3D` : undefined;
      lines.push({ kind: "line", label: `From picture ${madeFrom.take}`, detail: madeFrom.words, icon: "file-media", tooltip: [`"${madeFrom.words}"`, ...(newer ? [newer] : [])].join("\n") });
    } else if (entry.picture && !p) {
      const t = entry.picture;
      lines.push({ kind: "line", label: `Picture ${t.take}: four views`, detail: t.words, icon: "file-media", tooltip: [`"${t.words}"`, `${t.model}, ${t.seconds} s`, t.sheet].join("\n") });
      lines.push({ kind: "line", label: "Next: edit it or generate the 3D model, in its Pictures tab", detail: "click it", icon: "arrow-right" });
    }
    if (p) {
      // With no real size, the model's own height (1 m) isn't one: say so on the same line, so the two don't disagree.
      if (p.sizeUnknown) lines.push({ kind: "line", label: "Size unknown: Set Size before adding it", detail: `${metres(p.size.height)} tall for now, a stand-in. Tripo gives no size for models in parts`, icon: "warning" });
      else lines.push({ kind: "line", label: `${metres(p.size.height)} tall`, detail: `${metres(p.size.width)} × ${metres(p.size.depth)}`, icon: "symbol-ruler" });
      if (entry.worn) lines.push({ kind: "line", label: entry.worn, icon: "person", tooltip: "Where V wears it: Fit on Body... shows and moves it." });
      const byLod = new Map<number, number>();
      for (const s of p.submeshes) byLod.set(s.lod, (byLod.get(s.lod) ?? 0) + s.triangles);
      const lods = [...byLod.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t.toLocaleString("en-US"));
      lines.push({ kind: "line", label: `${byLod.size} levels of detail`, detail: `${lods.join(" / ")} triangles`, icon: "layers" });
      const slots = [...new Set(p.textures.map((t) => (t.slot === "baseColor" ? "color" : t.slot === "metallicRoughness" ? "roughness and metal" : t.slot)))];
      lines.push({ kind: "line", label: p.textures.length ? `Textures: ${slots.join(", ")}` : "No textures", icon: "symbol-color" });
      const gameProp = !!entry.madeFrom && "game" in entry.madeFrom;
      if (p.parts?.length && !gameProp) {
        // Made props: each part a row of its own, to give it a game material (GM3).
        lines.push({
          kind: "parts",
          entry,
          label: p.parts.length === 1 ? "1 part" : `${p.parts.length} parts, a material each`,
          detail: p.parts.map((x) => x.name).join(", "),
          tooltip: `${p.parts.map((x) => `${x.name}: ${x.material}, ${x.pieces} piece${x.pieces > 1 ? "s" : ""}, ${Math.round(x.share * 100)}% of its surface`).join("\n")}\n\nOpen it to give a part one of the game's materials.`,
        });
      } else if (p.parts?.length) {
        lines.push({
          kind: "line",
          label: p.parts.length === 1 ? "1 part" : `${p.parts.length} parts, a material each`,
          detail: p.parts.map((x) => x.name).join(", "),
          icon: "symbol-structure",
          tooltip: p.parts.map((x) => `${x.name}: ${x.material}, ${x.pieces} piece${x.pieces > 1 ? "s" : ""}, ${Math.round(x.share * 100)}% of its surface`).join("\n"),
        });
      }
      if (p.glow?.length) {
        const how = p.glow.some((g) => g.texture) ? "in places, from its glow map" : "all over its glowing parts";
        const levels = [...new Set(p.glow.map((g) => glowWords(g.strength)))].join(", ");
        lines.push({ kind: "line", label: `Glows ${how}`, detail: levels, icon: "lightbulb", tooltip: p.glow.map((g) => `${g.material}: colour ${g.color.map((c) => c.toFixed(2)).join(", ")}, strength ${g.strength}${g.painted ? ", from its painted lights" : ""}`).join("\n") });
      }
      const saves = entry.edited?.record?.saves ?? 0;
      if (saves) {
        const when = entry.edited?.record?.date ? new Date(entry.edited.record.date).toLocaleString() : "";
        lines.push({ kind: "line", label: `Edited in Blender, ${saves} save${saves === 1 ? "" : "s"}`, detail: when ? `last ${when}` : undefined, icon: "edit", tooltip: [entry.edited?.blend ? `Its Blender file: ${entry.edited.blend}` : "", entry.edited?.undo ? "Undo Blender Edits puts it back as it was before." : ""].filter(Boolean).join("\n") || undefined });
      }
      const game = Object.entries(entry.gameMaterials ?? {});
      if (game.length) {
        const raw = path.join(entry.folder, "source", "raw", entry.name);
        const partName = (m: string) => p.parts?.find((x) => x.material === m)?.name ?? (m.startsWith(`${entry.name}_`) ? m.slice(entry.name.length + 1) : m);
        const each = game.map(([m, c]) => `${partName(m)}: ${plainChoice(c)}`);
        const view = partMaterialsView(raw);
        const drawn = fs.existsSync(view);
        lines.push({
          kind: "line",
          label: `Game materials on ${game.length} part${game.length === 1 ? "" : "s"}`,
          detail: each.join("; "),
          icon: "symbol-color",
          tooltip: `${game.map(([m, c]) => `${partName(m)}: ${plainChoice(c)}${c.by !== "You" ? ` (chosen by ${c.by}${c.why ? `: ${c.why}` : ""})` : ""}`).join("\n")}\n\n${drawn ? "Click to see it in 3D in them (close to the game, not exact)." : "Use a Game Material... draws its 3D view again."} The model's own textures stay: Back to its own texture puts a part on them again. Add to Project, Add to Library and the Shadow Box carry them into the game.`,
          open: drawn ? view : undefined,
        });
      }
      const moves = [
        ...(entry.motion?.whole.length ? [`the whole prop ${entry.motion.whole.map(motionWords).join(" and ")}`] : []),
        ...Object.entries(entry.motion?.parts ?? {}).map(([m, l]) => `${p.parts?.find((x) => x.material === m)?.name ?? m} ${l.map(motionWords).join(" and ")}`),
      ];
      if (moves.length) lines.push({ kind: "line", label: `Moves by itself${moves.length > 1 ? `, ${moves.length} things` : ""}`, detail: moves.join("; "), icon: "sync", tooltip: `${moves.join("\n")}\n\nAdd to Project carries it into the game, where it moves by itself and what moves isn't solid. Open in 3D shows it moving, with a REDcode newer than 0.10.20. Add Motion... changes it or takes it off.` });
      for (const look of entry.looks ?? []) {
        const raw = path.join(entry.folder, "source", "raw", entry.name);
        // By the part's own name (a game prop's materials are the game's entries, which don't start with its name).
        const partName = (m: string) => p.parts?.find((x) => x.material === m)?.name ?? (m.startsWith(`${entry.name}_`) ? m.slice(entry.name.length + 1) : m);
        const parts = Object.entries(look.parts).map(([m, x]) => `${partName(m)}: ${x.recipe ? `${x.recipe} (${x.layers.map((l) => l.label.toLowerCase()).join(", ")})` : x.layers.map((l) => l.label.toLowerCase()).join(", ")}`);
        const decals = (look.decals ?? []).map((d) => `${d.title} on ${partName(d.part)} (${d.side})`);
        const what = [...(parts.length ? ["weathered"] : []), ...(decals.length ? [`${decals.length} decal${decals.length === 1 ? "" : "s"}`] : [])].join(", ");
        lines.push({
          kind: "line",
          label: `Look ${look.appearance.slice(entry.name.length + 1)}, ${what}`,
          detail: [...parts, ...decals].join("; "),
          icon: "paintcan",
          tooltip: `${[...parts, ...decals].join("\n")}\n\nClick to see a preview in 3D (the part's colors tinted where each layer goes, the decals' pictures uncolored). The original look stays as it is. Save Weathering as a Recipe keeps a part's weathering for any prop. Add to Project carries it into the game as its own appearance and entity${parts.length ? " (weathering with EDGEmat 0.4 or later)" : ""}.`,
          open: look.view ? path.join(raw, look.view) : undefined,
        });
      }
      for (const note of p.notes) lines.push({ kind: "line", label: note, icon: "info", tooltip: note });
    }
    if (entry.library) lines.push({ kind: "line", label: `In the Library, version ${entry.library.version}`, detail: entry.library.path, icon: "library", tooltip: `${entry.library.path}
Add to Library again updates it there, one version up.` });
    return [...lines, ...this.licenseLine(entry)];
  }

  private licenseLine(entry: DeskEntry): Item[] {
    if (!entry.license) return [];
    const label =
      entry.license.source === "tripo" ? (entry.license.plan === "free" ? "Tripo, free plan: not yours to release" : "Tripo, paid plan: yours")
      : entry.license.source === "openai" ? "A picture by OpenAI: yours"
      : entry.license.source === "game" ? "From the game: for mods of the game only"
      : "From a file: record its source";
    return [{ kind: "line", label, icon: entry.license.plan === "free" ? "warning" : "law", tooltip: entry.license.note }];
  }

  /** A car (FVa): the look shown, its looks, its parts by group. */
  private vehicleLines(entry: DeskEntry, v: VehicleRecord): Item[] {
    const lines: Item[] = [];
    const shown = findLook(v, v.shown) ?? v.looks[0];
    const own = findLook(v, v.look);
    lines.push({
      kind: "line",
      label: `Look shown: ${plainLook(shown)}`,
      detail: `${shown.parts.filter((p) => !p.off).length} parts${own && own.name === shown.name && v.record ? ", the look it spawns with" : ""}`,
      icon: "eye",
      tooltip: `${shown.name}\n${shown.app}, look ${shown.appLook}${shown.made ? "\nYours" : ""}\n\nClick to see it in 3D. Switch Look... shows another; Change Look... changes one of yours.`,
      open: entry.model,
    });
    const game = v.looks.filter((l) => !l.made);
    lines.push({ kind: "line", label: `${game.length} looks in the game`, detail: game.map(plainLook).join(", "), icon: "paintcan", tooltip: game.map((l) => `${plainLook(l)}${l.name === v.look ? " (the look it spawns with)" : ""}`).join("\n") });
    for (const l of ownLooks(v)) {
      const changes = lookChanges(v, l.name);
      const from = v.looks.find((x) => x.name === l.made!.from);
      lines.push({
        kind: "line",
        label: `Your look: ${plainLook(l)}`,
        detail: changes.length ? `${changes.length} change${changes.length === 1 ? "" : "s"} from ${from ? plainLook(from) : l.made!.from}` : `as ${from ? plainLook(from) : l.made!.from}, no changes yet`,
        icon: "edit",
        tooltip: `${l.name}\n\n${changes.join("\n") || "No changes yet."}\n\nSwitch Look... shows it; Change Look... changes it. It stays on the Desk: the game's looks are untouched.`,
      });
    }
    const d = describeLook(v, shown.name);
    for (const [g, names] of Object.entries(d.groups)) if (names.length) lines.push({ kind: "line", label: GroupWords[g] ?? g, detail: names.join(", "), icon: GroupIcons[g] ?? "symbol-structure", tooltip: names.join("\n") });
    lines.push({ kind: "line", label: v.record ? `From the game: ${v.title}` : `From the game: ${v.ent}`, detail: v.record, icon: "info", tooltip: `${v.record ?? ""}\n${v.ent}\n\nThe game's files are only read. Your looks stay on the Desk; writing one into a project comes next (FVa's next stage).` });
    return lines;
  }

  /** A building (FSb): its size, style and what it is put together from. */
  private buildingLines(b: BuildingRecord): Item[] {
    const p = b.plan, m = (v: number) => String(Math.round(v * 10) / 10);
    const style = KitStyles.find((s) => s.id === p.kit);
    const pieces = b.parts.filter((x) => x.role !== "glass" && x.role !== "behind");
    const count = (role: string, one: string, many: string) => {
      const n = pieces.filter((x) => x.role === role).length;
      return n ? [`${n} ${n === 1 ? one : many}`] : [];
    };
    const swaps = Object.keys(p.swaps).length;
    return [
      { kind: "line", label: `${p.storeys} ${p.storeys === 1 ? "storey" : "storeys"}, ${m(p.width)} × ${m(p.depth)} m`, detail: `${m(b.height)} m to the roof`, icon: "symbol-ruler", tooltip: describePlan(p) },
      { kind: "line", label: `${style?.title ?? p.kit}${p.look === "default" ? "" : `, ${p.look.replace(/_/g, " ")}`}`, detail: style?.words, icon: "home", tooltip: `Every piece is one of the game's own, from its ${style?.title ?? p.kit} building kit.` },
      { kind: "line", label: `${pieces.length} pieces`, detail: [...count("window", "window", "windows"), ...count("wall", "wall", "walls"), ...count("shop", "shop front", "shop fronts"), ...count("door", "door", "doors"), ...count("balcony", "balcony", "balconies"), ...(swaps ? [`${swaps} swapped by hand`] : [])].join(", "), icon: "symbol-structure", tooltip: "Right-click a piece in the 3D view to swap it for another that fits." },
      ...(b.words.length ? [{ kind: "line" as const, label: b.words.length === 1 ? "From your words" : `From your words, ${b.words.length - 1} ${b.words.length === 2 ? "change" : "changes"}`, detail: b.words.at(-1), icon: "quote", tooltip: b.words.map((w) => `"${w}"`).join("\n") }] : []),
      ...b.notes.map((n): Item => ({ kind: "line", label: n, icon: "info", tooltip: n })),
      { kind: "line", label: "On the Desk only for now", detail: "putting it in the world comes later", icon: "info", tooltip: "Placing a building in the game is a later stage of EDGEfab's buildings." },
    ];
  }

  getTreeItem(item: Item): vscode.TreeItem {
    if (item.kind === "parts") {
      const t = new vscode.TreeItem(item.label, this.open.state(item, vscode.TreeItemCollapsibleState.Collapsed));
      t.description = item.detail;
      t.iconPath = new vscode.ThemeIcon("symbol-structure");
      t.tooltip = item.tooltip;
      return t;
    }
    if (item.kind === "part") {
      const chosen = item.entry.gameMaterials?.[item.material];
      const t = new vscode.TreeItem(item.name, vscode.TreeItemCollapsibleState.None);
      const locked = !!item.entry.lockedParts?.includes(item.material);
      const moves = item.entry.motion?.parts[item.material];
      t.description = `${locked ? "locked, " : ""}${chosen ? plainChoice(chosen) : "its own texture"}, ${Math.round(item.share * 100)}%${moves?.length ? `, ${moves.map((m) => ({ spin: "spins", swing: "swings", bob: "bobs", slide: "slides" })[m.kind]).join(" and ")}` : ""}`;
      t.iconPath = new vscode.ThemeIcon(locked ? "lock" : chosen ? "symbol-color" : "circle-outline");
      t.tooltip = `${item.name} (${item.material}), ${Math.round(item.share * 100)}% of the prop's surface\n${chosen ? `Wears ${plainChoice(chosen)} on the Desk${chosen.why ? `: ${chosen.why}` : ""}` : "Wears its own painted texture"}${locked ? "\nLocked: nothing changes it until you unlock it" : ""}${moves?.length ? `\nIn the game it ${moves.map(motionWords).join(" and ")}` : ""}\n\nClick to give it one of the game's materials, or take it off.`;
      t.contextValue = locked ? "propPart.locked" : chosen && chosen.kind !== "game" ? "propPart.edit" : "propPart"; // not "desk...": the prop's own menus match /^desk/
      t.command = { command: "edgefab.gameMaterial", title: "Use a Game Material...", arguments: [item] };
      return t;
    }
    if (item.kind === "line") {
      const t = new vscode.TreeItem(item.label, vscode.TreeItemCollapsibleState.None);
      t.description = item.detail;
      t.iconPath = new vscode.ThemeIcon(item.icon);
      t.tooltip = item.tooltip;
      if (item.open) t.command = { command: "edgefab.openLook", title: "Open in 3D", arguments: [item.open] };
      return t;
    }
    const { entry } = item;
    const t = new vscode.TreeItem(entry.title, this.open.state(item, vscode.TreeItemCollapsibleState.Collapsed));
    t.description = entry.name;
    if (entry.vehicle) {
      // "vehicle": a game car, with its own commands (package.json's menus); none of a prop's.
      // A speedometer: VS Code's icons have no car (codicon-car draws nothing, EDGEweb's run 2026-12-11).
      t.iconPath = new vscode.ThemeIcon("dashboard");
      t.tooltip = new vscode.MarkdownString(`**${entry.title}**\n\n${entry.vehicle.looks.length} looks\n\n${entry.folder}`);
      t.contextValue = "vehicle";
      t.resourceUri = vscode.Uri.file(entry.folder);
      if (entry.model) t.command = { command: "edgefab.view", title: "Open in 3D", arguments: [item] };
      return t;
    }
    if (entry.building) {
      // "building": put together from a kit, with its own commands; none of a prop's. .undo while its last change can be undone.
      t.iconPath = new vscode.ThemeIcon("home");
      t.tooltip = new vscode.MarkdownString(`**${entry.title}**\n\n${describePlan(entry.building.plan)}\n\n${entry.folder}`);
      t.contextValue = `building${entry.building.before ? ".undo" : ""}`;
      t.resourceUri = vscode.Uri.file(entry.folder);
      if (entry.model) t.command = { command: "edgefab.view", title: "Open in 3D", arguments: [item] };
      return t;
    }
    t.iconPath = new vscode.ThemeIcon(!entry.prepared && entry.picture ? "file-media" : entry.license?.source === "tripo" ? "sparkle" : "package");
    t.tooltip = new vscode.MarkdownString(`**${entry.title}**\n\n${entry.folder}`);
    // "picture" for a picture waiting for Make 3D; "desk" for a model, with what it has: .preview for Tripo's
    // picture, .glow when it glows, .views when it has four views to make again from, .fixed when Undo Fix Mesh can
    // put its mesh back, .edited when Undo Blender Edits can, .weathered when it has a weathered look (package.json's menus match these).
    t.contextValue = !entry.prepared && entry.picture ? "picture" : `desk${entry.preview ? ".preview" : ""}${entry.prepared?.glow?.length ? ".glow" : ""}${entry.picture ? ".views" : ""}${entry.fixed ? ".fixed" : ""}${entry.edited?.undo ? ".edited" : ""}${entry.matched ? ".matched" : ""}${entry.looks?.length ? ".weathered" : ""}${entry.madeFrom && "game" in entry.madeFrom ? ".game" : ""}`;
    t.resourceUri = vscode.Uri.file(entry.folder);
    if (entry.model) t.command = { command: "edgefab.view", title: "Open in 3D", arguments: [item] };
    else if (entry.picture) t.command = { command: "edgefab.openPicture", title: "Open the Pictures", arguments: [item] };
    return t;
  }
}

export const entryOf = (item: unknown): DeskEntry | undefined => (item && typeof item === "object" && ["desk", "part", "parts"].includes((item as Item).kind) ? (item as { entry: DeskEntry }).entry : undefined);
/** A part row's material (GM3), when the item is one. */
export const partRowOf = (item: unknown): string | undefined => (item && typeof item === "object" && (item as Item).kind === "part" ? (item as { material: string }).material : undefined);
