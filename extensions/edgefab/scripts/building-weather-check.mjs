// FSc, a building's looks and weathering (docs/testing.md, "FSc: A building's looks and weathering"): words read into
// both, then one Kabuki F building on a scratch Desk drawn clean, weathered, given a look on its ground floor and taken
// back, and where the weathering went measured from the drawn model: at the wall's foot, under the ledges, not on glass.
// Usage (after npm run build:edgemat here and npm run build in packages/edgefab-mcp):
//   node scripts/building-weather-check.mjs [--data <folder>] [--words]
// --data: a scratch data folder kept between runs, so the kit isn't read and drawn again; --words: only the words.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
const kept = arg("--data"), temp = kept ? undefined : fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-building-weather-"));
process.env.EDGEFAB_DATA = path.resolve(kept ?? temp); // never the modder's own
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { PNG } = require("pngjs");

let failed = 0, n = 0;
const check = (what, ok, detail = "") => {
  n++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = (what, run, r) => run().then(() => check(what, false), (e) => check(what, r.test(e.message), e.message.slice(0, 120)));

// ---- words, offline, over a made-up kit's looks
const looks = { id: "wat_kab_building_f", looks: [["default", 100], ["Tiles_green", 60], ["pink", 50], ["green_dirty", 40], ["blue", 1]].map(([name, pieces]) => ({ name, pieces, used: 1 })) };
const recipes = core.allRecipes();
const plan = (w) => {
  const p = core.planFromWords(w, { kit: looks.id });
  core.readLooks(looks, p, w, recipes);
  return p;
};
const kinds = (p) => p.weathering?.kinds.join(" ") ?? "";
const cases = [
  ["a four-storey block with a shop on the ground floor", (p) => p.look === "default" && !p.looks && !p.weathering],
  ["a pink block with a green ground floor", (p) => p.look === "pink" && p.looks?.ground === "Tiles_green" && !p.weathering],
  ["a block with some balconies, the balconies in green", (p) => p.look === "default" && p.looks?.balconies === "Tiles_green"],
  ["a dirty green block", (p) => p.look === "green_dirty" && !p.weathering],
  ["a dirty block", (p) => p.look === "default" && kinds(p) === "grime street-dirt"],
  ["an abandoned block", (p) => p.weathering?.recipe === "Left to rot"],
  ["a block with harbour rust", (p) => p.weathering?.recipe === "Harbour rust"],
  ["a rusty block, heavily weathered", (p) => kinds(p) === "rusty-edges rust-streaks" && p.weathering.amount > 0.8],
  ["a clean block", (p) => !p.weathering],
  ["a block with a blue door", (p) => p.look === "default"],
];
for (const [w, ok] of cases) {
  const p = plan(w);
  check(`"${w}"`, ok(p), core.describePlan(p));
}
{
  // The game's own "pink" on this style is a deep red; its pink plaster is pink.
  const both = { ...looks, looks: [...looks.looks, { name: "pink_plaster", pieces: 16, used: 1 }] };
  check("pink is the look that is pink, and the red one is said to be", core.lookFor(both, "a pink one") === "pink_plaster" && /pink \(a deep red\)/.test(core.describePlan(plan("a pink block"))));
}
const was = plan("an abandoned pink block with a green ground floor");
const to = [
  ["no rust", (p) => p.weathering && !/rust/.test(kinds(p)) && p.look === "pink"],
  ["more weathering", (p) => p.weathering.amount > was.weathering.amount],
  ["less dirt", (p) => p.weathering.amount < was.weathering.amount],
  ["another version of the weathering", (p) => p.weathering.seed === was.weathering.seed + 1 && p.seed === was.seed],
  ["another version", (p) => p.seed === was.seed + 1 && p.weathering.seed === was.weathering.seed],
  ["take off the weathering", (p) => !p.weathering && p.looks.ground === "Tiles_green"],
  ["all pink", (p) => p.look === "pink" && !p.looks],
  ["two more floors", (p) => p.storeys === was.storeys + 2 && core.sameWeathering(p.weathering, was.weathering) && p.looks.ground === "Tiles_green"],
];
for (const [w, ok] of to) {
  const r = core.changePlan(was, w, looks, recipes);
  check(`changed: "${w}"`, ok(r.plan) && (r.said.length > 0 || w === "all pink"), r.said.join("; "));
}
check("a change leaves the plan it came from", was.weathering.recipe === "Left to rot" && was.looks.ground === "Tiles_green");
check("adding what it has changes nothing", core.changePlan(was, "add dust", looks, recipes).said.length === 0);

/** Every wall texel met by its triangles: how much darker or redder the weathered one is, by height. */
async function measure(clean, dirty) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const [a, b] = [await io.read(clean), await io.read(dirty)];
  const pixels = new Map();
  const image = (t) => {
    const k = t.getImage();
    if (!pixels.has(k)) pixels.set(k, PNG.sync.read(Buffer.from(k)));
    return pixels.get(k);
  };
  const by = new Map(b.getRoot().listNodes().filter((x) => x.getMesh()).map((x) => [x.getName(), x]));
  const bands = { foot: [0, 0, 0], above: [0, 0, 0] };
  let same = true, glass = 0;
  for (const node of a.getRoot().listNodes()) {
    const m = node.getMesh(), other = by.get(node.getName());
    if (!m || !other) continue;
    const prims = m.listPrimitives(), others = other.getMesh().listPrimitives();
    if (prims.length !== others.length) same = false;
    const M = node.getWorldMatrix();
    for (const [i, p] of prims.entries()) {
      const ta = p.getMaterial().getBaseColorTexture(), tb = others[i].getMaterial().getBaseColorTexture();
      if (/glass$/.test(node.getName()) && tb && ta && Buffer.compare(Buffer.from(ta.getImage()), Buffer.from(tb.getImage()))) glass++;
      if (!ta || !tb || !/^front/.test(node.getName())) continue;
      const A = image(ta), B = image(tb), at = p.getAttribute("POSITION"), uv = p.getAttribute("TEXCOORD_0"), idx = p.getIndices();
      if (!uv) continue;
      const v = [0, 0, 0], t = [0, 0];
      for (let k = 0; k + 2 < (idx ? idx.getCount() : at.getCount()); k += 3) {
        const c = [0, 0, 0], u = [0, 0];
        for (let j = 0; j < 3; j++) {
          const q = idx ? idx.getScalar(k + j) : k + j;
          at.getElement(q, v);
          uv.getElement(q, t);
          for (let x = 0; x < 3; x++) c[x] += v[x] / 3;
          u[0] += t[0] / 3;
          u[1] += t[1] / 3;
        }
        const y = M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13];
        const rgb = (I) => {
          const x = Math.min(I.width - 1, Math.floor((u[0] - Math.floor(u[0])) * I.width)), z = Math.min(I.height - 1, Math.floor((u[1] - Math.floor(u[1])) * I.height));
          return [0, 1, 2].map((e) => I.data[(z * I.width + x) * 4 + e]);
        };
        const ca = rgb(A), cb = rgb(B), d = Math.hypot(...ca.map((x, e) => x - cb[e]));
        const band = y < 0.8 ? bands.foot : y > 1.5 && y < 3 ? bands.above : undefined;
        if (band) (band[0] += d), band[1]++;
      }
    }
  }
  const mean = (x) => (x[1] ? x[0] / x[1] : 0);
  return { foot: mean(bands.foot), above: mean(bands.above), same, glass };
}

