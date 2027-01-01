// Add to Project: a Desk item becomes a placeable prop in a WolvenKit project (plan.md, "The first build").
//
//   source\raw\<mod>\props\<name>\<name>.glb    the prepared model, kept beside the project's other sources
//   source\archive\<mod>\props\<name>\<name>.mesh  imported over a template (REDbridge), its leftovers replaced
//   ...\<name>_00.mi and its textures            the model's own textures as game materials (EDGEmat's core)
//   ...\<name>.ent                               the prop to place: its mesh, and collision (EDGEfab #2)
//   source\raw\<mod>\props\<name>\<name>.edgefab.json  where it came from and its license
//
// Every REDbridge call goes through one call function (docs/tools-together.md, rule 4), so the extension
// passes REDcode's bridge and the MCP server its own.

import { animatorChain, hangsFrom, pieceComponents, type Piece } from "./motion";
import { addWorn, lastWorn, type WornResult } from "./wornItem";
import { hasMotion, planMotion, type MotionPlan } from "./propMotion";
import { isGameItem } from "./gameRecord";
import { addGameProp } from "./gameAdd";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { bridgeOver, materialsFromModel, projectAt, type BridgeCall, type FromModelMaterial, type ModelGlow, type TextureSlot } from "@edgemodders/edgemat-core";
import { deskDir, slug } from "./config";
import { AllSlots, entryLooks, isSwapped, materialSources, modelWithOnly, sameSlots, sameSource, setEntries, texturesIn, withPixels, type EntryLook, type MaterialSource } from "./keep";
import type { AssetRecord } from "./make";
import { readPrepared, type PrepareResult } from "./prepare";
import { ChunkInvisible, glbWithDecals } from "./decal";
import { normalOf } from "./matchBuild";
import { canDrawOn, decalsOn, drawingPicture, drawingsOn, gapsOf, giveFinish, makeDecal, writeDrawingPatch, writeSwapPatch, type Drawing } from "./drawings";
import { encodePng } from "./pixels";
import { onDisk } from "./gamePath";
import { layersOf, putMasksUnder, putNormalUnder } from "./weatherOver";
import { readWeather } from "./weather";
import { applyPartMaterials, colorUnderWear, describeParts, type AppliedPart } from "./partMaterials";
import { readRecord } from "./record";

/**
 * How the prop is solid. "physical": one entPhysicalMeshComponent, its box in the mesh's physics data
 * (EDGEbuilder #2's shape; a baked entity with it is solid). "box": an entMeshComponent and an
 * entColliderComponent with a box, as the game's own props do. "none": it only draws.
 * Unverified in the game which of the first two stops V: F0's collision check (Tests) decides the default.
 */
export type Collision = "physical" | "box" | "none";
export const DefaultCollision: Collision = "physical";

/** The mesh a new prop is imported over: a game barrel with LODs and physics data (F0's import check). */
export const DefaultTemplate = "base\\environment\\decoration\\containers\\barrel\\drum\\barrel_drum_a.mesh";

export interface ProjectFolders {
  /** The project folder (holding the .cpmodproj). */
  dir: string;
  /** Its name, the default mod folder. */
  name: string;
  archive: string;
  raw: string;
}

export interface AddRequest {
  /** The Desk item's folder (<name>.prop.asset). */
  item: string;
  project: ProjectFolders;
  call: BridgeCall;
  /** The prop's file name; default the item's. Lowercase, no spaces. */
  name?: string;
  /** The mod's own folder under source\archive; default the project's name. */
  mod?: string;
  collision?: Collision;
  template?: string;
  /** Flip the normal maps' green: on by default. glTF's normal maps are green up (OpenGL); the game's are green down
   *  (DirectX, the RedModding wiki's "normal maps in Cyberpunk"), and its meshes carry the same tangent frame as the ones
   *  EDGEfab makes (testing.md, "the normal maps' green"), so the green is turned over. false keeps it as glTF has it. */
  flipNormalGreen?: boolean;
  /**
   * Adding it again: "keep-unchanged" (default) keeps the materials made from the same pictures as last time
   * (their .mi and textures stay, only the changed ones are made again); "remake" makes them all again.
   */
  textures?: "keep-unchanged" | "remake";
  /**
   * Adding it again: "keep" (default) carries over the parts given another material since the last add
   * (EDGEmat: a game material, a layered setup); "model" puts every part back on the model's own textures.
   */
  parts?: "keep" | "model";
  /**
   * Weathered looks (FMa): EDGEmat's layerPart, as the caller has it (its extension's API in VS Code, its core in the
   * MCP server). Without it, a prop's looks stay on the Desk and the answer's notes say so.
   */
  layerPart?: LayerPartCall;
  /** false: the parts keep the model's own textures, whatever the Desk chose (GM2's copy as made). Default true. */
  gameMaterials?: boolean;
  /**
   * false: the model's own textures aren't made into game files, so its parts have no material until one is put on
   * them. For a bench that only game materials are built and drawn on (GM6): Tripo's 4096² textures are most of the
   * time an add takes (648 s for the vending machine). Never for a project that is packed. Default true.
   */
  modelTextures?: boolean;
  /** false: a prop V wears goes in as a prop only, not as an item V equips too (wornItem.ts). Default true. */
  worn?: boolean;
  /** A script (redscript) that gives V the worn item once in a save. Default: as last time, else true. */
  giveWorn?: boolean;
  log?: (line: string) => void;
}

/** One weathered part handed to EDGEmat (its LayerPartRequest, as EDGEfab fills it). */
export interface LayerPartAsk {
  /** The mesh's game path in the project. */
  mesh: string;
  /** The part's material entry in the mesh. */
  part: string;
  appearance: string;
  /** Layer 0: a game surface, for a part that wears its own texture. Without it, the part's own game surface. */
  base?: { surface: string; color?: string; newColor?: boolean };
  layers: { surface: string }[];
  /** The .mlmask's game path. */
  mask: string;
  /** A game prop's layered part (FMd): its own setup kept whole, `layers` on top; the mask holds its own masks first
   *  (EDGEmat #25). Never with `base`. */
  keep?: boolean;
}

/** kept: with `keep`, how many of the part's own layers EDGEmat kept (EDGEmat #25), to check the mask lines up. */
export type LayerPartCall = (ask: LayerPartAsk) => Promise<{ notes?: string[]; written?: string[]; kept?: number }>;

/** A weathered look carried into the project. */
export interface AddedLook {
  appearance: string;
  /** Its own entity, to place this look: <name>_<look>.ent. */
  entity: string;
  /** The parts layered, by material. */
  parts: string[];
  /** Its decals (FMb), each a submesh shown in this look only: their ids. */
  decals: string[];
  /** Parts left as they are, and why (no base surface, no EDGEmat). */
  skipped: { part: string; why: string }[];
}

/** A part that keeps a material someone gave it after the last add. */
export interface SwappedPart {
  material: string;
  /** What it wears: the base material's game path. */
  base: string;
}

