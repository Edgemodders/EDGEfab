// EDGEfab's VS Code side: the Desk view and its commands. Making and preparing live in core (no VS Code),
// which the MCP server shares.

import * as vscode from "vscode";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  addToProject, callOf, drawPicture, glowOff, glowWords, makeModel, paintedLightsGlow, projectFolders, readSettings, renameItem, setGlowStrength, setSize, slug, startBridge, tripoBalance, tripoCredits, writeSettings,
  addFromLibrary, addToLibrary, assetById, editOnDesk, gameFolder, isInside, libraryAssets, libraryFolders, libraryRoot, modderFolder, propGameFolder, readAsset, recordedLibraryRoot, refreshList, safeFolder, setLibraryRoot,
  setModderFolder, suggestedLibraryRoot, LibraryError, describeReport, findBlender, needsBlender, ModelExtensions, fixMesh, undoFix,
  DefaultCollision, DefaultGlowStrength, percent, DetailLevels, GlowLevels, ViewNames,
  removeWeather, weatherPart, DefaultWeatherAmount, WeatherAmounts, WeatherBases, WeatherPresets, gameDecals, placeDecal, removeDecal, DecalSides,
  allRecipes, describeWeathering, libraryRecipes, markRecipe, readWeather, saveRecipe, weatheringOf, StarterRecipes, type WeatheringRecipe,
  findGameMeshes, openGameMesh, isGameItem, readGame, readRecord,
  findVehicles, openVehicle, plainLook, readVehicleItem, showLook,
  changeLook, deleteLook, findLook, lookChanges, lookPaints, lookPieces, newLook, ownLooks, paintLook, paintStem, partPieces, unpaintLook, type VehiclePart,
  carPaintsToWeather, unweatherCar, weatherCar, CarDecalSides, decalCar, undecalCar, addCarLook, carLooksInProject, carLookTitle, removeCarLook,
  choosePartMaterial, drawnBeforeLive, findPartMaterials, plainChoice, CoverageWords, DefaultMicroblends, WearPatterns, readPartMaterials, partMaterialsView, showPartMaterials, describeParts, matchMaterials, undoMatch,
  drawnDecals, partDrawings, swapDrawing, keepAsPainted, unkeep, type Redrawn, lookPainted, PaintWords, plainThing, readPaintedOn, sayPainted, thingsOn, type PaintedKeep, type PaintedOn, type PaintKind,
  canMatch, canUndoMatch, isLocked, keepOwnPicture, lockPart, wornMaterials, keptPartPictures, partPictures,
  deskDir, DollBodies, makeDoll, wearWords, viewMotions, type MotionDraft, type ViewMotions,
  type AssetRecord, type LayerPartCall, type Collision, type Detail, type GlowResult, type LibraryAsset, type MadeModel, type ProjectFolders, type TextToModel, type TripoPlan, type ViewName,
} from "./core";
import { CloseColor, type BridgeCall } from "@edgemodders/edgemat-core";
import { connectAssistant, installServer, registerWithEditor } from "./mcp";
import { entryOf, listDesk, partRowOf, DeskView, type DeskEntry } from "./deskView";
import { placeBuildingDesk, takeOutBuildingDesk } from "./buildingPlaceDesk";
import { projectBuildingOf, projectFileOf, projectMeshOf, projectPropOf, ProjectView } from "./projectView";
import { gameMeshOf, GameAssetsView } from "./gameAssetsView";
import { libraryAssetOf, libraryPathOf, viewOf, LibraryView } from "./libraryView";
import { askForKey, clearKey, getKey, hasKeyStore, initKeys, keyOrAsk, keysPlace, knowsWhy, noKeyWhy, setKey, showNoKeyWhy } from "./keys";
import { closeDecalsUnder, openDecals } from "./decalTab";
import { closeFitUnder, openFit, restoreFit, type FitTabHooks } from "./fitTab";
import { closePicturesUnder, openPictures, restorePictures, type PictureTabHooks } from "./pictureTab";
import { editInBlender, inBlender, stopEditing, undoBlenderEdits } from "./blenderSession";
import { viewInShadowBox } from "./shadowBoxView";
import { registerWiki } from "./wiki";
import { browseKits } from "./buildingKits";
import { changeBuildingDesk, makeBuildingDesk, swapPieceDesk, undoBuildingDesk, type BuildingHooks } from "./buildingDesk";
import { PartEdits, tidyEditing } from "./partEdits";
import { motionOnDesk, type MotionView } from "./motionPick";
import { liveApi, LiveButtons, LivePass, replaceAllButton, restingSection, type LiveApi, type LiveEvent, type PropState, type Told } from "./matchLive";

declare const __VERSION__: string;

const RedcodeId = "edgemodders.redcode-cyberpunk";

/** The parts of REDcode's API (version 1, its docs/api.md) EDGEfab uses; project and packAndTry came after 0.9.0, and
 *  packAndTry became packAndPlay (REDcode #14), the old name kept. */
interface REDcodeApi {
  readonly apiVersion: 1;
  bridge(): unknown;
  project?(): { name: string; dir: string; archive: string } | undefined;
  packAndTry?(): Promise<"rednode" | "hot" | "installed" | undefined>;
  packAndPlay?(): Promise<"rednode" | "hot" | "installed" | undefined>;
  /** Shows a project file in REDcode's Project view. */
  revealInProject?(file: string): Promise<boolean>;
  /** Opens a game path or a file on disk in REDcode's editor; a .mesh with its 3D view. */
  openFile?(target: string): Promise<void>;
  /** A sound's audio in a form a webview decodes; a .wem game path comes back as Ogg Vorbis. */
  sound?(ref: { path: string }): Promise<{ data: Uint8Array; mime: string }>;
  /** A GLB in REDcode's 3D view under a title of its own (REDcode #29, 0.10.15); `partActions` after 0.10.20 (REDcode #57). */
  openModel?(file: string, options?: { title?: string; partActions?: { id: string; label: string }[]; /** False: an open tab stays where it is (REDcode #66). */ reveal?: boolean }): Promise<void>;
  /** A window reload brought back a tab EDGEfab opened with openModel (REDcode #66, after 0.10.20). */
  onModelRestored?(listener: (e: { file: string }) => void): vscode.Disposable;
  /** The models EDGEfab has open in openModel's tabs. */
  openModels?(): string[];
  /** Loops on a model opened with openModel: a part, or the whole, spins, swings, bobs or slides (REDcode #68, after 0.10.20). */
  setModelMotions?(file: string, motions: ViewMotions | null): Promise<void>;
  /** Closes the tabs openModel opened for a file or every file under a folder; answers how many. */
  closeModel?(fileOrFolder: string): Promise<number> | number;
  /** A part action picked on a model this extension opened (REDcode #57). */
  onPartAction?(listener: (e: PartAction) => void): vscode.Disposable;
}

/** REDcode's pick of a part action (its docs/api.md, "Actions on a clicked part"). */
interface PartAction {
  file: string;
  action: string;
  material: string;
  submesh: number;
  lod: number;
  point: { x: number; y: number; z: number };
  space: "gltf" | "game";
  appearance?: string;
}

/** REDcode's API, only when REDcode is already active (activating it here could race its own start). */
function redcode(): REDcodeApi | undefined {
  const ext = vscode.extensions.getExtension<REDcodeApi>(RedcodeId);
  const api = ext?.isActive ? ext.exports : undefined;
  return api?.apiVersion === 1 ? api : undefined;
}

/** REDcode's Pack and Play (its button's name), under whichever name this REDcode has. */
function packAndPlay(): (() => Promise<unknown>) | undefined {
  const api = redcode();
  const run = api?.packAndPlay ?? api?.packAndTry;
  return run ? () => run.call(api) : undefined;
}

const EdgematId = "edgemodders.edgemat";
const hasEdgemat = () => !!vscode.extensions.getExtension(EdgematId);

/** The message button that shows a project file: in REDcode's Project view when REDcode can, else in the file explorer. */
const revealLabel = () => (typeof redcode()?.revealInProject === "function" ? "Reveal in REDcode" : "Reveal Entity");
async function revealInProject(file: string): Promise<void> {
  const api = redcode();
  const shown = typeof api?.revealInProject === "function" ? await api.revealInProject(file).catch(() => false) : false;
  if (!shown) void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
}

/** A project mesh on EDGEmat's Desk, one row per part, where a part takes a game surface or material. */
async function openInEdgemat(meshFile: string): Promise<void> {
  if (!hasEdgemat()) {
    const pick = await vscode.window.showInformationMessage("EDGEfab: a part's material is changed in EDGEmat, which isn't installed.", "Find EDGEmat");
    if (pick) void vscode.commands.executeCommand("workbench.extensions.search", EdgematId);
    return;
  }
  try {
    await vscode.commands.executeCommand("edgemat.openMesh", vscode.Uri.file(meshFile));
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: EDGEmat couldn't open ${path.basename(meshFile)}: ${message(e)}`);
  }
}

/** A Desk prop's mesh in a project: found by the record Add to Project left there (`<name>.edgefab.json`, the Desk item's id). */
function meshInProject(project: ProjectFolders, folder: string): string | undefined {
  let id: unknown;
  try {
    id = JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8")).id;
  } catch {
    return undefined;
  }
  if (typeof id !== "string" || !id) return undefined;
  const walk = (dir: string, depth: number): string | undefined => {
    let names: fs.Dirent[];
    try {
      names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return undefined;
    }
    for (const d of names) {
      if (!d.isFile() || !d.name.toLowerCase().endsWith(".edgefab.json")) continue;
      try {
        const r = JSON.parse(fs.readFileSync(path.join(dir, d.name), "utf8"));
        const file = r?.asset?.id === id && typeof r.mesh === "string" ? path.join(project.archive, ...r.mesh.split("\\")) : undefined;
        if (file && fs.existsSync(file)) return file;
      } catch {
        // not a record
      }
    }
    if (depth > 0) for (const d of names) if (d.isDirectory()) {
      const hit = walk(path.join(dir, d.name), depth - 1);
      if (hit) return hit;
    }
    return undefined;
  };
  return walk(project.raw, 6);
}

let output: vscode.OutputChannel;
let extensionUri: vscode.Uri | undefined;
let deskView: DeskView;
let libraryView: LibraryView;
const log = (line: string) => output.appendLine(`${new Date().toLocaleTimeString()} ${line}`);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Asks once whether the modder's Tripo plan is paid or free, from Tripo's terms (5.2), and keeps the answer. */
async function askTripoPlan(): Promise<TripoPlan | undefined> {
  const current = readSettings().tripoPlan;
  const picked = await vscode.window.showQuickPick(
    [
      { label: "$(pass) Paid plan", description: current === "paid" ? "(now)" : "", detail: "Pro, Advanced, Premium or bought API credits: the models are yours to use, change and release in mods.", plan: "paid" as const },
      { label: "$(warning) Free plan", description: current === "free" ? "(now)" : "", detail: "Tripo keeps all rights to the models, so they can't go in a released mod. EDGEfab marks them so.", plan: "free" as const },
      { label: "$(link-external) Read Tripo's terms", detail: "https://www.tripo3d.ai/terms (section 5.2)", plan: "terms" as const },
    ],
    { title: "EDGEfab: which Tripo plan is your key on?", placeHolder: "Each model records it, and the packed mod's credits will say it", ignoreFocusOut: true },
  );
  if (!picked) return undefined;
  if (picked.plan === "terms") {
    void vscode.env.openExternal(vscode.Uri.parse("https://www.tripo3d.ai/terms"));
    return undefined;
  }
  writeSettings({ tripoPlan: picked.plan });
  void vscode.window.showInformationMessage(
    picked.plan === "paid" ? "EDGEfab: Tripo plan set to paid. Models you make are yours to use in mods." : "EDGEfab: Tripo plan set to free. Models you make are marked as Tripo's: they can't go in a released mod.",
  );
  return picked.plan;
}

function report(made: MadeModel): void {
  const p = made.prepared;
  log(`Made ${made.name} in ${made.folder}`);
  log(`  ${p.size.height.toFixed(2)} m tall, ${p.size.width.toFixed(2)} × ${p.size.depth.toFixed(2)} m`);
  for (const s of p.submeshes) log(`  ${s.name}: ${s.triangles} triangles, ${s.vertices} vertices`);
  for (const t of p.textures) log(`  ${t.slot}: ${t.file}`);
  for (const n of p.notes) log(`  Note: ${n}`);
  if (made.blender) for (const line of describeReport(made.blender)) log(`  Blender: ${line}`);
}

/** blender.exe: EDGEfab's Blender Path, else REDcode's, else found as REDcode finds it. Kept in EDGEfab's shared
 *  settings, so the MCP server uses the same one. */
async function blenderPath(): Promise<string | undefined> {
  const configured = vscode.workspace.getConfiguration("edgefab").get<string>("blenderPath")?.trim() || vscode.workspace.getConfiguration("redcode").get<string>("blenderPath")?.trim();
  const found = await findBlender(configured || undefined);
  if (found && readSettings().blender !== found) writeSettings({ blender: found });
  return found;
}

/** Make a prop from a model file on disk: a GLB, or a .blend, .fbx or .obj through Blender. */
async function makeFromFile(file: string, view: DeskView): Promise<void> {
  if (!ModelExtensions.includes(path.extname(file).toLowerCase() as (typeof ModelExtensions)[number])) {
    void vscode.window.showWarningMessage(`EDGEfab: Make a Prop takes ${ModelExtensions.join(", ")} files.`);
    return;
  }
  let blender: string | undefined;
  if (needsBlender(file)) {
    blender = await blenderOrSay(`EDGEfab opens ${path.extname(file)} files with Blender`);
    if (!blender) return;
  }
  await make((progress) => makeModel({ from: "file", file }, { version: __VERSION__, onProgress: progress, blender }), view);
}

/**
 * Open in EDGEfab on REDcode's 3D view of a model (its tab's button): a GLB or glTF becomes a prop on the Desk, a game
 * mesh opens there as a game prop. A model that is the Desk's or the Library's own isn't made again.
 */
async function openFromEditor(arg: unknown, view: DeskView): Promise<void> {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined;
  const uri = arg instanceof vscode.Uri ? arg : tab?.uri;
  if (!uri || !/\.(mesh|glb|gltf)$/i.test(uri.path)) {
    void vscode.window.showWarningMessage("EDGEfab: open a GLB or a game mesh in REDcode's 3D view first.");
    return;
  }
  await vscode.commands.executeCommand("edgefab.desk.focus");
  if (/\.mesh$/i.test(uri.path)) return openGameProp(view, meshTargetOf(uri));
  const file = uri.fsPath;
  const own = listDesk().find((e) => isInside(file, e.folder));
  if (own) {
    void vscode.window.showInformationMessage(`EDGEfab: this is ${own.name}, on your Desk already.`);
    return;
  }
  const root = libraryRoot();
  const kept = root && isInside(file, root) ? libraryAssets(root, "prop").find((a) => isInside(file, a.folder)) : undefined;
  if (kept) return libraryEdit(kept);
  await makeFromFile(file, view);
}

/**
 * Open a Game Car (FVa): by its name in the game ("Type-66 Jen Rowley", a pick from the game's Vehicle records), onto
 * the Desk with every look it has, one shown whole in 3D with its materials as EDGEmat's core renders them.
 */
