// EDGEfab as an MCP server over stdio, for AI assistants such as Claude Code and REDagent: make a prop from a
// textured GLB, or from words through Tripo with the modder's own key, prepared for the game. Every tool is the
// twin of a part of the extension's UI; both share EDGEfab's Desk (%LOCALAPPDATA%\EDGEfab\desk).
//
//   edgefab-mcp
//
// The Tripo and OpenAI keys: TRIPO_API_KEY and OPENAI_API_KEY when set, else REDcode's shared key store (REDcode's Keys,
// EDGEfab #10), read at each call through this server's own REDbridge started with --keys, so a key set, changed or
// removed in REDcode's Keys counts at once. No key is ever handed to the server by its client's settings.
// stdout is the MCP channel;
// logs go to stderr.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod";
import * as edgematCore from "@edgemodders/edgemat-core";
import { vscodeUserSettings } from "@edgemodders/edgemat-core";
import {
  addMotion, describeMotions, motionWords, motionsWords, removeMotion,
  changeWear, describeWear, DollBodies, drawWorn, ExtraSlots, findSlot, readWear, setWornItem, wornSlots, hasDoll, makeDoll, matchWear, mirrorWear, refitWear, takeOff, wearAt, WearSpots, wearWords, type DollBody,
  addToProject, deskItem, drawPicture, envKey, readPrepared, renameItem, upgradeRecord, glowOff, makeModel, paintedLightsGlow, projectFolders, readPictures, readSettings, setGlowStrength, setSize, startBridge, tripoBalance, tripoCredits, deskDir, writeSettings,
  addFromLibrary, addToLibrary, editOnDesk, gameFolder, installShadowBox, libraryFolder, libraryProp, libraryRoot, modderFolder, recordedLibraryRoot, refreshList, safeFolder, setLibraryRoot, setModderFolder, suggestedLibraryRoot,
  DefaultCollision, DefaultFaceLimit, DetailLevels, type Detail, type MadeModel, type TextToModel,
  describeReport, findBlender, needsBlender, fixMesh, undoFix, editFiles, editState, lastEdit, openInBlender, takeEdit, undoEdit, type EditSession,
  readWeather, removeWeather, weatherPart, WeatherAmounts, WeatherBases, WeatherPresets, layerPartFrom, gameDecals, placeDecal, removeDecal,
  allRecipes, describeWeathering, findRecipe, markRecipe, saveRecipe, weatheringOf, StarterRecipes,
  bridgePid, RestingBridge, findGameMeshes, openGameMesh, compileFilter, projectCarLooks, projectMeshes, projectProps, packPreview,
  describeLook, findLook, describeKit, changeBuilding, describePlan, isBuildingItem, makeBuilding, placeBuilding, projectBuildings, takeOutBuilding, readRecord, readBuilding, swapsFor, undoBuilding, BuildingKinds, BuildingRecipes, keptKit, LookAreas, looksOn, paintOf, type LookArea, type BuildingResult, type PlanFields, drawKit, findPieces, findStyle, KitStyles, PieceKinds, readKit, type PieceKind, findVehicles, openVehicle, plainLook, readVehicleItem, showLook,
  changeLook, deleteLook, lookChanges, lookPaints, lookPieces, newLook, paintLook, partPieces, unpaintLook, type LookChange,
  carPaintsToWeather, unweatherCar, weatherCar, decalCar, undecalCar, addCarLook, removeCarLook,
  lookPainted, readPaintedOn, plainThing, sayPainted, thingsOn,
  decalSheet, keepAsPainted, keptPicture, unkeep, drawnDecals, drawnPicture, partMaterialsView, likeDrawing, partDrawings, swapDrawing, editPartLayers, choosePartMaterial, describeParts, drawModel, CoverageWords, DefaultMicroblends, WearPatterns, findPartMaterials, plainChoice, readPartMaterials, showPartMaterials, lockPart, matchMaterials, undoMatch,
} from "../../../extensions/edgefab/src/core";
import { addToShadowBox, callShadowBox, closeShadowBox, gameIsThere, shadowBoxState, showInShadowBox } from "../../shadow-box/client/shadowBox";
import { findBridge, installedRedcodeDirs, KeysBridge, McpCaller } from "../../../extensions/edgefab/src/keyStore";
import { KeyServices, type KeyService } from "../../../extensions/edgefab/src/core/keys";

declare const __VERSION__: string;

const log = (line: string) => process.stderr.write(`[edgefab-mcp] ${line}\n`);
const text = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const failure = (e: unknown): CallToolResult => ({ isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] });

/** A made model in plain terms, with the raw numbers. */
function describe(made: MadeModel) {
  const p = made.prepared;
  const lods = [...new Set(p.submeshes.map((s) => s.lod))].sort((a, b) => a - b).map((lod) => ({
    lod,
    triangles: p.submeshes.filter((s) => s.lod === lod).reduce((n, s) => n + s.triangles, 0),
  }));
  return {
    name: made.name,
    folder: made.folder,
    glb: p.glb,
    sizeMetres: { height: +p.size.height.toFixed(3), width: +p.size.width.toFixed(3), depth: +p.size.depth.toFixed(3) },
    lods,
    submeshes: p.submeshes.length,
    materials: p.materials,
    textures: p.textures.map((t) => ({ material: t.material, slot: t.slot, file: t.file })),
    parts: p.parts,
    sizeUnknown: p.sizeUnknown,
    license: made.asset.license,
    preview: made.preview,
    notes: p.notes.length ? p.notes : undefined,
    blender: made.blender ? { version: made.blender.blender, meshes: made.blender.meshes, said: describeReport(made.blender) } : undefined,
  };
}

/** REDbridge for the key store, started on the first call that needs a key and ended five minutes after the last. */
let keysBridge: KeysBridge | undefined;
let keysRest: NodeJS.Timeout | undefined;

function keyStore(): KeysBridge {
  // A read takes under 30 seconds (its time out), so five minutes after the last one nothing waits for it.
  clearTimeout(keysRest);
  keysRest = setTimeout(() => keysBridge?.close(), 5 * 60_000);
  keysRest.unref();
  if (!keysBridge) {
    const settings = vscodeUserSettings();
    const exe = process.env.EDGEFAB_REDBRIDGE?.trim() || findBridge({ configured: settings("redcode.bridgePath"), redcodeDirs: installedRedcodeDirs(), pathEnv: process.env.PATH });
    if (!exe) throw new Error("EDGEfab reads keys from REDcode's Keys, through REDbridge, and REDbridge is not installed (in VS Code: REDcode: Install REDbridge).");
    // EDGEFAB_REDBRIDGE may name a stand-in script, for the keys check (scripts/keys-check.mjs).
    keysBridge = new KeysBridge(/\.c?js$/i.test(exe) ? { exe: process.execPath, args: [exe] } : { exe, dotnetRoot: settings("redcode.dotnetRoot") });
  }
  return keysBridge;
}

/** A service's key: its environment variable, else REDcode's Keys. Throws in plain words when there is none. */
async function apiKey(service: KeyService): Promise<string> {
  const env = envKey(service);
  if (env) return env;
  const { name, env: variable } = KeyServices[service];
  let r;
  try {
    r = await keyStore().get(service, McpCaller);
  } catch (e) {
    throw new Error(`No ${name} API key here: REDcode's Keys can't be reached (${e instanceof Error ? e.message : String(e)}). Or set ${variable} for this server.`);
  }
  if (r.key) return r.key;
  throw new Error(
    r.unreadable
      ? `The ${name} key in REDcode's Keys was saved by another Windows user, so it can't be read here. Set it again in VS Code: REDcode's Keys view, Set Key.`
      : `No ${name} API key is set. In VS Code: REDcode's Keys view, Set Key on ${name} (every EDGE tool shares it), or EDGEfab: Set ${name} Key.`,
  );
}

/** Where a service's key comes from, never the key: "environment", "REDcode's Keys", or why there is none. */
async function keySource(service: KeyService): Promise<{ set: boolean; from: string }> {
  if (envKey(service)) return { set: true, from: `${KeyServices[service].env} in this server's environment` };
  try {
    const info = await keyStore().info(service);
    if (info.set && !info.unreadable) return { set: true, from: "REDcode's Keys (shared by every EDGE tool)" };
    return { set: false, from: info.unreadable ? "REDcode's Keys has one saved by another Windows user: set it again in REDcode's Keys view" : "not set: the user sets it in VS Code, REDcode's Keys view, Set Key" };
  } catch (e) {
    return { set: false, from: `REDcode's Keys can't be reached: ${e instanceof Error ? e.message : String(e)}` };
  }
}

const readJson = (file: string): any => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
};

// stdout is the protocol: anything a library prints there would break it, so it goes to stderr.
console.log = console.info = console.debug = (...args: unknown[]) => console.error(...args);

const server = new McpServer({ name: "edgefab", version: __VERSION__ });

// MCP tool annotations (EDGEfab #12), which Codex reads to decide whether to ask before a call: reads never ask;
// work on this PC (the Desk, a project, the EDGE Library) is not destructive and stays off the network; a tool
// that can call an outside service billed to the modder's key (OpenAI, Tripo) is open world, so Codex asks first.
const Reads = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const OnThisPc = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const OutsideService = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