export interface AddResult {
  /** Game paths. */
  mesh: string;
  entity: string;
  /** The prepared model's copy, in source\raw. */
  raw: string;
  /** The record of where it came from. */
  record: string;
  collision: Collision;
  materials: FromModelMaterial[];
  /** Every file written, relative to the project folder. */
  files: string[];
  /** Whether it replaced an earlier Add to Project of the same name. */
  replaced: boolean;
  /** The materials kept from the last add, unchanged: their .mi game paths. Empty on a first add. */
  kept: string[];
  /** In the materials made again, how many textures were kept, since their own picture is the same. */
  texturesKept: number;
  /** The parts that keep a material given to them since the last add. */
  swapped: SwappedPart[];
  /** The game materials chosen on the Desk (GM1), by part material: what each part's entry takes now. */
  gameMaterials?: Record<string, AppliedPart>;
  /** The weathered looks carried in (FMa), each with its own entity; empty when the prop has none. */
  looks: AddedLook[];
  /** What moves by itself in the game (MOb), in plain words; empty when nothing does. */
  motion?: string[];
  /** What to know about it: what isn't solid, a part that couldn't move and why. In notes too. */
  motionNotes?: string[];
  /** Whether it stops V, all of it or what stands still of it. */
  solid?: boolean;
  /** The item V equips, when the prop is worn (Fit on Body). */
  worn?: WornResult;
  notes: string[];
}

/** One material in the record of an add. */
interface RecordedMaterial {
  name: string;
  mi: string;
  glow?: FromModelMaterial["glow"];
  /** Its textures, game paths. */
  textures?: string[];
  /** What it was made from (core/keep.ts). */
  source?: MaterialSource;
}

export class AddError extends Error {}

// ---- WolvenKit JSON helpers --------------------------------------------------------------------------

type Json = any;
const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const rp = (v: string, flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: flags });
const q0 = () => ({ $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 });
const v4 = (x: number, y: number, z: number) => ({ $type: "Vector4", W: 0, X: x, Y: y, Z: z });
const v3 = (x: number, y: number, z: number) => ({ $type: "Vector3", X: x, Y: y, Z: z });
const fixed0 = () => ({ $type: "FixedPoint", Bits: 0 });
const worldTransform0 = () => ({ $type: "WorldTransform", Orientation: q0(), Position: { $type: "WorldPosition", x: fixed0(), y: fixed0(), z: fixed0() } });
const value = (v: Json) => (v && typeof v === "object" && "$value" in v ? v.$value : v);

/** A box around the mesh: its centre and half sizes, in the game's axes (Z up). */
export interface Box {
  center: [number, number, number];
  half: [number, number, number];
}

export function boxOf(root: Json): Box {
  const b = root.boundingBox;
  if (!b?.Min || !b?.Max) throw new AddError("The imported mesh has no bounding box.");
  const lo = [b.Min.X, b.Min.Y, b.Min.Z], hi = [b.Max.X, b.Max.Y, b.Max.Z];
  const center = lo.map((l, i) => (l + hi[i]) / 2) as [number, number, number];
  // A flat side (a sign, a poster) still needs some thickness to stop V: 2 cm at least.
  const half = lo.map((l, i) => Math.max((hi[i] - l) / 2, 0.01)) as [number, number, number];
  return { center, half };
}

/** The game's preset for a solid prop, as its own props have it ("Device solid visible"). */
const solidFilter = (handle: string) => ({
  HandleId: handle,
  Data: {
    $type: "physicsFilterData",
    customFilterData: null,
    preset: cn("Device solid visible"),
    queryFilter: { $type: "physicsQueryFilter", mask1: "0", mask2: "70107400" },
    simulationFilter: { $type: "physicsSimulationFilter", mask1: "114696", mask2: "21579" },
  },
});

const colliderBox = (box: Box, filterData: Json, material: string) => ({
  $type: "physicsColliderBox",
  filterData,
  halfExtents: v3(...box.half),
  isImported: 0,
  isObstacle: 0,
  isQueryShapeOnly: 0,
  localToBody: { $type: "Transform", orientation: q0(), position: v4(...box.center) },
  material: cn(material),
  materialApperanceOverrides: [],
  tag: cn("None"),
  volumeModifier: 1,
});

// ---- the mesh: the template's leftovers replaced ------------------------------------------------------

/**
 * After an import over a template, the mesh still has the template's materials, appearances and physics.
 * Gives it one local material entry per model material (EDGEmat then points each at its .mi), one
 * appearance "default" naming each submesh's material, and the physics the collision needs (`solid`: a box round
 * what stands still, when some of it moves).
 */
export function fitMesh(json: Json, materials: string[], submeshMaterials: string[], collision: Collision, solid?: Box): { box: Box; notes: string[] } {
  const root = json?.Data?.RootChunk;
  if (root?.$type !== "CMesh") throw new AddError("The imported file is not a mesh.");
  const notes: string[] = [];
  const unknown = submeshMaterials.filter((m) => !materials.includes(m));
  if (unknown.length) throw new AddError(`The mesh's parts use materials the model doesn't have: ${[...new Set(unknown)].join(", ")}.`);

  // A material instance shaped as the template's, with no values yet: EDGEmat's applyMaterial gives it its .mi.
  const sample: Json = root.localMaterialBuffer?.materials?.[0] ?? root.preloadLocalMaterialInstances?.[0]?.Data;
  if (!sample) throw new AddError("The template has no local material to start from: use a template whose materials are its own.");
  const instance = () => ({ ...structuredClone(sample), baseMaterial: rp("engine\\materials\\metal_base.remt"), values: [] });
  root.materialEntries = materials.map((name, index) => ({ $type: "CMeshMaterialEntry", index, isLocalInstance: 1, name: cn(name) }));
  if (root.localMaterialBuffer?.materials) root.localMaterialBuffer.materials = materials.map(instance);
  else root.preloadLocalMaterialInstances = materials.map((_, i) => ({ HandleId: String(9000 + i), Data: instance() }));
  root.externalMaterials = [];
  root.preloadExternalMaterials = [];
  root.localMaterialInstances = [];

  const first = root.appearances?.[0];
  root.appearances = [
    {
      HandleId: first?.HandleId ?? "0",
      Data: { $type: "meshMeshAppearance", chunkMaterials: submeshMaterials.map(cn), name: cn("default"), tags: [] },
    },
  ];

  const box = solid ?? boxOf(root);
  const params: Json[] = root.parameters ?? [];
  const physicsAt = params.findIndex((p) => p?.Data?.$type === "meshMeshParamPhysics");
  if (collision === "physical") {
    const body = params[physicsAt]?.Data?.physicsData?.Data?.bodies?.[0]?.Data;
    const shape = body?.collisionShapes?.[0];
    if (!body || !shape?.Data) throw new AddError("The template has no physics data to put the box in: use the default template, or the box collision.");
    // The template's own shape is a cooked convex hull of the barrel; a box of the new mesh's size replaces it.
    body.collisionShapes = [{ HandleId: shape.HandleId, Data: colliderBox(box, shape.Data.filterData, String(value(shape.Data.material) ?? "None")) }];
    if (body.params) body.params.comOffset = { $type: "Transform", orientation: q0(), position: v4(...box.center) };
    body.name = cn("edgefab box");
  } else if (physicsAt >= 0) {
    params.splice(physicsAt, 1);
  }
  return { box, notes };
}

