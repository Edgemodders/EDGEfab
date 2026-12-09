// FMc, weathering recipes (docs/testing.md, "FMc: Weathering recipes"): the starters, a crate's body weathered from one,
// its weathering saved in a scratch Library as <name>.weathering.asset, saved again (one version up), and the saved
// recipe put on another part and on another prop, each with masks from its own shape; then through the MCP server.
// Offline: no REDbridge, no game. Usage (after npm run build, both packages): node scripts/recipe-check.mjs
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-recipe-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const root = path.join(data, "library");
fs.mkdirSync(root, { recursive: true });
const libraryConfig = path.join(data, "library.json");
fs.writeFileSync(libraryConfig, JSON.stringify({ root }));
process.env.EDGE_LIBRARY_CONFIG = libraryConfig; // never the modder's Library
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- two props: a crate with a box on top, and a tall locker ---------------------------------------------------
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

function mesh(doc, name, b) {
  const buf = doc.getRoot().listBuffers()[0];
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.p)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(b.uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(b.idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial(name).setBaseColorFactor([0.55, 0.6, 0.62, 1]));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
}

async function prop(file, parts) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene();
  for (const [name, b] of parts) scene.addChild(mesh(doc, name, b));
  await new NodeIO().write(file, doc);
  return core.makeModel({ from: "file", file }, { version: "check" });
}

const crate = await prop(path.join(data, "crate.glb"), [["body", box(0, 0.4, 0, 1.0, 0.8, 0.6)], ["topbox", box(0, 0.925, 0, 0.6, 0.25, 0.4)]]);
const locker = await prop(path.join(data, "locker.glb"), [["cabinet", box(0, 0.9, 0, 0.5, 1.8, 0.45)], ["plinth", box(0, 0.05, 0, 0.55, 0.1, 0.5)]]);
check("two props on the scratch Desk", !!crate.folder && !!locker.folder, `${crate.name}, ${locker.name}`);
const rawOf = (made) => path.join(made.folder, "source", "raw", made.name);