server.registerTool(
  "fab_picture",
  {
    annotations: OutsideService,
    description:
      "Picture first, step 1 of making a prop from words (the extension's Generate from Words): OpenAI's GPT Image draws the object from four sides (front, left, back, right) as one 2 by 2 picture, " +
      "with the modder's own OpenAI key (from REDcode's Keys, shared by every EDGE tool, or OPENAI_API_KEY). About 30 seconds and a few cents of OpenAI credit. Show the user the sheet (it's a PNG). " +
      "To change a picture (the extension's Pictures tab, Edit Picture): pass prop and from (a take number) with words saying only what to change, such as 'make the cabinet red and the glow blue': " +
      "that picture goes to GPT Image with the words and comes back changed only as they say. To draw afresh into the same item, pass prop without from, with words describing the whole object. Every take is kept (fab_desk lists them). " +
      "When they like one, fab_make with from 'picture' (and take, default the last) makes the 3D model from its four views with Tripo, which follows each side closely. " +
      "clean: a brand-new object in plain even materials, whatever the words say. Suggest it when the prop will wear the game's materials (fab_material 'match'): rust, dirt and graffiti are then added as the game's own with fab_weather and fab_decal, instead of being painted into its textures. " +
      "Returns the Desk item, the picture files, and what Generate 3D Model would cost.",
    inputSchema: {
      words: z.string().describe("One object, such as 'a cyberpunk vending machine with a glowing screen on the front'. A brief for game props (flat panels, crisp details, plain background) is added. With from: only what to change."),
      prop: z.string().optional().describe("A Desk item (its name or folder) to draw another take into. Default: a new item."),
      from: z.number().int().positive().optional().describe("With prop: the take to change (its picture is sent with the words). Without it, the words are drawn afresh."),
      clean: z.boolean().optional().describe("A clean object, with no rust, dirt, scratches, graffiti or stickers. Default: false for a new picture; for a change, as the picture it changes."),
      name: z.string().optional().describe("For a new item: its name; default from the words."),
    },
  },
  async ({ words, prop, from, clean, name }) => {
    try {
      if (from !== undefined && !prop) throw new Error("Pass prop with from: the Desk item whose picture to change.");
      const key = await apiKey("openai");
      const drawn = await drawPicture(words, { version: __VERSION__, item: prop ? deskItem(prop) : undefined, from, clean, name, call: { key } });
      return text({
        prop: drawn.name,
        folder: drawn.folder,
        take: drawn.take.take,
        ...(drawn.take.from !== undefined ? { changedFrom: drawn.take.from } : {}),
        ...(drawn.take.clean ? { clean: true } : {}),
        sheet: drawn.take.sheet,
        views: drawn.take.views,
        seconds: drawn.take.seconds,
        make3d: { from: "picture", credits: { standard: tripoCredits({ ...DetailLevels.standard.settings, views: drawn.take.views, parts: true }), high: tripoCredits({ ...DetailLevels.high.settings, views: drawn.take.views, parts: true }) } },
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_make",
  {
    annotations: OutsideService,
    description:
      "Makes a prop for Cyberpunk 2077 from a textured 3D model and prepares it for the game: real size, standing on its base, three levels of detail (full, half, a fifth), MikkTSpace tangents, " +
      "parts under the game's 65,535 vertices, and its textures written out for its materials. from 'file' takes a .glb or .gltf on disk, or a .blend, .fbx or .obj, which Blender opens in the background " +
      "(its factory settings, the file's own scripts off) and exports as one GLB: the visible meshes with modifiers applied, object names as part names; armatures, animation, shape keys, cameras and lights are left aside, and the answer's blender.said says what was left and which materials have no picture. " +
      "from 'picture' (the extension's Generate 3D Model) asks Tripo for the model from a Desk item's last four-view picture (fab_picture): the usual way from words. from 'tripo' asks Tripo straight from words, without a picture. " +
      "With Tripo: the modder's own key; by default in parts (each part its own material, so EDGEmat can change one), with the detailed texture. Credits as of 2026-11-09: from a picture in parts 60 (High detail 80), " +
      "from words in parts 50 (70); about 3 to 4 minutes. Confirm the cost with the user first. Models in parts come without a real size: pass height in metres (ask the user), or set it after with fab_size. " +
      "Tripo needs to know whether the modder's plan is paid or free (on a free plan Tripo keeps the rights to the model): pass plan, or set it once with fab_tripo. " +
      "Puts it on the Desk (fab_desk) and returns its folder, size, LODs, parts, textures and license. fab_add then puts it into a project.",
    inputSchema: {
      from: z.enum(["file", "picture", "tripo"]),
      file: z.string().optional().describe("For from 'file': a .glb or .gltf, or a .blend, .fbx or .obj (through Blender)."),
      prop: z.string().optional().describe("For from 'picture': the Desk item fab_picture made (its name or folder)."),
      take: z.number().int().positive().optional().describe("For from 'picture': which of its pictures (fab_desk lists them). Default: the last."),
      prompt: z.string().optional().describe("For from 'tripo': one object, such as 'a rusty oil drum'."),
      clean: z.boolean().default(false).describe("For from 'tripo': a clean object, wear and graffiti left out, to add after as the game's own (fab_weather, fab_decal). From 'picture', the picture says it (fab_picture's clean)."),
      name: z.string().optional().describe("For 'file' and 'tripo': a name for it; default from the file name or the words."),
      detail: z.enum(["standard", "high"]).default("standard").describe("For Tripo: 'standard' is the detailed 4096² texture; 'high' adds Tripo's detailed shape and about 3 times the triangles (+20 credits)."),
      parts: z.boolean().default(true).describe("For Tripo: in parts, each with its own material (+20 to 30 credits, no real size from Tripo)."),
      height: z.number().positive().max(100).optional().describe("Its height in metres, such as 1.8 for a vending machine. Needed for models in parts."),
      plan: z.enum(["paid", "free"]).optional().describe("For Tripo: the modder's plan, if not set with fab_tripo."),
    },
  },
  async ({ from, file, prop, take, prompt, clean, name, detail, parts, height, plan }) => {
    try {
      const version = __VERSION__;
      const progress = (step: string) => log(step);
      const prepare = height ? { height } : undefined;
      if (from === "file") {
        if (!file) throw new Error("Pass file: the .glb, .gltf, .blend, .fbx or .obj to make the prop from.");
        // Blender: EDGEFAB_BLENDER, else the one the extension last found (its setting or REDcode's), else the search.
        const blender = needsBlender(file) ? await findBlender(process.env.EDGEFAB_BLENDER || readSettings().blender) : undefined;
        if (needsBlender(file) && !blender) throw new Error("Blender isn't found, and EDGEfab opens .blend, .fbx and .obj files with it. Ask the user to install Blender (blender.org or Steam), or set EDGEFAB_BLENDER to blender.exe.");
        return text(describe(await makeModel({ from: "file", file, name }, { version, onProgress: progress, prepare, blender })));
      }
      const p = plan ?? readSettings().tripoPlan;
      if (!p) throw new Error("Ask the user whether their Tripo plan is paid or free (on a free plan Tripo keeps all rights to the model, Tripo's terms 5.2.1), then pass plan or call fab_tripo with action 'set_plan'.");
      const settings: Omit<TextToModel, "prompt"> = { ...DetailLevels[detail as Detail].settings, parts };
      if (from === "picture") {
        if (!prop) throw new Error("Pass prop: the Desk item with the picture (fab_picture made it).");
        return text(describe(await makeModel({ from: "picture", item: deskItem(prop), take, request: settings, plan: p }, { version, onProgress: progress, prepare, call: { key: await apiKey("tripo") } })));
      }
      if (!prompt?.trim()) throw new Error("Pass prompt: the object for Tripo to make.");
      return text(describe(await makeModel({ from: "tripo", request: { ...settings, prompt, clean }, name, plan: p }, { version, onProgress: progress, prepare, call: { key: await apiKey("tripo") } })));
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_size",
  {
    annotations: OnThisPc,
    description: "Sets a Desk prop's height in metres (the extension's Set Size), scaling it evenly: for a model that came without a real size (Tripo's in parts) or the wrong one. Free and offline. A prop already added to a project needs fab_add again.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      height: z.number().positive().max(100).describe("Its height in metres."),
    },
  },
  async ({ prop, height }) => {
    try {
      const p = await setSize(deskItem(prop), height, { version: __VERSION__ });
      return text({ size: p.size, notes: p.notes });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_fix",
  {
    annotations: OnThisPc,
    description:
      "Fix Mesh on a Desk prop (the extension's Fix Mesh): Blender in the background cleans up its shape, then it is prepared again with " +
      "the same size, facing, parts and painted glow. It merges doubled vertices, turns faces flipped against their surface back, fills small " +
      "holes, drops tiny loose bits, and presses near-flat ripples flat (Tripo's flat panels), keeping the model's own normals elsewhere. " +
      "It always starts from the model the prop was made from, so fixing again doesn't stack; the model before the first fix is kept for " +
      "undo: true. Free and offline, a few seconds to a minute. Needs Blender. A prop already added to a project needs fab_add again.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      undo: z.boolean().default(false).describe("Put the mesh back as it was before Fix Mesh."),
      angle: z.number().positive().max(45).optional().describe("How bent a near-flat area may be and still count as rippled, in degrees. Default 15."),
    },
  },
  async ({ prop, undo, angle }) => {
    try {
      const folder = deskItem(prop);
      if (undo) {
        const p = await undoFix(folder, { version: __VERSION__ });
        return text({ undone: true, size: p.size, notes: p.notes });
      }
      const blender = await findBlender(process.env.EDGEFAB_BLENDER || readSettings().blender);
      if (!blender) throw new Error("Blender isn't found, and EDGEfab fixes meshes with it. Ask the user to install Blender (blender.org or Steam), or set EDGEFAB_BLENDER to blender.exe.");
      const f = await fixMesh(folder, { version: __VERSION__, blender, angle, onProgress: (s) => log(s) });
      const lods = (lod: number) => f.prepared.submeshes.filter((s) => s.lod === lod).reduce((a, s) => a + s.triangles, 0);
      return text({ fixed: f.said, report: f.report, notes: f.notes, size: f.prepared.size, triangles: { lod1: lods(1), lod2: lods(2), lod4: lods(4) }, view: f.prepared.view, undo: "fab_fix with undo: true" });
    } catch (e) {
      return failure(e);
    }
  },
);

/** Desk props open in Blender's window from fab_edit, by folder: their saves come back while this server runs. */
const editing = new Map<string, EditSession & { saves: number; last?: string }>();

server.registerTool(
  "fab_edit",
  {
    annotations: OnThisPc,
    description:
      "Edit in Blender on a Desk prop (the extension's Edit in Blender). The prop opens in Blender as the game gets it: one object per part, " +
      "named by the part, with its materials and textures, at its real size, its front on Blender's front view (-Y). Each save of that " +
      "Blender file comes back as the prop's new shape: prepared again (levels of detail, back faces, facing), its objects' names as its " +
      "parts (a new object with its own material is a new part), the painted glow put back. Actions: 'open' opens Blender on the user's " +
      "screen and takes each save while this server runs; 'last' answers the last save from that window (taken or refused, what changed, " +
      "EDGEfab's checks); 'files' answers the GLB to start from (`start`) and the prop's Blender file; 'take' takes a model file back as the " +
      "prop's shape (a .glb, .gltf, .blend, .fbx or .obj); 'undo' puts the prop back as it was before its first edit and removes the " +
      "Blender file. A part without UVs is refused, and the prop stays as it was. Checks after each save (taken all the same): a part that " +
      "doesn't touch the rest, many more triangles, a big change of size. " +
      "With a Blender MCP server (its tools run Python in Blender, such as execute_blender_code): 'open', then in that Blender check " +
      "bpy.data.filepath is the `blend` answered (another Blender can hold the MCP server's port: if so, ask the user to close it), change " +
      "the objects (a part is the objects sharing a material, named by the first: a new part needs its own material, and UVs; metres; " +
      "the front facing -Y), save with " +
      "bpy.ops.wm.save_mainfile(), then 'last' (a few seconds later: `waiting` while it is being taken). Needs Blender (not for 'files', " +
      "'last' or 'undo'). A prop already added to a project needs fab_add again, which keeps the materials of parts that didn't change.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      action: z.enum(["open", "last", "files", "take", "undo"]).describe("open: Blender on the user's screen; last: the last save from it; files: where to start from; take: a model file back as its shape; undo: back as it was."),
      file: z.string().optional().describe("For 'take': the model file to take, an absolute path."),
      fresh: z.boolean().default(false).describe("For 'open' and 'files': start the Blender file again from the prop as it is now, replacing the old one (its edits are lost)."),
    },
  },
  async ({ prop, action, file, fresh }) => {
    try {
      const folder = deskItem(prop);
      const blender = async () => {
        const b = await findBlender(process.env.EDGEFAB_BLENDER || readSettings().blender);
        if (!b) throw new Error("Blender isn't found, and EDGEfab edits props with it. Ask the user to install Blender (blender.org or Steam), or set EDGEFAB_BLENDER to blender.exe.");
        return b;
      };
      if (action === "undo") {
        if (editing.has(folder.toLowerCase())) throw new Error("The prop is open in Blender from fab_edit: ask the user to close Blender first.");
        const p = await undoEdit(folder, { version: __VERSION__ });
        return text({ undone: true, size: p.size, parts: p.parts?.map((x) => x.name), notes: p.notes });
      }
      if (action === "files") {
        const f = await editFiles(folder, { fresh });
        return text({
          start: f.start, blend: f.blend, started: f.started, stale: f.stale,
          next: "Import `start` into Blender (glTF 2.0, Merge Vertices on) or open `blend` if it exists; change it; export the visible meshes as a GLB; then fab_edit with action 'take' and that file.",
          ...(f.stale ? { warning: "The prop changed since its Blender file was last saved (Fix Mesh, Set Size or Undo): pass fresh: true to start again from the prop as it is now." } : {}),
        });
      }
      if (action === "take") {
        if (!file) throw new Error("'take' needs `file`: the model to take back as the prop's shape.");
        const r = await takeEdit(folder, path.resolve(file), { version: __VERSION__, blender: needsBlender(file) ? await blender() : undefined });
        const lods = (lod: number) => r.prepared.submeshes.filter((s) => s.lod === lod).reduce((a, s) => a + s.triangles, 0);
        return text({ taken: r.said, parts: r.parts, notes: r.notes, checks: r.checks, size: r.prepared.size, triangles: { lod1: lods(1), lod2: lods(2), lod4: lods(4) }, view: r.prepared.view, undo: "fab_edit with action 'undo'" });
      }
      if (action === "last") {
        const l = lastEdit(folder);
        const state = editState(folder);
        const openHere = editing.has(folder.toLowerCase());
        if (!l) return text({ none: true, open: openHere, blend: state.blend, note: "No save from Blender's window yet." });
        return text({
          ...l,
          open: openHere,
          blend: state.blend,
          ...(l.taken ? { undo: "fab_edit with action 'undo'" } : l.said.length ? { note: "Refused: the prop is as it was. Change it in Blender and save again." } : {}),
          ...(l.waiting ? { note: openHere ? "Blender saved after this: that save is being taken. Ask again in a few seconds." : "Blender saved after this, and this server isn't watching that Blender (the user's VS Code may be: ask again in a few seconds). If it stays waiting, nothing is watching: close that Blender and use 'open'." } : {}),
        });
      }
      // open
      const open = editing.get(folder.toLowerCase());
      if (open) return text({ open: true, saves: open.saves, last: open.last, note: "Already open in Blender: each save there comes back." });
      const b = await blender();
      const before = editState(folder);
      const s = await openInBlender(folder, {
        version: __VERSION__,
        blender: b,
        fresh,
        onTaken: (r) => {
          const w = editing.get(folder.toLowerCase());
          if (w) {
            w.saves++;
            w.last = r.said.join(" ");
          }
          log(`Edit in Blender: ${r.said.join(" ")}`);
        },
        onFailed: (m) => log(`Edit in Blender: ${m}`),
        onExit: () => editing.delete(folder.toLowerCase()),
        log: (line) => log(`blender | ${line}`),
      });
      editing.set(folder.toLowerCase(), Object.assign(s, { saves: 0 }));
      return text({
        open: true, blend: s.blend, started: s.started,
        ...(s.stale ? { warning: "The prop changed since its Blender file was last saved, and the file opened as it was left: its next save replaces those changes. fab_edit with fresh: true starts again from the prop." } : {}),
        saves: before.record?.saves ?? 0,
        next: "Tell the user Blender is opening the prop: change it there and save (Ctrl+S); each save comes back to the Desk (fab_desk shows it). " +
          "With a Blender MCP server: once Blender is up, check bpy.data.filepath is `blend`, change it, save with bpy.ops.wm.save_mainfile(), then fab_edit 'last'.",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_desk",
  {
    annotations: Reads,
    description: "Lists what is on EDGEfab's Desk (the extension's Desk view), its own scratch workspace kept between sessions: each prop's folder, name, size, levels of detail, textures and license, and `view`: a GLB with its textures, parts and levels of detail to open in REDcode's 3D view (the game's GLB has no textures). Props wait there until they go into a project or the Library.",
    inputSchema: {},
  },
  async () => {
    try {
      const base = deskDir();
      const items = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.endsWith(".prop.asset")) : [];
      return text({
        folder: base,
        props: items.map((dir) => {
          const folder = path.join(base, dir);
          const name = dir.slice(0, -".prop.asset".length);
          const asset = upgradeRecord(readJson(path.join(folder, "asset.json")));
          const raw = path.join(folder, "source", "raw", name);
          const prepared = readPrepared(raw);
          const takes = readPictures(raw)?.takes ?? [];
          const picture = takes.at(-1);
          return {
            name, folder, title: asset?.name,
            state: prepared ? "model" : picture ? "picture: Generate 3D Model next (fab_make from 'picture')" : "unfinished",
            from: asset?.madeFrom, license: asset?.license,
            picture: picture ? { take: picture.take, words: picture.words, sheet: picture.sheet } : undefined,
            pictures: takes.length > 1 ? takes.map((t) => ({ take: t.take, words: t.words, ...(t.from !== undefined ? { from: t.from } : {}), date: t.date, sheet: t.sheet })) : undefined,
            madeFromPicture: asset?.madeFrom?.tripo?.picture?.take,
            size: prepared?.size, sizeUnknown: prepared?.sizeUnknown, parts: prepared?.parts?.map((x: { name: string; material: string }) => ({ name: x.name, material: x.material })),
            submeshes: prepared?.submeshes?.length, view: prepared?.view, glow: prepared?.glow?.length ? prepared.glow : undefined, notes: prepared?.notes,
            moves: prepared && motionsWords(raw, prepared).length ? motionsWords(raw, prepared) : undefined,
            worn: prepared ? wearWords(raw) : undefined,
            library: asset?.library ? { path: asset.library.path, version: asset.library.version, note: "In the Library: fab_library_add again updates it there" } : undefined,
            edited: (() => {
              const s = prepared ? editState(folder) : undefined;
              return s?.record?.saves ? { saves: s.record.saves, last: s.record.date, blend: s.blend, undo: s.edited ? "fab_edit with action 'undo'" : undefined, open: editing.has(folder.toLowerCase()) } : undefined;
            })(),
          };
        }),
        buildings: (fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.endsWith(".building.asset")) : []).flatMap((dir) => {
          try {
            const folder = path.join(base, dir), b = readBuilding(folder), name = dir.slice(0, -".building.asset".length);
            return [{ name, folder, is: describePlan(b.plan), words: b.words, view: path.join(folder, "source", "raw", name, "view.glb"), more: "fab_building with action 'describe'" }];
          } catch {
            return [];
          }
        }),
        cars: (fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.endsWith(".vehicle.asset")) : []).flatMap((dir) => {
          try {
            const folder = path.join(base, dir);
            const v = readVehicleItem(folder);
            return [{ name: dir.slice(0, -".vehicle.asset".length), folder, title: v.title, record: v.record, looks: v.looks.length, shown: v.shown, view: path.join(folder, "source", "raw", dir.slice(0, -".vehicle.asset".length), "view.glb"), more: "fab_vehicle with action 'describe'" }];
          } catch {
            return [];
          }
        }),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_glow",
  {
    annotations: OnThisPc,
    description:
      "Glow on a Desk prop (the extension's Make the Painted Lights Glow, Glow Strength and Stop the Glow). Tripo's models send no glow: their lights are only painted into the color texture. " +
      "action 'paint' makes a glow map from the bright, strongly colored painted areas: amount 0 to 1 is how much counts as a light (0.5 by default), and it returns the share of the texture that lights up. A material with a glow of its own keeps it. Painting again replaces the last try. " +
      "action 'strength' sets how strongly it glows: one material, or all. action 'off' stops it. " +
      `strength: 0.25 is a saturated deep color for small lights, 1 a soft glow, 3 bright (the default for painted lights, which are thin strips: 1 barely shows at night), 8 white-hot; about 0.125 is the limit of what shows in the game. It depends on the use and how much of it glows, so it is the modder's choice. ` +
      "Changes the Desk item only, free and offline: `view` is the GLB to open in REDcode's 3D view to see it. fab_add then carries it into the game material; a prop already added needs fab_add again.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      action: z.enum(["paint", "strength", "off"]),
      amount: z.number().min(0).max(1).optional().describe("For 'paint': how much counts as a light, 0 to 1. Default 0.5."),
      strength: z.number().positive().max(64).optional().describe("For 'paint' and 'strength'."),
      material: z.string().optional().describe("For 'strength' and 'off': one material; default all that glow."),
    },
  },
  async ({ prop, action, amount, strength, material }) => {
    try {
      const item = deskItem(prop);
      const version = __VERSION__;
      if (action === "paint") return text(await paintedLightsGlow(item, { amount, strength, version }));
      if (action === "off") return text(await glowOff(item, { material, version }));
      if (strength === undefined) throw new Error("Pass strength: 0.25 is a deep color, 1 a soft glow, 8 white-hot.");
      return text(await setGlowStrength(item, strength, { material, version }));
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_weather",
  {
    annotations: OnThisPc,
    description:
      "Weathering on a part of a Desk prop, as a new look (the extension's Weather...). The original look stays as it is. " +
      "Each kind is a game surface (rust, grime, dust, worn steel) and where it goes, worked out from the part's shape: worn edges and corners, " +
      "grime where surfaces meet and in hollows, dust on faces looking up and not under things, streaks running down from edges, patches. " +
      "EDGEfab bakes one mask per kind into the part's UVs (512x512, as the game's .mlmask holds them) and a preview model: `view` is the GLB to open in REDcode's 3D view, " +
      "the part's own colors tinted where each kind goes (a preview; the game's look comes from the surfaces). " +
      `Kinds: ${WeatherPresets.map((r) => `'${r.id}' (${r.detail.toLowerCase()})`).join("; ")}. ` +
      `amount 0 to 1: ${WeatherAmounts.map((a) => `${a.amount} ${a.label.toLowerCase()}`).join(", ")}. seed: another number, another pattern. ` +
      "Several kinds on one part are layers in that order; weathering a part again in the same look replaces its layers; other parts can join the same look. " +
      "action 'list' shows the prop's looks; 'remove' takes a look off, or one part of it. Offline and free, seconds for a small prop, up to a minute for a big one. " +
      "Into the game: fab_add carries each look into the project as a new appearance of the mesh, with its own entity <name>_<look>.ent to place, through EDGEmat's layerPart (EDGEmat #22, edgemat-core 0.4.0 or later; without it the look stays on the Desk and fab_add says so). " +
      `base: the game surface the part wears under its weathering in this look (${WeatherBases.map((b) => `'${b.id}'`).join(", ")}, a game .mltemplate path, or words); a part on its own painted texture (Tripo's, a GLB's) needs one, and its original look keeps the paint. Leave it out for a part that wears a game material on the Desk (fab_material: matched, chosen or edited): the weathering then goes on top of that material, all its layers and its seams and bolts kept. Also for a part given a game surface in the project with EDGEmat. ` +
      "Recipes: a part's weathering (its kinds, amount, seed, base) kept to use again on any part of any prop; the masks are always made from that part's own shape. " +
      `recipe: a recipe's name for 'weather', in place of kinds (amount, seed and base given here win over the recipe's). Starters: ${StarterRecipes.map((r) => `'${r.title}' (${describeWeathering(r)})`).join("; ")}. ` +
      "action 'recipes' lists the starters and the modder's own in the EDGE Library (<name>.weathering.asset items); 'save_recipe' keeps a weathered part (prop, look, part) in the Library as `name`, in Library `folder` (default the top); a recipe of the same name is updated, one version up.",
    inputSchema: {
      prop: z.string().optional().describe("The Desk prop: its name (fab_desk lists them) or its folder. Needed for every action but 'recipes'."),
      action: z.enum(["weather", "list", "remove", "recipes", "save_recipe"]).default("weather"),
      recipe: z.string().optional().describe("For 'weather': a recipe by its name (action 'recipes' lists them), in place of kinds."),
      name: z.string().optional().describe("For 'save_recipe': the recipe's name in plain words."),
      folder: z.string().optional().describe("For 'save_recipe': the Library folder for a new recipe, with / between folders."),
      part: z.string().optional().describe("The part, by its name (fab_desk lists a prop's parts) or its material. Needed for 'weather'; for 'remove', only that part."),
      kinds: z.array(z.string()).optional().describe("For 'weather': the kinds, by id or label, in layer order. Default ['rusty-edges']."),
      look: z.string().optional().describe("The look's name; default 'weathered'. Its appearance in the game is <prop>_<look>."),
      amount: z.number().min(0.05).max(1).optional(),
      seed: z.number().int().min(1).optional(),
      base: z.string().optional().describe("For 'weather': the game surface under the weathering in this look."),
    },
  },
  async ({ prop, action, part, kinds, look, amount, seed, base, recipe, name, folder }) => {
    try {
      const root = libraryRoot();
      if (action === "recipes")
        return text({
          recipes: allRecipes(root).map((r) => ({ name: r.title, from: r.from, what: describeWeathering(r), detail: r.detail || undefined, kinds: r.kinds, amount: r.amount, seed: r.seed, base: r.base, path: r.rel })),
          library: root ?? "No EDGE Library set: only the starters (fab_library sets one).",
        });
      if (!prop) throw new Error("Pass prop: the Desk prop (fab_desk lists them).");
      const item = deskItem(prop);
      const raw = path.join(item, "source", "raw", path.basename(item, ".prop.asset"));
      const version = __VERSION__;
      if (action === "list") return text(readWeather(raw));
      if (action === "remove") {
        if (!look) throw new Error("Pass look: the look to take off (action 'list' shows them).");
        return text(await removeWeather(item, look, part, version));
      }
      if (action === "save_recipe") {
        if (!root) throw new Error("No EDGE Library set: set one first (fab_library).");
        if (!part || !name) throw new Error("Pass part and name: the weathered part to keep, and the recipe's name.");
        const r = saveRecipe({ root, title: name, weathering: weatheringOf(item, look ?? "weathered", part), folder, took: { prop: path.basename(item, ".prop.asset"), look: look ?? "weathered", part }, tool: `EDGEfab MCP ${version}` });
        markRecipe(item, look ?? "weathered", part, r.recipe.title);
        return text({ saved: r.recipe.title, updated: r.updated, version: r.recipe.version, what: describeWeathering(r.recipe), path: r.recipe.rel });
      }
      if (!part) throw new Error("Pass part: the part to weather (fab_desk lists a prop's parts).");
      const from = recipe ? findRecipe(recipe, root) : undefined;
      const r = await weatherPart({
        item,
        part,
        recipes: from ? from.kinds : kinds?.length ? kinds : ["rusty-edges"],
        look,
        amount: amount ?? from?.amount,
        seed: seed ?? from?.seed,
        base: base ?? from?.base,
        recipe: from?.title,
        version,
      });
      return text({
        look: r.look.appearance,
        ...(from ? { recipe: from.title } : {}),
        part: r.part.name,
        layers: r.look.parts[r.part.material].layers.map((l) => ({ kind: l.recipe, surface: l.surface, covers: `${Math.round(l.coverage * 100)}% of the part` })),
        view: r.look.view ? path.join(raw, r.look.view) : undefined,
        masks: r.masklist,
        notes: r.notes,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

// REDbridge, started the first time a tool needs the game's files. It ends after 15 minutes without a call, or for
// REDcode's Stop REDbridge, and the next call starts it again (EDGEfab #15).
const bridge = new RestingBridge({ start: () => startBridge(log), pid: bridgePid, where: "assistant", log });
const getBridge = async () => ({ call: bridge.call, client: edgematCore.bridgeOver(bridge.call) });

const png = (data: Buffer) => ({ type: "image" as const, data: data.toString("base64"), mimeType: "image/png" });

server.registerTool(
  "fab_material",
  {
    annotations: OnThisPc,
    description:
      "The game's own materials on a Desk prop's parts, in place of the flat textures Tripo painted (the extension's Use a Game Material...). " +
      "The game's materials look better in the game where one fits, such as its polished steel on a steel part. The choice is kept on the Desk; " +
      "fab_add, fab_library_add and fab_shadowbox carry it into the game through EDGEmat's core, and the model's own textures stay, so 'clear' puts a part back on them. " +
      "action 'parts' (default): each part's name, size in metres, triangles, its share of the surface, the painted color it averages (#rrggbb) and how much it varies (0 even, 1 busy), " +
      "Tripo's metal and roughness (0 to 1), what it wears now, and one picture per part: the part by itself with its texture, from the front and from three quarters. " +
      "`textures: true` adds each part's texture cropped to where the part uses it. " +
      "action 'find': game surfaces (EDGEmat's library of .mltemplate files) and game materials (.mi files that suit any shape, read once per game version, about a minute the first time) for `words`; " +
      "each surface with its first 12 color presets (the game's name, plain words, a swatch; its own first) and colorCount; many surfaces share the game's palette of about 900, so pass `near` (the part's color) to get each surface's closest as `nearest`. " +
      "action 'set': `part` and either `surface` (a path from 'find', or words; words that fit several answer `candidates` and choose nothing) with an optional `color` (a preset's name from `nearest`, or #rrggbb or words, kept as the surface's closest preset), " +
      "`tile` (repeats across the part's UV square; default from its size), `roughness`, `metal`, `bumps` (preset names), or `mi` (a game .mi as it is; one that doesn't suit a made part is refused with why unless `force`). " +
      "`exact: true` with a surface and a #rrggbb color: when the surface has nothing close (EDGEmat's 0.03), that exact color is made on a copy of the surface in the project; with something close, the closest preset is kept. " +
      `\`compose\` in place of surface: a worn material, { base: { surface, color? }, layers: [{ surface, color?, coverage }] } (one to four layers, bottom first), such as painted metal with rust in 'patches' and dust as 'light wear'; coverage is one of ${CoverageWords.map((w) => `'${w}'`).join(", ")} or a percentage; short of 'all', a layer is placed by a game microblend: \`microblend\` names one (${WearPatterns.map((p) => `'${p.name}' ${p.plain}`).join(", ")}), else the coverage's own (${Object.entries(DefaultMicroblends).map(([k, v]) => `${k}: ${v}`).join("; ")}). Colors no surface has close are made new. EDGEmat says composed dirt looks lighter in the game than in its preview. ` +
      "Give `why` in plain words when you chose it. action 'clear': the part back on its own texture. " +
      "action 'draw': builds the prop's game files in EDGEfab's preview project (minutes the first time for a big Tripo prop, seconds after) and draws the chosen parts in their game materials, as EDGEmat renders them: " +
      "`view`, a GLB for REDcode's 3D view, and a picture of the whole prop in it (close to the game, not exact: see it in the game with fab_shadowbox). " +
      "action 'match' (the extension's Match Materials): the parts matched to their own painted pictures by EDGEmat, one after another (about 8 seconds a part): each color region of a part's picture a game surface, new colors where none is close, the part's own seams and bolts kept as shapes. " +
      "Parts that are pictures (screens, labels, goods) or glow keep their texture, with why; naming them in `parts` matches them all the same. Parts that have a game material already keep it unless named or `replace_all` is true (then those the user chose by hand change too: ask first). A part the user locked is never changed ('set' and 'clear' refuse it); 'lock' and 'unlock' only when the user asks. Look at the parts first ('parts') and pass `part_words`, what each part is made of ('metal painted', 'rubber'): without it the prop's own words, else metal, paint and plastic, are used. " +
      "Answers a row per part (what it was given, how far from the picture: under 0.02 looks the same, over 0.1 clearly differs) and a picture of the prop. 'undo_match' puts back what the parts wore before the last match. " +
      "Before matching, a part's picture is sorted: the paint under everything is matched by itself, rust, grime, mold and chipped paint become layers of the game's own surfaces where they are painted, and drawings (graffiti, labels, signs) become a decal cut from the picture. " +
      "action 'painted': what was found on `part`, numbered; with `thing` and `kind` it is called something else ('base': part of the main surface, a shadow or a light, so nothing). It is guessed from color and shape, so look at the part ('parts') and put wrong ones right, then 'match' with parts: [part] to build it so. " +
      "action 'drawings': each drawing on `part` by itself (numbered, its size on the part, a picture of it, what is in its place now) and, for `drawing` (1 when left out), the game's own graffiti, signs, logos and lettering most like it, " +
      "or those with `words` in their names ('tyger claws', 'danger', 'arasaka'), with a sheet of their pictures in that order. The first use reads the game's drawings (about 20 seconds). " +
      "action 'swap': puts one of them where `drawing` is painted: `to` its .mi from 'drawings', 'nothing' to leave it out, 'own' for the painted picture again; `scale` against what just fits (1). Matching the part again keeps it. " +
      "Look at the sheet and pick by what the object is and where it stands (a gang's tag on a street prop, a warning on a machine), and ask the user when it is a matter of taste. " +
      "action 'keep' (the extension's Keep as Painted): one thing painted on `part`, such as a paper notice or a tray, keeps its painted look while the part around it wears a game material. Say where it is: `side` and `spot` ([across, up] that side of the part, 0 to 1, as you face it), or `point` in the prop's own metres. " +
      "It answers with a picture of what was kept, straight on, and how many sizes there are: look at it, and when it holds too much or too little call again with `size` its `bigger` or `smaller` (the next sizes that look different) and `instead` the id it gave. Its own gloss and metal go along with its color. action 'unkeep': gives it back, by `id`, or all on the part without one. " +
      "action 'layers' (the extension's Edit in EDGEmat): the layers of `part`'s game material, the one covering the most first: each one's number, surface, color, share of the part, roughness, metal, bumps, tile. " +
      "action 'edit': changes some of them, `layers: [{ layer, color, surface, roughness, metal, bumps, tile, opacity, ... }]`, by words ('darker red', 'matte') or names; what isn't given stays, and a color the surface has nothing close to is made on a copy of it. " +
      "Use it for a part that is nearly right ('make the front's orange deeper', 'less shiny'). The part wears the result at once; matching it again replaces it. " +
      "To choose by hand instead, or a part a match got wrong: (1) 'parts', look at each picture; (2) a part that is one real material all over (painted metal, bare, brushed or polished steel, chrome, aluminium, rubber, plastic, wood, concrete, fabric, leather) gets one; " +
      "a part that is a picture (labels, screens, signs, packaging, products, printed patterns, glowing lights) keeps its own texture; (3) 'find' with words for its material, " +
      "pick the surface whose look fits and, from its colors, the one closest to the part's own color; (4) 'set' with `why`; (5) 'draw' and look; (6) fab_shadowbox to see it in the game's light, and tell the user what you chose and why, part by part.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      action: z.enum(["parts", "find", "set", "clear", "draw", "match", "undo_match", "lock", "unlock", "layers", "edit", "painted", "keep", "unkeep", "drawings", "swap"]).default("parts"),
      part: z.string().optional().describe("For 'set', 'clear', 'layers', 'edit', 'lock' and 'unlock': the part, by its name (action 'parts' lists them) or its material."),
      words: z.string().optional().describe("For 'find': the material in words, such as 'painted metal', 'brushed aluminium', 'rubber', 'concrete'. For 'match': words every surface must fit, for the parts not in part_words."),
      parts: z.array(z.string()).optional().describe("For 'match': only these parts, pictures too."),
      replace_all: z.boolean().optional().describe("For 'match': match again the parts that have a game material already. Default false; a locked part never changes."),
      part_words: z.record(z.string(), z.string()).optional().describe("For 'match': what each part is made of, by its name, such as { body: 'metal painted', feet: 'rubber' }."),
      materials: z.boolean().optional().describe("For 'find': false for surfaces only (quicker). Default true."),
      near: z.string().optional().describe("For 'find': the part's color (#rrggbb from 'parts', or words): each surface answers its closest presets as `nearest`."),
      textures: z.boolean().optional().describe("For 'parts': also each part's texture, cropped to where the part uses it."),
      surface: z.string().optional(),
      color: z.string().optional(),
      tile: z.number().positive().optional(),
      roughness: z.string().optional(),
      metal: z.string().optional(),
      bumps: z.string().optional(),
      mi: z.string().optional(),
      force: z.boolean().optional(),
      why: z.string().optional().describe("For 'set': why this material, in plain words, kept with the choice."),
      exact: z.boolean().optional().describe("For 'set' with surface and a #rrggbb color: that exact color on a copy of the surface when it has nothing close."),
      compose: z
        .object({
          base: z.object({ surface: z.string(), color: z.string().optional() }),
          layers: z.array(z.object({ surface: z.string(), color: z.string().optional(), coverage: z.string().optional(), microblend: z.string().optional() })).min(1).max(4),
        })
        .optional()
        .describe("For 'set': a worn material, in place of surface or mi."),
      thing: z.number().int().min(1).optional().describe("For 'painted': which one, by its number."),
      drawing: z.number().int().min(1).optional().describe("For 'drawings' and 'swap': which drawing, by its number."),
      to: z.string().optional().describe("For 'swap': a game decal's .mi from 'drawings', 'nothing', or 'own'."),
      scale: z.number().min(0.25).max(4).optional().describe("For 'swap': how large, against what just fits the drawing's place."),
      kind: z.enum(["base", "paint", "rust", "grime", "mold", "chips", "drawing"]).optional().describe("For 'painted': what it is."),
      side: z.enum(["front", "back", "left", "right", "top"]).optional().describe("For 'keep': the side of the part it is seen from; left and right as you face the prop's front. Default front."),
      spot: z.array(z.number().min(0).max(1)).length(2).optional().describe("For 'keep': where on that side of the part, [across, up], 0 to 1."),
      point: z.array(z.number()).length(3).optional().describe("For 'keep', in place of side and spot: a point on the part, metres."),
      size: z.number().int().min(1).optional().describe("For 'keep': which size of it, 1 the smallest; the likeliest when left out."),
      instead: z.string().optional().describe("For 'keep': the id of one kept before that this takes the place of."),
      id: z.string().optional().describe("For 'unkeep': which one; all of the part's when left out."),
      layers: z
        .array(z.object({
          layer: z.number().int().min(0).describe("Its number, from 'layers'."),
          surface: z.string().optional(), color: z.string().optional().describe("Words, #rrggbb, or a preset's name."),
          roughness: z.string().optional(), metal: z.string().optional(), bumps: z.string().optional(),
          tile: z.number().positive().optional().describe("Repeats across the part's UV square."),
          opacity: z.number().min(0).max(1).optional(), microblend: z.string().optional().describe("A wear pattern by name or words; 'plain' for none."),
        }))
        .min(1)
        .optional()
        .describe("For 'edit': the layers to change, and to what."),
    },
  },
  async ({ prop, action, part, parts: only, part_words: partWords, replace_all: replaceAll, words, materials, near, textures, surface, color, tile, roughness, metal, bumps, mi, force, why, exact, compose, layers, thing, kind, drawing, to, scale, side, spot, point, size, instead, id }) => {
    try {
      const item = deskItem(prop);
      const raw = path.join(item, "source", "raw", path.basename(item, ".prop.asset"));
      if (action === "parts") {
        const parts = await describeParts(item, { pictures: true });
        const content: CallToolResult["content"] = [
          text({
            prop: path.basename(item, ".prop.asset"),
            parts: parts.map((p) => ({
              name: p.name, material: p.material, sizeMetres: p.size, triangles: p.triangles, share: p.share === undefined ? undefined : +p.share.toFixed(3),
              color: p.color, variation: p.variation, metal: p.metal, roughness: p.roughness,
              ...(p.locked ? { locked: true } : {}),
              wears: p.chosen ? { ...p.chosen, plain: plainChoice(p.chosen) } : "its own painted texture",
            })),
            note: "Each picture below is one part, in this order, from the front and from three quarters.",
          }).content[0],
        ];
        for (const p of parts) {
          content.push({ type: "text", text: `${p.name}:` });
          if (p.picture) content.push(png(p.picture));
          if (textures && p.texture) content.push(png(p.texture));
        }
        return { content };
      }
      if (action === "find") {
        if (!words) throw new Error("Pass words: the material to look for, such as 'painted metal' or 'rubber'.");
        const { call } = await getBridge();
        return text(await findPartMaterials({ words, call, materials, near, log }));
      }
      if (action === "lock" || action === "unlock") {
        if (!part) throw new Error("Pass part: the part to lock or unlock.");
        return text({ ...lockPart(item, part, action === "lock"), locked: action === "lock" });
      }
      if (action === "painted") {
        if (!part) throw new Error("Pass part (action 'parts' lists them).");
        const seen = await lookPainted(item, part);
        if (thing !== undefined && !kind) throw new Error("Pass kind: what it is.");
        const painted = thing !== undefined && kind ? sayPainted(item, part, thing, kind).painted : seen.painted;
        return text({
          part: seen.part,
          ...(!painted ? { note: "It is a plain color, with no picture." } : {
            ...(painted.busy ? { note: "It is many colors all over (a screen, a camouflage, a sign), so no wear was looked for." } : {}),
            surface: painted.things[0].color,
            things: painted.things.slice(1).map((t, i) => ({ thing: i + 1, kind: t.kind, ...(t.found ? { foundAs: t.found } : {}), color: t.color, share: t.share })),
            ...(painted.kept?.length ? { keptAsPainted: painted.kept.map((k) => ({ id: k.id, sizeMetres: { width: k.width, height: k.height } })) } : {}),
          }),
          ...(thing !== undefined ? { next: "action 'match' with parts: [part] builds it so" } : {}),
        });
      }
      if (action === "keep" || action === "unkeep") {
        if (!part) throw new Error("Pass part (action 'parts' lists them).");
        if (action === "keep" && !spot && !point) throw new Error("Pass spot ([across, up] the side, 0 to 1) or point: where the thing to keep is.");
        const r = action === "keep"
          ? await keepAsPainted({ item, part, at: (point as [number, number, number] | undefined) ?? { side: side ?? "front", spot: spot as [number, number] }, size, instead })
          : await unkeep({ item, part, id });
        // Matched before EDGEfab kept its colors apart, or renamed since: drawn again, what is kept in it.
        if (!r.drawn && !r.waiting) await showPartMaterials({ item, call: (await getBridge()).call, log });
        const left = (readPaintedOn(raw, r.material)?.kept ?? []).map((k) => ({ id: k.id, sizeMetres: { width: k.width, height: k.height } }));
        const note = r.waiting ? "The part wears its own picture now: what is kept shows once the part is matched ('match')." : undefined;
        if (!("kept" in r)) return text({ part: r.part, gaveBack: r.gone, kept: left, ...(note ? { note } : {}) });
        const seen = await keptPicture(item, part, r.kept.id);
        return {
          content: [
            text({ part: r.part, id: r.kept.id, size: r.kept.size, sizes: r.sizes, ...(r.kept.bigger ? { bigger: r.kept.bigger } : {}), ...(r.kept.smaller ? { smaller: r.kept.smaller } : {}), sizeMetres: { width: r.kept.width, height: r.kept.height }, kept: left, ...(note ? { note } : {}), next: "Look at the picture: 'keep' again with another size and instead: id when it isn't right, or 'draw' to see the prop" }).content[0],
            ...(seen ? [png(seen)] : []),
          ],
        };
      }
      if (action === "drawings") {
        if (!part) throw new Error("Pass part (action 'parts' lists them).");
        const { call } = await getBridge();
        const seen = await partDrawings(item, part);
        if (!seen.drawings.length) return text({ part: seen.part, drawings: [], note: "No drawings were found on it. If something on it is one, say so with action 'painted'." });
        const one = seen.drawings.find((d) => d.n === (drawing ?? 1));
        if (!one) throw new Error(`${seen.part} has ${seen.drawings.length} drawings, numbered from 1.`);
        const like = likeDrawing(await drawnDecals(call, { log }), one, words);
        const top = like.slice(0, 24);
        return {
          content: [
            text({
              part: seen.part,
              drawings: seen.drawings.map((d) => ({ drawing: d.n, sizeMetres: { width: d.width, height: d.height }, ...(d.places > 1 ? { places: d.places } : {}), colors: d.colors, now: d.now === undefined ? "its own picture" : d.now === null ? "nothing" : d.now })),
              forDrawing: one.n, found: like.length, decals: top.map((d, i) => ({ n: i + 1, to: d.mi, title: d.title, group: d.group })),
              note: `First below: the drawings on ${seen.part}, in order, four to a row. Then the decals, in order, six to a row.`,
              next: "action 'swap' with drawing and to",
            }).content[0],
            png(decalSheet(seen.drawings.map((d) => d.picture), 4, 260)),
            ...(top.length ? [png(decalSheet(top.map((d) => fs.readFileSync(drawnPicture(d))), 6))] : []),
          ],
        };
      }
      if (action === "swap") {
        if (!part || !drawing || !to) throw new Error("Pass part, drawing (its number) and to (a decal's .mi from action 'drawings', 'nothing' or 'own').");
        const { call } = await getBridge();
        const r = await swapDrawing({ item, part, drawing, to, scale, call, log });
        const view = r.waiting ? undefined : r.drawn ? partMaterialsView(raw) : (await showPartMaterials({ item, call, log }))?.view;
        return {
          content: [
            text({ part: r.part, drawing, now: r.now, ...(r.size ? { sizeMetres: r.size } : {}), ...(view ? { view } : {}), ...(r.waiting ? { next: "action 'match' with parts: [part]: it shows once the part has a matched material" } : { next: "fab_shadowbox to see it in the game" }) }).content[0],
            ...(view && fs.existsSync(view) ? [png(await drawModel(view))] : []),
          ],
        };
      }
      if (action === "undo_match") {
        const undone = await undoMatch(item);
        return text({ undone: !!undone, ...(undone && undone.draw ? { next: "action 'draw' to see it" } : {}) });
      }
      if (action === "match") {
        const { call } = await getBridge();
        const r = await matchMaterials({ item, call, parts: only, words, partWords, replaceAll, by: "an assistant", log });
        return {
          content: [
            text({ view: r.view, rows: r.rows.map(({ choice, painted, ...row }) => ({ ...row, ...(painted ? { painted: thingsOn(painted).map(plainThing) } : {}), ...(choice ? { regions: choice.regions, difference: choice.difference } : {}) })), notes: r.notes, next: "fab_shadowbox with compare to see it beside the original in the game" }).content[0],
            ...(r.view ? [png(await drawModel(r.view))] : []),
          ],
        };
      }
      if (action === "layers" || action === "edit") {
        if (!part) throw new Error("Pass part (action 'parts' lists them).");
        if (action === "edit" && !layers?.length) throw new Error("Pass layers: which to change, and to what (action 'layers' lists them).");
        const { call } = await getBridge();
        const r = await editPartLayers({ item, part, edits: action === "edit" ? layers : undefined, call, by: "an assistant", why, log });
        const { taken } = r;
        return {
          content: [
            text({ part, layers: r.layers, ...(action === "edit" ? { changed: !!taken?.changed, wears: taken?.plain, view: taken?.view } : {}), notes: [...r.notes, ...(taken?.notes ?? [])], ...(taken?.changed ? { next: "fab_shadowbox to see it in the game" } : {}) }).content[0],
            ...(taken?.view ? [png(await drawModel(taken.view))] : []),
          ],
        };
      }
      if (action === "clear") {
        if (!part) throw new Error("Pass part: the part to put back on its own texture.");
        return text(await choosePartMaterial({ item, part }));
      }
      if (action === "set") {
        if (!part) throw new Error("Pass part (action 'parts' lists them).");
        if (!surface && !mi && !compose) throw new Error("Pass surface (a path or words; action 'find' lists them), mi (a game material's path) or compose (a worn material).");
        const { call } = await getBridge();
        const r = await choosePartMaterial({ item, part, surface, color, tile, roughness, metal, bumps, mi, force, exact, compose, call, by: "an assistant", why, log });
        return text({ ...r, ...(r.chosen ? { plain: plainChoice(r.chosen), next: "action 'draw' to see it; fab_shadowbox to see it in the game" } : {}) });
      }
      // draw
      const chosen = readPartMaterials(raw).parts;
      if (!Object.keys(chosen).length) throw new Error("No part has a game material yet: 'set' one first.");
      const { call } = await getBridge();
      const r = await showPartMaterials({ item, call, log });
      if (!r) throw new Error("No part has a game material yet.");
      return {
        content: [
          text({ view: r.view, drawn: r.drawn, plain: r.plain, notes: r.notes, parts: Object.fromEntries(Object.entries(chosen).map(([m, c]) => [m, plainChoice(c)])) }).content[0],
          png(await drawModel(r.view)),
        ],
      };
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_decal",
  {
    annotations: OnThisPc,
    description:
      "Decals on a part of a Desk prop, in a look (the extension's Put a Decal On...): one of the game's own mesh decals (graffiti, brands, signs, stickers, bumps) placed on a part, " +
      "as the game's props carry theirs: a patch of the part's surface cut to the decal's box and lifted 2 mm, its own submesh, shown in that look only (the original look never shows it). " +
      "action 'list' shows the game's mesh decals (about 100, read once through REDbridge, then kept), filtered by `query` words; each has its .mi, title, group, kind " +
      "(picture; recolor, a picture the game colors by a gradient; bumps, dents and edges only; parallax; glow) and its picture's size. " +
      "action 'place': part, decal (its .mi, file name or words naming one), side 'front' (default), 'back', 'left', 'right' (as you face the prop's front) or 'top', " +
      "at [across, up] on that side of the part from 0 to 1 (default the middle), width in metres (default 0.3; the height follows the picture's shape unless given), turn in degrees, look (default 'weathered', shared with fab_weather's looks). " +
      "It answers the patch's triangles and `view`, the look's preview GLB for REDcode's 3D view (the decal's own picture, uncolored). A spot where the part isn't, seen from that side, is refused: try another spot or side. " +
      "A spot with another part in front of it (a recess behind glass or shelves) is placed all the same, with `hiddenBehind` (that part, and how far in front in metres) and a note: say so, and offer another spot or that part. " +
      "`setBack` is how far the spot is back from the part's frontmost point on that side, in metres; over 0.05 it is in a recess (a note says it may sit in shadow in the game). " +
      "On a flat surface crossed by a seam or groove (panels meeting), the decal lies flat over it as a sticker would, and `bridged` says the deepest in metres; a curved surface keeps its shape. " +
      "Where the part's own surface comes more than a centimetre in front of the spot over the decal (a shelf's lip, a ledge), that piece is left off and `aheadOfIt` gives how far in front (metres) and the share hidden: say so, and offer a spot higher or lower. " +
      "action 'remove': look and id (decal_1, ...; action 'looks' or fab_weather 'list' shows them). " +
      "Into the game: fab_add carries every look's decals: each patch a submesh of the first level of detail on its game .mi, 'off' (chunk_invisible.mi) in the other looks, the look's own entity to place. " +
      "World decals (the game's projected ones) and the modder's own pictures aren't offered yet: they need a mesh decal material EDGEmat would make. Needs REDbridge (the game's files, not the game running).",
    inputSchema: {
      action: z.enum(["list", "place", "remove", "looks"]).default("place"),
      prop: z.string().optional().describe("The Desk prop: its name (fab_desk lists them) or its folder. Needed but for 'list'."),
      query: z.string().optional().describe("For 'list': words to filter the game's decals by (title, group, file name)."),
      part: z.string().optional().describe("For 'place': the part, by its name (fab_desk lists a prop's parts) or its material."),
      decal: z.string().optional().describe("For 'place': the game decal, by its .mi path, file name, or words that name one."),
      side: z.enum(["front", "back", "left", "right", "top"]).optional(),
      at: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional().describe("For 'place': [across, up] on that side of the part, 0 to 1; default [0.5, 0.5]."),
      width: z.number().min(0.01).max(10).optional().describe("For 'place': in metres; default 0.3."),
      height: z.number().min(0.01).max(10).optional().describe("For 'place': in metres; default from the picture's shape."),
      turn: z.number().min(-360).max(360).optional().describe("For 'place': degrees, anticlockwise as you look at it."),
      look: z.string().optional().describe("The look's name; default 'weathered'. For 'remove', the look the decal is in."),
      id: z.string().optional().describe("For 'remove': the decal's id (decal_1, ...)."),
    },
  },
  async ({ action, prop, query, part, decal, side, at, width, height, turn, look, id }) => {
    try {
      if (action === "list") {
        const { call } = await getBridge();
        const all = await gameDecals(call, { log });
        const words = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
        const found = all.filter((d) => words.every((w) => `${d.title} ${d.group} ${d.name}`.toLowerCase().includes(w)));
        return text({ count: found.length, of: all.length, decals: found.slice(0, 200).map((d) => ({ mi: d.mi, title: d.title, group: d.group, kind: d.kind, size: d.width && d.height ? `${d.width}x${d.height}` : undefined })) });
      }
      if (!prop) throw new Error("Pass prop: the Desk prop (fab_desk lists them).");
      const item = deskItem(prop);
      const raw = path.join(item, "source", "raw", path.basename(item, ".prop.asset"));
      if (action === "looks") return text(readWeather(raw).looks.map((l) => ({ look: l.appearance, decals: l.decals ?? [], weathered: Object.keys(l.parts) })));
      if (action === "remove") {
        if (!look || !id) throw new Error("Pass look and id: the decal to take off (action 'looks' shows them).");
        const r = await removeDecal(item, look, id, __VERSION__);
        return text({ removed: id, look: r.look?.appearance ?? `${look} (gone: nothing left in it)` });
      }
      if (!part || !decal) throw new Error("Pass part and decal: the part to put it on and the game decal (action 'list' shows them).");
      const { call } = await getBridge();
      const r = await placeDecal({ item, part, decal, side, at: at as [number, number] | undefined, width, height, turn, look, call, version: __VERSION__ });
      return text({
        look: r.look.appearance,
        decal: r.decal,
        triangles: r.triangles,
        ...(r.hidden ? { hiddenBehind: r.hidden } : {}),
        setBack: r.setBack,
        ...(r.bridged ? { bridged: r.bridged } : {}),
        ...(r.ahead ? { aheadOfIt: r.ahead } : {}),
        view: r.look.view ? path.join(raw, r.look.view) : undefined,
        notes: r.notes,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_motion",
  {
    annotations: OnThisPc,
    description:
      "Simple motion on a Desk prop (the extension's Add Motion...): the whole prop, or one of its parts, moves in a loop by itself in the game, with no skeleton and no animation clip: a fan's blades, a sign in the wind, a floating crate. " +
      "action 'describe' answers the whole prop and each part with its size in metres [side to side, front to back, tall], the motions it has, and `proposed`: each kind as EDGEfab would set it for that shape (a flat round part spins about its thin side at its hub; a sign swings from its top). Look at it first. " +
      "action 'set' puts one motion on: kind 'spin', 'swing', 'bob' or 'slide'; whatever is left out is what was proposed. One of each kind at a time: the same kind again replaces it, another goes with it (bob and spin: it turns while it floats). " +
      "action 'remove' takes one kind off, or all of them. " +
      "Axes are the game's: X side to side (the prop's own left is +), Y front to back (its front is +), Z up. spin and swing turn about the axis; bob and slide move along it. " +
      "speed: for spin, degrees a second; for the others, times a second there and back. amount: degrees each way for swing, metres each way for bob and slide. " +
      "pivot, for spin and swing: 'hub' (the middle of its shape), 'middle' (of its box), 'top', 'bottom', 'left', 'right', 'front', 'back', or a point [x, y, z] in metres from the prop's foot. " +
      "fab_add carries it into the project (again, for a prop already added), the Library too; what moves isn't solid, the rest keeps its collision. The prop's 3D view in VS Code plays it, also as you change it while it is open (with a REDcode newer than 0.10.20), and so does the Shadow Box in the running game (fab_shadowbox). Bending, chains of joints and creatures need a skeleton: not this. Free and offline.",
    inputSchema: {
      action: z.enum(["describe", "set", "remove"]).default("describe"),
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      part: z.string().optional().describe("The part, by its name or material; left out, the whole prop."),
      kind: z.enum(["spin", "swing", "bob", "slide"]).optional().describe("For 'set', needed. For 'remove', only this one."),
      axis: z.enum(["X", "Y", "Z"]).optional(),
      speed: z.number().positive().max(3600).optional(),
      amount: z.number().positive().max(179).optional(),
      reverse: z.boolean().optional().describe("The other way round."),
      pivot: z.union([z.enum(["hub", "middle", "top", "bottom", "left", "right", "front", "back"]), z.tuple([z.number(), z.number(), z.number()])]).optional(),
    },
  },
  async ({ action, prop, part, kind, axis, speed, amount, reverse, pivot }) => {
    try {
      const item = deskItem(prop);
      if (action === "set") {
        if (!kind) throw new Error("Pass kind: spin, swing, bob or slide.");
        const r = await addMotion({ item, part, motion: { kind, axis, speed, amount, reverse, pivot: pivot as [number, number, number] | undefined }, version: __VERSION__ });
        return text({ part: r.part ?? "the whole prop", set: r.motion, words: r.words, motions: r.motions.map(motionWords), next: "fab_add carries it into the project" });
      }
      if (action === "remove") return text(removeMotion({ item, part, kind, version: __VERSION__ }));
      const d = await describeMotions(item);
      const plain = (t: (typeof d)["whole"]) => ({ part: t.part ?? "the whole prop", size: t.size.map((v) => +v.toFixed(3)), motions: t.motions, ...(t.motions.length ? { words: t.motions.map(motionWords) } : {}), proposed: Object.values(t.proposed) });
      return text({ whole: plain(d.whole), parts: d.parts.map(plain), ...(d.partsCant ? { partsCant: d.partsCant } : {}) });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_wear",
  {
    annotations: OnThisPc,
    description:
      "Fit on Body on a Desk prop (the extension's Fit on Body...): where V wears it, on the game's own female and male bodies: a watch on a wrist, a gadget on the hip as if on a belt, glasses, a ring. " +
      "action 'spots' lists where things are worn. " +
      "action 'put' puts the prop at a `spot` on both bodies: a thing that goes round something (wrist, neck, upper arm, finger) has its hole put round the limb and its size made to clear the skin; a thing worn on the skin stands upright with its back against it and its front outwards. The prop's front must be right first. " +
      "action 'show' answers where it is, how it meets the skin, and a picture of each body asked for: the whole of V, then close from outside and from its side. Look at the picture before you say it fits. " +
      "action 'adjust' moves it, on one `body` or both: left, up, forward (V's own, cm), out (away from the skin; below 0 presses it in, cm), along (towards the hand or foot on a limb, up elsewhere, cm), around (degrees round the limb, waist or head, turning with it), turn_up, turn_side, turn_front (degrees where it sits, about the line up, left to right, front to back), grow (times its size now) or size (against the prop's own). " +
      "action 'fit_size' sizes a thing that goes round a limb to it again, where it is now (after along). action 'mirror' moves it to V's other side. action 'match' carries one body's place (`body`) to the other. action 'take_off' forgets it. " +
      "The place is kept with the prop on the Desk, and an open Fit on Body tab follows. " +
      "fab_add then makes the prop an item V equips too. action 'item' says what it is there: its `title` and `description` in the inventory (the prop's name and nothing otherwise; '' goes back) and the Equipment-EX `slot` it takes when that mod is installed (set by the spot; 'left hand' or WristLeft, '' goes back). Without Equipment-EX it takes the place of glasses, or of a hat. " +
      "The first use makes the two bodies from the game's files through REDbridge (about 15 seconds, once; the game needn't run). Free and offline.",
    inputSchema: {
      action: z.enum(["spots", "show", "put", "adjust", "fit_size", "mirror", "match", "item", "take_off"]).default("show"),
      prop: z.string().optional().describe("The Desk prop: its name (fab_desk lists them) or its folder. Needed for all but 'spots'."),
      spot: z.string().optional().describe("For 'put': a spot's id, or words such as 'watch on the right wrist'. Left where no side is said."),
      body: z.enum(["female", "male"]).optional().describe("One body only. For 'match', the one to carry from (default female)."),
      left: z.number().optional(), up: z.number().optional(), forward: z.number().optional(),
      out: z.number().optional(), along: z.number().optional(), around: z.number().optional(),
      turn_up: z.number().optional(), turn_side: z.number().optional(), turn_front: z.number().optional(),
      grow: z.number().positive().max(100).optional(), size: z.number().positive().max(100).optional(),
      title: z.string().max(80).optional().describe("For 'item': its name in the game."),
      description: z.string().max(400).optional().describe("For 'item': what the inventory says of it."),
      slot: z.string().optional().describe("For 'item': an Equipment-EX slot, in words or by its id."),
      picture: z.boolean().default(true).describe("With a picture of what was done."),
    },
  },
  async ({ action, prop, spot, body, turn_up, turn_side, turn_front, title, description, slot, picture, ...by }) => {
    try {
      if (action === "spots") return text({ spots: WearSpots.map((s) => ({ spot: s.id, for: s.for })) });
      if (!prop) throw new Error("Pass prop: a Desk prop's name.");
      const item = deskItem(prop);
      const inGame = () => {
        const r = readWear(path.join(item, "source", "raw", path.basename(item, ".prop.asset")));
        if (!r) return {};
        const { baseWords, extra, extraWords } = wornSlots(r);
        return { inTheGame: { title: r.item?.title ?? "the prop's name", description: r.item?.description, equipmentExSlot: `${extraWords} (${extra})`, withoutEquipmentEx: `in place of ${baseWords}` } };
      };
      if (action === "item") {
        if (title === undefined && description === undefined && slot === undefined) return text({ ...inGame(), slots: ExtraSlots });
        setWornItem(item, { title, description, slot: slot?.trim() ? findSlot(slot) : slot });
        return text(inGame());
      }
      if (action === "take_off") return text({ taken_off: takeOff(item, __VERSION__) });
      if (!DollBodies.every(hasDoll)) {
        const { call } = await getBridge();
        for (const b of DollBodies) await makeDoll(call, b, { log });
      }
      let notes: string[] = [];
      if (action === "put") {
        if (!spot) throw new Error("Pass spot: where it is worn. action 'spots' lists them.");
        notes = (await wearAt({ item, spot, version: __VERSION__ })).notes;
      } else if (action === "adjust") {
        const { left, up, forward, out, along, around, grow, size } = by;
        const change = { left, up, forward, out, along, around, grow, size, turnUp: turn_up, turnSide: turn_side, turnFront: turn_front };
        if (Object.values(change).every((v) => v === undefined)) throw new Error("Pass what to change, such as out: 0.5 or around: 20.");
        await changeWear({ item, body, change });
      } else if (action === "fit_size") await refitWear(item, body);
      else if (action === "mirror") await mirrorWear(item, __VERSION__);
      else if (action === "match") await matchWear({ item, from: body ?? "female" });
      const worn = await describeWear(item);
      if (!worn) return text({ worn: null, next: "It isn't on V yet: action 'put' with a spot." });
      const answer = text({ ...worn, ...inGame(), ...(notes.length ? { notes } : {}) });
      if (!picture) return answer;
      const which: DollBody[] = body && action !== "match" ? [body] : [...DollBodies];
      const pictures = [];
      for (const b of which) pictures.push({ type: "text" as const, text: `On the ${b} body:` }, { type: "image" as const, data: (await drawWorn(item, b)).toString("base64"), mimeType: "image/png" });
      return { ...answer, content: [...answer.content, ...pictures] };
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_open",
  {
    annotations: OnThisPc,
    description:
      "Open in EDGEfab on one of the game's own props (the extension's Open in EDGEfab): a game .mesh goes onto EDGEfab's Desk as a prop, so fab_weather and fab_decal work on it as on a made one. " +
      "The game's file is only read: a look made on it goes into a project on a copy (fab_add). " +
      "action 'find' lists the game's meshes whose path holds the words in `query` (such as 'air conditioner'; world proxies left out, shortest paths first); " +
      "with `project` it lists what that project holds for EDGEfab instead, as the extension's Project view does: its other meshes (game meshes added in REDcode), EDGEfab's props and its car looks; `query` is optional then. " +
      "action 'open' takes `mesh`, a game path: its parts are its material entries as its first appearance uses them, named in plain words (body, glass, ...); its decals are left out of the shape. " +
      "A layered part (the game's multilayered material, several surfaces through its own mask) keeps its own layers when weathered: fab_weather without base puts the weathering on top of them. " +
      "Returns the Desk item, its parts (kind layered, material or decal; a layered one's layer count), its size, appearances and levels of detail, and `view`, a GLB of it in the game's own materials and decals, " +
      "rendered by EDGEmat's core (its first appearance; close to the game's, not exact). With `project`, 'open' reads that project's copy of the mesh when it has one. " +
      "Needs REDbridge (the game's files, not the game running); about 3 seconds.",
    inputSchema: {
      action: z.enum(["find", "open"]).default("open"),
      query: z.string().optional().describe("For 'find': words in the mesh's path, such as 'air conditioner' or 'vending machine'."),
      mesh: z.string().optional().describe("For 'open': the game mesh's path, such as base\\environment\\decoration\\electronics\\appliances\\rich_airconditioner\\rich_airconditioner_a.mesh."),
      name: z.string().optional().describe("For 'open': the Desk item's name; default the mesh's file name."),
      project: z.string().optional().describe("A REDcode (WolvenKit) project's folder: 'find' lists its meshes, 'open' reads its copy of the mesh."),
    },
  },
  async ({ action, query, mesh, name, project }) => {
    try {
      const folders = project ? projectFolders(project) : undefined;
      if (action === "find" && folders) {
        const filter = compileFilter(query ?? "");
        const props = projectProps(folders);
        const has = (p: string) => !filter || filter.test(p);
        return text({
          meshes: projectMeshes(folders, props).map((m) => m.mesh).filter(has),
          props: props.filter((p) => has(p.mesh)).map((p) => ({ name: p.name, mesh: p.mesh, entity: p.entity, ...(p.library ? { library: p.library } : {}) })),
          car_looks: projectCarLooks(folders).filter((l) => has(l.app)).map((l) => ({ title: l.title, app: l.app, record: l.record })),
        });
      }
      const { call } = await getBridge();
      if (action === "find") {
        if (!query) throw new Error("Pass query: words in the mesh's path, such as 'air conditioner'.");
        const found = await findGameMeshes(call, query);
        return text({ count: found.length, meshes: found, ...(found.length ? {} : { note: "Nothing found: try fewer or other words (game paths often join words, such as airconditioner)." }) });
      }
      if (!mesh) throw new Error("Pass mesh: the game mesh's path (action 'find' lists them).");
      const copy = folders && path.join(folders.archive, ...mesh.split(/[\\/]+/));
      if (copy && !fs.existsSync(copy)) throw new Error(`${project} has no copy of ${mesh}: leave project out to open the game's own (action 'find' with project lists what it has).`);
      const r = await openGameMesh({ mesh, file: copy, name, call, version: __VERSION__, log });
      return text({
        prop: r.name,
        folder: r.folder,
        mesh: r.game.mesh,
        parts: r.game.parts.map((p) => ({ name: p.name, material: p.material, kind: p.kind, ...(p.layers ? { layers: p.layers } : {}) })),
        size: r.prepared.size,
        appearances: r.game.appearances.map((a) => a.name),
        lods: r.game.lods,
        view: r.prepared.view,
        notes: r.prepared.notes,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

/** A car on the Desk by its name or folder. */
function vehicleFolder(car: string): string {
  const folder = fs.existsSync(car) ? car : path.join(deskDir(), car.endsWith(".vehicle.asset") ? car : `${car}.vehicle.asset`);
  readVehicleItem(folder); // says so when it isn't one
  return folder;
}

server.registerTool(
  "fab_building",
  {
    annotations: OnThisPc,
    description:
      "Buildings from words (the extension's Make a Building... and Change Building...), and the game's building kits they are put together from (Building Kits...): about 22 styles, each read into an index of its pieces. " +
      "The game's files are only read. A building is its outside only (walls, windows, doors, shop fronts, corners, balconies, a roof), kept on the Desk as a <name>.building.asset item until 'place' stands it in the city. " +
      "action 'make': `words` (such as 'a four-storey Kabuki corner block with a shop on the ground floor'), read by simple rules, and `plan` for what you want exactly, which wins over the words: prefer `plan` for anything the words might not carry. Returns `view`, a GLB for REDcode's 3D view, the plan it got (sizes are rounded to whole pieces) and notes. The first building of a style takes one to three minutes, later ones seconds to a minute. " +
      "action 'change': `building` (its Desk name or folder) with `words` ('two more floors', 'no balconies', 'another version', 'a green ground floor', 'rusty', 'abandoned', 'clean') or `plan` fields; the rest stays. " +
      "Looks and weathering: plan.look for the whole building, plan.looks for a part of it, plan.weathering for rust, grime, peeling walls and dust baked from the building's own shape. The mixes: " + BuildingRecipes.map((r) => `${r.title} (${r.detail})`).join("; ") + ". Weathered pieces take 5 to 10 seconds each the first time, so a minute or two a building, then are kept. " +
      "action 'describe': `building`: its plan and every piece by slot; with `slot`, the pieces that fit there instead. A slot is '<side> <row>-<piece>', such as 'front 2-3' (row 1 is the ground floor, piece 0 the corner); swap with action 'change' and plan.swaps { 'front 2-3': '<piece name>' }. " +
      "action 'undo': `building`: its last change undone (again: put back). " +
      "action 'place': `building` stood in the city, in `project`: an EDGEbuilder scene of its pieces (source/scenes/<name>.scene.json), its weathering as copies of the game's meshes with looks of their own, one unseen solid box so V can't walk through it, `base` rows of wall under the ground for slopes, and baked (an .xl for ArchiveXL). `at`: the foot of its front wall's middle, x, y, z; `turn`: degrees left, 0 its front to the south, 90 east, 180 north, 270 west. Where V stands comes from REDnode's game_state in a running game: with V facing the spot, `turn` is V's yaw, and `at` some metres ahead of V on the ground. Placed again without `at` it takes its changes and stays where it stands, moved in EDGEbuilder or not; pieces changed by hand there stop it unless `force`. Then pack the project; the game has to be started again to take it. A minute or so for a weathered building. Without `building`: the buildings the project has. " +
      "action 'take_out': `building` out of `project`, every file placing it wrote; it stays on the Desk, and what the modder added to its scene stays. " +
      "action 'kits': the styles, with what each looks like. " +
      "action 'kit': one style (`kit`: its id, title or words such as 'kabuki f'): how many pieces of each kind, its storey height, its looks (the pieces that have each, and how often its places in the city use it). About 10 seconds the first time, then kept until the game updates (`rebuild` reads it again). " +
      "action 'pieces': its pieces, narrowed by `kind`, `storey`, `corner`, `width`, `look`, `used`: each one's mesh, size in metres, looks, and `with`, the panes of glass the city puts in it. " +
      "How a piece sits: its pivot is the bottom corner at one end, it runs along -X by its width, its outside faces +Y (so the pivots' line is the building's outline), and storeys are 4 m apart. " +
      "action 'show': its pieces side by side, kind after kind, as `view`, a GLB for REDcode's 3D view, in a `look` it has, or only some `kinds`; about two minutes the first time, then seconds. The colors are close to the game's, not exact. " +
      "Needs REDbridge (the game's files, not the game running), but for 'kits'.",
    inputSchema: {
      action: z.enum(["kits", "kit", "pieces", "show", "make", "change", "describe", "undo", "place", "take_out"]).default("kits"),
      words: z.string().optional().describe("For 'make' and 'change': the building, or the change, in words."),
      plan: z
        .object({
          kit: z.string().optional().describe("The style: an id or title from 'kits'."),
          look: z.string().optional().describe("One of the kit's looks (action 'kit'), or default. A piece without it keeps its usual one."),
          looks: z.object(Object.fromEntries(LookAreas.map((a) => [a.id, z.string().nullable().optional()])) as Record<LookArea, z.ZodOptional<z.ZodNullable<z.ZodString>>>).strict().nullable().optional().describe("A look for a part of the building, over look; null: as the rest. Action 'describe' lists the looks that change this building."),
          weathering: z
            .object({
              recipe: z.string().optional().describe("A mix by its name, or a weathering recipe (fab_weather action 'recipes')."),
              kinds: z.array(z.enum(BuildingKinds.map((k) => k.id) as [string, ...string[]])).optional().describe(BuildingKinds.map((k) => `${k.id}: ${k.detail}`).join(". ")),
              amount: z.number().optional().describe("Over 0, up to 1: 0.3 light, 0.55 medium, 0.8 heavy."),
              seed: z.number().int().optional().describe("Another number, the same in other places."),
            })
            .strict()
            .nullable()
            .optional()
            .describe("The whole building's weathering; what is left out stays as it is; null: clean."),
          width: z.number().optional().describe("Metres along the front."),
          depth: z.number().optional().describe("Metres back from it."),
          storeys: z.number().int().optional(),
          sides: z.object(Object.fromEntries(["front", "right", "back", "left"].map((s) => [s, z.enum(["street", "windows", "plain"]).optional()])) as Record<"front" | "right" | "back" | "left", z.ZodOptional<z.ZodEnum<["street", "windows", "plain"]>>>).optional().describe("Each side: on the street (shops may stand there), windows only, or a plain wall. The front is -Y; right is on the right as you face the front."),
          shops: z.enum(["none", "one", "all"]).optional().describe("Shop fronts on the street's ground floor."),
          windows: z.enum(["none", "few", "some", "many"]).optional(),
          balconies: z.enum(["none", "few", "some", "many"]).optional(),
          edge: z.boolean().optional().describe("An edge or ledge round the roof."),
          seed: z.number().int().optional().describe("Another number, other pieces of the style for the same plan."),
          swaps: z.record(z.string(), z.string()).optional().describe("Pieces put in slots by hand: slot to piece name."),
        })
        .strict()
        .optional()
        .describe("For 'make' and 'change': the plan's fields set exactly, over the words."),
      building: z.string().optional().describe("For 'change', 'describe', 'undo', 'place' and 'take_out': the building on the Desk, its name or folder."),
      project: z.string().optional().describe("For 'place' and 'take_out': the WolvenKit project: its folder, its .cpmodproj, or its source\\archive."),
      at: z.array(z.number()).length(3).optional().describe("For 'place': [x, y, z] in the city, metres."),
      turn: z.number().optional().describe("For 'place': degrees left, seen from above; 0: its front faces south."),
      base: z.number().int().min(0).max(4).optional().describe("For 'place': storeys of plain wall under the ground; 1 unless said, 0 on flat paving."),
      force: z.boolean().optional().describe("For 'place': put pieces changed by hand in its scene back. Ask the modder first."),
      slot: z.string().optional().describe("For 'describe': one place, to see what fits there."),
      name: z.string().optional().describe("For 'make': its name on the Desk; default the style's."),
      kit: z.string().optional().describe("The style: its id (wat_kab_building_f), its title (Kabuki F) or words of it."),
      kind: z.enum(PieceKinds as [PieceKind, ...PieceKind[]]).optional().describe("For 'pieces': one kind."),
      kinds: z.array(z.enum(PieceKinds as [PieceKind, ...PieceKind[]])).optional().describe("For 'show': only these kinds."),
      storey: z.enum(["ground", "upper", "top"]).optional().describe("For 'pieces': what fits that storey; pieces for any storey count too."),
      corner: z.enum(["outer", "inner", "none"]).optional().describe("For 'pieces': corner pieces of that sort, or none of them."),
      width: z.number().optional().describe("For 'pieces': metres along the wall."),
      look: z.string().optional().describe("For 'pieces' and 'show': one of the kit's looks."),
      used: z.boolean().optional().describe("For 'pieces': only those the style's places in the city use."),
      broken: z.boolean().optional().describe("For 'pieces': the broken and ruined ones, otherwise left out."),
      rebuild: z.boolean().optional().describe("Read the kit from the game again."),
    },
  },
  async ({ action, kit: words, kind, kinds, storey, corner, width, look, used, broken, rebuild, words: said, plan, building, slot, name, project, at, turn, base, force }) => {
    try {
      const made = (r: BuildingResult) => text({ building: r.name, folder: r.folder, title: r.title, view: r.view, is: describePlan(r.building.plan), did: r.said, plan: r.building.plan, height: r.building.height, pieces: r.drawn, notes: r.notes, undo: r.building.before ? "action 'undo'" : undefined });
      if (action === "make") return made(await makeBuilding({ words: said, plan: plan as PlanFields | undefined, name, recipes: allRecipes(libraryRoot()), call: (await getBridge()).call, version: __VERSION__, base: deskDir(), log }));
      if (action === "place" || action === "take_out") {
        if (!project) throw new Error("Pass project: the WolvenKit project the building goes into.");
        const folders = projectFolders(project);
        if (!folders) throw new Error(`${project} is not a WolvenKit project.`);
        const there = () => projectBuildings(folders).map((b) => ({ building: b.asset.name, at: b.at, turn: b.turn, base: b.base, scene: b.scene, sector: b.sector }));
        if (!building) return text({ project: folders.name, buildings: there() });
        const folder = isBuildingItem(building) && path.isAbsolute(building) ? building : path.join(deskDir(), `${building.replace(/\.building\.asset$/, "")}.building.asset`);
        if (action === "take_out") {
          const id = fs.existsSync(path.join(folder, "asset.json")) ? readRecord<{ id: string }>(folder).id : undefined;
          const known = projectBuildings(folders).find((b) => b.asset.id === id);
          return text({ project: folders.name, ...takeOutBuilding(folders, known?.asset.id ?? building), left: there() });
        }
        const r = await placeBuilding({ folder, project: folders, call: (await getBridge()).call, at: at as [number, number, number] | undefined, turn, base, force, version: __VERSION__, log });
        return text({ ...r, files: r.files.length, next: "Pack the project (REDcode), then start the game: the city takes a new building as the game starts. Needs ArchiveXL." });
      }
      if (action === "change" || action === "describe" || action === "undo") {
        if (!building) throw new Error("Pass building: the building's name on the Desk (fab_desk lists them).");
        const folder = isBuildingItem(building) && path.isAbsolute(building) ? building : path.join(deskDir(), `${building.replace(/\.building\.asset$/, "")}.building.asset`);
        const b = readBuilding(folder); // says so when it isn't one
        if (action === "change") {
          if (!said && !plan) throw new Error("Pass words or plan: what to change.");
          return made(await changeBuilding({ folder, words: said, plan: plan as PlanFields | undefined, recipes: allRecipes(libraryRoot()), call: (await getBridge()).call, log }));
        }
        if (action === "undo") return made(await undoBuilding({ folder, call: (await getBridge()).call, log }));
        if (slot) {
          const fits = swapsFor(await readKit((await getBridge()).call, b.plan.kit, { log }), b, slot);
          if (!fits.length) throw new Error(`Nothing to swap at "${slot}": only walls, windows, doors, shop fronts and corners are, by slots as action 'describe' lists them.`);
          return text({ slot, fits: fits.map((f) => ({ piece: f.piece.name, kind: f.piece.kind, now: f.now || undefined, used: f.piece.used, broken: f.piece.broken })) });
        }
        const at = (role: string) => b.parts.filter((p) => p.role === role).map((p) => ({ slot: p.slot, piece: p.name.slice(p.slot.length + 1) }));
        const kept = keptKit(b.plan.kit); // read when it was made
        const looks = kept && Object.fromEntries([["whole", undefined], ...LookAreas.map((a) => [a.id, a.id])].map(([k, a]) => [k, looksOn(kept, b.parts, a as LookArea | undefined).map((l) => `${l.name} (${l.pieces} of ${l.of} pieces${paintOf(b.plan.kit, l.name) ? `; ${paintOf(b.plan.kit, l.name)} in the game` : ""})`)]).filter(([, l]) => l!.length));
        return text({ building, folder, looks, is: describePlan(b.plan), plan: b.plan, height: b.height, words: b.words, notes: b.notes, slots: Object.fromEntries(["corner", "wall", "window", "door", "shop", "balcony"].map((r) => [r, at(r)]).filter(([, l]) => l.length)), roof: b.parts.filter((p) => p.role === "roof").length, edge: b.parts.filter((p) => p.role === "edge").length });
      }
      if (action === "kits") return text({ count: KitStyles.length, kits: KitStyles.map((s) => ({ kit: s.id, title: s.title, looksLike: s.words })) });
      if (!words) throw new Error("Pass kit: a style from action 'kits', such as Kabuki F.");
      const style = findStyle(words);
      if (!style) throw new Error(`No building kit is called "${words}". The kits: ${KitStyles.map((s) => s.title).join(", ")}.`);
      const { call } = await getBridge();
      const kit = await readKit(call, style.id, { rebuild, log });
      if (action === "show") return text({ kit: kit.id, title: kit.title, ...(await drawKit(call, kit, { look, kinds, log })) });
      if (action === "pieces") {
        const found = findPieces(kit, { kind, storey, corner, width, look, used, broken });
        return text({
          kit: kit.id, title: kit.title, count: found.length,
          pieces: found.map(({ box: _box, ...p }) => p),
          ...(found.length ? {} : { note: "No piece answers all of that: ask for less, or see action 'kit' for what it has." }),
        });
      }
      return text({
        kit: kit.id, title: kit.title, looksLike: kit.words, storey: kit.storey, has: describeKit(kit),
        pieces: kit.pieces.length, used: kit.pieces.filter((p) => p.used).length, broken: kit.pieces.filter((p) => p.broken).length, looks: kit.looks,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_vehicle",
  {
    annotations: OnThisPc,
    description:
      "Open a game car in EDGEfab (the extension's Open a Game Car, FVa's first stage): a car goes onto EDGEfab's Desk as a <name>.vehicle.asset item with every look the game has for it, " +
      "and one look is drawn whole in `view`, a GLB for REDcode's 3D view: each part placed on the car's rig as the game places it, its materials (the paint's layers included) rendered by EDGEmat's core, close to the game's but not exact. " +
      "The game's files are only read. A look of the modder's own, made from one of the game's and changed, is fab_vehicle_look's; writing it into a project is FVa's next stage, not built yet. " +
      "action 'find': the game's cars whose name in the game or record holds the words in `query` (such as 'type 66 jen rowley' or 'quadra'), from TweakDB's Vehicle records; the player's own records first. " +
      "action 'open': `record` (a Vehicle record from 'find', such as Vehicle.v_sport2_quadra_type66_player) or `ent` (a car's .ent); `look` to show another look first. About 40 seconds the first time. " +
      "action 'look': `car` (the Desk item's name or folder) and `look` (its .ent name, its name in the .app, or the words after the car's, such as 'urban_01'): draws that look; parts shared with looks already drawn are kept, so a few seconds to 20. " +
      "The paint needs EDGEmat's material library (the game's surfaces); 'open' and 'look' build it first when it is missing or from another game version (about half a minute, once), and say so in `library` ('ready', 'built', or 'missing', when it couldn't be built and the paint shows plain grey). " +
      "action 'describe': `car`, optional `look`: the looks it has and the parts of one, grouped (body, glass, wheels, lights, interior, extras), with each part's component, mesh and mesh appearance. " +
      "Needs REDbridge (the game's files, not the game running).",
    inputSchema: {
      action: z.enum(["find", "open", "look", "describe"]).default("open"),
      query: z.string().optional().describe("For 'find': the car's name in the game, or words of it."),
      record: z.string().optional().describe("For 'open': the Vehicle record, such as Vehicle.v_sport2_quadra_type66_player."),
      ent: z.string().optional().describe("For 'open', instead of record: the car's .ent game path."),
      car: z.string().optional().describe("For 'look' and 'describe': the car on the Desk, its name or folder."),
      look: z.string().optional().describe("For 'open', 'look' and 'describe': a look, such as quadra_type66__basic_urban_01 or urban_01."),
      name: z.string().optional().describe("For 'open': the Desk item's name; default the record's."),
    },
  },
  async ({ action, query, record, ent, car, look, name }) => {
    try {
      if (action === "describe") {
        if (!car) throw new Error("Pass car: the car's name on the Desk (fab_desk lists them).");
        const folder = vehicleFolder(car);
        const v = readVehicleItem(folder);
        const l = look ? findLook(v, look) : findLook(v, v.shown);
        if (!l) throw new Error(`${v.title} has no look ${look}. Its looks: ${v.looks.map((x) => x.name).join(", ")}.`);
        return text({
          car: v.title, record: v.record, ent: v.ent, folder, spawnsWith: v.look, shown: v.shown,
          looks: v.looks.map((x) => ({ name: x.name, plain: plainLook(x), app: x.app, appLook: x.appLook, ...(x.made ? { yours: true, madeFrom: x.made.from, changes: lookChanges(v, x.name) } : {}) })),
          look: l.name,
          groups: describeLook(v, l.name).groups,
          parts: l.parts.map((p) => ({ name: p.name, group: p.group, component: p.component, mesh: p.mesh, appearance: p.appearance, ...(p.chunkMask ? { chunkMask: p.chunkMask } : {}), ...(p.excluded ? { excluded: true } : {}) })),
          ...(v.excluded.length ? { note: `The record's excludedComponentsGeneric names ${v.excluded.join(", ")}: not applied (on the Type-66 it names every rim, which the car has in the game).` } : {}),
        });
      }
      const { call } = await getBridge();
      if (action === "find") {
        if (!query) throw new Error("Pass query: the car's name in the game, such as 'type 66 jen rowley'.");
        const found = await findVehicles(call, query);
        return text({ count: found.length, cars: found, ...(found.length ? {} : { note: "No car by that name: try fewer words, such as the maker or the model (quadra, type 66)." }) });
      }
      if (action === "look") {
        if (!car || !look) throw new Error("Pass car (the Desk item) and look.");
        const r = await showLook(vehicleFolder(car), look, { call, log });
        return text(r);
      }
      if (!record && !ent) throw new Error("Pass record (a Vehicle record, from action 'find') or ent (a car's .ent).");
      const r = await openVehicle({ record, ent, look, name, call, version: __VERSION__, log });
      return text({
        car: r.vehicle.title, desk: r.name, folder: r.folder, record: r.vehicle.record, ent: r.vehicle.ent,
        looks: r.vehicle.looks.map((x) => x.name), shown: r.look, parts: r.parts, rendered: r.rendered, view: r.view,
        groups: describeLook(r.vehicle, r.look).groups, library: r.library, notes: r.notes,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_vehicle_look",
  {
    annotations: OnThisPc,
    description:
      "A look of the modder's own on a car on the Desk (the extension's Change Look..., FVa's second stage). The game's looks stay as they are: a look is made from one of them ('new'), then changed. " +
      "Each change redraws the look in `view` (a GLB for REDcode's 3D view, the paint rendered by EDGEmat's core: close to the game's, not exact) unless draw is false. Changes stay on the Desk until 'project'. " +
      "action 'new': `from` (a look of the car's, the game's or the modder's) and `title` (its name in plain words, such as 'Night Rider'); it is named in the game as the car's looks are (quadra_type66__basic_night_rider). " +
      "action 'paints': the layered paints the look's parts wear (each an .mlsetup, shared by the parts that wear it, the body's first) with their layers that show, biggest first: the first is the main color. " +
      "action 'paint': one layer of a paint changed by words, as EDGEmat's mat_edit takes them: `color` (words such as 'dark blue', #rrggbb, or 'r g b': the surface's closest color preset is used, and `notes` says which), `surface` (words or a game .mltemplate path), `roughness`, `metal`; " +
      "`paint` picks which (a setup's name or a part that wears it; default the body's), `layer` which layer (default the main color). Changing it again builds on the last change; 'unpaint' puts a paint (or all) back as the game has it. " +
      "action 'pieces': with a `part`, its appearances (its mesh's, for 'appearance') and its pieces (stickers, stripes, decals, branding, ... by their materials) with on or off; with no part (or 'car'), the pieces on the whole car and the parts that have them. " +
      "action 'change' with `what`: 'appearance' (a `part` shows another `appearance` of its mesh; other parts on the same mesh follow), 'part' (a `part` turned `on` or off; the parts that hang on it, such as a piece on the hood, follow), " +
      "'pieces' (a kind of piece, such as 'stickers', 'stripes' or 'decals', turned `on` or off on the whole car, or on one `part`: the game hides them per look by their submeshes), 'like' (every part shows what it shows in another `like` look: the game's paint jobs), 'reset' (back as the look it was made from). " +
      "action 'weathering': the paints on the outside of the look that weathering can go on (the body's first), each with its parts and its room: the paint's own dust or grime layers, which weathering takes over (a car's layered material holds at most 20 layers, and the game's paints use them all, so none can be added), and the weathering on it now. " +
      "action 'weather': FM's weathering on one paint (`paint`: a part that wears it or a setup's or mask set's name; default the body's): `kinds` (fab_weather's kind ids: rusty-edges, rust-streaks, rust-all-over, grime, dust, worn-edges; in layer order, at most the paint's room) or `recipe` (a weathering recipe's title: a starter or the modder's own, cut to the room), `amount` 0 to 1, `seed`. " +
      "Each kind's mask is baked from the car's shape over every panel that reads the paint's mask set (the doors, hood and trunk with the body), and the dust layer it takes over gets the kind's surface in every setup on that set. Takes a minute or two; weathering the paint again replaces its weathering. action 'unweather': takes it off (`paint`, or all), the dust layers back as the game has them. " +
      "action 'decal': one of the game's mesh decals (`decal`: its .mi, file name or words; fab_decal 'list' lists the 99) on a `part`, as a patch of its surface: `side` (left and right the car's own, the driver's left; front, back; top for the hood, roof and trunk, the default there, seen from in front of the car), `at` [across, up] 0 to 1 as you look at that side, `width` in metres (0.3 default; the height follows the picture), `turn` in degrees. " +
      "The doors, hood and trunk are parts of their own and the body has openings where they sit: a spot where the part isn't is refused, naming the part that is there. A spot behind another part, in a recess, or partly behind the part's own surface is placed with a note. action 'undecal': takes one off (`decal`: its id, decal_1, or its title, or 'all'). " +
      "action 'project': puts the look into a WolvenKit `project` (folder, .cpmodproj or source\\archive), the game's files left as they are: its own .app (the game look it was made from, each part as the look shows it, its decals as meshes of their own bound to their parts), the changed paint as .mlsetup files, a weathered mask set as an .mlmask, " +
      "a patch per mesh whose paint changed and an .ent patch with the look's entry (ArchiveXL's resource patching adds them to the game's files: ArchiveXL 1.14 or later), and a Vehicle record copied from the car's with the look and its name in the game (`title`, default the car's name and the look's), on the list of cars V can own (TweakXL). " +
      "Adding the same look again replaces it; a second look or car joins the first (one .xl, one YAML of EDGEfab's own). A part turned off is hidden but keeps its collision, and far away the car may show the game look's stand-in. To see it in the running game, REDnode's world_spawn with the `record`; a repacked archive swaps in with archives_reload (V out of the car). The mod's script makes the car V's when a save loads after the game starts with it (`unlock`); VehicleSystem.EnablePlayerVehicle(record, true) through api_call does it at once. action 'unproject': takes the look out of the `project`, leaving nothing of it. " +
      "action 'delete': deletes one of the modder's looks. Parts by their plain names (fab_vehicle 'describe' lists them: 'body', 'hood', 'front left door') or component names. Needs REDbridge (the game's files, not the game running).",
    inputSchema: {
      car: z.string().describe("The car on the Desk: its name or folder (fab_desk lists cars)."),
      action: z.enum(["new", "paints", "paint", "unpaint", "pieces", "change", "weathering", "weather", "unweather", "decal", "undecal", "project", "unproject", "delete"]),
      look: z.string().optional().describe("The modder's look to change, by its title or name; for 'paints' and 'pieces' any look. Not for 'new'."),
      from: z.string().optional().describe("For 'new': the look it starts as."),
      title: z.string().optional().describe("For 'new': its name in plain words. For 'project': the car's name in the game for this look."),
      project: z.string().optional().describe("For 'project' and 'unproject': the WolvenKit project, its folder, .cpmodproj or source\\archive."),
      mod: z.string().optional().describe("For 'project' and 'unproject': the mod's own folder under source\\archive; default the project's name."),
      unlock: z.boolean().optional().describe("For 'project': write the script (redscript) that makes the car V's when a save loads, so a player of the mod finds it in the phone's vehicle list; default true, or as the look was added before. false when the mod gives the car some other way (a quest, a shop)."),
      what: z.enum(["appearance", "part", "pieces", "like", "reset"]).optional().describe("For 'change'."),
      part: z.string().optional().describe("For 'pieces' and change 'pieces': the part, or none for the whole car. For change 'appearance' and 'part': the part."),
      appearance: z.string().optional().describe("For change 'appearance'."),
      pieces: z.string().optional().describe("For change 'pieces': stickers, stripes, decals, branding, or a material's name."),
      on: z.boolean().optional().describe("For change 'part' and 'pieces': true on, false off."),
      like: z.string().optional().describe("For change 'like': the other look."),
      paint: z.string().optional().describe("For 'paint', 'unpaint', 'weather' and 'unweather': which paint, by its setup's name or a part that wears it."),
      kinds: z.array(z.string()).optional().describe("For 'weather': the kinds of weathering, in layer order."),
      recipe: z.string().optional().describe("For 'weather', instead of kinds: a weathering recipe's title (fab_weather 'recipes' lists them)."),
      amount: z.number().min(0).max(1).optional().describe("For 'weather': how much, 0.3 light, 0.55 medium (default), 0.8 heavy."),
      seed: z.number().int().optional().describe("For 'weather': another seed, another pattern."),
      decal: z.string().optional().describe("For 'decal': the game decal. For 'undecal': its id, its title, or 'all'."),
      side: z.enum(["left", "right", "front", "back", "top"]).optional().describe("For 'decal': the side it goes on from; left and right the car's own."),
      at: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional().describe("For 'decal': [across, up] on that side, as you look at it; the middle by default."),
      width: z.number().optional().describe("For 'decal': metres across."),
      turn: z.number().optional().describe("For 'decal': degrees, anticlockwise as you look at it."),
      layer: z.number().int().min(0).optional().describe("For 'paint': the layer; default the main color."),
      alone: z.boolean().optional().describe("For 'paint': true changes only the paint named; by default its twins change with it (the doors' special_ext_01b with the body's special_ext_01), so the car stays one color."),
      color: z.string().optional().describe("For 'paint'."),
      surface: z.string().optional().describe("For 'paint'."),
      roughness: z.string().optional().describe("For 'paint'."),
      metal: z.string().optional().describe("For 'paint'."),
      draw: z.boolean().default(true).describe("Draw the look again after a change (seconds to half a minute)."),
    },
  },
  async (a) => {
    try {
      const folder = vehicleFolder(a.car);
      const { call } = await getBridge();
      const v0 = readVehicleItem(folder);
      const lookName = a.look ?? (a.action === "paints" || a.action === "pieces" ? v0.shown : undefined);
      const need = (x: unknown, what: string) => {
        if (x === undefined || x === "") throw new Error(`Pass ${what}.`);
      };
      const drawn = async (name: string, rest: Record<string, unknown>) => {
        if (!a.draw) return text({ ...rest, note: "Not drawn: fab_vehicle 'look' draws it." });
        const r = await showLook(folder, name, { call, log });
        return text({ ...rest, view: r.view, parts: r.parts, notes: r.notes, changes: lookChanges(readVehicleItem(folder), name) });
      };
      if (a.action === "new") {
        need(a.from, "from: the look it starts as");
        need(a.title, "title: its name in plain words");
        const l = newLook({ folder, from: a.from!, title: a.title! });
        return drawn(l.name, { look: l.name, title: l.made!.title, madeFrom: l.made!.from });
      }
      need(lookName, "look: the modder's look (action 'new' makes one)");
      if (a.action === "paints") return text({ look: lookName, paints: await lookPaints(call, folder, lookName!, log) });
      if (a.action === "pieces") {
        if (!a.part || /^(the )?(whole )?car$|^all$/i.test(a.part.trim())) return text({ look: lookName, wholeCar: true, ...(await lookPieces(call, folder, lookName!)) });
        return text(await partPieces(call, folder, lookName!, a.part!));
      }
      if (a.action === "delete") return text(deleteLook(folder, lookName!));
      if (a.action === "project" || a.action === "unproject") {
        need(a.project, "project: the WolvenKit project");
        const folders = projectFolders(a.project!);
        if (!folders) throw new Error(`${a.project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
        if (a.action === "unproject") return text(await removeCarLook(folders, folder, lookName!, call, a.mod));
        const r = await addCarLook({ folder, look: lookName!, project: folders, call, mod: a.mod, title: a.title, unlock: a.unlock, log });
        return text({ ...r, next: "Pack the project (REDcode: Pack and Play) with ArchiveXL and TweakXL installed; in the game the car is the record above: REDnode's world_spawn places it, and it's in the phone's vehicle list once V owns it." });
      }
      if (a.action === "weathering") return text({ look: lookName, paints: await carPaintsToWeather(call, folder, lookName!) });
      if (a.action === "weather") {
        if (!a.kinds?.length && !a.recipe) throw new Error("Pass kinds (rusty-edges, rust-streaks, rust-all-over, grime, dust, worn-edges) or a recipe.");
        const r = await weatherCar({ folder, look: lookName!, kinds: a.kinds, recipe: a.recipe, libraryRoot: libraryRoot(), amount: a.amount, seed: a.seed, paint: a.paint, call, log, version: __VERSION__ });
        return drawn(r.look, { ...r });
      }
      if (a.action === "decal") {
        need(a.part, "part: the part it goes on");
        need(a.decal, "decal: one of the game's decals (fab_decal 'list' lists them)");
        const r = await decalCar({ folder, look: lookName!, part: a.part!, decal: a.decal!, side: a.side, at: a.at, width: a.width, turn: a.turn, call, log, version: __VERSION__ });
        return drawn(r.look, { ...r });
      }
      if (a.action === "undecal") {
        need(a.decal, "decal: its id (decal_1), its title, or 'all'");
        const r = undecalCar(folder, lookName!, a.decal!);
        return r.changed.length ? drawn(r.look, { ...r }) : text(r);
      }
      if (a.action === "unweather") {
        const r = await unweatherCar(folder, lookName!, call, a.paint);
        return r.changed.length ? drawn(r.look, { ...r }) : text(r);
      }
      if (a.action === "unpaint") {
        const r = unpaintLook(folder, lookName!, a.paint);
        return r.changed.length ? drawn(r.look, { ...r }) : text(r);
      }
      if (a.action === "paint") {
        const words = Object.fromEntries(Object.entries({ color: a.color, surface: a.surface, roughness: a.roughness, metal: a.metal }).filter(([, x]) => x !== undefined));
        if (!Object.keys(words).length) throw new Error("Pass what to change: color, surface, roughness or metal.");
        const r = await paintLook({ folder, look: lookName!, paint: a.paint, layer: a.layer, alone: a.alone, words, call, log });
        return drawn(r.look, { ...r });
      }
      need(a.what, "what: appearance, part, pieces, like or reset");
      let change: LookChange;
      if (a.what === "appearance") {
        need(a.part, "part");
        need(a.appearance, "appearance");
        change = { what: "appearance", part: a.part!, appearance: a.appearance! };
      } else if (a.what === "part" || a.what === "pieces") {
        if (a.what === "part") need(a.part, "part");
        need(a.on, "on: true or false");
        if (a.what === "pieces") need(a.pieces, "pieces: stickers, stripes, decals, ...");
        change = a.what === "part" ? { what: "part", part: a.part!, on: a.on! } : { what: "pieces", ...(a.part ? { part: a.part } : {}), pieces: a.pieces!, on: a.on! };
      } else if (a.what === "like") {
        need(a.like, "like: the other look");
        change = { what: "like", look: a.like! };
      } else change = { what: "reset" };
      const r = await changeLook(folder, lookName!, change, call);
      return r.changed.length ? drawn(r.look, { ...r }) : text(r);
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_add",
  {
    annotations: OnThisPc,
    description:
      "Add to Project: puts a prop into a WolvenKit project (the extension's Add to Project), ready to place with EDGEbuilder or spawn. " +
      "from 'desk' (default): a prop from EDGEfab's Desk is built into the project under source\\archive\\<mod>\\props\\<name>\\: the .mesh (imported over a game barrel template with its levels of detail, " +
      "the template's materials and appearances replaced), the model's own textures as game textures and a .mi on metal_base (through EDGEmat's core, glow included), and the .ent to place, with collision; " +
      "also the prepared model as source\\raw\\...\\<name>.glb and a record of its source and license. A prop V wears (fab_wear) becomes an item V equips too, for ArchiveXL and TweakXL, in one of the game's slots and in Equipment-EX's when that is installed: the answer's worn gives its records (one per look) and slots; worn: false leaves the item out. Adding the same name again replaces it, and keeps what didn't change: a material made from the same pictures as last time keeps its .mi and textures (a second add with only a new size or shape takes seconds), a material that did change keeps the textures whose own picture didn't (a new glow strength writes one small file), and a part given another material since (EDGEmat's mat_apply or mat_edit on one of its materials) keeps it. The answer's kept lists the kept .mi files, texturesKept counts the textures kept in the materials made again, and swapped the parts on another material. textures 'remake' makes every texture again; parts 'model' puts every part back on the model's own textures (ask the user first: it undoes their material choices). Needs REDbridge and the game folder (from VS Code's redcode settings); " +
      "about 15 seconds for one material, 3 minutes for a prop in 6 parts. collision 'physical' (default): one entPhysicalMeshComponent with a box the prop's size in the mesh's physics data. " +
      "'box': an entMeshComponent and an entColliderComponent with that box. 'none': it only draws. Both solid kinds stop V in the game (tested 2026-11-09). " +
      "from 'library': a prop from the EDGE Library (fab_library lists them) is copied in as it was built there, at its own game paths (<modder>\\props\\<name>\\), with its collision; " +
      "no REDbridge, a few seconds. The project's source\\library.json notes it, so fab_refresh finds newer versions later. name, mod and collision don't apply.",
    inputSchema: {
      prop: z.string().describe("from 'desk': the Desk prop's name (fab_desk lists them) or its folder. from 'library': the Library prop's path under the Library (as fab_library gives it), its folder, or its id."),
      project: z.string().describe("The WolvenKit project: its folder, its .cpmodproj, or its source\\archive."),
      from: z.enum(["desk", "library"]).default("desk"),
      name: z.string().optional().describe("from 'desk': the file name in the project; default the prop's. Made lowercase, with no spaces."),
      mod: z.string().optional().describe("from 'desk': the mod's own folder under source\\archive; default the project's name."),
      collision: z.enum(["physical", "box", "none"]).default(DefaultCollision),
      textures: z.enum(["keep-unchanged", "remake"]).default("keep-unchanged").describe("from 'desk', adding it again: keep the materials and textures whose pictures didn't change (default), or make them all again."),
      parts: z.enum(["keep", "model"]).default("keep").describe("from 'desk', adding it again: keep the parts given another material since the last add (default), or put every part back on the model's own textures."),
      worn: z.boolean().default(true).describe("from 'desk': a prop V wears (fab_wear) goes in as an item V equips too."),
      give: z.boolean().optional().describe("from 'desk', a prop V wears: write the script (redscript) that gives V the item once in a save, a few seconds after it loads; default true, or as last time. false when the mod gives it another way."),
    },
  },
  async ({ prop, project, from, name, mod, collision, textures, parts, worn, give }) => {
    try {
      const folders = projectFolders(project);
      if (!folders) throw new Error(`${project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
      if (from === "library") {
        const root = needRoot();
        const r = addFromLibrary(libraryProp(root, prop), folders, root);
        return text({ ...r, next: `Pack the project (REDcode: Pack and Play), then place ${r.entity} with EDGEbuilder, or spawn it with REDnode.` });
      }
      const { call, client } = await getBridge();
      // Weathered looks through EDGEmat's layerPart, when this edgemat-core has it (0.4.0 and later).
      const layerPart = layerPartFrom(edgematCore, client, folders.archive);
      const r = await addToProject({ item: deskItem(prop), project: folders, call, name, mod, collision, textures, parts, worn, giveWorn: give, layerPart, log });
      return text({
        ...r,
        next: `Pack the project (REDcode: Pack and Play), then place ${r.entity} with EDGEbuilder, or spawn it with REDnode. The entity is the one to place; the mesh alone has no collision.${r.worn ? ` ${r.worn.give ? "The mod's script gives V the item once, a few seconds after a save loads (redscript). By hand, in" : "To give V the item, in"} Cyber Engine Tweaks' console: ${r.worn.items.map((i) => `Game.AddToInventory("${i.record}", 1)`).join("; ")}. The game reads new records only as it starts.` : ""}`,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_shadowbox",
  {
    annotations: OnThisPc,
    description:
      "The Shadow Box: a black room in the RUNNING GAME with one lamp and time stopped, where an object stands by itself, drawn by the game (the extension's View in Shadow Box). The player turns it with the mouse; V stays where V is. " +
      "Needs the game running with REDnode, a save loaded and the Shadow Box installed; the first call waits for the player's Allow in the game (F10): tell the user. `takes` or `mouse` true in the answer means the box has the mouse (it takes it itself on REDnode 0.102 or later): they drag to turn it, Esc leaves. Both false means the game still has the mouse: tell them to press F10 once to turn the object. " +
      "action 'show' puts one thing in it: `prop`, a Desk prop by name or folder (packed as a preview with no project needed: a few minutes the first time, seconds after, only changed materials made again), with `look` for one of its weathered looks; " +
      "or something the game already has: `mesh`, `entity` (an .ent) or `record` (a TweakDB record, such as Vehicle.v_sport2_quadra_type66_player), with `appearance`. Showing the same thing again keeps the view, so a change can be compared. " +
      "`beside` puts it next to what is there, that many metres to the side, to compare two. `compare: true` with a Desk prop whose parts have game materials (fab_material) shows it with them beside the same prop as made, on its own textures (the first time builds the second one too). " +
      "action 'view' moves what you give: `turn` (the object's angle), `around`, `above`, `distance` (0.05 m for a close-up), `brightness` (lumen; until set it suits the object's size, about 360 for a small prop and 4000 for a car), `lamp_around`, `lamp_above` (5 to 15 shows bumps and scratches). " +
      "action 'state' says what is in it; 'close' gives the game back. When an answer says the Shadow Box isn't in the game, ask the user, then action 'install' puts it there: a small REDnode package, its files made on this PC in a few seconds, into the game's red4ext\\plugins\\REDnode\\apps\\shadow-box; nothing of the game's is changed, and the game may be running. It also brings an older one EDGEfab installed up to date, and leaves one installed any other way alone. To see it yourself, use REDnode's game_image after 'show'.",
    inputSchema: {
      action: z.enum(["show", "view", "state", "close", "install"]).default("show"),
      prop: z.string().optional().describe("For 'show': a Desk prop, its name (fab_desk lists them) or its folder."),
      look: z.string().optional().describe("For 'show' with prop: one of its looks, such as 'rusty'."),
      mesh: z.string().optional().describe("For 'show': a .mesh's game path."),
      entity: z.string().optional().describe("For 'show': an .ent's game path."),
      record: z.string().optional().describe("For 'show': a TweakDB record."),
      appearance: z.string().optional().describe("For 'show' with mesh, entity or record: its look."),
      beside: z.number().optional().describe("For 'show': metres to the side of what is there, which then stays."),
      compare: z.boolean().optional().describe("For 'show' with prop: its game materials beside it as made."),
      turn: z.number().optional().describe("For 'view': the objects' angle, degrees."),
      around: z.number().optional().describe("For 'view': the camera's angle round the object, degrees."),
      above: z.number().optional().describe("For 'view': the camera's angle over it, -60 to 85."),
      distance: z.number().optional().describe("For 'view': metres from it."),
      brightness: z.number().optional().describe("For 'view': the lamp, lumen; 0 is off."),
      lamp_around: z.number().optional(),
      lamp_above: z.number().optional(),
    },
  },
  async (a) => {
    try {
      const use = <T>(r: { ok: true; result: T } | { ok: false; say: string }): T => {
        if (!r.ok) throw new Error(r.say);
        return r.result;
      };
      const Tool = "EDGEfab MCP";
      if (a.action === "install") {
        const done = await installShadowBox({ game: await gameFolder(), call: (await getBridge()).call, log });
        return text({ ...done, next: gameIsThere() ? "REDnode starts it by itself in a few seconds; the player allows what it asks in the game (F10). Then 'show'." : "Start the game with REDnode and load a save, then 'show'. The first time, the player allows it in the game (F10)." });
      }
      if (a.action === "state") return text(use(await shadowBoxState(Tool)));
      if (a.action === "close") return text(use(await closeShadowBox(Tool)));
      if (a.action === "view") {
        const some = (o: Record<string, number | undefined>) => Object.values(o).some((x) => x !== undefined);
        const view = { around: a.around, above: a.above, distance: a.distance };
        const lamp = { around: a.lamp_around, above: a.lamp_above, brightness: a.brightness };
        if (a.turn !== undefined) use(await callShadowBox(Tool, "turn", { to: a.turn }));
        if (some(view)) use(await callShadowBox(Tool, "look", view));
        if (some(lamp)) use(await callShadowBox(Tool, "light", lamp));
        return text(use(await shadowBoxState(Tool)));
      }
      const given = [a.prop, a.mesh, a.entity, a.record].filter(Boolean).length;
      if (given !== 1) throw new Error("Pass one of prop, mesh, entity and record.");
      // Before packing anything: is there a game, with the box in it, and may EDGEfab use it.
      use(await shadowBoxState(Tool));
      const at = a.beside !== undefined ? { x: a.beside } : undefined;
      const put = a.beside !== undefined ? addToShadowBox : showInShadowBox;
      if (!a.prop) {
        return text(use(await put(Tool, { ...(a.mesh ? { mesh: a.mesh } : a.entity ? { entity: a.entity } : { record: a.record }), ...(a.appearance ? { appearance: a.appearance } : {}), at })));
      }
      const { call, client } = await getBridge();
      const p = await packPreview({ item: deskItem(a.prop), look: a.look, compare: a.compare, call, layerPartFor: (f) => layerPartFrom(edgematCore, client, f.archive), log });
      if (p.asMade) {
        // Side by side, a little apart; the panel names each.
        const apart = p.size.width / 2 + 0.25;
        const state = use(
          await callShadowBox(Tool, "show", [
            { entity: p.entity, title: p.title, size: p.size, at: { x: apart }, key: p.entity },
            { entity: p.asMade.entity, title: p.asMade.title, size: p.size, at: { x: -apart }, key: p.asMade.entity },
          ], { files: [p.archive], title: `${p.title.replace(/, game materials$/, "")}: with game materials, and as made` }),
        );
        return text({ ...state, notes: p.notes });
      }
      const state = use(await put(Tool, { entity: p.entity, title: p.title, size: p.size, at, ...(a.beside === undefined ? { key: p.key } : {}) }, { files: [p.archive] }));
      return text({ ...state, notes: p.notes });
    } catch (e) {
      return failure(e);
    }
  },
);

/** The Library's root, or an error saying how to set one. */
function needRoot(): string {
  const root = libraryRoot();
  if (root) return root;
  const recorded = recordedLibraryRoot();
  throw new Error(
    recorded
      ? `The Library's folder is missing: ${recorded}. A drive may be unplugged; or set another with fab_library's root.`
      : `No EDGE Library is set up yet. Ask the user where to keep it (suggest ${suggestedLibraryRoot()}), then set it with fab_library's root.`,
  );
}

server.registerTool(
  "fab_library",
  {
    annotations: Reads,
    description:
      "The EDGE Library: one folder every EDGE tool shares (in %APPDATA%\\EDGE\\library.json), outside any project, where the modder keeps reusable things in folders of their own. " +
      "EDGEfab's items are props (<name>.prop.asset folders, with their game files built in); other tools' items (mesh, sound, quickhack assets, scenes) and model files (GLB, FBX, .blend) show too. " +
      "Lists one folder: its sub-folders, asset items (kind, name, version) and model files. Also sets things up when the user asks: 'root' sets the Library's folder for every EDGE tool " +
      "(ask the user; suggest Documents\\EDGE Library; never inside the game's folder); 'modder' sets the modder's own folder in Library props' game paths (<modder>\\props\\<name>\\), lowercase, " +
      "such as their modder name: ask the user, it shows in the game's paths.",
    inputSchema: {
      folder: z.string().optional().describe("A folder under the Library, with /; default its top."),
      root: z.string().optional().describe("Set the Library's folder (only when the user says where)."),
      modder: z.string().optional().describe("Set the modder's own folder for game paths (only when the user says)."),
    },
  },
  async ({ folder, root, modder }) => {
    try {
      const set: Record<string, string> = {};
      if (root) set.root = setLibraryRoot(root, { gameDir: await gameFolder() });
      if (modder) set.modder = setModderFolder(modder);
      const r = libraryRoot();
      if (!r) return text({ ...set, library: needRootMessage(), modder: modderFolder() ?? "not set" });
      const here = libraryFolder(r, folder);
      return text({
        ...set,
        root: r,
        modder: modderFolder() ?? "not set: ask the user before the first fab_library_add",
        folder: here.rel || "(top)",
        folders: here.folders.map((f) => f.rel),
        assets: here.assets.map((a) => ({ path: a.rel, kind: a.kind, name: a.title, version: a.version, id: a.id, main: a.main ?? undefined, ours: a.kind === "prop" })),
        modelFiles: here.files.map((f) => f.file),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

function needRootMessage(): string {
  try {
    needRoot();
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

server.registerTool(
  "fab_library_add",
  {
    annotations: OnThisPc,
    description:
      "Add to Library: a prop on EDGEfab's Desk goes into the EDGE Library with its game files built in (mesh, materials, entity with collision; REDbridge, as fab_add), under the modder's own " +
      "game folder <modder>\\props\\<name>\\, so it is the same in every project. The same prop again (it keeps its id) updates the Library's item where it is, one version up; projects that took it see the newer " +
      "version with fab_refresh. folder: the modder's own folder under the Library (ask, or use the last one). useGamePath: put it in folders matching its game path under that folder, made if missing " +
      "(the modder's choice, so the Library browses like the game's files). Its weathered looks (fab_weather) go in as they do with fab_add, each its own appearance and entity, through EDGEmat's layerPart; `looks` says which went in and why a part didn't. " +
      "The prop needs its size known (fab_size). About as long as fab_add from the Desk.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      folder: z.string().optional().describe("A folder under the Library, with /, such as Production/Meshes; default the last one used, else the top. Made if missing. Ignored when updating."),
      useGamePath: z.boolean().optional().describe("Folders matching its game path under the folder; default the last choice."),
      collision: z.enum(["physical", "box", "none"]).default(DefaultCollision),
    },
  },
  async ({ prop, folder, useGamePath, collision }) => {
    try {
      const root = needRoot();
      const modder = modderFolder();
      if (!modder) throw new Error("The modder's own folder for game paths isn't set: ask the user (such as their modder name, lowercase), then fab_library with modder.");
      const settings = readSettings();
      const place = safeFolder(folder ?? settings.libraryFolder ?? "");
      const byPath = useGamePath ?? settings.useGamePath ?? false;
      const { call, client } = await getBridge();
      // Its weathered looks go in too, through EDGEmat's layerPart (edgemat-core 0.4.0 and later).
      const layerPartFor = (p: { archive: string }) => layerPartFrom(edgematCore, client, p.archive);
      const r = await addToLibrary({ item: deskItem(prop), root, folder: place, useGamePath: byPath, modder, call, collision, tool: `EDGEfab ${__VERSION__}`, gameDir: await gameFolder(), layerPartFor, log });
      writeSettings({ libraryFolder: place, useGamePath: byPath });
      return text({ ...r, next: `fab_add with from 'library' and prop '${r.rel}' puts it in a project.` });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_library_edit",
  {
    annotations: OnThisPc,
    description:
      "Edit on the Desk: a prop from the EDGE Library copied back onto EDGEfab's Desk, keeping its id, to change (fab_glow, fab_size, fab_make again from its picture). fab_library_add then updates " +
      "the Library's item, one version up. A Desk prop with the same id is replaced only with replace: true (it may hold changes not yet in the Library).",
    inputSchema: {
      prop: z.string().describe("The Library prop: its path under the Library, its folder, or its id."),
      replace: z.boolean().default(false),
    },
  },
  async ({ prop, replace }) => {
    try {
      const root = needRoot();
      const r = editOnDesk(libraryProp(root, prop), root, { replace, tool: `EDGEfab ${__VERSION__}` });
      return text({ ...r, next: "Change it on the Desk, then fab_library_add to update the Library." });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_refresh",
  {
    annotations: OnThisPc,
    description:
      "Refresh from Library: EDGEfab's props in a WolvenKit project that came from the EDGE Library (its source\\library.json), each 'newer' (the Library has a later version), 'same' or 'missing' " +
      "(not found in the Library). update: true copies the newer versions in, as fab_add from 'library' does. Other tools' items in the note are left alone.",
    inputSchema: {
      project: z.string().describe("The WolvenKit project: its folder, its .cpmodproj, or its source\\archive."),
      update: z.boolean().default(false),
    },
  },
  async ({ project, update }) => {
    try {
      const folders = projectFolders(project);
      if (!folders) throw new Error(`${project} is not a WolvenKit project.`);
      const root = needRoot();
      const lines = refreshList(folders.dir, root);
      const updated = update ? lines.filter((l) => l.state === "newer" && l.prop).map((l) => addFromLibrary(l.prop!, folders, root)) : [];
      return text({
        props: lines.map((l) => ({ path: l.prop?.rel ?? l.entry.path, name: l.prop?.title, state: l.state, inProject: l.entry.version, inLibrary: l.prop?.version })),
        updated: update ? updated.map((u) => ({ entity: u.entity, version: u.version })) : undefined,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_rename",
  {
    annotations: OnThisPc,
    description:
      "Rename: a prop on EDGEfab's Desk gets a new name, and its folder, model, textures and materials take it too (lowercase, no spaces; _2 when taken), so Add to Project names every game file after it. It keeps its id, so the Library still knows it. " +
      "A project it was added to keeps the old name until fab_add again.",
    inputSchema: {
      prop: z.string().describe("The Desk prop: its name (fab_desk lists them) or its folder."),
      name: z.string().describe("The new name, in words, such as Rusty oil drum."),
    },
  },
  async ({ prop, name }) => {
    try {
      return text(await renameItem(deskItem(prop), name, { version: __VERSION__ }));
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "fab_tripo",
  {
    annotations: OutsideService,
    description:
      "Tripo, EDGEfab's 3D model service. action 'status': whether a Tripo key is set and where it comes from (REDcode's Keys, shared by every EDGE tool, or TRIPO_API_KEY; the key itself is never shown), the plan recorded, and the credit balance. " +
      "action 'set_plan' records whether the modder's Tripo plan is 'paid' (the models are theirs to release) or 'free' (Tripo keeps all rights): ask the user, don't guess.",
    inputSchema: { action: z.enum(["status", "set_plan"]).default("status"), plan: z.enum(["paid", "free"]).optional() },
  },
  async ({ action, plan }) => {
    try {
      if (action === "set_plan") {
        if (!plan) throw new Error("Pass plan: 'paid' or 'free', as the user says.");
        return text({ plan: writeSettings({ tripoPlan: plan }).tripoPlan });
      }
      const tripo = await keySource("tripo");
      const openai = await keySource("openai");
      let balance: number | string | undefined;
      if (tripo.set) {
        try {
          balance = (await tripoBalance({ key: await apiKey("tripo") })).balance;
        } catch (e) {
          balance = e instanceof Error ? e.message : String(e);
        }
      }
      return text({
        key: tripo.set ? `set, from ${tripo.from}` : tripo.from,
        plan: readSettings().tripoPlan ?? "not recorded",
        credits: balance,
        perModel: {
          fromPicture: { standard: tripoCredits({ ...DetailLevels.standard.settings, views: {} as never, parts: true }), high: tripoCredits({ ...DetailLevels.high.settings, views: {} as never, parts: true }) },
          fromWords: { standard: tripoCredits({ ...DetailLevels.standard.settings, parts: true }), high: tripoCredits({ ...DetailLevels.high.settings, parts: true }) },
          note: "in parts with the detailed texture, as Tripo charged on 2026-11-09",
        },
        pictures: openai.set ? `OpenAI key set, from ${openai.from}: fab_picture draws four views first` : `no OpenAI key (${openai.from}); fab_make from 'tripo' works without it`,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

// The bridge goes with the server: when the assistant closes the channel, or the process ends.
const stopBridge = () => {
  keysBridge?.close();
  bridge.stop();
};
process.stdin.on("close", () => {
  stopBridge();
  setTimeout(() => process.exit(0), 500);
});
process.on("exit", stopBridge);

server.connect(new StdioServerTransport()).then(
  () => log(`ready; Desk ${deskDir()}`),
  (e) => {
    log(`could not start: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);
