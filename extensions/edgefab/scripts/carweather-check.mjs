// FVa stage 2, weathering on a car's paint (docs/testing.md, "FVa2: Weathering on a car"): opens the Type-66 Jen
// Rowley onto a scratch Desk, makes a look of the modder's own and weathers its body paint: the paints that can take
// it and their dust layers, the masks baked at the mask set's largest layer, every setup on the mask set edited (the
// body's and the doors' twin), the view drawn weathered while the game's look stays clean, too many kinds refused, a
// recipe cut to the room there is, painting after weathering, a look from it keeping its masks, taking it off,
// reset, and fab_vehicle_look's weather actions through the MCP server. The game's files are only read.
// Usage (after npm run build): node scripts/carweather-check.mjs [--keep] [--verbose] [--no-mcp]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-carweather-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const log = (l) => args.includes("--verbose") && console.log(`     | ${l}`);
const threw = async (f) => {
  try {
    await f();
    return "";
  } catch (e) {
    return e.message;
  }
};
const secs = (t0) => ((Date.now() - t0) / 1000).toFixed(1);

/** A part's paint picture in the view: its mean color, and the picture itself. */
async function paintOf(view, component = "body_01") {
  const doc = await new NodeIO().read(view);
  const node = doc.getRoot().listNodes().find((n) => n.getName() === component);
  for (const prim of node?.getMesh()?.listPrimitives() ?? []) {
    const mat = prim.getMaterial();
    const img = mat?.getBaseColorTexture()?.getImage();
    if (!img || !/_ext_?\d+$/.test(mat.getName())) continue;
    const png = PNG.sync.read(Buffer.from(img));
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < png.data.length; i += 4) { r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; }
    const n = png.data.length / 4;
    return { r: r / n, g: g / n, b: b / n, png };
  }
  return undefined;
}
const rgb = (c) => (c ? [c.r, c.g, c.b].map((x) => x.toFixed(0)).join(",") : "none");
/** How many pixels of two pictures of one size differ by more than 24 in a channel. */
const differ = (a, b) => {
  if (!a || !b || a.png.data.length !== b.png.data.length) return -1;
  let n = 0;
  for (let i = 0; i < a.png.data.length; i += 4) if (Math.max(...[0, 1, 2].map((c) => Math.abs(a.png.data[i + c] - b.png.data[i + c]))) > 24) n++;
  return n;
};
const setupOf = (raw, file) => JSON.parse(fs.readFileSync(path.join(raw, file), "utf8"));
/** A setup JSON's layers: WolvenKit's current shape keeps them under Data.RootChunk.layers. */
const layersOf = (j) => (j.Data?.RootChunk?.layers ?? []).map((l) => ({ material: String(l.material?.DepotPath?.$value ?? l.material?.DepotPath ?? ""), opacity: l.opacity, tile: Number(l.matTile), color: String(l.colorScale?.$value ?? l.colorScale ?? "") }));

