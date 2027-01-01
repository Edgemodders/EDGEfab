// The Shadow Box's own game files (docs/plan.md, "The Shadow Box"), made from nothing of the game's but a template
// mesh to import over, read through REDbridge when this runs:
//
//   edge\shadowbox\room.mesh   a black shell, 32 x 32 m and 12 m tall inside, its origin at the middle of its floor:
//                              walls inside and out, so the sun's shadows see it from outside
//   edge\shadowbox\room.ent    the shell, with a solid floor (a car falls without one), and a dark reflection probe:
//                              without one, paint and glass mirror the sky over the city, white at noon
//   edge\shadowbox\lamp.ent    one spot lamp, shining along its +Y, with shadows
//
// and packs them as edge_shadowbox.archive into a copy of the app's folder, which mounts it itself the first time the
// box opens: the whole mod is that one folder. Laid out as the game's folders, for EDGEdeck. Nothing made here is
// committed.
// Usage (after npm run build in extensions/edgefab): node tools/make-assets.mjs <out folder>
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, "../../../extensions/edgefab");
const require = createRequire(path.join(ext, "package.json"));
const core = require(path.join(ext, "dist/core.js"));
const { Document, NodeIO } = require("@gltf-transform/core");

const out = path.resolve(process.argv[2] ?? path.join(here, "../dist"));
const Mark = ".edge-shadow-box-assets";
// Only a folder this script made is ever cleared: its own dist, or one carrying its mark.
if (process.argv[2] && fs.existsSync(out) && !fs.existsSync(path.join(out, Mark))) {
  console.error(`${out} is there already and this script didn't make it: name a folder that doesn't exist yet.`);
  process.exit(1);
}
const archive = path.join(out, "source", "archive");
const raw = path.join(out, "source", "raw");
const Folder = "edge\\shadowbox";
const inArchive = (gp) => path.join(archive, ...gp.split("\\"));
const inRaw = (gp) => path.join(raw, ...gp.split("\\"));

// As Room in app/box.mjs has them.
const Half = 16; // metres from the middle to a wall
const Tall = 12;
const Thick = 0.3;

const rp = (v) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: "Default" });
const cn = (v) => ({ $type: "CName", $storage: "string", $value: v });

/** One box's six sides, facing in or out, in glTF's axes (Y up). */
function boxSides(lo, hi, inward, into) {
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [0, 1]) {
      const u = (axis + 1) % 3, w = (axis + 2) % 3;
      const n = [0, 0, 0];
      n[axis] = (side ? 1 : -1) * (inward ? -1 : 1);
      const corner = (a, b) => {
        const p = [0, 0, 0];
        p[axis] = side ? hi[axis] : lo[axis];
        p[u] = a ? hi[u] : lo[u];
        p[w] = b ? hi[w] : lo[w];
        return p;
      };
      const at = into.positions.length / 3;
      const t = [0, 0, 0];
      t[u] = 1;
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        into.positions.push(...corner(a, b));
        into.normals.push(...n);
        into.tangents.push(...t, 1);
        into.uvs.push(a, b);
      }
      // u x w points along +axis: counterclockwise as seen from that side.
      const facesPlus = n[axis] > 0;
      into.indices.push(...(facesPlus ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => at + i));
    }
  }
}

async function roomGlb(file) {
  const g = { positions: [], normals: [], tangents: [], uvs: [], indices: [] };
  boxSides([-Half, 0, -Half], [Half, Tall, Half], true, g);
  boxSides([-Half - Thick, -Thick, -Half - Thick], [Half + Thick, Tall + Thick, Half + Thick], false, g);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(g.positions)))
    .setAttribute("NORMAL", acc("VEC3", new Float32Array(g.normals)))
    .setAttribute("TANGENT", acc("VEC4", new Float32Array(g.tangents)))
    .setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(g.uvs)))
    .setIndices(acc("SCALAR", new Uint16Array(g.indices)))
    .setMaterial(doc.createMaterial("black"));
  const name = "submesh_00_LOD_1";
  doc.createScene("room").addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await new NodeIO().write(file, doc);
}

