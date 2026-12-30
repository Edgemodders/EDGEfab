// FVa stage 1, Open a Car (docs/testing.md, "FVa: Open a Car"): finds the Type-66 Jen Rowley by its name in the
// game, opens it onto a scratch Desk through REDbridge (the game's files, not the game running), and checks the
// item: its looks, the parts of the look shown and where they sit, and view.glb drawn whole with the game's
// materials rendered. Then shows another look and checks the meshes were kept.
// Usage (after npm run build): node scripts/vehicle-check.mjs [--words "<car>"] [--look <look>] [--plain] [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-vehicle-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");

const words = opt("--words") ?? "type 66 jen rowley";
let second = opt("--look") ?? "urban_01";
const isType66 = !opt("--words");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const near = (a, b, tol = 0.02) => a.every((x, i) => Math.abs(x - b[i]) <= tol);

const bridge = await core.startBridge();
// --no-library: a PC where EDGEmat's material library was never built (EDGEweb's FVa1 part B, 2026-12-12: the body
// grey). EDGEmat's core keeps it in %LOCALAPPDATA%\EDGEmat; a scratch one, set after REDbridge has started.
const noLibrary = args.includes("--no-library");
const scratchLocal = noLibrary ? path.join(data, "localappdata") : undefined;
if (scratchLocal) {
  fs.mkdirSync(scratchLocal, { recursive: true });
  process.env.LOCALAPPDATA = scratchLocal;
}
try {
  // ---- found by its name ------------------------------------------------------------------------------------
  let t0 = Date.now();
  const found = await core.findVehicles(bridge.call, words);
  console.log(`     found ${found.length} in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${found.slice(0, 5).map((f) => `${f.title} (${f.record})`).join("; ")}`);
  check("found by its name in the game", found.length >= 1);
  const car = found[0];
  if (isType66) check("the Jen Rowley first, the player's record", car?.record === "Vehicle.v_sport2_quadra_type66_player" && car.look === "quadra_type66__basic_jen_rowley", car?.record);
  check("a search with no car says so", (await core.findVehicles(bridge.call, "zzqq nothing")).length === 0);

  // ---- opened -----------------------------------------------------------------------------------------------
  t0 = Date.now();
  const opened = await core.openVehicle({ record: car.record, call: bridge.call, version: "check", render: !args.includes("--plain"), log: (l) => args.includes("--verbose") && console.log(`     | ${l}`) });
  const first = (Date.now() - t0) / 1000;
  console.log(`     opened in ${first.toFixed(1)} s: ${opened.folder}`);
  const v = opened.vehicle;
  check("a Desk item, a .vehicle.asset folder", opened.folder.endsWith(".vehicle.asset") && fs.existsSync(path.join(opened.folder, "asset.json")));
  check("asset.json: a vehicle, from the game", opened.asset.kind === "vehicle" && opened.asset.madeFrom.game.vehicle === car.record && opened.asset.from === opened.asset.madeFrom.game.ent && opened.asset.license.source === "game");
  check("vehicle.json: its looks read", v.looks.length >= 2, `${v.looks.length}: ${v.looks.map((l) => l.appLook).join(", ")}`);
  check("the record's look shown first", v.shown === (car.look ?? v.shown), v.shown);
  const look = core.findLook(v, v.shown);
  const parts = look.parts.filter((p) => !p.off);
  console.log(`     ${look.appLook}: ${parts.length} parts shown, ${look.parts.length - parts.length} off: ${look.parts.filter((p) => p.off).map((p) => p.component).join(", ")}`);
  const d = core.describeLook(v);
  for (const [g, names] of Object.entries(d.groups)) console.log(`     ${g}: ${names.join(", ")}`);
  check("no shadow meshes or proxy among the parts", !look.parts.some((p) => /_shadow|proxy|fx_cutout/.test(p.mesh)));
  check("part names in plain words, unique", new Set(look.parts.map((p) => p.name)).size === look.parts.length);
  check("the view drawn", fs.existsSync(opened.view) && opened.parts > 10, `${opened.parts} parts, ${opened.rendered} with the game's materials, ${(fs.statSync(opened.view).size / 1e6).toFixed(1)} MB`);
  for (const n of opened.notes) console.log(`     note: ${n}`);
  if (!args.includes("--plain")) {
    if (noLibrary) {
      check("no library on the PC: EDGEfab built EDGEmat's", opened.library === "built" && fs.existsSync(path.join(scratchLocal, "EDGEmat", "library.json")), opened.library);
      check("every part painted, none plain", opened.rendered === opened.parts, `${opened.rendered} of ${opened.parts}`);
    } else check("EDGEmat's library there", opened.library === "ready" || opened.library === "built", opened.library);
    const lists = fs.readdirSync(path.join(path.dirname(opened.view), "textures")).filter((f) => f.endsWith(".json"));
    check("each kept render names the library it was drawn with", lists.length > 0 && lists.every((f) => typeof JSON.parse(fs.readFileSync(path.join(path.dirname(opened.view), "textures", f), "utf8")).library === "string"), `${lists.length} lists`);
  }

  if (isType66) {
    const part = (c) => look.parts.find((p) => p.component === c);
    // The rig's bones (game 2.5): door_front_left_a at -1.032,-0.796,0.189; hood_a -0.766,0.660,0.616;
    // wheel_back_right 0.860,-1.690,0 turned half round; the back wheels' own 0.11 m on top.
    check("the front left door on its bone", near(part("door_fl_a").at.p, [-1.032, -0.796, 0.189]), part("door_fl_a").at.p.map((x) => x.toFixed(3)).join(","));
    check("the hood on its bone", near(part("hood_a").at.p, [-0.766, 0.66, 0.616]));
    check("the body on Base, 0.44 m up", near(part("body_01").at.p, [0, 0, 0.44]));
    const wbr = part("wheel_01_br_a");
    check("the back right wheel turned half round, 0.11 m in", near(wbr.at.p, [0.75, -1.69, 0]) && Math.abs(Math.abs(wbr.at.q[2]) - 1) < 0.01, `${wbr.at.p.map((x) => x.toFixed(3))} q ${wbr.at.q.map((x) => x.toFixed(2))}`);
    check("the door's shadow left out, its sticker on the door", !part("door_fl_shadow") && near(part("door_fl_a_number_sticker").at.p, part("door_fl_a").at.p));
    check("the record's excluded components marked, not turned off (they name the rims)", ["wheel_01_fl_a", "hood_deathrace_02"].every((c) => part(c)?.excluded && !part(c)?.off));
    check("the body hides some submeshes (its chunk mask)", !!part("body_01").chunkMask);
    check("the body's look is special_01", part("body_01").appearance === "special_01");
  }

  // The view: one node per part under the car, inside a car-sized box.
  const doc = await new NodeIO().read(opened.view);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m) continue;
    const w = node.getWorldMatrix();
    for (const prim of m.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      const a = pos.getMin([]), b = pos.getMax([]);
      for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) {
        const p = [w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]];
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      }
    }
  }
  const size = hi.map((h, k) => h - lo[k]);
  console.log(`     view box: width ${size[0].toFixed(2)} m, height ${size[1].toFixed(2)} m, length ${size[2].toFixed(2)} m`);
  check("car-sized: 1.6 to 2.4 m wide, 1 to 2 m tall, 3.5 to 6 m long", size[0] > 1.6 && size[0] < 2.4 && size[1] > 1 && size[1] < 2 && size[2] > 3.5 && size[2] < 6);
  check("textures in the view", doc.getRoot().listTextures().length > 0 || args.includes("--plain"), `${doc.getRoot().listTextures().length}`);
  if (isType66 && !args.includes("--plain")) {
    // "Rendered" can't tell grey from painted (EDGEweb, 2026-12-12): the Jen Rowley's body must come out red.
    const { PNG } = require("pngjs");
    const body = doc.getRoot().listNodes().find((n) => n.getName() === "body_01");
    let best = { r: 0, g: 0, b: 0 };
    for (const prim of body?.getMesh()?.listPrimitives() ?? []) {
      const img = prim.getMaterial()?.getBaseColorTexture()?.getImage();
      if (!img) continue;
      const png = PNG.sync.read(Buffer.from(img));
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < png.data.length; i += 4) { r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; }
      const n = png.data.length / 4;
      if (r / n - g / n > best.r - best.g) best = { r: r / n, g: g / n, b: b / n };
    }
    check("the body painted red, not plain grey", best.r > 1.5 * best.g && best.r > 1.5 * best.b, `${body ? "" : "no node body_01; "}reddest of its pictures: ${[best.r, best.g, best.b].map((x) => x.toFixed(0)).join(",")}`);
  }

  // ---- another look -----------------------------------------------------------------------------------------
  t0 = Date.now();
  if (!isType66 && !opt("--look")) second = (v.looks.find((l) => l.name !== v.shown) ?? v.looks[0]).appLook;
  const other = await core.showLook(opened.folder, second, { call: bridge.call, render: !args.includes("--plain") });
  const again = (Date.now() - t0) / 1000;
  console.log(`     ${second} shown in ${again.toFixed(1)} s: ${other.parts} parts, ${other.rendered} rendered`);
  check(`another look shown (${second})`, other.look.endsWith(second) && core.readVehicleItem(opened.folder).shown === other.look);
  check("faster the second time (meshes kept)", again < first, `${again.toFixed(1)} s against ${first.toFixed(1)} s`);
  let threw = "";
  try { await core.showLook(opened.folder, "no_such_look", { call: bridge.call }); } catch (e) { threw = e.message; }
  check("a look it hasn't says so", /has no look/.test(threw), threw);

  // A render kept before 2026-12-12 (a plain list, no library named: perhaps drawn grey) is drawn again.
  if (!args.includes("--plain")) {
    const tex = path.join(path.dirname(opened.view), "textures");
    const lists = fs.readdirSync(tex).filter((f) => f.endsWith(".json"));
    const key = JSON.parse(fs.readFileSync(path.join(tex, lists[0]), "utf8")).library;
    for (const f of lists) fs.writeFileSync(path.join(tex, f), JSON.stringify(JSON.parse(fs.readFileSync(path.join(tex, f), "utf8")).materials));
    const lines = [];
    const redraw = await core.showLook(opened.folder, other.look, { call: bridge.call, log: (l) => lines.push(l) });
    const renders = lines.filter((l) => /materials rendered/.test(l)).length;
    const named = lists.filter((f) => JSON.parse(fs.readFileSync(path.join(tex, f), "utf8")).library === key).length;
    check("old kept renders (no library named) drawn again and kept with the library", redraw.library === "ready" && renders > 0 && named === renders, `${renders} drawn again, ${named} kept with the library`);
  }
  if (args.includes("--keep")) console.log(`     kept: ${opened.view}`);
} finally {
  bridge.client.stop?.();
  if (!args.includes("--keep")) fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