try {
  // ---- the starters -------------------------------------------------------------------------------------------
  const starters = core.StarterRecipes;
  check("five starters, each of known kinds", starters.length === 5 && starters.every((s) => s.kinds.length && s.kinds.every((k) => core.WeatherPresets.some((p) => p.id === k))), starters.map((s) => s.title).join(", "));
  check("a starter in words", /Rusty edges, Rust streaks, Grime in the corners; heavy; over Painted metal/.test(core.describeWeathering(starters[0])), core.describeWeathering(starters[0]));
  check("found by title, any case, and by id", core.findRecipe("harbour RUST").id === "harbour-rust" && core.findRecipe("abandoned").title === "Abandoned");
  let refused = "";
  try {
    core.findRecipe("No such recipe", root);
  } catch (e) {
    refused = e.message;
  }
  check("an unknown recipe refused, naming the ones there are", /Harbour rust/.test(refused), refused);

  // ---- weathered from a starter -------------------------------------------------------------------------------
  const harbour = core.findRecipe("Harbour rust", root);
  const r1 = await core.weatherPart({ item: crate.folder, part: "body", recipes: harbour.kinds, amount: harbour.amount, seed: harbour.seed, base: harbour.base, recipe: harbour.title, look: "harbour", version: "check" });
  const p1 = r1.look.parts[r1.part.material];
  check("the body weathered from Harbour rust: its three kinds, heavy, over paint", p1.layers.map((l) => l.recipe).join(",") === "rusty-edges,rust-streaks,grime" && p1.layers.every((l) => l.amount === 0.8) && p1.base === harbour.base, p1.layers.map((l) => `${l.recipe} ${Math.round(l.coverage * 100)}%`).join(", "));
  check("the part remembers its recipe", p1.recipe === "Harbour rust");
  const history = JSON.parse(fs.readFileSync(path.join(crate.folder, "asset.json"), "utf8")).history.at(-1)?.did ?? "";
  check("the history names the recipe", /the recipe Harbour rust/.test(history), history);

  // ---- a part's weathering, read back as a recipe's contents ----------------------------------------------------
  const own = await core.weatherPart({ item: crate.folder, part: "body", recipes: ["worn-edges", "dust"], amount: 0.3, seed: 7, base: "steel", look: "mine", version: "check" });
  const w = core.weatheringOf(crate.folder, "mine", "body");
  check("weatheringOf reads the part back", w.kinds.join(",") === "worn-edges,dust" && w.amount === 0.3 && w.seed === 7 && /steel_bare/.test(w.base ?? ""), JSON.stringify(w));
  check("by the look's full appearance too", core.weatheringOf(crate.folder, "crate_mine", "body").seed === 7);
  let notWeathered = "";
  try {
    core.weatheringOf(crate.folder, "mine", "topbox");
  } catch (e) {
    notWeathered = e.message;
  }
  check("a part not weathered in that look is refused in words", /isn't weathered in the look mine/.test(notWeathered), notWeathered);

  // ---- saved in the Library -------------------------------------------------------------------------------------
  const saved = core.saveRecipe({ root, title: "Garage Dust", weathering: w, folder: "Weathering/Mine", took: { prop: crate.name, look: "mine", part: "body" }, tool: "EDGEfab check" });
  const folder = saved.recipe.folder;
  check("saved as garage_dust.weathering.asset in the folder picked", !saved.updated && path.basename(folder) === "garage_dust.weathering.asset" && saved.recipe.rel === "Weathering/Mine/garage_dust.weathering.asset", saved.recipe.rel);
  const asset = JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8"));
  check("its asset.json: the shared fields, kind weathering, version 1", asset.kind === "weathering" && asset.format === 1 && typeof asset.id === "string" && asset.name === "Garage Dust" && asset.main === "weathering.json" && asset.version === 1 && asset.history.length === 1 && asset.license?.source === "own", JSON.stringify({ kind: asset.kind, version: asset.version }));
  const contents = JSON.parse(fs.readFileSync(path.join(folder, "weathering.json"), "utf8"));
  check("its weathering.json: kinds, amount, seed, base, where from; no masks", contents.kinds.join(",") === "worn-edges,dust" && contents.seed === 7 && contents.from?.part === "body" && !fs.readdirSync(folder).some((f) => /\.png|masklist/i.test(f)), Object.keys(contents).join(", "));
  check("the Library's own reader sees it as a weathering item", core.libraryAssets(root, "weathering").length === 1 && core.libraryAssets(root, "prop").length === 0);
  check("listed first, before the starters", core.allRecipes(root)[0].title === "Garage Dust" && core.allRecipes(root).length === 6);
  check("found by name and by its Library path", core.findRecipe("garage dust", root).id === asset.id && core.findRecipe("Weathering/Mine/garage_dust.weathering.asset", root).id === asset.id);

  const again = core.saveRecipe({ root, title: "garage dust", weathering: { ...w, amount: 0.55 }, tool: "EDGEfab check" });
  const asset2 = JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8"));
  check("saved again by the same name: updated in place, version 2, same id", again.updated && again.recipe.folder === folder && asset2.version === 2 && asset2.id === asset.id && asset2.history.length === 2 && again.recipe.amount === 0.55, `v${asset2.version}`);
  check("its name kept as first given", asset2.name === "Garage Dust" && again.recipe.title === "Garage Dust", asset2.name);
  let starterName = "";
  try {
    core.saveRecipe({ root, title: "Harbour Rust", weathering: w, tool: "EDGEfab check" });
  } catch (e) {
    starterName = e.message;
  }
  check("a starter's name refused", /one of EDGEfab's starters/.test(starterName), starterName);

  // ---- the saved recipe on another part, and on another prop --------------------------------------------------
  const mine = core.findRecipe("Garage Dust", root);
  const onTop = await core.weatherPart({ item: crate.folder, part: "topbox", recipes: mine.kinds, amount: mine.amount, seed: mine.seed, base: mine.base, recipe: mine.title, look: "mine", version: "check" });
  const onLocker = await core.weatherPart({ item: locker.folder, part: "cabinet", recipes: mine.kinds, amount: mine.amount, seed: mine.seed, base: mine.base, recipe: mine.title, look: "garage", version: "check" });
  const lockerParts = onLocker.look.parts[onLocker.part.material];
  const masks = (r) => r.look.parts[r.part.material].layers.map((l) => path.join(r.folder, l.mask));
  check("on the box on top: its own masks, the recipe recorded", masks(onTop).every((f) => fs.existsSync(f)) && onTop.look.parts[onTop.part.material].recipe === "Garage Dust");
  check("on another prop's part: the same kinds, its own masks", lockerParts.layers.map((l) => l.recipe).join(",") === "worn-edges,dust" && masks(onLocker).every((f) => fs.existsSync(f)) && onLocker.look.appearance === `${locker.name}_garage`);
  // The amount sets how much of a part is covered; its shape sets where: the same recipe gives each part its own mask.
  const dustMask = (r) => fs.readFileSync(path.join(r.folder, r.look.parts[r.part.material].layers.find((l) => l.recipe === "dust").mask));
  check("each part's masks from its own shape: the dust masks differ", !dustMask(onTop).equals(dustMask(onLocker)));

  // ---- through the built MCP server, as an assistant asks ------------------------------------------------------
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp/dist/server.cjs");
  const transport = new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data, EDGE_LIBRARY_CONFIG: libraryConfig }, stderr: "ignore" });
  const client = new Client({ name: "recipe-check", version: "1" });
  await client.connect(transport);
  try {
    const call = async (a) => {
      const r = await client.callTool({ name: "fab_weather", arguments: a });
      const text = r.content?.[0]?.text ?? "";
      return { error: !!r.isError, text, json: r.isError ? undefined : JSON.parse(text) };
    };
    const listed = await call({ action: "recipes" });
    check("fab_weather recipes: the Library's first, then the starters", !listed.error && listed.json.recipes.length === 6 && listed.json.recipes[0].name === "Garage Dust" && listed.json.recipes[0].from === "library", listed.error ? listed.text : listed.json.recipes.map((r) => r.name).join(", "));
    const byRecipe = await call({ prop: locker.name, part: "plinth", recipe: "Abandoned", look: "abandoned" });
    check("fab_weather weather with a recipe: its kinds, named in the answer", !byRecipe.error && byRecipe.json.recipe === "Abandoned" && byRecipe.json.layers.map((l) => l.kind).join(",") === "rust-all-over,dust", byRecipe.error ? byRecipe.text : JSON.stringify(byRecipe.json.layers.map((l) => l.kind)));
    const plinth = core.readWeather(rawOf(locker)).looks.find((l) => l.appearance === `${locker.name}_abandoned`);
    const plinthPart = plinth && Object.values(plinth.parts)[0];
    check("the recipe's amount and base came with it", plinthPart?.layers[0].amount === 0.8 && /steel_bare/.test(plinthPart?.base ?? ""));
    const savedOver = await call({ action: "save_recipe", prop: locker.name, look: "abandoned", part: "plinth", name: "Old plinth", folder: "Weathering" });
    check("fab_weather save_recipe: a new item in the Library", !savedOver.error && savedOver.json.saved === "Old plinth" && !savedOver.json.updated && savedOver.json.path === "Weathering/old_plinth.weathering.asset", savedOver.error ? savedOver.text : savedOver.json.path);
    const marked = core.readWeather(rawOf(locker)).looks.find((l) => l.appearance === `${locker.name}_abandoned`);
    check("the part it was saved from now goes by the recipe's name", Object.values(marked?.parts ?? {})[0]?.recipe === "Old plinth", Object.values(marked?.parts ?? {})[0]?.recipe);
    const noPart = await call({ action: "save_recipe", prop: locker.name, name: "x" });
    check("save_recipe without a part says what to pass", noPart.error && /part and name/.test(noPart.text), noPart.text);
  } finally {
    await client.close();
  }
} catch (e) {
  check("recipes", false, e.stack ?? e.message);
}

console.log(failed ? `${failed} failed` : "all passed");
console.log(`scratch: ${data}`);
process.exit(failed ? 1 : 0);
