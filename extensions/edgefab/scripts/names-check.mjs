// Part names by where they sit (F3c, EDGEweb's run of 2026-11-30): a modder's new box with no name of its own,
// set on the floor beside a tall prop, is named by its side ("right" or "left"), not "base" beside the prop's own
// base. Offline, no Blender: a GLB made here, prepared as a Blender model (by "other": turned half round, its front at glTF +Z).
// Usage: node scripts/names-check.mjs (after npm run build)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const { Document, NodeIO } = require("@gltf-transform/core");
const core = require("../dist/core.js");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-names-check-"));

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
    .setMaterial(doc.createMaterial(material).setBaseColorFactor([0.5, 0.5, 0.5, 1]));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}

// A vending machine's shape: a 2.2 m body on a base, a sign on top; a 20 cm box 30 cm off one side, on the floor.
const cases = [
  { label: "a box on the floor beside a tall prop", at: [0.9, 0.1, 0], size: [0.2, 0.2, 0.2], want: /^(left|right)$/ },
  { label: "a box on top of it, off the body upwards", at: [0, 2.4, 0], size: [0.2, 0.2, 0.2], want: /^top$/ },
  { label: "a box against its front, at mid height", at: [0, 1.1, 0.5], size: [0.2, 0.2, 0.2], want: /^front$/ },
];
let failed = 0;
for (const [i, c] of cases.entries()) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene();
  scene.addChild(box(doc, "body", "body", [0, 1.2, 0], [1, 2.0, 0.8]));
  scene.addChild(box(doc, "base", "base", [0, 0.1, 0], [1.1, 0.2, 0.9]));
  scene.addChild(box(doc, "sign", "sign", [0, 2.25, 0], [0.8, 0.1, 0.1]));
  scene.addChild(box(doc, "Cube", "Material", c.at, c.size));
  const dir = path.join(out, String(i));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "in.glb");
  fs.writeFileSync(file, Buffer.from(await new NodeIO().writeBinary(doc)));
  const r = await core.prepareModel(file, path.join(dir, "out"), "t", { by: "other" });
  const note = r.notes.find((n) => n.includes("named by where it sits")) ?? "";
  const named = /named by where it sits: ([^.]+)\./.exec(note)?.[1] ?? "";
  const others = (r.parts ?? []).map((p) => p.name).filter((n) => n !== named).sort().join(",");
  const ok = c.want.test(named) && others === "base,body,sign";
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${c.label}: ${named || "(no name note)"}; the others ${others}`);
}
// A part simplified to fit the game: the note names the part and writes its numbers as the other notes do.
{
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  scene.addChild(box(doc, "body", "body", [0, 0.5, 0], [1, 1, 1]));
  const n = 250, p = [], uv = [], idx = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    p.push(x / (n - 1) - 0.5, 1.2 + 0.01 * Math.sin(x * 0.7) * Math.cos(y * 0.9), y / (n - 1) - 0.5);
    uv.push(x / (n - 1), y / (n - 1));
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const a = y * n + x;
    idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(p)).setBuffer(buf))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(p.length).map((_, k) => (k % 3 === 1 ? 1 : 0))).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial("panel").setBaseColorFactor([0.2, 0.2, 0.8, 1]));
  scene.addChild(doc.createNode("panel").setMesh(doc.createMesh("panel").addPrimitive(prim)));
  const dir = path.join(out, "dense");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "in.glb");
  fs.writeFileSync(file, Buffer.from(await new NodeIO().writeBinary(doc)));
  const r = await core.prepareModel(file, path.join(dir, "out"), "t", { by: "other" });
  const note = r.notes.find((x) => x.includes("was simplified")) ?? "";
  const ok = /^Part panel was simplified from 124,002 to [\d,]+ triangles to stay under the game's 65,535 vertices per part\.$/.test(note);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} a dense part simplified, said by its name: ${note || "(no note)"}`);
}
console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${out})`);
process.exit(failed ? 1 : 0);
