// GM1, game materials on a Desk prop's parts (docs/testing.md, "GM1: Game materials on the Desk"): a crate made here, its
// body given a game surface and its lid a game material on the Desk; Add to Project puts them on, again keeps them,
// one taken off goes back to the model's texture, a material given in the project stays; the Desk's view drawn in
// them; Rename carries them; the Shadow Box's preview packs them. Needs REDbridge and the game's files, not the game
// running. Reads (and builds once, if missing) EDGEmat's library and its list of game materials in EDGEmat's own cache.
// Usage (after npm run build here): node scripts/partmaterials-check.mjs [--keep]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-partmaterials-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = async (p) => {
  try {
    await p();
    return "";
  } catch (e) {
    return e.message;
  }
};

// ---- a crate: a body and a lid, a material each ----------------------------------------------------------------------
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
for (const [name, cy, size, color] of [["body", 0.4, [1, 0.8, 0.6], [0.5, 0.35, 0.2, 1]], ["lid", 0.85, [1.04, 0.1, 0.64], [0.2, 0.3, 0.5, 1]]]) {
  const p = [], n = [], uv = [], idx = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3, f = axis * 2 + (side > 0 ? 1 : 0);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const c = [0, 0, 0], nn = [0, 0, 0];
        c[axis] = (side * size[axis]) / 2;
        c[u] = (a * size[u]) / 2;
        c[w] = (b * size[w]) / 2;
        nn[axis] = side;
        p.push(c[0], c[1] + cy, c[2]);
        n.push(...nn);
        uv.push(((f % 3) + 0.1 + 0.4 * (a + 1)) / 3, (Math.floor(f / 3) + 0.1 + 0.4 * (b + 1)) / 2);
      }
      idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => at + i));
    }
  }
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(doc.createMaterial(name).setBaseColorFactor(color));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
let made = await core.makeModel({ from: "file", file: glb }, { version: "check" });

