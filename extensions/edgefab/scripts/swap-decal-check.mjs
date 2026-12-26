// GM8, a drawing swapped for one of the game's own decals (docs/testing.md, "GM8: What's painted on a part"): a crate
// with the same lettering painted on its six sides, matched; the lettering found as one drawing in six places; swapped
// for a world decal, a mesh decal, nothing and back; matched again, renamed, locked; into a project, in every level of
// detail. Needs REDbridge and the game's files, not the game running, and npm run build:edgemat until edgemat-core 0.6.
// Usage: node scripts/swap-decal-check.mjs [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-swap-decal-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");
if (!core.canMatch()) { console.log("This build has no Match a picture: npm run build:edgemat."); process.exit(1); }

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail !== "" ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refusal = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };

// ---- the crate: 1 m, six sides, each the whole picture: a dark paint with pink lettering across the middle ------------
const Size = 512;
const img = new PNG({ width: Size, height: Size });
const lettered = (x, y) => y > 0.42 && y < 0.58 && ((x > 0.3 && x < 0.7 && y < 0.445) || [0.32, 0.45, 0.6].some((q) => Math.abs(x - q) < 0.018));
for (let y = 0; y < Size; y++) for (let x = 0; x < Size; x++) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453, v = (s - Math.floor(s) - 0.5) * 6;
  img.data.set([...(lettered(x / Size, y / Size) ? [235, 50, 150] : [49 + v, 56 + v, 62 + v]).map(Math.round), 255], (y * Size + x) * 4);
}
const doc = new Document();
const buf = doc.createBuffer(), scene = doc.createScene();
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
{
  const p = [], n = [], uv = [], idx = [], N = 24;
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3;
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      const c = [0, 0, 0], nn = [0, 0, 0];
      c[axis] = side * 0.5; c[u] = a / N - 0.5; c[w] = b / N - 0.5; nn[axis] = side;
      p.push(...c); n.push(...nn); uv.push(a / N, b / N);
    }
    idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => at + k));
  }
  const mat = doc.createMaterial("body").setBaseColorTexture(doc.createTexture("c").setImage(new Uint8Array(PNG.sync.write(img))).setMimeType("image/png")).setRoughnessFactor(0.5).setMetallicFactor(0.4);
  scene.addChild(doc.createNode("body").setMesh(doc.createMesh("body").addPrimitive(doc.createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)))
    .setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat))));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
