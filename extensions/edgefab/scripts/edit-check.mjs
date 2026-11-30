// F3c, Edit in Blender (docs/testing.md, "F3c: Edit in Blender"): the crate from blender-fixture.py on a scratch
// Desk, opened the way Edit in Blender opens it, with Blender in the background standing in for the modder: Edit
// in Blender's own script, then a script that changes the scene and saves, as the modder's Ctrl+S would. Each save
// is taken back (takeEdit) and checked: parts, size, facing, textures, glow, history; then Fix Mesh after an edit,
// a save that can't be taken, a model taken from a file, Undo, Undo after a rename.
// With --item, a copy of a real Desk prop (a Tripo model) goes through Blender and back unchanged.
// With --add, the crate goes into a scratch project before and after an edit (needs the game's files for REDbridge).
// Usage (after npm run build): node scripts/edit-check.mjs [--blender <blender.exe>] [--item <a .prop.asset folder>] [--add]
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-edit-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { readPng } = require("@edgemodders/edgemat-core");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const hash = (f) => createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 16);
/** Every file in an item's model folder (not its subfolders), by name, with its hash. */
const snapshot = (raw) => Object.fromEntries(fs.readdirSync(raw, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => [e.name, hash(path.join(raw, e.name))]));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

const blender = await core.findBlender(opt("--blender"));
check("Blender found", !!blender, blender ?? "install Blender or pass --blender");
if (!blender) process.exit(1);

/** A part's bounds at level of detail 1 in a prepared GLB, found by its material (<name>_<part>). */
async function bounds(glb, part) {
  const doc = await io.read(glb);
  for (const m of doc.getRoot().listMeshes()) {
    if (!/_LOD_1$/.test(m.getName())) continue;
    for (const p of m.listPrimitives()) {
      if (!p.getMaterial()?.getName().endsWith(`_${part}`)) continue;
      const a = p.getAttribute("POSITION");
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = [0, 0, 0];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v);
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], v[k]);
          hi[k] = Math.max(hi[k], v[k]);
        }
      }
      return { lo, hi };
    }
  }
  return undefined;
}
const off = (a, b) => Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(a.lo[k] - b.lo[k]), Math.abs(a.hi[k] - b.hi[k])]));
const mm = (m) => `${(m * 1000).toFixed(2)} mm`;

/** A Blender session as Edit in Blender runs it, in the background, with `change` (Python) as the modder. */
const script = core.writeEditScript(path.join(data, "script"));
let changes = 0;
function session(files, change) {
  const file = path.join(data, "script", `change_${++changes}.py`);
  fs.writeFileSync(file, `import bpy, bmesh\n${change}\nbpy.ops.wm.save_mainfile()\n`);
  const a = core.blenderEditArgs(files, script);
  a.splice(a.indexOf("--"), 0, "--python", file);
  let out = "";
  try {
    out = execFileSync(blender, ["--background", "--factory-startup", ...a], { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 5 * 60_000 });
  } catch (e) {
    out = `${e.stdout ?? ""}\n${e.stderr ?? ""}`;
  }
  return out.split(/\r?\n/).filter((l) => l.startsWith("EDGEfab:"));
}
const report = (files) => JSON.parse(fs.readFileSync(files.report, "utf8"));

// ---- the crate -------------------------------------------------------------------------------------------
const src = path.join(data, "src");
execFileSync(blender, ["--background", "--factory-startup", "--python", path.join(here, "blender-fixture.py"), "--", src], { stdio: "ignore", windowsHide: true });
const made = await core.makeModel({ from: "file", file: path.join(src, "crate.blend") }, { version: "check", blender });
const item = made.folder;
const raw = path.join(item, "source", "raw", made.name);
const name = made.name;
const partsAtFirst = made.prepared.parts.map((p) => p.name).sort().join(",");
check("the crate on the Desk, in 5 parts", partsAtFirst === "body,front_marker,label,lid,pipe", partsAtFirst);
const first = snapshot(raw);
const bodyAtFirst = await bounds(made.prepared.view, "body");
const lidAtFirst = await bounds(made.prepared.view, "lid");
const colorAtFirst = readPng(fs.readFileSync(made.prepared.textures.find((t) => t.material === `${name}_body` && t.slot === "baseColor").file));
check("Undo with no edit is refused", await core.undoEdit(item, { version: "check" }).then(() => false, (e) => /nothing to undo/.test(e.message)));

