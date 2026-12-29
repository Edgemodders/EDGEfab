// FMb, decals on a part (docs/testing.md, "FMb: Decals on a part"): the game's mesh decals read through REDbridge; a
// crate's body and the box on its top given decals in a look (the patch on the surface, lifted 2 mm, cut to the box,
// its picture's shape, turned, from the top); one taken off; then Add to Project: each patch a submesh of the first
// level of detail, on its game .mi, shown in the look and off (chunk_invisible.mi) in the default; and with --edgemat,
// a look with a weathered part and a decal at once. Needs REDbridge and the game's files (not the game running).
// Usage (after npm run build): node scripts/decal-check.mjs [--edgemat <a bundle of EDGEmat's core with layerPart>]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-decal-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---- a crate on the Desk: a body and a box on its top ----------------------------------------------------------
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
const raw = path.join(made.folder, "source", "raw", made.name);
const prepared = JSON.parse(fs.readFileSync(path.join(raw, "prepared.json"), "utf8"));

// The prepared body's bounds (prepare may turn and scale the model), read from its first level of detail.
async function boundsOf(glb, material) {
  const d = await new NodeIO().read(glb);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh();
    if (!m || !/_LOD_1$/.test(m.getName())) continue;
    for (const p of m.listPrimitives()) {
      if (p.getMaterial()?.getName() !== material) continue;
      const a = p.getAttribute("POSITION").getArray(), w = n.getWorldMatrix();
      for (let i = 0; i < a.length; i += 3) {
        const v = [0, 1, 2].map((c) => w[c] * a[i] + w[4 + c] * a[i + 1] + w[8 + c] * a[i + 2] + w[12 + c]);
        for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); }
      }
    }
  }
  return { lo, hi };
}
const body = await boundsOf(prepared.glb, "crate_body");
const top = await boundsOf(prepared.glb, "crate_topbox");
async function patchOf(look, id) {
  const rec = core.readWeather(raw);
  const d = rec.looks.find((l) => l.appearance === `crate_${look}`)?.decals?.find((x) => x.id === id);
  if (!d) return undefined;
  const p = (await new NodeIO().read(path.join(raw, "weathering", look, d.patch))).getRoot().listMeshes()[0].listPrimitives()[0];
  const arr = (s) => Array.from(p.getAttribute(s).getArray());
  return { d, pos: arr("POSITION"), nrm: arr("NORMAL"), tan: arr("TANGENT"), uv: arr("TEXCOORD_0"), tris: p.getIndices().getCount() / 3 };
}
const range = (a, stride, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < a.length; i += stride) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } return [lo, hi]; };