const proj = path.join(data, "proj");
fs.mkdirSync(path.join(proj, "source", "archive"), { recursive: true });
fs.mkdirSync(path.join(proj, "source", "raw"), { recursive: true });
const project = core.projectFolders(proj);
const bridge = await core.startBridge();
const inArchive = (gamePath) => path.join(proj, "source", "archive", ...gamePath.split("\\"));
const looks = async (mesh) => core.entryLooks(JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(mesh) })).json));
const baseOf = async (mesh, entry) => (await looks(mesh)).get(entry)?.base ?? "";
const raw = () => path.join(made.folder, "source", "raw", made.name);
const t0 = Date.now();
try {
  // ---- finding -----------------------------------------------------------------------------------------------------
  let t = Date.now();
  const steel = await core.findPartMaterials({ words: "steel", call: bridge.call, log: (l) => console.log(`     ${l}`) });
  check("surfaces found by words, their colors in plain words", steel.surfaces.length > 0 && steel.surfaces.every((s) => /\.mltemplate$/.test(s.surface) && s.colors.length > 0 && s.colors.every((c) => c.plain && /^#/.test(c.hex))), `${steel.surfaces.length}: ${steel.surfaces.slice(0, 4).map((s) => s.title).join(", ")}; ${steel.surfaces[0].colors.slice(0, 3).map((c) => c.plain).join(", ")}`);
  // Only a few hundred of the game's materials suit any shape (no "steel" among their names): concrete has some.
  const concrete = await core.findPartMaterials({ words: "concrete", call: bridge.call });
  const usable = concrete.materials.filter((m) => !m.glow && !m.glass);
  check("and game materials that suit a made part", usable.length > 0 && concrete.materials.every((m) => /\.mi$/.test(m.mi)), `${concrete.materials.length} in ${((Date.now() - t) / 1000).toFixed(1)} s: ${concrete.materials.slice(0, 3).map((m) => m.title).join(", ")}`);
  const rubber = await core.findPartMaterials({ words: "rubber", call: bridge.call, materials: false });
  check("other words, other surfaces", rubber.surfaces.length > 0 && rubber.surfaces[0].surface !== steel.surfaces[0].surface, rubber.surfaces.slice(0, 3).map((s) => s.title).join(", "));

  // ---- choosing ----------------------------------------------------------------------------------------------------
  const many = await core.choosePartMaterial({ item: made.folder, part: "body", surface: "steel", call: bridge.call });
  check("words that fit several surfaces choose nothing and list them", !many.chosen && many.candidates?.length > 1 && !core.readPartMaterials(raw()).parts.crate_body, `${many.candidates?.length} candidates`);
  const surface = steel.surfaces[0];
  const color = surface.colors[1] ?? surface.colors[0];
  const body = await core.choosePartMaterial({ item: made.folder, part: "body", surface: surface.surface, color: color.plain, call: bridge.call });
  check("the body takes a game surface by its path, a color by its plain words", body.chosen?.kind === "surface" && body.chosen.surface === surface.surface && body.chosen.color === color.name && body.material === "crate_body", `${core.plainChoice(body.chosen)} (${body.chosen?.color})`);
  const mi = usable[0];
  const lid = await core.choosePartMaterial({ item: made.folder, part: "lid", mi: mi.mi, call: bridge.call, by: "check", why: "a test" });
  check("the lid takes a game material, with who chose it and why", lid.chosen?.kind === "game" && lid.chosen.mi === mi.mi && lid.chosen.by === "check" && lid.chosen.why === "a test", mi.mi);
  check("a file that isn't an .mi is refused", /not a game material/.test(await refused(() => core.choosePartMaterial({ item: made.folder, part: "lid", mi: "base\\x.mt", call: bridge.call }))));
  check("a part it hasn't got is refused, naming its parts", /No part called handle.*body, lid/.test(await refused(() => core.choosePartMaterial({ item: made.folder, part: "handle", surface: surface.surface, call: bridge.call }))));
  check("both kept in the item", Object.keys(core.readPartMaterials(raw()).parts).sort().join() === "crate_body,crate_lid");

  // ---- Add to Project ----------------------------------------------------------------------------------------------
  t = Date.now();
  let r = await core.addToProject({ item: made.folder, project, call: bridge.call });
  const own = Object.fromEntries(r.materials.map((m) => [m.name, m.mi]));
  const bodyMi = await baseOf(r.mesh, "crate_body");
  const lidMi = await baseOf(r.mesh, "crate_lid");
  check("added: the body's entry on the surface's own material, written beside the mesh", r.gameMaterials?.crate_body && bodyMi.toLowerCase() === r.gameMaterials.crate_body.mi.toLowerCase() && bodyMi !== own.crate_body && fs.existsSync(inArchive(bodyMi)), `${bodyMi} in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const setup = r.gameMaterials.crate_body.files.find((f) => /\.mlsetup$/.test(f));
  check("its setup written too, and named in the files to pack", !!setup && fs.existsSync(inArchive(setup)) && r.files.some((f) => f.toLowerCase().endsWith(setup.toLowerCase())), setup);
  check("the lid's entry on the game material", lidMi.toLowerCase() === mi.mi.toLowerCase(), lidMi);
  check("the model's own materials still made, for going back", fs.existsSync(inArchive(own.crate_body)) && fs.existsSync(inArchive(own.crate_lid)));
  const rec = JSON.parse(fs.readFileSync(r.record, "utf8"));
  check("the record says what went on", rec.gameMaterials?.crate_body?.mi && rec.gameMaterials?.crate_lid?.mi && !rec.swapped.length);
  check("said in plain words", r.notes.some((n) => /body, lid wear the game materials chosen on the Desk/.test(n)), r.notes.join(" | "));

  r = await core.addToProject({ item: made.folder, project, call: bridge.call });
  check("again with nothing changed: both still on, not taken as changes made in the project", (await baseOf(r.mesh, "crate_body")).toLowerCase() === bodyMi.toLowerCase() && (await baseOf(r.mesh, "crate_lid")).toLowerCase() === mi.mi.toLowerCase() && !r.swapped.length && !r.notes.some((n) => /replaces/.test(n)), r.notes.join(" | "));

  await core.choosePartMaterial({ item: made.folder, part: "lid" });
  r = await core.addToProject({ item: made.folder, project, call: bridge.call });
  check("the lid's choice taken off on the Desk: back on the model's texture", (await baseOf(r.mesh, "crate_lid")).toLowerCase() === own.crate_lid.toLowerCase() && !r.gameMaterials.crate_lid && !!r.gameMaterials.crate_body);

  // A material given in the project (as EDGEmat's Use a Game Material does there) stays on the next add.
  const edgemat = require("@edgemodders/edgemat-core");
  await edgemat.useGameMaterial(edgemat.bridgeOver(bridge.call), project.archive, r.mesh, "crate_lid", mi.mi);
  r = await core.addToProject({ item: made.folder, project, call: bridge.call });
  check("a material given in the project stays", (await baseOf(r.mesh, "crate_lid")).toLowerCase() === mi.mi.toLowerCase() && r.swapped.some((s) => s.material === "crate_lid"));
  await core.choosePartMaterial({ item: made.folder, part: "lid", surface: rubber.surfaces[0].surface, call: bridge.call });
  r = await core.addToProject({ item: made.folder, project, call: bridge.call });
  check("a Desk choice for it then wins, and says so", (await baseOf(r.mesh, "crate_lid")).toLowerCase() === r.gameMaterials.crate_lid?.mi.toLowerCase() && !r.swapped.length && r.notes.some((n) => /lid: the game material chosen on the Desk replaces/.test(n)), r.notes.filter((n) => /lid/.test(n)).join(" | "));

  // ---- seen on the Desk --------------------------------------------------------------------------------------------
  t = Date.now();
  const shown = await core.showPartMaterials({ item: made.folder, call: bridge.call, log: (l) => /Drawing|couldn't/.test(l) && console.log(`     ${l}`) });
  check("the Desk's view drawn in them", !!shown && fs.existsSync(shown.view) && shown.drawn.sort().join() === "crate_body,crate_lid", `${shown?.drawn.join(", ")}; plain: ${shown?.plain.join(", ") || "none"}; ${((Date.now() - t) / 1000).toFixed(1)} s ${shown?.notes.join(" | ")}`);
  const view = await new NodeIO().read(shown.view);
  const textures = view.getRoot().listMaterials().map((m) => m.getBaseColorTexture()?.getName() ?? "");
  check("its body and lid wear the game's pictures, the model's own view untouched", textures.includes("crate_body_game_color") && textures.includes("crate_lid_game_color") && fs.existsSync(core.readPrepared(raw()).view));

  // ---- Rename, then the Shadow Box's preview --------------------------------------------------------------------------
  made = { ...made, ...(await core.renameItem(made.folder, "Steel crate", { version: "check" })) };
  const after = core.readPartMaterials(raw()).parts;
  check("renamed: the choices follow the parts' new names", Object.keys(after).sort().join() === "steel_crate_body,steel_crate_lid", Object.keys(after).join());
  const box = await core.packPreview({ item: made.folder, call: bridge.call });
  const inside = JSON.stringify(await bridge.call("archive.openMod", { path: box.archive })).toLowerCase();
  check("the Shadow Box's preview packs the game materials", inside.includes(".mlsetup") && inside.includes("steel_crate_body"), box.entity);
  const both = await core.packPreview({ item: made.folder, call: bridge.call, compare: true });
  const packed = JSON.stringify(await bridge.call("archive.openMod", { path: both.archive })).toLowerCase();
  const leaf = (p) => p.split("\\").pop().toLowerCase();
  check("compared (GM2): the prop as made beside it, in the same archive", !!both.asMade && both.asMade.entity !== both.entity && packed.includes(leaf(both.entity)) && packed.includes(leaf(both.asMade.entity)), `${both.title} | ${both.asMade?.title}`);
  const plainMesh = path.join(data, "preview", fs.readdirSync(path.join(data, "preview")).find((d) => d !== "packed" && fs.existsSync(path.join(data, "preview", d, "source"))), "source", "archive", ...both.asMade.entity.replace(/\.ent$/, ".mesh").split("\\"));
  const asMadeLooks = core.entryLooks(JSON.parse((await bridge.call("cr2w.fileToJson", { file: plainMesh })).json));
  check("its parts on the model's own textures", [...asMadeLooks.values()].every((l) => !/materials\\steel_crate_(body|lid)\.mi$/i.test(l.base ?? "") && !/concrete|rubber/i.test(l.base ?? "")), [...asMadeLooks.values()].map((l) => l.base).join(", "));
  check("refused for a prop with no game materials", /no game materials on its parts yet/.test(await refused(async () => {
    const other = await core.makeModel({ from: "file", file: glb }, { version: "check" });
    await core.packPreview({ item: other.folder, call: bridge.call, compare: true });
  })));

  // ---- edgemat-core 0.5: an exact color, a worn material -------------------------------------------------------------
  const paint = (await core.findPartMaterials({ words: "painted metal", call: bridge.call, materials: false })).surfaces[0];
  const rust = (await core.findPartMaterials({ words: "rust", call: bridge.call, materials: false })).surfaces[0];
  const pink = await core.choosePartMaterial({ item: made.folder, part: "body", surface: paint.surface, color: "#ff10f0", exact: true, call: bridge.call });
  check("an exact color the surface has nothing close to: kept to be made new", pink.chosen?.newColor === true && pink.chosen.color === "#ff10f0" && /exact/.test(core.plainChoice(pink.chosen)), `${core.plainChoice(pink.chosen)} | ${pink.notes.join(" ")}`);
  const near2 = await core.choosePartMaterial({ item: made.folder, part: "body", surface: paint.surface, color: "#30323d", exact: true, call: bridge.call });
  check("one it has close: its preset, nothing made", !near2.chosen?.newColor && near2.chosen?.colorTitle, core.plainChoice(near2.chosen));
  await core.choosePartMaterial({ item: made.folder, part: "body", surface: paint.surface, color: "#ff10f0", exact: true, call: bridge.call });
  const worn = await core.choosePartMaterial({ item: made.folder, part: "lid", compose: { base: { surface: paint.surface, color: "#30323d" }, layers: [{ surface: rust.surface, coverage: "patches" }] }, call: bridge.call });
  check("a worn material: a base and wear by coverage", worn.chosen?.kind === "compose" && worn.chosen.layers[0].coverage === "patches" && worn.chosen.layers[0].surface === rust.surface, core.plainChoice(worn.chosen));
  check("a coverage EDGEmat doesn't know is refused", /isn't a coverage/.test(await refused(() => core.choosePartMaterial({ item: made.folder, part: "lid", compose: { base: { surface: paint.surface }, layers: [{ surface: rust.surface, coverage: "lots" }] }, call: bridge.call }))));
  check("a worn material with no wear is refused", /at least one layer/.test(await refused(() => core.choosePartMaterial({ item: made.folder, part: "lid", compose: { base: { surface: paint.surface }, layers: [] }, call: bridge.call }))));
  let added = await core.addToProject({ item: made.folder, project, call: bridge.call });
  const copy = added.gameMaterials?.steel_crate_body?.files.find((f) => /\\edgemat\\.*\.mltemplate$/i.test(f));
  check("into the project: the exact color on a copy of the surface, in the files to pack", !!copy && fs.existsSync(inArchive(copy)) && added.files.some((f) => f.toLowerCase().endsWith(copy.toLowerCase())), copy);
  const lidFiles = added.gameMaterials?.steel_crate_lid?.files ?? [];
  const lidSetup = lidFiles.find((f) => /\.mlsetup$/.test(f));
  const layersOf = async (gp) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(gp) })).json).Data.RootChunk.layers.length;
  check("the worn lid: its own setup of two layers and its mask, on its entry", !!lidSetup && (await layersOf(lidSetup)) === 2 && lidFiles.some((f) => /\.mlmask$/.test(f)) && (await baseOf(added.mesh, "steel_crate_lid")).toLowerCase() === added.gameMaterials.steel_crate_lid.mi.toLowerCase(), `${lidSetup}; ${lidFiles.length} files`);
  check("nothing left in source\\raw by the compose", !fs.readdirSync(path.join(proj, "source", "raw"), { recursive: true }).some((f) => /\.masklist$|_layers/.test(String(f))));
  const wornShown = await core.showPartMaterials({ item: made.folder, call: bridge.call });
  check("the Desk's view draws both", wornShown?.drawn.sort().join() === "steel_crate_body,steel_crate_lid", `drawn ${wornShown?.drawn.join(", ")}; plain ${wornShown?.plain.join(", ") || "none"}`);
  await core.choosePartMaterial({ item: made.folder, part: "lid" });
  added = await core.addToProject({ item: made.folder, project, call: bridge.call });
  check("the worn lid taken off: back on the model's texture, its compose files gone", (await baseOf(added.mesh, "steel_crate_lid")).toLowerCase() === added.materials.find((m) => m.name === "steel_crate_lid").mi.toLowerCase() && lidFiles.filter((f) => /\.mlmask$|\.mlsetup$/.test(f)).every((f) => !fs.existsSync(inArchive(f))));

  // ---- the parts as an assistant sees them (GM4) ---------------------------------------------------------------------
  const parts = await core.describeParts(made.folder, { pictures: true });
  const pb = parts.find((p) => p.name === "body");
  check("each part: its size, its painted color, what it wears", parts.length === 2 && Math.abs(pb.size.height - 0.8) < 0.01 && Math.abs(pb.size.width - 1) < 0.01 && pb.chosen?.kind === "surface" && /^#[0-9a-f]{6}$/.test(pb.color), `${pb.color}, ${JSON.stringify(pb.size)}`);
  const lidColor = parts.find((p) => p.name === "lid").color;
  check("the colors read as the model has them", pb.color !== lidColor && parseInt(pb.color.slice(1, 3), 16) > parseInt(pb.color.slice(5, 7), 16), `body ${pb.color}, lid ${lidColor}`);
  check("a picture of each part, two views side by side", parts.every((p) => p.picture && p.picture.readUInt32BE(16) === 768 && p.picture.readUInt32BE(20) === 384));
  const whole = await core.drawModel(core.readPrepared(raw()).view, 256);
  check("and of the whole model", whole.readUInt32BE(16) === 512 && whole.readUInt32BE(20) === 256);
  const near = await core.findPartMaterials({ words: "painted metal", call: bridge.call, materials: false, near: "#2e3337" });
  check("a surface's closest colors to a part's paint", near.surfaces.length > 0 && near.surfaces[0].nearest?.length === 6 && near.surfaces[0].nearest[0].distance <= near.surfaces[0].nearest[5].distance && near.surfaces[0].colors.length <= 12, `${near.surfaces[0].title}: ${near.surfaces[0].nearest?.slice(0, 2).map((c) => `${c.plain} ${c.hex}`).join(", ")} of ${near.surfaces[0].colorCount}`);
  const hexed = await core.choosePartMaterial({ item: made.folder, part: "lid", surface: near.surfaces[0].surface, color: "#2e3337", call: bridge.call });
  check("a #rrggbb kept as the surface's closest preset, by name", hexed.chosen?.color === near.surfaces[0].nearest[0].name && hexed.chosen?.colorTitle === near.surfaces[0].nearest[0].plain, `${hexed.chosen?.color} ${hexed.chosen?.colorTitle}`);
} catch (e) {
  check("ran", false, e.stack);
} finally {
  bridge.client.stop();
}

// ---- fab_material, through the MCP server ---------------------------------------------------------------------------
try {
  const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp");
  const mcp = createRequire(path.join(pkg, "package.json"));
  const { Client } = mcp("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = mcp("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "partmaterials-check", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
  try {
    const ask = (a) => client.callTool({ name: "fab_material", arguments: { prop: "steel_crate", ...a } }, undefined, { timeout: 600000 });
    const parts = await ask({ action: "parts" });
    const said = JSON.parse(parts.content[0].text);
    check("fab_material parts: each part in words, a picture each", !parts.isError && said.parts.length === 2 && parts.content.filter((c) => c.type === "image").length === 2 && said.parts.every((p) => p.wears.plain), said.parts.map((p) => `${p.name}: ${p.wears.plain}`).join("; "));
    const set = await ask({ action: "set", part: "body", surface: "rubber clean", color: "black", why: "a check" });
    const r = JSON.parse(set.content[0].text);
    check("fab_material set: by words, kept with who chose it and why", !set.isError && (r.chosen?.by === "an assistant" && r.chosen.why === "a check" || r.candidates?.length > 0), set.content[0].text.slice(0, 160));
    const cleared = await ask({ action: "clear", part: "lid" });
    check("fab_material clear", !cleared.isError && !core.readPartMaterials(raw()).parts.steel_crate_lid);
    const drawn = await ask({ action: "draw" });
    check("fab_material draw: the view, and a picture of the prop in it", !drawn.isError && fs.existsSync(JSON.parse(drawn.content[0].text).view) && drawn.content.some((c) => c.type === "image"), drawn.isError ? drawn.content[0].text : "");
  } finally {
    await client.close();
  }
} catch (e) {
  check("the MCP server ran", false, e.stack);
} finally {
  if (!args.includes("--keep")) fs.rmSync(data, { recursive: true, force: true });
  else console.log(`     kept: ${data}`);
}
console.log(failed ? `${failed} failed` : `all passed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(failed ? 1 : 0);