const bridge = await core.startBridge();
const call = bridge.call;
try {
  let t0 = Date.now();
  const opened = await core.openVehicle({ record: "Vehicle.v_sport2_quadra_type66_player", call, version: "check", log });
  const folder = opened.folder;
  const raw = core.vehicleRaw(folder);
  console.log(`     opened in ${secs(t0)} s: ${folder}`);
  const gameView = await paintOf(opened.view);
  core.newLook({ folder, from: "jen_rowley", title: "Barn Find" });

  // ---- the paints that can take weathering -------------------------------------------------------------------
  t0 = Date.now();
  const paints = await core.carPaintsToWeather(call, folder, "barn find");
  const body = paints[0];
  console.log(`     paints read in ${secs(t0)} s: ${paints.map((p) => `${p.paint} [${p.slots.map((s) => `${s.layer} ${s.was}`).join(", ")}]`).join("; ")}`);
  check("the body's paint first, on its mask set", /type66__ext01\.mlmask$/.test(body?.mask ?? "") && body.parts.includes("body") && body.parts.includes("front left door"), body?.paint);
  check("read by the body's setup and the doors' twin", ["special_ext_01.mlsetup", "special_ext_01b.mlsetup"].every((s) => body.setups.some((x) => x.endsWith(s))), body.setups.map((s) => path.basename(s)).join(", "));
  check("its dust layers can be taken over", body.slots.length >= 2 && body.slots.every((s) => /dust|dirt|grime|rust|mud/i.test(s.was)), body.slots.map((s) => `${s.layer} ${s.was}`).join(", "));
  check("the deathrace bumper's paint is its own", paints.some((p) => /sampson/.test(p.mask)), paints.map((p) => path.basename(p.mask)).join(", "));
  check("a game look can't be weathered", /game's looks/.test(await threw(() => core.weatherCar({ folder, look: "jen_rowley", kinds: ["dust"], call }))));
  const room = body.slots.length;
  check("more kinds than dust layers refused, naming the room", new RegExp(`${room} dust or grime layer`).test(await threw(() => core.weatherCar({ folder, look: "barn find", kinds: ["rusty-edges", "dust", "grime", "rust-streaks", "worn-edges", "rust-all-over"].slice(0, room + 1), call }))));

  // ---- weathering the body ----------------------------------------------------------------------------------
  const clean = await core.showLook(folder, "barn find", { call, log });
  const cleanView = await paintOf(clean.view);
  t0 = Date.now();
  const w = await core.weatherCar({ folder, look: "barn find", kinds: ["rusty-edges", "dust"], call, log, version: "check" });
  console.log(`     weathered in ${secs(t0)} s: ${w.layers.map((l) => `${l.label} layer ${l.layer} ${(l.coverage * 100).toFixed(1)}%`).join(", ")}`);
  check("two kinds on the first two dust layers", w.layers.length === 2 && w.layers[0].layer === body.slots[0].layer && w.layers[1].layer === body.slots[1].layer, w.layers.map((l) => l.layer).join(", "));
  const masks = w.layers.map((l) => PNG.sync.read(fs.readFileSync(path.join(raw, l.file))));
  let v = core.readVehicleItem(folder);
  let look = core.findLook(v, "barn find");
  const size = look.weathering?.[0]?.size;
  check("masks at the mask set's largest layer (1024² on the Type-66)", size === 1024 && masks.every((m) => m.width === size && m.height === size), `${size}; ${masks.map((m) => `${m.width}x${m.height}`).join(", ")}`);
  check("each finds somewhere to go, not everywhere", w.layers.every((l) => l.coverage > 0.01 && l.coverage < 0.7), w.layers.map((l) => l.coverage).join(", "));
  check("the body's and the doors' setups both changed", w.changed.length >= 2 && w.changed.some((c) => /^special_ext_01b /.test(c)) && w.changed.some((c) => /^special_ext_01 /.test(c)), w.changed.join("; "));
  const edits = Object.fromEntries((look.paints ?? []).map((p) => [path.basename(p.setup), layersOf(setupOf(raw, p.file))]));
  const bodyLayers = edits["special_ext_01.mlsetup"];
  check(
    "the taken layers wear the kinds' surfaces, rust fully on, dust at 0.56",
    bodyLayers && /rust_thick_rough/.test(bodyLayers[w.layers[0].layer].material) && /dust_light/.test(bodyLayers[w.layers[1].layer].material) && Number(bodyLayers[w.layers[0].layer].opacity) === 1 && Math.abs(Number(bodyLayers[w.layers[1].layer].opacity) - 0.56) < 0.01,
    bodyLayers ? w.layers.map((l) => `${l.layer} ${path.basename(bodyLayers[l.layer].material)} ${bodyLayers[l.layer].opacity}`).join("; ") : "no edit",
  );
  // The paint's dust layers are stretched flat (0.01): kept, the rust was one blurred patch in the game (FVa4).
  check(
    "tiled and colored as the game's own cars wear them",
    bodyLayers && Math.abs(bodyLayers[w.layers[0].layer].tile - 27.69) < 0.01 && Math.abs(bodyLayers[w.layers[1].layer].tile - 103.39) < 0.01 && bodyLayers[w.layers[0].layer].color === "null_null" && bodyLayers[w.layers[1].layer].color === "ce29f1_48e702",
    bodyLayers ? w.layers.map((l) => `${l.layer} tile ${bodyLayers[l.layer].tile} color ${bodyLayers[l.layer].color}`).join("; ") : "no edit",
  );
  const shown = (await core.lookPaints(call, folder, "barn find"))[0].layers;
  const colorOf = (i) => shown.find((l) => l.index === i);
  check("the weathered layers named by their kinds", w.layers.every((l) => colorOf(l.layer)?.weathering === l.label), w.layers.map((l) => `${l.layer} ${colorOf(l.layer)?.weathering} ${colorOf(l.layer)?.color}`).join("; "));
  check("in the doors' twin too", /rust_thick_rough/.test(edits["special_ext_01b.mlsetup"]?.[w.layers[0].layer]?.material ?? ""));
  check("the edits are weathering's alone (no paint words)", (look.paints ?? []).every((p) => p.changes.length === 0));
  const said = core.lookChanges(v, "barn find");
  check("said in plain words", said.some((s) => /^Weathering on type66__ext01 .*Rusty edges \(layer \d+, was dust/.test(s)) && !said.some((s) => /^Paint /.test(s)), said.join(" | "));

  t0 = Date.now();
  const drawn = await core.showLook(folder, "barn find", { call, log });
  const weatheredView = await paintOf(drawn.view);
  const changedPx = differ(cleanView, weatheredView);
  console.log(`     drawn in ${secs(t0)} s; body ${rgb(cleanView)} -> ${rgb(weatheredView)}, ${changedPx} pixels changed`);
  check("drawn weathered: the body's paint picture changed in places", changedPx > 2000 && changedPx < cleanView.png.width * cleanView.png.height * 0.7, `${changedPx} of ${cleanView?.png.width}²`);
  const again = await core.showLook(folder, "jen_rowley", { call, log });
  check("the game's Jen Rowley still clean", differ(gameView, await paintOf(again.view)) === 0);

  // ---- a recipe, painting after, a look from it ----------------------------------------------------------------
  const r = await core.weatherCar({ folder, look: "barn find", recipe: "Harbour rust", call, log });
  check("a recipe with more kinds than room: cut, and said", r.layers.length === room && r.notes.some((n) => /left out/.test(n)) && r.layers[0].recipe === "rusty-edges", `${r.layers.map((l) => l.label).join(", ")}; ${r.notes.find((n) => /left out/.test(n))}`);
  v = core.readVehicleItem(folder);
  check("weathered again: one weathering on the paint, the recipe named", core.findLook(v, "barn find").weathering.length === 1 && core.findLook(v, "barn find").weathering[0].recipe === "Harbour rust");
  const painted = await core.paintLook({ folder, look: "barn find", words: { color: "dark blue" }, call, log });
  v = core.readVehicleItem(folder);
  look = core.findLook(v, "barn find");
  const after = layersOf(setupOf(raw, look.paints.find((p) => p.setup.endsWith("special_ext_01.mlsetup")).file));
  check("painting after weathering paints the main color, not a weathered layer", painted.layer === 0 && painted.changed.every((c) => /layer 0:/.test(c)), painted.changed.join("; "));
  check("and keeps the weathered layers", /rust_thick_rough/.test(after[r.layers[0].layer].material));
  const listed = (await core.lookPaints(call, folder, "barn find"))[0];
  check("the paint's layers: the weathered ones last, marked", listed.layers.at(-1)?.weathering !== undefined && !listed.layers[0].weathering, listed.layers.map((l) => `${l.index}${l.weathering ? ` (${l.weathering})` : ""}`).join(", "));
  const copy = core.newLook({ folder, from: "barn find", title: "Barn Find Two" });
  check("a look from it keeps its weathering and masks", copy.weathering?.length === 1 && copy.weathering[0].layers.every((l) => l.file.startsWith("looks/barn_find_two/") && fs.existsSync(path.join(raw, l.file))), copy.weathering?.[0]?.layers.map((l) => l.file).join(", "));

  // ---- off again -------------------------------------------------------------------------------------------------
  const off = await core.unweatherCar(folder, "barn find", call);
  v = core.readVehicleItem(folder);
  look = core.findLook(v, "barn find");
  const backBody = layersOf(setupOf(raw, look.paints.find((p) => p.setup.endsWith("special_ext_01.mlsetup")).file));
  check("taken off: layers back as the game has them", off.changed.length === 1 && !look.weathering && r.layers.every((l) => /dust/.test(backBody[l.layer].material)), off.changed.join("; "));
  check(
    "the body and doors keep their blue; the inner door panels (weathering only) go back",
    ["special_ext_01.mlsetup", "special_ext_01b.mlsetup"].every((s) => look.paints.some((p) => p.setup.endsWith(s) && p.changes.length)) && !look.paints.some((p) => /suburban_ext0\d\.mlsetup$/.test(p.setup)),
    look.paints.map((p) => `${path.basename(p.setup)} ${p.changes.length}`).join(", "),
  );
  check("its masks gone", !fs.existsSync(path.join(raw, "looks", "barn_find", "weathering", "type66__ext01")));
  const none = await core.unweatherCar(folder, "barn find", call);
  check("taking off nothing says so", !none.changed.length && /isn't weathered/.test(none.notes[0] ?? ""));
  const unp = core.unpaintLook(folder, "barn find two");
  v = core.readVehicleItem(folder);
  check("the paint put back takes its weathering with it", !core.findLook(v, "barn find two").weathering && unp.notes.some((n) => /weathering/.test(n)), unp.notes.join(" "));
  await core.weatherCar({ folder, look: "barn find two", kinds: ["grime"], call, log });
  await core.changeLook(folder, "barn find two", { what: "reset" }, call);
  v = core.readVehicleItem(folder);
  check("reset takes the weathering off", !core.findLook(v, "barn find two").weathering && !fs.existsSync(path.join(raw, "looks", "barn_find_two")));

  // ---- through the MCP server --------------------------------------------------------------------------------------
  if (!args.includes("--no-mcp")) {
    const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const server = path.resolve(here, "../../../packages/edgefab-mcp/dist/server.cjs");
    const client = new Client({ name: "carweather-check", version: "1" });
    try {
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
      const tool = async (a) => {
        const res = await client.callTool({ name: "fab_vehicle_look", arguments: { car: folder, ...a } }, undefined, { timeout: 600_000 });
        const text = res.content?.[0]?.text ?? "{}";
        try {
          return JSON.parse(text);
        } catch {
          return { error: text };
        }
      };
      const ps = await tool({ action: "weathering", look: "Barn Find" });
      check("fab_vehicle_look weathering: the paints and their room", ps.paints?.[0]?.slots?.length === room, ps.error ?? JSON.stringify(ps).slice(0, 200));
      const wt = await tool({ action: "weather", look: "Barn Find", kinds: ["dust"], amount: 0.3, draw: false });
      check("fab_vehicle_look weather", wt.layers?.length === 1 && wt.layers[0].label === "Dust on top", wt.error ?? JSON.stringify(wt).slice(0, 200));
      const un = await tool({ action: "unweather", look: "Barn Find", draw: false });
      check("fab_vehicle_look unweather", un.changed?.length === 1, un.error ?? JSON.stringify(un).slice(0, 200));
    } catch (e) {
      check("through the MCP server", false, e.message);
    } finally {
      await client.close().catch(() => undefined);
    }
  }
  if (args.includes("--keep")) console.log(`     kept: ${folder}`);
} finally {
  bridge.client.stop?.();
  if (!args.includes("--keep")) fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