async function openGameCar(view: DeskView): Promise<void> {
  try {
    const words = await vscode.window.showInputBox({
      title: "Open a game car in EDGEfab",
      prompt: "Its name in the game, such as Type-66 Jen Rowley, Quadra Turbo-R or Thorton Galena",
      ignoreFocusOut: true,
    });
    if (!words?.trim()) return;
    const found = await withBridge("EDGEfab: looking for the car", (call, step) => {
      step("reading the game's cars (TweakDB)");
      return findVehicles(call, words);
    });
    if (!found.length) {
      void vscode.window.showWarningMessage(`EDGEfab found no car called "${words}". Try fewer words, such as the maker or the model (Quadra, Type-66).`);
      return;
    }
    const pick = await vscode.window.showQuickPick(
      found.map((f) => ({ label: f.title, description: f.look ? `look ${f.look}` : "its default look", detail: f.record, f })),
      { title: `${found.length} car${found.length === 1 ? "" : "s"} for "${words}"`, placeHolder: "Pick the car to open on the Desk", matchOnDescription: true, matchOnDetail: true, ignoreFocusOut: true },
    );
    if (!pick) return;
    const opened = await withBridge(`EDGEfab: opening ${pick.f.title}`, (call, step) => openVehicle({ record: pick.f.record, call, version: __VERSION__, log: step }));
    log(`Opened ${opened.vehicle.title} (${opened.vehicle.record}) on the Desk as ${opened.name}: ${opened.vehicle.looks.length} looks, ${opened.parts} parts in ${opened.look}`);
    for (const n of opened.notes) log(`  Note: ${n}`);
    view.refresh();
    const shown = readVehicleItem(opened.folder);
    const look = shown.looks.find((l) => l.name === shown.shown)!;
    const lib =
      opened.library === "built"
        ? " It built EDGEmat's material library first, once, for the paint."
        : opened.library === "missing"
          ? ` ${opened.notes.find((n) => n.startsWith("EDGEmat's material library")) ?? ""}`
          : "";
    const go = await (opened.library === "missing" ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab put ${opened.vehicle.title} on the Desk: ${opened.vehicle.looks.length} looks, ${plainLook(look)} shown (${opened.parts} parts). The game's files stay as they are.${lib}`,
      "Open in 3D",
      "Switch Look...",
    );
    if (go === "Open in 3D") await openIn3D(opened.view);
    if (go === "Switch Look...") await switchCarLook(opened.folder, view);
  } catch (e) {
    log(`Open a Game Car failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick === "Show Log") output.show();
  }
}

/** Switch Look on a car on the Desk: another of its looks drawn whole; the meshes it shares with the last are kept. */
async function switchCarLook(folder: string, view: DeskView): Promise<void> {
  try {
    const v = readVehicleItem(folder);
    const pick = await vscode.window.showQuickPick(
      v.looks.map((l) => ({
        label: plainLook(l),
        description: [l.made ? "yours" : "", l.name === v.shown ? "shown now" : "", l.name === v.look && v.record ? "the look it spawns with" : ""].filter(Boolean).join(", "),
        detail: `${l.name}: ${l.parts.filter((p) => !p.off).length} parts`,
        look: l.name,
      })),
      { title: `${v.title}: ${v.looks.length} looks`, placeHolder: "Pick the look to see", matchOnDetail: true, ignoreFocusOut: true },
    );
    if (!pick) return;
    await releaseFolder(folder);
    const r = await withBridge(`EDGEfab: drawing ${pick.label}`, (call, step) => showLook(folder, pick.look, { call, log: step }));
    log(`${v.title}: showing ${r.look}, ${r.parts} parts (${r.rendered} with the game's materials)`);
    for (const n of r.notes) log(`  Note: ${n}`);
    view.refresh();
    await openIn3D(r.view);
    const missing = r.library === "missing" ? r.notes.find((n) => n.startsWith("EDGEmat's material library")) : undefined;
    if (missing) void vscode.window.showWarningMessage(`EDGEfab: ${missing}`);
  } catch (e) {
    log(`Switch Look failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick === "Show Log") output.show();
  }
}

/** A failed car command: said in plain words, the log one click away. */
async function carFailed(what: string, e: unknown): Promise<void> {
  log(`${what} failed: ${message(e)}`);
  const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
  if (pick === "Show Log") output.show();
}

/** Draws a car's look again after a change and opens it in 3D; offers another change. */
async function drawCarLook(folder: string, look: string, done: string[], notes: string[], view: DeskView): Promise<void> {
  await releaseFolder(folder);
  const r = await withBridge(`EDGEfab: drawing ${plainLook(findLook(readVehicleItem(folder), look)!)}`, (call, step) => showLook(folder, look, { call, log: step }));
  for (const n of [...notes, ...r.notes]) log(`  Note: ${n}`);
  view.refresh();
  await openIn3D(r.view);
  const said = notes.filter((n) => !/^The colors are EDGEmat's/.test(n));
  const again = await vscode.window.showInformationMessage(
    `EDGEfab: ${done.length ? done.join("; ") : "nothing changed"}.${said.length ? ` ${said.join(" ")}` : ""}`,
    "Change Again...",
  );
  if (again) await changeCarLook(folder, view, look);
}

/**
 * Change Look on a car on the Desk (FVa2): a look of the modder's own, made from one of the game's (New Look from
 * This One), then changed: its paint by words through EDGEmat's core, the paint like another look, a part's
 * appearance, stickers, stripes and decals on or off, parts on or off. The game's looks stay as they are.
 */
async function changeCarLook(folder: string, view: DeskView, lookName?: string): Promise<void> {
  try {
    let v = readVehicleItem(folder);
    const shown = findLook(v, v.shown) ?? v.looks[0];
    let look = lookName ? findLook(v, lookName) : undefined;
    if (!look?.made) {
      const own = ownLooks(v);
      type Pick = vscode.QuickPickItem & { look?: string; from?: string; other?: boolean };
      const items: Pick[] = [
        ...own.map((l) => ({ label: plainLook(l), description: `yours, from ${plainLook(v.looks.find((x) => x.name === l.made!.from) ?? l)}${l.name === v.shown ? ", shown now" : ""}`, detail: lookChanges(v, l.name).join("; ") || "no changes yet", look: l.name })),
        { label: `$(add) New Look from ${plainLook(shown)}...`, description: "the look shown now", from: shown.name },
        { label: "$(add) New Look from Another Look...", other: true },
      ];
      // With no look of the modder's yet, straight to a new look from the one shown (EDGEweb's run of 2026-12-14 found
      // "Start the new look from" asked first: the index pointed one past it).
      const pick = own.length
        ? await vscode.window.showQuickPick(items, { title: `${v.title}: which look to change?`, placeHolder: "The game's looks stay as they are: change one of yours, or make one from a look of the game's", ignoreFocusOut: true })
        : items[0];
      if (!pick) return;
      if (pick.look) look = findLook(v, pick.look);
      else {
        let from = pick.from;
        if (pick.other) {
          const f = await vscode.window.showQuickPick(
            v.looks.map((l) => ({ label: plainLook(l), description: l.made ? "yours" : l.name === v.look && v.record ? "the look it spawns with" : "", look: l.name })),
            { title: "Start the new look from", ignoreFocusOut: true },
          );
          if (!f) return;
          from = f.look;
        }
        const title = await vscode.window.showInputBox({
          title: `A new look of ${v.title}, from ${plainLook(findLook(v, from!)!)}`,
          prompt: "Its name, such as Night Rider. The game's looks stay as they are.",
          ignoreFocusOut: true,
          validateInput: (s) => (!s.trim() ? "Give it a name." : v.looks.some((l) => plainLook(l).toLowerCase() === s.trim().toLowerCase()) ? "The car has a look by that name already." : undefined),
        });
        if (!title?.trim()) return;
        look = newLook({ folder, from: from!, title });
        log(`${v.title}: new look ${look.made!.title} (${look.name}) from ${look.made!.from}`);
        v = readVehicleItem(folder);
      }
    }
    if (!look) return;
    const name = look.name;
    type What = vscode.QuickPickItem & { id: string };
    // In REDcode's open project already: it can come out again.
    const open = redcode()?.project?.();
    const openFolders = open ? projectFolders(open.dir) : undefined;
    const inProject = !!openFolders && carLooksInProject(openFolders).some((l) => l.ent === v.ent && l.look === name);
    const whats: What[] = [
      { label: inProject ? "$(package) Add to Project Again..." : "$(package) Add to Project...", description: inProject ? `in ${openFolders!.name}: carry the changes over` : "a car of its own in the game, the game's files left as they are", id: "project" },
      ...(inProject ? [{ label: "$(discard) Take Out of the Project...", description: `out of ${openFolders!.name}`, id: "unproject" }] : []),
      { label: "$(paintcan) Paint...", description: "a color or surface, in words", id: "paint" },
      { label: "$(symbol-color) Paint Like Another Look...", description: "the game's paint jobs", id: "like" },
      { label: "$(layers) Another Appearance on a Part...", description: "what one part shows", id: "appearance" },
      { label: "$(eye-closed) Stickers, Stripes and Decals...", description: "on or off, on the whole car or one part", id: "pieces" },
      { label: "$(eye) Parts On or Off...", id: "parts" },
      { label: "$(flame) Weather the Paint...", description: "rust, grime and dust, in place of the paint's own dust", id: "weather" },
      ...(look.weathering?.length ? [{ label: "$(discard) Take the Weathering Off", id: "unweather" }] : []),
      { label: "$(tag) Put a Decal On...", description: "one of the game's decals on a part", id: "decal" },
      ...(look.decals?.length ? [{ label: "$(discard) Take a Decal Off...", id: "undecal" }] : []),
      ...(look.paints?.some((p) => p.changes.length) ? [{ label: "$(discard) Paint Back as the Game Has It", id: "unpaint" }] : []),
      { label: `$(history) Start Over from ${plainLook(v.looks.find((l) => l.name === look!.made!.from) ?? look)}`, description: "every change undone", id: "reset" },
    ];
    const what = await vscode.window.showQuickPick(whats, { title: `${v.title}: change ${plainLook(look)}`, placeHolder: lookChanges(v, name).join("; ") || "No changes yet", ignoreFocusOut: true });
    if (!what) return;
    if (what.id === "project") return await addCarLookToProject(folder, look.name);
    if (what.id === "unproject") {
      const sure = await vscode.window.showWarningMessage(`Take ${plainLook(look)} out of ${openFolders!.name}? Its files there go; the look stays on the Desk.`, { modal: true }, "Take Out");
      if (!sure) return;
      const r = await withBridge("EDGEfab: taking the look out", (call) => removeCarLook(openFolders!, folder, name, call));
      log(`${v.title}, ${plainLook(look)}: out of ${openFolders!.name} (${r.removed.length} files)`);
      void vscode.window.showInformationMessage(`EDGEfab: ${plainLook(look)} is out of ${openFolders!.name}: ${r.removed.length} files gone. It stays on the Desk.`);
      return;
    }
    const parts = look.parts;
    const pickPart = async (title: string, only?: (p: VehiclePart) => boolean) => {
      const order = ["body", "glass", "wheels", "lights", "interior", "extras"];
      const list = parts.filter((p) => !p.off && (!only || only(p))).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
      const p = await vscode.window.showQuickPick(list.map((x) => ({ label: x.name, description: `${x.group}, shows ${x.appearance}`, detail: path.win32.basename(x.mesh), part: x.name })), { title, matchOnDetail: true, ignoreFocusOut: true });
      return p?.part;
    };
    let result: { changed: string[]; notes: string[] } | undefined;
    if (what.id === "paint") {
      const paints = await withBridge("EDGEfab: reading the paints", (call, step) => lookPaints(call, folder, name, step));
      if (!paints.length) {
        void vscode.window.showWarningMessage(`EDGEfab: no part of ${plainLook(look)} wears a layered paint to change.`);
        return;
      }
      // A paint's twins (the doors' special_ext_01b beside the body's special_ext_01) change with it: one row for them.
      const shownPaints = paints.filter((x, i) => !paints.slice(0, i).some((y) => paintStem(y.setup) === paintStem(x.setup)));
      const twinsOf = (x: (typeof paints)[number]) => paints.filter((y) => y !== x && paintStem(y.setup) === paintStem(x.setup));
      const p = await vscode.window.showQuickPick(
        shownPaints.map((x, i) => {
          const twins = twinsOf(x);
          const parts = [...new Set([...x.parts, ...twins.flatMap((t) => t.parts)])];
          return {
            label: `${i === 0 ? "$(star) " : ""}${path.win32.basename(x.setup, ".mlsetup").replace(/_/g, " ")}`,
            description: `${x.changed ? "changed, " : ""}${parts.length} part${parts.length === 1 ? "" : "s"}${twins.length ? `, with ${twins.map((t) => path.win32.basename(t.setup, ".mlsetup").replace(/_/g, " ")).join(", ")}` : ""}`,
            detail: parts.join(", "),
            x,
          };
        }),
        { title: "Which paint? The parts that wear it change together", placeHolder: "The first is the body's", matchOnDetail: true, ignoreFocusOut: true },
      );
      if (!p) return;
      const l = await vscode.window.showQuickPick(
        p.x.layers.map((y, i) => ({ label: `${i === 0 ? "The main color: " : ""}${y.weathering ? `Weathering, ${y.weathering}: ` : ""}${y.color ?? "no color"} ${y.surface}`, description: `layer ${y.index}${y.share !== undefined ? `, ${Math.round(y.share * 100)}% of it` : ""}`, layer: y.index })),
        { title: "Which layer? Biggest first", ignoreFocusOut: true },
      );
      if (!l) return;
      const kind = await vscode.window.showQuickPick(
        [{ label: "Color...", id: "color" }, { label: "Surface...", description: "what it is made of: car paint, chrome, matte plastic", id: "surface" }],
        { title: "Change its", ignoreFocusOut: true },
      );
      if (!kind) return;
      const said = await vscode.window.showInputBox({
        title: kind.id === "color" ? "The new color" : "The new surface",
        prompt: kind.id === "color" ? "In words (dark blue, matte black), or #rrggbb. The surface's closest color is used." : "In words, such as car paint glossy, chrome, plastic matte",
        ignoreFocusOut: true,
      });
      if (!said?.trim()) return;
      result = await withBridge("EDGEfab: changing the paint", (call, step) => paintLook({ folder, look: name, paint: p.x.setup, layer: l.layer, words: { [kind.id]: said.trim() }, call, log: step }));
    } else if (what.id === "like") {
      const o = await vscode.window.showQuickPick(
        v.looks.filter((x) => x.name !== name).map((x) => ({ label: plainLook(x), description: x.made ? "yours" : "", look: x.name })),
        { title: "Paint it like", placeHolder: "Every part shows what it shows in that look", ignoreFocusOut: true },
      );
      if (!o) return;
      result = await changeLook(folder, name, { what: "like", look: o.look });
    } else if (what.id === "appearance") {
      const part = await pickPart("Which part?");
      if (!part) return;
      const pp = await withBridge("EDGEfab: reading the part", (call) => partPieces(call, folder, name, part));
      const a = await vscode.window.showQuickPick(
        pp.appearances.map((x) => ({ label: x, description: x === pp.appearance ? "shown now" : "" })),
        { title: `${part}: its mesh's appearances`, placeHolder: "Other parts on the same mesh follow", ignoreFocusOut: true },
      );
      if (!a || a.label === pp.appearance) return;
      result = await withBridge("EDGEfab: changing the part", (call) => changeLook(folder, name, { what: "appearance", part, appearance: a.label }, call));
    } else if (what.id === "pieces") {
      const order = ["body", "glass", "wheels", "lights", "interior", "extras"];
      const where = await vscode.window.showQuickPick(
        [
          { label: "$(car) The Whole Car", description: "every part that has them", part: "" },
          ...parts.filter((p) => !p.off && (p.group === "body" || p.group === "extras")).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map((x) => ({ label: x.name, description: `${x.group}, shows ${x.appearance}`, detail: path.win32.basename(x.mesh), part: x.name })),
        ],
        { title: "Whose stickers, stripes or decals?", matchOnDetail: true, ignoreFocusOut: true },
      );
      if (!where) return;
      const part = where.part || undefined;
      const optional = part
        ? await withBridge("EDGEfab: reading the part", async (call) => {
            const pp = await partPieces(call, folder, name, part);
            return pp.pieces.filter((x) => x.optional).map((x) => ({ kind: x.kind, on: x.on, description: x.materials.join(", ") }));
          })
        : await withBridge("EDGEfab: reading the car's pieces", async (call) =>
            (await lookPieces(call, folder, name)).pieces.map((x) => ({ kind: x.kind, on: x.on, description: `on ${x.parts.slice(0, 4).join(", ")}${x.parts.length > 4 ? `, and ${x.parts.length - 4} more` : ""}` })),
          );
      if (!optional.length) {
        void vscode.window.showInformationMessage(`EDGEfab: ${part ?? plainLook(look)} has no stickers, stripes or decals.`);
        return;
      }
      const picked = await vscode.window.showQuickPick(
        optional.map((x) => ({ label: x.kind, description: x.description, picked: x.on, piece: x.kind })),
        { title: `${part ?? "The whole car"}: the pieces that show (ticked)`, canPickMany: true, ignoreFocusOut: true },
      );
      if (!picked) return;
      const on = new Set(picked.map((x) => x.piece));
      result = { changed: [], notes: [] };
      await withBridge("EDGEfab: changing the pieces", async (call) => {
        for (const x of optional) {
          if (x.on === on.has(x.kind)) continue;
          const r = await changeLook(folder, name, { what: "pieces", ...(part ? { part } : {}), pieces: x.kind, on: on.has(x.kind) }, call);
          result!.changed.push(...r.changed);
          result!.notes.push(...r.notes);
        }
      });
    } else if (what.id === "parts") {
      const order = ["body", "glass", "wheels", "lights", "interior", "extras"];
      const picked = await vscode.window.showQuickPick(
        [...parts].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map((x) => ({ label: x.name, description: x.group, picked: !x.off, part: x.name })),
        { title: `${plainLook(look)}: the parts that show (ticked)`, canPickMany: true, ignoreFocusOut: true },
      );
      if (!picked) return;
      const on = new Set(picked.map((x) => x.part));
      result = { changed: [], notes: [] };
      for (const x of parts) {
        if (!x.off === on.has(x.name)) continue;
        const r = await changeLook(folder, name, { what: "part", part: x.name, on: on.has(x.name) });
        result.changed.push(...r.changed);
      }
    } else if (what.id === "weather") {
      result = await weatherCarPaint(folder, name);
      if (!result) return;
    } else if (what.id === "decal") {
      result = await decalCarPart(folder, name, parts);
      if (!result) return;
    } else if (what.id === "undecal") {
      const d = await vscode.window.showQuickPick(
        [...(look.decals ?? []).map((x) => ({ label: x.title, description: `on the ${x.partName}, ${x.side}`, id: x.id })), ...((look.decals?.length ?? 0) > 1 ? [{ label: "All of them", description: "", id: "all" }] : [])],
        { title: "Take which decal off?", ignoreFocusOut: true },
      );
      if (!d) return;
      result = undecalCar(folder, name, d.id);
    } else if (what.id === "unweather") {
      result = await withBridge("EDGEfab: taking the weathering off", (call) => unweatherCar(folder, name, call));
    } else if (what.id === "unpaint") {
      result = unpaintLook(folder, name);
    } else {
      const sure = await vscode.window.showWarningMessage(`Start ${plainLook(look)} over? Every change to it is undone; the look stays, as ${look.made!.from} is.`, { modal: true }, "Start Over");
      if (!sure) return;
      result = await changeLook(folder, name, { what: "reset" });
    }
    log(`${v.title}, ${plainLook(look)}: ${result.changed.join("; ") || "nothing changed"}`);
    await drawCarLook(folder, name, result.changed, result.notes, view);
  } catch (e) {
    await carFailed("Change Look", e);
  }
}

/**
 * Add to Project, for one of the modder's car looks (FVa3): the project (REDcode's open one, else picked), the car's
 * name in the game, then the files written. The game's files stay as they are: ArchiveXL patches and a TweakXL record.
 */
async function addCarLookToProject(folder: string, name: string): Promise<void> {
  try {
    const v = readVehicleItem(folder);
    const look = findLook(v, name)!;
    const project = await pickProject();
    if (!project) return;
    let title = carLookTitle(v, look);
    if (v.record) {
      const said = await vscode.window.showInputBox({
        title: `${plainLook(look)} in the game`,
        prompt: "Its name in the game, as V's cars show it",
        value: title,
        ignoreFocusOut: true,
        validateInput: (s) => (!s.trim() ? "Give it a name." : undefined),
      });
      if (!said?.trim()) return;
      title = said.trim();
    }
    const r = await withBridge(`EDGEfab: adding ${plainLook(look)} to ${project.name}`, (call, step) =>
      addCarLook({ folder, look: name, project, call, title, unlock: vscode.workspace.getConfiguration("edgefab").get<boolean>("unlockCars") ?? true, log: step }),
    );
    log(`${v.title}, ${plainLook(look)}: ${r.replaced ? "added again" : "added"} to ${project.name}: ${r.app}, ${r.patches.length} patch meshes, ${r.decals.length} decals${r.record ? `, ${r.record}` : ""}`);
    for (const n of r.notes) log(`Note: ${n}`);
    const what = r.record ? `the car ${r.record} ("${r.title}")` : `the look ${r.appearance} of ${v.ent}`;
    const actions = [...(packAndPlay() ? ["Pack and Play"] : []), revealLabel()];
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab: ${plainLook(look)} is in ${project.name} as ${what}. ${r.patches.length ? `${r.patches.length} game meshes take its paint through ArchiveXL; ` : ""}needs ArchiveXL and TweakXL${r.unlock ? ", and redscript, whose script makes it V's when a save loads" : ""}.`,
      ...actions,
    );
    if (pick === "Pack and Play") await packAndPlay()?.();
    if (pick === revealLabel()) await revealInProject(path.join(project.archive, ...r.app.split("\\")));
  } catch (e) {
    await carFailed("Add to Project", e);
  }
}

/**
 * Weather the Paint, on a look of the modder's own: which paint (the body's first), the kinds or a recipe (as Weather
 * a Part asks), how much. A car's paint has no room for new layers, so each kind takes over one of its own dust layers.
 */
async function weatherCarPaint(folder: string, name: string): Promise<{ changed: string[]; notes: string[] } | undefined> {
  const paints = await withBridge("EDGEfab: reading the paints", (call) => carPaintsToWeather(call, folder, name));
  const roomy = paints.filter((p) => p.slots.length);
  if (!roomy.length) {
    void vscode.window.showWarningMessage(
      `EDGEfab: no paint on this look has dust or grime layers of its own to turn into weathering${paints.length ? ` (${paints.map((p) => p.paint).join("; ")})` : ""}. A car's paint can't take new layers here: weathering it waits for a later step.`,
    );
    return undefined;
  }
  const paint =
    roomy.length === 1
      ? roomy[0]
      : (
          await vscode.window.showQuickPick(
            roomy.map((p, i) => ({ label: `${i === 0 ? "$(star) " : ""}${p.paint}`, description: `room for ${p.slots.length}${p.weathering ? ", weathered" : ""}`, detail: p.parts.join(", "), p })),
            { title: "Which paint? Every panel that wears it is weathered together", placeHolder: "The first is the body's", matchOnDetail: true, ignoreFocusOut: true },
          )
        )?.p;
  if (!paint) return undefined;
  const room = paint.slots.length;
  type How = vscode.QuickPickItem & { recipe?: WeatheringRecipe };
  const recipes = allRecipes(libraryRoot());
  const how = await vscode.window.showQuickPick<How>(
    [
      { label: "$(list-selection) Pick the kinds...", detail: `Rusty edges, grime, dust, worn edges and more: up to ${room}, one in place of each of the paint's own ${paint.slots.map((s) => s.was).join(" and ")}` },
      ...(recipes.some((r) => r.from === "library") ? [{ label: "Your recipes", kind: vscode.QuickPickItemKind.Separator }] : []),
      ...recipes.filter((r) => r.from === "library").map((r) => ({ label: `$(library) ${r.title}`, description: describeWeathering(r), detail: r.kinds.length > room ? `its first ${room} kind${room === 1 ? "" : "s"} only` : r.rel, recipe: r })),
      { label: "Starter recipes", kind: vscode.QuickPickItemKind.Separator },
      ...recipes.filter((r) => r.from === "starter").map((r) => ({ label: `$(beaker) ${r.title}`, description: describeWeathering(r), detail: r.kinds.length > room ? `${r.detail}; its first ${room} kind${room === 1 ? "" : "s"} only` : r.detail, recipe: r })),
    ],
    { title: `EDGEfab: how to weather ${paint.paint}?`, matchOnDescription: true, ignoreFocusOut: true },
  );
  if (!how) return undefined;
  let kinds: string[] | undefined;
  let amount: number | undefined;
  if (!how.recipe) {
    const picked = await vscode.window.showQuickPick(
      WeatherPresets.map((r) => ({ label: r.label, detail: r.detail, id: r.id, picked: r.id === "rusty-edges" || (room > 1 && r.id === "dust") })),
      { title: `EDGEfab: what weathering? Up to ${room}, in this order`, canPickMany: true, ignoreFocusOut: true },
    );
    if (!picked?.length) return undefined;
    if (picked.length > room) {
      void vscode.window.showWarningMessage(`EDGEfab: this paint has room for ${room} kind${room === 1 ? "" : "s"} of weathering (its own ${paint.slots.map((s) => s.was).join(" and ")}): pick ${room} or fewer.`);
      return undefined;
    }
    const much = await vscode.window.showQuickPick(
      WeatherAmounts.map((a) => ({ label: a.label, amount: a.amount as number, picked: a.amount === DefaultWeatherAmount })),
      { title: "EDGEfab: how much?", ignoreFocusOut: true },
    );
    if (!much) return undefined;
    kinds = picked.map((k) => k.id);
    amount = much.amount;
  }
  return withBridge("EDGEfab: weathering the paint (a minute or two)", (call, step) =>
    weatherCar({ folder, look: name, paint: paint.mask, kinds, recipe: how.recipe?.id, libraryRoot: libraryRoot(), amount, call, log: step, version: __VERSION__ }),
  );
}

/** Put a Decal On, on a look of the modder's own: a part, one of the game's decals, the side and spot, its size. */
async function decalCarPart(folder: string, name: string, parts: VehiclePart[]): Promise<{ changed: string[]; notes: string[] } | undefined> {
  const order = ["body", "extras", "glass", "lights", "wheels"];
  const part = await vscode.window.showQuickPick(
    parts.filter((p) => !p.off && order.includes(p.group)).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map((x) => ({ label: x.name, description: x.group, detail: path.win32.basename(x.mesh), part: x.name })),
    { title: "Which part gets the decal?", placeHolder: "The doors, hood and trunk are parts of their own: the body has openings where they sit", matchOnDetail: true, ignoreFocusOut: true },
  );
  if (!part) return undefined;
  let decals;
  try {
    decals = await withBridge("EDGEfab: the game's decals", (call, step) => gameDecals(call, { log: step }));
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: the game's decals couldn't be read: ${message(e)}`);
    return undefined;
  }
  const Kinds: Record<string, string> = { picture: "a picture", recolor: "a picture, colored by the game", bumps: "dents and edges only", parallax: "a picture with depth", glow: "a glowing picture" };
  const decal = await vscode.window.showQuickPick(
    decals.map((d) => ({ label: d.title, description: d.group, detail: `${Kinds[d.kind] ?? d.kind}${d.width && d.height ? `, ${d.width}×${d.height}` : ""}: ${d.mi}`, mi: d.mi })),
    { title: `Which of the game's decals? (${decals.length}; type to search)`, matchOnDescription: true, matchOnDetail: true, ignoreFocusOut: true },
  );
  if (!decal) return undefined;
  const top = /hood|trunk|roof/i.test(part.part);
  const side = await vscode.window.showQuickPick(
    [...CarDecalSides].sort((a, b) => (top ? (a.id === "top" ? -1 : b.id === "top" ? 1 : 0) : 0)).map((s) => ({ label: s.label, description: s.detail, id: s.id })),
    { title: `Put it on which side of the ${part.label}?`, ignoreFocusOut: true },
  );
  if (!side) return undefined;
  const spot = await vscode.window.showQuickPick(DecalSpots, { title: "Where on that side, as you look at it?", ignoreFocusOut: true });
  if (!spot) return undefined;
  const sizes = [
    { label: "Small", description: "20 cm across", width: 0.2 as number | undefined },
    { label: "Medium", description: "40 cm across", width: 0.4 as number | undefined },
    { label: "Large", description: "80 cm across", width: 0.8 as number | undefined },
    { label: "Another width...", description: "in centimetres", width: undefined },
  ];
  const size = await vscode.window.showQuickPick(sizes, { title: "How big? (its height follows the picture's shape)", ignoreFocusOut: true });
  if (!size) return undefined;
  let width = size.width;
  if (width === undefined) {
    const cm = await vscode.window.showInputBox({ title: "The decal's width, in centimetres", value: "50", ignoreFocusOut: true, validateInput: (x) => (Number(x) >= 1 && Number(x) <= 1000 ? undefined : "1 to 1000") });
    if (!cm) return undefined;
    width = Number(cm) / 100;
  }
  const r = await withBridge(`EDGEfab: putting ${decal.label} on the ${part.label}`, (call, step) =>
    decalCar({ folder, look: name, part: part.part, decal: decal.mi, side: side.id, at: spot.at, width, call, log: step, version: __VERSION__ }),
  );
  return { changed: [`${r.decal.title} on the ${r.decal.partName} (${r.decal.side}, ${Math.round(r.decal.width * 100)} × ${Math.round(r.decal.height * 100)} cm)`], notes: r.notes.filter((n) => !/^It stays on the Desk/.test(n)) };
}

/** Delete one of the modder's looks of a car on the Desk. */
async function deleteCarLook(folder: string, view: DeskView): Promise<void> {
  try {
    const v = readVehicleItem(folder);
    const own = ownLooks(v);
    if (!own.length) {
      void vscode.window.showInformationMessage(`EDGEfab: ${v.title} has no looks of yours. The game's looks can't be deleted.`);
      return;
    }
    const pick = await vscode.window.showQuickPick(own.map((l) => ({ label: plainLook(l), description: lookChanges(v, l.name).join("; ") || "no changes", look: l.name })), { title: `${v.title}: delete one of your looks`, ignoreFocusOut: true });
    if (!pick) return;
    const sure = await vscode.window.showWarningMessage(`Delete your look ${pick.label} of ${v.title}? Its changes go with it.`, { modal: true }, "Delete");
    if (!sure) return;
    const wasShown = v.shown === pick.look;
    if (wasShown) await releaseFolder(folder);
    const r = deleteLook(folder, pick.look);
    log(`${v.title}: deleted the look ${r.deleted}`);
    view.refresh();
    if (wasShown) {
      const d = await withBridge("EDGEfab: drawing the car", (call, step) => showLook(folder, r.shown, { call, log: step }));
      view.refresh();
      await openIn3D(d.view);
    }
  } catch (e) {
    await carFailed("Delete a Look", e);
  }
}

/** A mesh to open: the game's by its game path, or a copy on disk (with its game path when it is in a project). */
interface MeshTarget {
  mesh?: string;
  file?: string;
}

