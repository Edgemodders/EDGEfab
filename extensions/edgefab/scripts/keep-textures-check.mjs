// A second Add to Project keeps the textures that didn't change inside a changed material, and never mixes up the files
// of parts whose long names EDGEmat cuts to the same 40 letters (docs/testing.md, "Add to Project again"). A small model
// of four parts made here, so it takes seconds; keep-check.mjs does the rest on a real prop. Needs REDbridge and the
// game's files, not the game running.
// Usage (after npm run build): node scripts/keep-textures-check.mjs
import { createRequire } from "node:module";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-keep-textures-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const V = { version: "check" };

/** A picture in one color with a little noise, so no channel is one value all over. */
const picture = ([r, g, b], noise = 12) => {
  const png = new PNG({ width: 64, height: 64 });
  for (let i = 0; i < 64 * 64; i++) [r, g, b].forEach((v, k) => (png.data[i * 4 + k] = Math.max(0, Math.min(255, v + ((i * 7 + k * 5) % noise) - noise / 2)))), (png.data[i * 4 + 3] = 255);
  return PNG.sync.write(png);
};
const Colors = { body: [200, 30, 30], front: [30, 190, 40], left: [30, 50, 200], right: [210, 200, 40] };
async function model(name) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  Object.entries(Colors).forEach(([part, color], n) => {
    const P = [], N = [], U = [], I = [];
    const x = n * 0.4;
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const s of [-1, 1]) {
      const c = 3 - a - b, at = P.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0], q = [0, 0, 0];
        (p[a] = i * 0.15), (p[b] = j * 0.15), (p[c] = s * 0.15), (q[c] = s);
        P.push(p[0] + x, p[1] + 0.15, p[2]), N.push(...q), U.push((i + 1) / 2, (j + 1) / 2);
      }
      I.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => at + k));
    }
    const tex = (kind, c, noise) => doc.createTexture(`${part}_${kind}`).setImage(picture(c, noise)).setMimeType("image/png");
    const m = doc.createMaterial(part).setBaseColorTexture(tex("color", color)).setMetallicRoughnessTexture(tex("orm", [255, 60 + n * 40, 30 + n * 50])).setNormalTexture(tex("normal", [120 + n * 8, 128, 250], 6)).setMetallicFactor(1).setRoughnessFactor(1);
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(P))).setAttribute("NORMAL", acc("VEC3", new Float32Array(N))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(U))).setIndices(acc("SCALAR", new Uint16Array(I))).setMaterial(m))));
  });
  const file = path.join(data, `${name}.glb`);
  await new NodeIO().write(file, doc);
  return (await core.makeModel({ from: "file", file }, V)).folder;
}