// 1. What Blender opens.
const files = await core.editFiles(item);
check("a new Blender file is started, not out of date", files.started && !files.stale && !fs.existsSync(files.blend));
const start = await io.read(files.start);
const startNodes = start.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName()).sort().join(",");
check("Blender opens one object per part, by the part's name", startNodes === partsAtFirst, startNodes);
const startMaterials = start.getRoot().listMaterials().map((m) => m.getName()).sort().join(",");
check("its materials named as the parts", startMaterials === partsAtFirst, startMaterials);
check("level of detail 1 only, no tangents", start.getRoot().listMeshes().every((m) => m.listPrimitives().every((p) => !p.getAttribute("TANGENT"))) && start.getRoot().listMeshes().length === 5);
{
  const marker = start.getRoot().listNodes().find((n) => n.getName() === "front_marker").getMesh().listPrimitives()[0].getAttribute("POSITION");
  let z = 0;
  const v = [0, 0, 0];
  for (let i = 0; i < marker.getCount(); i++) z += marker.getElement(i, v)[2] / marker.getCount();
  check("its front on Blender's front (the marker at glTF +Z)", z > 0.2, `z ${z.toFixed(3)}`);
}
/** The lowest point of an object in what Blender opens (glTF's Y is up). */
const lowest = async (glb, node) => {
  const a = (await io.read(glb)).getRoot().listNodes().find((n) => n.getName() === node).getMesh().listPrimitives()[0].getAttribute("POSITION");
  let y = Infinity;
  const v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) y = Math.min(y, a.getElement(i, v)[1]);
  return y;
};
const lidStartAtFirst = await lowest(files.start, "lid");

// 2. A handle on the lid's top, the lid 5 cm up, saved.
const said1 = session(files, `
bpy.ops.mesh.primitive_cube_add(size=0.1, location=(0, 0, 0.98))
o = bpy.context.active_object
o.name = "handle"
m = bpy.data.materials.new("handle")
if bpy.app.version < (5, 0, 0): m.use_nodes = True
[n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"][0].inputs["Base Color"].default_value = (0.8, 0.1, 0.1, 1)
o.data.materials.append(m)
bpy.data.objects["lid"].location.z += 0.05
`);
check("Blender started the file from the prop and exported the save", said1.some((l) => l.startsWith("EDGEfab: started")) && said1.some((l) => l.startsWith("EDGEfab: saved")), said1.join(" | "));
check("the Blender file kept in the item", fs.existsSync(files.blend));
let t0 = Date.now();
const took1 = await core.takeEdit(item, files.saved, { version: "check", blender, report: report(files) });
console.log(`     ${((Date.now() - t0) / 1000).toFixed(1)} s. ${took1.said.join(" ")}`);
check("the handle came as a part, the others kept their names", took1.parts.now.slice().sort().join(",") === "body,front_marker,handle,label,lid,pipe" && took1.parts.added.join() === "handle" && !took1.parts.gone.length, took1.parts.now.join(","));
check("the message says what was added", /added: handle/.test(took1.said[0]), took1.said[0]);
check("taller by the handle on the raised lid (1.03 m)", Math.abs(took1.prepared.size.height - 1.03) < 0.005, `${took1.prepared.size.height.toFixed(3)} m`);
const bodyNow = await bounds(took1.prepared.view, "body");
check("the body where it was (the frame round trip)", off(bodyNow, bodyAtFirst) < 0.001, mm(off(bodyNow, bodyAtFirst)));
const lidNow = await bounds(took1.prepared.view, "lid");
check("the lid 5 cm up, nowhere else", Math.abs(lidNow.lo[1] - lidAtFirst.lo[1] - 0.05) < 0.001 && Math.abs(lidNow.lo[0] - lidAtFirst.lo[0]) < 0.001 && Math.abs(lidNow.lo[2] - lidAtFirst.lo[2]) < 0.001, `up ${mm(lidNow.lo[1] - lidAtFirst.lo[1])}`);
const markerNow = await bounds(took1.prepared.view, "front_marker");
check("still facing forward (the marker at glTF -Z)", markerNow.hi[2] < 0, `z ${markerNow.hi[2].toFixed(3)}`);
{
  const color = readPng(fs.readFileSync(took1.prepared.textures.find((t) => t.material === `${name}_body` && t.slot === "baseColor").file));
  check("the body's color texture the same pixels", color.width === colorAtFirst.width && Buffer.compare(Buffer.from(color.data), Buffer.from(colorAtFirst.data)) === 0, `${color.width}×${color.height}`);
}
check("the handle's material made", took1.prepared.materials.includes(`${name}_handle`), took1.prepared.materials.join(", "));
check("the edited model kept as the source, the model before for Undo", fs.existsSync(path.join(raw, "edited.glb")) && fs.existsSync(path.join(raw, "before_edit", "prepared.json")));
check("the record counts the save", core.editState(item).record?.saves === 1 && core.editState(item).edited && took1.saves === 1);
check("the history says so", JSON.parse(fs.readFileSync(path.join(item, "asset.json"), "utf8")).history.at(-1).did.startsWith("Edited in Blender"));

