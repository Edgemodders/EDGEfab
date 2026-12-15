// FVa stage 2, Change a look (docs/testing.md, "FVa2: Change a look"): opens the Type-66 Jen Rowley onto a scratch
// Desk, makes a look of the modder's own from it, and checks each change: the paint by words (drawn blue, the game's
// look still red), a part's appearance, the paint like another look, stickers off by their submeshes, a part off,
// the changes in plain words, reset, a look from a look keeping its paint, delete. The game's files are only read.
// Usage (after npm run build): node scripts/carlook-check.mjs [--keep] [--verbose]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-carlook-check-"));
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

/** A part's paint color in the view (its layered paint material's picture), and how many pieces it has: the body's,
 *  or another part's by its component (door_fl_a). */
async function body(view, component = "body_01") {
  const doc = await new NodeIO().read(view);
  const node = doc.getRoot().listNodes().find((n) => n.getName() === component);
  const prims = node?.getMesh()?.listPrimitives() ?? [];
  let best;
  const seen = [];
  for (const prim of prims) {
    const mat = prim.getMaterial();
    const img = mat?.getBaseColorTexture()?.getImage();
    if (!img) continue;
    const png = PNG.sync.read(Buffer.from(img));
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < png.data.length; i += 4) { r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; }
    const n = png.data.length / 4;
    seen.push(`${mat.getName()} ${[r / n, g / n, b / n].map((x) => x.toFixed(0)).join(",")}`);
    // The paint is the body's own material, named for the look's paint (special_ext_01, urban_ext01, rogue_ext01).
    if (/_ext_?\d+$/.test(mat.getName()) && !best) best = { r: r / n, g: g / n, b: b / n, name: mat.getName() };
  }
  if (args.includes("--verbose")) console.log(`     | body materials: ${seen.join("; ")}`);
  const nodes = doc.getRoot().listNodes().map((n) => n.getName());
  return { color: best, pieces: prims.length, nodes };
}
const rgb = (c) => (c ? [c.r, c.g, c.b].map((x) => x.toFixed(0)).join(",") : "none");

