// FVa3, a car look into a project (docs/testing.md, "FVa3: A car look into a project"): opens the Type-66 Jen Rowley
// onto a scratch Desk, makes a look of the modder's own (blue by words, dust over the paint, a decal on the front left
// door, the roof's flag sticker off) and adds it to a scratch project, then reads every file back through REDbridge:
// the look's own .app (one look, its parts as the modder's look shows them, compiledData rebuilt, the decal bound to
// its door), the paint's .mlsetup, the weathered .mlmask (every layer, one size), the patch meshes (new appearance,
// new materials on the look's setup and mask), the decal's mesh in its door's space, the .ent patch, the .xl, the
// TweakXL YAML and the texts. A second look joins the first; adding again replaces; taking out leaves nothing.
// fab_vehicle_look's project actions through the MCP server. The game's files are only read.
// Usage (after npm run build): node scripts/carproject-check.mjs [--keep] [--verbose] [--no-mcp]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-carproject-check-"));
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
const v = (x) => (x && typeof x === "object" && "$value" in x ? x.$value : x);
const fmt = (p) => p.map((x) => x.toFixed(3)).join(", ");

// A scratch project, shaped as REDcode's.
const projectDir = path.join(data, "projects", "carcheck");
const project = { dir: projectDir, name: "carcheck", archive: path.join(projectDir, "source", "archive"), raw: path.join(projectDir, "source", "raw") };
fs.mkdirSync(project.archive, { recursive: true });
fs.mkdirSync(project.raw, { recursive: true });
const inArchive = (gp) => path.join(project.archive, ...gp.split("\\"));
const exists = (gp) => fs.existsSync(inArchive(gp));

const bridge = await core.startBridge();
const call = bridge.call;
const readBack = async (file) => JSON.parse((await call("cr2w.fileToJson", { file })).json).Data.RootChunk;

/** A patch's middle (glTF axes, the car's space). */
async function middle(file) {
  const prim = (await new NodeIO().read(file)).getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = prim.getAttribute("POSITION");
  const s = [0, 0, 0], e = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, e);
    for (let c = 0; c < 3; c++) s[c] += e[c] / pos.getCount();
  }
  return s;
}
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qrot = (q, p) => qmul(qmul(q, [...p, 0]), [-q[0], -q[1], -q[2], q[3]]).slice(0, 3);