const dir = path.join(data, "proj");
for (const d of ["source/archive", "source/raw"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
const project = core.projectFolders(dir);
const onDisk = (g) => path.join(project.archive, ...g.split("\\"));
const stamp = (g) => `${fs.statSync(onDisk(g)).mtimeMs}:${crypto.createHash("sha1").update(fs.readFileSync(onDisk(g))).digest("hex")}`;

const bridge = await core.startBridge();
try {
  const add = async (item, opts = {}) => {
    const t = Date.now();
    const r = await core.addToProject({ item, project, call: bridge.call, ...opts });
    return Object.assign(r, { took: (Date.now() - t) / 1000 });
  };
  const nameOf = (item) => path.basename(item, ".prop.asset");
  const values = async (mi) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: onDisk(mi) })).json).Data.RootChunk.values;
  const colorIn = async (mi) => (await values(mi)).map((v) => v.BaseColor?.DepotPath?.$value).find(Boolean);
  /** The color a part shows in the project: its mesh entry's .mi, that .mi's texture, that texture's middle. */
  const shows = async (r, material) => {
    const look = core.entryLooks(JSON.parse((await bridge.call("cr2w.fileToJson", { file: onDisk(r.mesh) })).json)).get(material);
    const xbm = await colorIn(look.base);
    const out = path.join(data, "seen.png");
    await bridge.call("texture.fileToPng", { file: onDisk(xbm), outFile: out });
    const p = PNG.sync.read(fs.readFileSync(out)), at = (32 * p.width + 32) * 4;
    return [...p.data.subarray(at, at + 3)];
  };
  const right = async (r, item, want = Colors) => {
    const wrong = [];
    for (const [part, c] of Object.entries(want)) {
      const got = await shows(r, `${nameOf(item)}_${part}`);
      if (Math.hypot(...got.map((v, i) => v - c[i])) > 40) wrong.push(`${part} is ${got.join(",")}`);
    }
    return wrong;
  };
  const texturesOf = (r, item, part) => r.materials.find((m) => m.name === `${nameOf(item)}_${part}`).textures;
  const suffix = (t) => /_([a-z]\d\d)\.xbm$/i.exec(t)[1];

  // ---- the names as usual ------------------------------------------------------------------------------------------------
  const kit = await model("kit");
  const raw = path.join(kit, "source", "raw", "kit");
  let r = await add(kit);
  check("a first add: four parts in their own colors", !(await right(r, kit)).length && r.kept.length === 0, `${r.took.toFixed(1)} s`);
  const before = Object.fromEntries(r.materials.flatMap((m) => [m.mi, ...m.textures].map((f) => [f, stamp(f)])));

  // A glow is only the .mi: every texture of the part stays.
  await core.paintedLightsGlow(kit, { amount: 0.5, strength: 3, version: "check" });
  r = await add(kit);
  const lit = r.materials.filter((m) => m.glow);
  const glowing = lit.map((m) => m.name);
  check("a glow painted on: the part's other textures are kept", lit.length > 0 && lit.every((m) => m.textures.filter((t) => suffix(t) !== "e01").every((t) => stamp(t) === before[t])) && lit.some((m) => m.textures.some((t) => suffix(t) === "e01")), `${glowing.join(", ")}; ${r.took.toFixed(1)} s`);
  const lights = Object.fromEntries(r.materials.flatMap((m) => m.textures.map((t) => [t, stamp(t)])));
  await core.setGlowStrength(kit, 8, { material: glowing[0], version: "check" });
  const miWas = stamp(lit[0].mi);
  r = await add(kit);
  check("another strength: only the .mi is written, the glow's own picture kept too", r.materials.flatMap((m) => m.textures).every((t) => stamp(t) === lights[t]) && stamp(lit[0].mi) !== miWas, `${r.took.toFixed(1)} s`);
  check("the message and the record know", r.texturesKept > 0 && r.notes.some((n) => /texture/.test(n) && /kept/.test(n)), r.notes.filter((n) => /kept/.test(n)).join(" | "));
  const record = JSON.parse(fs.readFileSync(r.record, "utf8"));
  check("the record still lists every texture, so the next add can clear them", r.materials.flatMap((m) => m.textures).every((t) => record.files.some((f) => f.replaceAll("/", "\\").toLowerCase().endsWith(t.toLowerCase()))));

  // One picture changed: that one texture.
  const repaint = async (item, part, color) => {
    const p = core.readPrepared(path.join(item, "source", "raw", nameOf(item)));
    const png = picture(color), material = `${nameOf(item)}_${part}`;
    fs.writeFileSync(p.textures.find((t) => t.material === material && t.slot === "baseColor").file, png);
    const doc = await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).read(p.view);
    doc.getRoot().listMaterials().find((m) => m.getName() === material).getBaseColorTexture().setImage(png).setMimeType("image/png");
    await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).write(p.view, doc);
  };
  const t1 = Object.fromEntries(r.materials.flatMap((m) => m.textures.map((t) => [t, stamp(t)])));
  await repaint(kit, "left", [240, 120, 20]);
  r = await add(kit);
  const changed = r.materials.flatMap((m) => m.textures).filter((t) => stamp(t) !== t1[t]);
  check("a new color picture: that texture alone is written", changed.length === 1 && suffix(changed[0]) === "d01" && !(await right(r, kit, { ...Colors, left: [240, 120, 20] })).length, `${changed.map((t) => path.win32.basename(t)).join(", ")}; ${r.took.toFixed(1)} s`);

  // Green the other way round is baked into the normal maps, and nothing else.
  const t2 = Object.fromEntries(r.materials.flatMap((m) => m.textures.map((t) => [t, stamp(t)])));
  r = await add(kit, { flipNormalGreen: false });
  const flipped = r.materials.flatMap((m) => m.textures).filter((t) => stamp(t) !== t2[t]);
  check("normal maps with green the other way: only they are made again", flipped.length === 4 && flipped.every((t) => suffix(t) === "n01"), flipped.map((t) => path.win32.basename(t)).join(", "));
  r = await add(kit, { textures: "remake" });
  check("Start Over makes every texture again", r.kept.length === 0 && r.materials.flatMap((m) => m.textures).every((t) => stamp(t) !== t2[t]));

  // A picture taken away leaves no texture behind.
  check("nothing of the last add is left lying", fs.readdirSync(path.dirname(onDisk(r.mesh))).filter((f) => f.endsWith(".xbm")).every((f) => r.materials.some((m) => m.textures.some((t) => path.win32.basename(t).toLowerCase() === f.toLowerCase()))));

  // ---- a long name: EDGEmat cuts each part's to the same 40 letters, and numbers them ---------------------------------------
  const long = await model("a_battered_vending_machine_from_the_docks");
  r = await add(long);
  check("a long name: a first add has every part in its own color", !(await right(r, long)).length && new Set(r.materials.map((m) => m.mi)).size === 4, r.materials.map((m) => path.win32.basename(m.mi)).join(", "));
  await repaint(long, "front", [240, 120, 20]);
  const t3 = Object.fromEntries(r.materials.flatMap((m) => m.textures.map((t) => [t, stamp(t)])));
  r = await add(long);
  const wrong = await right(r, long, { ...Colors, front: [240, 120, 20] });
  check("one part changed and added again: every part still in its own color", !wrong.length, wrong.join("; "));
  check("and only that texture is written", r.materials.flatMap((m) => m.textures).filter((t) => stamp(t) !== t3[t]).length === 1 && r.kept.length === 3, `kept ${r.kept.length}`);
  r = await add(long);
  check("nothing changed: all kept, all right", r.kept.length === 4 && !(await right(r, long, { ...Colors, front: [240, 120, 20] })).length);

  // Match Materials makes one part's normal map at a time: each its own file.
  const { bridgeOver } = require("@edgemodders/edgemat-core");
  const maps = [];
  for (const part of Object.keys(Colors)) maps.push(await core.benchNormal({ raw: path.join(long, "source", "raw", nameOf(long)), archive: project.archive, mesh: r.mesh, material: `${nameOf(long)}_${part}`, bridge: bridgeOver(bridge.call) }));
  check("a long name: each part's normal map for its game material is its own", new Set(maps).size === 4 && new Set(maps.map((m) => stamp(m).split(":")[1])).size === 4, maps.map((m) => m.split("\\").slice(-2).join("\\")).join(", "));
} catch (e) {
  console.error(e);
  failed++;
} finally {
  bridge.client?.stop?.();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
