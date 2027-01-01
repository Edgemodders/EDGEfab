// The item V equips (docs/testing.md, "FW2: The item"): worn props added to a project become items too. A watch (with a
// look of its own, a decal), a pouch and glasses from wear-check's Desk go into a scratch project, and every file is
// read back: the meshes on V's bones where Fit on Body put them, the materials and looks the prop's, the .app, .ent,
// factory, texts, icon and TweakXL record naming each other, the slots. Then added again, another slot, one taken off V,
// all of them off; packed; an assistant's fab_wear and fab_add. Needs REDbridge and the game's files, not the game
// running.
// Usage (after npm run build here and in packages/edgefab-mcp, and wear-check.mjs --keep <desk folder>):
//   node scripts/worn-check.mjs --data <desk folder> [--keep <folder>]
//   --data is only read: its Desk and dolls are copied. --keep makes the project in a folder that isn't there yet.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const argOf = (n) => { const i = process.argv.indexOf(n); return i > 0 ? path.resolve(process.argv[i + 1]) : undefined; };
const from = argOf("--data"), kept = argOf("--keep");
if (!from || !fs.existsSync(path.join(from, "desk", "watch.prop.asset"))) throw new Error("Pass --data <the folder wear-check.mjs --keep made>.");
if (kept && fs.existsSync(kept)) throw new Error(`${kept} is there already: name a folder that isn't.`);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-worn-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
for (const d of ["desk", "dolls"]) if (fs.existsSync(path.join(from, d))) fs.cpSync(path.join(from, d), path.join(data, d), { recursive: true });
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");

let failed = 0, passed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  ok ? passed++ : failed++;
};
const proj = kept ?? path.join(data, "Night Market");
for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(proj, "source", d), { recursive: true });
const project = core.projectFolders(proj);
const bridge = await core.startBridge(), { call } = bridge;
const inArchive = (p) => path.join(project.archive, ...p.split("\\"));
const json = async (p) => JSON.parse((await call("cr2w.fileToJson", { file: inArchive(p) })).json).Data.RootChunk;
const s = (v) => String(v?.$value ?? v);
const item = (n) => path.join(data, "desk", `${n}.prop.asset`);
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(proj, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/"));
const boxOf = async (glb) => {
  const min = [9, 9, 9], max = [-9, -9, -9];
  let weights = "", io = new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS);
  const root = (await io.read(glb)).getRoot();
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const a = p.getAttribute("POSITION"), e = [];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], e[k]); max[k] = Math.max(max[k], e[k]); } }
    const j = p.getAttribute("JOINTS_0"), w = p.getAttribute("WEIGHTS_0"), names = root.listSkins()[0]?.listJoints().map((n) => n.getName()) ?? [], je = [], we = [];
    if (j && w) { j.getElement(0, je); w.getElement(0, we); weights = je.map((n, i) => [names[n], we[i]]).filter((x) => x[1] > 0.001).map(([n, v]) => `${n} ${v.toFixed(2)}`).sort().join(", "); }
  }
  return { min, max, weights };
};
const middle = (b) => b.min.map((v, i) => (v + b.max[i]) / 2);
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

