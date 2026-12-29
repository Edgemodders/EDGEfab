// FMa into the project (docs/testing.md, "FMa: a weathered look into the project"): a crate weathered on the Desk, then
// Add to Project with EDGEmat's layerPart: the masks become an .mlmask, the body a layered material in a new appearance,
// the look its own entity, the default look as it was. A part on its own painted texture with no base surface is left
// as it is, and says why. Then Add to Library carries the look into the Library's item, and the Library's Add to
// Project brings it into a second project. Needs REDbridge and the game's files (not the game running).
// layerPart comes from an edgemat-core with it: --edgemat <a bundle of EDGEmat's core> until 0.4.0 is on npm. EDGEmat's
// Game Materials library is read from its cache (%LOCALAPPDATA%\EDGEmat) when there is one, else built in the scratch folder.
// Usage (after npm run build): node scripts/look-add-check.mjs --edgemat <edgemat core .cjs>
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-look-add-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

const bundle = opt("--edgemat");
if (!bundle) {
  console.log("Pass --edgemat <a bundle of EDGEmat's core with layerPart>.");
  process.exit(2);
}
const edgemat = require(path.resolve(bundle));
check("this edgemat-core has layerPart", typeof edgemat.layerPart === "function");

// ---- a crate on the Desk: a body and a box on its top, each its own part -------------------------------------
function box(cx, cy, cz, sx, sy, sz) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  const faces = [
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
    [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
  ];
  const p = [], uv = [], idx = [];
  faces.forEach((q, f) => {
    const col = f % 3, row = Math.floor(f / 3), pad = 0.02;
    const u0 = col / 3 + pad, u1 = (col + 1) / 3 - pad, v0 = row / 2 + pad, v1 = (row + 1) / 2 - pad;
    const quv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    const base = p.length / 3;
    q.forEach((c, i) => { p.push(...c); uv.push(...quv[i]); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return { p, uv, idx };
}
function mesh(doc, name, b, color) {
  const buf = doc.getRoot().listBuffers()[0];
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.p)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(b.uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(b.idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial(name).setBaseColorFactor(color));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}
const doc = new Document();
doc.createBuffer();
const scene = doc.createScene();
scene.addChild(mesh(doc, "body", box(0, 0.4, 0, 1.0, 0.8, 0.6), [0.55, 0.6, 0.62, 1]));
scene.addChild(mesh(doc, "topbox", box(0, 0.925, 0, 0.6, 0.25, 0.4), [0.3, 0.35, 0.5, 1]));
const fixture = path.join(data, "crate.glb");
await new NodeIO().write(fixture, doc);
const made = await core.makeModel({ from: "file", file: fixture }, { version: "check" });

// The body over bare steel; the box on top with no base (it wears its own color, so it can't take layers).
await core.weatherPart({ item: made.folder, part: "body", recipes: ["rusty-edges", "grime"], look: "rusty", base: "steel", version: "check" });
await core.weatherPart({ item: made.folder, part: "topbox", recipes: ["dust"], look: "rusty", version: "check" });
const record = core.readWeather(path.join(made.folder, "source", "raw", made.name));
check("the base surface recorded as the game's path", record.looks[0].parts.crate_body.base === "base\\surfaces\\materials\\metal\\steel\\steel_bare_01_300.mltemplate", record.looks[0].parts.crate_body.base);

// ---- Add to Project ------------------------------------------------------------------------------------------
const proj = path.join(data, "proj");
fs.mkdirSync(path.join(proj, "source", "archive"), { recursive: true });
fs.mkdirSync(path.join(proj, "source", "raw"), { recursive: true });
const folders = core.projectFolders(proj);
const ownCache = edgemat.defaultCacheDir?.();
const libDir = ownCache && fs.existsSync(path.join(ownCache, "library.json")) && edgemat.loadLibrary(ownCache) ? ownCache : path.join(data, "edgemat-cache");
console.log(`     EDGEmat's library: ${libDir === ownCache ? "its own cache (read only)" : "built in the scratch folder"}`);
const bridge = await core.startBridge();
const inArchive = (gamePath) => path.join(proj, "source", "archive", ...gamePath.split("\\"));
const json = async (gamePath) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(gamePath) })).json).Data.RootChunk;
const cname = (v) => (typeof v === "string" ? v : v?.$value);
try {
  // Without EDGEmat's layerPart: the prop goes in, its look says why it didn't.
  const plain = await core.addToProject({ item: made.folder, project: folders, call: bridge.call });
  check("without layerPart: the look stays on the Desk, and says why", plain.looks.length === 1 && plain.looks[0].parts.length === 0 && /EDGEmat/.test(plain.looks[0].skipped[0]?.why ?? ""), plain.looks[0]?.skipped.map((s) => s.why).join("; "));
  check("without layerPart: no look entity", !fs.existsSync(inArchive(plain.looks[0].entity)));

  const layerPart = core.layerPartFrom(edgemat, bridge.client, folders.archive, libDir);
  let t0 = Date.now();
  const r = await core.addToProject({ item: made.folder, project: folders, call: bridge.call, layerPart });
  console.log(`     ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const n of r.notes) console.log(`     note: ${n}`);
  const look = r.looks[0];
  check("the look carried in, as crate_rusty", look?.appearance === "crate_rusty" && look.parts.join(",") === "crate_body", look ? `${look.appearance}: ${look.parts.join(", ")}` : "none");
  check("the box on top left as it is, saying it needs a base surface", look?.skipped.length === 1 && look.skipped[0].part === "crate_topbox" && /base surface/.test(look.skipped[0].why), look?.skipped.map((s) => `${s.part}: ${s.why}`).join("; "));
  const maskPath = `${r.mesh.slice(0, r.mesh.lastIndexOf("\\"))}\\weathering\\rusty\\crate_body.mlmask`;
  check("the .mlmask in the project", fs.existsSync(inArchive(maskPath)), maskPath);
  const skippedMask = maskPath.replace(/crate_body\.mlmask$/, "crate_topbox.mlmask");
  check("no mask left for the box on top, which stays as it is", !fs.existsSync(inArchive(skippedMask)) && !r.files.some((f) => /crate_topbox(\.masklist|\.mlmask|_layers)/i.test(f)), skippedMask);
  check("the look's own entity", fs.existsSync(inArchive(look.entity)), look.entity);

  const m = await json(r.mesh);
  const apps = (m.appearances ?? []).map((a) => a.Data);
  const app = apps.find((a) => cname(a.name) === "crate_rusty");
  const entries = (m.materialEntries ?? []).map((e) => cname(e.name));
  check("the mesh keeps its default look and has the new one", apps.some((a) => cname(a.name) === "default") && !!app, apps.map((a) => cname(a.name)).join(", "));
  const layered = edgemat.layeredEntryName ? edgemat.layeredEntryName("crate_body", "crate_rusty") : "crate_body_crate_rusty";
  const chunks = (app?.chunkMaterials ?? []).map(cname);
  check("in the new look the body wears its layered entry, the box its own", chunks.includes(layered) && chunks.includes("crate_topbox"), chunks.join(", "));
  const defChunks = (apps.find((a) => cname(a.name) === "default")?.chunkMaterials ?? []).map(cname);
  check("the default look as it was", defChunks.includes("crate_body") && !defChunks.includes(layered), defChunks.join(", "));
  check("the layered entry in the mesh", entries.includes(layered), entries.join(", "));

  // Its .mi names the mask and a setup of three layers: steel, rust, grime.
  const miFile = r.files.find((f) => /\.mi$/i.test(f) && /crate_rusty/i.test(f));
  const mi = miFile && JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(proj, miFile) })).json).Data.RootChunk;
  const values = mi?.values ?? [];
  const maskRef = values.map((v) => v.MultilayerMask?.DepotPath?.$value).find(Boolean);
  const setupRef = values.map((v) => v.MultilayerSetup?.DepotPath?.$value).find(Boolean);
  check("its .mi on multilayered.mt names the mask", cname(mi?.baseMaterial?.DepotPath) === "engine\\materials\\multilayered.mt" && maskRef?.toLowerCase() === maskPath.toLowerCase(), `${miFile}: ${maskRef}`);
  const setup = setupRef && (await json(setupRef));
  const layers = setup?.layers ?? [];
  const surfaces = layers.map((l) => cname(l.material?.DepotPath) ?? "");
  check(
    "its setup: bare steel, then rust, then grime",
    layers.length === 3 && /steel_bare/.test(surfaces[0]) && /rust_thick_rough/.test(surfaces[1]) && /grime_film/.test(surfaces[2]),
    surfaces.map((s) => s.split("\\").pop()).join(" | "),
  );
  const ent = await json(look.entity);
  const comp = (ent.components ?? [])[0];
  check("the look's entity shows that appearance", cname(comp?.meshAppearance) === "crate_rusty", cname(comp?.meshAppearance));

  // Adding again: the same look, replaced in place, not doubled.
  t0 = Date.now();
  const again = await core.addToProject({ item: made.folder, project: folders, call: bridge.call, layerPart });
  const m2 = await json(again.mesh);
  const names2 = (m2.appearances ?? []).map((a) => cname(a.Data.name));
  check("adding again: one crate_rusty, the default kept", names2.filter((n) => n === "crate_rusty").length === 1 && names2.includes("default"), `${names2.join(", ")} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const rec = JSON.parse(fs.readFileSync(again.record, "utf8"));
  check("the record lists the look", rec.looks?.[0]?.appearance === "crate_rusty" && rec.looks[0].entity === look.entity);

  // ---- Add to Library carries the look, and the Library's Add to Project brings it along ------------------------
  const root = path.join(data, "library");
  fs.mkdirSync(root, { recursive: true });
  t0 = Date.now();
  const lib = await core.addToLibrary({
    item: made.folder, root, modder: "look_check", call: bridge.call, tool: "EDGEfab check",
    layerPartFor: (p) => core.layerPartFrom(edgemat, bridge.client, p.archive, libDir),
  });
  console.log(`     Add to Library ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const llook = lib.looks[0];
  check("Add to Library: the look went in, the box on top left with why", llook?.appearance === "crate_rusty" && llook.parts.join(",") === "crate_body" && llook.skipped.length === 1, llook ? `${llook.appearance}: ${llook.parts.join(", ")}; ${llook.skipped.map((s) => s.part).join(", ")}` : "none");
  const inItem = (gamePath) => path.join(lib.folder, "source", "archive", ...gamePath.split("\\"));
  check("Add to Library: the look's entity, mask and layered material in the item", fs.existsSync(inItem(llook.entity)) && fs.existsSync(inItem(`${lib.main.slice(0, lib.main.lastIndexOf("\\"))}\\weathering\\rusty\\crate_body.mlmask`)), llook.entity);
  const lmesh = JSON.parse((await bridge.call("cr2w.fileToJson", { file: inItem(lib.main.replace(/\.ent$/, ".mesh")) })).json).Data.RootChunk;
  check("Add to Library: the item's mesh has crate_rusty and default", ["default", "crate_rusty"].every((n) => (lmesh.appearances ?? []).some((a) => cname(a.Data.name) === n)), (lmesh.appearances ?? []).map((a) => cname(a.Data.name)).join(", "));

  const proj2 = path.join(data, "proj2");
  fs.mkdirSync(path.join(proj2, "source", "archive"), { recursive: true });
  fs.mkdirSync(path.join(proj2, "source", "raw"), { recursive: true });
  const fromLib = core.addFromLibrary(core.readAsset(root, lib.folder), core.projectFolders(proj2), root);
  const inProj2 = (gamePath) => path.join(proj2, "source", "archive", ...gamePath.split("\\"));
  check("the Library's Add to Project: the look's entity in the project", fs.existsSync(inProj2(llook.entity)), `${fromLib.entity}; ${llook.entity}`);
  check("the Library's Add to Project names the look", fromLib.looks?.length === 1 && fromLib.looks[0].name === "rusty" && fromLib.looks[0].entity === llook.entity, JSON.stringify(fromLib.looks));
  check("no mask for the box on top in the Library item either", !fs.existsSync(inItem(`${lib.main.slice(0, lib.main.lastIndexOf("\\"))}\\weathering\\rusty\\crate_topbox.mlmask`)));

  // Without EDGEmat: the item goes in all the same, the look stays on the Desk and says why.
  const bare = await core.addToLibrary({ item: made.folder, root, modder: "look_check", call: bridge.call, tool: "EDGEfab check" });
  check("Add to Library without EDGEmat: updated, the look says why", bare.updated && bare.looks[0]?.parts.length === 0 && /EDGEmat/.test(bare.looks[0]?.skipped[0]?.why ?? ""), `v${bare.version}: ${bare.looks[0]?.skipped[0]?.why}`);

  // ---- a dark part on painted metal keeps its own color, not the surface's white (EDGEweb's run, 2026-12-29) ------
  const dark = new Document();
  dark.createBuffer();
  dark.createScene().addChild(mesh(dark, "shell", box(0, 0.4, 0, 1.0, 0.8, 0.6), [0.02, 0.03, 0.045, 1]));
  const darkFile = path.join(data, "locker.glb");
  await new NodeIO().write(darkFile, dark);
  const locker = await core.makeModel({ from: "file", file: darkFile }, { version: "check" });
  const part = core.readPrepared(path.join(locker.folder, "source", "raw", locker.name)).materials[0];
  let refused = "";
  try {
    await core.weatherPart({ item: locker.folder, part, recipes: ["grime"], look: "worn", base: "zorbium glass", version: "check" });
  } catch (e) {
    refused = e.message;
  }
  check("a base that fits no game surface is refused at once, naming the usual ones", /zorbium/.test(refused) && /Painted metal \(paint\)/.test(refused), refused);
  check("and no look is left of it", core.readWeather(path.join(locker.folder, "source", "raw", locker.name)).looks.length === 0);
  await core.weatherPart({ item: locker.folder, part, recipes: ["rusty-edges"], look: "worn", base: "painted-metal", version: "check" });
  await core.weatherPart({ item: locker.folder, part, recipes: ["rusty-edges"], look: "bare", base: "steel", version: "check" });
  const lookOf = (n) => core.readWeather(path.join(locker.folder, "source", "raw", locker.name)).looks.find((l) => l.appearance.endsWith(n));
  check("'painted-metal' is Painted metal", /paint_thick_01_300/.test(lookOf("_worn").parts[part].base), lookOf("_worn").parts[part].base);
  const d = await core.addToProject({ item: locker.folder, project: folders, call: bridge.call, layerPart });
  for (const n of d.notes) console.log(`     note: ${n}`);
  const library = edgemat.loadLibrary(libDir);
  const layer0 = async (n) => {
    const file = d.files.find((f) => /\.mlsetup$/i.test(f) && f.includes(n));
    const l = JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(proj, file) })).json).Data.RootChunk.layers[0];
    const info = edgemat.describeSurface(edgemat.findSurface(library, cname(l.material.DepotPath)).template ?? { path: "", colors: [] });
    return { surface: cname(l.material.DepotPath), color: cname(l.colorScale), own: info.defaultColor?.name, rgb: info.colors.find((c) => c.name === cname(l.colorScale))?.rgb };
  };
  const w = await layer0("_worn"), b = await layer0("_bare");
  // A preset is in linear light; as it shows on a screen, 0 to 255.
  const light = (rgb) => rgb.reduce((q, v) => q + 255 * v ** (1 / 2.2), 0) / 3;
  check("the painted look's base is dark, as the part is, not the surface's own color", w.color !== w.own && !!w.rgb && light(w.rgb) > 25 && light(w.rgb) < 80, JSON.stringify(w));
  check("bare steel keeps its own", b.color === b.own || !b.own, JSON.stringify(b));
} catch (e) {
  check("Add to Project with a look", false, e.stack ?? e.message);
} finally {
  bridge.client.stop();
}

console.log(failed ? `${failed} failed` : "all passed");
console.log(`scratch: ${data}`);
process.exit(failed ? 1 : 0);
