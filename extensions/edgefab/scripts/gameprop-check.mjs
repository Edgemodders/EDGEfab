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
  check("asset.json says it came from the game", opened.asset.from === mesh.toLowerCase() && opened.asset.madeFrom.game?.mesh === mesh.toLowerCase() && opened.asset.license.source === "game");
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
  // Its preview, drawn in the game's materials (the owner's finding, 2026-12-15: it was plain beside REDcode's view).
  const seen = await new NodeIO().read(prepared.view);
  const drawn = seen.getRoot().listMaterials();
  console.log(`     preview: ${drawn.map((m) => `${m.getName()} ${m.getBaseColorTexture()?.getSize()?.join("x") ?? "plain"}${m.getNormalTexture() ? " normal" : ""}${m.getMetallicRoughnessTexture() ? " shine" : ""} ${m.getAlphaMode()}`).join("; ")} (${(fs.statSync(prepared.view).size / 1e6).toFixed(1)} MB)`);
  check("the preview wears the game's materials", shaped.every((p) => drawn.some((m) => m.getName() === p.material && m.getBaseColorTexture())), prepared.notes.find((n) => /preview/.test(n)));
  if (decals.length) check("the preview's decals are see-through pictures", drawn.filter((m) => decals.some((d) => d.material === m.getName())).every((m) => m.getBaseColorTexture() && m.getAlphaMode() === "BLEND"));
  check("the renderer's files are not kept", !fs.existsSync(path.join(raw, "work")));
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
    // Scaled to the weathering's 512², since REDbridge keeps a mask's layers only at one size; scaled back, the same.
    const sizes = list.map((f) => pngSize(path.join(kept.folder, f)));
    check("every layer of the mask at one size, 512²", sizes.every((s) => s === "512x512"), sizes.join(", "));
    let drift = 0;
    (body.masks ?? []).forEach((m, i) => {
      const a = PNG.sync.read(fs.readFileSync(path.join(raw, m)));
      const b = PNG.sync.read(fs.readFileSync(path.join(kept.folder, list[i])));
      // Against a bilinear scale with texel centres aligned and edges clamped, as the game samples a mask.
      const at = (x, y) => a.data[(Math.min(a.height - 1, Math.max(0, y)) * a.width + Math.min(a.width - 1, Math.max(0, x))) * 4];
      for (let y = 0; y < b.height; y++) {
        const fy = ((y + 0.5) * a.height) / b.height - 0.5, y0 = Math.floor(fy), ty = fy - y0;
        for (let x = 0; x < b.width; x++) {
          const fx = ((x + 0.5) * a.width) / b.width - 0.5, x0 = Math.floor(fx), tx = fx - x0;
          const want = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
          drift = Math.max(drift, Math.abs(want - b.data[(y * b.width + x) * 4]));
        }
      }
    });
    check("the own masks first, in order, scaled as the game samples them (bilinear, centres aligned; within 1/255)", drift <= 1, `largest ${drift.toFixed(2)}`);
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
    check("no world proxies among them (_mproxy, _proxyhelper, sectors)", found.every((f) => !/\\sectors\\|proxy/i.test(f)), found.filter((f) => /proxy|sectors/i.test(f)).join(", "));
    // A variant whose body entry names the other variant (rich_airconditioner_b wears ..._a_material_masksset).
    const b = await core.openGameMesh({ mesh: mesh.replace(/_a\.mesh$/, "_b.mesh"), call: bridge.call, version: "check" });
    check("a variant's body is called body", b.prepared.parts.map((p) => p.name).join(",") === "body", b.prepared.parts.map((p) => `${p.name} = ${p.material}`).join(", "));
    // Read from a project's copy: recorded, and said.
    const copy = path.join(data, "copyproj", "source", "archive", ...mesh.split("\\"));
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    await bridge.call("archive.extract", { path: mesh, outFile: copy });
    const fromCopy = await core.openGameMesh({ mesh, file: copy, name: "from a copy", call: bridge.call, version: "check" });
    check("read from a project's copy: recorded and said", fromCopy.asset.madeFrom.game.file === copy && /project's copy/.test(fromCopy.prepared.notes[0]), fromCopy.prepared.notes[0]);
  }
  // The game's vertex colors (all 0) are left out, or a viewer draws the prop black.
  for (const f of [prepared.glb, prepared.view]) {
    const d = await new NodeIO().read(f);
    check(`no vertex colors in ${path.basename(f)}`, d.getRoot().listMeshes().every((m) => m.listPrimitives().every((p) => !p.getAttribute("COLOR_0"))));
  }

  // ---- what doesn't suit a game prop is refused in plain words ---------------------------------------------
  for (const [what, run] of [
    ["Set Size", () => core.setSize(opened.folder, 2, { version: "check" })],
    ["Fix Mesh", () => core.fixMesh(opened.folder, { version: "check" })],
    ["Add to Library", () => {
      const lib = path.join(os.tmpdir(), `edgefab-gameprop-lib-${process.pid}`);
      fs.mkdirSync(lib, { recursive: true });
      return core.addToLibrary({ item: opened.folder, root: lib, modder: "checker", call: bridge.call, version: "check" }).finally(() => fs.rmSync(lib, { recursive: true, force: true }));
    }],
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

  // ---- into a project (FMd step 3), with EDGEmat's layerPart from --edgemat <a bundle of its core> ---------------
  const bundle = opt("--edgemat");
  if (bundle && isAc) {
    const edgemat = require(path.resolve(bundle));
    const proj = path.join(data, "proj");
    fs.mkdirSync(path.join(proj, "source", "archive"), { recursive: true });
    fs.mkdirSync(path.join(proj, "source", "raw"), { recursive: true });
    const folders = core.projectFolders(proj);
    const ownCache = edgemat.defaultCacheDir?.();
    const libDir = ownCache && fs.existsSync(path.join(ownCache, "library.json")) && edgemat.loadLibrary(ownCache) ? ownCache : path.join(data, "edgemat-cache");
    const inArchive = (g) => path.join(proj, "source", "archive", ...g.split("\\"));
    const json = async (g) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: inArchive(g) })).json).Data.RootChunk;
    const cname = (v) => (typeof v === "string" ? v : v?.$value);
    const depot = (v) => cname(v?.DepotPath);
    // The layers of the material a look's appearance puts on the body.
    const layersOf = async (meshRoot, appearance) => {
      const app = meshRoot.appearances.map((a) => a.Data).find((a) => cname(a.name) === appearance);
      const entryName = cname(app.chunkMaterials.find((c) => cname(c).startsWith(body.material)));
      const entry = meshRoot.materialEntries.find((e) => cname(e.name) === entryName);
      const mi = depot(meshRoot.externalMaterials[entry.index]);
      const miRoot = await json(mi);
      const setup = miRoot.values.map((v) => v.MultilayerSetup).find(Boolean);
      const mask = miRoot.values.map((v) => v.MultilayerMask).find(Boolean);
      const setupRoot = await json(depot(setup));
      return { entry: entryName, surfaces: setupRoot.layers.map((l) => depot(l.material)), mask: depot(mask) };
    };

    const plain = await core.addToProject({ item: renamed.folder, project: folders, call: bridge.call });
    check("without layerPart: the game prop goes in, its looks say why they stay", plain.looks.length === 3 && plain.looks.every((l) => !l.parts.length && /EDGEmat/.test(l.skipped[0]?.why ?? "")));
    const meshPath = "proj\\props\\rooftop_ac\\rooftop_ac.mesh";
    check("a copy of the game's mesh at the prop's own path", plain.mesh === meshPath && fs.existsSync(inArchive(meshPath)), plain.mesh);
    check("the prop's entity, in the game's first look", fs.existsSync(inArchive(plain.entity)) && JSON.stringify(await json(plain.entity)).includes("\"default\""));

    const layerPart = core.layerPartFrom(edgemat, bridge.client, folders.archive, libDir);
    t0 = Date.now();
    const added = await core.addToProject({ item: renamed.folder, project: folders, call: bridge.call, layerPart });
    console.log(`     added with the looks in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    for (const n of added.notes) console.log(`     note: ${n}`);
    check("every look's body layered, none skipped", added.looks.length === 3 && added.looks.every((l) => l.parts.length === 1 && !l.skipped.length), added.looks.map((l) => `${l.appearance}: ${l.parts.length} ${l.skipped.map((s) => s.why).join("; ")}`).join(" | "));
    const root = await json(added.mesh);
    const names = root.appearances.map((a) => cname(a.Data.name));
    check("the game's appearances kept, each look a new one", ["default", "device", "rooftop_ac_rusty", "rooftop_ac_grimy", "rooftop_ac_dusty"].every((n) => names.includes(n)) && names.length === 5, names.join(", "));
    const gameSetup = JSON.parse((await bridge.call("cr2w.toJson", { path: body.setup })).json).Data.RootChunk;
    const gameSurfaces = gameSetup.layers.map((l) => depot(l.material));
    const rusty = await layersOf(root, "rooftop_ac_rusty");
    check("rusty: the game's 4 layers kept as they are, then 2", rusty.surfaces.length === 6 && gameSurfaces.every((s, i) => s === rusty.surfaces[i]), rusty.surfaces.map((s) => path.win32.basename(s, ".mltemplate")).join(", "));
    check("rusty: its own mask in the project", !!rusty.mask && fs.existsSync(inArchive(rusty.mask)), rusty.mask);
    const grimy = await layersOf(root, "rooftop_ac_grimy");
    check("grimy (a base named): steel, then grime", grimy.surfaces.length === 2 && /steel_bare/.test(grimy.surfaces[0]), grimy.surfaces.map((s) => path.win32.basename(s, ".mltemplate")).join(", "));
    const dusty = await layersOf(root, "rooftop_ac_dusty");
    check("dusty: the game's 4 layers, then 1", dusty.surfaces.length === 5 && gameSurfaces.every((s, i) => s === dusty.surfaces[i]));
    const defaultChunks = root.appearances.map((a) => a.Data).find((a) => cname(a.name) === "default").chunkMaterials.map(cname);
    check("the default look as the game has it", defaultChunks.join(",") === game.appearances[0].chunks.join(","));
    // The mask round trip: its first 4 layers are the game's own.
    const back = path.join(data, "maskback");
    await bridge.call("project.export", { file: inArchive(rusty.mask), rawDir: back, archiveDir: path.join(proj, "source", "archive") });
    const listFile = path.join(back, ...rusty.mask.replace(/\.mlmask$/, ".masklist").split("\\"));
    const lines = fs.existsSync(listFile) ? fs.readFileSync(listFile, "utf8").trim().split(/\r?\n/) : [];
    check("the mask holds 6 layers", lines.length === 6, `${lines.length}`);
    if (lines.length === 6) {
      // Against what Weather a Part wrote (the game's masks at 512²). The .mlmask is compressed: the game's own 4 masks
      // alone, round tripped, differ by up to 13/255 at their sizes and 19 at 512² (testing.md), so up to 32 is the format.
      const px = (f) => PNG.sync.read(fs.readFileSync(f));
      const look = path.join(rRaw, "weathering", "rusty");
      const wrote = fs.readFileSync(path.join(look, `${body.material}.masklist`), "utf8").trim().split("\n");
      let worst = 0;
      const backSizes = [];
      for (let i = 0; i < 6; i++) {
        const a = px(path.join(look, wrote[i]));
        const b = px(path.join(path.dirname(listFile), lines[i]));
        backSizes.push(b.width);
        if (a.width !== b.width) { worst = 255; continue; }
        for (let k = 0; k < a.data.length; k += 4) worst = Math.max(worst, Math.abs(a.data[k] - b.data[k]));
      }
      check("every layer comes back at its size, 512²", backSizes.every((w) => w === 512), backSizes.join(", "));
      check("its 6 layers come back as written (the format's compression only, within 32/255)", worst <= 32, `largest difference ${worst}`);
    }
    for (const l of added.looks) check(`${l.appearance}: its entity`, fs.existsSync(inArchive(l.entity)) && JSON.stringify(await json(l.entity)).includes(l.appearance));
    check("the record names the game's mesh", JSON.parse(fs.readFileSync(added.record, "utf8")).game === mesh.toLowerCase());
    check("the game's own file isn't in the project", !fs.existsSync(inArchive(mesh)));
    const again = await core.addToProject({ item: renamed.folder, project: folders, call: bridge.call, layerPart });
    const root2 = await json(again.mesh);
    check("again: replaced, no appearance doubled", again.replaced && root2.appearances.length === 5, `${root2.appearances.length}`);
    const listed = core.projectProps(folders);
    check("the Project view lists it", listed.some((p) => JSON.stringify(p).includes("rooftop_ac")), listed.map((p) => p.name ?? p.title).join(", "));
  }

  // ---- a part on a game .mi over the layered shader (EDGEweb's run, 2026-12-15: the cargo crate wasn't offered its own layers)
  if (isAc) {
    for (const [file, layeredPart] of [["ep1\\vehicles\\common\\meshes\\cargo_crate_a.mesh", "crates"], ["base\\environment\\decoration\\containers\\cargo\\cargo_crate\\cargo_crate_a_destroyed.mesh", "crates_green_device"]]) {
      const c = await core.openGameMesh({ mesh: file, call: bridge.call, version: "check" });
      const stem = path.win32.basename(file, ".mesh");
      console.log(`     ${stem}: ${c.game.parts.map((p) => `${p.name} (${p.kind}${p.layers ? `, ${p.layers} layers, ${p.masks?.length} masks` : ""})`).join("; ")}`);
      const p = c.game.parts.find((x) => x.name === layeredPart);
      check(`${stem}: its paint is layered, through the game's own .mi`, p?.kind === "layered" && p.layers > 1 && p.masks?.length === p.layers && /\.mi$/i.test(p.base), `${p?.kind}, ${p?.layers} layers, ${p?.masks?.length} masks, on ${path.win32.basename(p?.base ?? "")}`);
      check(`${stem}: only what shows in its first look is a part, its decals apart`, c.prepared.parts.map((x) => x.name).join(",") === layeredPart, c.prepared.parts.map((x) => x.name).join(", "));
      const w = await core.weatherPart({ item: c.folder, part: layeredPart, recipes: ["rusty-edges"], look: "rusty", version: "check" });
      check(`${stem}: weathered on top of its own layers`, w.look.parts[p.material].own === p.layers, `own ${w.look.parts[p.material].own}`);
      const bundle = opt("--edgemat");
      if (!bundle) continue;
      const edgemat = require(path.resolve(bundle));
      const proj = path.join(data, `proj_${stem}`);
      for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(proj, "source", d), { recursive: true });
      const folders = core.projectFolders(proj);
      const ownCache = edgemat.defaultCacheDir?.();
      const libDir = ownCache && fs.existsSync(path.join(ownCache, "library.json")) && edgemat.loadLibrary(ownCache) ? ownCache : path.join(data, "edgemat-cache");
      const layerPart = core.layerPartFrom(edgemat, bridge.client, folders.archive, libDir);
      const added = await core.addToProject({ item: c.folder, project: folders, call: bridge.call, layerPart });
      check(`${stem}: its look goes into a project with its own layers kept`, added.looks[0]?.parts.includes(p.material) && !added.looks[0].skipped.length, JSON.stringify(added.looks[0]?.skipped));
    }
  }

  // ---- a mesh that isn't there ----------------------------------------------------------------------------
  let said = "";
  const onDesk = fs.readdirSync(core.deskDir()).length;
  try {
    await core.openGameMesh({ mesh: "base\\nothing\\here.mesh", call: bridge.call, version: "check" });
  } catch (e) {
    said = e.message;
  }
  check("a missing mesh said in plain words, nothing left on the Desk", /no mesh at/.test(said) && fs.readdirSync(core.deskDir()).length === onDesk, said);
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
