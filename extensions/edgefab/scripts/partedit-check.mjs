// GM7, Edit on a part (docs/testing.md, "GM7: Edit a part's material"): a crate made here, its body and label matched,
// then edited as EDGEmat's setup editor does it (the setup saved in the part's editing folder) and by words as an
// assistant does. The edit is kept with the prop, drawn, found again by Undo, and carried by Add to Project, Add to
// Library and Rename. Needs REDbridge and the game's files, not the game running, and npm run build:edgemat until
// edgemat-core 0.6 is on npm. A surface made from a picture is checked with EDGEmat's checkout beside this one.
// Usage: node scripts/partedit-check.mjs [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-partedit-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
process.env.EDGE_LIBRARY_CONFIG = path.join(data, "library.json"); // nor their Library
const core = require("../dist/core.js");
const edgematSource = path.resolve(import.meta.dirname, "../../../../EDGEmat/extensions/edgemat/src/core/index.ts");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
if (!core.canMatch()) {
  console.log("This build has no Match a picture (edgemat-core before 0.6): run npm run build:edgemat first.");
  process.exit(1);
}

// ---- the crate ------------------------------------------------------------------------------------------------------
const picture = (size, at) => {
  const p = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) p.data.set([...at(x / size, y / size), 255], (y * size + x) * 4);
  return new Uint8Array(PNG.sync.write(p));
};
const noise = (x, y) => { const s = Math.sin(x * 12989.8 + y * 78233) * 43758.5; return s - Math.floor(s); };
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
const tex = (name, bytes) => doc.createTexture(name).setImage(bytes).setMimeType("image/png");
const box = (name, cy, size, mat) => {
  const p = [], n = [], uv = [], idx = [];
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3, f = axis * 2 + (side > 0 ? 1 : 0);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = [0, 0, 0], nn = [0, 0, 0];
      c[axis] = (side * size[axis]) / 2; c[u] = (a * size[u]) / 2; c[w] = (b * size[w]) / 2; nn[axis] = side;
      p.push(c[0], c[1] + cy, c[2]); n.push(...nn);
      uv.push(((f % 3) + 0.05 + 0.45 * (a + 1)) / 3, (Math.floor(f / 3) + 0.05 + 0.45 * (b + 1)) / 2);
    }
    idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => at + i));
  }
  const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat);
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
};
// Dark blue-grey paint, a little uneven, with a seam in the normal map.
box("body", 0.4, [1, 0.8, 0.6], doc.createMaterial("body")
  .setBaseColorTexture(tex("body_color", picture(256, (x, y) => { const v = noise(x, y) * 10; return [46 + v, 52 + v, 60 + v]; })))
  .setNormalTexture(tex("body_normal", picture(256, (x) => (Math.abs((x * 6) % 1 - 0.5) < 0.04 ? [200, 128, 220] : [128, 128, 255]))))
  .setRoughnessFactor(0.5).setMetallicFactor(0.4));
box("label", 0.95, [0.8, 0.25, 0.5], doc.createMaterial("label")
  .setBaseColorTexture(tex("label_color", picture(256, (x, y) => ((Math.floor(x * 16) + Math.floor(y * 16)) % 2 ? [230, 40, 60] : [30, 200, 240])))).setRoughnessFactor(0.4).setMetallicFactor(0));
