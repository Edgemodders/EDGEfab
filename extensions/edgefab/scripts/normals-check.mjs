// Normals made for a model without them (2026-12-02): smooth on curves, sharp on a box's edges, and a dense part
// without normals simplified to fit the game instead of refused (flat normals left every triangle its own three
// vertices, which the simplifier can't reduce). Offline, no Blender.
// Usage: node scripts/normals-check.mjs (after npm run build)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const { Document, NodeIO } = require("@gltf-transform/core");
const core = require("../dist/core.js");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-normals-check-"));
let failed = 0;
const say = (ok, label, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: ${detail}`);
};

function primitive(doc, name, positions, uvs, indices) {
  const buf = doc.getRoot().listBuffers()[0];
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(positions)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uvs)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(indices)).setBuffer(buf))
    .setMaterial(doc.createMaterial(name).setBaseColorFactor([0.5, 0.5, 0.5, 1]));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}

async function prepare(label, build) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene();
  build(doc, scene);
  const dir = path.join(out, label);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "in.glb");
  fs.writeFileSync(file, Buffer.from(await new NodeIO().writeBinary(doc)));
  const r = await core.prepareModel(file, path.join(dir, "out"), "t", { by: "other", parts: false });
  const game = await new NodeIO().read(r.glb);
  const lod1 = game.getRoot().listMeshes().filter((m) => /_LOD_1$/.test(m.getName())).flatMap((m) => m.listPrimitives());
  return { r, lod1 };
}

function normalsOf(prim) {
  const pos = prim.getAttribute("POSITION"), nor = prim.getAttribute("NORMAL");
  const list = [];
  for (let i = 0; i < pos.getCount(); i++) list.push({ p: pos.getElement(i, []), n: nor.getElement(i, []) });
  return list;
}

// 1. A box: every normal straight out of its face (sharp edges), 24 vertices at most before tangents split UVs.
{
  const p = [], uv = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.push(sx * 0.5, sy * 0.5 + 0.5, sz * 0.5);
  for (let i = 0; i < 8; i++) uv.push((i >> 2) & 1, (i >> 1) & 1);
  const idx = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  const { r, lod1 } = await prepare("box", (doc, scene) => scene.addChild(primitive(doc, "box", p, uv, idx)));
  const all = lod1.flatMap(normalsOf);
  const sharp = all.every(({ n }) => Math.max(...n.map(Math.abs)) > 0.999);
  say(sharp && r.notes.some((n) => n.includes("Normals were missing and were made")), "a box without normals keeps sharp edges", `${all.length} vertices, ${sharp ? "every normal along an axis" : "some normals bent over an edge"}`);
}

// 2. A sphere: every normal close to the way out from the centre (smooth, not faceted).
{
  const rings = 32, segs = 64, p = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const th = (i / rings) * Math.PI, ph = (j / segs) * 2 * Math.PI;
    p.push(0.5 * Math.sin(th) * Math.cos(ph), 0.5 + 0.5 * Math.cos(th), 0.5 * Math.sin(th) * Math.sin(ph));
    uv.push(j / segs, i / rings);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const { lod1 } = await prepare("sphere", (doc, scene) => scene.addChild(primitive(doc, "sphere", p, uv, idx)));
  const all = lod1.flatMap(normalsOf);
  let worst = 1, where = "";
  for (const { p: q, n } of all) {
    const d = [q[0], q[1] - 0.5, q[2]], len = Math.hypot(...d);
    const dot = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / len;
    if (len > 0.4 && dot < worst) [worst, where] = [dot, ` at (${q.map((x) => x.toFixed(2))}), normal (${n.map((x) => x.toFixed(2))})`];
  }
  const triangles = idx.length / 3;
  say(worst > 0.99 && all.length < triangles * 1.5, "a sphere without normals comes out smooth", `${all.length} vertices for ${triangles} triangles, the worst normal ${Math.round((Math.acos(Math.max(-1, Math.min(1, worst))) * 180) / Math.PI)}° off${worst > 0.99 ? "" : where}`);
}

// 3. A dense part without normals: simplified to fit, not refused.
{
  const n = 250, p = [], uv = [], idx = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    p.push(x / (n - 1) - 0.5, 1.2 + 0.02 * Math.sin(x * 0.05) * Math.cos(y * 0.07), y / (n - 1) - 0.5);
    uv.push(x / (n - 1), y / (n - 1));
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const a = y * n + x;
    idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  try {
    const { r } = await prepare("dense", (doc, scene) => scene.addChild(primitive(doc, "panel", p, uv, idx)));
    const note = r.notes.find((x) => x.includes("was simplified")) ?? "";
    say(/^Part 1 was simplified from 124,002 to [\d,]+ triangles/.test(note), "a dense part without normals is simplified", note || "(no note)");
  } catch (e) {
    say(false, "a dense part without normals is simplified", `refused: ${e.message}`);
  }
}

console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${out})`);
process.exit(failed ? 1 : 0);
