// FMa, weathering on a part (docs/testing.md, "FMa: Weathering on a part"): a crate with a box on its top, made here
// onto a scratch Desk; its body weathered with three recipes, and each mask measured where it should and shouldn't be.
// With --bridge, the masks go through REDbridge into an .mlmask and back (needs the game's files, not the game running).
// With --item, a copy of a real Desk prop (a Tripo model) is weathered too, timed, with its preview model.
// Usage (after npm run build): node scripts/weather-check.mjs [--bridge] [--item <a .prop.asset folder>] [--part <name>]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-weather-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- the crate --------------------------------------------------------------------------------------------
// A box with each face in its own cell of a 3 x 2 UV grid, so a point on a face maps to a known texel.
function box(cx, cy, cz, sx, sy, sz) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  // Each face: corners a, b, c, d (a to b is s, a to d is t), outward winding a b c, a c d.
  const faces = {
    px: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    nx: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    py: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
    ny: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    pz: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    nz: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
  };
  const p = [], uv = [], idx = [], cells = {};
  Object.entries(faces).forEach(([name, q], f) => {
    const col = f % 3, row = Math.floor(f / 3), pad = 0.02;
    const u0 = col / 3 + pad, u1 = (col + 1) / 3 - pad, v0 = row / 2 + pad, v1 = (row + 1) / 2 - pad;
    // glTF's v runs down the picture; t (a to d) goes up the face, so it goes up the cell.
    const quv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    const base = p.length / 3;
    q.forEach((c, i) => { p.push(...c); uv.push(...quv[i]); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    cells[name] = { q, quv };
  });
  return { p, uv, idx, cells };
}

function mesh(doc, name, b) {
  const buf = doc.getRoot().listBuffers()[0];
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.p)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(b.uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(b.idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial(name).setBaseColorFactor([0.55, 0.6, 0.62, 1]));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}

// The body: 1.0 wide, 0.8 tall, 0.6 deep. On its top, a box 0.6 x 0.25 x 0.4, centred.
const body = box(0, 0.4, 0, 1.0, 0.8, 0.6);
const top = box(0, 0.925, 0, 0.6, 0.25, 0.4);
const doc = new Document();
doc.createBuffer();
const scene = doc.createScene();
scene.addChild(mesh(doc, "body", body));
scene.addChild(mesh(doc, "topbox", top));
const fixture = path.join(data, "crate.glb");
await new NodeIO().write(fixture, doc);

const made = await core.makeModel({ from: "file", file: fixture }, { version: "check" });
const parts = (made.prepared.parts ?? []).map((p) => p.name).sort().join(",");
check("the crate on the Desk, in 2 parts", parts === "body,topbox", parts);

// ---- weathered --------------------------------------------------------------------------------------------
let t0 = Date.now();
const r = await core.weatherPart({ item: made.folder, part: "body", recipes: ["rusty-edges", "dust", "grime"], look: "rusty", version: "check" });
console.log(`     ${((Date.now() - t0) / 1000).toFixed(1)} s for three masks at 512`);
check("the look's appearance", r.look.appearance === "crate_rusty", r.look.appearance);
const layers = r.look.parts[r.part.material]?.layers ?? [];
check("three layers, in order", layers.map((l) => l.recipe).join(",") === "rusty-edges,dust,grime", layers.map((l) => `${l.recipe} ${Math.round(l.coverage * 100)}%`).join(", "));
const list = fs.readFileSync(r.masklist, "utf8").trim().split("\n");
check("the .masklist names four pictures, layer 0 first", list.length === 4 && list.every((l) => fs.existsSync(path.join(r.folder, l))), list.join(" | "));
const read = (f) => PNG.sync.read(fs.readFileSync(path.join(r.folder, f)));
const l0 = read(list[0]);
check("layer 0 is white 4 x 4 (the base reads no mask)", l0.width === 4 && l0.height === 4 && l0.data.every((v) => v === 255));

const masks = list.slice(1).map(read);
check("the masks are 512 x 512", masks.every((m) => m.width === 512 && m.height === 512));

// A point on a face of the body, as its texel: s and t from 0 to 1 across the face.
const at = (mask, face, s, t) => {
  const { quv } = body.cells[face];
  const u = quv[0][0] + s * (quv[1][0] - quv[0][0]) + t * (quv[3][0] - quv[0][0]);
  const v = quv[0][1] + s * (quv[1][1] - quv[0][1]) + t * (quv[3][1] - quv[0][1]);
  const x = Math.min(511, Math.max(0, Math.floor(u * 512))), y = Math.min(511, Math.max(0, Math.floor(v * 512)));
  return mask.data[(y * 512 + x) * 4];
};
const mean = (mask, face, pts) => pts.reduce((a, [s, t]) => a + at(mask, face, s, t), 0) / pts.length;
const grid = (s0, s1, t0_, t1, n = 12) => {
  const out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push([s0 + ((s1 - s0) * (i + 0.5)) / n, t0_ + ((t1 - t0_) * (j + 0.5)) / n]);
  return out;
};
const ring = (w) => [...grid(0, 1, 0, w), ...grid(0, 1, 1 - w, 1), ...grid(0, w, 0, 1), ...grid(1 - w, 1, 0, 1)];

// Rusty edges: on the side faces, near the edges and not in the middle.
const [rust, dust, grime] = masks;
for (const face of ["px", "pz", "nz"]) {
  const middle = mean(rust, face, grid(0.3, 0.7, 0.3, 0.7));
  const rim = mean(rust, face, ring(0.03));
  check(`rusty edges on side ${face}: near the edges, not the middle`, rim > 90 && middle < 40 && rim > middle * 3, `edges ${rim.toFixed(0)}, middle ${middle.toFixed(0)}`);
}

// Dust: on the top where the sky is open, not under the box on top, not on the sides.
// The top face (py) runs x from -0.5 to 0.5 (s) and z from 0.3 to -0.3 (t); the box on top covers x -0.3 to 0.3, z -0.2 to 0.2.
const openTop = mean(dust, "py", [...grid(0.02, 0.15, 0.1, 0.9), ...grid(0.85, 0.98, 0.1, 0.9)]);
const underBox = mean(dust, "py", grid(0.4, 0.6, 0.4, 0.6));
const side = mean(dust, "px", grid(0.2, 0.8, 0.2, 0.8));
check("dust on the open top", openTop > 100, openTop.toFixed(0));
check("no dust under the box on top", underBox < 30, underBox.toFixed(0));
check("no dust on an upright side", side < 20, side.toFixed(0));

// Grime: beside the box on top (closed in), less at the top's outer edge, none in the middle of a side.
const nearBox = mean(grime, "py", [...grid(0.14, 0.19, 0.3, 0.7), ...grid(0.81, 0.86, 0.3, 0.7)]);
const outer = mean(grime, "py", [...grid(0.0, 0.04, 0.3, 0.7), ...grid(0.96, 1.0, 0.3, 0.7)]);
const openSide = mean(grime, "px", grid(0.3, 0.7, 0.3, 0.7));
check("grime beside the box on top, more than at the open rim", nearBox > outer + 40, `beside ${nearBox.toFixed(0)}, open rim ${outer.toFixed(0)}`);
check("no grime in the middle of an open side", openSide < 25, openSide.toFixed(0));

// Light and heavy: the same recipe covers more when heavier.
const wm = await core.loadWeatherModel(made.prepared.glb, r.part.material);
const recipe = core.weatherRecipe("rusty-edges");
const light = core.bakeMask(wm, recipe, { amount: 0.3 }).coverage, heavy = core.bakeMask(wm, recipe, { amount: 0.8 }).coverage;
check("heavy covers more than light", heavy > light * 1.3, `light ${(light * 100).toFixed(0)}%, heavy ${(heavy * 100).toFixed(0)}%`);
const again = core.bakeMask(wm, recipe, { amount: 0.55 });
const other = core.bakeMask(wm, recipe, { amount: 0.55, seed: 2 });
const same = Buffer.compare(Buffer.from(again.mask.data), Buffer.from(rust.data)) === 0;
const differs = Buffer.compare(Buffer.from(again.mask.data), Buffer.from(other.mask.data)) !== 0;
check("the same seed gives the same mask, another seed another", same && differs, `same ${same}, other differs ${differs}`);

// The record and the preview.
const record = core.readWeather(path.join(made.folder, "source", "raw", made.name));
check("weathering.json holds the look", record.looks.length === 1 && record.looks[0].appearance === "crate_rusty");
const view = r.look.view && path.join(made.folder, "source", "raw", made.name, r.look.view);
check("a preview model to open in 3D", !!view && fs.existsSync(view), view ?? "none");
check("a part that isn't there is refused in plain words", await core.weatherPart({ item: made.folder, part: "handle", recipes: ["dust"] }).then(() => false, (e) => /No part called handle\. Its parts: /.test(e.message)));
check("a recipe that isn't there is refused in plain words", await core.weatherPart({ item: made.folder, part: "body", recipes: ["moss"] }).then(() => false, (e) => /No weathering called moss/.test(e.message)));

// The other part in the same look, then taken off again.
await core.weatherPart({ item: made.folder, part: "topbox", recipes: ["dust"], look: "rusty", version: "check" });
check("a second part joins the same look", Object.keys(core.readWeather(path.join(made.folder, "source", "raw", made.name)).looks[0].parts).length === 2);
const previewTextures = async (glb) => (await new NodeIO().read(glb)).getRoot().listTextures().map((t) => t.getName());
const lookView = path.join(made.folder, "source", "raw", made.name, "weathering", "rusty", "view.glb");
const tintedBoth = await previewTextures(lookView);
await core.removeWeather(made.folder, "rusty", "topbox", "check");
const after = core.readWeather(path.join(made.folder, "source", "raw", made.name));
check("taking one part off keeps the look", after.looks.length === 1 && Object.keys(after.looks[0].parts).length === 1);
const tintedAfter = await previewTextures(lookView);
check(
  "its preview is drawn again without that part",
  tintedBoth.includes("crate_topbox_weathered") && !tintedAfter.includes("crate_topbox_weathered") && tintedAfter.includes("crate_body_weathered"),
  `before: ${tintedBoth.filter((t) => t.endsWith("_weathered")).join(", ")}; after: ${tintedAfter.filter((t) => t.endsWith("_weathered")).join(", ")}`,
);

// Rename: the look follows the prop's new name, masks and all.
const renamed = await core.renameItem(made.folder, "Old Crate", { version: "check" });
const rraw = path.join(renamed.folder, "source", "raw", renamed.name);
const rlook = core.readWeather(rraw).looks[0];
const rpart = rlook && Object.keys(rlook.parts)[0];
const rlist = rpart && path.join(rraw, "weathering", "rusty", `${rpart}.masklist`);
const rfiles = rlist && fs.existsSync(rlist) ? fs.readFileSync(rlist, "utf8").trim().split("\n") : [];
check(
  "Rename: the look takes the new name, its masks found",
  rlook?.appearance === "old_crate_rusty" && rpart === "old_crate_body" && rfiles.length === 4 && rfiles.every((f) => fs.existsSync(path.join(rraw, "weathering", "rusty", f))) && rlook.parts[rpart].layers.every((l) => fs.existsSync(path.join(rraw, "weathering", "rusty", l.mask))),
  `${rlook?.appearance}, ${rpart}, ${rfiles.join(" | ")}`,
);
const rdoc = await new NodeIO().read(path.join(rraw, "weathering", "rusty", "view.glb"));
const rnames = rdoc.getRoot().listMaterials().map((m) => m.getName());
check("Rename: the names inside the look's preview too", rnames.length > 0 && rnames.every((n) => n.startsWith("old_crate_")), rnames.join(", "));
await core.renameItem(renamed.folder, "crate", { version: "check" });

// ---- through the built MCP server, as an assistant asks --------------------------------------------------------
{
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const { fileURLToPath } = await import("node:url");
  const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp/dist/server.cjs");
  const transport = new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data, EDGE_LIBRARY_CONFIG: path.join(data, "library.json") }, stderr: "ignore" });
  const client = new Client({ name: "weather-check", version: "1" });
  await client.connect(transport);
  const call = async (a) => {
    const r = await client.callTool({ name: "fab_weather", arguments: a });
    const text = r.content?.[0]?.text ?? "";
    return { error: !!r.isError, text, json: r.isError ? undefined : JSON.parse(text) };
  };
  const tools = await client.listTools();
  const tool = tools.tools.find((t) => t.name === "fab_weather");
  check("fab_weather lists its kinds and says the game material waits for EDGEmat", !!tool && WeatherIds().every((id) => tool.description.includes(`'${id}'`)) && /EDGEmat #22/.test(tool.description));
  let res = await call({ prop: "crate", part: "topbox", kinds: ["dust", "Rust streaks"], look: "dusty", amount: 0.8 });
  check("fab_weather weathers a part", !res.error && res.json.look === "crate_dusty" && res.json.layers.length === 2 && fs.existsSync(res.json.view), res.error ? res.text : `${res.json.look}: ${res.json.layers.map((l) => `${l.kind} ${l.covers}`).join(", ")}`);
  res = await call({ prop: "crate", action: "list" });
  check("fab_weather lists the looks", !res.error && res.json.looks.map((l) => l.appearance).sort().join(",") === "crate_dusty,crate_rusty", res.error ? res.text : res.json.looks.map((l) => l.appearance).join(","));
  res = await call({ prop: "crate", part: "handle" });
  check("fab_weather: a missing part in plain words", res.error && /No part called handle/.test(res.text), res.text);
  res = await call({ prop: "crate", action: "remove", look: "dusty" });
  check("fab_weather removes a look", !res.error && res.json.looks.length === 1, res.text.slice(0, 80));
  await client.close();
}
function WeatherIds() {
  return core.WeatherPresets.map((r) => r.id);
}

