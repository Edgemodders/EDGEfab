// FVa stage 2, decals on a car (docs/testing.md, "FVa2: Decals on a car"): opens the Type-66 Jen Rowley onto a scratch
// Desk, makes a look of the modder's own and puts the game's decals on its parts: the car's own left and right, the
// top for the hood, a spot where the part isn't refused naming the part there, one behind the front tire named,
// drawn in the look and not in the game's, a part off hides its decal, a look from it keeps them, off by id and all,
// reset, and fab_vehicle_look's decal actions through the MCP server. The game's files are only read.
// Usage (after npm run build): node scripts/cardecal-check.mjs [--keep] [--verbose] [--no-mcp]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-cardecal-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");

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

/** A patch's middle, in the view's axes (glTF: X the car's right, Y up, -Z its front). */
async function middle(file) {
  const prim = (await new NodeIO().read(file)).getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = prim.getAttribute("POSITION");
  const s = [0, 0, 0], v = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, v);
    for (let c = 0; c < 3; c++) s[c] += v[c] / pos.getCount();
  }
  return s;
}
/** The view's node names, and a node's middle. */
async function viewOf(view) {
  const doc = await new NodeIO().read(view);
  return doc.getRoot().listNodes().map((n) => n.getName());
}
const fmt = (p) => p.map((x) => x.toFixed(2)).join(", ");