/** A .mesh on disk; its game path comes from a project's source\archive folder. */
function meshOnDisk(file: string): MeshTarget {
  const p = file.replace(/\//g, "\\");
  const at = p.toLowerCase().indexOf("\\source\\archive\\");
  return at >= 0 ? { mesh: p.slice(at + "\\source\\archive\\".length), file } : { file };
}

/**
 * The mesh a command was given: a row of EDGEfab's Game Assets or Project view, a file (the Explorer, an editor tab),
 * or a row of REDcode's Game Assets ({ file: { name } }) or Project view ({ file }), as Open in EDGEmat takes them.
 */
function meshTargetOf(arg: unknown): MeshTarget | undefined {
  if (arg instanceof vscode.Uri) return arg.scheme === "file" ? meshOnDisk(arg.fsPath) : { mesh: arg.path.replace(/^\//, "").replace(/\//g, "\\") };
  // A plain game path, as another tool may give it (EDGEfab #16).
  if (typeof arg === "string" && arg.trim()) return { mesh: arg.trim().replace(/^[\\/]+/, "").replace(/\//g, "\\").toLowerCase() };
  const game = gameMeshOf(arg);
  if (game) return { mesh: game };
  const own = projectMeshOf(arg);
  if (own) return { mesh: own.mesh, file: own.file };
  const file = (arg as { file?: unknown } | undefined)?.file;
  if (typeof file === "string") return meshOnDisk(file);
  const asset = (file as { name?: unknown } | undefined)?.name;
  return typeof asset === "string" ? { mesh: asset } : undefined;
}

/**
 * Open in EDGEfab on one of the game's props (FMd): by words ("air conditioner", a pick from the game's meshes), or a
 * .mesh file in a project (its game path from source\archive). It goes onto the Desk to weather and put decals on.
 */
async function openGameProp(view: DeskView, target?: MeshTarget): Promise<void> {
  try {
    let { mesh, file } = target ?? {};
    if (target && !(mesh ?? file ?? "").toLowerCase().endsWith(".mesh")) throw new Error("Open in EDGEfab takes a .mesh file.");
    if (!mesh && !file) {
      const words = await vscode.window.showInputBox({
        title: "Open a game prop in EDGEfab",
        prompt: "Words in its file name, such as air conditioner, vending machine or dumpster",
        ignoreFocusOut: true,
      });
      if (!words?.trim()) return;
      const found = await withBridge("EDGEfab: looking in the game's files", (call) => findGameMeshes(call, words));
      if (!found.length) {
        void vscode.window.showWarningMessage(`EDGEfab found no game mesh for "${words}". Try fewer or other words: game file names often join them (airconditioner).`);
        return;
      }
      const pick = await vscode.window.showQuickPick(
        found.map((m) => ({ label: path.win32.basename(m, ".mesh"), description: path.win32.dirname(m), mesh: m })),
        { title: `${found.length} game meshes for "${words}"`, placeHolder: "Pick the prop to open on the Desk", matchOnDescription: true, ignoreFocusOut: true },
      );
      if (!pick) return;
      mesh = pick.mesh;
    }
    if (!mesh && file) {
      void vscode.window.showWarningMessage("EDGEfab opens a .mesh from a project's source\\archive folder (its game path), or one picked from the game: Open a Game Prop... on the Desk.");
      return;
    }
    const opened = await withBridge(`EDGEfab: opening ${path.win32.basename(mesh!)}`, (call, step) => openGameMesh({ mesh: mesh!, file, call, version: __VERSION__, log: step }));
    log(`Opened ${opened.game.mesh} on the Desk as ${opened.name}: ${opened.game.parts.map((p) => `${p.name} (${p.kind}${p.layers ? `, ${p.layers} layers` : ""})`).join(", ")}`);
    view.refresh();
    const parts = opened.prepared.parts?.map((p) => p.name) ?? [];
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab put ${opened.name} on the Desk, from ${file ? "your project's copy" : "the game"}: ${parts.length} part${parts.length === 1 ? "" : "s"} to weather (${parts.join(", ")}), ${opened.prepared.size.height.toFixed(2)} m tall. The game's file stays as it is.`,
      "Weather a Part...",
      "Open in 3D",
    );
    if (pick === "Weather a Part...") {
      const entry = listDesk().find((e) => e.folder === opened.folder);
      if (entry?.prepared) await weatherDeskPart(entry, view);
    }
    if (pick === "Open in 3D") await openGameMeshInRedcode({ mesh: opened.game.mesh, file }, opened.prepared.view);
  } catch (e) {
    log(`Open in EDGEfab failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick) output.show();
  }
}

/** blender.exe, or undefined after saying it isn't found, with Set Blender Path and Get Blender. */
async function blenderOrSay(why: string): Promise<string | undefined> {
  const blender = await blenderPath();
  if (blender) return blender;
  const pick = await vscode.window.showErrorMessage(
    `${why}, and Blender isn't found. Install it from blender.org or Steam, or point EDGEfab's Blender Path setting at blender.exe.`,
    "Set Blender Path",
    "Get Blender",
  );
  if (pick === "Set Blender Path") void vscode.commands.executeCommand("workbench.action.openSettings", "edgefab.blenderPath");
  if (pick === "Get Blender") void vscode.env.openExternal(vscode.Uri.parse("https://www.blender.org/download/"));
  return undefined;
}

/** Fix Mesh: the prop's shape cleaned up by Blender in the background, then prepared again. */
async function fixDeskMesh(entry: DeskEntry, view: DeskView): Promise<void> {
  const blender = await blenderOrSay("EDGEfab fixes meshes with Blender");
  if (!blender) return;
  try {
    const fixed = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEfab: fixing ${entry.title}` }, (progress) =>
      fixMesh(entry.folder, { version: __VERSION__, blender, onProgress: (step) => progress.report({ message: step }) }),
    );
    log(`Fixed ${fixed.name}: ${fixed.said.join(" ")}`);
    for (const n of fixed.notes) log(`  Note: ${n}`);
    view.refresh();
    const pick = await (fixed.notes.length ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab fixed ${entry.title}'s mesh: ${fixed.said.join(" ")}${fixed.notes.length ? ` ${fixed.notes.join(" ")}` : ""} If it's in a project already, Add to Project again to carry it over.`,
      "Open in 3D",
      "Undo Fix",
    );
    if (pick === "Open in 3D") await openIn3D(fixed.prepared.view);
    if (pick === "Undo Fix") await undoDeskFix(entry, view);
  } catch (e) {
    log(`Fix Mesh failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick) output.show();
  }
}

async function undoDeskFix(entry: DeskEntry, view: DeskView): Promise<void> {
  try {
    await undoFix(entry.folder, { version: __VERSION__ });
    view.refresh();
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s mesh is as it was before Fix Mesh. If it's in a project already, Add to Project again to carry it over.`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** Weather a Part: a part, the kinds of weathering, how much, and the look's name; then the masks and a preview. */
async function weatherDeskPart(entry: DeskEntry, view: DeskView): Promise<void> {
  const p = entry.prepared;
  if (!p) return;
  const parts = p.parts?.length ? p.parts.map((x) => ({ label: x.name, description: `${Math.round(x.share * 100)}% of its surface`, part: x.name })) : p.materials.map((m) => ({ label: m, description: "", part: m }));
  const part = parts.length === 1 ? parts[0] : await vscode.window.showQuickPick(parts, { title: `EDGEfab: which part of ${entry.title} to weather?`, ignoreFocusOut: true });
  if (!part) return;
  // Kinds picked one by one, or a recipe: the modder's own from the Library, or a starter.
  type How = vscode.QuickPickItem & { recipe?: WeatheringRecipe };
  const root = libraryRoot();
  const recipes = allRecipes(root);
  const how = await vscode.window.showQuickPick<How>(
    [
      { label: "$(list-selection) Pick the kinds...", detail: "Rusty edges, grime, dust, worn edges and more, one layer each" },
      ...(recipes.some((r) => r.from === "library") ? [{ label: "Your recipes", kind: vscode.QuickPickItemKind.Separator }] : []),
      ...recipes.filter((r) => r.from === "library").map((r) => ({ label: `$(library) ${r.title}`, description: describeWeathering(r), detail: r.rel, recipe: r })),
      { label: "Starter recipes", kind: vscode.QuickPickItemKind.Separator },
      ...recipes.filter((r) => r.from === "starter").map((r) => ({ label: `$(beaker) ${r.title}`, description: describeWeathering(r), detail: r.detail, recipe: r })),
    ],
    { title: `EDGEfab: how to weather ${part.label}?`, matchOnDescription: true, ignoreFocusOut: true },
  );
  if (!how) return;
  const recipe = how.recipe;
  let kindIds: string[];
  let amount: number;
  if (recipe) {
    kindIds = recipe.kinds;
    amount = recipe.amount;
  } else {
    const kinds = await vscode.window.showQuickPick(
      WeatherPresets.map((r) => ({ label: r.label, detail: r.detail, id: r.id, picked: r.id === "rusty-edges" })),
      { title: `EDGEfab: what weathering on ${part.label}? (one layer each, in this order)`, canPickMany: true, ignoreFocusOut: true },
    );
    if (!kinds?.length) return;
    const much = await vscode.window.showQuickPick(
      WeatherAmounts.map((a) => ({ label: a.label, amount: a.amount as number, picked: a.amount === DefaultWeatherAmount })),
      { title: "EDGEfab: how much?", ignoreFocusOut: true },
    );
    if (!much) return;
    kindIds = kinds.map((k) => k.id);
    amount = much.amount;
  }
  // What the weathering lies on: a game surface. The part's own painted texture can't take layers (EDGEmat #22).
  // A recipe's own surface comes first; else the one this part had last time.
  const was = recipe?.base ?? entry.looks?.flatMap((l) => Object.entries(l.parts)).find(([m]) => m === part.part || m.endsWith(`_${part.part}`))?.[1].base;
  const wasWords = recipe?.base ? "the recipe's" : "as last time";
  // A game prop's layered part (FMd) keeps its own game surfaces under the weathering, unless a base is picked.
  const gamePart = readGame(path.join(entry.folder, "source", "raw", entry.name))?.parts.find((x) => x.name === part.part || x.material === part.part);
  const layered = gamePart?.kind === "layered";
  // A made part that wears a game material (Match Materials, Use a Game Material) keeps it the same way.
  const wornMaterial = p.materials.includes(part.part) ? part.part : p.parts?.find((x) => x.name === part.part)?.material;
  const wears = !gamePart && wornMaterial ? readPartMaterials(rawOf(entry)).parts[wornMaterial] : undefined;
  const keeps = layered || !!wears;
  const bases = [
    ...(layered ? [{ label: "Keep its own game surfaces", description: `${gamePart!.layers ? `its ${gamePart!.layers} layers` : "its layers"} as the game has them, the weathering on top`, surface: undefined as string | undefined }] : []),
    ...(wears ? [{ label: "Keep its game material", description: `${plainChoice(wears)}, the weathering on top`, surface: undefined as string | undefined }] : []),
    ...WeatherBases.map((b) => ({ label: b.label, description: b.surface === was ? wasWords : "", surface: b.surface as string | undefined })),
    ...(was && !WeatherBases.some((b) => b.surface === was) ? [{ label: was.split("\\").pop()!.replace(/\.mltemplate$/, ""), description: wasWords, surface: was as string | undefined }] : []),
    ...(gamePart || wears ? [] : [{ label: "The game surface it has in my project", description: "given in EDGEmat (Use a Game Surface)", surface: undefined }]),
  ];
  // The one to keep goes first, so Enter takes it (for a layered part, what it wears).
  if (!keeps) bases.sort((a, b) => Number(b.surface !== undefined && b.surface === was) - Number(a.surface !== undefined && a.surface === was));
  const base = await vscode.window.showQuickPick(bases, {
    title: layered
      ? `EDGEfab: what is ${part.label} under the weathering? It wears the game's own surfaces; keep them, or put one surface under the weathering instead.`
      : wears ? `EDGEfab: what is ${part.label} under the weathering? Keep the game material it wears, or put one surface under the weathering instead.`
      : `EDGEfab: what is ${part.label} under the weathering? In this look its painted texture gives way to a game surface; its original look keeps the paint.`,
    ignoreFocusOut: true,
  });
  if (!base) return;
  const looks = entry.looks ?? [];
  const lookName = (a: string) => a.slice(entry.name.length + 1);
  let look: string | undefined;
  if (!looks.length) {
    // The look's name becomes its game appearance (<prop>_<look>) and its entity's name.
    look = await vscode.window.showInputBox({ title: "EDGEfab: the look's name (the original stays as it is)", value: "weathered", ignoreFocusOut: true });
    if (!look) return;
  } else {
    const pick = await vscode.window.showQuickPick(
      [...looks.map((l) => ({ label: lookName(l.appearance), description: `${Object.keys(l.parts).length} part${Object.keys(l.parts).length === 1 ? "" : "s"} weathered` })), { label: "A new look...", description: "" }],
      { title: "EDGEfab: into which look? (the original stays as it is)", ignoreFocusOut: true },
    );
    if (!pick) return;
    look = pick.label === "A new look..." ? await vscode.window.showInputBox({ title: "EDGEfab: the new look's name", value: "rusty", ignoreFocusOut: true }) : pick.label;
    if (!look) return;
  }
  try {
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEfab: weathering ${entry.title}'s ${part.label}` }, () =>
      weatherPart({ item: entry.folder, part: part.part, recipes: kindIds, look, amount, seed: recipe?.seed, base: base.surface, recipe: recipe?.title, version: __VERSION__ }),
    );
    view.refresh();
    const layers = r.look.parts[r.part.material].layers.map((l) => `${l.label} on ${Math.round(l.coverage * 100)}%`).join(", ");
    log(`Weathered ${entry.title}'s ${r.part.name} in ${r.look.appearance}: ${layers}. Masks: ${r.masklist}`);
    for (const n of r.notes) log(`  Note: ${n}`);
    const warn = r.notes.filter((n) => !n.startsWith("The game material"));
    const pick = await (warn.some((n) => !/ keeps (the game material|its own) /.test(n)) ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab weathered ${entry.title}'s ${r.part.name}${recipe ? ` with ${recipe.title}` : ""} as the look ${lookName(r.look.appearance)}: ${layers} of it.${warn.length ? ` ${warn.join(" ")}` : ""} The original look stays. Add to Project carries it into the game (with EDGEmat 0.4 or later).`,
      "Open in 3D",
      ...(recipe ? [] : ["Save as a Recipe..."]),
    );
    if (pick === "Open in 3D" && r.look.view) await openIn3D(path.join(r.folder, "..", "..", r.look.view));
    if (pick === "Save as a Recipe...") await saveDeskRecipe(entry, lookName(r.look.appearance), r.part.name);
  } catch (e) {
    log(`Weathering failed: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** Save as a Recipe: a weathered part's kinds, amount, seed and base kept in the Library, for any part of any prop. */
async function saveDeskRecipe(entry: DeskEntry, lookName?: string, partName?: string): Promise<void> {
  const lookOf = (a: string) => a.slice(entry.name.length + 1);
  const partOfMaterial = (m: string) => (m.startsWith(`${entry.name}_`) ? m.slice(entry.name.length + 1) : m);
  // Read from the item now: the Desk's entry may be from before the weathering this is saved from.
  const looks = readWeather(path.join(entry.folder, "source", "raw", entry.name)).looks.filter((l) => Object.keys(l.parts).length);
  if (!looks.length) {
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title} has no weathered part to save. Weather a Part first.`);
    return;
  }
  let look = lookName ? looks.find((l) => lookOf(l.appearance) === lookName) : looks.length === 1 ? looks[0] : undefined;
  if (!look) {
    const pick = await vscode.window.showQuickPick(
      looks.map((l) => ({ label: lookOf(l.appearance), description: Object.keys(l.parts).map(partOfMaterial).join(", "), look: l })),
      { title: "EDGEfab: save the weathering from which look?", ignoreFocusOut: true },
    );
    if (!pick) return;
    look = pick.look;
  }
  const parts = Object.entries(look.parts).filter(([, p]) => p.layers.length);
  let material = partName ? parts.find(([m]) => partOfMaterial(m) === partName || m === partName)?.[0] : parts.length === 1 ? parts[0][0] : undefined;
  if (!material) {
    const pick = await vscode.window.showQuickPick(
      parts.map(([m, p]) => ({ label: partOfMaterial(m), description: p.layers.map((l) => l.label).join(", "), material: m })),
      { title: "EDGEfab: save which part's weathering?", ignoreFocusOut: true },
    );
    if (!pick) return;
    material = pick.material;
  }
  const root = await askLibraryRoot();
  if (!root) return;
  try {
    const weathering = weatheringOf(entry.folder, look.appearance, material);
    const labels = weathering.kinds.map((k) => WeatherPresets.find((p) => p.id === k)?.label ?? k);
    const suggested = labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1].toLowerCase()}` : labels[0];
    const title = await vscode.window.showInputBox({
      title: "EDGEfab: the recipe's name",
      prompt: `${describeWeathering(weathering)}. Weather a Part offers it by this name, on any part of any prop.`,
      value: suggested,
      ignoreFocusOut: true,
      validateInput: (v) => (slug(v, "") ? (StarterRecipes.some((s) => s.title.toLowerCase() === v.trim().toLowerCase()) ? "That's one of EDGEfab's starters: another name, please." : null) : "Letters or digits, please."),
    });
    if (!title) return;
    const same = libraryRecipes(root).find((r) => r.title.toLowerCase() === title.trim().toLowerCase());
    let folder: string | undefined;
    if (same) {
      const go = await vscode.window.showWarningMessage(`EDGEfab: the Library has a recipe called ${same.title} (${describeWeathering(same)}). Update it to this one?`, { modal: true }, "Update");
      if (go !== "Update") return;
    } else {
      folder = await askLibraryFolder(root);
      if (folder === undefined) return;
      writeSettings({ libraryFolder: folder });
    }
    const r = saveRecipe({ root, title, weathering, folder, took: { prop: entry.title, look: lookOf(look.appearance), part: partOfMaterial(material) }, tool: `EDGEfab ${__VERSION__}` });
    // The part it came from now goes by the recipe's name on the Desk.
    markRecipe(entry.folder, look.appearance, material, r.recipe.title);
    log(`Saved the weathering recipe ${r.recipe.title} in the Library: ${r.recipe.rel} (${describeWeathering(r.recipe)})`);
    libraryView.refresh();
    deskView.refresh();
    void vscode.window.showInformationMessage(
      `EDGEfab ${r.updated ? `updated the recipe ${r.recipe.title} (version ${r.recipe.version})` : `saved the recipe ${r.recipe.title}`} in the Library: ${describeWeathering(r.recipe)}. Weather a Part offers it on any part of any prop; the masks are made from each part's own shape.`,
    );
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** The spots on a side a decal can go, as you look at that side. */
const DecalSpots: { label: string; at: [number, number] }[] = [
  { label: "Middle", at: [0.5, 0.5] },
  { label: "Upper middle", at: [0.5, 0.75] },
  { label: "Lower middle", at: [0.5, 0.25] },
  { label: "Upper left", at: [0.25, 0.75] },
  { label: "Upper right", at: [0.75, 0.75] },
  { label: "Left", at: [0.25, 0.5] },
  { label: "Right", at: [0.75, 0.5] },
  { label: "Lower left", at: [0.25, 0.25] },
  { label: "Lower right", at: [0.75, 0.25] },
];

/**
 * Use a Game Material (GM1): a part, then a game surface in a color of its own (the closest to the part's paint first),
 * or one of the game's materials as it is, or back to its own texture; then the Desk's view drawn in it. The choice
 * stays on the Desk; Add to Project, Add to Library and the Shadow Box carry it.
 */
async function gameMaterialDeskPart(entry: DeskEntry, view: DeskView, given?: string): Promise<void> {
  if (!entry.prepared) return;
  const raw = path.join(entry.folder, "source", "raw", entry.name);
  if (isGameItem(raw)) {
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title} is a game prop: its parts wear the game's materials already. Weather a Part changes their look.`);
    return;
  }
  const chosen = readPartMaterials(raw).parts;
  const looks = await describeParts(entry.folder).catch(() => []);
  type PartPick = vscode.QuickPickItem & { part: string; material: string; color?: string };
  const parts: PartPick[] = (looks.length ? looks : entry.prepared.materials.map((m) => ({ name: m, material: m, color: undefined, metal: undefined }))).map((p) => ({
    label: p.name,
    description: chosen[p.material] ? plainChoice(chosen[p.material]) : "its own texture",
    detail: p.color ? `painted ${p.color}${p.metal !== undefined ? `, ${p.metal >= 0.5 ? "metallic" : "not metallic"}` : ""}` : undefined,
    part: p.name,
    material: p.material,
    color: p.color,
  }));
  const part = parts.find((p) => p.material === given) ?? (await vscode.window.showQuickPick(parts, { title: `EDGEfab: which part of ${entry.title} gets a game material?`, ignoreFocusOut: true }));
  if (!part) return;
  if (isLocked(readPartMaterials(raw), part.material)) {
    const pick = await vscode.window.showInformationMessage(`EDGEfab: ${part.label} is locked, so its material stays as it is.`, "Unlock");
    if (pick !== "Unlock") return;
    await setPartLock(entry, view, part.part, false);
  }
  const had = chosen[part.material];
  type How = vscode.QuickPickItem & { how: "surface" | "compose" | "material" | "own" };
  const how = await vscode.window.showQuickPick<How>(
    [
      { label: "$(symbol-color) A game surface...", detail: "Steel, painted metal, rubber, plastic, wood, concrete, fabric... in a color of its own, repeating over the part", how: "surface" },
      { label: "$(layers) A worn material...", detail: "A game surface with wear over it: rust in patches, dust as light wear, scratches...", how: "compose" },
      { label: "$(file-media) One of the game's materials...", detail: "A game material (.mi) as the game has it", how: "material" },
      ...(had ? [{ label: "$(discard) Back to its own texture", detail: `Takes off ${plainChoice(had)}`, how: "own" as const }] : []),
    ],
    { title: `EDGEfab: what goes on ${part.label}?`, ignoreFocusOut: true },
  );
  if (!how) return;
  // Its 3D view of the game materials is drawn again or taken away: a tab showing it holds the file on Windows
  // (EDGEweb's run of part B, 2026-12-19: EPERM on Back to its own texture with the tab open).
  const release = () => releaseFolder(path.join(raw, "game_materials"));
  const done = async (r: Awaited<ReturnType<typeof choosePartMaterial>>, call: BridgeCall, step: (m: string) => void) => {
    step(`Drawing ${entry.title} in its game materials (the first time, a big prop takes a few minutes)`);
    return { r, shown: await showPartMaterials({ item: entry.folder, call, log: step }) };
  };
  /**
   * A game surface by words and one of its colors: the closest to `near` first (and, when none is close, that color made
   * exactly on a copy of the surface), its own, or other words. Undefined when the modder stops.
   */
  const pickSurface = async (question: string, prompt: string, value: string, near: string | undefined) => {
    const words = await vscode.window.showInputBox({ title: `EDGEfab: ${question}`, prompt, value, ignoreFocusOut: true });
    if (!words) return undefined;
    const found = await withBridge(`EDGEfab: the game's surfaces for "${words}"`, (call, step) => findPartMaterials({ words, call, materials: false, near, log: step }));
    if (!found.surfaces.length) {
      void vscode.window.showInformationMessage(`EDGEfab: no game surface fits "${words}". Try other words, such as steel, rust, rubber or plastic.`);
      return undefined;
    }
    const surface = await vscode.window.showQuickPick(
      found.surfaces.map((x) => ({ label: x.title, description: `${x.category}, ${x.group.replace(/_/g, " ")}`, detail: x.nearest?.[0] ? `Closest to its paint: ${x.nearest[0].plain} ${x.nearest[0].hex}` : undefined, s: x })),
      { title: `EDGEfab: which surface?`, matchOnDescription: true, ignoreFocusOut: true },
    );
    if (!surface) return undefined;
    type ColorPick = vscode.QuickPickItem & { color?: string; ask?: boolean; exact?: boolean };
    const own = surface.s.colors[0];
    const far = near && (!surface.s.nearest?.length || surface.s.nearest[0].distance > CloseColor);
    const color = await vscode.window.showQuickPick<ColorPick>(
      [
        ...(surface.s.nearest?.length ? [{ label: `Closest to its paint (${near})`, kind: vscode.QuickPickItemKind.Separator }] : []),
        ...(far ? [{ label: `Exactly its paint`, description: near, detail: "None of the surface's colors is close: this one is made on a copy of the surface", color: near, exact: true }] : []),
        ...(surface.s.nearest ?? []).map((c) => ({ label: c.plain, description: c.hex, detail: c.name, color: c.name })),
        { label: "Or", kind: vscode.QuickPickItemKind.Separator },
        ...(own ? [{ label: `Its own color: ${own.plain}`, description: own.hex, color: own.name }] : []),
        { label: "Other words or #rrggbb...", description: "the surface's closest color to it", ask: true },
      ],
      { title: `EDGEfab: which color of ${surface.s.title}?`, ignoreFocusOut: true },
    );
    if (!color) return undefined;
    const colorWords = color.ask ? await vscode.window.showInputBox({ title: "EDGEfab: the color", prompt: "Words such as dark red, or #rrggbb", ignoreFocusOut: true }) : color.color;
    if (color.ask && !colorWords) return undefined;
    return { surface: surface.s.surface, title: surface.s.title, color: colorWords, exact: !!color.exact };
  };
  try {
    let result: { r: Awaited<ReturnType<typeof choosePartMaterial>>; shown: Awaited<ReturnType<typeof showPartMaterials>> } | undefined;
    if (how.how === "own") {
      await release();
      result = await withBridge(`EDGEfab: ${part.label} back on its own texture`, async (call, step) => done(await choosePartMaterial({ item: entry.folder, part: part.part }), call, step));
    } else if (how.how === "surface") {
      const got = await pickSurface(`what is ${part.label} made of?`, "In words, such as painted metal, brushed steel, chrome, rubber, plastic, wood, concrete, leather", had?.kind === "surface" ? had.title.replace(/\s+\d+(\s+\d+)?$/, "") : "", part.color);
      if (!got) return;
      await release();
      result = await withBridge(`EDGEfab: ${got.title} on ${part.label}`, async (call, step) =>
        done(await choosePartMaterial({ item: entry.folder, part: part.part, surface: got.surface, color: got.color, exact: got.exact, call, log: step }), call, step),
      );
    } else if (how.how === "compose") {
      // A base over the whole part, then wear over it, one layer at a time (EDGEmat's composeMaterial, on the part).
      const base = await pickSurface(`what is ${part.label} under its wear?`, "Its base surface, in words, such as painted metal, steel, plastic, concrete", had?.kind === "compose" ? had.base.title.replace(/\s+\d+(\s+\d+)?$/, "") : "", part.color);
      if (!base) return;
      const layers: { surface: string; color?: string; coverage: string; microblend?: string; title: string }[] = [];
      while (layers.length < 4) {
        const wear = await pickSurface(`wear layer ${layers.length + 1} over ${base.title}`, "In words, such as rust, dirt, dust, scratches, grime, peeling paint", "", undefined);
        if (!wear) break;
        const coverage = await vscode.window.showQuickPick(
          CoverageWords.map((w) => ({ label: w, picked: w === "patches" })),
          { title: `EDGEfab: how much of ${part.label} does ${wear.title} cover?`, ignoreFocusOut: true },
        );
        if (!coverage) break;
        // Short of all, the pattern that places it (the coverage's own first).
        let microblend: string | undefined;
        if (coverage.label !== "all") {
          const first = DefaultMicroblends[coverage.label] ?? "dirt_stains";
          const pattern = await vscode.window.showQuickPick(
            [...WearPatterns.filter((p) => p.name === first), ...WearPatterns.filter((p) => p.name !== first)].map((p) => ({ label: p.plain, description: p.name, name: p.name })),
            { title: `EDGEfab: in what pattern is ${wear.title} placed?`, ignoreFocusOut: true },
          );
          if (!pattern) break;
          microblend = pattern.name;
        }
        layers.push({ surface: wear.surface, color: wear.color, coverage: coverage.label, microblend, title: wear.title });
        if (layers.length === 4) break;
        const more = await vscode.window.showQuickPick(["Done", "Another layer of wear..."], { title: `EDGEfab: ${base.title} with ${layers.map((l) => `${l.title} (${l.coverage})`).join(" and ")}`, ignoreFocusOut: true });
        if (more !== "Another layer of wear...") break;
      }
      if (!layers.length) return;
      await release();
      result = await withBridge(`EDGEfab: a worn ${base.title} on ${part.label}`, async (call, step) =>
        done(await choosePartMaterial({ item: entry.folder, part: part.part, compose: { base: { surface: base.surface, color: base.color }, layers }, call, log: step }), call, step),
      );
    } else {
      const words = await vscode.window.showInputBox({ title: `EDGEfab: which of the game's materials on ${part.label}?`, prompt: "Words from its name, such as concrete, glass, metal, grate", ignoreFocusOut: true });
      if (!words) return;
      const found = await withBridge(`EDGEfab: the game's materials for "${words}" (the first time takes about a minute)`, (call, step) => findPartMaterials({ words, call, log: step }));
      if (!found.materials.length) {
        void vscode.window.showInformationMessage(`EDGEfab: none of the game's materials that suit a made part has "${words}" in its name. A game surface (the first choice) fits most parts.`);
        return;
      }
      const mi = await vscode.window.showQuickPick(
        found.materials.map((m) => ({ label: m.title, description: [m.glow ? "glows" : "", m.glass ? "glass" : ""].filter(Boolean).join(", "), detail: m.mi, m })),
        { title: `EDGEfab: which material on ${part.label}?`, matchOnDetail: true, ignoreFocusOut: true },
      );
      if (!mi) return;
      await release();
      result = await withBridge(`EDGEfab: ${mi.m.title} on ${part.label}`, async (call, step) => done(await choosePartMaterial({ item: entry.folder, part: part.part, mi: mi.m.mi, call, log: step }), call, step));
    }
    view.refresh();
    if (!result) return;
    toldOf(entry.folder).delete(result.r.material);
    await refreshLive(entry);
    const { r, shown } = result;
    for (const n of [...r.notes, ...(shown?.notes ?? [])]) log(`  ${n}`);
    const what = r.chosen ? `${part.label} wears ${plainChoice(r.chosen)} on the Desk.` : `${part.label} is back on its own texture.`;
    const others = shown?.notes.length ? ` ${shown.notes.join(" ")}` : "";
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab: ${what}${others} Add to Project, Add to Library and the Shadow Box carry it into the game.`,
      ...(shown ? ["Open in 3D"] : []),
      "View in Shadow Box",
    );
    if (pick === "Open in 3D" && shown) await openIn3D(shown.view);
    if (pick === "View in Shadow Box") await vscode.commands.executeCommand("edgefab.shadowBox", { kind: "desk", entry });
  } catch (e) {
    view.refresh();
    log(`Use a Game Material failed: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/**
 * Match Materials (GM6): every part of a made prop given a game material matched to its own painted picture, one after
 * another, the parts' rows on the Desk following as each is done. Cancel keeps what is done; Undo puts it all back.
 */
async function matchDeskMaterials(entry: DeskEntry, view: DeskView, parts?: string[], replaceAll = replaceAllSetting()): Promise<void> {
  if (!entry.prepared) return;
  const raw = path.join(entry.folder, "source", "raw", entry.name);
  if (matching.has(entry.folder)) {
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s materials are being matched already.`);
    return;
  }
  const cancel = new AbortController();
  matching.set(entry.folder, cancel);
  let live: LivePass | undefined;
  try {
    live = await startLive(entry);
    const showing = live;
    cancel.signal.addEventListener("abort", () => showing?.stop());
    const r = await withBridge(`EDGEfab: matching ${entry.title}'s materials`, async (call, step) => {
      const done = new Set<string>();
      let was = "";
      return matchMaterials({
        item: entry.folder, call, parts, replaceAll, signal: cancel.signal, log: step,
        onRow: (row, rows) => {
          live?.row(row, rows);
          const todo = rows.filter((x) => x.state !== "kept");
          if (row.state === "working") {
            const now = `${row.part} (${done.size + 1} of ${todo.length}): ${row.step ?? ""}`;
            if (now !== was) step(now);
            was = now;
          }
          if ((row.state === "done" || row.state === "failed") && !done.has(row.material)) {
            done.add(row.material);
            step(`${row.part}: ${row.state === "done" ? row.made : `left as it was, ${row.why}`}${row.seconds ? ` (${row.seconds} s)` : ""}`, 100 / Math.max(1, todo.length));
            view.refresh();
          }
        },
        onDrawn: (material, drawn) => live?.drawn(material, drawn),
        // The view is written at the end, over one a 3D tab may hold open (Windows).
        beforeView: async () => void (await releaseFolder(path.join(raw, "game_materials"))),
      });
    }, cancel);
    view.refresh();
    if (live) for (const row of r.rows) if (row.why !== "not asked for") toldOf(entry.folder).set(row.material, row);
    for (const row of r.rows) log(`  ${row.part}: ${row.state}${row.made ? `, ${row.made}` : ""}${row.why ? `, ${row.why}` : ""}`);
    for (const n of r.notes) log(`  Note: ${n}`);
    const names = (state: string) => r.rows.filter((x) => x.state === state).map((x) => x.part);
    const did = names("done"), failed = names("failed"), kept = r.rows.filter((x) => x.state === "kept" && x.why !== "not asked for" && !x.keeps);
    const has = r.rows.filter((x) => x.keeps === "material"), locked = r.rows.filter((x) => x.keeps === "lock");
    const words = [
      did.length ? `${r.stopped ? "Stopped. " : ""}${did.join(", ")} ${did.length === 1 ? "wears a game material" : "wear game materials"} matched to ${entry.title}'s own pictures.` : r.stopped ? "Stopped before any part was done." : `No part of ${entry.title} was matched.`,
      kept.length ? `${kept.map((x) => x.part).join(", ")} ${kept.length === 1 ? "keeps its" : "keep their"} own picture${kept.length === 1 ? `: ${kept[0].why}` : "s (screens, labels or lights)"}.` : "",
      has.length ? `${has.map((x) => x.part).join(", ")} ${has.length === 1 ? "keeps the game material it has" : "keep the game materials they have"}: Replace All matches ${has.length === 1 ? "it" : "them"} again.` : "",
      locked.length ? `${locked.map((x) => x.part).join(", ")} ${locked.length === 1 ? "is" : "are"} locked.` : "",
      failed.length ? `${failed.join(", ")} couldn't be matched: the log says why.` : "",
    ].filter(Boolean).join(" ");
    matching.delete(entry.folder);
    // The matched parts' small pictures are EDGEmat's until the Desk's own are made again, just after.
    const state = propState(entry), matched = new Set(r.rows.filter((x) => x.state === "done").map((x) => x.material));
    state.pictures = Object.fromEntries(Object.entries(state.pictures ?? {}).filter(([m]) => !matched.has(m)));
    const seen = await live?.end(restingSection(state, toldOf(entry.folder), r.stopped ? `Stopped: ${did.length} part${did.length === 1 ? "" : "s"} matched` : undefined));
    live = undefined;
    if (seen) void refreshLive(entry);
    const pick = await (failed.length ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab: ${words}`,
      ...(did.length ? [...(seen ? [] : ["Open in 3D"]), "Compare in Shadow Box", "Undo"] : []),
      ...(!did.length && has.length ? ["Replace All"] : []),
      ...(!did.length && kept.length ? ["Match a Part Anyway..."] : []),
    );
    if (pick === "Open in 3D") await openIn3D(r.view);
    if (pick === "Compare in Shadow Box") await vscode.commands.executeCommand("edgefab.shadowBox", { kind: "desk", entry });
    if (pick === "Undo") await undoDeskMatch(entry, view);
    if (pick === "Replace All") await matchDeskMaterials(entry, view, undefined, true);
    if (pick === "Match a Part Anyway...") {
      const chosen = await vscode.window.showQuickPick(kept.map((x) => ({ label: x.part, detail: `Kept because ${x.why}` })), { title: "EDGEfab: match which parts anyway? Their own pictures stay on the Desk", canPickMany: true, ignoreFocusOut: true });
      if (chosen?.length) await matchDeskMaterials(entry, view, chosen.map((c) => c.label));
    }
  } catch (e) {
    view.refresh();
    log(`Match Materials failed: ${message(e)}`);
    await live?.end(restingSection(propState(entry), toldOf(entry.folder), `It stopped: ${message(e)}`));
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  } finally {
    matching.delete(entry.folder);
  }
}

// ---- Match Materials in REDcode's 3D view (GM6b, REDcode #62; matchLive.ts) --------------------------------------------

/** The passes running, by the item's folder: Stop in the 3D view, and one at a time. */
const matching = new Map<string, AbortController>();
/** What the last passes said of each part this session, by the item's folder: why it was kept, how long it took. */
const told = new Map<string, Told>();
const toldOf = (folder: string): Told => {
  if (!told.has(folder)) told.set(folder, new Map());
  return told.get(folder)!;
};

const replaceAllSetting = () => vscode.workspace.getConfiguration("edgefab").get<boolean>("replaceAllMaterials") ?? false;

/** Lock or Unlock on a part's row, on the Desk or in the 3D view. */
async function setPartLock(entry: DeskEntry, view: DeskView, part: string, locked: boolean): Promise<void> {
  if (matching.has(entry.folder)) return void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s materials are being matched. Lock parts once that is done.`);
  lockPart(entry.folder, part, locked);
  view.refresh();
  await refreshLive(entry, false);
}

const plainPainted = (p: PaintedOn | undefined) => [...thingsOn(p).map(plainThing), ...(p?.kept?.length ? [`${p.kept.length} kept as painted`] : [])].join(", ");

/**
 * What's Painted On It (GM8): what was found on a part's picture, each to be called something else. The part is matched
 * again as told: wear becomes a layer of the game's own, a drawing a decal, part of the main surface nothing at all.
 */
async function paintedOnDeskPart(entry: DeskEntry, view: DeskView, part: string): Promise<void> {
  if (matching.has(entry.folder)) return void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s materials are being matched. Change this once that is done.`);
  try {
    const { painted } = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEfab: looking at what's painted on ${part}` }, () => lookPainted(entry.folder, part));
    const things = painted ? painted.things.slice(1) : [];
    let kept = painted?.kept ?? [];
    if (!things.length && !kept.length) {
      const why = painted ? "is one surface: nothing was found on it" : "is a plain color, with no picture";
      return void vscode.window.showInformationMessage(`EDGEfab: ${part} ${why}.${painted ? " To keep something on it as it is, click it in the 3D view and pick Keep as Painted." : ""}`);
    }
    let changed = false;
    for (;;) {
      const thing = await vscode.window.showQuickPick(
        [
          ...things.map((t, i) => ({ label: t.kind === "base" ? "Part of the main surface" : PaintWords[t.kind], description: `${Math.max(1, Math.round(t.share * 100))}% of the part, ${t.color}`, detail: t.found ? `Found as ${PaintWords[t.found].toLowerCase()}` : undefined, i })),
          ...kept.map((k, i) => ({ label: "Kept as Painted", description: cmWords(k), detail: k.bigger || k.smaller ? "You kept this as it is. Pick it to keep more or less of it, or to give it back" : "You kept this as it is. Pick it to give it back to the game material", i: KeptRow + i })),
          ...(things.some((t) => t.kind === "drawing") ? [{ label: "$(replace-all) Swap for Game Decals...", description: undefined, detail: "Pick the game's own graffiti, signs and logos in place of what is drawn on it", i: -2 }] : []),
          ...(changed ? [{ label: "$(check) Match It Again", description: undefined, detail: undefined, i: -1 }] : []),
        ],
        { title: `EDGEfab: what's painted on ${part}? Pick one to change it`, ignoreFocusOut: changed },
      );
      if (!thing) break;
      if (thing.i === -2) {
        if (changed) await matchDeskMaterials(entry, view, [part]);
        return openDrawings(entry, view, part);
      }
      if (thing.i < 0) break;
      if (thing.i >= KeptRow) {
        kept = await changeKeptRow(entry, view, part, kept, kept[thing.i - KeptRow]);
        if (!things.length && !kept.length) break;
        continue;
      }
      const kind = await vscode.window.showQuickPick(
        PaintKindPicks.map(([k, detail]) => ({ label: k === "base" ? "Part of the main surface" : PaintWords[k], detail, picked: k === things[thing.i].kind, k })),
        { title: `EDGEfab: what is it?` },
      );
      if (!kind || kind.k === things[thing.i].kind) continue;
      const now = sayPainted(entry.folder, part, thing.i + 1, kind.k).painted;
      things.splice(0, things.length, ...now.things.slice(1));
      changed = true;
    }
    if (changed) await matchDeskMaterials(entry, view, [part]);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

const KeptRow = 1000;
const cmWords = (k: { width: number; height: number }) => `${Math.max(1, Math.round(k.width * 100))} \u00d7 ${Math.max(1, Math.round(k.height * 100))} cm`;

/** A kept thing picked in Painted On: larger, smaller, or given back. Answers what is kept now. */
async function changeKeptRow(entry: DeskEntry, view: DeskView, part: string, kept: PaintedKeep[], one: PaintedKeep): Promise<PaintedKeep[]> {
  for (;;) {
    const { at, bigger, smaller } = one;
    const pick = !at || !(bigger || smaller) ? { to: 0 } : await vscode.window.showQuickPick([
      ...(bigger ? [{ label: "$(add) Bigger", detail: "Keep more round it", to: bigger }] : []),
      ...(smaller ? [{ label: "$(remove) Smaller", detail: "Keep less of it", to: smaller }] : []),
      { label: "$(discard) Give Back", detail: "The game material goes over it again", to: 0 },
    ], { title: `EDGEfab: kept on ${part} as painted, ${cmWords(one)}`, ignoreFocusOut: true });
    if (!pick) return kept;
    if (!pick.to || !at) {
      await changeKept(entry, view, part, (beforeView) => unkeep({ item: entry.folder, part, id: one.id, beforeView }));
      return kept.filter((k) => k !== one);
    }
    const was = one;
    one = (await changeKept(entry, view, part, (beforeView) => keepAsPainted({ item: entry.folder, part, at: { uv: at }, size: pick.to, instead: was.id, beforeView }))).kept;
    kept = kept.filter((k) => k.id !== one.id).map((k) => (k === was ? one : k));
  }
}

/** A change to what a part keeps as painted, shown on its Desk row and in its open 3D view. */
async function changeKept<T extends Redrawn>(entry: DeskEntry, view: DeskView, part: string, change: (beforeView: () => Promise<void>) => Promise<T>): Promise<T> {
  const beforeView = async () => void (await releaseFolder(path.join(rawOf(entry), "game_materials")));
  const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEfab: ${part}'s picture` }, () => change(beforeView));
  // Matched before EDGEfab kept its colors apart, or renamed since: drawn again, what is kept in it.
  if (!r.drawn && !r.waiting) {
    await withBridge(`EDGEfab: ${part}'s material`, async (call, step) => {
      await beforeView();
      await showPartMaterials({ item: entry.folder, call, log: step });
    }, undefined, true);
  }
  view.refresh();
  await refreshLive(entry);
  return r;
}

/**
 * Keep as Painted (GM8d): what was clicked on a part in the 3D view keeps its painted look while the part wears a game
 * material: a paper notice, a tray. EDGEfab reads how large it is from the picture; Bigger and Smaller put it right.
 */
async function keepOnPart(entry: DeskEntry, view: DeskView, part: string, at: [number, number, number]): Promise<void> {
  const busy = () => matching.has(entry.folder);
  const wait = () => void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s materials are being matched. Change this once that is done.`);
  let size: number | undefined, instead: string | undefined;
  for (;;) {
    if (busy()) return wait();
    const r = await changeKept(entry, view, part, (beforeView) => keepAsPainted({ item: entry.folder, part, at, size, instead, beforeView }));
    log(`${entry.title}: kept ${cmWords(r.kept)} on ${r.part} as painted (size ${r.kept.size} of ${r.sizes})`);
    const match = r.waiting && canMatch() ? ["Match"] : [];
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab: kept on ${r.part} as painted, ${cmWords(r.kept)}.${r.waiting ? ` ${r.part} wears its own picture now: you see what is kept once it is matched to a game material.` : ""}`,
      ...(r.kept.bigger ? ["Bigger"] : []), ...(r.kept.smaller ? ["Smaller"] : []), "Undo", ...match,
    );
    if (!pick) return;
    if (busy()) return wait();
    if (pick === "Match") return matchDeskMaterials(entry, view, [part]);
    if (pick === "Undo") return void (await changeKept(entry, view, part, (beforeView) => unkeep({ item: entry.folder, part, id: r.kept.id, beforeView })));
    size = pick === "Bigger" ? r.kept.bigger : r.kept.smaller;
    instead = r.kept.id;
  }
}