box("strip", 1.15, [0.6, 0.1, 0.4], doc.createMaterial("strip")
  .setBaseColorTexture(tex("strip_color", picture(64, () => [40, 60, 70]))).setEmissiveFactor([0.2, 0.8, 1]).setRoughnessFactor(0.4).setMetallicFactor(0));
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
const made = await core.makeModel({ from: "file", file: glb }, { version: "check" });
let item = made.folder;
const raw = () => path.join(item, "source", "raw", path.basename(item, ".prop.asset"));
const wears = (m = "crate_body") => core.readPartMaterials(raw()).parts[m];
const refused = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };
const bridge = await core.startBridge();
const call = bridge.call;
const json = async (file) => JSON.parse((await call("cr2w.fileToJson", { file })).json);
const layersIn = (j) => j.Data.RootChunk.layers;
const value = (x) => x?.DepotPath?.$value ?? x?.$value ?? x;
const named = (mi, key) => value(mi.Data.RootChunk.values.find((v) => key in v)?.[key]);
/** The average color a part shows on the Desk. */
const shows = async (m = "crate_body") => {
  const worn = (await core.wornMaterials(raw()))[m];
  if (!worn) return undefined;
  const p = PNG.sync.read(Buffer.from(worn.baseColor));
  const sum = [0, 0, 0];
  for (let i = 0; i < p.data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += p.data[i + k];
  return sum.map((v) => Math.round(v / (p.data.length / 4)));
};
const far = (a, b) => (a && b ? Math.hypot(...a.map((v, i) => v - b[i])) : 0);
try {
  check("a part on its own picture has nothing to edit, said", /own picture/.test(await refused(() => core.openPartEdit({ item, part: "body", call }))));
  await core.matchMaterials({ item, call, parts: ["body", "label"], partWords: { label: "plastic" } });
  const matched = await shows();

  // ---- as EDGEmat does it: the setup saved in place ------------------------------------------------------------------
  let t = Date.now();
  const { dir, edit } = await core.openPartEdit({ item, part: "label", call });
  const file = core.editSetupFile(dir, edit);
  check("the label's material set up in a project of its own", /\\source\\archive\\.+\.mlsetup$/i.test(file) && fs.existsSync(file) && fs.existsSync(core.editMeshFile(dir, edit)) && core.editDirOf(file) === dir, `${((Date.now() - t) / 1000).toFixed(1)} s, ${file.length} characters`);
  check("with its own masks beside it, where EDGEmat looks", fs.existsSync(file.replace(/\.mlsetup$/i, ".mlmask")));
  check("opened again, it is the same one", core.openedPartEdit(item, "label") === dir);
  const same = await core.takePartEdit({ dir, call });
  check("a save that changes nothing isn't an edit", !same.changed && wears("crate_label").kind === "match");
  const before = await shows("crate_label");
  const drawn = await core.partPictures(raw(), await core.wornMaterials(raw()));
  check("each matched part has its small picture, painted beside now", ["crate_body", "crate_label"].every((m) => fs.existsSync(drawn[m] ?? "")) && PNG.sync.read(fs.readFileSync(drawn.crate_label)).width === 520);
  const setup = await json(file);
  const count = layersIn(setup).length;
  for (const l of layersIn(setup)) l.opacity = 0;
  layersIn(setup)[0].opacity = 1;
  await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(setup) });
  t = Date.now();
  const taken = await core.takePartEdit({ dir, call });
  const after = await shows("crate_label");
  check("a save is what the part wears now", taken.changed && wears("crate_label").kind === "edited" && wears("crate_label").layers.length === 1 && /\(edited\)$/.test(taken.plain), `${taken.plain}; ${((Date.now() - t) / 1000).toFixed(1)} s`);
  check("and shows on the Desk, the body as it was", far(before, after) > 5 && far(matched, await shows()) < 1, `${before} to ${after}`);
  const redrawn = await core.partPictures(raw(), await core.wornMaterials(raw()));
  const half = (f, x0) => { const p = PNG.sync.read(fs.readFileSync(f)), s = [0, 0, 0]; for (let y = 0; y < 256; y++) for (let x = x0; x < x0 + 256; x++) for (let k = 0; k < 3; k++) s[k] += p.data[(y * p.width + x) * 4 + k] / 65536; return s.map(Math.round); };
  check("the edited part's small picture shows the edit, the body's is left as it was", redrawn.crate_label !== drawn.crate_label && far(half(redrawn.crate_label, 264), after) < 6 && redrawn.crate_body === drawn.crate_body && Object.keys(core.keptPartPictures(raw())).length === 2 && !fs.existsSync(drawn.crate_label), `${half(redrawn.crate_label, 0)} painted, ${half(redrawn.crate_label, 264)} now`);
  check("saved again with no change: nothing new", !(await core.takePartEdit({ dir, call })).changed && fs.readdirSync(path.join(raw(), "edited_materials")).length === 1);

  // ---- a surface made from a picture, with textures of its own ----------------------------------------------------------
  let madeSurface;
  if (fs.existsSync(edgematSource)) {
    const out = path.join(data, "edgemat.cjs");
    require("esbuild").buildSync({ entryPoints: [edgematSource], bundle: true, platform: "node", format: "cjs", outfile: out, logLevel: "error", external: ["sharp"] });
    const edgemat = require(out);
    if (edgemat.writeSurface) {
      const archive = path.join(dir, "source", "archive");
      const stripes = picture(256, (x) => (Math.floor(x * 8) % 2 ? [240, 200, 20] : [200, 160, 10]));
      madeSurface = (await edgemat.writeSurface(edgemat.bridgeOver(call), archive, { name: "check stripes", image: Buffer.from(stripes), bumps: 0 })).surface;
      const worn = await json(file);
      const l = layersIn(worn)[0];
      l.material.DepotPath.$value = madeSurface;
      l.colorScale = { $type: "CName", $storage: "string", $value: edgemat.AsPicture };
      await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(worn) });
      const t2 = await core.takePartEdit({ dir, call });
      const now = await shows("crate_label");
      check("a surface made from a picture is worn, in the picture's colors", t2.changed && !t2.notes.length && now[0] > 150 && now[1] > 110 && now[2] < 90, `${now}; ${t2.notes.join(" | ")}`);
      const ends = fs.readdirSync(path.join(raw(), "edited_materials", wears("crate_label").files, "surfaces")).map((f) => f.replace(/^\d+/, "")).sort();
      check("its textures and their pictures are kept with the edit", ["_d.xbm", "_n.xbm", "_r.xbm", "_d.png", ".edgemat.json"].every((e) => ends.includes(e)), ends.join(" "));
      const again = await core.openPartEdit({ item, part: "label", call, dir: path.join(data, "again") });
      const its = path.join(again.dir, "source", "archive", ...madeSurface.split("\\")).replace(/\.mltemplate$/, "");
      check("opened again, they are there", ["_d.xbm", "_n.xbm", "_r.xbm", ".mltemplate"].every((e) => fs.existsSync(its + e)) && fs.existsSync(its.replace(/([\\/])archive([\\/])/, "$1raw$2") + ".edgemat.json"));
    }
  }
  if (!madeSurface) console.log("skip a surface made from a picture: no EDGEmat checkout with it beside EDGEfab's");

  // ---- by words --------------------------------------------------------------------------------------------------------
  const read = await core.editPartLayers({ item, part: "body", call });
  check("an assistant reads the body's layers, changing nothing", read.layers.length > 0 && !!read.layers[0].surface && !read.taken && wears().kind === "match", read.layers.map((l) => `${l.layer} ${l.title} ${l.colorTitle}`).join("; "));
  const pink = await core.editPartLayers({ item, part: "body", call, edits: [{ layer: read.layers[0].layer, color: "#ff10a0", tile: 3 }], by: "an assistant", why: "pink" });
  const own = wears().layers[0].surface;
  check("and changes one by words", pink.taken?.changed && wears().kind === "edited" && wears().why === "pink" && pink.layers[0].tile === 3 && far(matched, await shows()) > 40, `${matched} to ${await shows()}; ${pink.notes.join(" ")}`);
  check("nothing left in the editing folder but the open tab's", fs.readdirSync(core.editingDir()).join() === path.basename(dir));

  // ---- into a project, the Library, another name -----------------------------------------------------------------------
  const proj = path.join(data, "proj");
  for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(proj, "source", d), { recursive: true });
  const at = (p) => path.join(proj, "source", "archive", ...p.split("\\"));
  const added = await core.addToProject({ item, project: core.projectFolders(proj), call });
  const mi = await json(at(added.gameMaterials.crate_body.mi));
  const inProject = await json(at(named(mi, "MultilayerSetup")));
  const l0 = layersIn(inProject)[read.layers[0].layer];
  check("Add to Project carries the edit", l0.matTile === 3 && value(l0.material) === own, added.notes.filter((n) => /game material/.test(n)).join(" | "));
  check("with the color made on a copy of the surface", !/\\edgemat\\/.test(own) || fs.existsSync(at(own)), own);
  const mask = named(mi, "MultilayerMask"), normal = named(mi, "GlobalNormal");
  check("its masks and the body's own shapes under it", !!mask && (read.layers.length < 2 || fs.existsSync(at(mask))) && !!normal && fs.existsSync(at(normal)), `${mask}; ${normal}`);
  const labelMi = await json(at(added.gameMaterials.crate_label.mi));
  check("the label's too, every layer kept", layersIn(await json(at(named(labelMi, "MultilayerSetup")))).length === count && fs.existsSync(at(named(labelMi, "MultilayerMask"))));
  if (madeSurface) {
    const files = ["_d.xbm", "_n.xbm", "_r.xbm", ".mltemplate"].map((e) => madeSurface.replace(/\.mltemplate$/, "") + e);
    check("the made surface goes into the project with its textures", files.every((f) => fs.existsSync(at(f))), files.filter((f) => !fs.existsSync(at(f))).join());
  }
  const mesh = await json(at(added.mesh));
  check("and the mesh wears it", JSON.stringify(mesh.Data.RootChunk).includes(added.gameMaterials.crate_body.mi.replace(/\\/g, "\\\\")));
  const lib = path.join(data, "lib");
  fs.mkdirSync(lib);
  const inLib = await core.addToLibrary({ item, root: lib, folder: "", modder: "check", call, tool: "EDGEfab check" });
  const found = fs.readdirSync(lib, { recursive: true }).map(String);
  if (madeSurface) check("and into the Library's copy", found.some((f) => /archive.*check_stripes_[0-9a-f]+_d\.xbm$/.test(f)));
  check("the Library's copy has it, its files and the game's", found.some((f) => /edited_materials.*setup\.json$/.test(f)) && found.some((f) => /archive.*crate_body\.mlsetup$/.test(f)), inLib.notes?.join(" | "));

  // ---- undo, lock, rename ----------------------------------------------------------------------------------------------
  const pinkShows = await shows();
  const pinkFiles = wears().files;
  await core.matchMaterials({ item, call, parts: ["body"] });
  check("matched again, the part wears the match", wears().kind === "match");
  await core.editPartLayers({ item, part: "body", call, edits: [{ layer: 0, color: "green" }] });
  const undone = await core.undoMatch(item);
  check("Undo finds the edit from before that pass", !!undone && wears().files === pinkFiles && fs.existsSync(path.join(raw(), "edited_materials", pinkFiles)));
  if (undone.draw) await core.showPartMaterials({ item, call });
  check("and shows it again", far(pinkShows, await shows()) < 3, `${pinkShows}, ${await shows()}`);
  core.lockPart(item, "body", true);
  check("a locked part isn't edited", /locked/.test(await refused(() => core.openPartEdit({ item, part: "body", call }))));
  core.lockPart(item, "label", true);
  const late = await json(file);
  layersIn(late)[0].matTile = 7;
  await call("cr2w.fromJson", { outFile: file, json: JSON.stringify(late) });
  check("nor a save taken on one locked since", /locked/.test(await refused(() => core.takePartEdit({ dir, call }))));
  core.lockPart(item, "body", false);
  core.lockPart(item, "label", false);
  item = (await core.renameItem(item, "Steel box", { version: "check" })).folder;
  const shown = await core.showPartMaterials({ item, call });
  check("Rename carries the edits", wears("steel_box_body")?.kind === "edited" && shown.drawn.length === 2 && far(pinkShows, await shows("steel_box_body")) < 3, shown.notes.join(" | "));
  check("a save for a prop gone by that name is said", /no longer on the Desk/.test(await refused(() => core.takePartEdit({ dir, call }))));
  const single = await core.openPartEdit({ item, part: "body", call });
  const singleMi = await json(path.join(single.dir, "source", "archive", ...single.edit.mi.split("\\")));
  check("a single layer's mask, the game's, put beside it for EDGEmat", /\\ml_shop/.test(named(singleMi, "MultilayerMask")) && fs.existsSync(core.editSetupFile(single.dir, single.edit).replace(/\.mlsetup$/i, ".mlmask")));
  // One surface chosen by hand, a single layer with no mask of its own.
  await core.choosePartMaterial({ item, part: "strip", surface: own.replace(/\\edgemat\\/, "\\"), call });
  const one = await core.editPartLayers({ item, part: "strip", call, edits: [{ layer: 0, color: "dark red" }] });
  check("a hand-picked surface is edited too", one.taken?.changed && one.layers.length === 1 && core.readPartMaterials(raw()).parts.steel_box_strip.kind === "edited", one.taken?.plain);
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