try {
  // ---- a look of its own, and the item's words ----
  const catalog = await core.gameDecals(call), decal = (catalog.find((d) => d.kind === "picture") ?? catalog[0]).mi;
  const watchParts = core.readPrepared(path.join(item("watch"), "source", "raw", "watch")).parts ?? [];
  await core.placeDecal({ item: item("watch"), part: (watchParts.find((p) => /face|case|dial/i.test(p.name)) ?? watchParts[0]).name, decal, side: "front", width: 0.02, look: "tagged", call, version: "check" });
  core.setWornItem(item("watch"), { title: "Dex's Spare", description: "It runs eleven minutes late." });

  // ---- into the project ----
  const added = {};
  for (const n of ["watch", "pouch", "night_shades"]) {
    const t = Date.now();
    added[n] = await core.addToProject({ item: item(n), project, call, name: n });
    console.log(`     ${n}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
    for (const x of added[n].worn?.notes ?? []) console.log(`     note: ${x}`);
    check(`${n}: an item V equips, and the prop too`, !!added[n].worn && fs.existsSync(inArchive(added[n].entity)));
  }
  const mod = added.watch.mesh.split("\\")[0], yaml = fs.readFileSync(path.join(proj, "source", "resources", "r6", "tweaks", mod, "edgefab_items.yaml"), "utf8");
  const xlFile = files(path.join(proj, "source", "resources")).filter((f) => f.endsWith(".xl")), xl = fs.readFileSync(path.join(proj, xlFile[0]), "utf8");
  const factory = await json(`${mod}\\edgefab\\items.csv`), texts = (await json(`${mod}\\edgefab\\items.en-us.json`)).root.Data.entries;
  check("one ArchiveXL file, naming the factory and the texts", xlFile.length === 1 && xl.includes(`${mod}\\edgefab\\items.csv`) && xl.includes(`${mod}\\edgefab\\items.en-us.json`), xlFile.join(", "));
  const rows = factory.data.map((r) => r.map(s)), rows2 = factory.compiledData.map((r) => r.map(s));
  check("the factory has a row each, its cooked copy the same", rows.length === 3 && JSON.stringify(rows) === JSON.stringify(rows2), rows.map((r) => r[0]).join(", "));

  const expected = { watch: { slot: "WristLeft", bones: 2 }, pouch: { slot: "Waist" }, night_shades: { slot: "Glasses", bones: 1 } };
  // V wears several at once, so no two parts may share an id, nor have the one of the game's glasses they are made from.
  const partIds = new Map();
  const mine = (owner, list) => list.filter((c) => c.id && c.id !== "0").forEach((c) => partIds.set(String(c.id), (partIds.get(String(c.id)) ?? new Set()).add(owner)));
  for (const [n, r] of Object.entries(added)) {
    const w = r.worn, raw = path.join(item(n), "source", "raw", n), wear = core.readWear(raw), prop = await json(r.mesh), spot = core.WearSpots.find((x) => x.id === wear.spot);
    for (const body of ["female", "male"]) {
      const m = await json(w.meshes[body]), names = m.boneNames.map(s), code = body === "female" ? "pwa" : "pma";
      check(`${n}, ${body}: on the bones its spot names`, names.join() === Object.keys(spot.joints).join() && m.boneRigMatrices.length === names.length && m.renderResourceBlob.Data.header.bonePositions.length === names.length, names.join(", "));
      const out = path.join(data, "back", `${n}_${code}`);
      const done = await call("project.export", { file: inArchive(w.meshes[body]), archiveDir: project.archive, rawDir: out, options: null });
      const back = await boxOf(path.resolve(out, done.written.find((f) => f.endsWith(".glb")))), made = await boxOf(path.join(project.raw, ...w.meshes[body].replace(/mesh$/, "glb").split("\\")));
      const off = Math.max(gap(back.min, made.min), gap(back.max, made.max));
      check(`${n}, ${body}: read back where it was put, each point weighted as its spot says`, off < 0.0005 && back.weights.split(", ").length === names.length, `${(off * 1000).toFixed(3)} mm off; ${back.weights}`);
      // The box of a turned thing isn't the turned box, so: near its place, by less than half its own size.
      const size = gap(back.min, back.max);
      check(`${n}, ${body}: at its place on the doll`, gap(middle(back), wear.bodies[body].at) < size / 2, `${(gap(middle(back), wear.bodies[body].at) * 100).toFixed(1)} cm from it, ${(size * 100).toFixed(1)} cm across`);
      const look = (a) => s(a.Data.name), worn = m.appearances.map(look), own = prop.appearances.map(look);
      check(`${n}, ${body}: the prop's own looks and materials`, worn.join() === own.join() && JSON.stringify(m.materialEntries.map((e) => s(e.name))) === JSON.stringify(prop.materialEntries.map((e) => s(e.name))) && m.appearances.every((a, i) => a.Data.chunkMaterials.length === m.renderResourceBlob.Data.header.renderChunkInfos.length && a.Data.chunkMaterials.map(s).join() === prop.appearances[i].Data.chunkMaterials.map(s).join()), worn.join(", "));
      check(`${n}, ${body}: levels of detail further and further off`, m.renderResourceBlob.Data.header.renderLODs.every((d, i, a) => !i || d > a[i - 1]), m.renderResourceBlob.Data.header.renderLODs.join(", "));
    }
    const ent = await json(w.ent), app = await json(w.app), atlas = await json(w.atlas);
    const templates = new Map(ent.appearances.map((a) => [s(a.name), a])), defs = new Map(app.appearances.map((a) => [s(a.Data.name), a.Data]));
    for (const [name, d] of defs) mine(name, [...(d.components ?? []), ...(d.compiledData?.Data?.Chunks ?? [])]);
    for (const it of w.items) {
      const block = yaml.split(/^(?=Items\.)/m).find((b) => b.startsWith(`${it.record}:`)) ?? "", field = (k) => new RegExp(`^ +${k.replace("$", "\\$")}: (.*)$`, "m").exec(block)?.[1];
      const all = ["Female", "Male"].flatMap((g) => ["TPP", "FPP"].map((c) => templates.get(`${field("appearanceName")}&${g}&${c}`)));
      check(`${it.record}: record, factory, .ent and .app lead to both bodies, seen and through V's eyes`, rows.some((x) => x[0] === field("entityName") && x[1] === w.ent) && all.every((t) => t && s(t.appearanceResource.DepotPath) === w.app && defs.has(s(t.appearanceName))), field("entityName"));
      const shows = all.map((t) => (defs.get(s(t.appearanceName)).components ?? []).map((c) => `${path.win32.basename(s(c.mesh.DepotPath))} ${s(c.meshAppearance)}`).join());
      const hidden = n === "night_shades";
      check(`${it.record}: the right mesh and look each time${hidden ? ", nothing in first person" : ""}`, [["pwa", 0], ["pwa", 1], ["pma", 2], ["pma", 3]].every(([c, i]) => (hidden && i % 2 ? shows[i] === "" : shows[i] === `${n}_${c}.mesh ${it.look}`)), shows.join(" | "));
      // The game draws the parts a definition names (FW3's first run: without one, nothing showed on V).
      const partOf = all.map((t) => { const d = defs.get(s(t.appearanceName)), o = d.partsOverrides[0]; return d.partsValues.map((p) => `${path.win32.basename(s(p.resource.DepotPath))} ${o && s(o.partResource.DepotPath) === s(p.resource.DepotPath) ? s(o.componentsOverrides[0].meshAppearance) : "?"}`).join(); });
      check(`${it.record}: built from the part that holds its mesh, in its look`, partOf.every((p, i) => p === shows[i].replace(".mesh ", ".ent ")), partOf.join(" | "));
      for (const [body, mesh] of Object.entries(w.meshes)) {
        const e = await json(mesh.replace(/mesh$/, "ent"));
        mine(mesh, [...e.components, ...e.compiledData.Data.Chunks]);
        const named = s(defs.get(s(all[body === "female" ? 0 : 2].appearanceName)).partsOverrides[0].componentsOverrides[0].componentName);
        const skins = [e.components, e.compiledData.Data.Chunks].map((l) => l.filter((c) => c.$type === "entSkinnedMeshComponent").map((c) => `${s(c.name)} ${s(c.mesh.DepotPath)}`).join());
        // V's arms are drawn over the world in first person: what is on them has to be in their layer, as the game's sleeves.
        const layer = { watch: "renderPlane" }[n] ?? "None", layers = [...e.components, ...e.compiledData.Data.Chunks, ...[...defs.values()].flatMap((d) => d.components ?? [])].filter((c) => c.$type === "entSkinnedMeshComponent").map((c) => s(c.renderingPlaneAnimationParam));
        check(`${it.record}, ${body}: in the layer of what it is worn on`, layers.length > 2 && layers.every((l) => l === layer), [...new Set(layers)].join());
        check(`${it.record}, ${body}: the part, cooked copy too`, skins.every((k) => k === `${named} ${mesh}`) && e.resolvedDependencies.map((d) => s(d.DepotPath)).join() === mesh, skins[1]);
      }
      const ids = [...defs.values()].flatMap((d) => (d.compiledData?.Data?.Chunks ?? []).filter((c) => c.$type === "entSkinnedMeshComponent").map((c) => c.id));
      check(`${it.record}: its parts carried to the cooked copy, held to V's skeleton`, ids.length > 0 && new Set(ids).size === ids.length && [...defs.values()].every((d) => (d.components ?? []).every((c) => c.parentTransform && c.skinning)), `${ids.length} parts`);
      check(`${it.record}: Equipment-EX's slot added after the game's own`, /!append OutfitSlots\.(\w+)/.exec(block)?.[1] === expected[n].slot && field("$base") === "Items.GenericFaceClothing", expected[n].slot);
      check(`${it.record}: in the game's headgear group only on the head, so changing glasses doesn't hide it`, field("useHeadgearGarmentAggregator") === (n === "night_shades" ? undefined : "false"));
      const text = texts.find((t) => `LocKey#${t.secondaryKey}` === field("displayName"));
      check(`${it.record}: its name in the texts`, text?.femaleVariant === it.title, text?.femaleVariant);
      const part = atlas.slots.Elements[0].parts.find((p) => s(p.partName) === field("atlasPartName"));
      const wide = part && (part.clippingRectInUVCoords.Right - part.clippingRectInUVCoords.Left) * 256 * (w.items.length > 1 ? 2 : 1);
      check(`${it.record}: its icon, no larger than the game's own (160)`, field("atlasResourcePath") === w.atlas && Math.round(wide) === 160, part ? `${part.clippingRectInUVCoords.Left} to ${part.clippingRectInUVCoords.Right}` : "none");
    }
  }
  check("every part has an id of its own, none the game's glasses'", partIds.size >= 12 && !["2188128165242163200", "2034565680883912704"].some((x) => partIds.has(x)) && [...partIds.values()].every((o) => o.size === 1), `${partIds.size} ids`);
  {
    const { PNG } = require("pngjs"), png = PNG.sync.read(fs.readFileSync(path.join(project.raw, ...added.watch.worn.atlas.replace(/inkatlas$/, "png").split("\\"))));
    const at = (x, y) => png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 4);
    let clear = 0, differ = 0;
    for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) { if (!at(x, y)[3]) clear++; if (at(x, y).some((v, i) => Math.abs(v - at(x + 256, y)[i]) > 24)) differ++; }
    check("the icons: the watch on nothing, the look's with its decal", clear > 2000 && clear < 23000 && differ > 100, `${clear} clear, ${differ} differ of 25600`);
  }
  check("the watch's look is an item of its own", added.watch.worn.items.length === 2, added.watch.worn.items.map((i) => `${i.record} "${i.title}"`).join(", "));
  const reds = path.join(proj, "source", "resources", "r6", "scripts", mod, "edgefab_items.reds"), script = () => (fs.existsSync(reds) ? fs.readFileSync(reds, "utf8") : "");
  const gives = () => [...script().matchAll(/GiveOnce\(player, t"([^"]+)"/g)].map((m) => m[1]).sort().join();
  check("the script gives V every one of them", gives() === Object.values(added).flatMap((a) => a.worn.items.map((i) => i.record)).sort().join(), gives());
  check("its description", texts.some((t) => t.femaleVariant === "It runs eleven minutes late."));
  const shown = core.projectProps(project);
  check("the Project view knows what V can wear, and lists no mesh of it as another's", shown.filter((p) => p.worn).length === 3 && core.projectMeshes(project, shown).length === 0);

  // ---- again ----
  const before = files(proj).sort();
  const again = await core.addToProject({ item: item("watch"), project, call, name: "watch" });
  check("added again: the same files, none twice, none left", JSON.stringify(files(proj).sort()) === JSON.stringify(before) && again.replaced && again.worn.items.length === 2, `${before.length} files`);
  core.setWornItem(item("watch"), { slot: core.findSlot("left hand") });
  check("another slot, by words", core.wornSlots(core.readWear(path.join(item("watch"), "source", "raw", "watch"))).extra === "HandLeft");
  let no = "";
  try { core.findSlot("tail"); } catch (e) { no = e.message; }
  check("a slot there isn't: the ones there are", /no slot called tail/.test(no) && /Left wrist/.test(no));
  core.setWornItem(item("watch"), { slot: "" });
  const hand = await core.addToProject({ item: item("pouch"), project, call, name: "pouch", giveWorn: false });
  check("given some other way: left out of the script, still an item", hand.worn.give === false && !/pouch/.test(gives()) && /watch/.test(gives()));
  const kept2 = await core.addToProject({ item: item("pouch"), project, call, name: "pouch" });
  check("and so the next time, until asked", kept2.worn.give === false && !/pouch/.test(gives()));
  const plain = await core.addToProject({ item: item("pouch"), project, call, name: "crate", worn: false });
  check("worn: false adds the prop alone", !plain.worn && !files(proj).some((f) => /crate\/worn/.test(f)));

  // ---- an assistant ----
  {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js"), { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
    const client = new Client({ name: "worn-check", version: "1" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.resolve(import.meta.dirname, "../../../packages/edgefab-mcp/dist/server.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
    const ask = async (name, args) => JSON.parse((await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 })).content[0].text);
    try {
      const said = await ask("fab_wear", { action: "item", prop: "night_shades", title: "Kerenzi Shades", slot: "eyes" });
      check("fab_wear 'item': its name and slot", said.inTheGame?.title === "Kerenzi Shades" && /Eyes/.test(said.inTheGame.equipmentExSlot), JSON.stringify(said.inTheGame));
      const r = await ask("fab_add", { prop: "night_shades", project: proj, name: "night_shades" });
      check("fab_add: the item in the answer, and how V gets it", r.worn?.items[0].title === "Kerenzi Shades" && r.worn.slots.extra === "Eyes" && /AddToInventory\("Items\.\w+_night_shades"/.test(r.next), r.next?.slice(-170));
    } finally {
      await client.close();
    }
  }

  // ---- packed ----
  const out = path.join(data, "packed");
  fs.mkdirSync(out);
  const packed = await call("project.pack", { dir: project.archive, outDir: out, modName: mod });
  check("it packs", fs.readdirSync(out).some((f) => f.endsWith(".archive")), JSON.stringify(packed).slice(0, 120));

  // ---- off V ----
  core.takeOff(item("pouch"));
  const off = await core.addToProject({ item: item("pouch"), project, call, name: "pouch" });
  const y2 = fs.readFileSync(path.join(proj, "source", "resources", "r6", "tweaks", mod, "edgefab_items.yaml"), "utf8");
  check("off V and added again: the prop stays, its item gone from every file", !off.worn && fs.existsSync(inArchive(off.mesh)) && !/pouch/.test(y2) && /watch/.test(y2) && !files(proj).some((f) => /pouch\/worn\/./.test(f)) && !(await json(`${mod}\\edgefab\\items.csv`)).data.some((r) => /pouch/.test(s(r[0]))));
  if (!kept) {
    for (const n of ["watch", "night_shades"]) {
      core.takeOff(item(n));
      await core.addToProject({ item: item(n), project, call, name: n });
    }
    const folders = fs.readdirSync(path.join(proj, "source"), { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(e.parentPath ?? e.path, e.name));
    check("nor an empty folder", !folders.some((d) => /[\\/](worn|edgefab)$|tweaks[\\/]./.test(d)), folders.filter((d) => !fs.readdirSync(d).length).map((d) => path.relative(proj, d)).join(", "));
    check("the last one off: nothing of it left", !files(proj).some((f) => /\/worn\/|edgefab_items|\/edgefab\/items/.test(f)) && !fs.existsSync(path.dirname(reds)), files(proj).filter((f) => /\/worn\/|edgefab_items|\/edgefab\/items/.test(f)).join(", "));
  }
} finally {
  bridge.client?.dispose?.();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