/**
 * What shiny things in the room mirror: nothing. The shell stops the sun, not the sky's reflection, so at noon a car's
 * roof and glass glowed white with the lamp off (EDGEweb, 2026-12-31). The game's rooms have reflection probes for this,
 * most in full shadow with the sky's colour hidden; this is one as a component, over one of the game's own pictures that
 * is black (the space shuttle's), named by its path. No game entity has one: unproven until seen in the game.
 */
const DarkProbe = "base\\worlds\\03_night_city\\sectors\\se2\\loc_q203_space_shuttle\\loc_q203_space_s_1a84f09c.envprobe";
const AllChannels = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `LC_Channel${n}`).concat("LC_ChannelWorld").join(", ");
const bits = (metres) => ({ $type: "FixedPoint", Bits: Math.round(metres * 131072) });
const probeComponent = () => ({
  $type: "entEnvProbeComponent",
  name: cn("dark"),
  id: "7302",
  localTransform: {
    $type: "WorldTransform",
    Orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 },
    Position: { $type: "WorldPosition", x: bits(0), y: bits(0), z: bits(Tall / 2) },
  },
  // Well past the walls on every side: nothing else is up there.
  size: { $type: "Vector3", X: Half * 4, Y: Half * 4, Z: Tall * 4 },
  probeDataRef: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: DarkProbe }, Flags: "Soft" },
  priority: 20, // the most any of the game's own has, of those read
  neighborMode: "eONLY_SELF",
  ambientMode: "eOVERRIDE_GI_AMBIENT",
  hideSkyColor: 1,
  allInShadow: 1,
  emissiveScale: 0,
  boxProjection: 0,
  globalProbe: 0,
  streamingDistance: 64,
  autoHideDistance: 200,
  lightChannels: AllChannels,
  volumeChannels: AllChannels,
  isEnabled: 1,
});

/** A lamp as the game's own cyberspace character lamps are (an .ent with a spot light), with shadows on. */
const lampComponent = (name) => ({
  $type: "gameLightComponent",
  name: cn(name),
  id: "7301",
  type: "LT_Spot",
  unit: "LU_Lumen",
  intensity: 4000,
  color: { $type: "Color", Alpha: 255, Blue: 255, Green: 255, Red: 255 },
  temperature: -1,
  radius: 25,
  innerAngle: 35,
  outerAngle: 75,
  autoHideDistance: 200,
  enableLocalShadows: 1,
  shadowFadeDistance: 60,
  isEnabled: 1,
  isDestructible: 0,
  // Switched on at once, not eased in: the game's time may be stopped.
  turnOnByDefault: 1,
  turnOnTime: 0,
  turnOffTime: 0,
});