const bridge = await core.startBridge();
const call = bridge.call;
try {
  let t0 = Date.now();
  const opened = await core.openVehicle({ record: "Vehicle.v_sport2_quadra_type66_player", call, version: "check", log });
  const folder = opened.folder;
  const raw = core.vehicleRaw(folder);
  console.log(`     opened in ${secs(t0)} s`);
  core.newLook({ folder, from: "jen_rowley", title: "Tagged" });
  const decals = await core.gameDecals(call);
  const pic = (re) => decals.find((d) => d.kind === "picture" && d.texture && re.test(d.title)) ?? decals.find((d) => d.kind === "picture");
  const militech = pic(/militech/i), arasaka = pic(/arasaka/i);
  check("the game's decals read", decals.length > 50, `${decals.length}`);

  check("a game look refused", /game's looks/.test(await threw(() => core.decalCar({ folder, look: "jen_rowley", part: "hood", decal: militech.mi, call }))));
  check("a part that isn't there refused", /no part/.test(await threw(() => core.decalCar({ folder, look: "tagged", part: "wing", decal: militech.mi, call }))));
  const miss = await threw(() => core.decalCar({ folder, look: "tagged", part: "body", decal: militech.mi, side: "left", at: [0.5, 0.45], call, log }));
  check("the body's side where the door sits: refused, naming the door", /isn't there from the left .*the front left door is/.test(miss), miss);

  t0 = Date.now();
  const door = await core.decalCar({ folder, look: "tagged", part: "front left door", decal: militech.mi, side: "left", at: [0.5, 0.5], width: 0.4, call, log, version: "check" });
  const doorAt = await middle(path.join(raw, door.decal.patch));
  console.log(`     the door's decal in ${secs(t0)} s: ${door.triangles} triangles at ${fmt(doorAt)}; ${door.notes.join(" ")}`);
  check("on the front left door's outside: the car's own left (-X), not behind anything", doorAt[0] < -0.7 && !door.hidden && door.decal.side === "left", fmt(doorAt));
  check("its size: 40 cm, the height from the picture", door.decal.width === 0.4 && door.decal.height > 0.05, `${door.decal.width} x ${door.decal.height}`);
  check("its picture kept for the preview", !!door.decal.picture && fs.existsSync(path.join(raw, door.decal.picture)));
  const right = await core.decalCar({ folder, look: "tagged", part: "front right door", decal: militech.mi, side: "right", call, log });
  const rightAt = await middle(path.join(raw, right.decal.patch));
  check("the right door's from the right: +X", rightAt[0] > 0.7, fmt(rightAt));
  const hood = await core.decalCar({ folder, look: "tagged", part: "hood", decal: arasaka.mi, at: [0.25, 0.25], width: 0.3, call, log });
  const hoodAt = await middle(path.join(raw, hood.decal.patch));
  check("the hood's from the top by default, near its front", hood.decal.side === "top" && hoodAt[1] > 0.6 && hoodAt[2] < -0.8, `${hood.decal.side} at ${fmt(hoodAt)}`);
  const tire = await core.decalCar({ folder, look: "tagged", part: "body", decal: militech.mi, side: "left", at: [0.15, 0.5], width: 0.4, call, log });
  check("a spot behind the front wheel: placed, the tire named", /tire|wheel/.test(tire.hidden?.part ?? ""), tire.hidden ? `${tire.hidden.part}, ${tire.hidden.by} m` : "not hidden");
  core.undecalCar(folder, "tagged", tire.decal.id);

  let v = core.readVehicleItem(folder);
  const said = core.lookChanges(v, "tagged");
  check("said in plain words", said.some((s) => /^Decal militech 01 on the front left door \(left, 40 × \d+ cm\)$/.test(s)), said.join(" | "));
  t0 = Date.now();
  let drawn = await core.showLook(folder, "tagged", { call, log });
  let nodes = await viewOf(drawn.view);
  console.log(`     drawn in ${secs(t0)} s`);
  check("drawn in the look: a node per decal", ["decal_1", "decal_2", "decal_3"].every((n) => nodes.includes(n)), nodes.filter((n) => /^decal_/.test(n)).join(", "));
  const game = await viewOf((await core.showLook(folder, "jen_rowley", { call, log })).view);
  check("not in the Jen Rowley", !game.some((n) => /^decal_/.test(n)));

  await core.changeLook(folder, "tagged", { what: "part", part: "front left door", on: false }, call);
  nodes = await viewOf((await core.showLook(folder, "tagged", { call, log })).view);
  check("the door off: its decal not drawn, the others are", !nodes.includes("decal_1") && nodes.includes("decal_2"), nodes.filter((n) => /^decal_/.test(n)).join(", "));
  check("a decal on a part that's off refused", /is off/.test(await threw(() => core.decalCar({ folder, look: "tagged", part: "front left door", decal: militech.mi, call }))));
  await core.changeLook(folder, "tagged", { what: "part", part: "front left door", on: true }, call);

  const copy = core.newLook({ folder, from: "tagged", title: "Tagged Two" });
  check("a look from it keeps its decals, copied", copy.decals?.length === 3 && copy.decals.every((d) => d.patch.startsWith("looks/tagged_two/") && fs.existsSync(path.join(raw, d.patch))), copy.decals?.map((d) => d.patch).join(", "));
  const off = core.undecalCar(folder, "tagged", "decal_2");
  v = core.readVehicleItem(folder);
  check("one off by its id, its files gone", off.changed.length === 1 && core.findLook(v, "tagged").decals.length === 2 && !fs.existsSync(path.join(raw, right.decal.patch)), off.changed.join("; "));
  check("an unknown one says so", /has no decal/.test(core.undecalCar(folder, "tagged", "decal_9").notes[0] ?? ""));
  const all = core.undecalCar(folder, "tagged", "all");
  v = core.readVehicleItem(folder);
  check("all off", all.changed.length === 2 && !core.findLook(v, "tagged").decals);
  await core.changeLook(folder, "tagged two", { what: "reset" }, call);
  v = core.readVehicleItem(folder);
  check("reset takes them off", !core.findLook(v, "tagged two").decals && !fs.existsSync(path.join(raw, "looks", "tagged_two")));

  // ---- through the MCP server --------------------------------------------------------------------------------------
  if (!args.includes("--no-mcp")) {
    const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const server = path.resolve(here, "../../../packages/edgefab-mcp/dist/server.cjs");
    const client = new Client({ name: "cardecal-check", version: "1" });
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
      const put = await tool({ action: "decal", look: "Tagged", part: "trunk", decal: "arasaka 01", width: 0.3, draw: false });
      check("fab_vehicle_look decal", put.decal?.id === "decal_1" && put.decal.side === "top" && put.decal.partName === "trunk", put.error ?? JSON.stringify(put).slice(0, 200));
      const nope = await tool({ action: "decal", look: "Tagged", part: "body", decal: "arasaka 01", side: "left", at: [0.5, 0.45], draw: false });
      check("fab_vehicle_look decal where the door is: the door named", /front left door is/.test(nope.error ?? ""), nope.error);
      const un = await tool({ action: "undecal", look: "Tagged", decal: "decal_1", draw: false });
      check("fab_vehicle_look undecal", un.changed?.length === 1, un.error ?? JSON.stringify(un).slice(0, 200));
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
