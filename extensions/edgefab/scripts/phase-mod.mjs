// Makes the test mod for F3's and FM's phase tests in the game (docs/testing.md, "F3 and FM: the phase tests"): a crate
// from a .blend with a clean and a rusty look, the same crate from an FBX, the game's air conditioner as a copy with a
// rusty look, and a prop of 27 parts, each added to one project as a modder does it, then packed in its tests folder.
// Needs Blender, REDbridge and the game's files (not the game running). Writes only to the project folder given, which it
// makes or knows by its own .cpmodproj, and to a scratch Desk; never the game folder.
// Usage (after npm run build): node scripts/phase-mod.mjs --edgemat <edgemat core .cjs> --project <folder>
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (!opt("--edgemat") || !opt("--project")) {
  console.log("Pass --edgemat <a bundle of EDGEmat's core> and --project <folder>.");
  process.exit(2);
}
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-phase-mod-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const edgemat = require(path.resolve(opt("--edgemat")));
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- the project ---------------------------------------------------------------------------------------------
const Mod = "edgefab_phase";
const dir = path.resolve(opt("--project"));
const own = path.join(dir, `${Mod}.cpmodproj`);
if (fs.existsSync(dir) && fs.readdirSync(dir).length && !fs.existsSync(own)) throw new Error(`${dir} holds something else.`);
for (const d of ["source/archive", "source/raw", "tests"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
fs.writeFileSync(own, `<?xml version="1.0" encoding="utf-8"?>\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <Name>${Mod}</Name>\n  <ModName>${Mod}</ModName>\n  <Version>1.0.0</Version>\n</CP77Mod>\n`);
const project = core.projectFolders(dir);
const inArchive = (gamePath) => path.join(project.archive, ...gamePath.split("\\"));

// ---- a prop of 27 parts: a dark wall and 26 balls on its front, each a color of its own, round enough for lighter levels
function ball([x, y, z], r, across = 40, down = 24) {
  const p = [], n = [], uv = [], idx = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    const a = (i / across) * 2 * Math.PI, b = (j / down) * Math.PI;
    const d = [Math.sin(b) * Math.cos(a), Math.cos(b), -Math.sin(b) * Math.sin(a)];
    p.push(x + d[0] * r, y + d[1] * r, z + d[2] * r); n.push(...d); uv.push(i / across, j / down);
  }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const a = j * (across + 1) + i, b = a + across + 1;
    if (j) idx.push(a, b, a + 1);
    if (j < down - 1) idx.push(a + 1, b, b + 1);
  }
  return { p, n, uv, idx };
}
function slab([w, h, d]) {
  const p = [], n = [], uv = [], idx = [];
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const nn = [0, 0, 0]; nn[ax] = s;
    const u = [0, 0, 0], v = [0, 0, 0]; u[(ax + 1) % 3] = s; v[(ax + 2) % 3] = 1;
    const at = p.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = [0, 1, 2].map((k) => nn[k] + u[k] * i + v[k] * j);
      p.push((c[0] * w) / 2, h / 2 + (c[1] * h) / 2, (c[2] * d) / 2); n.push(...nn); uv.push((i + 1) / 2, (j + 1) / 2);
    }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return { p, n, uv, idx };
}
const hue = (h) => [0, 8, 4].map((k) => { const q = (k + h * 12) % 12; return 0.5 - 0.5 * Math.max(-1, Math.min(q - 3, 9 - q, 1)); });
async function board(file) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const put = (name, g, color) => {
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
    const prim = doc.createPrimitive()
      .setAttribute("POSITION", acc("VEC3", new Float32Array(g.p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(g.n)))
      .setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(g.uv))).setIndices(acc("SCALAR", new Uint32Array(g.idx)))
      .setMaterial(doc.createMaterial(name).setBaseColorFactor([...color, 1]).setMetallicFactor(0).setRoughnessFactor(0.7));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  };
  put("wall", slab([3.2, 2.4, 0.3]), [0.05, 0.06, 0.08]);
  for (let i = 0; i < 26; i++) {
    const row = i < 7 ? 0 : i < 13 ? 1 : i < 20 ? 2 : 3, col = i - [0, 7, 13, 20][row], many = [7, 6, 7, 6][row];
    put(`ball_${String.fromCharCode(97 + i)}`, ball([(col - (many - 1) / 2) * 0.44, 2.1 - row * 0.6, 0.2], 0.17), hue(i / 26));
  }
  await new NodeIO().write(file, doc);
}