try {
  let t0 = Date.now();
  const opened = await core.openVehicle({ record: "Vehicle.v_sport2_quadra_type66_player", call, version: "check", log });
  const folder = opened.folder;
  const raw = core.vehicleRaw(folder);
  console.log(`     opened in ${secs(t0)} s`);

  check("a game look refused", /game's looks/.test(await threw(() => core.addCarLook({ folder, look: "jen_rowley", project, call }))));

  core.newLook({ folder, from: "jen_rowley", title: "Night Rider" });
  await core.paintLook({ folder, look: "night rider", words: { color: "dark blue" }, call, log });
  const w = await core.weatherCar({ folder, look: "night rider", kinds: ["dust"], call, log });
  const decals = await core.gameDecals(call);
  const militech = decals.find((d) => d.kind === "picture" && /militech/i.test(d.title)) ?? decals.find((d) => d.kind === "picture");
  const door = await core.decalCar({ folder, look: "night rider", part: "front left door", decal: militech.mi, side: "left", at: [0.5, 0.5], width: 0.4, call, log });
  const flag = core.readVehicleItem(folder).looks.find((l) => l.appLook === "night_rider").parts.find((p) => p.component === "flag_roof_sticker_01");
  if (flag) await core.changeLook(folder, "night rider", { what: "part", part: flag.name, on: false }, call);
  check("the look made: blue, dust, a decal, the flag off", w.layers?.length === 1 && !!door.decal && !!flag);

  t0 = Date.now();
  const r = await core.addCarLook({ folder, look: "night rider", project, call, log });
  console.log(`     added in ${secs(t0)} s: ${r.files.length} files, shared ${r.shared.join(", ")}`);
  for (const n of r.notes) console.log(`     note: ${n}`);
  const tag = "carcheck_night_rider";
  check("its names", r.appearance === "quadra_type66__basic_night_rider" && r.record === "Vehicle.v_sport2_quadra_type66_player_carcheck_night_rider" && r.title === 'Type-66 "Night Rider"', `${r.appearance}, ${r.record}, ${r.title}`);

  // The look's own .app.
  const app = await readBack(inArchive(r.app));
  const look = app.appearances.map((a) => a.Data);
  const comps = look[0]?.components ?? [];
  const byName = (n) => comps.find((c) => v(c.name) === n);
  const chunks = look[0]?.compiledData?.Data?.Chunks ?? [];
  const chunk = (n) => chunks.find((c) => v(c.name) === n);
  check("the .app: one look, named night_rider", look.length === 1 && v(look[0].name) === "night_rider", look.map((l) => v(l.name)).join(", "));
  check("the body shows the patch's appearance, in its components and compiledData", v(byName("body_01")?.meshAppearance) === `${tag}__special_01` && v(chunk("body_01")?.meshAppearance) === `${tag}__special_01`, `${v(byName("body_01")?.meshAppearance)} / ${v(chunk("body_01")?.meshAppearance)}`);
  const doorComp = byName("door_fl_a");
  check("the doors show their patch's appearance", /^carcheck_night_rider__/.test(v(doorComp?.meshAppearance) ?? ""), v(doorComp?.meshAppearance));
  // By its chunk mask: the game switches a disabled component back on as the car spawns (FVa4's first run).
  check("the flag sticker off, by its chunk mask", String(byName("flag_roof_sticker_01")?.chunkMask) === "0" && String(chunk("flag_roof_sticker_01")?.chunkMask) === "0", `${byName("flag_roof_sticker_01")?.chunkMask} / ${chunk("flag_roof_sticker_01")?.chunkMask}`);
  const decalComp = byName(`${tag}_decal_1`);
  // The binding: inline, or a handle defined elsewhere in the file (WolvenKit shares identical handles).
  const handles = new Map();
  const walkH = (x) => { if (Array.isArray(x)) x.forEach(walkH); else if (x && typeof x === "object") { if (x.HandleId != null && x.Data) handles.set(String(x.HandleId), x.Data); Object.values(x).forEach(walkH); } };
  walkH(app);
  const pt = decalComp?.parentTransform;
  const bind = pt?.Data ?? handles.get(String(pt?.HandleRefId));
  if (args.includes("--verbose")) console.log("     | decal parentTransform", JSON.stringify(pt));
  check("the decal: a component on its own mesh, bound to the front left door", !!decalComp && v(bind?.bindName) === "door_fl_a" && v(decalComp.mesh?.DepotPath) === r.decals[0] && !!chunk(`${tag}_decal_1`), `${v(bind?.bindName)} ${v(decalComp?.mesh?.DepotPath)}`);
  check("components: the game look's and the decal", comps.length === 93 && chunks.length === 93, `${comps.length} / ${chunks.length}`);

  // The paint and the weathered mask set.
  const setupGp = `carcheck\\vehicles\\v_sport2_quadra_type66_basic_01\\night_rider\\special_ext_01.mlsetup`;
  check("the paint's .mlsetup", exists(setupGp) && (await readBack(inArchive(setupGp))).$type === "Multilayer_Setup");
  const maskGp = `carcheck\\vehicles\\v_sport2_quadra_type66_basic_01\\night_rider\\type66_ext01.mlmask`;
  check("the weathered .mlmask", exists(maskGp), maskGp);
  if (exists(maskGp)) {
    const out = path.join(data, "maskback");
    const done = await call("project.export", { file: inArchive(maskGp), archiveDir: project.archive, rawDir: out, options: null });
    const pngs = (done.written ?? []).filter((f) => /\.png$/i.test(f));
    const sizes = new Set(pngs.map((f) => { const b = fs.readFileSync(path.join(out, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; }));
    const wrote = fs.readFileSync(path.join(project.raw, ...maskGp.replace(/\.mlmask$/, ".masklist").split("\\")), "utf8").split(/\r?\n/).filter(Boolean).length;
    check("every layer back, at one size", pngs.length === wrote && wrote >= 20 && sizes.size === 1, `${pngs.length} layers back of ${wrote} written, ${[...sizes].join(" ")}`);
    // The dust layer back as it was baked (the game's red channel), within a few levels.
    const { PNG } = require("pngjs");
    const k = w.layers[0].layer;
    const back = PNG.sync.read(fs.readFileSync(path.join(out, pngs.find((f) => new RegExp(`_${k}\\.png$`).test(f)))));
    const baked = PNG.sync.read(fs.readFileSync(path.join(raw, w.layers[0].file)));
    // The .mlmask's own compression moves single pixels (FMd measured 13 to 19/255): the mean must stay small.
    let worst = 0, lit = 0, sum = 0;
    if (back.width === baked.width) for (let i = 0; i < back.data.length; i += 4) { const d = Math.abs(back.data[i] - baked.data[i]); worst = Math.max(worst, d); sum += d; if (baked.data[i] > 128) lit++; }
    const mean = sum / (back.width * back.height);
    check(`layer ${k} back as baked`, back.width === baked.width && mean < 1.5 && worst <= 40 && lit > 0, `${back.width} vs ${baked.width}, mean ${mean.toFixed(2)}/255, worst ${worst}/255, ${lit} lit pixels`);
  }

  // The patch meshes.
  const body = r.patches.find((p) => /ext01_body_01\.mesh$/.test(p.target));
  check("a patch for the body and for the doors", !!body && r.patches.some((p) => /door/.test(p.target)), r.patches.map((p) => path.win32.basename(p.patch)).join(", "));
  if (body) {
    const m = await readBack(inArchive(body.patch));
    const apps = m.appearances.map((a) => v(a.Data.name));
    const entries = m.materialEntries.map((e) => v(e.name));
    const mat = m.localMaterialBuffer.materials[m.materialEntries.find((e) => v(e.name) === `${tag}__special_ext_01`)?.index ?? -1];
    const setup = v(mat?.values.find((kv) => kv.MultilayerSetup)?.MultilayerSetup.DepotPath);
    const mask = v(mat?.values.find((kv) => kv.MultilayerMask)?.MultilayerMask.DepotPath);
    check("the body's patch: one appearance on new materials", apps.length === 1 && apps[0] === `${tag}__special_01` && entries.every((e) => e.startsWith(`${tag}__`)), `${apps} | ${entries}`);
    check("its paint on the look's setup and mask", setup === setupGp && mask === maskGp, `${setup} | ${mask}`);
    const chunkMats = m.appearances[0].Data.chunkMaterials.map(v);
    check("its other submeshes keep the game's materials", chunkMats.includes("glass_lightcovers") && chunkMats.includes(`${tag}__special_ext_01`), chunkMats.slice(0, 4).join(","));
    check("no shape in the patch", m.renderResourceBlob === null || m.renderResourceBlob === undefined);
  }

  // The decal's mesh, in its door's space.
  if (r.decals[0]) {
    const dm = await readBack(inArchive(r.decals[0]));
    const inst = dm.localMaterialBuffer?.materials?.[0] ?? dm.preloadLocalMaterialInstances?.[0]?.Data;
    check("the decal's mesh on the decal's .mi", v(inst?.baseMaterial?.DepotPath) === militech.mi, v(inst?.baseMaterial?.DepotPath));
    const part = core.readVehicleItem(folder).looks.find((l) => l.appLook === "night_rider").parts.find((p) => p.component === "door_fl_a");
    const mid = await middle(path.join(raw, door.decal.patch));
    const game = [mid[0], -mid[2], mid[1]];
    const rel = [game[0] - part.at.p[0], game[1] - part.at.p[1], game[2] - part.at.p[2]];
    const want = qrot([-part.at.q[0], -part.at.q[1], -part.at.q[2], part.at.q[3]], rel);
    const b = dm.boundingBox;
    const got = [(b.Min.X + b.Max.X) / 2, (b.Min.Y + b.Max.Y) / 2, (b.Min.Z + b.Max.Z) / 2];
    const off = Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2]);
    check("in the door's space, where the patch was (within 5 cm)", off < 0.05, `box centre ${fmt(got)}, wanted ${fmt(want)}`);
  }

  // The .ent patch, the .xl, the YAML, the texts.
  const ent = await readBack(inArchive(r.entity));
  check("the .ent patch: the look's entry, nothing else", ent.appearances.length === 1 && v(ent.appearances[0].name) === r.appearance && v(ent.appearances[0].appearanceResource.DepotPath) === r.app && (ent.components ?? []).length === 0);
  const xlPath = path.join(projectDir, "source", "resources", "carcheck.edgefab.archive.xl");
  const xl = fs.existsSync(xlPath) ? fs.readFileSync(xlPath, "utf8") : "";
  check("the .xl: each patch into its game file, the texts", r.patches.every((p) => xl.includes(`    ${p.patch}:\n      - ${p.target}\n`)) && xl.includes(`    ${r.entity}:\n      - base\\vehicles\\sport\\v_sport2_quadra_type66__basic_01.ent\n`) && /en-us: carcheck\\edgefab\\onscreens\.en-us\.json/.test(xl), xl.split("\n").length + " lines");
  const yamlPath = path.join(projectDir, "source", "resources", "r6", "tweaks", "carcheck", "edgefab_cars.yaml");
  const yaml = fs.existsSync(yamlPath) ? fs.readFileSync(yamlPath, "utf8") : "";
  check("the YAML: the record copied, the look, its name, on the list", yaml.includes(`${r.record}:\n  $base: Vehicle.v_sport2_quadra_type66_player\n  appearanceName: ${r.appearance}\n  displayName: LocKey#EDGEfab-carcheck-v_sport2_quadra_type66_basic_01-night_rider-name\n`) && yaml.includes(`  - !append-once ${r.record}`), yaml.replace(/\n/g, " | "));
  // The script that makes the car V's (compiled by carunlock-check.mjs).
  const redsPath = path.join(projectDir, "source", "resources", "r6", "scripts", "carcheck", "edgefab_cars.reds");
  const reds = () => (fs.existsSync(redsPath) ? fs.readFileSync(redsPath, "utf8") : "");
  check("the unlock script names the car", r.unlock && reds().includes(`this.GiveOnce("${r.record}");`) && reds().includes("class EDGEfabCars_carcheck "));
  const texts = await readBack(inArchive("carcheck\\edgefab\\onscreens.en-us.json"));
  const entry = texts.root?.Data?.entries?.[0];
  check("the texts: the look's name", entry?.secondaryKey === "EDGEfab-carcheck-v_sport2_quadra_type66_basic_01-night_rider-name" && entry.femaleVariant === r.title, JSON.stringify(entry));

  // A second look joins the first; the first again replaces itself.
  core.newLook({ folder, from: "urban_01", title: "Plain Copy" });
  const r2 = await core.addCarLook({ folder, look: "plain copy", project, call, log });
  const ent2 = await readBack(inArchive(r.entity));
  const yaml2 = fs.readFileSync(yamlPath, "utf8");
  check("a second look: no patches, both in the .ent patch and the YAML", r2.patches.length === 0 && ent2.appearances.length === 2 && (yaml2.match(/\$base:/g) ?? []).length === 2, `${r2.patches.length} patches, ${ent2.appearances.length} entries`);
  check("the .ent patch named once in the .xl", (fs.readFileSync(xlPath, "utf8").match(new RegExp(r.entity.replace(/\\/g, "\\\\"), "g")) ?? []).length === 1);
  const again = await core.addCarLook({ folder, look: "night rider", project, call, log });
  check("adding again replaces, the same files", again.replaced && [...again.files].sort().join("|") === [...r.files].sort().join("|"), `${again.files.length} vs ${r.files.length}`);

  // Without the script: that car leaves it, the other stays, and adding again without saying keeps the choice.
  const quiet = await core.addCarLook({ folder, look: "plain copy", project, call, unlock: false, log });
  check("added without the unlock: its car isn't in the script, the other is", !quiet.unlock && !reds().includes(quiet.record) && reds().includes(r.record));
  const kept = await core.addCarLook({ folder, look: "plain copy", project, call, log });
  check("added again without saying: still without", !kept.unlock && !reds().includes(kept.record));

  // Taken out: nothing left.
  const out2 = await core.removeCarLook(project, folder, "plain copy", call);
  check("one taken out: the other stays", out2.removed.length > 0 && (await readBack(inArchive(r.entity))).appearances.length === 1);
  await core.removeCarLook(project, folder, "night rider", call);
  const left = [];
  const walk = (d) => {
    const es = fs.readdirSync(d, { withFileTypes: true });
    if (!es.length && d !== project.archive && d !== project.raw) left.push(`${path.relative(projectDir, d)}\\`);
    for (const e of es) e.isDirectory() ? walk(path.join(d, e.name)) : left.push(path.relative(projectDir, path.join(d, e.name)));
  };
  walk(projectDir);
  check("both out: no file or folder left", left.length === 0, left.slice(0, 6).join(", "));

  // ---- through the MCP server --------------------------------------------------------------------------------------
  if (!args.includes("--no-mcp")) {
    const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const server = path.resolve(here, "../../../packages/edgefab-mcp/dist/server.cjs");
    const client = new Client({ name: "carproject-check", version: "1" });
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
      const add = await tool({ action: "project", look: "Night Rider", project: projectDir });
      check("fab_vehicle_look project", add.record === r.record && exists(add.app ?? "-"), add.error ?? JSON.stringify(add).slice(0, 200));
      const rm = await tool({ action: "unproject", look: "Night Rider", project: projectDir });
      check("fab_vehicle_look unproject", rm.removed?.length > 0 && !exists(r.app), rm.error ?? JSON.stringify(rm).slice(0, 200));
    } catch (e) {
      check("through the MCP server", false, e.message);
    } finally {
      await client.close().catch(() => undefined);
    }
  }
  if (args.includes("--keep")) console.log(`     kept: ${data}`);
} finally {
  bridge.client.stop?.();
  if (!args.includes("--keep")) fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
