// GM8d Keep as Painted (docs/testing.md, "GM8: What's painted on a part"): a crate in green paint with a paper notice and
// a tin plate on it, nothing of them called a drawing. The notice lies over a seam of the texture, its right half turned
// on its side there. Clicked, it is found whole, its letters in it; kept through Match Materials, in the 3D view and in a
// project; made bigger and smaller; kept through a second match and a rename; given back. Needs REDbridge and the game's
// files, not the game running, and npm run build:edgemat until edgemat-core 0.6.
// Usage: node scripts/keep-painted-check.mjs [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-keep-painted-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");
if (!core.canMatch()) { console.log("This build has no Match a picture: npm run build:edgemat."); process.exit(1); }

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail !== "" ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refusal = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };

// ---- the crate: 1 m. Its front (-Z) is two pieces of the texture that meet at x = 0 ------------------------------------
const Size = 1024, Cells = 3, Cell = 1 / Cells, Rim = 0.02;
/** Each piece: a place (a, b), 0 to 1, in its cell, to the model and back to what is painted there. */
const sideAt = (axis, side) => (a, b) => { const c = [0, 0, 0]; c[axis] = side * 0.5; c[(axis + 1) % 3] = a - 0.5; c[(axis + 2) % 3] = b - 0.5; return c; };
const pieces = [
  { at: (a, b) => [-0.5 + a * 0.5, b - 0.5, -0.5], n: [0, 0, -1] },
  { at: (a, b) => [b * 0.5, a - 0.5, -0.5], n: [0, 0, -1] }, // turned: across the picture is up the crate
  ...[[0, -1], [0, 1], [1, -1], [1, 1], [2, 1]].map(([axis, side]) => ({ at: sideAt(axis, side), n: [0, 1, 2].map((k) => (k === axis ? side : 0)) })),
];
const noise = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
// On the front: a paper notice, 24 by 32 cm round (0.02, 0.1), with lines of text and a red bar; a tin plate, 10 by 6 cm.
const Notice = { x: 0.02, y: 0.1, w: 0.24, h: 0.32 }, Plate = { x: -0.34, y: -0.32, w: 0.1, h: 0.06 };
const within = (r, x, y) => Math.abs(x - r.x) < r.w / 2 && Math.abs(y - r.y) < r.h / 2;
const painted = ([x, y, z]) => {
  if (z < -0.499) {
    if (within(Notice, x, y)) {
      const u = (x - Notice.x) / Notice.w + 0.5, v = (y - Notice.y) / Notice.h + 0.5;
      if (v > 0.78 && v < 0.9 && u > 0.1 && u < 0.9) return [170, 40, 35];
      if (v > 0.12 && v < 0.7 && u > 0.1 && u < 0.85 && (v * 9) % 1 < 0.4) return [60, 58, 55];
      return [206, 198, 170];
    }
    if (within(Plate, x, y)) return [150, 152, 158];
  }
  return [74, 92, 70];
};
const img = new PNG({ width: Size, height: Size });
for (let y = 0; y < Size; y++) for (let x = 0; x < Size; x++) {
  const u = (x + 0.5) / Size / Cell, v = (y + 0.5) / Size / Cell, p = pieces[Math.floor(v) * Cells + Math.floor(u)];
  const q = (w) => Math.max(0, Math.min(1, ((w % 1) - Rim) / (1 - 2 * Rim))), c = p ? painted(p.at(q(u), q(v))) : [0, 0, 0];
  img.data.set([...c.map((k) => Math.round(k + (p ? noise(x, y) * 8 : 0))), 255], (y * Size + x) * 4);
}
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
{
  const P = [], N = [], U = [], idx = [], G = 16;
  pieces.forEach((p, k) => {
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const at = P.length / 3, corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / G, b / G]);
      for (const [a, b] of corners) { P.push(...p.at(a, b)); N.push(...p.n); U.push(((k % Cells) + Rim + a * (1 - 2 * Rim)) * Cell, (Math.floor(k / Cells) + Rim + b * (1 - 2 * Rim)) * Cell); }
      const [a, b, c] = [0, 1, 2].map((o) => P.slice((at + o) * 3, (at + o) * 3 + 3)), e = b.map((v, o) => v - a[o]), f = c.map((v, o) => v - a[o]);
      const out = (e[1] * f[2] - e[2] * f[1]) * p.n[0] + (e[2] * f[0] - e[0] * f[2]) * p.n[1] + (e[0] * f[1] - e[1] * f[0]) * p.n[2] > 0;
      idx.push(...(out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((o) => at + o));
    }
  });
  const mat = doc.createMaterial("body").setBaseColorTexture(doc.createTexture("c").setImage(new Uint8Array(PNG.sync.write(img))).setMimeType("image/png")).setRoughnessFactor(0.6).setMetallicFactor(0.2);
  scene.addChild(doc.createNode("body").setMesh(doc.createMesh("body").addPrimitive(doc.createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(P))).setAttribute("NORMAL", acc("VEC3", new Float32Array(N))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(U)))
    .setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat))));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