const V = { version: "check" };
const blender = await core.findBlender();
if (!blender) throw new Error("Blender not found.");
const src = path.join(data, "sources");
execFileSync(blender, ["--background", "--factory-startup", "--python", path.join(here, "blender-fixture.py"), "--", src], { stdio: "ignore", windowsHide: true });
const ownCache = edgemat.defaultCacheDir?.();
const libDir = ownCache && fs.existsSync(path.join(ownCache, "library.json")) && edgemat.loadLibrary(ownCache) ? ownCache : path.join(data, "edgemat-cache");

const bridge = await core.startBridge();
const json = async (gamePath) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(gamePath) })).json).Data.RootChunk;
const cname = (v) => (typeof v === "string" ? v : v?.$value);
const entities = [];
try {
  const layerPart = core.layerPartFrom(edgemat, bridge.client, project.archive, libDir);
  const add = async (item, what) => {
    const r = await core.addToProject({ item, project, mod: Mod, call: bridge.call, layerPart });
    for (const n of r.notes) console.log(`     note: ${n}`);
    check(`${what}: its mesh and entity in the project`, fs.existsSync(inArchive(r.mesh)) && fs.existsSync(inArchive(r.entity)), r.entity);
    entities.push(r.entity, ...r.looks.filter((l) => l.parts.length).map((l) => l.entity));
    return r;
  };
  const rusty = async (r, what) => {
    const look = r.looks[0];
    check(`${what}: the rusty look carried in`, r.looks.length === 1 && look.parts.length === 1 && !look.skipped.length && fs.existsSync(inArchive(look.entity)), look ? `${look.appearance}, ${look.parts.join(", ")}${look.skipped.map((s) => `; ${s.part}: ${s.why}`).join("")}` : "none");
    const names = ((await json(r.mesh)).appearances ?? []).map((a) => cname(a.Data.name));
    check(`${what}: the clean look kept beside it`, names.length > 1 && names.includes(look.appearance), names.join(", "));
  };

  const blend = await core.makeModel({ from: "file", file: path.join(src, "crate.blend"), name: "crate_blend" }, { ...V, blender });
  const bodyOf = (item, name) => core.readPrepared(path.join(item, "source", "raw", name)).materials.find((m) => /body/.test(m));
  await core.weatherPart({ item: blend.folder, part: bodyOf(blend.folder, blend.name), recipes: ["rusty-edges", "rust-streaks"], look: "rusty", base: "painted-metal", ...V });
  await rusty(await add(blend.folder, "from the .blend"), "from the .blend");

  const fbx = await core.makeModel({ from: "file", file: path.join(src, "crate.fbx"), name: "crate_fbx" }, { ...V, blender });
  await add(fbx.folder, "from the FBX");

  const mesh = (await core.findGameMeshes(bridge.call, "rich_airconditioner_a"))[0];
  const gamePath = typeof mesh === "string" ? mesh : mesh.path ?? mesh.mesh;
  const ac = await core.openGameMesh({ mesh: gamePath, call: bridge.call, ...V });
  const game = core.readGame(path.join(ac.folder, "source", "raw", ac.name));
  const layered = game.parts.find((p) => p.kind === "layered");
  await core.weatherPart({ item: ac.folder, part: layered.name ?? layered.material, recipes: ["rusty-edges", "rust-streaks"], look: "rusty", ...V });
  await rusty(await add(ac.folder, "the game's air conditioner"), "the game's air conditioner");
  console.log(`     the game's own, to put beside it: ${gamePath}`);

  const file = path.join(data, "board27.glb");
  await board(file);
  const many = await core.makeModel({ from: "file", file, name: "board27" }, V);
  const prepared = core.readPrepared(path.join(many.folder, "source", "raw", many.name));
  check("27 parts on the Desk", prepared.materials.length === 27, `${prepared.materials.length}`);
  const b = await add(many.folder, "the prop of 27 parts");
  const levels = {};
  for (const c of (await json(b.mesh)).renderResourceBlob?.Data?.header?.renderChunkInfos ?? []) (levels[c.lodMask] ??= []).push(c.numIndices / 3);
  check("its 27 parts at 3 levels of detail, each lighter", Object.values(levels).length === 3 && Object.values(levels).every((l) => l.length === 27), Object.entries(levels).map(([k, l]) => `${k}: ${l.length} parts, ${l.reduce((x, y) => x + y, 0)} triangles`).join("; "));

  if (!failed) {
    await bridge.call("project.pack", { dir: project.archive, outDir: path.join(dir, "tests", Mod, "archive", "pc", "mod"), modName: Mod });
    const packed = path.join(dir, "tests", Mod, "archive", "pc", "mod", `${Mod}.archive`);
    check("packed", fs.existsSync(packed), packed);
  }
  console.log(`\n${entities.join("\n")}`);
} catch (e) {
  check("made", false, e.stack ?? e.message);
} finally {
  bridge.client.stop();
}
console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch Desk: ${data})`);
process.exit(failed ? 1 : 0);