const bridge = await core.startBridge();
const call = bridge.call;
try {
  let t0 = Date.now();
  const opened = await core.openVehicle({ record: "Vehicle.v_sport2_quadra_type66_player", call, version: "check", log });
  const folder = opened.folder;
  console.log(`     opened in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${folder}`);
  const game = await body(opened.view);
  console.log(`     the Jen Rowley's body: ${rgb(game.color)}, ${game.pieces} pieces`);

  // ---- a new look ---------------------------------------------------------------------------------------------
  const look = core.newLook({ folder, from: "jen_rowley", title: "Night Rider" });
  let v = core.readVehicleItem(folder);
  check("a new look, named as the game names its own", look.name === "quadra_type66__basic_night_rider" && look.appLook === "night_rider" && look.made?.from === "quadra_type66__basic_jen_rowley", look.name);
  check("its parts copied from the Jen Rowley", JSON.stringify(look.parts) === JSON.stringify(core.findLook(v, "jen_rowley").parts));
  check("kept beside the game's looks", v.looks.length === opened.vehicle.looks.length + 1 && core.ownLooks(v).length === 1);
  check("found by its plain name", core.findLook(v, "night rider")?.name === look.name);
  check("the same name twice refused", /already/.test(await threw(() => core.newLook({ folder, from: "urban_01", title: "night rider" }))));
  check("a game look can't be changed", /game's looks/.test(await threw(() => core.changeLook(folder, "jen_rowley", { what: "part", part: "hood", on: false }, call))));

  // ---- its paints -----------------------------------------------------------------------------------------------
  t0 = Date.now();
  const paints = await core.lookPaints(call, folder, "night rider", log);
  console.log(`     ${paints.length} paints in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${paints.map((p) => `${path.basename(p.setup)} on ${p.parts.length} parts`).join("; ")}`);
  check("the body's paint first, the setup the Jen Rowley wears", /special_ext_01\.mlsetup$/.test(paints[0]?.setup ?? "") && paints[0].parts.includes("body"), paints[0]?.setup);
  check("its layers biggest first", paints[0]?.layers.length > 3 && paints[0].layers[0].share >= paints[0].layers[1].share, paints[0]?.layers.slice(0, 3).map((l) => `${l.index} ${l.surface} ${l.color ?? ""} ${(l.share * 100).toFixed(0)}%`).join("; "));

  // ---- paint by words -------------------------------------------------------------------------------------------
  const before = (await core.showLook(folder, "night rider", { call, log })).view;
  const same = await body(before);
  check("before any change the new look draws as the Jen Rowley", Math.abs(same.color.r - game.color.r) < 3 && Math.abs(same.color.b - game.color.b) < 3, rgb(same.color));
  // The paint named by its setup, as Change Look's menu names it (EDGEweb's run of 2026-12-14: the doors stayed red).
  const painted = await core.paintLook({ folder, look: "night rider", paint: paints[0].setup, words: { color: "blue" }, call, log });
  console.log(`     painted: ${painted.changed.join("; ")}${painted.notes.length ? ` (${painted.notes.join(" ")})` : ""}`);
  v = core.readVehicleItem(folder);
  const edit = core.findLook(v, "night rider").paints?.[0];
  check("the paint kept in the look's folder", !!edit && fs.existsSync(path.join(core.vehicleRaw(folder), edit.file)) && edit.changes.length === 1, edit?.file);
  check("on the biggest layer by default", painted.layer === paints[0].layers[0].index, `layer ${painted.layer}`);
  t0 = Date.now();
  const blue = await core.showLook(folder, "night rider", { call, log });
  const nb = await body(blue.view);
  console.log(`     drawn in ${((Date.now() - t0) / 1000).toFixed(1)} s, the body: ${rgb(nb.color)}`);
  check("the Night Rider's body drawn blue", nb.color && nb.color.b > nb.color.r * 1.2, rgb(nb.color));
  // The doors wear the same paint as its own setup (special_ext_01b): painting the body paints them too.
  check("the doors' twin setup painted with it", painted.changed.length === 2 && painted.changed.some((c) => /special_ext_01b/.test(c)) && painted.parts.includes("front left door"), painted.changed.join("; "));
  const door = await body(blue.view, "door_fl_a");
  check("the front left door drawn blue too", door.color && door.color.b > door.color.r * 1.2, rgb(door.color));
  const backView = (await core.showLook(folder, "jen_rowley", { call, log })).view;
  const back = await body(backView);
  check("the Jen Rowley still red", back.color.r > back.color.b * 1.5, rgb(back.color));
  const backDoor = await body(backView, "door_fl_a");
  check("the Jen Rowley's doors still red", backDoor.color && backDoor.color.r > backDoor.color.b * 1.5, rgb(backDoor.color));

  // ---- pieces, parts, appearances ------------------------------------------------------------------------------
  const pp = await core.partPieces(call, folder, "night rider", "body");
  console.log(`     the body's pieces: ${pp.pieces.map((p) => `${p.kind}${p.optional ? "*" : ""} ${p.on ? "on" : "off"}`).join(", ")}`);
  check("the body's appearances listed", pp.appearances.includes("urban_01") && pp.appearance === "special_01");
  check("stickers and decals among its pieces", pp.pieces.some((p) => p.kind === "decals" && p.optional));
  const dec = await core.changeLook(folder, "night rider", { what: "pieces", part: "body", pieces: "decals", on: false }, call);
  check("decals off: the body's mask changed", dec.changed.length === 1 && !!core.findPart(core.findLook(core.readVehicleItem(folder), "night rider"), "body").chunkMask, dec.changed.join("; "));
  const off = await body((await core.showLook(folder, "night rider", { call, log })).view);
  check("fewer pieces drawn on the body", off.pieces < nb.pieces, `${off.pieces} against ${nb.pieces}`);
  const again = await core.changeLook(folder, "night rider", { what: "pieces", part: "body", pieces: "decals", on: false }, call);
  check("off twice says so", !again.changed.length && /already/.test(again.notes.join(" ")));
  check("a piece it hasn't named", /no .* in/.test(await threw(() => core.changeLook(folder, "night rider", { what: "pieces", part: "body", pieces: "rainbows", on: false }, call))));

  // The whole car: every part's stickers, and the parts that are stickers (the door number stickers).
  const whole = await core.lookPieces(call, folder, "night rider");
  const st = whole.pieces.find((p) => p.kind === "stickers");
  check("the whole car's pieces: stickers on many parts, the number stickers among them", st?.on && st.parts.length > 5 && st.parts.includes("front left door number sticker"), st ? `${st.parts.length} parts` : whole.pieces.map((p) => p.kind).join(", "));
  const allOff = await core.changeLook(folder, "night rider", { what: "pieces", pieces: "stickers", on: false }, call);
  v = core.readVehicleItem(folder);
  let nrl = core.findLook(v, "night rider");
  check("stickers off on the whole car: the doors' too, and the number stickers", allOff.changed.some((c) => /^front left door: stickers off/.test(c)) && core.findPart(nrl, "front left door number sticker").off === true && !!core.findPart(nrl, "front left door").chunkMask, `${allOff.changed.length} changes`);
  const allOn = await core.changeLook(folder, "night rider", { what: "pieces", part: "car", pieces: "stickers", on: true }, call);
  v = core.readVehicleItem(folder);
  nrl = core.findLook(v, "night rider");
  const jr = core.findLook(v, "jen_rowley");
  const maskOf = (l, p) => core.findPart(l, p).chunkMask ?? "all";
  check(
    "and back on, as the Jen Rowley has them (the number sticker whole)",
    allOn.changed.length === allOff.changed.length && !core.findPart(nrl, "front left door number sticker").off &&
      ["front left door number sticker", "front left door", "trunk"].every((p) => maskOf(nrl, p) === maskOf(jr, p)),
    `${allOn.changed.length} changes, ${allOff.changed.length} off; door ${maskOf(nrl, "front left door")} against ${maskOf(jr, "front left door")}; number sticker ${maskOf(nrl, "front left door number sticker")} against ${maskOf(jr, "front left door number sticker")}`,
  );
  check("a piece no part has", /No part .* has rainbows/.test(await threw(() => core.changeLook(folder, "night rider", { what: "pieces", pieces: "rainbows", on: false }, call))));

  // A part off takes what hangs on it: the deathrace piece on the hood's slot, a door's mirror and number sticker.
  const hung = core.hangingOn(nrl, core.findPart(nrl, "front left door")).map((p) => p.name);
  check("what hangs on the front left door", hung.includes("front left mirror") && hung.includes("front left door number sticker") && !hung.includes("body"), hung.join(", "));
  check("nothing follows the body off its shared slot but what hangs on it", !core.hangingOn(nrl, core.findPart(nrl, "body")).some((p) => ["engine", "interior", "front window"].includes(p.name)), core.hangingOn(nrl, core.findPart(nrl, "body")).map((p) => p.name).join(", "));
  const hood = await core.changeLook(folder, "night rider", { what: "part", part: "hood", on: false });
  const noHood = await body((await core.showLook(folder, "night rider", { call, log })).view);
  check("the hood off: not drawn, nor the deathrace piece on it", /hood deathrace/.test(hood.changed[0] ?? "") && !noHood.nodes.includes("hood_a") && !noHood.nodes.includes("hood_deathrace_02"), hood.changed.join("; "));
  await core.changeLook(folder, "night rider", { what: "part", part: "hood", on: true });
  v = core.readVehicleItem(folder);
  check("the hood on: the deathrace piece with it", !core.findPart(core.findLook(v, "night rider"), "hood deathrace").off);

  const app = await core.changeLook(folder, "night rider", { what: "appearance", part: "body", appearance: "urban_01" }, call);
  v = core.readVehicleItem(folder);
  check("the body shows urban_01", core.findPart(core.findLook(v, "night rider"), "body").appearance === "urban_01", app.changed.join("; "));
  check("an appearance the mesh hasn't named", /no appearance/.test(await threw(() => core.changeLook(folder, "night rider", { what: "appearance", part: "body", appearance: "zebra" }, call))));
  const like = await core.changeLook(folder, "night rider", { what: "like", look: "rogue_01" });
  v = core.readVehicleItem(folder);
  check("painted like the Rogue: the body shows rogue_01", core.findPart(core.findLook(v, "night rider"), "body").appearance === "rogue_01" && like.changed.length > 1, `${like.changed.length - 1} parts`);
  const words = core.lookChanges(v, "night rider");
  console.log(`     the changes: ${words.join(" | ")}`);
  check("the changes in plain words", words.some((w) => /^Paint special_ext_01/.test(w)) && words.some((w) => /body shows rogue_01/.test(w)) && words.some((w) => /pieces off/.test(w)));

  // ---- a look from a look, reset, delete ----------------------------------------------------------------------
  const copy = core.newLook({ folder, from: "night rider", title: "Night Rider II" });
  check("a look from the modder's own keeps its paint (its own copy)", copy.paints?.length === 2 && copy.paints[0].file !== edit.file && fs.existsSync(path.join(core.vehicleRaw(folder), copy.paints[0].file)) && copy.made.from === "quadra_type66__basic_jen_rowley");
  const reset = await core.changeLook(folder, "night rider", { what: "reset" });
  v = core.readVehicleItem(folder);
  const nr = core.findLook(v, "night rider");
  check("reset: back as the Jen Rowley, paint gone", JSON.stringify(nr.parts) === JSON.stringify(core.findLook(v, "jen_rowley").parts) && !nr.paints && !fs.existsSync(path.join(core.vehicleRaw(folder), edit.file)), reset.changed.join("; "));
  const un = core.unpaintLook(folder, "night rider ii");
  check("paint put back as the game has it", un.changed.length === 2 && !core.findLook(core.readVehicleItem(folder), "night rider ii").paints);
  await core.showLook(folder, "night rider ii", { call, log });
  const del = core.deleteLook(folder, "night rider ii");
  v = core.readVehicleItem(folder);
  check("deleted, the view back on the look it came from", !core.findLook(v, "night rider ii") && del.shown === "quadra_type66__basic_jen_rowley" && !fs.existsSync(path.join(core.vehicleRaw(folder), "looks", "night_rider_ii")));
  check("a game look can't be deleted", /game's looks/.test(await threw(() => core.deleteLook(folder, "urban_01"))));

  // ---- through the MCP server: fab_vehicle_look, as an assistant calls it ---------------------------------------
  const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp");
  const mcp = createRequire(path.join(pkg, "package.json"));
  const { Client } = mcp("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = mcp("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "carlook-check", version: "1" });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
    const tool = async (args) => {
      const r = await client.callTool({ name: "fab_vehicle_look", arguments: { car: path.basename(folder, ".vehicle.asset"), ...args } }, undefined, { timeout: 600000 });
      const t = r.content[0].text;
      try {
        return JSON.parse(t);
      } catch {
        return { error: t };
      }
    };
    const made = await tool({ action: "new", from: "urban_01", title: "From MCP", draw: false });
    check("fab_vehicle_look new", made.look === "quadra_type66__basic_from_mcp", JSON.stringify(made).slice(0, 200));
    const ps = await tool({ action: "paints", look: "From MCP" });
    check("fab_vehicle_look paints: the body's first", /urban_ext01\.mlsetup$/.test(ps.paints?.[0]?.setup ?? ""), ps.paints?.[0]?.setup ?? ps.error);
    const pt = await tool({ action: "paint", look: "From MCP", color: "dark green" });
    check("fab_vehicle_look paint: drawn, the change said", !!pt.view && fs.existsSync(pt.view) && pt.changes?.some((c) => /color dark green/.test(c)), pt.error ?? pt.changed?.join("; "));
    if (pt.view) {
      const g = await body(pt.view);
      check("the body drawn green", g.color && g.color.g > g.color.r && g.color.g > g.color.b * 0.9, rgb(g.color));
    }
    const pc = await tool({ action: "pieces", look: "From MCP", part: "body" });
    check("fab_vehicle_look pieces", pc.pieces?.some((p) => p.kind === "stickers"), pc.error ?? pc.pieces?.map((p) => p.kind).join(", "));
    const ch = await tool({ action: "change", look: "From MCP", what: "pieces", part: "body", pieces: "stickers", on: false, draw: false });
    check("fab_vehicle_look change pieces", ch.changed?.length === 1, ch.error ?? ch.changed?.join("; "));
    const wc = await tool({ action: "pieces", look: "From MCP" });
    check("fab_vehicle_look pieces with no part: the whole car", wc.wholeCar === true && wc.pieces?.some((p) => p.kind === "decals" && p.parts.length > 3), wc.error ?? wc.pieces?.map((p) => p.kind).join(", "));
    const wd = await tool({ action: "change", look: "From MCP", what: "pieces", pieces: "decals", on: false, draw: false });
    check("fab_vehicle_look change pieces with no part: decals off on the whole car", wd.changed?.length > 3, wd.error ?? wd.changed?.join("; "));
    const gameLook = await tool({ action: "change", look: "urban_01", what: "part", part: "hood", on: false });
    check("fab_vehicle_look refuses a game look", /game's looks/.test(gameLook.error ?? ""), gameLook.error);
    const gone = await tool({ action: "delete", look: "From MCP" });
    check("fab_vehicle_look delete", gone.deleted === "From MCP", gone.error ?? JSON.stringify(gone));
  } catch (e) {
    check("through the MCP server", false, e.message);
  } finally {
    await client.close().catch(() => undefined);
  }
  if (args.includes("--keep")) console.log(`     kept: ${folder}`);
} finally {
  bridge.client.stop?.();
  if (!args.includes("--keep")) fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