/** The Drawings tab: what is drawn on the part, and the game's own decals to put in its place, seen in the 3D view. */
function openDrawings(entry: DeskEntry, view: DeskView, part: string): void {
  const raw = rawOf(entry);
  const beforeView = async () => void (await releaseFolder(path.join(raw, "game_materials")));
  openDecals(entry.folder, entry.title, part, {
    icon: extensionUri ? vscode.Uri.joinPath(extensionUri, "images", "icon.png") : undefined,
    drawings: async () => (await partDrawings(entry.folder, part)).drawings,
    decals: (step) => withBridge("EDGEfab: the game's drawings", (call, tell) => drawnDecals(call, { log: (line) => { tell(line); step(line); } }), undefined, true),
    swap: async (drawing, to, scale) => {
      if (matching.has(entry.folder)) throw new Error(`${entry.title}'s materials are being matched. Change this once that is done.`);
      const r = await withBridge(`EDGEfab: ${part}'s drawings`, async (call, step) => {
        const done = await swapDrawing({ item: entry.folder, part, drawing, to, scale, call, beforeView, log: step });
        // Matched before EDGEfab kept its colors apart, or renamed since: drawn again, the decal in it.
        if (!done.drawn && !done.waiting) {
          await beforeView();
          await showPartMaterials({ item: entry.folder, call, log: step });
        }
        return done;
      }, undefined, true);
      log(`${entry.title}: ${r.now} in place of drawing ${drawing} on ${r.part}`);
      view.refresh();
      await refreshLive(entry);
      return { waiting: r.waiting };
    },
    match: () => matchDeskMaterials(entry, view, [part]),
  });
}

const PaintKindPicks: [PaintKind, string][] = [
  ["rust", "A layer of the game's rust, where it is painted"],
  ["grime", "A layer of the game's grime"],
  ["mold", "A layer of the game's grime in its color: the game has no mold"],
  ["chips", "The paint worn off there: a layer of a surface in its color"],
  ["paint", "Another paint: matched to a surface of its own"],
  ["drawing", "Graffiti, a label or a sign: kept as it is, as a decal"],
  ["base", "A shadow, a light or nothing: left out"],
];

const rawOf = (entry: DeskEntry) => path.join(entry.folder, "source", "raw", entry.name);