const bridge = await core.startBridge();
const inArchive = (proj, gamePath) => path.join(proj, "source", "archive", ...gamePath.split("\\"));
const cname = (v) => (typeof v === "string" ? v : v?.$value);
const dope = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\z_decals_dope.mi";
try {
  // ---- the game's decals ---------------------------------------------------------------------------------------
  let t0 = Date.now();
  const decals = await core.gameDecals(bridge.call, { rebuild: true });
  console.log(`     ${decals.length} game decals read in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  check("the game's mesh decals read, every one on a mesh_decal shader", decals.length >= 50 && decals.every((d) => /\\mesh_decal[a-z0-9_]*\.mt$/i.test(d.base)), `${decals.length}`);
  const dd = decals.find((d) => d.mi === dope);
  check("the dumpster's dope decal among them, with its picture's size", dd?.width === 1024 && dd?.height === 512 && dd.kind === "recolor", dd ? `${dd.title} (${dd.group}) ${dd.width}x${dd.height} ${dd.kind}` : "missing");
  check("kept in EDGEfab's data folder, and read from there again", fs.existsSync(core.decalCatalogFile()) && (await core.gameDecals(bridge.call)).length === decals.length);
  check("chunk_invisible.mi isn't offered", !decals.some((d) => /chunk_invisible/i.test(d.mi)));

  // ---- on the body's front, in the middle ---------------------------------------------------------------------
  const r1 = await core.placeDecal({ item: made.folder, part: "body", decal: dope, side: "front", width: 0.3, look: "stickers", call: bridge.call, version: "check" });
  const p1 = await patchOf("stickers", "decal_1");
  const front = body.lo[2]; // the front faces -Z
  const z = range(p1.pos, 3, 2), x = range(p1.pos, 3, 0), y = range(p1.pos, 3, 1);
  const cx = (body.lo[0] + body.hi[0]) / 2, cy = (body.lo[1] + body.hi[1]) / 2;
  check("decal_1 in the look stickers, its height from the picture's shape (0.3 x 0.15)", r1.decal.id === "decal_1" && near(r1.decal.height, 0.15, 0.001) && r1.look.appearance === "crate_stickers", `${r1.decal.width} x ${r1.decal.height}`);
  check("its patch on the front, lifted 2 mm off it", near(z[0], front - 0.002, 0.0005) && near(z[1], front - 0.002, 0.0005), `z ${z.map((v) => v.toFixed(4)).join("..")} (front ${front.toFixed(4)})`);
  check("cut to the decal's box, around the middle of the front", near(x[0], cx - 0.15, 0.002) && near(x[1], cx + 0.15, 0.002) && near(y[0], cy - 0.075, 0.002) && near(y[1], cy + 0.075, 0.002), `x ${x.map((v) => v.toFixed(3)).join("..")} y ${y.map((v) => v.toFixed(3)).join("..")}`);
  const u = range(p1.uv, 2, 0), v = range(p1.uv, 2, 1);
  check("its UVs across the whole picture", near(u[0], 0, 0.01) && near(u[1], 1, 0.01) && near(v[0], 0, 0.01) && near(v[1], 1, 0.01), `u ${u.map((a) => a.toFixed(3)).join("..")} v ${v.map((a) => a.toFixed(3)).join("..")}`);
  // The picture's top up: the vertex highest on the front has v near 0; its left (as you face it, +X) u near 0.
  let topV = 0, maxY = -Infinity, leftU = 0, maxX = -Infinity;
  for (let i = 0; i < p1.pos.length / 3; i++) {
    if (p1.pos[i * 3 + 1] > maxY) { maxY = p1.pos[i * 3 + 1]; topV = p1.uv[i * 2 + 1]; }
    if (p1.pos[i * 3] > maxX) { maxX = p1.pos[i * 3]; leftU = p1.uv[i * 2]; }
  }
  check("the picture upright, read left to right as you face the front", near(topV, 0, 0.01) && near(leftU, 0, 0.01), `top v ${topV.toFixed(3)}, left u ${leftU.toFixed(3)}`);
  check("its normals face the front, its tangents along the picture (w 1)", p1.nrm.every((n, i) => (i % 3 === 2 ? near(n, -1, 0.01) : near(n, 0, 0.01))) && near(p1.tan[0], -1, 0.01) && p1.tan.filter((_, i) => i % 4 === 3).every((w) => w === 1), `n ${p1.nrm.slice(0, 3).map((a) => a.toFixed(2))} t ${p1.tan.slice(0, 4).map((a) => a.toFixed(2))}`);
  check("its picture kept for the preview, and the preview made", !!r1.decal.picture && fs.existsSync(path.join(raw, "weathering", "stickers", r1.decal.picture)) && fs.existsSync(path.join(raw, "weathering", "stickers", "view.glb")));
  const view = await new NodeIO().read(path.join(raw, "weathering", "stickers", "view.glb"));
  check("the preview has the patch, see-through, with the picture", view.getRoot().listMaterials().some((m) => m.getName() === "crate_stickers_decal_1" && m.getAlphaMode() === "BLEND" && !!m.getBaseColorTexture()));

  // ---- at the front's top edge: cut where the front ends, nothing on the top -----------------------------------
  await core.placeDecal({ item: made.folder, part: "body", decal: dope, side: "front", at: [0.5, 0.98], width: 0.3, look: "stickers", call: bridge.call });
  const p2 = await patchOf("stickers", "decal_2");
  const y2 = range(p2.pos, 3, 1), z2 = range(p2.pos, 3, 2);
  check("at the top edge: cut at the edge, nothing on the top face", near(y2[1], body.hi[1], 0.001) && near(z2[1], front - 0.002, 0.0005), `y up to ${y2[1].toFixed(4)} (top ${body.hi[1].toFixed(4)}), z ${z2.map((a) => a.toFixed(4)).join("..")}`);

  // ---- turned a quarter: its width runs up the front ------------------------------------------------------------
  await core.placeDecal({ item: made.folder, part: "body", decal: dope, side: "left", width: 0.3, turn: 90, look: "stickers", call: bridge.call });
  const p3 = await patchOf("stickers", "decal_3");
  const x3 = range(p3.pos, 3, 0), y3 = range(p3.pos, 3, 1), z3 = range(p3.pos, 3, 2);
  check("on the left side (+X), turned a quarter: 0.3 up, 0.15 across", near(x3[0], body.hi[0] + 0.002, 0.0005) && near(y3[1] - y3[0], 0.3, 0.002) && near(z3[1] - z3[0], 0.15, 0.002), `x ${x3[0].toFixed(4)}, ${(y3[1] - y3[0]).toFixed(3)} up, ${(z3[1] - z3[0]).toFixed(3)} across`);

  // ---- on the top of the box on top, a decal of bumps only ------------------------------------------------------
  const bumps = decals.find((d) => d.kind === "bumps");
  const r4 = await core.placeDecal({ item: made.folder, part: "topbox", decal: bumps.mi, side: "top", width: 0.2, look: "stickers", call: bridge.call });
  const p4 = await patchOf("stickers", "decal_4");
  const y4 = range(p4.pos, 3, 1);
  check("on the top box's top, facing up, a bumps decal with no picture", near(y4[0], top.hi[1] + 0.002, 0.0005) && p4.nrm.filter((_, i) => i % 3 === 1).every((n) => near(n, 1, 0.01)) && !r4.decal.picture, `${bumps.title}: y ${y4[0].toFixed(4)} (top ${top.hi[1].toFixed(4)})`);

  // ---- one taken off ------------------------------------------------------------------------------------------
  await core.removeDecal(made.folder, "stickers", "decal_2");
  const after = core.readWeather(raw).looks.find((l) => l.appearance === "crate_stickers");
  check("decal_2 taken off, its patch gone, the others kept", after.decals.map((d) => d.id).join(",") === "decal_1,decal_3,decal_4" && !fs.existsSync(path.join(raw, "weathering", "stickers", "decals", "decal_2.glb")));
  let threw = "";
  try {
    await core.placeDecal({ item: made.folder, part: "body", decal: "no such decal anywhere", call: bridge.call });
  } catch (e) {
    threw = e.message;
  }
  check("an unknown decal refused in plain words", /No game decal matches/.test(threw), threw);

  // ---- a spot behind another part: placed, with a warning naming that part ------------------------------------
  check("the body's front has nothing in front of it, and isn't set back", !r1.hidden && r1.setBack < 0.005, `${r1.setBack} m`);
  const behind = await core.placeDecal({ item: made.folder, part: "body", decal: dope, side: "top", width: 0.2, look: "behind", call: bridge.call });
  check("the body's top under the box on top: hidden behind topbox, 25 cm in front", behind.hidden?.part === "topbox" && near(behind.hidden.by, 0.25, 0.005) && behind.notes.some((n) => /topbox sits 25 cm in front/.test(n)), JSON.stringify(behind.hidden));
  const clear = await core.placeDecal({ item: made.folder, part: "body", decal: dope, side: "top", at: [0.05, 0.5], width: 0.1, look: "behind", call: bridge.call });
  check("the body's top beside the box: nothing in front", !clear.hidden, JSON.stringify(clear.hidden));
  await core.removeDecal(made.folder, "behind", clear.decal.id);
  await core.removeDecal(made.folder, "behind", behind.decal.id);
  check("both taken off again, the look gone with them", !core.readWeather(raw).looks.some((l) => l.appearance === "crate_behind"));

  // ---- Add to Project: decals only (no EDGEmat) ---------------------------------------------------------------
  const proj = path.join(data, "proj");
  fs.mkdirSync(path.join(proj, "source", "archive"), { recursive: true });
  fs.mkdirSync(path.join(proj, "source", "raw"), { recursive: true });
  const folders = core.projectFolders(proj);
  t0 = Date.now();
  const r = await core.addToProject({ item: made.folder, project: folders, call: bridge.call });
  console.log(`     ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const look = r.looks.find((l) => l.appearance === "crate_stickers");
  check("the look carried in with its 3 decals, its own entity", look?.decals.join(",") === "decal_1,decal_3,decal_4" && fs.existsSync(inArchive(proj, look.entity)), look ? `${look.decals.join(", ")}; ${look.entity}` : "none");
  const m = JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(proj, r.mesh) })).json).Data.RootChunk;
  const entries = (m.materialEntries ?? []).map((e) => cname(e.name));
  const inst = (name) => {
    const e = m.materialEntries.find((x) => cname(x.name) === name);
    return e && (m.localMaterialBuffer?.materials?.[e.index] ?? m.preloadLocalMaterialInstances?.[e.index]?.Data);
  };
  check("an entry per decal on its game .mi, and off on chunk_invisible.mi", cname(inst("crate_stickers_decal_1")?.baseMaterial?.DepotPath) === dope && cname(inst("crate_stickers_decal_4")?.baseMaterial?.DepotPath) === bumps.mi && /chunk_invisible\.mi$/.test(cname(inst("off")?.baseMaterial?.DepotPath) ?? ""), entries.join(", "));
  check("off has its mask on, so it hides; the decals don't", Number(inst("off")?.enableMask) === 1 && ["crate_stickers_decal_1", "crate_stickers_decal_4"].every((n) => Number(inst(n)?.enableMask) === 0), `off ${inst("off")?.enableMask}`);
  const apps = Object.fromEntries((m.appearances ?? []).map((a) => [cname(a.Data.name), (a.Data.chunkMaterials ?? []).map(cname)]));
  const def = apps.default ?? [], st = apps.crate_stickers ?? [];
  const decalAt = st.map((c, i) => (/decal_/.test(c) ? i : -1)).filter((i) => i >= 0);
  check("the default look and crate_stickers, the same number of submeshes", !!apps.default && !!apps.crate_stickers && def.length === st.length, Object.keys(apps).join(", "));
  check("the decals shown in crate_stickers, off in the default, the parts the same in both", decalAt.length === 3 && decalAt.every((i) => def[i] === "off") && st.every((c, i) => decalAt.includes(i) || c === def[i]), `${st.join(", ")} | ${def.join(", ")}`);
  const infos = m.renderResourceBlob?.Data?.header?.renderChunkInfos ?? [];
  const lods = decalAt.map((i) => infos[i]?.lodMask);
  check("each decal submesh in the first level of detail only", lods.length === 3 && lods.every((l) => l === 1), `lodMask ${lods.join(", ")} of ${infos.length} submeshes`);
  const ent = JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(proj, look.entity) })).json).Data.RootChunk;
  check("the look's entity shows crate_stickers", cname(ent.components?.[0]?.meshAppearance) === "crate_stickers");
  const again = await core.addToProject({ item: made.folder, project: folders, call: bridge.call });
  const m2 = JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(proj, again.mesh) })).json).Data.RootChunk;
  const names2 = (m2.appearances ?? []).map((a) => cname(a.Data.name));
  check("adding again: one crate_stickers, the same entries", names2.filter((n) => n === "crate_stickers").length === 1 && m2.materialEntries.length === m.materialEntries.length, names2.join(", "));
  const rec = JSON.parse(fs.readFileSync(again.record, "utf8"));
  check("the record lists the look's decals", rec.looks?.find((l) => l.appearance === "crate_stickers")?.decals?.length === 3);

  // ---- a look with a weathered part and a decal, through EDGEmat's layerPart -----------------------------------
  const bundle = opt("--edgemat");
  if (bundle) {
    const edgemat = require(path.resolve(bundle));
    const own = edgemat.defaultCacheDir?.();
    const libDir = own && fs.existsSync(path.join(own, "library.json")) && edgemat.loadLibrary(own) ? own : path.join(data, "edgemat-cache");
    await core.weatherPart({ item: made.folder, part: "body", recipes: ["rusty-edges"], look: "rusty", base: "steel", version: "check" });
    await core.placeDecal({ item: made.folder, part: "topbox", decal: dope, side: "front", width: 0.25, look: "rusty", call: bridge.call });
    const layerPart = core.layerPartFrom(edgemat, bridge.client, folders.archive, libDir);
    const rr = await core.addToProject({ item: made.folder, project: folders, call: bridge.call, layerPart });
    const rl = rr.looks.find((l) => l.appearance === "crate_rusty");
    check("crate_rusty: the body weathered and a decal", rl?.parts.join(",") === "crate_body" && rl.decals.join(",") === "decal_1", rl ? `${rl.parts} / ${rl.decals} / ${rl.skipped.map((s) => s.why)}` : "none");
    const m3 = JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(proj, rr.mesh) })).json).Data.RootChunk;
    const a3 = Object.fromEntries((m3.appearances ?? []).map((a) => [cname(a.Data.name), (a.Data.chunkMaterials ?? []).map(cname)]));
    const layered = edgemat.layeredEntryName ? edgemat.layeredEntryName("crate_body", "crate_rusty") : "crate_body_crate_rusty";
    check(
      "in crate_rusty the body layered and its decal shown; crate_stickers' decals off there",
      a3.crate_rusty?.includes(layered) && a3.crate_rusty.includes("crate_rusty_decal_1") && !a3.crate_rusty.some((c) => /crate_stickers_decal/.test(c)) && !a3.default.some((c) => /decal_/.test(c)),
      `${Object.keys(a3).join(", ")}: ${a3.crate_rusty?.join(", ")}`,
    );
  } else console.log("     (no --edgemat: the look with a weathered part and a decal not checked)");

  // ---- through the built MCP server, as an assistant asks ------------------------------------------------------
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const { fileURLToPath } = await import("node:url");
  const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp/dist/server.cjs");
  const transport = new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data, EDGE_LIBRARY_CONFIG: path.join(data, "library.json") }, stderr: "ignore" });
  const client = new Client({ name: "decal-check", version: "1" });
  await client.connect(transport);
  try {
    const call = async (a) => {
      const r = await client.callTool({ name: "fab_decal", arguments: a });
      const text = r.content?.[0]?.text ?? "";
      return { error: !!r.isError, text, json: r.isError ? undefined : JSON.parse(text) };
    };
    const listed = await call({ action: "list", query: "dumpster" });
    check("fab_decal list: the dumpster's decals by a word", !listed.error && listed.json.count >= 5 && listed.json.decals.some((d) => d.mi === dope), listed.error ? listed.text : `${listed.json.count} of ${listed.json.of}`);
    const placed = await call({ action: "place", prop: made.name, part: "body", decal: dope, side: "back", width: 0.4, look: "mcp" });
    check("fab_decal place: on the back, its view to open", !placed.error && placed.json.triangles > 0 && placed.json.look === "crate_mcp" && fs.existsSync(placed.json.view), placed.error ? placed.text : `${placed.json.triangles} triangles`);
    const looks = await call({ action: "looks", prop: made.name });
    check("fab_decal looks: lists its decals", !looks.error && looks.json.some((l) => l.look === "crate_mcp" && l.decals.length === 1));
    const gone = await call({ action: "remove", prop: made.name, look: "mcp", id: "decal_1" });
    check("fab_decal remove: the look goes with its only decal", !gone.error && /gone/.test(gone.json.look) && !core.readWeather(raw).looks.some((l) => l.appearance === "crate_mcp"), gone.text);
  } finally {
    await client.close();
  }
} catch (e) {
  check("decals", false, e.stack ?? e.message);
} finally {
  bridge.client.stop();
}

console.log(failed ? `${failed} failed` : "all passed");
console.log(`scratch: ${data}`);
process.exit(failed ? 1 : 0);