// 3. The same Blender file again: it opens as left; the handle deleted, Blender's own Cube with a new Material
//    (names that say nothing) added on the side, saved.
const files2 = await core.editFiles(item);
check("the next Edit in Blender opens the Blender file, not out of date", !files2.started && !files2.stale);
check("what an assistant starts from is the prop as it is now (the lid 5 cm up)", Math.abs((await lowest(files2.start, "lid")) - lidStartAtFirst - 0.05) < 0.001);
const said2 = session(files2, `
bpy.data.objects.remove(bpy.data.objects["handle"], do_unlink=True)
bpy.ops.mesh.primitive_cube_add(size=0.1, location=(0.6, 0, 0.4))
o = bpy.context.active_object
o.data.materials.append(bpy.data.materials.new("Material"))
`);
check("Blender opened the kept file", said2.some((l) => l.startsWith("EDGEfab: opened")) && said2.some((l) => l.startsWith("EDGEfab: saved")), said2.join(" | "));
const took2 = await core.takeEdit(item, files2.saved, { version: "check", blender, report: report(files2) });
console.log(`     ${took2.said.join(" ")}`);
check("the handle gone again", took2.parts.gone.join() === "handle", took2.parts.now.join(","));
check("Blender's Cube, with no name of its own, named by where it sits; the others keep theirs", took2.parts.now.length === 6 && ["body", "lid", "pipe", "label", "front_marker"].every((x) => took2.parts.now.includes(x)) && /^(left|right)$/.test(took2.parts.added.join()), took2.parts.added.join());
check("the lid still 5 cm up (the Blender file kept its change)", Math.abs((await bounds(took2.prepared.view, "lid")).lo[1] - lidAtFirst.lo[1] - 0.05) < 0.001);

// 4. Fix Mesh after an edit starts from the edited model; the next save from Blender says its changes are gone.
const fixed = await core.fixMesh(item, { version: "check", blender });
check("Fix Mesh starts from the edited model", fixed.report && JSON.parse(fs.readFileSync(path.join(raw, "fix.json"), "utf8")).source === "edited.glb");
check("fixed, still facing forward", (await bounds(fixed.prepared.view, "front_marker")).hi[2] < 0);
const files3 = await core.editFiles(item);
check("after Fix Mesh the Blender file is out of date", files3.stale);
session(files3, "pass");
const took3 = await core.takeEdit(item, files3.saved, { version: "check", blender, report: report(files3) });
check("a save after Fix Mesh says the fix is gone", took3.notes.some((n) => /Fix Mesh ran on your last save/.test(n)) && !fs.existsSync(path.join(raw, "fix.json")), took3.notes.join(" "));

// 5. A save prepare refuses (a part without UVs): the prop as it was.
const files4 = await core.editFiles(item);
const beforeBad = snapshot(raw);
session(files4, `
me = bpy.data.meshes.new("flat")
bm = bmesh.new()
a, b, c = bm.verts.new((0, 0, 1.2)), bm.verts.new((0.2, 0, 1.2)), bm.verts.new((0, 0.2, 1.2))
bm.faces.new((a, b, c))
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new("no_uvs", me)
bpy.context.scene.collection.objects.link(ob)
`);
try {
  await core.takeEdit(item, files4.saved, { version: "check", blender, report: report(files4) });
  check("a save with a part without UVs is refused", false, "it was taken");
} catch (e) {
  check("a save with a part without UVs is refused in plain words", /without UVs/.test(e.message) && /is as it was/.test(e.message), e.message);
}
const afterBad = snapshot(raw);
delete beforeBad["edit_saved.glb"], delete beforeBad["edit_saved.json"], delete beforeBad["edit.blend"], delete beforeBad["edit.blend1"];
delete afterBad["edit_saved.glb"], delete afterBad["edit_saved.json"], delete afterBad["edit.blend"], delete afterBad["edit.blend1"];
check("the refused save left the prop as it was", same(beforeBad, afterBad));