/** The prop's parts and what they wear, read now. */
function propState(entry: DeskEntry): PropState {
  const p = entry.prepared!;
  const raw = rawOf(entry);
  const record = readPartMaterials(raw);
  const name = (m: string) => p.parts?.find((x) => x.material === m)?.name ?? (m.startsWith(`${entry.name}_`) ? m.slice(entry.name.length + 1) : m);
  return { parts: p.materials.map((m) => ({ name: name(m), material: m })), chosen: record.parts, locked: record.locked, plain: plainChoice, canUndo: canUndoMatch(raw), replaceAll: replaceAllSetting(), pictures: keptPartPictures(raw), painted: Object.fromEntries(p.materials.flatMap((m) => { const on = plainPainted(readPaintedOn(raw, m)); return on ? [[m, on]] : []; })) };
}

/** The prop's own model in REDcode's 3D view with EDGEfab's section, for a pass to show itself in; undefined when this REDcode can't. */
async function startLive(entry: DeskEntry): Promise<LivePass | undefined> {
  const api = liveApi(redcode());
  const file = entry.prepared?.view;
  if (!api || !canMatch() || !file || !fs.existsSync(file)) return undefined;
  try {
    await openIn3D(file);
    const state = propState(entry);
    const live = new LivePass(api, file, log, restingSection(state, toldOf(entry.folder)).rows);
    live.begin("Looking at the parts", state.parts);
    // What its parts wear from before, for a view opened just now.
    for (const [m, worn] of Object.entries(await wornMaterials(rawOf(entry)))) live.drawn(m, worn);
    return live;
  } catch (e) {
    log(`Match Materials runs without the 3D view: ${message(e)}`);
    return undefined;
  }
}

/** The prop's open 3D view brought to what its parts wear now, in place. Nothing when it isn't open. `materials` false: only the section. */
async function refreshLive(entry: DeskEntry, materials = true): Promise<void> {
  const api = liveApi(redcode());
  const file = entry.prepared?.view;
  if (!api || !canMatch() || !file || matching.has(entry.folder)) return;
  const state = propState(entry);
  try {
    await api.setModelSection(file, restingSection(state, toldOf(entry.folder)));
  } catch {
    return; // not open in the 3D view
  }
  if (!materials) return;
  try {
    const worn = await wornMaterials(rawOf(entry));
    // A part with edits not saved yet keeps showing them: put back to what was saved, it would flash.
    const unsaved = partEdits?.unsaved(entry.folder);
    await api.setModelMaterials(file, Object.fromEntries(state.parts.filter((p) => !unsaved?.has(p.material)).map((p) => [p.material, worn[p.material] ?? null])));
    await refreshPictures(entry, api, file, worn);
    if (drawnBeforeLive(rawOf(entry))) void drawSharper(entry);
  } catch (e) {
    log(`The 3D view couldn't show ${entry.title}'s game materials: ${message(e)}`);
  }
}

/** A prop matched before EDGEfab kept EDGEmat's live materials, drawn once more so its open 3D view shows them sharp. Tried once a window. */
const sharpened = new Set<string>();
async function drawSharper(entry: DeskEntry): Promise<void> {
  if (sharpened.has(entry.folder) || matching.has(entry.folder)) return;
  sharpened.add(entry.folder);
  matching.set(entry.folder, new AbortController()); // nothing else changes what its parts wear meanwhile
  try {
    await withBridge(`EDGEfab: drawing ${entry.title}'s game materials sharper`, async (call, step) => {
      await releaseFolder(path.join(rawOf(entry), "game_materials"));
      await showPartMaterials({ item: entry.folder, call, log: step });
    });
  } catch (e) {
    log(`${entry.title}'s game materials stay as they were drawn: ${message(e)}`);
  } finally {
    matching.delete(entry.folder);
  }
  await refreshLive(entry);
}

/** The rows' small pictures brought to what the parts wear now, one change after another. */
let picturing: Promise<unknown> = Promise.resolve();
function refreshPictures(entry: DeskEntry, api: LiveApi, file: string, worn: Awaited<ReturnType<typeof wornMaterials>>): Promise<void> {
  const next = picturing.then(() => makePictures(entry, api, file, worn));
  picturing = next.catch(() => undefined);
  return next;
}
async function makePictures(entry: DeskEntry, api: LiveApi, file: string, worn: Awaited<ReturnType<typeof wornMaterials>>): Promise<void> {
  const raw = rawOf(entry);
  await partPictures(raw, worn);
  if (matching.has(entry.folder)) return; // a pass shows its own rows
  const section = restingSection(propState(entry), toldOf(entry.folder));
  for (const row of section.rows ?? []) if (row.state === "done") await api.updateModelRow(file, row);
}

/** The section's buttons, heard once per window. */
let liveListener: { dispose(): void } | undefined;
function listenForLive(): void {
  const api = liveApi(redcode());
  if (liveListener || !api) return;
  liveListener = api.onModelEvent((e) => void onLiveButton(e).catch((err) => void vscode.window.showErrorMessage(`EDGEfab: ${message(err)}`)));
  partSubscriptions?.push(liveListener);
}
async function onLiveButton(e: LiveEvent): Promise<void> {
  const prop = deskPropOf(e.file);
  const view = deskView;
  if (!prop || !view) return;
  if (e.button === LiveButtons.stop.id) return matching.get(prop.folder)?.abort();
  if (matching.has(prop.folder)) return void vscode.window.showInformationMessage(`EDGEfab: ${prop.title}'s game materials are being drawn. Try that again once it's done.`);
  const part = e.row ? propState(prop).parts.find((p) => p.material === e.row)?.name : undefined;
  if (e.button === LiveButtons.match.id) return matchDeskMaterials(prop, view);
  if (e.button === LiveButtons.part.id && part) return matchDeskMaterials(prop, view, [part]);
  if (e.button === replaceAllButton(true).id) {
    await vscode.workspace.getConfiguration("edgefab").update("replaceAllMaterials", !replaceAllSetting(), vscode.ConfigurationTarget.Global);
    return refreshLive(prop, false);
  }
  if ((e.button === LiveButtons.lock.id || e.button === LiveButtons.unlock.id) && part) return setPartLock(prop, view, part, e.button === LiveButtons.lock.id);
  if (e.button === LiveButtons.edit.id && part) return editDeskPart(prop, part);
  if (e.button === LiveButtons.painted.id && part) return paintedOnDeskPart(prop, view, part);
  if (e.button === LiveButtons.undo.id) return undoDeskMatch(prop, view);
  if (e.button === LiveButtons.box.id) return void (await vscode.commands.executeCommand("edgefab.shadowBox", { kind: "desk", entry: prop }));
  if (e.button === LiveButtons.own.id && part) {
    await releaseFolder(path.join(rawOf(prop), "game_materials"));
    await keepOwnPicture(prop.folder, part);
    toldOf(prop.folder).delete(e.row!);
    view.refresh();
    await refreshLive(prop);
  }
}

/** Edit: a part's game material in EDGEmat's setup editor, beside the prop's 3D view (GM7, partEdits.ts). */
let partEdits: PartEdits | undefined;
async function editDeskPart(entry: DeskEntry, part: string): Promise<void> {
  if (!hasEdgemat()) {
    const pick = await vscode.window.showInformationMessage("EDGEfab: a part's material is edited in EDGEmat, which isn't installed.", "Find EDGEmat");
    if (pick) void vscode.commands.executeCommand("workbench.extensions.search", EdgematId);
    return;
  }
  if (matching.has(entry.folder)) return void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s materials are being matched. Edit one once that is done.`);
  try {
    if (liveApi(redcode()) && entry.prepared?.view) await openIn3D(entry.prepared.view);
    await partEdits!.open(entry.folder, part);
  } catch (e) {
    log(`Edit ${part}: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}
/** Says so when a part's material is open in EDGEmat, which saves into the prop's folder. */
function partEditOpen(entry: DeskEntry, then: string): boolean {
  const parts = partEdits?.openParts(entry.folder) ?? [];
  if (parts.length) void vscode.window.showWarningMessage(`EDGEfab: ${entry.title}'s ${parts.join(", ")} ${parts.length === 1 ? "is" : "are"} open in EDGEmat. Close ${parts.length === 1 ? "that tab" : "those tabs"} first, then ${then}.`);
  return parts.length > 0;
}
const samePath = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
function startPartEdits(view: DeskView): PartEdits {
  const entryAt = (item: string) => listDesk().find((e) => samePath(e.folder, item));
  tidyEditing((dir) => vscode.window.tabGroups.all.some((g) => g.tabs.some((t) => t.input instanceof vscode.TabInputCustom && t.input.uri.scheme === "file" && isInside(t.input.uri.fsPath, dir))));
  return (partEdits = new PartEdits({
    edgemat: async () => vscode.extensions.getExtension(EdgematId)?.activate(),
    live: () => liveApi(redcode()),
    viewOf: (item) => entryAt(item)?.prepared?.view,
    withBridge: (title, quiet, run) => withBridge(title, run, undefined, quiet),
    busy: (item) => [...matching.keys()].some((f) => samePath(f, item)),
    release: async (item) => void (await releaseFolder(path.join(item, "source", "raw", path.basename(item, ".prop.asset"), "game_materials"))),
    changed: async (item, taken) => {
      const entry = entryAt(item);
      if (taken) toldOf(entry?.folder ?? item).delete(taken.material);
      view.refresh();
      if (entry) await refreshLive(entry);
    },
    log,
  }));
}

/** Undo Match Materials: each part as it was before the last pass, and the view drawn again. */
async function undoDeskMatch(entry: DeskEntry, view: DeskView): Promise<void> {
  const raw = path.join(entry.folder, "source", "raw", entry.name);
  try {
    await releaseFolder(path.join(raw, "game_materials"));
    const undone = await undoMatch(entry.folder);
    if (!undone) return;
    told.delete(entry.folder);
    view.refresh();
    // Parts that had another game material before the pass wear it again: drawn.
    if (undone.draw) await withBridge(`EDGEfab: drawing ${entry.title} as it was`, (call, step) => showPartMaterials({ item: entry.folder, call, log: step }));
    view.refresh();
    await refreshLive(entry);
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title}'s parts are as they were before Match Materials.`);
  } catch (e) {
    view.refresh();
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** Put a Decal On: a part, one of the game's decals, the side and spot, its size, and the look it shows in. */
async function decalDeskPart(entry: DeskEntry, view: DeskView): Promise<void> {
  const p = entry.prepared;
  if (!p) return;
  const parts = p.parts?.length ? p.parts.map((x) => ({ label: x.name, description: `${Math.round(x.share * 100)}% of its surface`, part: x.name })) : p.materials.map((m) => ({ label: m, description: "", part: m }));
  const part = parts.length === 1 ? parts[0] : await vscode.window.showQuickPick(parts, { title: `EDGEfab: which part of ${entry.title} gets the decal?`, ignoreFocusOut: true });
  if (!part) return;
  let decals;
  try {
    decals = await withBridge("EDGEfab: the game's decals", (call, step) => gameDecals(call, { log: step }));
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: the game's decals couldn't be read: ${message(e)}`);
    return;
  }
  const Kinds: Record<string, string> = { picture: "a picture", recolor: "a picture, colored by the game", bumps: "dents and edges only", parallax: "a picture with depth", glow: "a glowing picture" };
  const decal = await vscode.window.showQuickPick(
    decals.map((d) => ({ label: d.title, description: d.group, detail: `${Kinds[d.kind] ?? d.kind}${d.width && d.height ? `, ${d.width}×${d.height}` : ""}: ${d.mi}`, mi: d.mi })),
    { title: `EDGEfab: which of the game's decals? (${decals.length}; type to search)`, matchOnDescription: true, matchOnDetail: true, ignoreFocusOut: true },
  );
  if (!decal) return;
  const side = await vscode.window.showQuickPick(DecalSides.map((s) => ({ label: s.label, id: s.id })), { title: `EDGEfab: put it on which side of ${part.label}?`, ignoreFocusOut: true });
  if (!side) return;
  const spot = await vscode.window.showQuickPick(DecalSpots, { title: "EDGEfab: where on that side, as you look at it?", ignoreFocusOut: true });
  if (!spot) return;
  const sizes = [
    { label: "Small", description: "15 cm across", width: 0.15 as number | undefined },
    { label: "Medium", description: "30 cm across", width: 0.3 as number | undefined },
    { label: "Large", description: "60 cm across", width: 0.6 as number | undefined },
    { label: "Another width...", description: "in centimetres", width: undefined },
  ];
  const size = await vscode.window.showQuickPick(sizes, { title: "EDGEfab: how big? (its height follows the picture's shape)", ignoreFocusOut: true });
  if (!size) return;
  let width = size.width;
  if (width === undefined) {
    const cm = await vscode.window.showInputBox({ title: "EDGEfab: the decal's width, in centimetres", value: "40", ignoreFocusOut: true, validateInput: (v) => (Number(v) >= 1 && Number(v) <= 1000 ? undefined : "1 to 1000") });
    if (!cm) return;
    width = Number(cm) / 100;
  }
  const looks = entry.looks ?? [];
  const lookName = (a: string) => a.slice(entry.name.length + 1);
  let look: string | undefined;
  if (!looks.length) {
    look = await vscode.window.showInputBox({ title: "EDGEfab: the look's name (the original stays as it is)", value: "weathered", ignoreFocusOut: true });
    if (!look) return;
  } else {
    const pick = await vscode.window.showQuickPick([...looks.map((l) => ({ label: lookName(l.appearance) })), { label: "A new look..." }], { title: "EDGEfab: in which look? (the original stays as it is)", ignoreFocusOut: true });
    if (!pick) return;
    look = pick.label === "A new look..." ? await vscode.window.showInputBox({ title: "EDGEfab: the new look's name", value: "tagged", ignoreFocusOut: true }) : pick.label;
    if (!look) return;
  }
  try {
    const r = await withBridge(`EDGEfab: putting ${decal.label} on ${entry.title}'s ${part.label}`, (call) =>
      placeDecal({ item: entry.folder, part: part.part, decal: decal.mi, side: side.id, at: spot.at, width, look, call, version: __VERSION__ }),
    );
    view.refresh();
    log(`Put ${r.decal.title} on ${entry.title}'s ${part.label} (${side.id}, ${spot.label.toLowerCase()}) in ${r.look.appearance}: ${r.triangles} triangles, ${r.decal.width} × ${r.decal.height} m`);
    for (const n of r.notes) log(`  Note: ${n}`);
    // A spot behind another part (a recess behind glass or shelves): placed all the same, with a warning.
    const from = side.label.toLowerCase().replace(/ \(.*\)$/, "");
    const hiddenWords = r.hidden
      ? ` But seen from the ${from}, ${r.hidden.part} sits ${Math.round(r.hidden.by * 100)} cm in front of it, so it may be hidden: Remove Weathering takes it off; try another spot, or ${r.hidden.part}.`
      : r.ahead
        ? ` But about ${Math.round(r.ahead.share * 100)}% of it is hidden behind something of the ${part.label}'s own, up to ${Math.max(1, Math.round(r.ahead.by * 100))} cm in front (a shelf, its lip, or what stands in front): Remove Weathering takes it off; try a spot higher or lower, or a smaller size.`
      : r.setBack > 0.05
        ? ` That spot is ${Math.round(r.setBack * 100)} cm back from the ${from} of ${part.label}, in a recess, so in the game it may sit in shadow: Remove Weathering takes it off; try another spot, or a bigger size.`
        : "";
    const pick = await (hiddenWords ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab put ${r.decal.title} on ${entry.title}'s ${part.label}, ${Math.round(r.decal.width * 100)} × ${Math.round(r.decal.height * 100)} cm, in the look ${lookName(r.look.appearance)}.${r.bridged ? ` It lies flat over a seam there, as a sticker would.` : ""}${hiddenWords || " The original look stays. Add to Project carries it into the game."}`,
      "Open in 3D",
    );
    if (pick === "Open in 3D" && r.look.view) await openIn3D(path.join(entry.folder, "source", "raw", entry.name, r.look.view));
  } catch (e) {
    log(`Put a Decal On failed: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

async function removeDeskWeather(entry: DeskEntry, view: DeskView): Promise<void> {
  const looks = entry.looks ?? [];
  if (!looks.length) return;
  const lookName = (a: string) => a.slice(entry.name.length + 1);
  const picks = looks.flatMap((l) => [
    { label: lookName(l.appearance), description: "the whole look", look: lookName(l.appearance), part: undefined as string | undefined, decal: undefined as string | undefined },
    ...(Object.keys(l.parts).length + (l.decals?.length ?? 0) > 1 ? Object.keys(l.parts).map((m) => ({ label: `${lookName(l.appearance)}: ${m.slice(entry.name.length + 1) || m}`, description: "this part's weathering only", look: lookName(l.appearance), part: m as string | undefined, decal: undefined as string | undefined })) : []),
    ...(Object.keys(l.parts).length + (l.decals?.length ?? 0) > 1 ? (l.decals ?? []).map((d) => ({ label: `${lookName(l.appearance)}: ${d.title}`, description: `this decal only (${d.id})`, look: lookName(l.appearance), part: undefined as string | undefined, decal: d.id as string | undefined })) : []),
  ]);
  const pick = await vscode.window.showQuickPick(picks, { title: `EDGEfab: take what off ${entry.title}?`, ignoreFocusOut: true });
  if (!pick) return;
  try {
    // Its 3D tab first: the look's preview is deleted, or drawn again without the part.
    await releaseFolder(path.join(entry.folder, "source", "raw", entry.name, "weathering", pick.look));
    if (pick.decal) await removeDecal(entry.folder, pick.look, pick.decal, __VERSION__);
    else await removeWeather(entry.folder, pick.look, pick.part, __VERSION__);
    view.refresh();
    void vscode.window.showInformationMessage(`EDGEfab: ${pick.part || pick.decal ? `${pick.label} is` : `the look ${pick.look} is`} gone from ${entry.title}. Its original look was never changed.`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** A 3D tab's name: the prop's, and the look's too on a weathered look's own view. */
function viewTitle(prop: DeskEntry, glb: string): string {
  const look = /[\\/]weathering[\\/]([^\\/]+)[\\/]view\.glb$/i.exec(glb)?.[1];
  return look ? `${prop.title}: ${look}` : prop.title;
}

/** Opens a model in REDcode's 3D view, which shows its textures, its parts to show or hide, and its levels of detail. */
async function openIn3D(glb: string | undefined, preview?: string): Promise<void> {
  if (!glb || !fs.existsSync(glb)) {
    void vscode.window.showWarningMessage("EDGEfab: this prop has no model to show. Make it again to get one.");
    return;
  }
  if (!vscode.extensions.getExtension(RedcodeId)) {
    const pick = await vscode.window.showInformationMessage(
      "EDGEfab shows models in REDcode's 3D view, with their textures, parts and levels of detail. Install REDcode to see this one.",
      "Install REDcode",
      ...(preview ? ["Open Preview"] : []),
    );
    if (pick === "Install REDcode") void vscode.commands.executeCommand("workbench.extensions.search", RedcodeId);
    if (pick === "Open Preview" && preview) void vscode.commands.executeCommand("vscode.open", vscode.Uri.file(preview));
    return;
  }
  try {
    // A made Desk prop's parts take Use a Game Material... on a right-click (GM3, REDcode #57), its tab its name.
    const api = redcode();
    const prop = deskPropOf(glb);
    if (prop && typeof api?.openModel === "function" && typeof api.onPartAction === "function") {
      listenForParts(api);
      listenForLive();
      // One view for the prop: its own model, its game materials put on it, so Before and After compare them.
      const live = canMatch() && !!liveApi(api) && !!prop.prepared?.view && fs.existsSync(prop.prepared.view);
      if (live && isInside(glb, path.join(rawOf(prop), "game_materials"))) glb = prop.prepared!.view!;
      await api.openModel(glb, { title: viewTitle(prop, glb), partActions: DeskPartActions });
      showMotions(prop.folder);
      if (live && path.resolve(glb) === path.resolve(prop.prepared!.view!)) await refreshLive(prop);
      return;
    }
    if (await revealOpenTab(glb)) return;
    // A car or a game prop on the Desk: its tab says its name (and the car's look) too, not view.glb.
    const other = typeof api?.openModel === "function" ? listDesk().find((e) => isInside(glb!, e.folder)) : undefined;
    if (other?.building && api) {
      listenForParts(api);
      await api.openModel!(glb, { title: other.title, partActions: BuildingPartActions });
      return;
    }
    if (other) {
      const v = other.vehicle ? readVehicleItem(other.folder) : undefined, look = v && findLook(v, v.shown);
      await api!.openModel!(glb, { title: look ? `${other.title}: ${plainLook(look)}` : viewTitle(other, glb) });
      if (!other.vehicle) showMotions(other.folder);
      return;
    }
    await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(glb), "redcode.mesh");
  } catch (e) {
    log(`Open in 3D: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: REDcode's 3D view didn't open: ${message(e)}`);
  }
}

/** A model that isn't a Desk item's (a building kit's pieces) in REDcode's 3D view, its tab under `title`. */
async function openTitled(glb: string, title: string): Promise<void> {
  const api = vscode.extensions.getExtension(RedcodeId) ? redcode() : undefined;
  if (typeof api?.openModel === "function") await api.openModel(glb, { title });
  else await openIn3D(glb);
}

/**
 * Brings forward a tab already showing `target` (a file on disk, or a game path in REDcode's own scheme), in the pane it
 * is in. Opened again without its pane, VS Code puts a custom editor in the pane in use and closes the other (the
 * owner, 2026-12-21: a drum's 3D tab restored with the window moved panes on a click). Answers whether there was one.
 */
async function revealOpenTab(target: string): Promise<boolean> {
  const norm = (s: string) => s.replace(/\//g, "\\").replace(/^\\+/, "").toLowerCase();
  const want = norm(target);
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      const input = tab.input;
      if (!(input instanceof vscode.TabInputCustom)) continue;
      const uri = input.uri;
      const same = uri.scheme === "file" ? norm(uri.fsPath) === want : uri.scheme === "redcode-game" && norm(uri.path) === want;
      if (!same) continue;
      await vscode.commands.executeCommand("vscode.openWith", uri, input.viewType, { viewColumn: group.viewColumn, preview: false });
      return true;
    }
  }
  return false;
}

/**
 * A game mesh in REDcode's editor, with its materials and appearances, as Game Assets opens it (read straight from the
 * archives), or a project's copy of it. For a game prop on the Desk, its preview when REDcode can't. The owner's
 * finding, 2026-12-15: the plain preview looked like an older viewer beside REDcode's.
 */
async function openGameMeshInRedcode(from: MeshTarget, view?: string): Promise<void> {
  const why = await (async () => {
    const ext = vscode.extensions.getExtension<REDcodeApi>(RedcodeId);
    if (!ext) return "REDcode isn't installed";
    // REDcode reads the game's files through its REDbridge.
    if (!(await redcodeBridge())) return "REDcode's REDbridge isn't running";
    const api = redcode();
    if (typeof api?.openFile !== "function") return "this REDcode can't open a mesh for another tool: update it";
    const target = from.file && fs.existsSync(from.file) ? from.file : from.mesh!;
    if (await revealOpenTab(target)) return undefined;
    await api.openFile(target);
    return undefined;
  })().catch(message);
  if (!why) return;
  log(`${from.mesh ?? from.file} in REDcode: ${why}`);
  if (view) return openIn3D(view);
  void vscode.window.showWarningMessage(`EDGEfab shows a game mesh in REDcode, but ${why}.`);
}

const GameMaterialAction = "edgefab.gameMaterial";
const KeepAction = "edgefab.keepAsPainted";
const DeskPartActions = [{ id: GameMaterialAction, label: "Use a Game Material..." }, { id: KeepAction, label: "Keep as Painted" }];
const SwapPieceAction = "edgefab.swapPiece";
const BuildingPartActions = [{ id: SwapPieceAction, label: "Swap This Piece..." }];

/**
 * A made prop's 3D tabs after a window reload (REDcode #66, the owner's finding of 2026-12-25): REDcode brings the tab
 * back, and EDGEfab gives it its part actions, its Match Materials section and its parts' game materials again, where
 * it stands. Safe to run twice for one tab, since it may come from the event and from the list.
 */
async function keepModelTabs(): Promise<void> {
  const ext = vscode.extensions.getExtension<REDcodeApi>(RedcodeId);
  if (!ext) return;
  if (!ext.isActive) await ext.activate();
  const api = redcode();
  if (typeof api?.onModelRestored !== "function" || typeof api.openModels !== "function") return;
  const again = async (file: string) => {
    const prop = deskPropOf(file);
    if (!prop) {
      const game = listDesk().find((e) => !e.vehicle && isInside(file, e.folder));
      if (game?.building) {
        listenForParts(api);
        await api.openModel!(file, { title: game.title, reveal: false, partActions: BuildingPartActions });
        return;
      }
      if (game) showMotions(game.folder); // a game prop's view takes no part actions, and moves as well
      return;
    }
    if (!fs.existsSync(file)) return;
    listenForParts(api);
    listenForLive();
    await api.openModel!(file, { title: viewTitle(prop, file), reveal: false, partActions: DeskPartActions });
    showMotions(prop.folder);
    if (canMatch() && liveApi(api) && prop.prepared?.view && path.resolve(file) === path.resolve(prop.prepared.view)) await refreshLive(prop);
  };
  const tell = (file: string) => void again(file).catch((e) => log(`A 3D view brought back by the reload: ${message(e)}`));
  partSubscriptions?.push(api.onModelRestored((e) => tell(e.file)));
  for (const file of api.openModels()) tell(file);
}

/** The made Desk prop a model file belongs to (its view, a look's view, its game materials' view); not a game prop or a car. */
function deskPropOf(file: string): DeskEntry | undefined {
  const entry = listDesk().find((e) => isInside(file, e.folder));
  if (!entry?.prepared || entry.vehicle) return undefined;
  return isGameItem(path.join(entry.folder, "source", "raw", entry.name)) ? undefined : entry;
}

/** REDcode's API when its 3D view plays simple motions (REDcode #68). */
const playsMotions = () => {
  const api = redcode();
  return typeof api?.setModelMotions === "function" && typeof api.openModels === "function" ? (api as REDcodeApi & Required<Pick<REDcodeApi, "setModelMotions" | "openModels">>) : undefined;
};

/** One after another, so a slow answer never puts an older pick back over a newer one. */
let motionsShown: Promise<void> = Promise.resolve();
/** What moves on a prop, given to every 3D view of it that is open (its own and its looks'). */
function showMotions(folder: string, draft?: MotionDraft): void {
  const api = playsMotions();
  if (!api) return;
  motionsShown = motionsShown.then(async () => {
    for (const file of api.openModels().filter((f) => isInside(f, folder))) {
      try {
        const look = /[\\/]weathering[\\/]([^\\/]+)[\\/]view\.glb$/i.exec(file)?.[1];
        await api.setModelMotions(file, await viewMotions(folder, { look, draft }));
      } catch (e) {
        log(`The 3D view couldn't show what moves in ${path.basename(folder)}: ${message(e)}`);
      }
    }
  });
}