/** The off entry decal submeshes wear in the looks that don't show them (the game's own name for it). */
export const OffEntry = "off";

/** A mesh's local material instance for an entry, wherever the mesh keeps them. */
function instanceOf(root: Json, entry: string): Json | undefined {
  const e = (root.materialEntries as Json[] | undefined)?.find((x) => value(x.name) === entry);
  if (!e) return undefined;
  return root.localMaterialBuffer?.materials?.[e.index] ?? root.preloadLocalMaterialInstances?.[e.index]?.Data;
}

/**
 * Decals (FMb), after fitMesh: each decal entry wears its game .mi (as the dumpster's do: a local instance over it, no
 * values of its own), "off" wears chunk_invisible.mi, and the default look shows every decal submesh off but `shown`'s
 * (a part's own drawings, GM8).
 */
export function fitDecals(json: Json, decals: Map<string, string>, shown: string[] = []): void {
  const root = json.Data.RootChunk;
  for (const [entry, mi] of [...decals, [OffEntry, ChunkInvisible] as [string, string]]) {
    const inst = instanceOf(root, entry);
    if (!inst) throw new AddError(`The mesh has no entry ${entry} for its decal.`);
    inst.baseMaterial = rp(mi);
    inst.values = [];
    // chunk_invisible.mi hides by its picture's empty alpha, which counts only with the mask on, and the instance's own
    // word wins over the .mi's: at 0 the patch is a white plate in every other look (EDGEweb's run of FMb, 2026-12-29).
    // As the dumpster's: 1 on its "off", 0 on its decals.
    inst.enableMask = entry === OffEntry ? 1 : 0;
  }
  for (const a of (root.appearances ?? []) as Json[]) {
    const chunks = a.Data?.chunkMaterials as Json[] | undefined;
    if (chunks) a.Data.chunkMaterials = chunks.map((c) => (decals.has(String(value(c))) && !shown.includes(String(value(c))) ? cn(OffEntry) : c));
  }
}

/**
 * Shows a look's decals in its appearance: made as a copy of the default when the look has nothing else (no
 * weathered part), then each of its decal submeshes on its own entry. `submeshes` names each submesh's entry as the
 * import made them.
 */
export function showDecals(json: Json, appearance: string, entries: string[], submeshes: string[]): void {
  const root = json.Data.RootChunk;
  const apps = (root.appearances ?? []) as Json[];
  let app = apps.find((a) => value(a.Data?.name) === appearance);
  if (!app) {
    const def = apps.find((a) => value(a.Data?.name) === "default") ?? apps[0];
    if (!def) throw new AddError("The mesh has no appearance to copy for the look.");
    // A handle id unused anywhere in the file.
    const ids = [...JSON.stringify(json).matchAll(/"HandleId":\s*"(\d+)"/g)].map((m) => Number(m[1]));
    app = { HandleId: String(Math.max(0, ...ids) + 1), Data: { ...structuredClone(def.Data), name: cn(appearance) } };
    apps.push(app);
    root.appearances = apps;
  }
  const chunks = (app.Data.chunkMaterials ?? []) as Json[];
  submeshes.forEach((m, i) => {
    if (entries.includes(m)) chunks[i] = cn(m);
  });
  app.Data.chunkMaterials = chunks;
}

// ---- the entity -------------------------------------------------------------------------------------

const meshComponent = (type: string, mesh: string, name: string, id: string, extra: Json, appearance = "default") => ({
  $type: type,
  LODMode: "AlwaysVisible",
  autoHideDistance: 0,
  castLocalShadows: "Always",
  castRayTracedGlobalShadows: "Always",
  castRayTracedLocalShadows: "Default",
  castShadows: "Always",
  chunkMask: "18446744073709551615",
  forceLODLevel: -1,
  forcedLodDistance: "Default",
  id,
  isEnabled: 1,
  isReplicable: 0,
  localTransform: worldTransform0(),
  mesh: rp(mesh),
  meshAppearance: cn(appearance),
  motionBlurScale: 1,
  name: cn(name),
  navigationImpact: { $type: "NavGenNavigationSetting", navmeshImpact: "Ignored" },
  numInstances: 0,
  objectTypeID: "ROT_Static",
  order: 0,
  overrideMeshNavigationImpact: 1,
  parentTransform: null,
  renderSceneLayerMask: "Default",
  renderingPlane: "RPl_Scene",
  version: 0,
  visualScale: v3(1, 1, 1),
  ...extra,
});

/** The prop's .ent, as WolvenKit JSON: its mesh, and its collision. Static (Kinematic): it doesn't fall or get pushed. */
/** The prop's entity; `appearance` is the mesh appearance it shows ("default", or a weathered look's). */
export function entityJson(mesh: string, name: string, collision: Collision, box: Box, appearance = "default"): Json {
  const components: Json[] = [];
  if (collision === "physical") {
    components.push(
      meshComponent(
        "entPhysicalMeshComponent",
        mesh,
        name,
        "1",
        {
          filterData: solidFilter("1"),
          filterDataSource: "Parent",
          simulationType: "Kinematic",
          startInactive: 0,
          useResourceSimulationType: 0,
          visibilityAnimationParam: cn("None"),
        },
        appearance,
      ),
    );
  } else {
    components.push(meshComponent("entMeshComponent", mesh, name, "1", {}, appearance));
    if (collision === "box") {
      components.push({
        $type: "entColliderComponent",
        colliders: [{ HandleId: "2", Data: colliderBox(box, null, "None") }],
        comOffset: { $type: "Transform", orientation: q0(), position: v4(...box.center) },
        dynamicTrafficSetting: { $type: "TrafficGenDynamicTrafficSetting", impact: "Ignored" },
        filterData: solidFilter("3"),
        id: "2",
        inertia: v3(1, 1, 1),
        isEnabled: 1,
        isReplicable: 0,
        localTransform: worldTransform0(),
        mass: 20,
        massOverride: -1,
        name: cn("collider"),
        parentTransform: null,
        simulationType: "Kinematic",
        startInactive: 0,
        useCCD: 0,
        volume: 0,
      });
    }
  }
  return entityOf(components, [mesh]);
}

/**
 * A prop made of several meshes, any of them moving by itself (core/motion.ts). It only draws: no collision.
 * A still root comes first and carries the rest, as in the game's own holograms: the game puts an entity's first
 * component where the entity is and drops its own place, so a moving piece put first had its pivot on the ground
 * (seen in the game, 2026-12-28).
 */