// 6. A model taken from a file (an assistant's, F3d): the crate's FBX.
const took6 = await core.takeEdit(item, path.join(src, "crate.fbx"), { version: "check", blender });
check("a model taken from an FBX, through Blender", took6.parts.now.length >= 4 && /Took your save from Blender/.test(took6.said[0]), took6.said.join(" "));

// 7. Undo: back to the crate as it came, byte for byte.
await core.undoEdit(item, { version: "check" });
const undone = snapshot(raw);
check("Undo puts every file back as it was", same(undone, first), Object.keys(undone).filter((k) => undone[k] !== first[k]).join(", ") || "same");
check("Undo leaves no Blender file, edited model or before_edit", ["edit.blend", "edited.glb", "edit.json", "before_edit", "fix.json", "fixed.glb", "before_fix"].every((f) => !fs.existsSync(path.join(raw, f))));
check("Undo again is refused", await core.undoEdit(item, { version: "check" }).then(() => false, (e) => /nothing to undo/.test(e.message)));

// 8. Edited, renamed, then undone: the model put back takes the new name.
{
  const f = await core.editFiles(item);
  session(f, `bpy.data.objects["lid"].location.z += 0.02`);
  await core.takeEdit(item, f.saved, { version: "check", blender, report: report(f) });
  const renamed = await core.renameItem(item, "Crate renamed", { version: "check" });
  await core.undoEdit(renamed.folder, { version: "check" });
  const r = path.join(renamed.folder, "source", "raw", renamed.name);
  const p = core.readPrepared(r);
  check("edited, renamed, then undone: the model under the new name", fs.existsSync(path.join(r, `${renamed.name}.glb`)) && p.materials.every((m) => m.startsWith(`${renamed.name}_`)), p.materials.join(", "));
}