// ---- through REDbridge --------------------------------------------------------------------------------------
if (args.includes("--bridge")) {
  const bridge = await core.startBridge();
  try {
    const root = path.join(data, "project", "source");
    const rawDir = path.join(root, "raw"), archiveDir = path.join(root, "archive");
    const where = path.join(rawDir, "edgefab_check", "weathering");
    fs.mkdirSync(where, { recursive: true });
    fs.cpSync(r.folder, where, { recursive: true });
    const listFile = path.join(where, path.basename(r.masklist));
    const imported = await bridge.call("project.import", { file: listFile, rawDir, archiveDir });
    const mlmask = path.join(archiveDir, "edgefab_check", "weathering", path.basename(r.masklist).replace(/\.masklist$/, ".mlmask"));
    check("REDbridge makes the .mlmask", fs.existsSync(mlmask), JSON.stringify(imported.written ?? imported));
    const back = path.join(data, "project", "back");
    await bridge.call("project.export", { file: mlmask, rawDir: back, archiveDir });
    const backDir = path.join(back, "edgefab_check", "weathering");
    // REDbridge writes the list with Windows line ends.
    const backList = fs.readFileSync(path.join(backDir, path.basename(r.masklist)), "utf8").trim().split(/\r?\n/);
    check("it comes back with four layers", backList.length === 4, backList.length);
    // The .mlmask compresses its tiles, so a hard edge moves a little; on average the mask is as it went in.
    let worst = 0, sum = 0, n = 0;
    for (let i = 1; i < 4; i++) {
      const a = read(list[i]), b = PNG.sync.read(fs.readFileSync(path.join(backDir, backList[i])));
      for (let k = 0; k < a.data.length; k += 4) {
        const d = Math.abs(a.data[k] - b.data[k]);
        worst = Math.max(worst, d);
        sum += d;
        n++;
      }
    }
    check("its masks as they went in, on average within 1 of 255", sum / n <= 1 && worst <= 40, `mean difference ${(sum / n).toFixed(2)}, largest ${worst}`);
  } catch (e) {
    check("through REDbridge", false, e.message);
  } finally {
    bridge.client.stop();
  }
}