export function movingEntityJson(pieces: Piece[]): Json {
  let ids = 0;
  let handles = 0; // 0 is the entity's own
  const id = () => String(++ids);
  const root = "entPlaceholderComponent"; // named by its type, as the game's are
  const still: Json = { $type: root, id: id(), isReplicable: 0, localTransform: worldTransform0(), name: cn(root), parentTransform: null };
  const use = { root, id, handle: () => String(++handles), mesh: (p: Piece, extra: Json) => meshComponent("entMeshComponent", p.mesh, p.name, id(), extra, p.appearance) };
  return entityOf([still, ...pieces.flatMap((p) => pieceComponents(p, use))], [...new Set(pieces.map((p) => p.mesh))]);
}

/**
 * A prop's entity with what the modder set moving (MOb): the still parts and each moving one are components on the same
 * mesh, each showing its own submeshes by its chunk mask, so the prop stays one mesh with its materials and looks.
 * The game counts a chunk mask over every submesh of the mesh, its levels of detail one after another (read from the
 * Type-66's doors, 2026-12-29). A still root first, then the solid still parts beside the animators with no parent, as
 * the game's own rooftop fan has them. What moves isn't solid.
 */
export function movingPropJson(mesh: string, name: string, collision: Collision, plan: MotionPlan, appearance = "default"): Json {
  let ids = 10, handles = 10; // entityJson's own are below
  const use = { id: () => String(++ids), handle: () => String(++handles) };
  const root = "entPlaceholderComponent";
  const components: Json[] = [{ $type: root, id: use.id(), isReplicable: 0, localTransform: worldTransform0(), name: cn(root), parentTransform: null }];
  const whole = animatorChain(name, plan.whole, { carrier: root, origin: [0, 0, 0] }, use);
  if (plan.still) {
    if (plan.whole.length) {
      components.push(...whole.components, meshComponent("entMeshComponent", mesh, name, use.id(), { chunkMask: plan.still, ...hangsFrom(whole, use) }, appearance));
    } else {
      const still = entityJson(mesh, name, plan.solid ? collision : "none", plan.solid ?? { center: [0, 0, 0], half: [0, 0, 0] }, appearance).Data.RootChunk.components as Json[];
      still[0].chunkMask = plan.still;
      components.push(...still);
    }
  } else components.push(...whole.components);
  for (const part of plan.parts) {
    const chain = animatorChain(part.name, part.motions, whole, use);
    components.push(...chain.components, meshComponent("entMeshComponent", mesh, part.name, use.id(), { chunkMask: part.chunks, ...hangsFrom(chain, use) }, appearance));
  }
  return entityOf(components, [mesh]);
}

/** The prop's entity, moving when it has a motion plan. */
export const propEntityJson = (mesh: string, name: string, collision: Collision, box: Box, appearance = "default", plan?: MotionPlan): Json =>
  plan ? movingPropJson(mesh, name, collision, plan, appearance) : entityJson(mesh, name, collision, box, appearance);

function entityOf(components: Json[], meshes: string[]): Json {
  return {
    Header: { WolvenKitVersion: "10.0.0-beta.1", WKitJsonVersion: "0.0.9", GameVersion: 2500, ExportedDateTime: new Date().toISOString(), DataType: "CR2W" },
    Data: {
      Version: 195,
      BuildVersion: 0,
      RootChunk: {
        $type: "entEntityTemplate",
        appearances: [],
        backendDataOverrides: [],
        bindingOverrides: [],
        compiledEntityLODFlags: 0,
        componentResolveSettings: [],
        components,
        cookingPlatform: "PLATFORM_PC",
        defaultAppearance: cn("None"),
        entity: { HandleId: "0", Data: { $type: "entEntity", customCameraTarget: "ECCTV_All", renderSceneLayerMask: "Default" } },
        includeInstanceBuffer: null,
        includes: [],
        inplaceResources: [],
        localData: null,
        resolvedDependencies: meshes.map((m) => rp(m, "Soft")),
        visualTagsSchema: null,
      },
      EmbeddedFiles: [],
    },
  };
}

// ---- Add to Project ---------------------------------------------------------------------------------

/** A Desk item's record and prepared model. Files are found beside prepared.json, so a moved item still works. */
export function readItem(item: string): { name: string; asset: AssetRecord; prepared: PrepareResult; raw: string } {
  const base = path.basename(item);
  if (!base.endsWith(".prop.asset")) throw new AddError(`${item} is not a Desk item (a <name>.prop.asset folder).`);
  const name = base.slice(0, -".prop.asset".length);
  const raw = path.join(item, "source", "raw", name);
  let asset: AssetRecord;
  try {
    asset = readRecord<AssetRecord>(item);
  } catch {
    throw new AddError(`${name} isn't prepared yet: it has no asset.json.`);
  }
  const prepared = readPrepared(raw);
  if (!prepared) throw new AddError(`${name} isn't prepared yet: it has no prepared.json.`);
  if (!fs.existsSync(prepared.glb)) throw new AddError(`${name}'s prepared model is missing: ${prepared.glb}`);
  return { name, asset, prepared, raw };
}

/** A WolvenKit project's folders, from its folder, its .cpmodproj or its source\archive. */
export function projectFolders(p: string): ProjectFolders | undefined {
  const found = projectAt(p);
  return found ? { dir: found.dir, name: found.name, archive: found.archive, raw: path.join(found.dir, "source", "raw") } : undefined;
}

/** A Desk item by its folder or its name on the Desk. */
export function deskItem(nameOrFolder: string, desk = deskDir()): string {
  if (fs.existsSync(path.join(nameOrFolder, "asset.json"))) return nameOrFolder;
  const folder = path.join(desk, nameOrFolder.endsWith(".prop.asset") ? nameOrFolder : `${nameOrFolder}.prop.asset`);
  if (!fs.existsSync(folder)) throw new AddError(`Nothing called ${nameOrFolder} on the Desk.`);
  return folder;
}

export const toGame = (...parts: string[]) => parts.join("\\");
export { onDisk };

/** A Desk prop into a project; one V wears (Fit on Body) as an item V equips too (wornItem.ts). */
export async function addToProject(req: AddRequest): Promise<AddResult> {
  if (req.worn === false) return addProp(req);
  const itemName = path.basename(req.item).replace(/\.prop\.asset$/, ""), name = slug(req.name ?? itemName, "prop");
  const before = lastWorn(onDisk(req.project.raw, toGame(slug(req.mod ?? req.project.name, "mod"), "props", name, `${name}.edgefab.json`)));
  const added = await addProp(req), worn = await addWorn(req, added, before);
  return worn ? { ...added, worn, files: [...new Set([...added.files, ...worn.files.map((f) => path.join(...f.split("/"))), ...worn.shared])], notes: [...added.notes, ...worn.notes] } : added;
}

