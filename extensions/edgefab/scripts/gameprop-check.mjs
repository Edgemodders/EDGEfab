// FMd, a game prop in EDGEfab (docs/testing.md, "FMd: A game prop in EDGEfab"): Open in EDGEfab on the game's
// rich_airconditioner_a.mesh, onto a scratch Desk, through REDbridge (needs the game's files, not the game running).
// Checks the item (parts from the material entries, decals left out, levels, size, the layered body's own masks),
// then weathers the body two ways: keeping its own layers (its masks first, then the weathering's) and from a base.
// Usage (after npm run build): node scripts/gameprop-check.mjs [--mesh <game path>] [--part <name>]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-gameprop-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

const mesh = opt("--mesh") ?? "base\\environment\\decoration\\electronics\\appliances\\rich_airconditioner\\rich_airconditioner_a.mesh";
const partName = opt("--part") ?? "body";
const isAc = !opt("--mesh");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const pngSize = (file) => {
  const p = PNG.sync.read(fs.readFileSync(file));
  return `${p.width}x${p.height}`;
};

const bridge = await core.startBridge();
try {
  // ---- opened ----------------------------------------------------------------------------------------------
  let t0 = Date.now();
  const opened = await core.openGameMesh({ mesh, call: bridge.call, version: "check" });
  console.log(`     opened in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${opened.folder}`);
  const raw = path.join(opened.folder, "source", "raw", opened.name);
  const game = core.readGame(raw);
  const prepared = opened.prepared;
  check("a Desk item, a .prop.asset folder", opened.folder.endsWith(".prop.asset") && fs.existsSync(path.join(opened.folder, "asset.json")));
  check("asset.json says it came from the game", opened.asset.from.game?.mesh === mesh.toLowerCase() && opened.asset.license.source === "game");
  check("game.json written", !!game && game.mesh === mesh.toLowerCase(), game ? `${game.appearances.length} appearances, levels ${game.lods.join(", ")}` : "missing");
  check("its appearances read", game.appearances.length >= 1, game.appearances.map((a) => `${a.name} (${a.chunks.length})`).join(", "));
  const decals = game.parts.filter((p) => p.kind === "decal");
  const shaped = game.parts.filter((p) => p.kind !== "decal");
  console.log(`     parts: ${game.parts.map((p) => `${p.name} = ${p.material} (${p.kind}${p.layers ? `, ${p.layers} layers` : ""})`).join("; ")}`);
  check("its parts are its material entries, decals apart", shaped.length >= 1 && prepared.parts.length === shaped.length);
  check("part names in plain words, unique", new Set(prepared.parts.map((p) => p.name)).size === prepared.parts.length && prepared.parts.every((p) => /^[a-z0-9_]+$/.test(p.name)));
  const body = game.parts.find((p) => p.name === partName);
  check(`a part called ${partName}`, !!body, body?.material);
  if (isAc) {
    // The mesh has 4 decal entries; its first appearance (default) uses 3, the 4th is the device look's.
    check("the air conditioner: its default look's 3 decals left out", decals.length === 3, decals.map((d) => d.material).join(", "));
    check("its body is layered, 4 layers, 4 masks", body?.kind === "layered" && body.layers === 4 && body.masks?.length === 4, `${body?.layers} layers, ${body?.masks?.length} masks`);
    check("the air conditioner's size, about 0.55 m tall, 1.84 m wide", Math.abs(prepared.size.height - 0.55) < 0.05 && Math.abs(Math.max(prepared.size.width, prepared.size.depth) - 1.84) < 0.05, JSON.stringify(prepared.size));
    check("its three levels of detail", game.lods.join(",") === "1,2,4", game.lods.join(","));
  }
  for (const m of body?.masks ?? []) check(`its own mask ${path.basename(m)}`, fs.existsSync(path.join(raw, m)), fs.existsSync(path.join(raw, m)) ? pngSize(path.join(raw, m)) : "missing");

  // The model: only parts, each primitive's material an entry name, every level kept.
  const doc = await new NodeIO().read(prepared.glb);
  const mats = new Set();
  let decalPrims = 0, lod1 = 0;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const n = p.getMaterial()?.getName();
      mats.add(n);
      if (decals.some((d) => d.material === n)) decalPrims++;
    }
    if (/_LOD_1$/.test(m.getName())) lod1++;
  }
  check("the model's materials are the parts' entries", [...mats].every((n) => shaped.some((p) => p.material === n)), [...mats].join(", "));
  check("no decal in the model", decalPrims === 0);
  check("the model keeps its full-detail submeshes", lod1 >= 1, `${lod1} at LOD 1`);
  check("UV0 on the body", doc.getRoot().listMeshes().some((m) => m.listPrimitives().some((p) => p.getMaterial()?.getName() === body?.material && p.getAttribute("TEXCOORD_0"))));
  check("the extracted game files are not kept", !fs.existsSync(path.join(raw, "game", "archive")));
  check("the Desk lists it", core.listDesk ? core.listDesk().some((i) => i.folder === opened.folder) : true);

  // ---- weathered, keeping its own layers ---------------------------------------------------------------------
  t0 = Date.now();
  const kept = await core.weatherPart({ item: opened.folder, part: partName, recipes: ["rusty-edges", "dust"], look: "rusty", version: "check" });
  console.log(`     weathered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const entry = kept.look.parts[body.material];
  const list = fs.readFileSync(kept.masklist, "utf8").trim().split("\n");
  const own = body.masks?.length ?? 0;
  if (body.kind === "layered") {
    check("the look keeps the part's own layers", entry.own === own && !entry.base, `own ${entry.own}`);
    check(`its .masklist: ${own} own masks, then 2`, list.length === own + 2, `${list.length} lines`);
    const same = (body.masks ?? []).every((m, i) => fs.readFileSync(path.join(raw, m)).equals(fs.readFileSync(path.join(kept.folder, list[i]))));
    check("the own masks copied as they are, in order", same);
    check("the weathering's masks after them", entry.layers.map((l) => l.mask).join(",") === list.slice(own).join(","));
  }
  for (const l of entry.layers) check(`${l.label} found places on the ${partName}`, l.coverage > 0.01 && l.coverage < 0.9, `coverage ${l.coverage}`);
  check("a preview of the look", !!kept.look.view && fs.existsSync(path.join(raw, kept.look.view)));

  // ---- weathered from a base, starting afresh -----------------------------------------------------------------
  const fresh = await core.weatherPart({ item: opened.folder, part: partName, recipes: ["grime"], look: "grimy", base: "steel", version: "check" });
  const fEntry = fresh.look.parts[body.material];
  const fList = fs.readFileSync(fresh.masklist, "utf8").trim().split("\n");
  check("with a base: no own layers, layer 0 then the weathering", !fEntry.own && !!fEntry.base && fList.length === 2, `${fList.length} lines, base ${fEntry.base}`);

  // ---- a decal entry is not a part --------------------------------------------------------------------------
  if (decals.length) {
    let said = "";
    try {
      await core.weatherPart({ item: opened.folder, part: decals[0].material, recipes: ["dust"], version: "check" });
    } catch (e) {
      said = e.message;
    }
    check("a decal can't be weathered", /No part called|is a decal/.test(said), said);
  }

  // ---- found by words ---------------------------------------------------------------------------------------
  if (isAc) {
    const found = await core.findGameMeshes(bridge.call, "air conditioner");
    check("'air conditioner' finds the mesh among the game's", found.includes(mesh), `${found.length} found, first ${found[0]}`);
    check("no world proxies among them", found.every((f) => !/\\sectors\\|\\proxy\\|_proxy\b/i.test(f)));
  }

  // ---- what doesn't suit a game prop is refused in plain words ---------------------------------------------
  for (const [what, run] of [
    ["Set Size", () => core.setSize(opened.folder, 2, { version: "check" })],
    ["Add to Project", () => core.addToProject({ item: opened.folder, project: { name: "x", archive: data, raw: data, dir: data }, call: bridge.call, version: "check" })],
    ["Fix Mesh", () => core.fixMesh(opened.folder, { version: "check" })],
  ]) {
    let said = "";
    try {
      await run();
    } catch (e) {
      said = e.message;
    }
    check(`${what} refused: it is from the game`, /is from the game/.test(said), said);
  }

  // ---- renamed: the parts keep the game's entry names ---------------------------------------------------------
  const renamed = await core.renameItem(opened.folder, "Rooftop AC", { version: "check" });
  const rRaw = path.join(renamed.folder, "source", "raw", renamed.name);
  const rPrepared = core.readPrepared(rRaw);
  const rLooks = core.readWeather(rRaw).looks.map((l) => l.appearance);
  check("Rename: the item and its model take the new name", renamed.name === "rooftop_ac" && fs.existsSync(path.join(rRaw, "rooftop_ac.glb")) && rPrepared.glb.endsWith("rooftop_ac.glb"));
  check("Rename: the parts keep the game's entry names", rPrepared.materials.includes(body.material) && core.readGame(rRaw).parts.some((p) => p.material === body.material));
  check("Rename: the looks' appearances take the new name", rLooks.every((a) => a.startsWith("rooftop_ac_")), rLooks.join(", "));
  const again = await core.weatherPart({ item: renamed.folder, part: partName, recipes: ["dust"], look: "dusty", version: "check" });
  check("Rename: weathering still works after", again.look.appearance === "rooftop_ac_dusty");

  // ---- a mesh that isn't there ----------------------------------------------------------------------------
  let said = "";
  try {
    await core.openGameMesh({ mesh: "base\\nothing\\here.mesh", call: bridge.call, version: "check" });
  } catch (e) {
    said = e.message;
  }
  check("a missing mesh said in plain words, nothing left on the Desk", /no mesh at/.test(said) && fs.readdirSync(core.deskDir()).length === 1, said);
} catch (e) {
  check("ran", false, e.stack ?? e.message);
} finally {
  bridge.client.stop();
}

// ---- through the MCP server: fab_open find and open ----------------------------------------------------------
if (isAc) {
  const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp");
  const mcp = createRequire(path.join(pkg, "package.json"));
  const { Client } = mcp("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = mcp("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "gameprop-check", version: "1" });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
    const call = async (args) => JSON.parse((await client.callTool({ name: "fab_open", arguments: args })).content[0].text);
    const found = await call({ action: "find", query: "rich airconditioner" });
    check("fab_open find", found.meshes?.includes(mesh), `${found.count} found`);
    const opened = await call({ action: "open", mesh, name: "AC from MCP" });
    check("fab_open open", opened.prop === "ac_from_mcp" && opened.parts?.some((p) => p.name === "body" && p.kind === "layered" && p.layers === 4), JSON.stringify(opened.parts));
  } catch (e) {
    check("through the MCP server", false, e.message);
  } finally {
    await client.close().catch(() => undefined);
  }
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
