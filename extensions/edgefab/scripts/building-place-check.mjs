// FSd, a building into the world (docs/testing.md, "FSd: A building into the city"): one Kabuki F building of a scratch
// Desk stood at a place in a scratch project, turned, weathered and baked; what was written read back through REDbridge
// (the scene, the row under the ground, the solid's box, the weathered copies, the baked sector), the scene judged by
// EDGEbuilder's own command line, then moved and changed by hand as EDGEbuilder would, placed again, and taken out.
// Usage (after npm run build:edgemat here and npm run build in packages/edgefab-mcp):
//   node scripts/building-place-check.mjs [--data <folder>] [--edgebuilder <its checkout>] [--keep <folder>] [--words <a building>]
// --data: a scratch data folder kept between runs, so the kit isn't read again; --keep: leave the project there, a new
// folder, for a look or a pack.
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : undefined);
const kept = arg("--data"), temp = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-building-place-"));
process.env.EDGEFAB_DATA = path.resolve(kept ?? temp); // never the modder's own
const core = require("../dist/core.js");

let failed = 0, n = 0;
const check = (what, ok, detail = "") => {
  n++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = (what, run, r) => run().then(() => check(what, false), (e) => check(what, r.test(e.message), e.message.slice(0, 140)));
const near = (a, b, by = 0.02) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const seconds = (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`;

check("a place read from any writing", near(core.readPlace("x -1450.25, y 1210, z 19.5").at, [-1450.25, 1210, 19.5]) && core.readPlace("(1, 2, 3) 90").turn === 90 && !core.readPlace("1, 2") && !core.readPlace("nowhere"));

const dir = arg("--keep") ?? path.join(temp, "project");
if (fs.existsSync(dir)) throw new Error(`${dir} is there already: name a new folder.`);
const project = { dir, name: "City Check", archive: path.join(dir, "source", "archive"), raw: path.join(dir, "source", "raw") };
for (const d of [project.archive, project.raw]) fs.mkdirSync(d, { recursive: true });
const everything = () => (function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(dir, path.join(d, e.name)).split(path.sep).join("/")])); })(dir);
const readScene = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

const bridge = await core.startBridge(), call = bridge.call;
let folder;
try {
  const log = () => {}, recipes = core.allRecipes(), base = path.join(temp, "desk");
  let t = Date.now();
  const made = await core.makeBuilding({ words: arg("--words") ?? "a two-storey Kabuki F building, 9 by 9 m, abandoned", name: "Place Check", call, version: "check", base, render: false, recipes, log });
  folder = made.folder;
  // Weathering is kept once baked: another seed bakes it all again.
  const fresh = process.argv.includes("--fresh") ? (await core.changeBuilding({ folder, plan: { weathering: { recipe: made.building.plan.weathering?.recipe, seed: Date.now() % 100000 } }, call, render: false, recipes, log })).building : undefined;
  const b = fresh ?? made.building, file = (g) => path.join(project.archive, ...g.split("\\")), json = async (f) => JSON.parse((await call("cr2w.fileToJson", { file: f })).json);
  check("made on a scratch Desk", b.parts.length > 20 && !!b.plan.weathering, `${made.said[0]}, ${seconds(t)}`);
  const go = (more) => core.placeBuilding({ folder, project, call, version: "check", log, ...more });
  await refused("it asks where first", () => go({}), /Say where/);
  await refused("a place outside the world is refused", () => go({ at: [1e6, 0, 0] }), /three numbers/);

  // ---- placed, turned a quarter
  t = Date.now();
  const at = [-1450.25, 1210.5, 19.75], r = await go({ at, turn: 90 });
  check("placed, weathered and baked", !!r.sector && r.pieces >= b.parts.length && r.meshes > 1, `${r.pieces} pieces, ${r.meshes} meshes of its own, ${seconds(t)}`);
  console.log(`     notes: ${r.notes.join(" ") || "none"}`);
  const files = everything();
  check("every file it wrote is on its list", files.every((f) => r.files.includes(f)) && r.files.every((f) => files.includes(f)), `${files.length} files, ${(files.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / 1e6).toFixed(1)} MB, ${(files.filter((f) => f.startsWith("source/archive/")).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / 1e6).toFixed(1)} MB of them packed`);
  const scene = readScene(r.scene), objects = new Map(scene.objects.map((o) => [o.id, o]));
  check("the scene is format 1, one group, ids of letters, digits and _", scene.format === 1 && scene.groups.length === 1 && scene.objects.every((o) => /^[a-z0-9_]+$/.test(o.id) && o.group === scene.groups[0].id) && objects.size === scene.objects.length);
  // Turned 90 degrees left, the front (-Y) faces +X, and the building stands on its -X side.
  const fronts = scene.objects.filter((o) => /^front_1_[1-9]/.test(o.id) && !/behind|glass/.test(o.id));
  check("its front's middle is at the place, facing as asked", fronts.every((o) => Math.abs(o.transform.position[0] - at[0]) < 0.6 && Math.abs(o.transform.position[2] - at[2]) < 0.001) && scene.objects.every((o) => o.transform.position[0] <= at[0] + 0.7) && near([fronts.reduce((s, o) => s + o.transform.position[1], 0) / fronts.length], [at[1]], b.plan.width / 2));
  const under = scene.objects.filter((o) => o.id.startsWith("base_"));
  check("a row of its own walls stands under the ground", under.length > 0 && under.every((o) => near([o.transform.position[2]], [at[2] - 4], 0.3) || /glass/.test(o.id)), `${under.length} pieces, ${[...new Set(under.map((o) => o.transform.position[2] - at[2]).map((v) => v.toFixed(1)))].join(", ")} m`);
  const upper = new Set(b.parts.filter((p) => /^(?:front|right|back|left) 1-/.test(p.slot) && p.role !== "glass" && p.role !== "behind").map((p) => p.slot.split(" ")[0]));
  check("on every side", [...upper].every((s) => under.some((o) => o.id.startsWith(`base_${s}`))));

  // ---- the solid
  const solid = objects.get("solid"), sj = (await json(file(solid.resource))).Data.RootChunk;
  const bounds = [sj.boundingBox.Min, sj.boundingBox.Max].map((v) => [v.X, v.Y, v.Z]), size = bounds[1].map((v, i) => v - bounds[0][i]);
  check("the solid is one box of the building's size", solid.props?.collision === "box" && size[0] >= b.plan.width - 0.01 && size[0] < b.plan.width + 1.5 && size[1] >= b.plan.depth - 0.01 && size[1] < b.plan.depth + 1.5, size.map((v) => v.toFixed(2)).join(" x "));
  check("from under the ground to the roof", near([bounds[0][2]], [-4], 0.3) && Math.abs(bounds[1][2] - b.height) < 1.6, `${bounds[0][2].toFixed(2)} to ${bounds[1][2].toFixed(2)} m, storeys to ${b.height}`);
  check("and nothing the game can break", !solid.solid && !sj.parameters.some((p) => p.Data.$type === "meshMeshParamPhysics"));
  const look = sj.localMaterialBuffer.materials[0];
  check("and it isn't seen", /chunk_invisible\.mi$/.test(look.baseMaterial.DepotPath.$value) && look.enableMask === 1);

  // ---- the weathered copies
  const own = [...new Set(scene.objects.map((o) => o.resource))].filter((m) => m.startsWith("city_check\\") && m !== solid.resource);
  let looks = 0, layers = 0, wrong = [];
  const depot = (v, k) => v.values.find((x) => k in x)?.[k].DepotPath.$value;
  for (const mesh of own) {
    const m = (await json(file(mesh))).Data.RootChunk;
    for (const want of new Set(scene.objects.filter((o) => o.resource === mesh).map((o) => o.appearance))) {
      const app = m.appearances.find((a) => a.Data.name.$value === want);
      if (!app) { if (want !== "default") wrong.push(`${mesh} has no ${want}`); continue; }
      looks++;
      const names = [...new Set(app.Data.chunkMaterials.map((c) => c.$value))].filter((c) => /_worn_/.test(c));
      if (!names.length) wrong.push(`${mesh} ${want}: nothing worn`);
      for (const c of names) {
        const e = m.materialEntries.find((x) => x.name.$value === c), inst = m.localMaterialBuffer?.materials?.[e.index] ?? m.preloadLocalMaterialInstances?.[e.index]?.Data;
        const setup = depot(inst, "MultilayerSetup"), mask = depot(inst, "MultilayerMask");
        const s = (await json(file(setup))).Data.RootChunk.layers.length;
        const out = path.join(temp, "masks"), done = await call("project.export", { file: file(mask), archiveDir: project.archive, rawDir: out, options: null });
        const list = done.written.find((f) => f.endsWith(".masklist")), k = fs.readFileSync(path.join(out, ...list.split("\\")), "utf8").split(/\r?\n/).filter(Boolean).length;
        if (s !== k) wrong.push(`${setup}: ${s} layers, ${k} masks`);
        layers += s;
      }
    }
  }
  check("each weathered piece has its look, its layers and a mask for each", !wrong.length && looks > 0, wrong[0] ?? `${own.length} meshes, ${looks} looks, ${layers} layers`);

  // ---- the bake
  const nodes = await call("sector.nodes", { path: r.sector, root: project.archive, limit: 5000 }).catch((e) => ({ error: e.message }));
  const list = nodes.items ?? [];
  check("the baked sector holds every piece", list.filter((x) => x.kind !== "worldCollisionNode").length === scene.objects.length, nodes.error ?? `${list.length} nodes`);
  const kinds = {};
  for (const x of list) kinds[x.kind] = (kinds[x.kind] ?? 0) + 1;
  const wall = list.find((x) => x.kind === "worldCollisionNode");
  check("and the game's own static collision, one for the whole, nothing breakable", kinds.worldCollisionNode === 1 && !kinds.worldInstancedDestructibleMeshNode && !r.notes.some((x) => /walk through/.test(x)), `${JSON.stringify(kinds)}; ${JSON.stringify(wall?.actors?.[0] ?? wall?.bounds ?? "").slice(0, 200)}`);
  check("the .xl adds it to the city", r.files.some((f) => /^source\/resources\/archive\/pc\/mod\/place_check\.archive\.xl$/.test(f)) && fs.readFileSync(path.join(dir, "source/resources/archive/pc/mod/place_check.archive.xl"), "utf8").includes("place_check.streamingblock"));

  // ---- traffic: a lane runs through the back of a 12 m block on the City Center plaza (2026-12-31), none beside it
  const block = { center: [0, 0, 2], half: [6.2, 6.2, 6] }, road = await core.onTraffic(call, [-1532, 677.5, 8.85], 135, block);
  if (road === undefined) console.log("     this REDbridge has no traffic lanes (before 0.26): that check left out");
  else check("a building on a traffic lane is known, one beside it too", road === true && (await core.onTraffic(call, [-1529, 690, 8.85], 135, block)) === false);

  // ---- EDGEbuilder's word on the scene
  const builder = arg("--edgebuilder") ?? path.join(here, "../../../../EDGEbuilder"), cli = path.join(builder, "edgebuilder", "cli.mjs");
  if (fs.existsSync(cli)) {
    const run = (...a) => JSON.parse(spawnSync(process.execPath, [cli, ...a, "--json"], { encoding: "utf8", maxBuffer: 1 << 26 }).stdout || "{}");
    const c = run("check", r.scene, "--root", project.archive, "--overlap", "off");
    check("EDGEbuilder's check takes the scene", c.ok === true && !c.errors.length, [...(c.errors ?? []), ...(c.warnings ?? [])].map((e) => e.text).join(" | ").slice(0, 300) || "no warnings");
    const record = JSON.parse(fs.readFileSync(path.join(project.raw, "edgebuilder", "place_check.bake.json"), "utf8"));
    check("and its Bake tab would know this bake as current", c.scene?.hash === record.hash, `${c.scene?.hash} ${record.hash}`);
  } else console.log(`     EDGEbuilder's checkout isn't at ${builder}: its checks left out`);

  // ---- placed again as it is: only what changed is made again
  const hashes = () => Object.fromEntries(everything().filter((f) => /\/buildings\//.test(f) && !/_solid\.|\.edgefab\.json$/.test(f)).map((f) => [f, createHash("sha1").update(fs.readFileSync(path.join(dir, f))).digest("hex")]));
  const first = hashes(), places = Object.keys(JSON.parse(fs.readFileSync(r.record, "utf8")).worn.places).length;
  let lines = [];
  t = Date.now();
  const same = await go({ log: (l) => lines.push(l) });
  check("placed again with nothing changed, no piece is weathered again", same.kept === places && !lines.some((l) => /^weathering/.test(l)) && JSON.stringify(hashes()) === JSON.stringify(first) && same.files.length === r.files.length, `${same.kept} of ${places} kept, ${seconds(t)}`);
  const setupFile = Object.keys(first).find((f) => /\.mlsetup$/.test(f)), maskFile = Object.keys(first).filter((f) => /\.mlmask$/.test(f)).at(-1), meshFile = Object.keys(first).find((f) => /\.mesh$/.test(f));
  fs.appendFileSync(path.join(dir, setupFile), "x");
  fs.rmSync(path.join(dir, maskFile));
  fs.writeFileSync(path.join(dir, meshFile), "broken");
  t = Date.now();
  const mended = await go({}), after = hashes();
  const setupOf = (f) => f.split("/").pop().replace(/\.\w+$/, ""), two = new Set([setupOf(setupFile), setupOf(maskFile)]).size;
  check("one changed by hand, one gone, a broken mesh: those are made again, the rest kept", mended.kept >= places - two && mended.kept < places && Object.keys(first).every((f) => f in after) && [setupFile, maskFile, meshFile].every((f) => after[f] === first[f]), `${mended.kept} of ${places} kept, ${seconds(t)}`);

  // ---- by hand, then again
  const turnedBy = (o, by, shift) => {
    const a = (by * Math.PI) / 180, [x, y, z] = o.transform.position, [px, py] = at, q = o.transform.rotation, s = Math.sin(a / 2), k = Math.cos(a / 2);
    return { ...o, transform: { ...o.transform, position: [px + (x - px) * Math.cos(a) - (y - py) * Math.sin(a) + shift[0], py + (x - px) * Math.sin(a) + (y - py) * Math.cos(a) + shift[1], z + shift[2]], rotation: [0, 0, q[2] * k + q[3] * s, q[3] * k - q[2] * s] } };
  };
  const moved = { ...scene, objects: [...scene.objects.map((o) => turnedBy(o, 30, [12, -7, 1.5])), { id: "my_crate", kind: "mesh", resource: "base\\environment\\decoration\\containers\\cargo\\cargo_crate\\cargo_crate_a.mesh", appearance: "default", transform: { position: [at[0], at[1], at[2]], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } }] };
  fs.writeFileSync(r.scene, JSON.stringify(moved));
  await core.changeBuilding({ folder, plan: { weathering: null }, call, render: false, recipes, log });
  t = Date.now();
  const again = await go({});
  check("made clean on the Desk, placed again: the weathered copies are gone", again.meshes === 1 && !everything().some((f) => /materials\/|\/kab_/.test(f)));
  check("moved as a whole in EDGEbuilder, it stays where it was put", again.replaced && near(again.at, [at[0] + 12, at[1] - 7, at[2] + 1.5]) && Math.abs(again.turn - 120) < 0.02, `${again.at.join(", ")}, ${again.turn} degrees, ${seconds(t)}`);
  check("and what the modder added to the scene is kept, baked too", readScene(again.scene).objects.some((o) => o.id === "my_crate"));
  const hand = readScene(again.scene);
  hand.objects.find((o) => o.id === "front_1_1").transform.position[2] += 0.5;
  hand.objects = hand.objects.filter((o) => o.id !== "back_1_1");
  fs.writeFileSync(again.scene, JSON.stringify(hand));
  await refused("pieces changed by hand are not put back without asking", () => go({}), /^2 pieces of Place Check were changed by hand/);
  check("a refusal leaves the scene", JSON.stringify(readScene(again.scene)) === JSON.stringify(hand));
  t = Date.now();
  const clean = await go({ force: true, base: 0, turn: 0 });
  const left = everything();
  check("placed anew over a hand's changes, nothing stale stays", left.every((f) => clean.files.includes(f)), `${left.length} files, ${seconds(t)}`);
  check("turned about its front's middle, with nothing under the ground", near(clean.at, again.at) && clean.turn === 0 && !readScene(clean.scene).objects.some((o) => o.id.startsWith("base_")));
  check("the project knows it", core.projectBuildings(project).map((x) => x.asset.name).join() === "Place Check");
  check("and its Project view takes the solid for the building's, not a mesh of the modder's", core.projectMeshes(project, []).length === 0);
  const out = core.takeOutBuilding(project, "Place Check");
  check("taken out: only the modder's own is left", out.kept === 1 && everything().join() === "source/scenes/place_check.scene.json" && readScene(clean.scene).objects.length === 1, everything().join(", "));
  const back = await go({ at, turn: 90 });
  check("placed once more beside what was left", readScene(back.scene).objects.some((o) => o.id === "my_crate") && back.pieces >= clean.pieces, `${back.pieces} pieces`);

  // ---- an assistant's way to the same
  const server = path.join(here, "../../../packages/edgefab-mcp"), sdk = createRequire(path.join(server, "package.json"));
  const { Client } = sdk("@modelcontextprotocol/sdk/client/index.js"), { StdioClientTransport } = sdk("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "check", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(server, "dist", "server.cjs")], env: { ...process.env, EDGE_LIBRARY_CONFIG: path.join(temp, "library.json") }, stderr: "ignore" }));
  try {
    const tool = async (a) => {
      const x = await client.callTool({ name: "fab_building", arguments: { project: dir, ...a } }, undefined, { timeout: 300000 });
      return x.isError ? { error: x.content[0].text } : JSON.parse(x.content[0].text);
    };
    const l = await tool({ action: "place" });
    check("fab_building lists what stands in the project", l.buildings?.length === 1 && l.buildings[0].turn === 90, l.error ?? JSON.stringify(l.buildings[0]?.at));
    const p = await tool({ action: "place", building: folder, at: [10, 20, 30], turn: 180 });
    check("and moves it, though the project has another name now", p.replaced === true && near(p.at, [10, 20, 30]) && p.turn === 180, p.error ?? p.next);
    const o = await tool({ action: "take_out", building: folder });
    check("and takes it out", o.removed > 5 && o.left?.length === 0, o.error ?? `${o.removed} files`);
  } finally {
    await client.close();
  }
  await refused("and it isn't there twice", async () => core.takeOutBuilding(project, "Place Check"), /has no building/);
  if (arg("--keep")) {
    fs.rmSync(clean.scene);
    await core.changeBuilding({ folder, plan: { weathering: { recipe: b.plan.weathering.recipe } }, call, render: false, recipes, log });
    await go({ at, turn: 90 });
    console.log(`     left at ${dir}`);
  }
} catch (e) {
  check("no error on the way", false, e.stack);
} finally {
  bridge.client.stop?.();
}

fs.rmSync(temp, { recursive: true, force: true }); // made by this run
console.log(failed ? `${failed} of ${n} failed` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