async function addProp(req: AddRequest): Promise<AddResult> {
  const log = req.log ?? (() => undefined);
  const collision = req.collision ?? DefaultCollision;
  // A game prop (FMd) goes in as a copy of the game's mesh with its looks as new appearances.
  if (isGameItem(path.join(req.item, "source", "raw", path.basename(req.item).replace(/\.prop\.asset$/, "")))) return addGameProp(req);
  const { name: itemName, asset, prepared, raw: itemRaw } = readItem(req.item);
  const name = slug(req.name ?? itemName, "prop");
  const mod = slug(req.mod ?? req.project.name, "mod");
  const folder = toGame(mod, "props", name);
  const mesh = toGame(folder, `${name}.mesh`);
  const entity = toGame(folder, `${name}.ent`);
  const notes: string[] = [];
  const written = new Set<string>();
  const rel = (f: string) => path.relative(req.project.dir, f);
  const replaced = fs.existsSync(onDisk(req.project.archive, mesh));
  const record = onDisk(req.project.raw, toGame(folder, `${name}.edgefab.json`));

  // Adding again: what stays. A material made from the same pictures keeps its files; a part given another
  // material since keeps it (core/keep.ts). The old mesh is read before it goes.
  const flip = req.flipNormalGreen ?? true;
  const { sources, files: sourceFiles, stems, numbered } = materialSources(prepared, { flipNormalGreen: flip });
  const before = new Map<string, RecordedMaterial>();
  const keptNames: string[] = [];
  /** In a material made again: the slots whose picture didn't change, and the textures there now. */
  const keptSlots: Record<string, TextureSlot[]> = {};
  const keptTextures = new Set<string>();
  const carried = new Map<string, EntryLook>();
  let beforeFiles: string[] = [];
  // The game materials the last add put on from the Desk (GM1): not a change made in the project, so not kept as one.
  let lastGame: Record<string, AppliedPart> = {};
  if (replaced && fs.existsSync(record)) {
    try {
      const last = JSON.parse(fs.readFileSync(record, "utf8")) as { files?: string[]; materials?: RecordedMaterial[]; gameMaterials?: Record<string, AppliedPart> };
      beforeFiles = last.files ?? [];
      for (const m of last.materials ?? []) before.set(m.name, m);
      lastGame = last.gameMaterials ?? {};
    } catch {
      notes.push("Couldn't read the last Add's record, so its old files stay in the project.");
    }
    const onDiskAll = (m: RecordedMaterial) => [m.mi, ...(m.textures ?? [])].every((f) => fs.existsSync(onDisk(req.project.archive, f)));
    if ((req.textures ?? "keep-unchanged") === "keep-unchanged") {
      for (const name of prepared.materials) {
        const was = before.get(name);
        // Under another file name than EDGEmat gives it now (a part came or went): made again.
        if (!was?.textures || path.win32.basename(was.mi).toLowerCase() !== `${stems[name]}.mi`) continue;
        if (onDiskAll(was) && sameSource(sources[name], was.source, sourceFiles[name])) keptNames.push(name);
        else {
          const slots = sameSlots(sources[name], was.source, sourceFiles[name]);
          if (slots.length) keptSlots[name] = slots;
          for (const t of texturesIn(was.textures, stems[name], slots)) keptTextures.add(t);
        }
      }
    }
    if ((req.parts ?? "keep") === "keep" && before.size) {
      try {
        const old = (await req.call("cr2w.fileToJson", { file: onDisk(req.project.archive, mesh) })) as { json: string | null };
        const looks = old?.json ? entryLooks(JSON.parse(old.json)) : new Map<string, EntryLook>();
        for (const name of prepared.materials) {
          const look = looks.get(name), was = before.get(name);
          const fromDesk = lastGame[name] && look?.base?.toLowerCase() === lastGame[name].mi.toLowerCase();
          if (look && was && isSwapped(look, was.mi) && !fromDesk) carried.set(name, look);
        }
      } catch {
        notes.push("Couldn't read the mesh from the last add, so any part given another material is back on the model's textures.");
      }
    }
    // What the last Add wrote goes, and only that, so old textures aren't packed into the mod. Kept materials stay.
    const stays = new Set([...keptNames.flatMap((name) => [before.get(name)!.mi, ...(before.get(name)!.textures ?? [])]), ...keptTextures].map((f) => path.resolve(onDisk(req.project.archive, f)).toLowerCase()));
    for (const f of beforeFiles) {
      const file = path.resolve(onDisk(req.project.dir, f));
      if (file.startsWith(path.resolve(req.project.dir) + path.sep) && !stays.has(file.toLowerCase())) fs.rmSync(file, { force: true });
    }
  }

  // The looks' decals (FMb): each patch a submesh of its own, its entry named <name>_<look>_<id>.
  const weathering = readWeather(itemRaw);
  const decalEntries = new Map<string, string>();
  const patches: { file: string; material: string }[] = [];
  /** The part each patch lies on, so it moves with it. */
  const patchOn = new Map<string, string>();
  for (const look of weathering.looks) {
    const suffix = look.appearance.slice(itemName.length + 1);
    for (const d of look.decals ?? []) {
      const file = path.join(itemRaw, "weathering", suffix, d.patch);
      if (!fs.existsSync(file)) {
        notes.push(`The look ${suffix}: the decal ${d.title}'s patch is missing, so it's left out.`);
        continue;
      }
      const entry = `${name}_${suffix}_${d.id}`;
      decalEntries.set(entry, d.mi);
      patchOn.set(entry, d.part);
      patches.push({ file, material: entry });
    }
  }

  // The parts' own drawings (GM8b): a patch over each matched part that had graffiti or labels painted on it, shown in
  // every look. Its material comes with the game materials below.
  const drawingDir = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-drawings-"));
  const drawings: { entry: string; mi: string; of: Drawing }[] = [];
  // Those swapped for one of the game's own (decalSwap.ts): a mesh decal worn as it is, a world decal made into one.
  const swaps: { entry: string; material: string; title: string; world?: string }[] = [];
  if (req.gameMaterials !== false && canDrawOn()) {
    for (const of of drawingsOn(itemRaw)) {
      const part = of.material.startsWith(`${itemName}_`) ? of.material.slice(itemName.length + 1) : of.material;
      const entry = `${name}_${part}_drawing`, file = path.join(drawingDir, `${entry}.glb`);
      if (!(await writeDrawingPatch(itemRaw, prepared.glb, of, file))) continue;
      drawings.push({ entry, mi: toGame(folder, `${entry}.mi`), of });
      decalEntries.set(entry, toGame(folder, `${entry}.mi`));
      patchOn.set(entry, of.material);
      patches.push({ file, material: entry });
    }
    for (const [i, { material, swap }] of decalsOn(itemRaw).entries()) {
      const part = material.startsWith(`${itemName}_`) ? material.slice(itemName.length + 1) : material;
      const entry = `${name}_${part}_decal_${i + 1}`, file = path.join(drawingDir, `${entry}.glb`);
      if (!(await writeSwapPatch(itemRaw, prepared.glb, material, swap, file))) {
        notes.push(`${swap.decal.title} found no surface in its drawing's place, so it's left out.`);
        continue;
      }
      swaps.push({ entry, material, title: swap.decal.title, ...(swap.decal.world ? { world: swap.decal.mi } : {}) });
      decalEntries.set(entry, swap.decal.world ? toGame(folder, `${entry}.mi`) : swap.decal.mi);
      patchOn.set(entry, material);
      patches.push({ file, material: entry });
    }
  }

  // 1. The prepared model, at the mesh's path in source\raw, where WolvenKit's import looks for it; with the decals'
  //    patches added when the looks have any.
  const rawGlb = onDisk(req.project.raw, toGame(folder, `${name}.glb`));
  fs.mkdirSync(path.dirname(rawGlb), { recursive: true });
  let patched: string[] = [];
  try {
    if (patches.length) patched = await glbWithDecals(prepared.glb, rawGlb, patches);
    else fs.copyFileSync(prepared.glb, rawGlb);
  } finally {
    fs.rmSync(drawingDir, { recursive: true, force: true });
  }
  written.add(rel(rawGlb));

  // 2. The mesh, imported over the template (REDbridge 0.9.0). Over an earlier Add, the template again, so
  //    its physics data is there to fill.
  const meshFile = onDisk(req.project.archive, mesh);
  fs.rmSync(meshFile, { force: true });
  log(`Importing the mesh over ${path.win32.basename(req.template ?? DefaultTemplate)}`);
  const imported = (await req.call("project.import", { file: rawGlb, rawDir: req.project.raw, archiveDir: req.project.archive, keep: false, template: req.template ?? DefaultTemplate })) as {
    ok: boolean;
    written?: string[];
    mesh?: { submeshes?: number; glbMaterials?: string[] };
  };
  if (!imported?.ok || !fs.existsSync(meshFile)) throw new AddError("REDbridge did not import the mesh. Run the import in REDcode to see its message.");
  written.add(rel(meshFile));

  // 3. The template's leftovers replaced: materials, appearances, physics.
  const read = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
  if (!read?.json) throw new AddError("REDbridge could not read the imported mesh.");
  const json = JSON.parse(read.json);
  const submeshMaterials = [...[...prepared.submeshes].map((s) => s.material), ...patched];
  const glbMaterials = imported.mesh?.glbMaterials;
  const submeshes = glbMaterials?.length === submeshMaterials.length ? glbMaterials : submeshMaterials;
  const entries = decalEntries.size ? [...prepared.materials, ...decalEntries.keys(), OffEntry] : prepared.materials;
  // What moves by itself (MOb): which submeshes, about which points, and the box round what stands still.
  const motionNotes: string[] = [];
  const plan = hasMotion(itemRaw)
    ? await planMotion({ raw: itemRaw, glb: prepared.glb, height: prepared.size.height, name, chunks: submeshes.map((m) => patchOn.get(m) ?? m), partName: (m) => prepared.parts?.find((p) => p.material === m)?.name ?? m, notes: motionNotes })
    : undefined;
  const fitted = fitMesh(json, entries, submeshes, collision, plan?.solid);
  if (decalEntries.size) fitDecals(json, decalEntries, [...drawings, ...swaps].map((d) => d.entry));
  notes.push(...fitted.notes);
  await req.call("cr2w.fromJson", { outFile: meshFile, json: JSON.stringify(json) });

  // 4. Materials from the model's own textures (EDGEmat's core): view.glb has the textures and factors.
  //    Only the ones not kept are made; with every material kept, EDGEmat isn't asked at all.
  const toMake = req.modelTextures === false ? [] : prepared.materials.filter((m) => !keptNames.includes(m));
  const made = { from: asset.madeFrom, license: asset.license, id: asset.id, by: "EDGEfab" };
  let result: FromModelMaterial[] = [];
  let texturesKept = 0;
  if (toMake.length) {
    log(keptNames.length ? `Making ${toMake.length} of ${prepared.materials.length} materials (the others are unchanged)` : "Making the materials");
    // Names cut to the same letters are numbered by their place, so EDGEmat gets every part, the unchanged ones to keep.
    const give = numbered ? prepared.materials : toMake;
    const keep = { ...keptSlots, ...(numbered ? Object.fromEntries(keptNames.map((n) => [n, AllSlots])) : {}) };
    const glow: ModelGlow[] = prepared.glow.filter((g) => give.includes(g.material)).map((g) => ({ material: g.material, color: g.color, strength: g.strength, texture: g.texture }));
    const byMaterial = new Map<string, { baseColor?: string; orm?: string; normal?: string }>();
    for (const t of prepared.textures) {
      const m = byMaterial.get(t.material) ?? {};
      if (t.slot === "baseColor") m.baseColor = t.file;
      if (t.slot === "metallicRoughness") m.orm = t.file;
      if (t.slot === "normal") m.normal = t.file;
      byMaterial.set(t.material, m);
    }
    const useView = !!prepared.view && fs.existsSync(prepared.view);
    // Some kept: EDGEmat gets the model with only the materials to make.
    const temp = useView && give.length < prepared.materials.length ? fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-add-")) : undefined;
    try {
      const model = !useView ? undefined : temp ? await modelWithOnly(prepared.view!, toMake, temp) : prepared.view;
      const materials = await materialsFromModel(bridgeOver(req.call), {
        project: { archive: req.project.archive, raw: req.project.raw },
        model,
        materials: useView ? undefined : give.map((m) => ({ name: m, ...byMaterial.get(m) })),
        mesh,
        folder,
        glow: glow.length ? glow : undefined,
        made,
        flipNormalGreen: flip,
        ...(Object.keys(keep).length ? { keep } : {}),
        log,
      });
      const mine = materials.materials.filter((m) => toMake.includes(m.name));
      texturesKept = new Set(mine.flatMap((m) => m.kept)).size;
      for (const f of [...materials.files, ...mine.flatMap((m) => m.textures)]) written.add(rel(onDisk(req.project.archive, f)));
      const missing = materials.materials.filter((m) => toMake.includes(m.name) && !m.applied).map((m) => m.name);
      if (missing.length) throw new AddError(`The mesh didn't take the material${missing.length > 1 ? "s" : ""} ${missing.join(", ")}.`);
      for (const m of materials.materials) for (const a of m.approximated) notes.push(`${m.name}: ${a}`);
      // It names the decals too, whose materials come from elsewhere, and the materials kept.
      const ours = new Set([...decalEntries.keys(), OffEntry, ...keptNames]);
      notes.push(...materials.notes.filter((n) => { const names = /^the mesh's (.+) kept (?:its|their) material/.exec(n)?.[1].split(", "); return !names?.every((x) => ours.has(x)); }));
      result = materials.materials.filter((m) => toMake.includes(m.name));
    } finally {
      if (temp) fs.rmSync(temp, { recursive: true, force: true });
    }
  }

  // 4b. The kept materials go back on their entries, and the parts given another material keep it.
  const kept = keptNames.map((name) => before.get(name)!);
  for (const m of kept) {
    for (const f of [m.mi, ...(m.textures ?? [])]) written.add(rel(onDisk(req.project.archive, f)));
    result.push({ name: m.name, mi: m.mi, textures: m.textures ?? [], written: [], kept: m.textures ?? [], applied: true, glow: m.glow, approximated: [] });
  }
  result.sort((a, b) => prepared.materials.indexOf(a.name) - prepared.materials.indexOf(b.name));
  const swapped: SwappedPart[] = [];
  if (kept.length || carried.size) {
    const now = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
    if (!now?.json) throw new AddError("REDbridge could not read the mesh to put its kept materials back.");
    const meshJson = JSON.parse(now.json);
    const missed = setEntries(meshJson, new Map(kept.filter((m) => !carried.has(m.name)).map((m) => [m.name, m.mi])), carried);
    if (missed.length) throw new AddError(`The mesh didn't take the kept material${missed.length > 1 ? "s" : ""} ${missed.join(", ")}.`);
    await req.call("cr2w.fromJson", { outFile: meshFile, json: JSON.stringify(meshJson) });
    for (const [material, look] of carried) swapped.push({ material, base: look.base! });
  }
  // 4c. The game materials chosen on the Desk (GM1), over the model's textures; over a material given in the project too.
  const partName = (m: string) => prepared.parts?.find((p) => p.material === m)?.name ?? (m.startsWith(`${itemName}_`) ? m.slice(itemName.length + 1) : m);
  const normals = Object.fromEntries(result.map((m) => [m.name, normalOf(m.textures)]));
  const game = req.gameMaterials === false ? { applied: {}, notes: [] as string[] } : await applyPartMaterials({ raw: itemRaw, archive: req.project.archive, mesh, materials: prepared.materials, partName, call: req.call, log, normals });
  for (const a of Object.values(game.applied)) for (const f of a.files) written.add(rel(onDisk(req.project.archive, f)));
  for (const m of Object.keys(game.applied)) {
    const at = swapped.findIndex((x) => x.material === m);
    if (at >= 0) {
      swapped.splice(at, 1);
      notes.push(`${partName(m)}: the game material chosen on the Desk replaces the one given in the project.`);
    }
  }
  notes.push(...game.notes);
  for (const d of drawings) {
    log(`Making the drawing on ${partName(d.of.material)}`);
    const picture = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-drawing-")), "drawing.png");
    try {
      const fill = await gapsOf(prepared.glb, d.of.material);
      fs.writeFileSync(picture, encodePng(drawingPicture(itemRaw, d.of, undefined, fill)));
      const r = await makeDecal(bridgeOver(req.call), req.project.archive, { from: { picture }, folder, name: d.entry });
      const shine = await giveFinish(itemRaw, d.of.material, req.project.archive, r.written.find((f) => /\.mi$/i.test(f)), req.call, fill);
      for (const f of [...r.written, ...shine]) written.add(rel(onDisk(req.project.archive, f)));
    } finally {
      fs.rmSync(path.dirname(picture), { recursive: true, force: true });
    }
  }
  if (drawings.length) notes.push(`What was drawn on ${drawings.map((d) => partName(d.of.material)).join(", ")} goes on as ${drawings.length > 1 ? "decals" : "a decal"}.`);
  for (const s of swaps) {
    if (!s.world) continue;
    log(`Making the decal ${s.title} for ${partName(s.material)}`);
    const r = await makeDecal(bridgeOver(req.call), req.project.archive, { from: { mi: s.world }, folder, name: s.entry });
    for (const f of r.written) written.add(rel(onDisk(req.project.archive, f)));
  }
  if (swaps.length) notes.push(`${swaps.map((s) => `${s.title} (on ${partName(s.material)})`).join(", ")}: the game's own decal${swaps.length > 1 ? "s" : ""} in place of what was drawn there.`);
  const gameParts = Object.keys(game.applied).map(partName);
  if (gameParts.length) notes.push(`${gameParts.join(", ")} ${gameParts.length > 1 ? "wear the game materials" : "wears the game material"} chosen on the Desk.`);

  if (kept.length) notes.push(kept.length === prepared.materials.length ? `All ${kept.length} materials are unchanged: kept, not made again.` : `${kept.length} of ${prepared.materials.length} materials are unchanged: kept, not made again.`);
  if (texturesKept) notes.push(`${texturesKept} texture${texturesKept > 1 ? "s" : ""} of the ${toMake.length > 1 ? "materials" : "material"} made again ${texturesKept > 1 ? "are" : "is"} unchanged: kept, not made again.`);
  if (swapped.length) notes.push(`${swapped.map((x) => x.material).join(", ")} ${swapped.length > 1 ? "keep the materials" : "keeps the material"} given since the last add.`);

  // 5. The entity: the prop to place.
  const entityFile = onDisk(req.project.archive, entity);
  await req.call("cr2w.fromJson", { outFile: entityFile, json: JSON.stringify(propEntityJson(mesh, name, collision, fitted.box, "default", plan)) });
  written.add(rel(entityFile));
  if (collision === "none") notes.push("It has no collision: V walks through it.");
  if (plan && collision !== "none") motionNotes.push(plan.solid ? "What moves isn't solid: V walks through it. The rest is." : "It moves, so it isn't solid: V walks through it.");
  notes.push(...(plan?.words ?? []).map((w) => `In the game ${w}.`), ...motionNotes);

  // 5b. Weathered looks (FMa): each part's masks into an .mlmask (REDbridge), its layers through EDGEmat's layerPart as
  // a new appearance, and an entity per look to place it. The prop's own look stays as it is.
  const looks: AddedLook[] = [];
  let painted: Map<string, string> | undefined;
  for (const look of weathering.looks) {
    const suffix = look.appearance.slice(itemName.length + 1);
    const appearance = `${name}_${suffix}`;
    const added: AddedLook = { appearance, entity: toGame(folder, `${name}_${suffix}.ent`), parts: [], decals: [], skipped: [] };
    looks.push(added);
    for (const [material, part] of Object.entries(look.parts)) {
      if (!req.layerPart) {
        added.skipped.push({ part: material, why: "EDGEmat's layered materials aren't here (EDGEmat 0.4 or later)" });
        continue;
      }
      // This part's mask files, taken out again if the part is skipped, so a part left as it is leaves nothing behind.
      const partFiles: string[] = [];
      const toRaw = onDisk(req.project.raw, toGame(folder, "weathering", suffix));
      try {
        // The masks, from the item to the project's source\raw, then imported as the .mlmask beside them.
        const from = path.join(itemRaw, "weathering", suffix);
        fs.mkdirSync(path.join(toRaw, `${material}_layers`), { recursive: true });
        for (const f of fs.readdirSync(path.join(from, `${material}_layers`))) fs.copyFileSync(path.join(from, `${material}_layers`, f), path.join(toRaw, `${material}_layers`, f));
        const list = path.join(toRaw, `${material}.masklist`);
        fs.copyFileSync(path.join(from, `${material}.masklist`), list);
        // A part that wears a game material from the Desk keeps it under the weathering, unless a base was picked.
        const worn = part.base ? undefined : game.applied[material];
        const wears = worn && (await layersOf(req.call, req.project.archive, worn.mi));
        if (wears && !wears.setup) throw new Error("its game material isn't made of layers, so nothing can go on top of it: pick a base surface for it in Weather a Part");
        const under = wears && (await putMasksUnder({ call: req.call, archive: req.project.archive, list, material, setup: wears }));
        partFiles.push(list, ...fs.readdirSync(path.join(toRaw, `${material}_layers`)).map((f) => path.join(toRaw, `${material}_layers`, f)));
        for (const f of partFiles) written.add(rel(f));
        await req.call("project.import", { file: list, rawDir: req.project.raw, archiveDir: req.project.archive });
        const mask = toGame(folder, "weathering", suffix, `${material}.mlmask`);
        partFiles.push(onDisk(req.project.archive, mask));
        if (!fs.existsSync(onDisk(req.project.archive, mask))) throw new Error("REDbridge didn't make its .mlmask");
        written.add(rel(onDisk(req.project.archive, mask)));
        let base: LayerPartAsk["base"] = part.base ? { surface: part.base } : undefined;
        if (part.base) {
          painted ??= new Map((await describeParts(req.item)).map((p) => [p.material, p.color]));
          const own = painted.get(material);
          const c = own ? await colorUnderWear({ surface: part.base, painted: own, call: req.call, log }) : undefined;
          if (c?.color) {
            base = { surface: part.base, color: c.color, ...(c.newColor ? { newColor: true } : {}) };
            if (c.plain) notes.push(`${appearance}: under its weathering ${partName(material)} keeps its own color, ${c.plain}.`);
          }
        }
        const r = await req.layerPart({ mesh, part: material, appearance, ...(under ? { keep: true } : base ? { base } : {}), layers: part.layers.map((l) => ({ surface: l.surface })), mask });
        if (under && r.kept !== under.own) throw new Error(r.kept === undefined ? "this EDGEmat can't keep the layers of its game material yet (EDGEmat 0.4 can)" : `EDGEmat kept ${r.kept} layers of its game material, and its masks are ${under.own}`);
        for (const f of r.written ?? []) written.add(rel(path.isAbsolute(f) ? f : onDisk(req.project.archive, f)));
        // Its seams, bolts and vents: the part's own normal map, which the layers alone have none of.
        const normal = wears?.normal ?? (part.base ? normals[material] : undefined);
        const mi = (r.written ?? []).find((f) => /\.mi$/i.test(f));
        if (normal && mi) await putNormalUnder(req.call, req.project.archive, mi, normal);
        // What EDGEmat says of the masks to pass is for its callers.
        for (const n of r.notes ?? []) if (!under || !/^Layers 0 to/.test(n)) notes.push(`${appearance}: ${n}`);
        added.parts.push(material);
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        for (const f of partFiles) {
          fs.rmSync(f, { force: true });
          written.delete(rel(f));
        }
        fs.rmSync(path.join(toRaw, `${material}_layers`), { recursive: true, force: true });
        // A part on its own painted texture has no game surface to weather over: the modder picks one first.
        added.skipped.push({ part: material, why: /not a game surface/i.test(why) ? "it wears its own texture, not a game surface: pick a base surface for it (Weather a Part asks, or EDGEmat's Use a Game Surface)" : why });
      }
    }
    // Its decals, shown in its appearance (made here when no part was weathered).
    const own = (look.decals ?? []).map((d) => ({ d, entry: `${name}_${suffix}_${d.id}` })).filter((x) => decalEntries.has(x.entry));
    if (own.length) {
      const now = (await req.call("cr2w.fileToJson", { file: meshFile })) as { json: string | null };
      if (!now?.json) throw new AddError("REDbridge could not read the mesh to show the look's decals.");
      const meshJson = JSON.parse(now.json);
      showDecals(meshJson, appearance, own.map((x) => x.entry), submeshes);
      await req.call("cr2w.fromJson", { outFile: meshFile, json: JSON.stringify(meshJson) });
      added.decals = own.map((x) => x.d.id);
    }
    if (added.parts.length || added.decals.length) {
      const lookEntity = onDisk(req.project.archive, added.entity);
      await req.call("cr2w.fromJson", { outFile: lookEntity, json: JSON.stringify(propEntityJson(mesh, name, collision, fitted.box, appearance, plan)) });
      written.add(rel(lookEntity));
      const what = [
        ...(added.parts.length ? [`${added.parts.length} part${added.parts.length === 1 ? "" : "s"} weathered`] : []),
        ...(added.decals.length ? [`${added.decals.length} decal${added.decals.length === 1 ? "" : "s"}`] : []),
      ].join(", ");
      notes.push(`The look ${suffix} is ${added.entity}: place it as the prop in that look (${what}).`);
    }
    for (const s of added.skipped) notes.push(`The look ${suffix}: ${s.part} stays unweathered, since ${s.why}.`);
  }

  // 6. Where it came from and its license, beside the model in source\raw.
  written.add(rel(record));
  const out = {
    name,
    asset: { id: asset.id, name: asset.name, from: asset.from, madeFrom: asset.madeFrom, license: asset.license },
    mesh,
    entity,
    collision,
    template: req.template ?? DefaultTemplate,
    // Each material's textures and what it was made from, so the next add keeps the unchanged ones.
    materials: result.map((m): RecordedMaterial => ({ name: m.name, mi: m.mi, glow: m.glow, textures: m.textures, source: withPixels(sources[m.name], sourceFiles[m.name]) })),
    swapped,
    gameMaterials: game.applied,
    looks: looks.filter((l) => l.parts.length || l.decals.length).map((l) => ({ appearance: l.appearance, entity: l.entity, parts: l.parts, decals: l.decals })),
    ...(plan ? { motion: plan.words } : {}),
    ...(motionNotes.length ? { motionNotes } : {}),
    added: new Date().toISOString(),
    files: [...written],
  };
  fs.writeFileSync(record, JSON.stringify(out, null, 2));
  if (asset.license?.source === "tripo" && asset.license.plan === "free") notes.push("Made on Tripo's free plan: the model is Tripo's, so it can't go in a released mod.");

  return { mesh, entity, raw: rawGlb, record, collision, materials: result, files: [...written], replaced, kept: kept.map((m) => m.mi), texturesKept, swapped, gameMaterials: game.applied, looks, motion: plan?.words ?? [], motionNotes, solid: collision !== "none" && (!plan || !!plan.solid), notes };
}
