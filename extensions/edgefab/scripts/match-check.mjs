// GM6a, Match Materials (docs/testing.md, "GM6: Match Materials"): a crate made here in three parts, a painted body with
// a seam in its normal map, a label that is a picture, and a strip that glows. The pass matches the body and keeps the
// other two, says each step, can be stopped and undone, matches a named picture all the same, and Add to Project builds
// the match again with the body's own shapes kept. Needs REDbridge and the game's files, not the game running, and a
// build with EDGEmat's Match a picture: npm run build:edgemat until edgemat-core 0.6 is on npm.
// Usage: node scripts/match-check.mjs [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-match-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- the words, without the game ----------------------------------------------------------------------------------
check("a part's own name says its kind", core.kindsFor("wooden_planks", ["a steel crate"]) === "wood");
check("else what the prop was asked for as", core.kindsFor("body", ["a steel crate"]) === "metal paint");
check("else metal, paint and plastic, never cloth", core.kindsFor("body", ["a cyberpunk vending machine"]) === "metal paint plastic");
const kept = (v, lit = 0, chosen, pic = true, all = false) => core.whyKept({ variation: v, chosen }, lit, pic, all);
const steel = { kind: "surface", title: "steel" };
check("a plain painted part is matched, a picture, a light and a hand's choice are kept", !kept(0.24) && /picture/.test(kept(0.45)) && /glows/.test(kept(0.2, 0.05)) && /already \(steel/.test(kept(0.2, 0, steel)) && /plain color/.test(kept(0, 0, undefined, false)));
check("Replace All: a part with a game material is matched again, a picture without one still kept", !kept(0.2, 0, steel, true, true) && !kept(0.45, 0.05, steel, true, true) && /picture/.test(kept(0.45, 0, undefined, true, true)));
if (!core.canMatch()) {
  console.log("This build has no Match a picture (edgemat-core before 0.6): the rest needs npm run build:edgemat.");
  process.exit(failed ? 1 : 0);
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
let made = await core.makeModel({ from: "file", file: glb }, { version: "check" });
const raw = () => path.join(made.folder, "source", "raw", made.name);
const by = (rows, p) => rows.find((r) => r.part === p);
const bridge = await core.startBridge();
try {
  // ---- the pass ----------------------------------------------------------------------------------------------------
  const steps = [], drawn = [];
  let t = Date.now();
  const r = await core.matchMaterials({ item: made.folder, call: bridge.call, onRow: (row) => steps.push(`${row.part} ${row.state} ${row.step ?? ""}`), onDrawn: (m, d) => void drawn.push([m, !!d.baseColor]) });
  const body = by(r.rows, "body"), label = by(r.rows, "label"), strip = by(r.rows, "strip");
  check("the body is matched, the label and the light kept with why", body?.state === "done" && label?.state === "kept" && /picture/.test(label.why) && strip?.state === "kept" && /glows/.test(strip.why), `${body?.made ?? body?.why}; ${((Date.now() - t) / 1000).toFixed(1)} s`);
  check("in a kind a crate is made of", body?.choice?.regions.every((x) => /materials\\(metal|paint|plastic)/i.test(x.surface)), body?.choice?.regions.map((x) => x.surface).join(", "));
  check("each step said, and the part handed over drawn", steps.filter((s) => s.startsWith("body working")).length >= 4 && drawn.length === 1 && drawn[0][1]);
  const chosen = core.readPartMaterials(raw()).parts.crate_body;
  check("kept on the Desk as a recipe of the game's own surfaces", chosen?.kind === "match" && !JSON.stringify(chosen).includes("edgemat\\\\") && core.canUndoMatch(raw()));
  const view = await new NodeIO().read(r.view);
  const names = Object.fromEntries(view.getRoot().listMaterials().map((m) => [m.getName(), m.getBaseColorTexture()?.getName()]));
  check("the view wears it, the others their own pictures", names.crate_body === "crate_body_game_color" && !/game/.test(names.crate_label ?? ""));
  check("no bench left behind", !fs.readdirSync(path.join(data, "bench")).length);

  // ---- into a project: built again, its shapes kept ------------------------------------------------------------------
  const proj = path.join(data, "proj");
  for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(proj, "source", d), { recursive: true });
  const added = await core.addToProject({ item: made.folder, project: core.projectFolders(proj), call: bridge.call });
  const mi = added.gameMaterials?.crate_body?.mi;
  const miJson = mi ? JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(proj, "source", "archive", ...mi.split("\\")) })).json) : undefined;
  const values = miJson?.Data.RootChunk.values ?? [];
  const normal = values.find((v) => v.GlobalNormal)?.GlobalNormal.DepotPath.$value;
  check("Add to Project builds the match", !!mi && values.some((v) => v.MultilayerSetup), added.notes.filter((n) => /body/.test(n)).join(" | "));
  check("with the body's own normal map under it, in the project", !!normal && fs.existsSync(path.join(proj, "source", "archive", ...normal.split("\\"))), normal);

  // ---- a named picture, undo, stop, rename ---------------------------------------------------------------------------
  const forced = await core.matchMaterials({ item: made.folder, call: bridge.call, parts: ["label"], partWords: { label: "plastic" } });
  check("a picture named is matched all the same, with the words given for it", by(forced.rows, "label").state === "done" && by(forced.rows, "label").choice.regions.length > 1 && by(forced.rows, "label").choice.regions.every((x) => /plastic/i.test(x.surface)), by(forced.rows, "label").made ?? by(forced.rows, "label").why);
  // One part back on its own picture (GM6b's row button): the other stays drawn, with nothing drawn anew.
  const wornBefore = await core.wornMaterials(raw());
  await core.keepOwnPicture(made.folder, "label");
  const wornNow = await core.wornMaterials(raw());
  const own = await new NodeIO().read(core.partMaterialsView(raw()));
  const ownNames = Object.fromEntries(own.getRoot().listMaterials().map((m) => [m.getName(), m.getBaseColorTexture()?.getName()]));
  check("a part back on its own picture, the other still in its game material", Object.keys(wornBefore).sort().join() === "crate_body,crate_label" && Object.keys(wornNow).join() === "crate_body" && !!wornNow.crate_body.roughness && ownNames.crate_body === "crate_body_game_color" && !/game/.test(ownNames.crate_label ?? ""));
  check("Undo puts back what was there before that pass", (await core.undoMatch(made.folder))?.draw === false && !!(await core.wornMaterials(raw())).crate_body && Object.keys(core.readPartMaterials(raw()).parts).join() === "crate_body" && !core.canUndoMatch(raw()));
  const stop = new AbortController();
  stop.abort();
  const none = await core.matchMaterials({ item: made.folder, call: bridge.call, signal: stop.signal, replaceAll: true });
  check("stopped before a part: nothing changed", none.stopped && by(none.rows, "body").state === "stopped" && !core.canUndoMatch(raw()));
  // ---- kept, replaced, locked --------------------------------------------------------------------------------------
  const again = await core.matchMaterials({ item: made.folder, call: bridge.call });
  check("a second press leaves the part that has a game material", by(again.rows, "body").state === "kept" && by(again.rows, "body").keeps === "material" && !core.canUndoMatch(raw()));
  const setOn = () => core.readPartMaterials(raw()).parts.crate_body?.set;
  const first = setOn();
  const all = await core.matchMaterials({ item: made.folder, call: bridge.call, replaceAll: true });
  check("with Replace All it is matched again", by(all.rows, "body").state === "done" && setOn() !== first);
  core.lockPart(made.folder, "body", true);
  core.lockPart(made.folder, "label", true);
  const second = setOn();
  const lockedAll = await core.matchMaterials({ item: made.folder, call: bridge.call, replaceAll: true });
  const lockedNamed = await core.matchMaterials({ item: made.folder, call: bridge.call, parts: ["body"] });
  check("locked, it stays with Replace All and when named", [lockedAll, lockedNamed].every((r) => by(r.rows, "body").keeps === "lock") && setOn() === second);
  const refused = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };
  check("and its own picture is refused, by hand too", /locked/.test(await refused(() => core.keepOwnPicture(made.folder, "body"))) && /locked/.test(await refused(() => core.choosePartMaterial({ item: made.folder, part: "body" }))));
  check("Undo leaves a locked part's material", !!(await core.undoMatch(made.folder)) && setOn() === second && core.readPartMaterials(raw()).locked?.length === 2);
  core.lockPart(made.folder, "body", false);
  await core.keepOwnPicture(made.folder, "body");
  check("a part locked on its own picture stays locked when no part has a game material", core.readPartMaterials(raw()).locked?.join() === "crate_label" && !Object.keys(core.readPartMaterials(raw()).parts).length);
  await core.matchMaterials({ item: made.folder, call: bridge.call });
  const renamed = await core.renameItem(made.folder, "Steel box", { version: "check" });
  made = { ...made, folder: renamed.folder, name: renamed.name };
  check("Rename carries it, with its mask and the locks", core.readPartMaterials(raw()).parts.steel_box_body?.kind === "match" && core.readPartMaterials(raw()).locked?.join() === "steel_box_label" && fs.existsSync(path.join(raw(), "game_materials", "used", "steel_box_body.png")));
  t = Date.now();
  const shown = await core.showPartMaterials({ item: made.folder, call: bridge.call });
  check("the view drawn again from the recipe", shown?.drawn.join() === "steel_box_body", `${((Date.now() - t) / 1000).toFixed(1)} s ${shown?.notes.join(" | ")}`);
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