// ---- a real Desk prop ---------------------------------------------------------------------------------------
const real = opt("--item");
if (real) {
  const copy = path.join(core.deskDir(), path.basename(real));
  fs.cpSync(real, copy, { recursive: true });
  const name = path.basename(copy, ".prop.asset");
  const prepared = core.readPrepared(path.join(copy, "source", "raw", name));
  const part = opt("--part") ?? (prepared.parts?.slice().sort((a, b) => b.share - a.share)[0]?.name ?? prepared.materials[0]);
  t0 = Date.now();
  const w = await core.weatherPart({ item: copy, part, recipes: ["rusty-edges", "grime"], look: "weathered", version: "check" });
  const s = (Date.now() - t0) / 1000;
  const ls = w.look.parts[w.part.material].layers;
  check(`${name}'s ${w.part.name} weathered`, ls.every((l) => l.coverage > 0.01 && l.coverage < 0.8), `${s.toFixed(1)} s; ${ls.map((l) => `${l.label} ${Math.round(l.coverage * 100)}%`).join(", ")}`);
  check(`${name}: under a minute`, s < 60, `${s.toFixed(1)} s`);
  check(`${name}: its preview model`, !!w.look.view && fs.existsSync(path.join(copy, "source", "raw", name, w.look.view)));
  console.log(`     masks in ${w.folder}`);
}

console.log(failed ? `${failed} failed` : "all passed");
console.log(`scratch: ${data}`);
process.exit(failed ? 1 : 0);
