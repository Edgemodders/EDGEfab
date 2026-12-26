// Weathering over a matched material (docs/testing.md, "GM8: What's painted on a part", GM8c): a crate whose body has
// rust and seams of its own is matched, then weathered with no base picked. In the project the look keeps every layer
// of the matched material, its masks and its normal map, with the weathering on top; the crate's own look stays as it
// was. Then one game surface, a base picked instead, and a material with no layers. Needs REDbridge, the game's files
// (not the game running) and EDGEmat's core from its checkout: npm run build:edgemat first.
// Usage: node scripts/weather-over-check.mjs [EDGEmat's core .cjs] [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-weather-over-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const edgemat = require(path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? path.join(here, "../../../../EDGEmat/packages/edgemat-core/dist/index.cjs")));
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
if (!core.canMatch()) {
  console.log("This build has no Match a picture: npm run build:edgemat first.");
  process.exit(2);
}

// ---- a crate: paint with a patch of rust in one corner of its picture, and one seam in its normal map ------------------
const Size = 512;
const picture = (at) => {
  const p = new PNG({ width: Size, height: Size });
  for (let y = 0; y < Size; y++) for (let x = 0; x < Size; x++) p.data.set([...at(x / Size, y / Size).map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], (y * Size + x) * 4);
  return new Uint8Array(PNG.sync.write(p));
};
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rusty = (x, y) => Math.hypot(x - 0.2, y - 0.25) < 0.12;
const color = picture((x, y) => { const v = hash(x * 999, y * 777); return rusty(x, y) ? [102, 52, 24].map((c) => c * (0.75 + v * 0.5)) : [49, 56, 62].map((c) => c + (v - 0.5) * 6); });
const normal = picture((x) => (Math.abs(x - 0.5) < 0.01 ? [200, 128, 220] : [128, 128, 255]));
const doc = new Document();
const buf = doc.createBuffer(), scene = doc.createScene();
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
{
  // Six sides in a 3 by 2 atlas.
  const p = [], n = [], uv = [], idx = [];
  let f = 0;
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3, col = f % 3, row = Math.floor(f / 3), pad = 0.02;
    f++;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const c = [0, 0.5, 0], nn = [0, 0, 0];
      c[axis] += side * 0.5; c[u] += a - 0.5; c[w] += b - 0.5; nn[axis] = side;
      p.push(...c); n.push(...nn);
      uv.push((col + pad + a * (1 - 2 * pad)) / 3, (row + pad + b * (1 - 2 * pad)) / 2);
    }
    idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => at + k));
  }
  const mat = doc.createMaterial("body").setBaseColorTexture(doc.createTexture("c").setImage(color).setMimeType("image/png")).setNormalTexture(doc.createTexture("n").setImage(normal).setMimeType("image/png")).setRoughnessFactor(0.5).setMetallicFactor(0.4);
  scene.addChild(doc.createNode("body").setMesh(doc.createMesh("body").addPrimitive(doc.createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)))
    .setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat))));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