// Kept as it stands: its front is -Z already.
let made = await core.makeModel({ from: "file", file: glb }, { version: "check", prepare: { front: "-Z" } });
const raw = () => path.join(made.folder, "source", "raw", made.name);
const material = () => core.readPrepared(raw()).materials[0];
const chosen = () => core.readPartMaterials(raw()).parts[material()];
/** Where a point of the crate is on the prepared model, which may have been moved to stand on the ground. */
const box = await (async () => {
  const d = await new NodeIO().read(core.readPrepared(raw()).view ?? core.readPrepared(raw()).glb);
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute("POSITION"); a.getMin([]).forEach((v, k) => (lo[k] = Math.min(lo[k], v))); a.getMax([]).forEach((v, k) => (hi[k] = Math.max(hi[k], v))); }
  return { lo, hi };
})();
const onModel = ([x, y, z]) => [x, y, z].map((v, k) => box.lo[k] + (v + 0.5) * (box.hi[k] - box.lo[k]));
/** How many of a picture's pixels are the notice's paper, and how many its red bar; the same of what lies over the live material. */
const seen = async () => {
  const count = (p) => { let paper = 0, red = 0; for (let i = 0; i < p.data.length; i += 4) { const [r, g, b, a] = p.data.subarray(i, i + 4); if (a < 128) continue; if (r > 185 && g > 175 && b > 145 && b < 195 && r - b > 15) paper++; if (r > 140 && g < 75 && b < 75) red++; } return { paper: paper / (p.data.length / 4), red: red / (p.data.length / 4) }; };
  const view = await new NodeIO().read(core.partMaterialsView(raw()));
  const over = core.liveOf((await core.wornMaterials(raw()))[material()])?.textures?.edgefabOver;
  return { ...count(PNG.sync.read(Buffer.from(view.getRoot().listMaterials()[0].getBaseColorTexture().getImage()))), live: over ? count(PNG.sync.read(Buffer.from(over.png))) : { paper: 0, red: 0 } };
};
/** How much of a place on the crate's front a kept mask covers, and how much of the mask lies outside it. */
const fit = (id, r) => {
  const m = PNG.sync.read(fs.readFileSync(path.join(raw(), "painted_on", `${id}.png`)));
  let of = 0, on = 0, out = 0;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
    const u = (x + 0.5) / m.width / Cell, v = (y + 0.5) / m.height / Cell, k = Math.floor(v) * Cells + Math.floor(u), a = ((u % 1) - Rim) / (1 - 2 * Rim), b = ((v % 1) - Rim) / (1 - 2 * Rim);
    if (!pieces[k] || Math.min(a, b) < 0 || Math.max(a, b) > 1) continue;
    const p = pieces[k].at(a, b), here = k < 2 && within(r, p[0], p[1]), w = m.data[(y * m.width + x) * 4] > 127;
    if (here) { of++; if (w) on++; } else if (w) out++;
  }
  return { covers: on / of, past: out / of };
};
const bridge = await core.startBridge();
try {
  const part = (await core.describeParts(made.folder))[0].name;
  const click = (x, y, more = {}) => core.keepAsPainted({ item: made.folder, part, at: onModel([x, y, -0.5]), ...more });

  // ---- clicked before the part is matched ------------------------------------------------------------------------------
  // What the sort took for drawings is called part of the surface, so only what is kept is kept.
  const plainNow = async () => { const { painted } = await core.lookPainted(made.folder, part); painted.things.slice(1).forEach((t, i) => core.sayPainted(made.folder, part, i + 1, "base")); };
  await plainNow();
  let t = Date.now();
  const first = await click(-0.03, 0.05);
  const ms = Date.now() - t;
  const f = fit(first.kept.id, Notice);
  check("a click on the notice finds the whole of it, over the seam", f.covers > 0.93 && f.past < 0.12, `${(f.covers * 100).toFixed(0)}% of it, ${(f.past * 100).toFixed(0)}% past it, size ${first.kept.size} of ${first.sizes}, ${ms} ms`);
  check("its size is told as it stands", Math.abs(first.kept.width - 0.24) < 0.03 && Math.abs(first.kept.height - 0.32) < 0.03, `${first.kept.width} by ${first.kept.height} m`);
  check("before a match it waits", first.waiting && !first.drawn);
  const look = await core.keptPicture(made.folder, part, first.kept.id);
  const lp = look && PNG.sync.read(look);
  let paper = 0;
  for (let i = 0; lp && i < lp.data.length; i += 4) if (lp.data[i] > 185 && lp.data[i + 2] < 195 && lp.data[i + 2] > 140) paper++;
  check("its picture, straight on, for an assistant", !!lp && paper / (lp.data.length / 4) > 0.25, lp && `${lp.width} by ${lp.height}, ${(100 * paper / (lp.data.length / 4)).toFixed(0)}% paper`);
  t = Date.now();
  let other = await click(0.128, 0.0), g = fit(other.kept.id, Notice), steps = 0;
  const near = Date.now() - t;
  while ((g.covers < 0.9 || g.past > 0.15) && other.kept.size < other.sizes && steps < 3) { other = await click(0.128, 0.0, { size: other.kept.size + 1, instead: other.kept.id }); g = fit(other.kept.id, Notice); steps++; }
  check("a click by its edge, over the seam, finds it, or Bigger does", g.covers > 0.9 && g.past < 0.15, `${steps} times Bigger, ${(g.covers * 100).toFixed(0)}%, ${(g.past * 100).toFixed(0)}% past, ${near} ms`);
  await core.unkeep({ item: made.folder, part });
  check("given back, nothing is kept", !core.readPaintedOn(raw(), material()).kept);

  // ---- matched ---------------------------------------------------------------------------------------------------------
  const match = async () => { await core.matchMaterials({ item: made.folder, call: bridge.call, parts: [part], partWords: { [part]: "metal painted" } }); };
  await match();
  const bare = await seen();
  check("matched with nothing kept, the notice is gone", bare.red < 0.001 && bare.live.red < 0.001, `red ${bare.red.toFixed(4)}`);
  t = Date.now();
  const kept = await click(-0.03, 0.05);
  const s1 = await seen();
  check("kept on a matched part, it shows at once", !kept.waiting && !!kept.drawn && s1.paper > 0.003 && s1.red > 0.0008, `paper ${s1.paper.toFixed(4)}, red ${s1.red.toFixed(4)}, ${Date.now() - t} ms`);
  check("over the live material too", s1.live.paper > 0.003 && s1.live.red > 0.0008, `paper ${s1.live.paper.toFixed(4)}`);
  const plate = await click(Plate.x, Plate.y);
  const h = fit(plate.kept.id, Plate);
  check("a small plate beside it is kept as well", core.readPaintedOn(raw(), material()).kept.length === 2 && h.covers > 0.9 && h.past < 0.6, `${(h.covers * 100).toFixed(0)}% of it, ${(h.past * 100).toFixed(0)}% past it, size ${plate.kept.size} of ${plate.sizes}`);

  // ---- bigger, smaller, by side and spot ---------------------------------------------------------------------------------
  const small = await click(-0.03, 0.05, { size: kept.kept.size - 1, instead: kept.kept.id });
  const kepts = core.readPaintedOn(raw(), material()).kept;
  check("Smaller takes its place", kepts.length === 2 && small.kept.id !== kept.kept.id && small.kept.width * small.kept.height < kept.kept.width * kept.kept.height, `${small.kept.width} by ${small.kept.height} m`);
  const big = await click(-0.03, 0.05, { size: kept.kept.size + 1, instead: small.kept.id });
  check("Bigger too", core.readPaintedOn(raw(), material()).kept.length === 2 && big.kept.width * big.kept.height > kept.kept.width * kept.kept.height, `${big.kept.width} by ${big.kept.height} m`);
  const spot = await core.keepAsPainted({ item: made.folder, part, at: { side: "front", spot: [0.5, 0.6] }, instead: big.kept.id });
  const k = fit(spot.kept.id, Notice);
  check("the same by a side and a spot on it", k.covers > 0.93 && k.past < 0.12, `${(k.covers * 100).toFixed(0)}%, ${(k.past * 100).toFixed(0)}% past`);

  const s1b = await seen();

  // ---- through a match, a project, a rename -----------------------------------------------------------------------------
  await match();
  const s2 = await seen();
  check("matched again, both stay", core.readPaintedOn(raw(), material()).kept.length === 2 && !!chosen().drawing && Math.abs(s2.paper - s1b.paper) < 0.0005 && Math.abs(s2.red - s1b.red) < 0.0005, `paper ${s2.paper.toFixed(4)}, red ${s2.red.toFixed(4)}`);
  const dir = path.join(data, "project");
  for (const x of ["archive", "raw"]) fs.mkdirSync(path.join(dir, "source", x), { recursive: true });
  const added = await core.addToProject({ item: made.folder, project: core.projectFolders(dir), call: bridge.call, modelTextures: false });
  const root = JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(dir, "source", "archive", ...added.mesh.split("\\")) })).json).Data.RootChunk;
  const chunks = root.appearances[0].Data.chunkMaterials.map((x) => x.$value), entry = chunks.find((x) => /_drawing$/.test(x));
  check("Add to Project puts it over the game material, as a decal", !!entry && chunks.length > 1, [...new Set(chunks)].join(" "));
  const out = await new NodeIO().read(added.raw);
  const patch = out.getRoot().listMeshes().find((m) => m.listPrimitives()[0].getMaterial().getName() === entry);
  const P = patch?.listPrimitives()[0].getAttribute("POSITION");
  let wide = [9, -9], tall = [9, -9];
  for (let i = 0; P && i < P.getCount(); i++) { const q = P.getElement(i, []); if (q[1] < box.lo[1] + 0.35) continue; wide = [Math.min(wide[0], q[0]), Math.max(wide[1], q[0])]; tall = [Math.min(tall[0], q[1]), Math.max(tall[1], q[1])]; }
  check("where it was painted, as large", wide[1] - wide[0] > 0.23 && wide[1] - wide[0] < 0.42 && tall[1] - tall[0] > 0.31 && tall[1] - tall[0] < 0.5, `${(wide[1] - wide[0]).toFixed(2)} by ${(tall[1] - tall[0]).toFixed(2)} m of the crate's own squares`);
  core.lockPart(made.folder, part, true);
  check("a locked part is refused", /locked/.test(await refusal(() => click(0, 0.1))) && /locked/.test(await refusal(() => core.unkeep({ item: made.folder, part }))));
  core.lockPart(made.folder, part, false);
  check("a place off the part is refused", /isn't on/.test(await refusal(() => core.keepAsPainted({ item: made.folder, part, at: [5, 5, 5] }))));
  const renamed = await core.renameItem(made.folder, "Notice box", { version: "check" });
  made = { ...made, folder: renamed.folder, name: renamed.name };
  await core.showPartMaterials({ item: made.folder, call: bridge.call });
  const s3 = await seen();
  check("Rename carries it", core.readPaintedOn(raw(), material()).kept.length === 2 && Math.abs(s3.red - s2.red) < 0.0005);

  // ---- given back ------------------------------------------------------------------------------------------------------
  const partNow = (await core.describeParts(made.folder))[0].name;
  const one = await core.unkeep({ item: made.folder, part: partNow, id: spot.kept.id });
  if (!one.drawn) await core.showPartMaterials({ item: made.folder, call: bridge.call });
  const s4 = await seen();
  check("given back, the game material is there again", one.gone === 1 && s4.red < 0.001 && core.readPaintedOn(raw(), material()).kept.length === 1, `red ${s4.red.toFixed(4)}, ${one.drawn ? "at once" : "drawn again"}`);
  await core.unkeep({ item: made.folder, part: partNow });
  check("all of them, and no decal is left", !core.readPaintedOn(raw(), material()).kept && core.drawingsOn(raw()).length === 0);
  check("one that isn't there is refused", /Nothing/.test(await refusal(() => core.unkeep({ item: made.folder, part: partNow, id: "none" }))));
} catch (e) {
  check("the check ran to its end", false, e.stack);
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
