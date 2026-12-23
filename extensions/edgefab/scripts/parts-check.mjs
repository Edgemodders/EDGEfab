// A model that comes in many parts keeps them (docs/testing.md, "A model split into parts keeps them"): one shell with
// most of the surface and many small parts beside it, each with a material of its own, as a building split on Tripo's
// site. Offline: GLBs made here. Also the site's front, and more pieces than KeptPieces beside such a shell.
// Usage: node scripts/parts-check.mjs (after npm run build)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const { Document, NodeIO } = require("@gltf-transform/core");
const core = require("../dist/core.js");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-parts-check-"));
let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

function box(doc, name, material, at, size) {
  const [x, y, z] = at, [w, h, d] = size;
  const p = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.push(x + (sx * w) / 2, y + (sy * h) / 2, z + (sz * d) / 2);
  const uv = Array.from({ length: 8 }, (_, i) => [(i >> 2) & 1, (i >> 1) & 1]).flat();
  const idx = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  const buf = doc.getRoot().listBuffers()[0];
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(p)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(idx)).setBuffer(buf))
    .setMaterial(material);
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}

/** A 1 m shell and `small` little boxes on its front (+Z), named as Tripo's or as given. */
async function prepared(dir, small, { by, site = false, name = (i) => `tripo_part_${i}`, shared = false }) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene();
  const top = site ? doc.createNode("ParentNode") : undefined;
  if (top) scene.addChild(top);
  const one = doc.createMaterial("all");
  const add = (i, at, size) => (top ?? scene).addChild(box(doc, name(i), shared ? one : doc.createMaterial(`m${i}`).setBaseColorFactor([i / 50, 0.5, 0.5, 1]), at, size));
  add(0, [0, 0.5, 0], [1, 1, 1]);
  for (let i = 1; i <= small; i++) add(i, [-0.4 + 0.16 * (i % 6), 0.1 + 0.1 * Math.floor(i / 6), 0.55], [0.08, 0.05, 0.05]);
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  const file = path.join(out, dir, "in.glb");
  let glb = Buffer.from(await new NodeIO().writeBinary(doc));
  if (site) {
    // glTF-Transform writes its own generator; the same length, padded, keeps the file's sizes right.
    const len = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + len));
    json.asset.generator = "Tripo";
    glb.fill(0x20, 20, 20 + len);
    glb.write(JSON.stringify(json), 20);
  }
  fs.writeFileSync(file, glb);
  return core.prepareModel(file, path.join(out, dir, "out"), "t", by ? { by } : {});
}

const site = await prepared("site", 26, { site: true });
check("27 parts from Tripo's site stay 27, each with a material", site.parts?.length === 27 && site.materials.length === 27 && site.parts.every((p) => p.pieces === 1), `${site.parts?.length} parts`);
check("their names are all different, and say where they sit", new Set(site.parts.map((p) => p.name)).size === 27 && site.parts.filter((p) => p.name !== "body").every((p) => /front/.test(p.name)), site.parts.slice(0, 4).map((p) => p.name).join(", "));
check("the site's front (+Z) is turned to face forward", site.notes.some((n) => /^Turned half round.*Tripo's site/.test(n)));
const api = await prepared("api", 26, { by: "tripo" });
check("Tripo's API models are turned a quarter, as before", api.notes.some((n) => /^Turned a quarter/.test(n)) && api.parts?.length === 27);
const named = await prepared("named", 14, { by: "other", name: (i) => (i ? `shutter ${String.fromCharCode(96 + i)}` : "wall") });
check("15 named objects from Blender keep their names", named.parts?.length === 15 && named.parts.some((p) => p.name === "shutter_a") && named.parts.some((p) => p.name === "wall"));
const one = await prepared("one", 14, { by: "other", shared: true });
check("15 pieces sharing one material are grouped, as before", (one.parts?.length ?? 0) <= core.MaxParts, `${one.parts?.length} parts`);
const lots = await prepared("lots", 47, { by: "tripo" });
check("48 pieces beside a big shell are grouped, not all swallowed by it", lots.parts?.length > 1 && lots.parts.length <= core.MaxParts, lots.parts?.map((p) => `${p.name} (${p.pieces})`).join(", "));
// A .gltf with its data in a file beside it: packed into one GLB on the Desk, its generator (so its front) kept.
{
  const dir = path.join(out, "gltf");
  fs.mkdirSync(dir, { recursive: true });
  const io = new NodeIO();
  await io.write(path.join(dir, "m.gltf"), await io.read(path.join(out, "site", "in.glb")));
  const file = path.join(dir, "m.gltf");
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  json.asset.generator = "Tripo";
  fs.writeFileSync(file, JSON.stringify(json));
  const beside = fs.readdirSync(dir).filter((f) => f.endsWith(".bin"));
  const made = await core.makeModel({ from: "file", file }, { version: "check", base: path.join(out, "desk") });
  check("a .gltf with its data beside it is taken whole", beside.length === 1 && made.prepared.parts?.length === 27 && made.prepared.notes.some((n) => /Tripo's site/.test(n)));
  fs.rmSync(path.join(dir, beside[0]));
  const why = await core.makeModel({ from: "file", file }, { version: "check", base: path.join(out, "desk") }).then(() => "", (e) => e.message);
  check("one whose data is missing says which file", why.includes(beside[0]) && /isn't there/.test(why), why);
}
console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${out})`);
process.exit(failed ? 1 : 0);