if (!process.argv.includes("--words")) {
  const base = core.deskDir(), bridge = await core.startBridge();
  let folder;
  try {
    const log = () => {}, call = bridge.call;
    const seconds = (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`;
    let t = Date.now();
    const made = await core.makeBuilding({ words: "a two-storey Kabuki F building, 9 by 9 m", name: "weather check", call, version: "check", base, recipes, log });
    folder = made.folder;
    const clean = path.join(folder, "clean.glb");
    fs.copyFileSync(made.view, clean);
    check("made clean", !made.building.plan.weathering, `${made.said[0]}, ${seconds(t)}`);
    t = Date.now();
    const dirty = await core.changeBuilding({ folder, plan: { weathering: { kinds: ["street-dirt"], amount: 0.8 } }, call, recipes, log });
    check("weathered by its fields", dirty.building.plan.weathering?.kinds.join() === "street-dirt" && !dirty.notes.length, `${dirty.said.join(", ")}, ${seconds(t)}`);
    const m = await measure(clean, dirty.view);
    check("street dirt lies at the walls' foot", m.foot > 8 && m.foot > 3 * m.above, `changed by ${m.foot.toFixed(1)} under 0.8 m, ${m.above.toFixed(1)} from 1.5 to 3 m (of 442)`);
    check("the pieces stay where they are, their glass clean", m.same && !m.glass && JSON.stringify(dirty.building.parts) === JSON.stringify(made.building.parts));
    t = Date.now();
    const again = await core.changeBuilding({ folder, words: "abandoned", call, recipes, log });
    check("weathered by words", again.building.plan.weathering?.recipe === "Left to rot", `${again.said.join(", ")}, ${seconds(t)}`);
    const all = await measure(clean, again.view);
    check("a heavy mix changes the walls above too", all.above > 3 * m.above && all.above > 8, `${all.foot.toFixed(1)} at the foot, ${all.above.toFixed(1)} above`);
    const bytes = fs.readFileSync(again.view);
    t = Date.now();
    await core.undoBuilding({ folder, call, recipes, log });
    const redone = await core.undoBuilding({ folder, call, recipes, log });
    check("undone and put back, the same dirt from what is kept", redone.building.plan.weathering?.recipe === "Left to rot" && Buffer.compare(fs.readFileSync(redone.view), bytes) === 0, `both in ${seconds(t)}`);
    const kit = core.keptKit("wat_kab_building_f"), ground = core.looksOn(kit, made.building.parts, "ground");
    check("the looks that change its ground floor, the most pieces first", ground.length > 0 && ground.every((l, i) => l.pieces <= l.of && (!i || l.pieces <= ground[i - 1].pieces)), ground.slice(0, 4).map((l) => `${l.name} ${l.pieces} of ${l.of}`).join(", "));
    t = Date.now();
    const look = await core.changeBuilding({ folder, plan: { looks: { ground: ground[0].name }, weathering: null }, call, recipes, log });
    const worn = look.building.parts.filter((p) => p.look !== "default" && p.role !== "behind");
    check("a look on the ground floor only, and clean again", !look.building.plan.weathering && worn.length >= ground[0].pieces && worn.every((p) => core.areaOf(p) === "ground"), `${look.said.join(", ")}, ${seconds(t)}`);
    await refused("a weathering there isn't is said with those there are", () => core.changeBuilding({ folder, plan: { weathering: { recipe: "Atlantis" } }, call, recipes, log }), /It knows: Street-worn/);
    await refused("a kind there isn't too", () => core.changeBuilding({ folder, plan: { weathering: { kinds: ["mould"] } }, call, recipes, log }), /The kinds: peeling/);
    await refused("a look it hasn't too", () => core.changeBuilding({ folder, plan: { looks: { roof: "Atlantis" } }, call, recipes, log }), /It has: /);
    check("a refusal leaves the building", JSON.stringify(core.readBuilding(folder)) === JSON.stringify(look.building));
  } finally {
    bridge.client.stop?.();
  }

  // ---- the assistant's tool
  const server = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp/dist/server.cjs");
  if (fs.existsSync(server)) {
    const sdk = createRequire(path.join(path.dirname(server), "../package.json"));
    const { Client } = sdk("@modelcontextprotocol/sdk/client/index.js"), { StdioClientTransport } = sdk("@modelcontextprotocol/sdk/client/stdio.js");
    const client = new Client({ name: "building-weather-check", version: "1" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGE_LIBRARY_CONFIG: path.join(process.env.EDGEFAB_DATA, "library.json") }, stderr: "ignore" }));
    const ask = async (a) => {
      const r = await client.callTool({ name: "fab_building", arguments: a }, undefined, { timeout: 300000 });
      return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text);
    };
    const name = path.basename(folder).replace(".building.asset", "");
    const d = await ask({ action: "describe", building: name });
    check("fab_building says which looks change it, by part", d.looks?.whole?.length > 0 && d.looks.ground?.length > 0, d.looks?.ground?.[0] ?? d.error);
    const c = await ask({ action: "change", building: name, plan: { weathering: { recipe: "left to rot" } } });
    check("fab_building weathers it", c.plan?.weathering?.recipe === "Left to rot", c.is ?? c.error);
    const off = await ask({ action: "change", building: name, plan: { weathering: null, looks: null } });
    check("and takes both off", !!off.plan && !off.plan.weathering && !off.plan.looks, off.is ?? off.error);
    await client.close();
  }
  if (folder) fs.rmSync(folder, { recursive: true, force: true }); // made by this run
}
if (temp) fs.rmSync(temp, { recursive: true, force: true });
console.log(failed ? `${failed} of ${n} failed` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