/** An open 3D view follows its prop: a motion set by an assistant, a new size or shape (a pivot moves with it), a decal placed. */
function followMotions(): vscode.Disposable {
  const desk = deskDir();
  fs.mkdirSync(desk, { recursive: true });
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(desk), "*.prop.asset/source/raw/*/{motion,prepared,weathering}.json"));
  const waiting = new Map<string, NodeJS.Timeout>();
  const changed = (uri: vscode.Uri) => {
    const folder = path.resolve(uri.fsPath, "../../../..");
    clearTimeout(waiting.get(folder));
    waiting.set(folder, setTimeout(() => (waiting.delete(folder), fs.existsSync(folder) && showMotions(folder)), 400));
  };
  watcher.onDidChange(changed);
  watcher.onDidCreate(changed);
  watcher.onDidDelete(changed);
  return { dispose: () => (watcher.dispose(), waiting.forEach((t) => clearTimeout(t))) };
}

/** The prop's 3D view for Add Motion's list; undefined when this REDcode's stands still. */
function motionView(entry: DeskEntry): MotionView | undefined {
  if (!playsMotions()) return undefined;
  return {
    isOpen: () => !!playsMotions()?.openModels().some((f) => isInside(f, entry.folder)),
    open: () => openIn3D(entry.model, entry.preview),
    show: (draft) => showMotions(entry.folder, draft),
  };
}

/** REDcode's part picks, heard once per window: Use a Game Material... on the part clicked. */
let partListener: vscode.Disposable | undefined;
/** For a building's part picks: what its commands need, set as EDGEfab starts. */
let buildingHooks: BuildingHooks | undefined;
let partSubscriptions: vscode.Disposable[] | undefined;
function listenForParts(api: REDcodeApi): void {
  if (partListener || typeof api.onPartAction !== "function") return;
  partListener = api.onPartAction((e) => {
    if (e.action === SwapPieceAction) {
      const building = listDesk().find((x) => x.building && isInside(e.file, x.folder));
      if (building && buildingHooks) void swapPieceDesk(buildingHooks, building.folder, e.material);
      return;
    }
    if (e.action !== GameMaterialAction && e.action !== KeepAction) return;
    const prop = deskPropOf(e.file);
    if (!prop || !deskView) return;
    // A part with no name of its own ("" or "default") leaves the choice of part to the modder.
    const given = prop.prepared?.materials.includes(e.material) ? e.material : undefined;
    if (e.action === KeepAction) {
      const why = !given ? "pick a part with a name of its own" : !e.point || e.space !== "gltf" ? "this REDcode doesn't say where you clicked: update it" : undefined;
      if (why) return void vscode.window.showWarningMessage(`EDGEfab: to keep something as painted, ${why}.`);
      void keepOnPart(prop, deskView, given!, [e.point!.x, e.point!.y, e.point!.z]).catch((err) => void vscode.window.showErrorMessage(`EDGEfab: ${message(err)}`));
      return;
    }
    void gameMaterialDeskPart(prop, deskView, given).catch((err) => void vscode.window.showErrorMessage(`EDGEfab: ${message(err)}`));
  });
  partSubscriptions?.push(partListener);
}

/** A Desk item as a click shows it: a game prop's own mesh, any other's model. */
const showEntry = (entry: DeskEntry): Promise<void> => {
  const game = !entry.vehicle ? (entry.madeFrom as { game?: { mesh?: string; file?: string } } | undefined)?.game : undefined;
  return game?.mesh ? openGameMeshInRedcode({ mesh: game.mesh, file: game.file }, entry.model) : openIn3D(entry.model, entry.preview);
};

/**
 * Closes the editor tabs showing files inside `folder`, such as an item's 3D view, before the folder is moved or
 * deleted: on Windows an open view keeps a watch on its folder, and the move fails (the owner's pass, 2026-11-14).
 * Answers whether any were closed.
 */
async function releaseFolder(folder: string): Promise<boolean> {
  const pictures = closePicturesUnder(folder);
  closeDecalsUnder(folder);
  closeFitUnder(folder);
  // REDcode's openModel tabs are panels with no file to find them by: REDcode closes them.
  const api = redcode();
  const models = typeof api?.closeModel === "function" ? await Promise.resolve(api.closeModel(folder)).catch(() => 0) : 0;
  if (models && !pictures) await new Promise((r) => setTimeout(r, 300));
  const inside = (uri: vscode.Uri | undefined) => !!uri && uri.scheme === "file" && isInside(uri.fsPath, folder);
  const tabs = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => {
    const input = t.input;
    if (input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputNotebook) return inside(input.uri);
    if (input instanceof vscode.TabInputTextDiff) return inside(input.original) || inside(input.modified);
    return false;
  });
  if (!tabs.length) {
    if (pictures) await new Promise((r) => setTimeout(r, 300));
    return pictures || models > 0;
  }
  await vscode.window.tabGroups.close(tabs);
  // Give the views a moment to let go of their watches.
  await new Promise((r) => setTimeout(r, 300));
  return true;
}

async function make(run: (progress: (step: string) => void, signal: AbortSignal) => Promise<MadeModel>, view: DeskView): Promise<void> {
  try {
    const made = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEfab", cancellable: true }, (progress, token) => {
      const abort = new AbortController();
      token.onCancellationRequested(() => abort.abort());
      return run((step) => progress.report({ message: step }), abort.signal);
    });
    report(made);
    view.refresh();
    const lods = new Set(made.prepared.submeshes.map((s) => s.lod)).size;
    const parts = made.prepared.parts?.length ? `, in ${made.prepared.parts.length} parts` : "";
    const size = made.prepared.sizeUnknown ? "Its size is unknown: Set Size before adding it to a project." : `${made.prepared.size.height.toFixed(2)} m tall, ready for the game.`;
    const blender = made.blender ? describeReport(made.blender).slice(1) : [];
    const pick = await (blender.length ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab made ${made.name}: ${lods} levels of detail${parts}. ${size}${blender.length ? ` ${blender.join(" ")}` : ""}${made.prepared.notes.length ? " See its notes on the Desk." : ""}`,
      ...(made.prepared.sizeUnknown ? ["Set Size"] : []),
      "Open in 3D",
      ...(made.preview ? ["Open Preview"] : []),
      "Reveal",
    );
    if (pick === "Set Size") await askSize(made.folder, made.name, made.prepared.size.height, view);
    if (pick === "Open in 3D") await openIn3D(made.prepared.view, made.preview);
    if (pick === "Open Preview" && made.preview) void vscode.commands.executeCommand("vscode.open", vscode.Uri.file(made.preview));
    if (pick === "Reveal") void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(made.folder));
  } catch (e) {
    log(`Failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick) output.show();
  }
}

/** A height in metres from the modder; undefined when they leave it empty or cancel. */
async function askHeight(title: string, prompt: string, current?: number): Promise<number | undefined> {
  const typed = await vscode.window.showInputBox({
    title,
    prompt,
    value: current ? String(+current.toFixed(2)) : "",
    placeHolder: "In metres, such as 1.8 for a vending machine, 0.9 for an oil drum, 0.3 for a lamp",
    ignoreFocusOut: true,
    validateInput: (v) => (!v.trim() || (Number(v) > 0 && Number(v) <= 100) ? null : "A height in metres, above 0 and up to 100."),
  });
  return typed?.trim() ? Number(typed) : undefined;
}