const bridge = await core.startBridge();
const call = bridge.call;
try {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(archive, { recursive: true });
  fs.writeFileSync(path.join(out, Mark), "Made by EDGE Shadow Box's make-assets.mjs, which clears this folder when it runs again.\n");
  // The room's mesh: imported over EDGEfab's template, its leftovers replaced, flat black.
  const mesh = `${Folder}\\room.mesh`;
  const glb = inRaw(`${Folder}\\room.glb`);
  await roomGlb(glb);
  const done = await call("project.import", { file: glb, rawDir: raw, archiveDir: archive, keep: false, template: core.DefaultTemplate });
  if (!done?.ok || !fs.existsSync(inArchive(mesh))) throw new Error("REDbridge did not import the room's mesh.");
  const mj = JSON.parse((await call("cr2w.fileToJson", { file: inArchive(mesh) })).json);
  const names = done.mesh?.glbMaterials?.length ? done.mesh.glbMaterials : ["black"];
  core.fitMesh(mj, ["black"], names.map(() => "black"), "none");
  const root = mj.Data.RootChunk;
  const inst = root.localMaterialBuffer?.materials?.[0] ?? root.preloadLocalMaterialInstances[0].Data;
  inst.baseMaterial = rp("engine\\materials\\metal_base.remt");
  inst.values = [{ $type: "Vector4", BaseColorScale: { $type: "Vector4", W: 0, X: 0.004, Y: 0.004, Z: 0.004 } }];
  await call("cr2w.fromJson", { outFile: inArchive(mesh), json: JSON.stringify(mj) });

  // Its entity: the shell, and a collider for the floor alone.
  const floor = { center: [0, 0, -Thick / 2], half: [Half + Thick, Half + Thick, Thick / 2] };
  const roomEntity = core.entityJson(mesh, "room", "box", floor);
  roomEntity.Data.RootChunk.components.push(probeComponent());
  await call("cr2w.fromJson", { outFile: inArchive(`${Folder}\\room.ent`), json: JSON.stringify(roomEntity) });

  // The lamp: the same kind of entity with a light in place of the mesh.
  const lamp = core.entityJson(mesh, "lamp", "none", floor);
  const keep = lamp.Data.RootChunk.components[0];
  lamp.Data.RootChunk.components = [{ ...lampComponent("lamp"), localTransform: keep.localTransform, parentTransform: keep.parentTransform ?? null }];
  await call("cr2w.fromJson", { outFile: inArchive(`${Folder}\\lamp.ent`), json: JSON.stringify(lamp) });

  // Read back, so a file the game can't read is found here.
  const back = async (gp) => JSON.parse((await call("cr2w.fileToJson", { file: inArchive(gp) })).json).Data.RootChunk;
  const v = (x) => (x && typeof x === "object" && "$value" in x ? x.$value : x);
  const m = await back(mesh), r = await back(`${Folder}\\room.ent`), l = await back(`${Folder}\\lamp.ent`);
  const b = m.boundingBox;
  console.log(`room.mesh  ${["X", "Y", "Z"].map((k) => `${k} ${b.Min[k].toFixed(1)} to ${b.Max[k].toFixed(1)}`).join(", ")} m; ${m.parameters?.length ?? 0} parameters`);
  console.log(`room.ent   ${r.components.map((c) => `${v(c.name)} (${c.$type})`).join(", ")}; compiled ${r.compiledData?.Data?.Chunks?.length}`);
  const pc = r.compiledData?.Data?.Chunks?.find((c) => c.$type === "entEnvProbeComponent");
  if (v(pc?.probeDataRef?.DepotPath) !== DarkProbe || !(await call("archive.search", { query: path.win32.basename(DarkProbe), limit: 1 })).items.length) throw new Error("The room's dark probe didn't come back, or the game has lost its picture.");
  console.log(`           dark probe ${pc.size.X} x ${pc.size.Y} x ${pc.size.Z} m, ${pc.ambientMode}, sky hidden ${pc.hideSkyColor}, in shadow ${pc.allInShadow}, channels ${pc.lightChannels} / ${pc.volumeChannels}`);
  const lc = l.compiledData?.Data?.Chunks?.find((c) => /Light/.test(c.$type));
  console.log(`lamp.ent   ${l.components.map((c) => `${v(c.name)} (${c.$type})`).join(", ")}; compiled: ${lc?.type} ${lc?.intensity} lm, shadows ${lc?.enableLocalShadows}, on ${lc?.turnOnByDefault}`);

  // The app, where REDnode looks for apps, its archive in its own folder.
  const app = path.join(out, "game", "red4ext", "plugins", "REDnode", "apps", "shadow-box");
  fs.cpSync(path.join(here, "../app"), app, { recursive: true });
  const packed = await call("project.pack", { dir: archive, outDir: app, modName: "edge_shadowbox" });
  console.log(`packed     ${packed.files} files, ${packed.bytes} bytes: ${packed.archive}`);
  console.log(`for EDGEdeck: ${path.join(out, "game")}`);
} finally {
  bridge.client.stop?.();
}
process.exit(0);