const made = await core.makeModel({ from: "file", file: glb }, { version: "check" });
const raw = path.join(made.folder, "source", "raw", made.name);
const material = core.readPrepared(raw).materials[0];
const bridge = await core.startBridge();
const dollar = (v) => (typeof v === "string" ? v : v?.$value);
try {
  const part = (await core.describeParts(made.folder))[0].name;
  const m = await core.matchMaterials({ item: made.folder, call: bridge.call, parts: [part], partWords: { [part]: "metal painted" } });
  check("the body is matched, its rust a layer of its own", m.rows[0].state === "done" && core.readPartMaterials(raw).parts[material].regions?.length >= 2, m.rows[0].made ?? m.rows[0].why);

  const proj = path.join(data, "proj");
  for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(proj, "source", d), { recursive: true });
  const folders = core.projectFolders(proj);
  const disk = (g) => path.join(folders.archive, ...g.split("\\"));
  const json = async (g) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: disk(g) })).json).Data.RootChunk;
  const layerPart = core.layerPartFrom(edgemat, bridge.client, folders.archive);
  const add = () => core.addToProject({ item: made.folder, project: folders, call: bridge.call, layerPart });
  /** What an .mi says, and its masks as pictures. */
  const read = async (mi) => {
    const values = Object.assign({}, ...(await json(mi)).values.map((v) => ({ setup: dollar(v.MultilayerSetup?.DepotPath), mask: dollar(v.MultilayerMask?.DepotPath), normal: dollar(v.GlobalNormal?.DepotPath) })).map((v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x))));
    const layers = (await json(values.setup)).layers;
    let masks = [];
    if (fs.existsSync(disk(values.mask))) {
      const out = fs.mkdtempSync(path.join(data, "masks-"));
      const list = (await bridge.call("project.export", { file: disk(values.mask), archiveDir: folders.archive, rawDir: out, options: null })).written.find((f) => /\.masklist$/i.test(f));
      const at = path.join(out, ...list.split(/[\\/]/));
      masks = fs.readFileSync(at, "utf8").split(/\r?\n/).filter(Boolean).map((f) => PNG.sync.read(fs.readFileSync(path.join(path.dirname(at), ...f.split(/[\\/]/)))));
    }
    return { ...values, layers, masks };
  };
  const lookMi = (r, look) => r.files.map((f) => path.relative("source/archive", f).split(path.sep).join("\\")).find((f) => /\.mi$/i.test(f) && new RegExp(`__crate_${look}\\.mi$`, "i").test(f));
  /** The mean difference of two masks, 0 to 255, at the first's size. */
  const apart = (a, b) => { let s = 0, n = 0; for (let y = 0; y < a.height; y += 3) for (let x = 0; x < a.width; x += 3) { s += Math.abs(a.data[(y * a.width + x) * 4] - b.data[(Math.floor((y * b.height) / a.height) * b.width + Math.floor((x * b.width) / a.width)) * 4]); n++; } return s / n; };

  // ---- over the matched material ---------------------------------------------------------------------------------------
  const w = await core.weatherPart({ item: made.folder, part, recipes: ["rusty-edges", "grime"], look: "rusty", version: "check" });
  check("Weather a Part says the game material stays under it", w.notes.some((n) => /keeps the game material it wears/.test(n)));
  let t = Date.now();
  const r = await add();
  console.log(`     Add to Project ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const look = r.looks[0];
  check("the look went in", look.parts.join() === material, look.skipped.map((s) => s.why).join("; "));
  const own = await read(r.gameMaterials[material].mi), over = await read(lookMi(r, "rusty"));
  const N = own.layers.length;
  check("every matched layer is kept, the weathering's two on top", over.layers.length === N + 2 && JSON.stringify(over.layers.slice(0, N).map((l) => [dollar(l.material.DepotPath), dollar(l.colorScale), l.matTile])) === JSON.stringify(own.layers.map((l) => [dollar(l.material.DepotPath), dollar(l.colorScale), l.matTile])), over.layers.map((l) => dollar(l.material.DepotPath).split("\\").pop().replace(".mltemplate", "")).join(" | "));
  check("one mask per layer, all one size", over.masks.length === N + 2 && over.masks.every((p) => p.width === over.masks[0].width), `${over.masks.length} at ${over.masks[0]?.width}`);
  const kept = own.masks.slice(1, N).map((p, i) => apart(p, over.masks[i + 1]));
  check("the matched masks as they were", kept.length === N - 1 && kept.every((d) => d < 6), `apart by ${kept.map((d) => d.toFixed(1)).join(", ")} of 255`);
  check("the weathering's masks its own", over.masks.slice(N).every((p) => p.data.some((v, i) => i % 4 === 0 && v > 80) && p.data.some((v, i) => i % 4 === 0 && v === 0)));
  check("its seams kept: the same normal map", !!own.normal && over.normal === own.normal, over.normal);
  const mesh = await json(r.mesh);
  const chunks = (a) => mesh.appearances.map((x) => x.Data).find((x) => dollar(x.name) === a)?.chunkMaterials.map(dollar).join();
  check("the crate's own look wears the matched material still", chunks("default") !== chunks("crate_rusty") && chunks("default").split(",").every((c) => c === material), `${chunks("default")}; ${chunks("crate_rusty")}`);
  check("nothing in the notes for EDGEmat's callers", !r.notes.some((n) => /must hold their/.test(n)));
  const view = await new NodeIO().read(path.join(raw, w.look.view));
  const seen = PNG.sync.read(Buffer.from(view.getRoot().listMaterials()[0].getBaseColorTexture().getImage()));
  check("the preview is of the matched material", seen.width === 1024 || seen.width > Size, `${seen.width}`);
  if (process.argv.includes("--keep")) {
    const drawn = await edgemat.renderMaterials(bridge.client, edgemat.loadLibrary(edgemat.defaultCacheDir()), path.join(data, "_render"), { mesh: disk(r.mesh), materials: [material, ...mesh.materialEntries.map((e) => dollar(e.name)).filter((e) => /rusty$/.test(e))] });
    for (const [k, v] of Object.entries(drawn)) for (const what of ["baseColor", "normal"]) fs.writeFileSync(path.join(data, `${k}_${what}.png`), v[what]);
  }

  // ---- over one game surface; over a base picked instead; over a material without layers --------------------------------
  const found = await core.findPartMaterials({ words: "steel", call: bridge.call });
  await core.choosePartMaterial({ item: made.folder, part, surface: found.surfaces[0].surface, call: bridge.call });
  const one = await add(), oneOver = await read(lookMi(one, "rusty"));
  check("over one game surface: that surface, then the two", oneOver.layers.length === 3 && dollar(oneOver.layers[0].material.DepotPath) === found.surfaces[0].surface, oneOver.layers.map((l) => dollar(l.material.DepotPath).split("\\").pop()).join(" | "));
  await core.weatherPart({ item: made.folder, part, recipes: ["dust"], look: "dusty", base: "plastic", version: "check" });
  const two = await add(), based = await read(lookMi(two, "dusty"));
  check("a base picked takes the material's place, with the model's own seams", based.layers.length === 2 && /plastic/.test(dollar(based.layers[0].material.DepotPath)) && !!based.normal, based.normal);
  const flat = (await core.findPartMaterials({ words: "glass", call: bridge.call })).materials?.[0];
  if (flat) {
    await core.choosePartMaterial({ item: made.folder, part, mi: flat.mi, force: true, call: bridge.call });
    const three = await add(), rusty = three.looks.find((l) => /rusty$/.test(l.appearance));
    const isLayered = !!(await read(three.gameMaterials[material].mi).catch(() => undefined))?.setup;
    check("a game material without layers: left as it is, saying what to do", isLayered || /pick a base surface/.test(rusty.skipped[0]?.why ?? ""), `${flat.mi.split("\\").pop()}: ${rusty.skipped[0]?.why ?? "has layers"}`);
  }
} catch (e) {
  check("the check ran to its end", false, e.stack);
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