async function askSize(folder: string, title: string, current: number, view: DeskView): Promise<void> {
  const height = await askHeight(`EDGEfab: how tall is ${title}?`, "Its height in metres. It is scaled evenly to it. If it's in a project already, Add to Project again after.", current);
  if (!height) return;
  try {
    const p = await setSize(folder, height, { version: __VERSION__ });
    view.refresh();
    void vscode.window.showInformationMessage(`EDGEfab: ${title} is ${p.size.height.toFixed(2)} m tall now, ${p.size.width.toFixed(2)} × ${p.size.depth.toFixed(2)} m.`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** The Tripo key and plan, asked for when missing; undefined when the modder stops. */
async function readyForTripo(): Promise<{ key: string; plan: TripoPlan } | undefined> {
  let key: string | undefined;
  try {
    key = await getKey("tripo");
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
    return undefined;
  }
  if (!key) {
    // With REDcode's Keys, no key can also mean the modder said Don't Allow: REDcode's keys.status says which, and
    // then no password box. A REDcode without status can't say, so the message names both and opens the Keys view.
    const why = await noKeyWhy("tripo");
    if (why) {
      showNoKeyWhy(why);
      return undefined;
    }
    const shared = (await hasKeyStore()) && !(await knowsWhy());
    const go = await vscode.window.showInformationMessage(
      shared
        ? "EDGEfab can't read a Tripo key: none is set in REDcode's Keys, or EDGEfab isn't allowed to read it. To allow it: Forget Tool Permissions for Keys in REDcode's Keys view, then try again."
        : "Making a 3D model needs your own Tripo API key: Tripo makes it, with your credits.",
      "Set Tripo Key",
      ...(shared ? ["Open REDcode's Keys"] : []),
    );
    if (go === "Open REDcode's Keys") void vscode.commands.executeCommand("redcode.keys.focus");
    if (go !== "Set Tripo Key" || !(key = await setKey("tripo"))) return undefined;
  }
  const plan = readSettings().tripoPlan ?? (await askTripoPlan());
  return plan ? { key, plan } : undefined;
}

/** How much detail, in parts or not (the setting), how tall; then the cost, confirmed. */
async function askTripoSettings(title: string, fromPicture: boolean, key: string): Promise<{ request: Omit<TextToModel, "prompt">; height?: number } | undefined> {
  const parts = vscode.workspace.getConfiguration("edgefab").get<boolean>("generateInParts") ?? true;
  const views = fromPicture ? (Object.fromEntries(ViewNames.map((v) => [v, ""])) as Record<ViewName, string>) : undefined;
  const credits = (d: Detail) => tripoCredits({ ...DetailLevels[d].settings, views, parts });
  const picked = await vscode.window.showQuickPick(
    (Object.keys(DetailLevels) as Detail[]).map((d) => ({ label: DetailLevels[d].label, description: `about ${credits(d)} credits`, detail: DetailLevels[d].detail, d })),
    { title: `EDGEfab: how much detail for ${title}?`, placeHolder: parts ? "In parts, each with its own material (the edgefab.generateInParts setting)" : "In one piece (the edgefab.generateInParts setting)", ignoreFocusOut: true },
  );
  if (!picked) return undefined;
  let height: number | undefined;
  if (parts) {
    height = await askHeight(`EDGEfab: how tall is ${title}?`, "Tripo gives models in parts no real size. Its height in metres; leave it empty to set it later with Set Size.");
  }
  let balance = "";
  try {
    balance = ` You have ${(await tripoBalance({ key })).balance.toLocaleString("en-US")}.`;
  } catch (e) {
    log(`Tripo balance: ${message(e)}`);
  }
  const how = fromPicture ? "from its four views" : "from your words";
  const go = await vscode.window.showInformationMessage(`Make ${title} in 3D with Tripo, ${how}${parts ? ", in parts" : ""}? About ${credits(picked.d)} credits and 3 to 4 minutes.${balance}`, { modal: true }, "Generate 3D Model");
  if (go !== "Generate 3D Model") return undefined;
  return { request: { ...DetailLevels[picked.d].settings, parts }, height };
}

/** Make 3D: Tripo's model from a Desk item's picture (`take`, default the last). */
async function make3d(folder: string, title: string, view: DeskView, take?: number): Promise<void> {
  const tripo = await readyForTripo();
  if (!tripo) return;
  const settings = await askTripoSettings(title, true, tripo.key);
  if (!settings) return;
  await make(
    (progress, signal) => makeModel({ from: "picture", item: folder, take, request: settings.request, plan: tripo.plan }, { version: __VERSION__, onProgress: progress, call: { signal, key: tripo.key }, prepare: settings.height ? { height: settings.height } : undefined }),
    view,
  );
}

/** What the Pictures tab needs from here. */
function pictureHooks(view: DeskView): PictureTabHooks {
  return {
    openaiKey: () => keyOrAsk("openai"),
    make3d: (folder, title, take) => make3d(folder, title, view, take),
    changed: () => view.refresh(),
    log,
    icon: extensionUri ? vscode.Uri.joinPath(extensionUri, "images", "icon.png") : undefined,
  };
}

/** V's dolls are made once, from the game's files. */
function fitHooks(view: DeskView): FitTabHooks {
  return {
    makeDolls: (step) => withBridge("EDGEfab: making V's dolls", async (call, say) => {
      for (const body of DollBodies) {
        step(`Making V's ${body} doll from the game's files, once`);
        await makeDoll(call, body, { log: say });
      }
    }, undefined, true),
    changed: () => view.refresh(),
    icon: extensionUri ? vscode.Uri.joinPath(extensionUri, "images", "icon.png") : undefined,
  };
}

/** Opens a Desk item's Pictures tab. */
function showPictures(folder: string, view: DeskView, opts: { select?: number; focusPrompt?: boolean } = {}): void {
  openPictures(folder, pictureHooks(view), opts);
}

/** A clean object, or one with the wear its words give it (GM8c). The last choice comes first. */
async function askClean(words: string): Promise<boolean | undefined> {
  const both = [
    { label: "$(paintcan) As described", detail: "Any wear, dirt and graffiti in your words is painted into its textures.", clean: false },
    { label: "$(sparkle) Clean", detail: "Brand new, in plain even materials, which Match Materials fits best. Add rust, dirt and graffiti after, as the game's own: Weather a Part and Put a Decal On.", clean: true },
  ];
  if (readSettings().cleanObject) both.reverse();
  const picked = await vscode.window.showQuickPick(both, { title: `EDGEfab: how worn is "${words}"?`, ignoreFocusOut: true });
  if (picked) writeSettings({ cleanObject: picked.clean });
  return picked?.clean;
}

/** Picture first, step 1: draws the four views, then opens them in the Pictures tab, where they're changed or made 3D. */
async function drawAndOffer(words: string, clean: boolean, item: string | undefined, view: DeskView): Promise<void> {
  const key = await keyOrAsk("openai");
  if (!key) return;
  let drawn: Awaited<ReturnType<typeof drawPicture>>;
  try {
    drawn = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEfab", cancellable: true }, (progress, token) => {
      const abort = new AbortController();
      token.onCancellationRequested(() => abort.abort());
      progress.report({ message: "Drawing it from four sides (about 30 seconds)..." });
      return drawPicture(words, { version: __VERSION__, item, clean, call: { signal: abort.signal, key } });
    });
  } catch (e) {
    log(`Picture: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
    return;
  }
  log(`Drew ${drawn.name}, picture ${drawn.take.take}, in ${drawn.take.seconds} s: ${drawn.take.sheet}`);
  view.refresh();
  showPictures(drawn.folder, view, { select: drawn.take.take, focusPrompt: true });
}

/** How strongly to glow, in plain words, with a number one click away. */
async function askStrength(title: string, current?: number): Promise<number | undefined> {
  const picked = await vscode.window.showQuickPick(
    [
      ...GlowLevels.map((l) => ({ label: l.label, description: `strength ${l.strength}${l.strength === current ? " (now)" : ""}`, detail: l.detail, strength: l.strength as number | undefined })),
      { label: "A number...", description: current !== undefined ? `now ${current}` : "", detail: "0.125 is about the limit of what shows in the game; 8 is white-hot", strength: undefined },
    ],
    { title, placeHolder: "It depends on how much of it glows and where it stands: try one, look at it in the game, change it", ignoreFocusOut: true },
  );
  if (!picked) return undefined;
  if (picked.strength !== undefined) return picked.strength;
  const typed = await vscode.window.showInputBox({
    title,
    prompt: "A glow strength, above 0 and up to 64.",
    value: current !== undefined ? String(current) : "1",
    ignoreFocusOut: true,
    validateInput: (v) => (Number(v) > 0 && Number(v) <= 64 ? null : "A number above 0, up to 64."),
  });
  return typed ? Number(typed) : undefined;
}

/** Runs a change to an item's glow, then says what happened and offers the 3D view. */
async function changeGlow(view: DeskView, entry: { model?: string; preview?: string }, run: () => Promise<GlowResult>, said: (r: GlowResult) => string): Promise<void> {
  try {
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEfab: the glow" }, run);
    view.refresh();
    for (const n of r.notes) log(`Note: ${n}`);
    const pick = await vscode.window.showInformationMessage(`EDGEfab: ${said(r)}${r.notes.length ? ` ${r.notes.join(" ")}` : ""} If it's in a project already, Add to Project again to carry it over.`, "Open in 3D");
    if (pick) await openIn3D(r.view ?? entry.model, entry.preview);
  } catch (e) {
    log(`Glow: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

/** The project to add to: REDcode's open one, else one the modder picks. */
async function pickProject(): Promise<ProjectFolders | undefined> {
  const open = redcode()?.project?.();
  const fromRedcode = open ? projectFolders(open.dir) : undefined;
  if (fromRedcode) return fromRedcode;
  const picked = await vscode.window.showOpenDialog({
    title: "Add to which WolvenKit project?",
    openLabel: "Add to This Project",
    filters: { "WolvenKit projects": ["cpmodproj"] },
    canSelectMany: false,
  });
  if (!picked?.[0]) return undefined;
  const p = projectFolders(picked[0].fsPath);
  if (!p) void vscode.window.showErrorMessage(`EDGEfab: ${picked[0].fsPath} is not a WolvenKit project.`);
  return p;
}

/** REDcode was waited for once this session and had no REDbridge: it isn't waited for again. */
let redcodeHasNoBridge = false;

/**
 * REDcode's running REDbridge, waiting up to 15 s for it once: REDcode starts it as it activates, so just after a
 * window opens it isn't there yet (EDGEweb's run, 2026-12-15: Game Assets failed on every reload).
 */
async function redcodeBridge(): Promise<unknown> {
  const now = redcode()?.bridge();
  const ext = vscode.extensions.getExtension<REDcodeApi>(RedcodeId);
  if (now || !ext || redcodeHasNoBridge) return now;
  try {
    if (!ext.isActive) await ext.activate();
    const until = Date.now() + 15000;
    while (!redcode()?.bridge() && Date.now() < until) await new Promise((r) => setTimeout(r, 250));
  } catch (e) {
    log(`REDcode: ${message(e)}`);
  }
  const bridge = redcode()?.bridge();
  redcodeHasNoBridge = !bridge;
  return bridge;
}

/** Runs `run` with REDbridge's call function and a progress line: REDcode's REDbridge when REDcode has one, else one of our own for this run. */
/** `cancel`: the notification has a Cancel, which aborts it. A step may say how much further it is, in percent. */
async function withBridge<T>(title: string, run: (call: BridgeCall, step: (m: string, increment?: number) => void) => Promise<T>, cancel?: AbortController, quiet = false): Promise<T> {
  const shared = await redcodeBridge();
  let own: Awaited<ReturnType<typeof startBridge>> | undefined;
  try {
    return await vscode.window.withProgress({ location: quiet ? vscode.ProgressLocation.Window : vscode.ProgressLocation.Notification, title, cancellable: !!cancel }, async (progress, token) => {
      if (cancel) token.onCancellationRequested(() => cancel.abort());
      const step = (m: string, increment?: number) => {
        log(m);
        progress.report({ message: m.trim(), increment });
      };
      let call: BridgeCall;
      if (shared) call = callOf(shared);
      else {
        step("Starting REDbridge");
        own = await startBridge(log);
        call = own.call;
      }
      return run(call, step);
    });
  } finally {
    own?.client.stop();
  }
}

const collisionSetting = () => vscode.workspace.getConfiguration("edgefab").get<Collision>("collision") ?? DefaultCollision;

/** EDGEmat's layerPart (its API, 0.4 and later) for weathered looks, or undefined without it. */
async function edgematLayers(projectDir: string): Promise<LayerPartCall | undefined> {
  const ext = vscode.extensions.getExtension<{ layerPart?: (req: Record<string, unknown>) => Promise<{ written?: string[]; notes?: string[]; kept?: number }> }>(EdgematId);
  if (!ext) return undefined;
  const api = await ext.activate().then((a) => a, () => undefined);
  if (typeof api?.layerPart !== "function") return undefined;
  return async (ask) => {
    const r = await api.layerPart!({ project: projectDir, ...ask });
    return { written: r.written, notes: r.notes, kept: r.kept };
  };
}

/** What moves by itself in a prop just added (MOb), for its message; the solid part is said once, by `how` or the note. */
function motionSaid(r: { motion?: string[]; motionNotes?: string[]; solid?: boolean }): string {
  const moves = r.motion?.length ? ` In the game ${r.motion.join("; ")}.` : "";
  const notes = (r.motionNotes ?? []).filter((n) => !(r.solid === false && n.startsWith("It moves, so it isn't solid")));
  return `${moves}${notes.map((n) => ` ${n}`).join("")}`;
}

/** What gives V a worn prop's item, for the game's console (Cyber Engine Tweaks). */
async function copyItemCommand(items: { record: string }[]): Promise<void> {
  await vscode.env.clipboard.writeText(items.map((i) => `Game.AddToInventory("${i.record}", 1)`).join("; "));
  void vscode.window.setStatusBarMessage(`EDGEfab: copied. Paste it in Cyber Engine Tweaks' console in the game and V has ${items.length === 1 ? "it" : "them"}`, 8000);
}

/**
 * Add to Project. `startOver`: every texture made again and every part back on the model's own textures.
 * `thenEdgemat`: the mesh opens in EDGEmat as soon as it is in the project.
 */
async function addItemToProject(folder: string, title: string, startOver = false, picked?: Awaited<ReturnType<typeof pickProject>>, thenEdgemat = false): Promise<void> {
  const project = picked ?? (await pickProject());
  if (!project) return;
  const collision = collisionSetting();
  try {
    const layerPart = await edgematLayers(project.dir);
    const result = await withBridge(`EDGEfab: adding ${title} to ${project.name}`, (call, step) =>
      addToProject({ item: folder, project, call, collision, layerPart, log: step, giveWorn: vscode.workspace.getConfiguration("edgefab").get<boolean>("giveWornItems") ?? true, ...(startOver ? { textures: "remake" as const, parts: "model" as const } : {}) }),
    );
    log(`Added ${title} to ${project.name}${result.replaced ? " (replacing the earlier one)" : ""}: ${result.entity}`);
    for (const f of result.files) log(`  ${f}`);
    for (const n of result.notes) log(`  Note: ${n}`);
    const how = collision !== "none" && result.solid === false ? "not solid, since it moves" : collision === "physical" ? "solid (a physical mesh with a box)" : collision === "box" ? "solid (a box collider)" : "with no collision";
    // Adding it again: what was kept, in plain words, and a way to start over.
    const propName = path.win32.basename(result.mesh, ".mesh");
    // A part's name: the item's own (a game prop's materials are the game's entries), else its material's without the prop's name.
    const ownParts = listDesk().find((e) => e.folder === folder)?.prepared?.parts ?? [];
    const partName = (material: string) => ownParts.find((x) => x.material === material)?.name ?? (material.startsWith(`${propName}_`) ? material.slice(propName.length + 1) : material);
    // A game prop (FMd): say it is a copy, and that its decals stay on the Desk for now.
    const gameWords = result.notes.filter((n) => /^A copy of the game's|stay on the Desk for now/.test(n)).map((n) => ` ${n}`).join("");
    const keptWords = result.kept.length ? ` ${result.kept.length === result.materials.length ? "Its materials are unchanged, so they were kept" : `${result.kept.length} of its ${result.materials.length} materials are unchanged and were kept`}.` : "";
    const texturesWords = result.texturesKept ? ` ${result.texturesKept} unchanged texture${result.texturesKept > 1 ? "s were" : " was"} kept in what was made again.` : "";
    const swappedWords = result.swapped.length ? ` ${result.swapped.map((s) => partName(s.material)).join(", ")} ${result.swapped.length > 1 ? "keep the materials" : "keeps the material"} you gave ${result.swapped.length > 1 ? "them" : "it"}.` : "";
    // Weathered looks: each its own entity to place; a part left unweathered says why (in the log too).
    const lookWords = result.looks
      .map((l) => {
        const name = l.appearance.slice(propName.length + 1);
        const skipped = l.skipped.length ? `; ${l.skipped.map((s) => partName(s.part)).join(", ")} left as ${l.skipped.length > 1 ? "they are" : "it is"}: ${l.skipped[0].why}` : "";
        return l.parts.length || l.decals.length ? ` The look ${name} is ${path.win32.basename(l.entity)}${skipped}.` : ` The look ${name} isn't in the project: ${l.skipped[0]?.why ?? "nothing to weather"}.`;
      })
      .join("");
    const again = result.kept.length || result.texturesKept || result.swapped.length ? ["Start Over..."] : [];
    const meshFile = path.join(project.archive, ...result.mesh.split("\\"));
    if (thenEdgemat) await openInEdgemat(meshFile);
    const reveal = revealLabel();
    const actions = [...(hasEdgemat() && !thenEdgemat ? ["Open in EDGEmat"] : []), ...(packAndPlay() ? ["Pack and Play"] : []), ...(result.worn ? ["Copy Item Command"] : []), reveal, ...again];
    const wornWords = result.worn ? ` V can wear it: it goes in Equipment-EX's ${result.worn.slots.extraWords.toLowerCase()} slot, or takes the place of ${result.worn.slots.baseWords} without that mod.${result.worn.items.length > 1 ? " Each look is an item of its own." : ""} ${result.worn.give ? `The mod gives V ${result.worn.items.length > 1 ? "them" : "it"} once, as a save loads; it needs ArchiveXL, TweakXL and redscript.` : "It needs ArchiveXL and TweakXL."}` : "";
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab added ${title} to ${project.name}, ${how}.${keptWords}${texturesWords}${swappedWords} Place ${path.win32.basename(result.entity)} with EDGEbuilder, or spawn it.${wornWords}${motionSaid(result)}${lookWords}${gameWords}`,
      ...actions,
    );
    if (pick === "Start Over...") {
      const go = await vscode.window.showWarningMessage(
        `Add ${title} to ${project.name} from scratch?`,
        {
          modal: true,
          detail: `Every texture is made again, which takes minutes.${result.swapped.length ? ` ${result.swapped.map((s) => partName(s.material)).join(", ")} ${result.swapped.length > 1 ? "go" : "goes"} back on the model's own texture: the material you gave ${result.swapped.length > 1 ? "them" : "it"} is taken off.` : ""}`,
        },
        "Start Over",
      );
      if (go === "Start Over") await addItemToProject(folder, title, true, project);
      return;
    }
    if (pick === "Open in EDGEmat") await openInEdgemat(meshFile);
    if (pick === "Pack and Play") await packAndPlay()?.();
    if (pick === "Copy Item Command") await copyItemCommand(result.worn!.items);
    if (pick === reveal) await revealInProject(meshFile);
  } catch (e) {
    log(`Add to Project failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick) output.show();
  }
}

// ---- the Library -----------------------------------------------------------------------------------------

/** The Library's root; asks where to make it when there is none (Documents\EDGE Library offered), or `always`. */
async function askLibraryRoot(always = false): Promise<string | undefined> {
  const root = libraryRoot();
  if (root && !always) return root;
  const recorded = recordedLibraryRoot();
  const suggested = suggestedLibraryRoot();
  const picked = await vscode.window.showQuickPick(
    [
      ...(root ? [{ label: "$(check) Keep it where it is", detail: root, where: root as string | undefined }] : []),
      ...(suggested !== root ? [{ label: "$(library) Documents\\EDGE Library", description: "(suggested)", detail: suggested, where: suggested as string | undefined }] : []),
      { label: "$(folder-opened) Choose a folder...", detail: "Anywhere outside the game's folder, such as a bigger drive", where: undefined as string | undefined },
    ],
    {
      title: recorded && !root ? `EDGEfab: the Library's folder is missing (${recorded}). Where is it now?` : "EDGEfab: where should the EDGE Library be?",
      placeHolder: "One folder every EDGE tool shares, outside any project, for props and other things you reuse. Its folders inside are yours to name",
      ignoreFocusOut: true,
    },
  );
  if (!picked) return undefined;
  let where = picked.where;
  if (!where) {
    const documents = path.join(os.homedir(), "Documents");
    const chosen = await vscode.window.showOpenDialog({ title: "The EDGE Library's folder", defaultUri: vscode.Uri.file(fs.existsSync(documents) ? documents : os.homedir()), openLabel: "Use This Folder", canSelectFolders: true, canSelectFiles: false, canSelectMany: false });
    if (!chosen?.[0]) return undefined;
    where = chosen[0].fsPath;
  }
  if (where === root) return root;
  try {
    const set = setLibraryRoot(where, { gameDir: await gameFolder() });
    log(`The EDGE Library is ${set} (for every EDGE tool)`);
    libraryView.refresh();
    return set;
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
    return undefined;
  }
}

/** The modder's own folder in Library props' game paths; asked once. */
async function askModder(always = false): Promise<string | undefined> {
  const current = modderFolder();
  if (current && !always) return current;
  const typed = await vscode.window.showInputBox({
    title: "EDGEfab: your own folder in the game's files",
    prompt: "Props you keep in the Library go under <this>\\props\\<name>\\ in the game's files, the same in every project. Lowercase letters, digits and _, such as your modder name.",
    value: current,
    ignoreFocusOut: true,
    validateInput: (v) => (slug(v, "") ? null : "Letters or digits, please."),
  });
  if (!typed?.trim()) return undefined;
  const set = setModderFolder(typed);
  if (set !== typed.trim()) void vscode.window.showInformationMessage(`EDGEfab: your folder in game paths is "${set}".`);
  return set;
}

/** A Library folder for a new item, and whether to use its game path: the last choices first. */
async function askLibraryPlace(root: string, gameFolderOf: string): Promise<{ folder: string; useGamePath: boolean } | undefined> {
  const folder = await askLibraryFolder(root);
  if (folder === undefined) return undefined;
  const where = folder || "the Library's top";
  const ways = [
    { label: `$(folder) In ${where}`, detail: "As it is, in the folder you picked", useGamePath: false },
    { label: "$(file-directory) In folders matching its game path", detail: `${where}/${gameFolderOf.split("\\").join("/")}/: the Library then browses like the game's files`, useGamePath: true },
  ];
  if (readSettings().useGamePath) ways.reverse();
  const way = await vscode.window.showQuickPick(ways, { title: "EDGEfab: use the game path?", placeHolder: "Your choice, offered again next time", ignoreFocusOut: true });
  if (!way) return undefined;
  return { folder, useGamePath: way.useGamePath };
}

/** A Library folder for a new item, the last one used first; "" the Library's top. */
async function askLibraryFolder(root: string): Promise<string | undefined> {
  const last = readSettings().libraryFolder;
  type Item = vscode.QuickPickItem & { folder?: string; make?: boolean };
  const folders = libraryFolders(root);
  const items: Item[] = [
    ...(last !== undefined && (last === "" || folders.includes(last)) ? [{ label: `$(history) ${last || "The Library's top"}`, description: "(last used)", folder: last }] : []),
    { label: "$(new-folder) New folder...", detail: "Such as Production/Props: your own names, made now", make: true },
    ...(last !== "" ? [{ label: "$(home) The Library's top", folder: "" }] : []),
    ...folders.filter((f) => f !== last).map((f) => ({ label: `$(folder) ${f}`, folder: f })),
  ];
  const picked = await vscode.window.showQuickPick(items, { title: "EDGEfab: which Library folder?", placeHolder: "The folders are yours: tools never make them on their own", ignoreFocusOut: true, matchOnDetail: true });
  if (!picked) return undefined;
  let folder = picked.folder;
  if (picked.make) {
    const typed = await vscode.window.showInputBox({
      title: "EDGEfab: a new Library folder",
      prompt: "A folder under the Library, with / between folders, such as Production/Props",
      ignoreFocusOut: true,
      validateInput: (v) => {
        try {
          return safeFolder(v) ? null : "A folder name, please.";
        } catch (e) {
          return message(e);
        }
      },
    });
    if (!typed) return undefined;
    folder = safeFolder(typed);
  }
  return folder ?? "";
}

/** Desk items being added to the Library: a second Add to Library on one waits its turn by being refused. */
const addingToLibrary = new Set<string>();

async function addDeskToLibrary(entry: DeskEntry): Promise<void> {
  if (addingToLibrary.has(entry.folder)) {
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title} is being added to the Library already.`);
    return;
  }
  addingToLibrary.add(entry.folder);
  try {
    await addDeskToLibraryOnce(entry);
  } finally {
    addingToLibrary.delete(entry.folder);
  }
}

async function addDeskToLibraryOnce(entry: DeskEntry): Promise<void> {
  if (!entry.prepared) {
    void vscode.window.showWarningMessage(`EDGEfab: ${entry.title} isn't a model yet. Generate its 3D model first.`);
    return;
  }
  if (entry.prepared.sizeUnknown) {
    const go = await vscode.window.showWarningMessage(`EDGEfab: ${entry.title}'s size is unknown. Set its size first, so it goes in the Library at its real size.`, "Set Size");
    if (go) await askSize(entry.folder, entry.title, entry.prepared.size.height, deskView);
    return;
  }
  const root = await askLibraryRoot();
  if (!root) return;
  let id: string | undefined;
  try {
    id = (JSON.parse(fs.readFileSync(path.join(entry.folder, "asset.json"), "utf8")) as AssetRecord).id;
  } catch {
    id = undefined;
  }
  const existing = id ? assetById(root, id) : undefined;
  let modder = modderFolder() ?? "";
  let place = { folder: "", useGamePath: false };
  if (existing) {
    const go = await vscode.window.showInformationMessage(
      `Update ${entry.title} in the Library?`,
      { modal: true, detail: `It's version ${existing.version ?? 1} there, in ${existing.rel}. This makes version ${(existing.version ?? 1) + 1}, in the same place; projects that took it can refresh.` },
      "Update It",
    );
    if (go !== "Update It") return;
  } else {
    const m = await askModder();
    if (!m) return;
    modder = m;
    const p = await askLibraryPlace(root, propGameFolder(modder, entry.name));
    if (!p) return;
    place = p;
  }
  try {
    if (existing) await releaseFolder(existing.folder);
    const gameDir = await gameFolder();
    const r = await withBridge(`EDGEfab: ${existing ? "updating" : "adding"} ${entry.title} ${existing ? "in" : "to"} the Library`, (call, step) =>
      addToLibrary({ item: entry.folder, root, folder: place.folder, useGamePath: place.useGamePath, modder, call, collision: collisionSetting(), tool: `EDGEfab ${__VERSION__}`, gameDir, layerPartFor: (p) => edgematLayers(p.dir), log: step }),
    );
    if (!existing) writeSettings({ libraryFolder: place.folder, useGamePath: place.useGamePath });
    log(`${r.updated ? "Updated" : "Added"} ${entry.title} in the Library: ${r.rel}, version ${r.version}, ${r.files} game files`);
    for (const n of r.notes) log(`  Note: ${n}`);
    for (const l of r.looks) for (const s of l.skipped) log(`  Look ${l.appearance}: ${s.part} left as it is: ${s.why}`);
    deskView.refresh();
    libraryView.refresh();
    // Its weathered looks go with it, each its own entity; one that couldn't says why.
    const lookWords = r.looks
      .map((l) => {
        const name = l.appearance.slice(path.win32.basename(r.main, ".ent").length + 1);
        return l.parts.length || l.decals.length ? ` With the look ${name}${l.skipped.length ? ` (${l.skipped.length} part${l.skipped.length > 1 ? "s" : ""} left as before, see the log)` : ""}.` : ` The look ${name} stayed on the Desk: ${l.skipped[0]?.why ?? "nothing to weather"}.`;
      })
      .join("");
    const pick = await vscode.window.showInformationMessage(`EDGEfab: ${entry.title} is in the Library${r.updated ? `, version ${r.version}` : ""}: ${r.rel}.${lookWords}`, "Add to Project", "Reveal");
    if (pick === "Reveal") void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(r.folder));
    if (pick === "Add to Project") {
      const a = readAsset(root, r.folder);
      if (a) await libraryToProject(a);
    }
  } catch (e) {
    log(`Add to Library failed: ${message(e)}`);
    const pick = await vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`, "Show Log");
    if (pick) output.show();
  }
}

async function libraryToProject(a: LibraryAsset): Promise<void> {
  const root = libraryRoot();
  if (!root) return;
  const project = await pickProject();
  if (!project) return;
  try {
    const r = addFromLibrary(a, project, root);
    log(`Added ${a.title} (version ${r.version}) from the Library to ${project.name}: ${r.entity}`);
    for (const f of r.files) log(`  ${f}`);
    const reveal = revealLabel();
    const actions = [...(packAndPlay() ? ["Pack and Play"] : []), reveal];
    const pick = await vscode.window.showInformationMessage(
      `EDGEfab ${r.replaced ? "updated" : "added"} ${a.title} (version ${r.version}) from the Library into ${project.name}. Place ${path.win32.basename(r.entity)} with EDGEbuilder, or spawn it.${motionSaid(r)}${r.looks.map((l) => ` The look ${l.name} is ${path.win32.basename(l.entity)}.`).join("")}`,
      ...actions,
    );
    if (pick === "Pack and Play") await packAndPlay()?.();
    if (pick === reveal) await revealInProject(path.join(project.archive, ...r.entity.split("\\")));
  } catch (e) {
    log(`Add to Project from the Library failed: ${message(e)}`);
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

async function libraryEdit(a: LibraryAsset): Promise<void> {
  const root = libraryRoot();
  if (!root) return;
  const tool = `EDGEfab ${__VERSION__}`;
  try {
    let r;
    try {
      r = editOnDesk(a, root, { tool });
    } catch (e) {
      if (!(e instanceof LibraryError) || !/on the Desk already/.test(e.message)) throw e;
      const go = await vscode.window.showWarningMessage(`${a.title} is on the Desk already.`, { modal: true, detail: "Replace the Desk's copy with the Library's? The Desk's may have changes not yet in the Library." }, "Replace It");
      if (go !== "Replace It") return;
      const onDesk = /on the Desk already: (.+)$/.exec(e.message)?.[1];
      if (onDesk) await releaseFolder(onDesk);
      r = editOnDesk(a, root, { tool, replace: true });
    }
    deskView.refresh();
    void vscode.window.showInformationMessage(`EDGEfab: ${a.title} is on the Desk. Change it there, then Add to Library to update it (version ${(a.version ?? 1) + 1}).`);
    log(`Copied ${a.rel} to the Desk: ${r.folder}`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

async function refreshFromLibrary(): Promise<void> {
  const root = libraryRoot();
  if (!root) {
    void vscode.window.showInformationMessage("EDGEfab: no EDGE Library is set up yet.");
    return;
  }
  const project = await pickProject();
  if (!project) return;
  const lines = refreshList(project.dir, root);
  if (!lines.length) {
    void vscode.window.showInformationMessage(`EDGEfab: ${project.name} has no props from the Library.`);
    return;
  }
  const newer = lines.filter((l) => l.state === "newer" && l.prop);
  const missing = lines.filter((l) => l.state === "missing");
  const missingWords = missing.length ? ` ${missing.length} ${missing.length > 1 ? "aren't" : "isn't"} in the Library any more: ${missing.map((l) => l.entry.path).join(", ")}.` : "";
  if (!newer.length) {
    void vscode.window.showInformationMessage(`EDGEfab: ${project.name}'s props from the Library are up to date.${missingWords}`);
    return;
  }
  const picked = await vscode.window.showQuickPick(
    newer.map((l) => ({ label: l.prop!.title, description: `version ${l.entry.version ?? "?"} → ${l.prop!.version}`, detail: l.prop!.rel, picked: true, line: l })),
    { title: `EDGEfab: newer in the Library, for ${project.name}`, placeHolder: "The ones ticked are copied in, replacing the project's", canPickMany: true, ignoreFocusOut: true },
  );
  if (!picked?.length) return;
  try {
    for (const p of picked) {
      const r = addFromLibrary(p.line.prop!, project, root);
      log(`Refreshed ${p.label} in ${project.name} to version ${r.version}`);
    }
    void vscode.window.showInformationMessage(`EDGEfab: ${picked.length} prop${picked.length > 1 ? "s" : ""} refreshed in ${project.name}. Pack it again to see them in the game.${missingWords}`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
  }
}

export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel("EDGEfab");
  extensionUri = context.extensionUri;
  void initKeys(context, log);
  const version = __VERSION__;
  log(`EDGEfab ${version}`);
  registerWiki(context);
  // The inline Open in EDGEmat shows only with EDGEmat installed and on (the menu's stays, to find it).
  const edgematContext = () => void vscode.commands.executeCommand("setContext", "edgefab.hasEdgemat", hasEdgemat());
  edgematContext();
  context.subscriptions.push(vscode.extensions.onDidChange(edgematContext));
  partSubscriptions = context.subscriptions;
  const view = new DeskView();
  // A Pictures tab open when the window reloads comes back.
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer("edgefab.pictures", {
      deserializeWebviewPanel: async (panel, state) => restorePictures(panel, state, pictureHooks(view)),
    }),
    vscode.window.registerWebviewPanelSerializer("edgefab.fit", {
      deserializeWebviewPanel: async (panel, state) => restoreFit(panel, state, fitHooks(view)),
    }),
  );
  deskView = view;
  const buildings: BuildingHooks = { withBridge, log, open: (glb) => openIn3D(glb), failed: carFailed, version, refresh: () => view.refresh(), release: releaseFolder,
    pickProject,
    openProject: () => {
      const open = redcode()?.project?.();
      return open ? projectFolders(open.dir) : undefined;
    },
    packAndPlay, revealLabel, reveal: revealInProject,
  };
  buildingHooks = buildings;
  context.subscriptions.push(followMotions());
  void keepModelTabs().catch((e) => log(`3D tabs after a reload: ${message(e)}`));
  libraryView = new LibraryView();
  libraryView.refresh();

  const projectView = new ProjectView(context);
  const gameAssets = new GameAssetsView(withBridge, async () => {
    const b = await redcodeBridge();
    return b ? callOf(b) : undefined;
  }, log);

  // A development build (F5, a branch's worktree) leaves the installed server alone, so the owner's assistant keeps
  // the one it was given; Connect an Assistant still copies it on purpose (the Character Designer session's finding).
  if (context.extensionMode !== vscode.ExtensionMode.Development) installServer(context.extensionPath, log);
  else log("MCP: a development build leaves the installed server as it is; Connect an Assistant (MCP)... puts this build's in place");
  context.subscriptions.push(
    output,
    // Each tree carries its Search and Filter's mark in its header (viewQuery.ts).
    (() => {
      const tree = vscode.window.createTreeView("edgefab.desk", { treeDataProvider: view });
      view.query.attach(tree);
      context.subscriptions.push(...view.open.watch(tree));
      return tree;
    })(),
    // Read again whenever the view comes into sight, in case a change went by unseen.
    (() => {
      const tree = vscode.window.createTreeView("edgefab.project", { treeDataProvider: projectView });
      projectView.query.attach(tree);
      context.subscriptions.push(...projectView.open.watch(tree));
      tree.onDidChangeVisibility((e) => e.visible && projectView.refresh());
      return tree;
    })(),
    (() => {
      const tree = vscode.window.createTreeView("edgefab.library", { treeDataProvider: libraryView! });
      libraryView!.query.attach(tree);
      context.subscriptions.push(...libraryView!.open.watch(tree));
      return tree;
    })(),
    vscode.commands.registerCommand("edgefab.desk.filter", () => view.query.askFilter()),
    vscode.commands.registerCommand("edgefab.desk.filterChange", () => view.query.askFilter()),
    vscode.commands.registerCommand("edgefab.desk.clearFilter", () => view.query.setFilter()),
    vscode.commands.registerCommand("edgefab.desk.search", () => view.query.askSearch("Loose words: what it is or was made from, a part, a look, a material (vending neon, rusty, steel)")),
    vscode.commands.registerCommand("edgefab.desk.searchChange", () => vscode.commands.executeCommand("edgefab.desk.search")),
    vscode.commands.registerCommand("edgefab.desk.clearSearch", () => view.query.setSearch()),
    vscode.commands.registerCommand("edgefab.project.filter", () => projectView.query.askFilter()),
    vscode.commands.registerCommand("edgefab.project.filterChange", () => projectView.query.askFilter()),
    vscode.commands.registerCommand("edgefab.project.clearFilter", () => projectView.query.setFilter()),
    vscode.commands.registerCommand("edgefab.library.search", () => libraryView!.query.askSearch("Loose words: what an item is or was made from, a part, a look, a weathering (neon, rust, crate)")),
    vscode.commands.registerCommand("edgefab.library.searchChange", () => vscode.commands.executeCommand("edgefab.library.search")),
    vscode.commands.registerCommand("edgefab.library.clearSearch", () => libraryView!.query.setSearch()),
    vscode.commands.registerCommand("edgefab.library.filter", () => libraryView!.query.askFilter()),
    vscode.commands.registerCommand("edgefab.library.filterChange", () => libraryView!.query.askFilter()),
    vscode.commands.registerCommand("edgefab.library.clearFilter", () => libraryView!.query.setFilter()),
    vscode.commands.registerCommand("edgefab.project.refresh", () => projectView.refresh()),
    vscode.commands.registerCommand("edgefab.revealInRedcode", async (item: unknown) => {
      const file = projectFileOf(item);
      if (file) await revealInProject(file);
    }),
    vscode.commands.registerCommand("edgefab.copyEntityPath", async (item: unknown) => {
      const prop = projectPropOf(item);
      if (!prop) return;
      await vscode.env.clipboard.writeText(prop.entity);
      void vscode.window.setStatusBarMessage(`EDGEfab: copied ${prop.entity}`, 4000);
    }),
    vscode.commands.registerCommand("edgefab.copyItemCommand", async (item: unknown) => {
      const worn = projectPropOf(item)?.worn;
      if (worn) await copyItemCommand(worn.items);
    }),
    vscode.commands.registerCommand("edgefab.addToLibrary", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await addDeskToLibrary(entry);
    }),
    vscode.commands.registerCommand("edgefab.library.setRoot", async () => {
      const root = await askLibraryRoot(true);
      if (root) void vscode.window.showInformationMessage(`EDGEfab: the EDGE Library is ${root}, for every EDGE tool.`);
    }),
    vscode.commands.registerCommand("edgefab.library.setModder", async () => {
      const m = await askModder(true);
      if (m) void vscode.window.showInformationMessage(`EDGEfab: new Library props go under ${m}\\props\\ in the game's files. Props already in the Library keep theirs.`);
    }),
    vscode.commands.registerCommand("edgefab.library.refresh", () => libraryView.refresh()),
    vscode.commands.registerCommand("edgefab.library.view", (node: unknown) => {
      const a = libraryAssetOf(node);
      if (a) void openIn3D(viewOf(a));
    }),
    vscode.commands.registerCommand("edgefab.library.addToProject", async (node: unknown) => {
      const a = libraryAssetOf(node);
      if (a) await libraryToProject(a);
    }),
    vscode.commands.registerCommand("edgefab.library.edit", async (node: unknown) => {
      const a = libraryAssetOf(node);
      if (a) await libraryEdit(a);
    }),
    vscode.commands.registerCommand("edgefab.library.reveal", (node: unknown) => {
      const p = libraryPathOf(node);
      if (p) void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(p));
    }),
    vscode.commands.registerCommand("edgefab.library.makeProp", async (node: unknown) => {
      const file = libraryPathOf(node);
      if (file) await makeFromFile(file, deskView);
    }),
    vscode.commands.registerCommand("edgefab.makeProp", async (uri?: vscode.Uri) => {
      const file = uri?.fsPath ?? vscode.window.activeTextEditor?.document.uri.fsPath;
      if (!file) {
        void vscode.window.showWarningMessage(`EDGEfab: Make a Prop takes ${ModelExtensions.join(", ")} files.`);
        return;
      }
      await makeFromFile(file, deskView);
    }),
    vscode.commands.registerCommand("edgefab.openFromEditor", (uri?: unknown) => openFromEditor(uri, deskView)),
    vscode.commands.registerCommand("edgefab.openGameProp", () => openGameProp(deskView)),
    vscode.commands.registerCommand("edgefab.openGameCar", () => openGameCar(deskView)),
    vscode.commands.registerCommand("edgefab.buildingKits", () => browseKits({ withBridge, log, open: openTitled, failed: carFailed })),
    vscode.commands.registerCommand("edgefab.makeBuilding", () => makeBuildingDesk(buildings)),
    vscode.commands.registerCommand("edgefab.changeBuilding", (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.building) return changeBuildingDesk(buildings, entry.folder);
    }),
    // From the Desk, or from the Project view: then the building of the Desk it was placed from.
    vscode.commands.registerCommand("edgefab.placeBuilding", (item: unknown) => {
      const placed = projectBuildingOf(item);
      const entry = placed ? listDesk().find((e) => e.building && readRecord<{ id?: string }>(e.folder).id === placed.asset.id) : entryOf(item);
      if (entry?.building) return placeBuildingDesk(buildings, entry.folder);
      if (placed) void vscode.window.showInformationMessage(`EDGEfab: ${placed.asset.name} isn't on this Desk any more. Move it in EDGEbuilder: its scene is ${placed.scene}.`);
    }),
    vscode.commands.registerCommand("edgefab.takeOutBuilding", (item: unknown) => {
      const placed = projectBuildingOf(item), project = buildings.openProject();
      if (placed && project) return takeOutBuildingDesk(buildings, project, placed);
    }),
    vscode.commands.registerCommand("edgefab.undoBuilding", (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.building) return undoBuildingDesk(buildings, entry.folder);
    }),
    vscode.commands.registerCommand("edgefab.switchLook", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.vehicle) await switchCarLook(entry.folder, deskView);
    }),
    vscode.commands.registerCommand("edgefab.changeCarLook", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.vehicle) await changeCarLook(entry.folder, deskView);
    }),
    vscode.commands.registerCommand("edgefab.deleteCarLook", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.vehicle) await deleteCarLook(entry.folder, deskView);
    }),
    // Open in EDGEfab (the Explorer, REDcode's views) and Add to Desk (EDGEfab's own views) are one command's work.
    ...["edgefab.openInEdgefab", "edgefab.addToDesk"].map((id) =>
      vscode.commands.registerCommand(id, (arg?: unknown) => {
        // From a tab or the palette: the mesh open in REDcode's editor, else a search.
        const tab = vscode.window.tabGroups?.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined;
        const open = tab?.uri && /\.mesh$/i.test(tab.uri.path) ? tab.uri : undefined;
        return openGameProp(deskView, meshTargetOf(arg ?? open));
      }),
    ),
    vscode.commands.registerCommand("edgefab.showMesh", (item: unknown) => {
      const target = meshTargetOf(item);
      if (target) return openGameMeshInRedcode(target);
    }),
    vscode.commands.registerCommand("edgefab.shadowBox", (item: unknown) => viewInShadowBox(item, { log, packAndPlay, withBridge, layerPartFor: edgematLayers })),
    vscode.commands.registerCommand("edgefab.copyMeshPath", async (item: unknown) => {
      const mesh = meshTargetOf(item)?.mesh;
      if (!mesh) return;
      await vscode.env.clipboard.writeText(mesh);
      void vscode.window.setStatusBarMessage(`EDGEfab: copied ${mesh}`, 4000);
    }),
    gameAssets.register(),
    vscode.commands.registerCommand("edgefab.gameAssets.search", () => gameAssets.askSearch()),
    vscode.commands.registerCommand("edgefab.gameAssets.searchChange", () => gameAssets.askSearch()),
    vscode.commands.registerCommand("edgefab.gameAssets.clearSearch", () => gameAssets.setSearch()),
    vscode.commands.registerCommand("edgefab.gameAssets.filter", () => gameAssets.askFilter()),
    vscode.commands.registerCommand("edgefab.gameAssets.filterChange", () => gameAssets.askFilter()),
    vscode.commands.registerCommand("edgefab.gameAssets.clearFilter", () => gameAssets.setFilter()),
    vscode.commands.registerCommand("edgefab.gameAssets.refresh", () => gameAssets.refresh()),
    vscode.commands.registerCommand("edgefab.refreshFromLibrary", refreshFromLibrary),
    ...registerWithEditor(version, log),

    vscode.commands.registerCommand("edgefab.importGlb", async () => {
      const picked = await vscode.window.showOpenDialog({
        title: "Import a textured 3D model",
        openLabel: "Import",
        filters: { "3D models": ModelExtensions.map((e) => e.slice(1)), "glTF (GLB)": ["glb", "gltf"], "Blender, FBX and OBJ (opened in Blender)": ["blend", "fbx", "obj"] },
        canSelectMany: false,
      });
      if (!picked?.[0]) return;
      await makeFromFile(picked[0].fsPath, view);
    }),

    vscode.commands.registerCommand("edgefab.generate", async () => {
      const words = (await vscode.window.showInputBox({
        title: "EDGEfab: Generate from Words",
        prompt: "Describe one object, such as a rusty oil drum or a cyberpunk vending machine with a glowing screen. It's drawn from four sides first, then made 3D.",
        ignoreFocusOut: true,
      }))?.trim();
      if (!words) return;
      const clean = await askClean(words);
      if (clean === undefined) return;
      let how: "picture" | "words" = "picture";
      if (!(await getKey("openai").catch(() => undefined))) {
        const picked = await vscode.window.showQuickPick(
          [
            { label: "$(file-media) Draw it first", description: "(recommended)", detail: "OpenAI's GPT Image draws it from four sides in about 30 seconds, for a few cents of your OpenAI credit: change the words until it's right, then make it 3D. Needs your own OpenAI key (set with Set OpenAI Key, or asked for now).", how: "picture" as const },
            { label: "$(sparkle) Straight to 3D", detail: "Tripo makes it from the words alone: less true to them, and its back and sides are Tripo's guesses.", how: "words" as const },
          ],
          { title: `EDGEfab: how to make "${words}"?`, ignoreFocusOut: true },
        );
        if (!picked) return;
        how = picked.how;
        if (how === "picture" && !(await askForKey("openai"))) return;
      }
      if (how === "picture") return drawAndOffer(words, clean, undefined, view);
      const tripo = await readyForTripo();
      if (!tripo) return;
      const settings = await askTripoSettings(`"${words}"`, false, tripo.key);
      if (!settings) return;
      await make(
        (progress, signal) => makeModel({ from: "tripo", request: { ...settings.request, prompt: words, clean }, plan: tripo.plan }, { version, onProgress: progress, call: { signal, key: tripo.key }, prepare: settings.height ? { height: settings.height } : undefined }),
        view,
      );
    }),
    vscode.commands.registerCommand("edgefab.make3d", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.picture) await make3d(entry.folder, entry.title, view);
    }),
    vscode.commands.registerCommand("edgefab.redraw", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.picture) showPictures(entry.folder, view, { select: entry.picture.take, focusPrompt: true });
    }),
    vscode.commands.registerCommand("edgefab.openPicture", (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.picture) showPictures(entry.folder, view);
    }),
    vscode.commands.registerCommand("edgefab.setSize", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await askSize(entry.folder, entry.title, entry.prepared.size.height, view);
    }),
    vscode.commands.registerCommand("edgefab.fixMesh", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await fixDeskMesh(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.undoFix", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await undoDeskFix(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.weather", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await weatherDeskPart(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.decal", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await decalDeskPart(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.motion", async (item: unknown) => {
      const entry = entryOf(item);
      if (!entry?.prepared) return;
      try {
        const see = motionView(entry);
        const r = await motionOnDesk({ folder: entry.folder, title: entry.title, material: partRowOf(item), version: __VERSION__, view: see });
        if (!r) return;
        view.refresh();
        log(`Motion on ${entry.title}: ${r.words}`);
        const where = r.off ? "Add to Project carries it." : `Add to Project carries it into the game. ${see ? "Open in 3D and View in Shadow Box show it moving." : "View in Shadow Box shows it moving; the 3D view here stands still with this REDcode."}`;
        const next = await vscode.window.showInformationMessage(`EDGEfab: ${r.words}. ${where}`, "Add to Project...", ...(see && !see.isOpen() && !r.off ? ["Open in 3D"] : []));
        if (next === "Open in 3D") await see!.open();
        if (next === "Add to Project...") await addItemToProject(entry.folder, entry.title);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEfab: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    vscode.commands.registerCommand("edgefab.fitOnBody", (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) openFit(entry.folder, fitHooks(view));
    }),
    vscode.commands.registerCommand("edgefab.gameMaterial", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await gameMaterialDeskPart(entry, view, partRowOf(item));
    }),
    vscode.commands.registerCommand("edgefab.matchMaterials", async (item: unknown) => {
      const entry = entryOf(item);
      const part = partRowOf(item);
      if (entry?.prepared) await matchDeskMaterials(entry, view, part ? [part] : undefined);
    }),
    ...([["edgefab.lockPart", true], ["edgefab.unlockPart", false]] as const).map(([id, lock]) =>
      vscode.commands.registerCommand(id, async (item: unknown) => {
        const entry = entryOf(item), part = partRowOf(item);
        if (entry?.prepared && part) await setPartLock(entry, view, part, lock);
      }),
    ),
    vscode.commands.registerCommand("edgefab.paintedOn", async (item: unknown) => {
      const entry = entryOf(item), part = partRowOf(item);
      if (entry?.prepared && part) await paintedOnDeskPart(entry, view, part);
    }),
    vscode.commands.registerCommand("edgefab.editPart", async (item: unknown) => {
      const entry = entryOf(item), part = partRowOf(item);
      if (entry?.prepared && part) await editDeskPart(entry, part);
    }),
    startPartEdits(view),
    vscode.commands.registerCommand("edgefab.undoMatch", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.prepared) await undoDeskMatch(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.removeWeather", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await removeDeskWeather(entry, view);
    }),
    vscode.commands.registerCommand("edgefab.saveRecipe", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await saveDeskRecipe(entry);
    }),
    vscode.commands.registerCommand("edgefab.openLook", (glb: unknown) => {
      if (typeof glb === "string") void openIn3D(glb);
    }),
    vscode.commands.registerCommand("edgefab.editInBlender", async (item: unknown) => {
      const entry = entryOf(item);
      if (!entry?.prepared) return;
      await editInBlender(entry, {
        version,
        blender: () => blenderOrSay("EDGEfab edits props in Blender"),
        log,
        refresh: () => view.refresh(),
        openIn3D: (glb) => openIn3D(glb),
      });
    }),
    vscode.commands.registerCommand("edgefab.undoEdit", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await undoBlenderEdits(entry, { version, log, refresh: () => view.refresh() });
    }),
    vscode.commands.registerCommand("edgefab.stopEdit", (folder?: string) => stopEditing(typeof folder === "string" ? folder : undefined)),
    vscode.commands.registerCommand("edgefab.setOpenAIKey", async () => {
      if (await setKey("openai")) void vscode.window.showInformationMessage(`EDGEfab: the OpenAI key is set, ${await keysPlace()}.`);
    }),
    vscode.commands.registerCommand("edgefab.clearOpenAIKey", () => clearKey("openai")),

    vscode.commands.registerCommand("edgefab.setTripoKey", async () => {
      if (await setKey("tripo")) void vscode.window.showInformationMessage(`EDGEfab: the Tripo key is set, ${await keysPlace()}.`);
    }),
    vscode.commands.registerCommand("edgefab.clearTripoKey", () => clearKey("tripo")),
    vscode.commands.registerCommand("edgefab.tripoPlan", askTripoPlan),
    vscode.commands.registerCommand("edgefab.connectAssistant", () => connectAssistant(context, log)),
    vscode.commands.registerCommand("edgefab.showLog", () => output.show()),
    vscode.commands.registerCommand("edgefab.refresh", () => view.refresh()),
    vscode.commands.registerCommand("edgefab.reveal", (item: unknown) => {
      const entry = entryOf(item);
      const file = entry?.folder ?? projectFileOf(item);
      if (file) void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
    }),
    vscode.commands.registerCommand("edgefab.view", (item: unknown) => {
      const entry = entryOf(item);
      if (entry) return void showEntry(entry);
      const prop = projectPropOf(item);
      if (prop) void openIn3D(prop.glb);
    }),
    vscode.commands.registerCommand("edgefab.addToProject", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await addItemToProject(entry.folder, entry.title);
    }),
    // A prop's parts take game materials in EDGEmat, on its mesh in a project: straight there from the Desk.
    vscode.commands.registerCommand("edgefab.openInEdgemat", async (item: unknown) => {
      const prop = projectPropOf(item);
      if (prop) return openInEdgemat(prop.meshFile);
      const mesh0 = projectMeshOf(item);
      if (mesh0) return openInEdgemat(mesh0.file);
      const entry = entryOf(item);
      if (!entry) return;
      const project = await pickProject();
      if (!project) return;
      const mesh = meshInProject(project, entry.folder);
      if (mesh) return openInEdgemat(mesh);
      const go = await vscode.window.showInformationMessage(
        `${entry.title} isn't in ${project.name} yet.`,
        { modal: true, detail: "EDGEmat changes a prop's materials in a project. Add it to the project, then it opens in EDGEmat." },
        "Add to Project",
      );
      if (go === "Add to Project") await addItemToProject(entry.folder, entry.title, false, project, true);
    }),
    vscode.commands.registerCommand("edgefab.paintGlow", async (item: unknown) => {
      const entry = entryOf(item);
      if (!entry) return;
      const amount = await vscode.window.showQuickPick(
        [
          { label: "A few lights", detail: "Only the brightest, most colorful painted spots", amount: 0.25 },
          { label: "The lights", description: "(usual)", detail: "What is both bright and strongly colored", amount: 0.5 },
          { label: "Many lights", detail: "Dimmer and paler painted areas too; may catch colored paint that isn't a light", amount: 0.75 },
        ],
        { title: `EDGEfab: which painted areas of ${entry.title} should glow?`, placeHolder: "Tripo's lights are only painted on. Look at it in 3D after, and try again if it caught too much", ignoreFocusOut: true },
      );
      if (!amount) return;
      const strength = await askStrength("EDGEfab: how strongly should they glow?", DefaultGlowStrength);
      if (strength === undefined) return;
      await changeGlow(view, entry, () => paintedLightsGlow(entry.folder, { amount: amount.amount, strength, version }), (r) => {
        const share = r.lit?.filter((l) => l.share > 0).map((l) => `${l.material} ${percent(l.share)}`).join(", ");
        return `${entry.title}'s painted lights glow, ${glowWords(strength)}. Lit, of each part's texture: ${share}.`;
      });
    }),
    vscode.commands.registerCommand("edgefab.glowStrength", async (item: unknown) => {
      const entry = entryOf(item);
      const glow = entry?.prepared?.glow;
      if (!entry || !glow?.length) return;
      let material: string | undefined;
      if (glow.length > 1) {
        const picked = await vscode.window.showQuickPick(
          [{ label: "All of them", material: undefined as string | undefined }, ...glow.map((g) => ({ label: g.material, description: `${glowWords(g.strength)}, strength ${g.strength}`, material: g.material as string | undefined }))],
          { title: `EDGEfab: which part of ${entry.title}?`, ignoreFocusOut: true },
        );
        if (!picked) return;
        material = picked.material;
      }
      const strength = await askStrength(`EDGEfab: how strongly should ${material ?? entry.title} glow?`, (glow.find((g) => g.material === material) ?? glow[0]).strength);
      if (strength === undefined) return;
      await changeGlow(view, entry, () => setGlowStrength(entry.folder, strength, { material, version }), () => `${material ?? entry.title}'s glow is ${glowWords(strength)} now (strength ${strength}).`);
    }),
    vscode.commands.registerCommand("edgefab.glowOff", async (item: unknown) => {
      const entry = entryOf(item);
      if (entry) await changeGlow(view, entry, () => glowOff(entry.folder, { version }), () => `${entry.title} doesn't glow now.`);
    }),
    vscode.commands.registerCommand("edgefab.openPreview", (item: unknown) => {
      const entry = entryOf(item);
      if (entry?.preview) void vscode.commands.executeCommand("vscode.open", vscode.Uri.file(entry.preview));
    }),
    vscode.commands.registerCommand("edgefab.rename", async (item: unknown) => {
      const entry = entryOf(item);
      if (!entry) return;
      if (inBlender(entry.folder)) {
        void vscode.window.showWarningMessage(`EDGEfab: ${entry.title} is open in Blender, which saves into its folder. Close Blender (or stop watching it, on the status bar) first, then rename it.`);
        return;
      }
      if (partEditOpen(entry, "rename it")) return;
      const title = (await vscode.window.showInputBox({
        title: `EDGEfab: rename ${entry.title}`,
        prompt: "Its name on the Desk. Its files take it too, lowercase with no spaces; in a project, after Add to Project again.",
        value: entry.title,
        ignoreFocusOut: true,
        validateInput: (v) => (v.trim() ? null : "A name, please."),
      }))?.trim();
      if (!title || title === entry.title) return;
      let picturesOpen = false;
      let wasOpen = false;
      let fitOpen = false;
      try {
        picturesOpen = closePicturesUnder(entry.folder);
        fitOpen = closeFitUnder(entry.folder);
        wasOpen = await releaseFolder(entry.folder);
        const r = await renameItem(entry.folder, title, { version });
        log(`Renamed ${entry.title} to ${title}${r.renamed ? `: ${path.basename(r.folder)}` : ""}`);
        view.refresh();
        const now = listDesk().find((e) => e.folder === r.folder);
        if (wasOpen && now?.model) void openIn3D(now.model, now.preview);
        if (picturesOpen && now) showPictures(now.folder, view);
        if (fitOpen && now) openFit(now.folder, fitHooks(view));
      } catch (e) {
        log(`Rename failed: ${message(e)}`);
        void vscode.window.showErrorMessage(`EDGEfab: ${message(e)}`);
        // Put back what was closed for the move, on the item as it still is.
        if (fs.existsSync(entry.folder)) {
          if (picturesOpen) showPictures(entry.folder, view);
          if (fitOpen) openFit(entry.folder, fitHooks(view));
          if (wasOpen && entry.model) void openIn3D(entry.model, entry.preview);
        }
      }
    }),
    vscode.commands.registerCommand("edgefab.delete", async (item: unknown) => {
      const entry = entryOf(item);
      if (!entry) return;
      if (inBlender(entry.folder)) {
        void vscode.window.showWarningMessage(`EDGEfab: ${entry.title} is open in Blender. Close Blender (or stop watching it, on the status bar) first, then delete it.`);
        return;
      }
      if (partEditOpen(entry, "delete it")) return;
      const go = await vscode.window.showWarningMessage(`Delete ${entry.title}?`, { modal: true, detail: `Its folder goes, with the model and its textures: ${entry.folder}` }, "Delete");
      if (go !== "Delete") return;
      await releaseFolder(entry.folder);
      fs.rmSync(entry.folder, { recursive: true, force: true });
      log(`Deleted ${path.basename(entry.folder)}`);
      view.refresh();
    }),
  );
}

export function deactivate(): void {
  stopEditing(undefined, true);
}