// ---- a real prop through Blender and back, unchanged --------------------------------------------------------
const real = opt("--item");
if (real) {
  const copy = path.join(core.deskDir(), path.basename(real));
  fs.cpSync(real, copy, { recursive: true });
  const rname = path.basename(real, ".prop.asset");
  const rraw = path.join(copy, "source", "raw", rname);
  const was = core.readPrepared(rraw);
  console.log(`\n${path.basename(real)} (a copy)`);
  const f = await core.editFiles(copy);
  const s = await io.read(f.start);
  const startTris = s.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
  const lod1 = was.submeshes.filter((x) => x.lod === 1).reduce((n, x) => n + x.triangles, 0);
  check("the back faces prepare added are left out of what Blender opens", startTris < lod1, `${startTris.toLocaleString("en-US")} of ${lod1.toLocaleString("en-US")} triangles`);
  check("the painted glow is left out of what Blender opens", s.getRoot().listMaterials().every((m) => !m.getEmissiveTexture()));
  t0 = Date.now();
  const said = session(f, "pass");
  check("opened and saved in Blender", said.some((l) => l.startsWith("EDGEfab: saved")), said.join(" | "));
  const took = await core.takeEdit(copy, f.saved, { version: "check", blender, report: report(f) });
  console.log(`     ${((Date.now() - t0) / 1000).toFixed(1)} s. ${took.said.join(" ")}`);
  check("its parts kept", took.parts.now.join(",") === was.parts.map((x) => x.name).join(",") && !took.parts.added.length && !took.parts.gone.length, took.parts.now.join(", "));
  check("its size kept (within 2 mm)", Math.abs(took.prepared.size.height - was.size.height) < 0.002 && Math.abs(took.prepared.size.width - was.size.width) < 0.002 && Math.abs(took.prepared.size.depth - was.size.depth) < 0.002, `${was.size.height.toFixed(3)} m → ${took.prepared.size.height.toFixed(3)} m`);
  let worst = 0;
  for (const part of was.parts.map((x) => x.name)) worst = Math.max(worst, off(await bounds(took.prepared.view, part), await bounds(was.view, part)));
  check("every part where it was (within 2 mm)", worst < 0.002, mm(worst));
  const painted = was.glow.filter((g) => g.painted).map((g) => `${g.material}:${g.strength}`).sort().join(",");
  check("its painted glow kept", took.prepared.glow.filter((g) => g.painted).map((g) => `${g.material}:${g.strength}`).sort().join(",") === painted, painted);
  // EDGEweb's run, 2026-11-29: the notes said "Turned half round" and lost the size it was scaled to.
  const turned = (n) => n.filter((x) => x.startsWith("Turned "));
  const scaledTo = (n) => n.filter((x) => x.startsWith("Scaled to "));
  check("its notes keep where it came from (its facing turn and size)", turned(took.prepared.notes).join() === turned(was.notes).join() && scaledTo(took.prepared.notes).join() === scaledTo(was.notes).join(), [...turned(took.prepared.notes), ...scaledTo(took.prepared.notes)].join(" ") || "none");
  // F3d's checks after a save: nothing to say about a prop that came back as it was (parts apart before stay unsaid).
  check("EDGEfab's checks after the save find nothing", took.checks.length === 0, took.checks.join(" "));
  const tris = took.prepared.submeshes.filter((x) => x.lod === 1).reduce((n, x) => n + x.triangles, 0);
  check("level of detail 1 within 2% of its triangles (back faces again)", Math.abs(tris - lod1) <= lod1 * 0.02, `${lod1.toLocaleString("en-US")} → ${tris.toLocaleString("en-US")}`);
  let samePixels = 0, colors = 0;
  for (const t of was.textures.filter((x) => x.slot === "baseColor" && /\.png$/i.test(x.file))) {
    const now = took.prepared.textures.find((x) => x.material === t.material && x.slot === "baseColor");
    if (!now) continue;
    colors++;
    const a = readPng(fs.readFileSync(t.file)), b = readPng(fs.readFileSync(now.file));
    if (a.width === b.width && Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0) samePixels++;
  }
  check("its color textures the same pixels", samePixels === colors, `${samePixels} of ${colors} (PNG)`);
  await core.undoEdit(copy, { version: "check" });
  check("Undo puts it back", core.readPrepared(rraw).submeshes.map((x) => x.triangles).join() === was.submeshes.map((x) => x.triangles).join());
}

// ---- into a project, before and after an edit ---------------------------------------------------------------
if (args.includes("--add")) {
  const proj = path.join(data, "proj");
  fs.mkdirSync(path.join(proj, "source", "archive"), { recursive: true });
  fs.mkdirSync(path.join(proj, "source", "raw"), { recursive: true });
  const crate = (await core.makeModel({ from: "file", file: path.join(src, "crate.blend") }, { version: "check", blender })).folder;
  console.log(`\nAdd to Project, before and after an edit: ${proj}`);
  const bridge = await core.startBridge();
  try {
    const a1 = await core.addToProject({ item: crate, project: core.projectFolders(proj), call: bridge.call });
    check("added before the edit", a1.materials.length === 5 && a1.materials.every((x) => x.applied), `${a1.materials.length} materials`);
    const f = await core.editFiles(crate);
    session(f, `
bpy.ops.mesh.primitive_cube_add(size=0.1, location=(0, 0, 0.98))
o = bpy.context.active_object
o.name = "handle"
m = bpy.data.materials.new("handle")
if bpy.app.version < (5, 0, 0): m.use_nodes = True
o.data.materials.append(m)
`);
    await core.takeEdit(crate, f.saved, { version: "check", blender, report: report(f) });
    const a2 = await core.addToProject({ item: crate, project: core.projectFolders(proj), call: bridge.call });
    console.log(`     kept: ${a2.kept.length}, materials: ${a2.materials.length}`);
    check("added again: the handle's material made, the others' kept", a2.materials.length === 6 && a2.kept.length >= 1, `${a2.kept.length} kept of ${a2.materials.length}`);
    check("added again: every part has its own material on the mesh", a2.materials.every((x) => x.applied));
  } catch (e) {
    check("Add to Project before and after an edit", false, e.message);
  } finally {
    bridge.client.stop();
  }
}

console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${data})`);
process.exit(failed ? 1 : 0);
