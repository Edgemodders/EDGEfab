// FSb, a shell from words (docs/testing.md, "FSb: A building from words"): words read into a plan and its changes, then
// buildings laid out from the game's pieces and measured from their triangles (no hole through a wall or the roof, no
// two pieces in one place), and one made on a scratch Desk, changed, swapped and undone, in the assistant's tool too.
// Usage (after npm run build:edgemat here and npm run build in packages/edgefab-mcp):
//   node scripts/building-check.mjs [--all] [--data <folder>] [--part <i>/<n>] [--draw]
// --all: every style; --data: a scratch data folder kept between runs, so kits already read aren't read again;
// --part: only every n-th style from i, and only the first part does the rest; --draw: in the game's materials.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
const kept = arg("--data"), temp = kept ? undefined : fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-building-check-"));
process.env.EDGEFAB_DATA = path.resolve(kept ?? temp); // never the modder's own
const core = require("../dist/core.js");
const base = core.deskDir(); // in the scratch data folder
let folder;
const { NodeIO } = require("@gltf-transform/core");
const [part, parts] = (arg("--part") ?? "0/1").split("/").map(Number);

let failed = 0, n = 0;
const check = (what, ok, detail = "") => {
  n++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const seconds = (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`;

/**
 * Holes in a building, by its triangles: cells of 10 cm on each side and the roof with nothing behind them. Only what
 * faces the eye counts, as the game draws it. `rim`: gaps between the roof and the walls' tops, square metres; `back`:
 * the share of the roof's edge that is see-through from the roof.
 */
async function holes(call, kit, l) {
  const store = core.kitsDir();
  await core.keepMeshes(call, l.parts.map((p) => p.mesh), store);
  const W = l.plan.width, D = l.plan.depth, H = l.height, Step = 0.1;
  const sheets = { front: [W, H], back: [W, H], left: [D, H], right: [D, H], roof: [W, D], rim: [W + 3, D + 3] };
  for (const k of ["front", "back", "left", "right"]) for (const w of ["out", "in"]) sheets[`${k} edge ${w}`] = [k === "front" || k === "back" ? W : D, 2.2];
  const roofs = l.parts.filter((p) => p.role === "roof");
  const lid = Math.max(H, ...roofs.map((p) => p.at[2] + (kit.pieces.find((x) => x.mesh === p.mesh)?.box.max[2] ?? 0))) + 0.25; // a lip lower than this is seen from above
  const hit = Object.fromEntries(Object.entries(sheets).map(([k, [a, b]]) => [k, { cols: Math.round(a / Step), rows: Math.round(b / Step), on: new Uint8Array(Math.round(a / Step) * Math.round(b / Step)) }]));
  // Along, up, and how far inside the outline: more than 2 m in is another side's.
  const views = {
    front: (x, y, z) => [x + W / 2, z, y + D / 2], back: (x, y, z) => [x + W / 2, z, D / 2 - y],
    left: (x, y, z) => [y + D / 2, z, x + W / 2], right: (x, y, z) => [y + D / 2, z, W / 2 - x], roof: (x, y, z) => [x + W / 2, y + D / 2, H - z],
    rim: (x, y, z) => [x + W / 2 + 1.5, y + D / 2 + 1.5, H - z],
  };
  const eye = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], roof: [0, 0, 1], rim: [0, 0, 1] };
  for (const k of ["front", "back", "left", "right"]) for (const w of ["out", "in"]) {
    const v = views[k];
    views[`${k} edge ${w}`] = (x, y, z) => { const [a, , d] = v(x, y, z); return [a, z - lid, d]; };
    eye[`${k} edge ${w}`] = eye[k].map((e) => (w === "in" ? -e : e));
  }
  const meshes = new Map();
  for (const p of l.parts) {
    if (!meshes.has(p.mesh)) meshes.set(p.mesh, await core.trianglesOf(store, p.mesh));
    const t = ((p.turn ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), [sx, sy, sz] = p.scale ?? [1, 1, 1];
    const at = (q, i) => [p.at[0] + q[i] * sx * c - q[i + 1] * sy * s, p.at[1] + q[i] * sx * s + q[i + 1] * sy * c, p.at[2] + q[i + 2] * sz];
    for (const { points } of meshes.get(p.mesh)) for (let i = 0; i + 8 < points.length; i += 9) {
      const tri = [at(points, i), at(points, i + 3), at(points, i + 6)];
      const [e, f] = [1, 2].map((q) => tri[q].map((v, j) => v - tri[0][j]));
      const normal = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const [k, view] of Object.entries(views)) {
        if (/edge/.test(k) && p.role !== "edge") continue;
        if (normal[0] * eye[k][0] + normal[1] * eye[k][1] + normal[2] * eye[k][2] <= 0) continue;
        const [a, b, d] = tri.map((v) => view(...v));
        if (Math.min(a[2], b[2], d[2]) > 2) continue;
        const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(area) < 1e-6) continue;
        const g = hit[k];
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]) / Step - 0.5)); y <= Math.min(g.rows - 1, Math.ceil(Math.max(a[1], b[1], d[1]) / Step)); y++)
          for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]) / Step - 0.5)); x <= Math.min(g.cols - 1, Math.ceil(Math.max(a[0], b[0], d[0]) / Step)); x++) {
            const px = (x + 0.5) * Step, py = (y + 0.5) * Step;
            const u = ((b[0] - px) * (d[1] - py) - (d[0] - px) * (b[1] - py)) / area, v = ((d[0] - px) * (a[1] - py) - (a[0] - px) * (d[1] - py)) / area;
            if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.001) g.on[y * g.cols + x] = 1;
          }
      }
    }
  }
  const empty = (g) => g.on.filter((v) => !v).length;
  // What of the open cells round the roof can't be reached from outside.
  const g = hit.rim, queue = [];
  for (let i = 0; i < g.on.length; i++) if (!g.on[i] && (i % g.cols === 0 || i % g.cols === g.cols - 1 || i < g.cols || i >= g.on.length - g.cols)) queue.push(i), (g.on[i] = 2);
  while (queue.length) {
    const i = queue.pop(), x = i % g.cols;
    for (const j of [x ? i - 1 : -1, x < g.cols - 1 ? i + 1 : -1, i - g.cols, i + g.cols]) if (j >= 0 && j < g.on.length && !g.on[j]) queue.push(j), (g.on[j] = 2);
  }
  const edge = ["front", "back", "left", "right"].map((k) => [hit[`${k} edge out`], hit[`${k} edge in`]]);
  const outside = edge.reduce((s, [a]) => s + a.on.length - empty(a), 0);
  return {
    sides: Object.fromEntries(["front", "back", "left", "right", "roof"].map((k) => [k, empty(hit[k]) / hit[k].on.length])),
    rim: empty(g) * Step * Step,
    back: outside ? edge.reduce((s, [a, b]) => s + a.on.filter((v, i) => v && !b.on[i]).length, 0) / outside : 0,
  };
}

/** Each row of each side filled end to end, with no gap and no two pieces over each other. */
function rowsFit(kit, faces, l) {
  const bad = [];
  const boxes = new Map(kit.pieces.map((p) => [p.mesh, p]));
  const run = { front: [1, 0], right: [0, 1], back: [-1, 0], left: [0, -1] };
  const rows = new Map();
  for (const p of l.parts) {
    if (!["wall", "window", "door", "shop", "corner"].includes(p.role)) continue;
    const [side, row] = [p.slot.split(" ")[0], p.slot.split(" ")[1].split("-")[0]];
    const piece = boxes.get(p.mesh), long = side === "front" || side === "back" ? l.plan.width : l.plan.depth;
    if (p.role === "corner") {
      const arm = core.cornerShape(piece.box, faces.get(p.mesh)?.out).arms[0];
      const before = core.Sides[(core.Sides.indexOf(side) + 3) % 4], other = before === "front" || before === "back" ? l.plan.width : l.plan.depth;
      (rows.get(`${side} ${row}`) ?? rows.set(`${side} ${row}`, []).get(`${side} ${row}`)).push([0, arm]);
      (rows.get(`${before} ${row}`) ?? rows.set(`${before} ${row}`, []).get(`${before} ${row}`)).push([other - arm, other]);
      continue;
    }
    const t = (p.turn * Math.PI) / 180, k = p.scale?.[0] ?? 1;
    const ends = [Math.round(piece.box.min[0]), Math.round(piece.box.max[0])].map((x) => (p.at[0] + x * k * Math.cos(t)) * run[side][0] + (p.at[1] + x * k * Math.sin(t)) * run[side][1] + long / 2);
    (rows.get(`${side} ${row}`) ?? rows.set(`${side} ${row}`, []).get(`${side} ${row}`)).push([Math.min(...ends), Math.max(...ends)]);
  }
  for (const [name, list] of rows) {
    const long = /front|back/.test(name) ? l.plan.width : l.plan.depth;
    let at = 0;
    for (const [a, b] of list.sort((x, y) => x[0] - y[0])) {
      if (Math.abs(a - at) > 0.85 * (at === 0 ? 1 : 0) + 0.05) bad.push(`${name} at ${at.toFixed(2)}: next starts at ${a.toFixed(2)}`);
      at = b;
    }
    if (at < long - 0.05) bad.push(`${name} ends at ${at.toFixed(2)} of ${long}`);
  }
  return bad;
}

if (part === 0) {
  // ---- words, offline
  const plan = (w) => core.planFromWords(w);
  let p = plan("a four-storey Kabuki corner block with a noodle bar on the ground floor");
  check("storeys, style, corner and shop from words", p.storeys === 4 && p.kit === "wat_kab_building_f" && p.sides.right === "street" && p.sides.left === "windows" && p.shops === "one" && p.width === p.depth, core.describePlan(p));
  p = plan("A three-storey Kabuki apartment block with a noodle bar on the ground floor");
  check("the plan's own example", p.storeys === 3 && p.shops === "one" && p.kit === "wat_kab_building_f");
  p = plan("a 30 by 15 m warehouse, 2 floors, no windows on the back");
  check("size, a kind of building, one side plain", p.width === 30 && p.depth === 15 && p.storeys === 2 && p.kit.startsWith("wat_awt") && p.sides.back === "plain" && p.windows === "some", core.describePlan(p));
  p = plan("an old brick building with lots of windows and some balconies, 24 metres wide");
  check("brick is Northside C", p.kit === "wat_nhr_building_c" && p.windows === "many" && p.balconies === "some" && p.width === 24, core.describePlan(p));
  p = plan("tall glass office tower between two buildings, no roof edge");
  check("a tower between others", p.storeys === 12 && p.kit.startsWith("cct_cpz") && p.sides.left === "plain" && p.sides.right === "plain" && p.edge === false, core.describePlan(p));
  check("a style by its own name", core.styleFor("two floors in Kabuki D please")?.id === "wat_kab_building_d" && core.styleFor("Little China E, six storeys")?.id === "wat_lch_building_e");
  check("no style in words that name none", core.styleFor("a building with four storeys") === undefined);
  const four = plan("a four-storey Kabuki block");
  const to = (w, from = four) => core.changePlan(from, w);
  const cases = [
    ["two more floors", (x) => x.storeys === 6], ["one floor less", (x) => x.storeys === 3], ["make it taller", (x) => x.storeys === 5], ["make it six storeys", (x) => x.storeys === 6],
    ["wider", (x) => x.width === 24], ["12 m deep and 30 m wide", (x) => x.width === 30 && x.depth === 12], ["shops along the street", (x) => x.shops === "all"], ["many balconies", (x) => x.balconies === "many"],
    ["more windows", (x) => x.windows === "many"], ["a plain back", (x) => x.sides.back === "plain"], ["no roof edge", (x) => x.edge === false], ["another version", (x) => x.seed === four.seed + 1],
    ["in Little China E instead", (x) => x.kit === "wat_lch_building_e" && x.storeys === 4],
  ];
  for (const [w, ok] of cases) {
    const r = to(w);
    check(`"${w}"`, ok(r.plan) && r.said.length > 0, r.said.join(", "));
  }
  const back = to("no shops and no balconies", { ...four, shops: "all", balconies: "many" });
  check("taken off again", back.plan.shops === "none" && back.plan.balconies === "none", back.said.join(", "));
  check("words with nothing in them change nothing", to("please and thank you").said.length === 0);
  const looks = { looks: [{ name: "default", pieces: 100, used: 9 }, { name: "green_dirty", pieces: 60, used: 3 }, { name: "red", pieces: 50, used: 2 }, { name: "blue", pieces: 1, used: 0 }] };
  check("a look by its color, not one that only a piece has", core.lookFor(looks, "make it dirty green") === "green_dirty" && core.lookFor(looks, "a red one") === "red" && core.lookFor(looks, "blue") === undefined);
}

const bridge = await core.startBridge();
try {
  // ---- every style asked for, measured
  const roof = await core.readKit(bridge.call, "wat_kab_building_c");
  const styles = (process.argv.includes("--all") ? core.KitStyles : core.KitStyles.filter((s) => ["wat_kab_building_f", "wat_lch_building_d", "hey_rey_building_a"].includes(s.id))).filter((_, i) => i % parts === part);
  for (const s of styles) {
    const t = Date.now();
    const kit = await core.readKit(bridge.call, s.id), faces = await core.readFaces(bridge.call, kit);
    for (const words of ["a four-storey corner block with shops and balconies", "2 floors, 12 by 9 m, few windows, another version"]) {
      const l = core.layOutBuilding(kit, faces, core.planFromWords(words, { kit: s.id }), roof);
      const h = await holes(bridge.call, kit, l), bad = rowsFit(kit, faces, l);
      const worst = Object.entries(h.sides).sort((a, b) => b[1] - a[1])[0];
      check(`${s.title}, ${core.describePlan(l.plan)}`, worst[1] < 0.004 && !bad.length && h.rim < 0.1 && h.back < 0.1, `${l.parts.length} pieces, ${worst[1] ? `holes ${(worst[1] * 100).toFixed(2)}% of its ${worst[0]}` : "closed"}${h.rim >= 0.1 ? `; ${h.rim.toFixed(1)} m² open round the roof` : ""}${h.back >= 0.1 ? `; ${Math.round(h.back * 100)}% of the roof edge see-through from the roof` : ""}${bad.length ? `; ${bad.slice(0, 2).join("; ")}` : ""}, ${seconds(t)}`);
      const again = core.layOutBuilding(kit, faces, core.planFromWords(words, { kit: s.id }), roof);
      if (/balconies/.test(words)) {
        const small = core.layOutBuilding(kit, faces, core.planFromWords("4 storeys, 12 by 12 m, some balconies", { kit: s.id }), roof);
        if (!small.parts.some((p) => p.role === "balcony") && !small.notes.some((x) => /balcon/.test(x))) check(`${s.title}, a narrow one: balconies, or why not`, false, small.notes.join(" "));
      }
      if (JSON.stringify(again.parts) !== JSON.stringify(l.parts)) check("the same plan gives the same building", false);
    }
  }

  if (part === 0) {
    // ---- on the Desk
    const render = process.argv.includes("--draw"), log = () => {};
    let t = Date.now();
    const made = await core.makeBuilding({ words: "a three-storey Kabuki corner block with a noodle bar on the ground floor", call: bridge.call, version: "check", base, render, log });
    folder = made.folder;
    const doc = await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).read(made.view);
    const names = new Set(doc.getRoot().listNodes().filter((x) => x.getMesh()).map((x) => x.getName()));
    check("made on the Desk", made.name === "kabuki_f_building" && made.building.parts.every((x) => names.has(x.name)), `${made.said[0]}, ${made.drawn} pieces, ${seconds(t)}`);
    check("each piece's name on its rows in the 3D view", doc.getRoot().listNodes().filter((x) => x.getMesh()).every((x) => x.getMesh().listPrimitives().every((q) => q.getMaterial().getName() === x.getName())));
    const asset = JSON.parse(fs.readFileSync(path.join(made.folder, "asset.json"), "utf8"));
    check("its record", asset.kind === "building" && asset.license.source === "game" && asset.madeFrom.game.kit === "wat_kab_building_f");
    t = Date.now();
    const taller = await core.changeBuilding({ folder: made.folder, words: "two more floors and many balconies", call: bridge.call, render, log });
    check("changed by words", taller.building.plan.storeys === 5 && taller.building.parts.some((x) => x.role === "balcony"), `${taller.said.join(", ")}, ${seconds(t)}`);
    const front = (b) => b.parts.filter((x) => /^front 2-/.test(x.slot) && x.role !== "balcony" && x.role !== "glass").map((x) => x.name).join();
    check("the storeys it had keep their pieces", front(taller.building) === front(made.building));
    const kit = await core.readKit(bridge.call, "wat_kab_building_f");
    const slot = taller.building.parts.find((x) => x.role === "window" && x.slot.startsWith("front 3")).slot;
    const other = core.swapsFor(kit, taller.building, slot).find((c) => !c.now && c.piece.kind === "wall").piece.name;
    const swapped = await core.changeBuilding({ folder: made.folder, plan: { swaps: { [slot]: other } }, call: bridge.call, render, log });
    const diff = swapped.building.parts.filter((x) => x.role !== "glass").filter((x, i) => x.name !== taller.building.parts.filter((y) => y.role !== "glass")[i]?.name);
    check("one piece swapped, the rest as it was", swapped.building.parts.some((x) => x.slot === slot && x.name === `${slot} ${other}`) && diff.length === 1, swapped.said.join(", "));
    const refused = (what, run, r) => run().then(() => check(what, false), (e) => check(what, r.test(e.message), e.message.slice(0, 110)));
    await refused("a piece that doesn't fit is refused, with those that do", () => core.changeBuilding({ folder: made.folder, plan: { swaps: { [slot]: "roof_end_aa" } }, call: bridge.call, render, log }), /These do: /);
    await refused("words that change nothing are said", () => core.changeBuilding({ folder: made.folder, words: "please", call: bridge.call, render, log }), /found nothing to change/);
    await refused("61 storeys are refused", () => core.changeBuilding({ folder: made.folder, plan: { storeys: 61 }, call: bridge.call, render, log }), /1 to 60/);
    check("a refusal leaves the building", JSON.stringify(core.readBuilding(made.folder)) === JSON.stringify(swapped.building));
    const undone = await core.undoBuilding({ folder: made.folder, call: bridge.call, render, log });
    check("undone", JSON.stringify(undone.building.parts) === JSON.stringify(taller.building.parts));
    check("nothing half made left behind", !fs.readdirSync(core.buildingRaw(made.folder)).some((f) => /new|tmp/.test(f)) && fs.readdirSync(base).filter((d) => d.endsWith(".building.asset")).length === 1);
  }
} finally {
  bridge.client.stop?.();
}

// ---- the assistant's tool
const server = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp/dist/server.cjs");
if (part === 0 && fs.existsSync(server)) {
  const sdk = createRequire(path.join(path.dirname(server), "../package.json"));
  const { Client } = sdk("@modelcontextprotocol/sdk/client/index.js"), { StdioClientTransport } = sdk("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "building-check", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGE_LIBRARY_CONFIG: path.join(process.env.EDGEFAB_DATA, "library.json") }, stderr: "ignore" }));
  const ask = async (a) => {
    const r = await client.callTool({ name: "fab_building", arguments: a }, undefined, { timeout: 300000 });
    return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text);
  };
  const desk = JSON.parse((await client.callTool({ name: "fab_desk", arguments: {} })).content[0].text);
  const name = desk.buildings?.[0]?.name;
  check("fab_desk lists it", desk.buildings?.length === 1 && !!desk.buildings[0].is, desk.buildings?.[0]?.is);
  {
    const d = await ask({ action: "describe", building: name });
    check("fab_building describes it by slot", d.slots?.window?.length > 5 && !!d.is, d.is ?? d.error);
    const fits = await ask({ action: "describe", building: name, slot: d.slots?.window?.[0]?.slot });
    check("and what fits a slot", fits.fits?.length > 2 && fits.fits[0].now, `${fits.fits?.length} pieces`);
    const wrong = await ask({ action: "change", building: name, plan: { kit: "Atlantis" } });
    check("a wrong style is said with those there are", /It knows: Kabuki A/.test(wrong.error ?? ""));
  }
  await client.close();
}

if (folder) fs.rmSync(folder, { recursive: true, force: true }); // made by this run
if (temp) fs.rmSync(temp, { recursive: true, force: true });
console.log(failed ? `${failed} of ${n} failed` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