let made = await core.makeModel({ from: "file", file: glb }, { version: "check" });
const raw = () => path.join(made.folder, "source", "raw", made.name);
const material = () => core.readPrepared(raw()).materials[0];
const chosen = () => core.readPartMaterials(raw()).parts[material()];
const bridge = await core.startBridge();
/** The view's colors under the lettering's box: how many pixels are pink, and how many are nearly white. */
const seen = async () => {
  const view = await new NodeIO().read(core.partMaterialsView(raw()));
  const p = PNG.sync.read(Buffer.from(view.getRoot().listMaterials()[0].getBaseColorTexture().getImage()));
  let pink = 0, white = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    if (p.data[i] > 180 && p.data[i + 1] < 110 && p.data[i + 2] > 90) pink++;
    if (Math.min(p.data[i], p.data[i + 1], p.data[i + 2]) > 170) white++;
  }
  // The live material, which REDcode draws in place of that picture: what is laid over it.
  const over = core.liveOf((await core.wornMaterials(raw()))[material()]);
  const lay = over?.textures?.edgefabOver && PNG.sync.read(Buffer.from(over.textures.edgefabOver.png));
  let livePink = 0, liveOn = 0;
  for (let i = 0; lay && i < lay.data.length; i += 4) {
    if (lay.data[i + 3] < 128) continue;
    liveOn++;
    if (lay.data[i] > 180 && lay.data[i + 1] < 110 && lay.data[i + 2] > 90) livePink++;
  }
  return { live: !!over, livePink, liveOn, pink: pink / (p.data.length / 4), white: white / (p.data.length / 4) };
};
try {
  // ---- the game's drawings ---------------------------------------------------------------------------------------------
  let t = Date.now();
  const decals = await core.drawnDecals(bridge.call);
  const first = Date.now() - t;
  t = Date.now();
  await core.drawnDecals(bridge.call);
  check("the game's drawings are read once, each with a picture", decals.length > 325 && new Set(decals.map((d) => fs.readFileSync(core.drawnPicture(d)).toString("base64"))).size === decals.length && decals.every((d) => fs.existsSync(core.drawnPicture(d))) && Date.now() - t < 500, `${decals.length} in ${(first / 1000).toFixed(0)} s, then ${Date.now() - t} ms`);
  check("none is one solid block without a shape", decals.filter((d) => d.fill > 0.995 && d.colors.length === 1).length === 0, decals.filter((d) => d.fill > 0.995 && d.colors.length === 1).map((d) => d.title).join(", "));
  const byName = (n) => decals.find((d) => d.name === n);
  const world = byName("tyger_claws_29_white"), mesh = decals.find((d) => !d.world);
  check("world decals and mesh decals are both offered", !!world?.world && !!mesh, `${decals.filter((d) => d.world).length} world, ${decals.filter((d) => !d.world).length} mesh`);

  // ---- the drawing on the crate ----------------------------------------------------------------------------------------
  const part = (await core.describeParts(made.folder))[0];
  await core.matchMaterials({ item: made.folder, call: bridge.call, partWords: { [part.name]: "metal painted" } });
  const { drawings } = await core.partDrawings(made.folder, part.name);
  const d = drawings[0];
  check("the lettering is one drawing, on six sides", drawings.length === 1 && d.places === 6, `${drawings.length} drawings, ${d?.places} places`);
  check("at its painted size", Math.abs(Math.max(d.width, d.height) - 0.4) < 0.03 && Math.abs(Math.min(d.width, d.height) - 0.16) < 0.03, `${d.width} by ${d.height} m`);
  const c = [1, 3, 5].map((i) => parseInt(d.colors[0].hex.slice(i, i + 2), 16));
  check("and its painted color", c[0] > 200 && c[1] < 90 && c[2] > 110, d.colors[0].hex);
  const words = core.likeDrawing(decals, d, "tyger claws");
  check("words narrow the game's drawings", words.length > 5 && words.length < 60 && words.every((x) => /tyger claws/i.test(`${x.title} ${x.group}`)), String(words.length));
  check("without words all are there, the closest first", core.likeDrawing(decals, d).length === decals.length);

  // ---- swapped, in the 3D view -----------------------------------------------------------------------------------------
  const before = await seen();
  const swap = (to, more = {}) => core.swapDrawing({ item: made.folder, part: part.name, drawing: 1, to, call: bridge.call, ...more });
  t = Date.now();
  const one = await swap(world.mi);
  const s1 = await seen();
  check("a white Tyger Claws sign in its place, the pink gone", !one.waiting && !!one.drawn && before.pink > 0.005 && s1.pink < 0.0005 && s1.white > 0.001, `pink ${before.pink.toFixed(4)} to ${s1.pink.toFixed(4)}, white ${s1.white.toFixed(4)}, ${Date.now() - t} ms`);
  check("in the live material too", before.livePink > 100 && s1.live && s1.liveOn > 100 && s1.livePink === 0, `pink ${before.livePink} to ${s1.livePink}, ${s1.liveOn} on`);
  check("as large as fits the drawing", one.size.width <= d.width + 0.002 && one.size.height <= d.height + 0.002 && (Math.abs(one.size.width - d.width) < 0.003 || Math.abs(one.size.height - d.height) < 0.003), JSON.stringify(one.size));

  // ---- into a project --------------------------------------------------------------------------------------------------
  const project = async (name) => {
    const dir = path.join(data, name);
    for (const f of ["archive", "raw"]) fs.mkdirSync(path.join(dir, "source", f), { recursive: true });
    const added = await core.addToProject({ item: made.folder, project: core.projectFolders(dir), call: bridge.call, modelTextures: false });
    const read = async (g) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(dir, "source", "archive", ...g.split("\\")) })).json).Data.RootChunk;
    const root = await read(added.mesh);
    const base = (entry) => { const e = root.materialEntries.find((x) => x.name.$value === entry); return (root.localMaterialBuffer?.materials?.[e.index] ?? root.preloadLocalMaterialInstances[e.index].Data).baseMaterial.DepotPath.$value; };
    return { added, read, base, chunks: root.appearances[0].Data.chunkMaterials.map((x) => x.$value) };
  };
  const p1 = await project("one");
  const entry = p1.chunks.find((x) => /_decal_1$/.test(x));
  check("Add to Project shows it, and no picture of the lettering", !!entry && !p1.chunks.some((x) => /_drawing$/.test(x)), p1.chunks.join(" "));
  const mi = await p1.read(p1.base(entry));
  const value = (n) => mi.values.find((v) => n in v)?.[n];
  check("as a mesh decal that shows, over the game's own texture", /mesh_decal_gradientmap_recolor\.mt$/.test(mi.baseMaterial.DepotPath.$value) && Number(value("DiffuseAlpha")) === 1 && value("DiffuseTexture")?.DepotPath.$value === world.texture, `${mi.baseMaterial.DepotPath.$value}, DiffuseAlpha ${value("DiffuseAlpha")}`);
  const out = await new NodeIO().read(p1.added.raw);
  const patches = out.getRoot().listMeshes().filter((m) => m.listPrimitives()[0].getMaterial().getName() === entry);
  const lods = new Set(out.getRoot().listMeshes().map((m) => /_LOD_(\d+)$/.exec(m.getName())?.[1]));
  check("in every level of detail", patches.length === lods.size, `${patches.length} of ${lods.size}`);
  let sides = new Set(), lift = [], uvs = [1, 0];
  for (const m of patches.slice(0, 1)) {
    const prim = m.listPrimitives()[0], P = prim.getAttribute("POSITION"), N = prim.getAttribute("NORMAL"), U = prim.getAttribute("TEXCOORD_0");
    for (let i = 0; i < P.getCount(); i++) {
      const q = P.getElement(i, []), n = N.getElement(i, []), k = [0, 1, 2].reduce((x, y) => (Math.abs(n[y]) > Math.abs(n[x]) ? y : x), 0);
      sides.add(`${k}${n[k] < 0 ? "-" : "+"}`);
      if (k !== 1) lift.push(Math.abs(q[k]) - 0.5);
      uvs = [Math.min(uvs[0], ...U.getElement(i, [])), Math.max(uvs[1], ...U.getElement(i, []))];
    }
  }
  check("on all six sides, 2 mm off them", sides.size === 6 && lift.every((v) => Math.abs(v - 0.002) < 0.0005), `${[...sides].join(" ")}, ${Math.min(...lift).toFixed(4)} to ${Math.max(...lift).toFixed(4)}`);
  check("its picture whole", uvs[0] >= -0.001 && uvs[1] <= 1.001 && uvs[1] - uvs[0] > 0.5, uvs.map((v) => v.toFixed(3)).join(" to "));

  // ---- others in its place ---------------------------------------------------------------------------------------------
  await swap(mesh.mi, { scale: 1.5 });
  const p2 = await project("two");
  const e2 = p2.chunks.find((x) => /_decal_1$/.test(x));
  check("one of the game's mesh decals is worn as it is", p2.base(e2).toLowerCase() === mesh.mi.toLowerCase() && !p2.added.files.some((f) => /_decal_1\.mi$/.test(f)), p2.base(e2));
  const now = (await core.partDrawings(made.folder, part.name)).drawings[0].now;
  check("and is said, with its size", now?.title === mesh.title && now.scale === 1.5, JSON.stringify(now));
  await core.matchMaterials({ item: made.folder, call: bridge.call, parts: [part.name], partWords: { [part.name]: "metal painted" } });
  check("matched again, the decal stays", chosen().decals?.[0]?.decal.mi === mesh.mi && !chosen().drawing && (await seen()).pink < 0.02);
  const none = await swap("nothing");
  const s3 = await seen();
  check("left out, nothing is there", none.now === "nothing" && s3.pink < 0.0005 && s3.white < 0.0005 && core.decalsOn(raw()).length === 0 && core.drawingsOn(raw()).length === 0, `pink ${s3.pink.toFixed(4)}, white ${s3.white.toFixed(4)}`);
  check("nor over the live material", s3.live && s3.liveOn === 0);
  await swap("own");
  const s4 = await seen();
  check("its own picture comes back as it was", Math.abs(s4.pink - before.pink) < 0.001 && core.drawingsOn(raw()).length === 1 && !core.readPaintedOn(raw(), material()).swaps, `pink ${s4.pink.toFixed(4)}`);

  // ---- refused ---------------------------------------------------------------------------------------------------------
  check("a number that isn't there is refused", /no 5/.test(await refusal(() => swap(world.mi, { drawing: 5 }))));
  check("a decal the game doesn't have is refused", /isn't one of the game's drawings/.test(await refusal(() => swap("base\\nothing.mi"))));
  core.lockPart(made.folder, part.name, true);
  check("a locked part is refused", /locked/.test(await refusal(() => swap(world.mi))));
  core.lockPart(made.folder, part.name, false);
  await swap(mesh.mi);
  const renamed = await core.renameItem(made.folder, "Steel box", { version: "check" });
  made = { ...made, folder: renamed.folder, name: renamed.name };
  check("Rename carries it", (await core.partDrawings(made.folder, part.name)).drawings[0].now?.mi === mesh.mi && core.decalsOn(raw()).length === 1);
} catch (e) {
  check("the check ran to its end", false, e.stack);
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
