// Add Motion on a Desk prop (docs/testing.md, "MOb: Add Motion"): a windmill of three parts made on a scratch Desk; what
// EDGEfab proposes for each part's shape (the rotor turns about its hub, which isn't the middle of its box); motions set,
// replaced, put together, taken off, and carried by Set Size and Rename; then Add to Project: the prop stays one mesh, the
// still parts and each moving one shown by chunk masks over every level of detail, a decal moving with its part, the box
// round what stands still, every piece in its own place at rest. Needs REDbridge and the game's files, not the game running,
// and REDcode's checkout beside this one, built (its own check of what setModelMotions takes, for the 3D view).
// Usage (after npm run build, here and in packages/edgefab-mcp): node scripts/propmotion-check.mjs [--project <folder>]  (with it, the in-game test's three
// props stay in that project, packed in its tests folder; without it, a scratch project that is thrown away)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-propmotion-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol;
const refused = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };

// ---- the model: glTF, Y up, its front toward +Z as Blender's -----------------------------------------------------------
const boxFaces = ([w, h, d], [x, y, z], turn = 0) => {
  const s = Math.sin(turn), k = Math.cos(turn);
  // Built round the origin, moved, then turned about Z (a blade about the hub at the origin).
  const c = (a, b, e) => { const p = [x + (a * w) / 2, y + (b * h) / 2, z + (e * d) / 2]; return [p[0] * k - p[1] * s, p[0] * s + p[1] * k, p[2]]; };
  return [[c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)], [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)], [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)], [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)], [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)]];
};
const shift = (faces, [x, y, z]) => faces.map((f) => f.map((p) => [p[0] + x, p[1] + y, p[2] + z]));
async function model(name, parts) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
  for (const [part, faces, color] of parts) {
    const p = [], uv = [], idx = [], across = Math.ceil(Math.sqrt(faces.length));
    faces.forEach((f, n) => {
      const at = p.length / 3, u = (n % across) / across, v = Math.floor(n / across) / across, s = 0.9 / across;
      f.forEach((q, i) => { p.push(...q); uv.push(u + [0, s, s, 0][i], v + [s, s, 0, 0][i]); });
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
    const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx)))
      .setMaterial(doc.createMaterial(part).setBaseColorFactor([...color, 1]).setRoughnessFactor(0.5).setMetallicFactor(0.1));
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(prim)));
  }
  const file = path.join(data, `${name}.glb`);
  await new NodeIO().write(file, doc);
  return (await core.makeModel({ from: "file", file }, { version: "check" })).folder;
}
const third = (2 * Math.PI) / 3;
const tower = boxFaces([0.3, 2.4, 0.3], [0, 1.2, 0]);
// Three blades of 1 m from the hub at 2.2 m, one straight up: the middle of their box is 25 cm above the hub.
const rotor = shift([0, 1, 2].flatMap((i) => boxFaces([0.18, 1, 0.05], [0, 0.5, 0], i * third)), [0, 2.2, 0.2]);
const sign = boxFaces([0.6, 0.5, 0.04], [0, 1.0, 0.25]);
const windmillParts = [["tower", tower, [0.55, 0.56, 0.6]], ["rotor", rotor, [0.8, 0.12, 0.08]], ["sign", sign, [0.1, 0.6, 0.2]]];

const V = { version: "check" };
const rawOf = (item) => { const n = path.basename(item, ".prop.asset"); return path.join(item, "source", "raw", n); };
const given = process.argv.indexOf("--project");
const dir = given > 0 ? path.resolve(process.argv[given + 1]) : path.join(data, "EDGEfab_PropMotion");
for (const d of ["source/archive", "source/raw", "tests"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
const Mod = "edgefab_propmotion";
if (!fs.readdirSync(dir).some((f) => f.endsWith(".cpmodproj"))) fs.writeFileSync(path.join(dir, `${Mod}.cpmodproj`), `<?xml version="1.0" encoding="utf-8"?>\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <Name>${Mod}</Name>\n  <ModName>${Mod}</ModName>\n  <Version>1.0.0</Version>\n</CP77Mod>\n`);
const project = core.projectFolders(dir);
const file = (game) => path.join(project.archive, ...game.split("\\"));

const bridge = await core.startBridge();
try {
  // ---- what is proposed -----------------------------------------------------------------------------------------------
  let mill = await model("windmill", windmillParts);
  let d = await core.describeMotions(mill);
  const part = (n) => d.parts.find((p) => p.part === n);
  check("the whole prop and its three parts can move", d.parts.length === 3 && !!part("rotor") && !!part("sign") && !d.partsCant, d.parts.map((p) => p.part).join(", "));
  check("a rotor turns upright about its hub, the whole prop level about its middle", part("rotor").proposed.spin.axis === "Y" && part("rotor").proposed.spin.pivot === "hub" && d.whole.proposed.spin.axis === "Z" && d.whole.proposed.spin.pivot === "middle", JSON.stringify(part("rotor").proposed.spin));
  check("a sign swings from its top in its own plane", part("sign").proposed.swing.axis === "Y" && part("sign").proposed.swing.pivot === "top");

  // ---- set, replaced, together, refused, off ------------------------------------------------------------------------------
  const a = await core.addMotion({ item: mill, part: "rotor", motion: { kind: "spin" }, ...V });
  check("one word is enough", a.words === "rotor spins upright, like a fan seen from the front, once every 8 s", a.words);
  await core.addMotion({ item: mill, part: "rotor", motion: { kind: "spin", speed: 90 }, ...V });
  await core.addMotion({ item: mill, part: "sign", motion: { kind: "swing", amount: 20 }, ...V });
  check("the same kind again replaces it", core.readMotions(rawOf(mill)).parts[part("rotor").material].length === 1 && core.motionsWords(rawOf(mill)).join("; ").includes("once every 4 s"), core.motionsWords(rawOf(mill)).join("; "));
  const both = await core.addMotion({ item: mill, motion: { kind: "spin" }, ...V }).then(() => core.addMotion({ item: mill, motion: { kind: "bob" }, ...V }));
  check("another kind goes with it, the moving first", both.motions.map((m) => m.kind).join() === "bob,spin");
  check("taken off, one kind and then all", core.removeMotion({ item: mill, kind: "spin", ...V }).removed === 1 && core.removeMotion({ item: mill, ...V }).removed === 1 && !core.readMotions(rawOf(mill)).whole.length);
  check("what can't be is refused in plain words", /isn't a place to turn about/.test(await refused(() => core.addMotion({ item: mill, part: "sign", motion: { kind: "swing", pivot: "corner" }, ...V }))) && /No part called/.test(await refused(() => core.addMotion({ item: mill, part: "door", motion: { kind: "spin" }, ...V }))) && /more than 0/.test(await refused(() => core.addMotion({ item: mill, motion: { kind: "spin", speed: 0 }, ...V }))));

  // ---- Set Size and Rename carry it -----------------------------------------------------------------------------------------
  await core.addMotion({ item: mill, part: "sign", motion: { kind: "swing", pivot: [0, 0.25, 1.4] }, ...V });
  const was = core.readPrepared(rawOf(mill)).size.height;
  await core.setSize(mill, was * 2, V);
  const twice = (await core.describeMotions(mill)).parts.find((p) => p.part === "sign").motions[0].pivot;
  check("a point in metres grows with the prop", near(twice[1], 0.5) && near(twice[2], 2.8), JSON.stringify(twice));
  await core.setSize(mill, was, V);
  mill = (await core.renameItem(mill, "Old Windmill", V)).folder;
  check("a renamed prop keeps its motions", core.motionsWords(rawOf(mill)).length === 2 && Object.keys(core.readMotions(rawOf(mill)).parts).every((m) => m.startsWith("old_windmill_")), core.motionsWords(rawOf(mill)).join("; "));
  await core.addMotion({ item: mill, part: "sign", motion: { kind: "swing", amount: 20 }, ...V });

  // ---- a decal on the sign, in a look ---------------------------------------------------------------------------------------
  const kept = path.join(process.env.LOCALAPPDATA ?? "", "EDGEfab", "decals.json"); // the list, read once on this PC
  if (fs.existsSync(kept)) fs.copyFileSync(kept, path.join(data, "decals.json"));
  const list = await core.gameDecals(bridge.call);
  await core.placeDecal({ item: mill, part: "sign", decal: (list.find((x) => x.kind === "picture") ?? list[0]).mi, width: 0.3, look: "tagged", call: bridge.call, ...V });

  // ---- in REDcode's 3D view (MOc) --------------------------------------------------------------------------------------------
  // The game's axes and points in the view's file: every point EDGEfab names must be the same spot of the model there.
  const { checkModelMotions, motionMatrix } = require("../../../../REDcode/extensions/redcode/dist/modelMotions.js");
  const seen = await core.viewMotions(mill);
  const M = (n) => `old_windmill_${n}`;
  check("REDcode takes the motions as they are", JSON.stringify(checkModelMotions(seen)) === JSON.stringify(seen), JSON.stringify(seen));
  const [turn] = seen.parts[M("rotor")], [swing] = seen.parts[M("sign")];
  check("the rotor turns about front to back in the file (Z), at its hub", turn.kind === "spin" && turn.axis.map(Math.abs).join() === "0,0,1" && turn.speed === 90 && near(turn.pivot[0], 0) && near(turn.pivot[1], 2.2, 0.01), JSON.stringify(turn));
  const viewDoc = await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).read(core.readPrepared(rawOf(mill)).view);
  const spots = (n) => viewDoc.getRoot().listNodes().filter((x) => x.getMesh() && /LOD_1$/.test(x.getMesh().getName())).flatMap((x) => { const w = x.getWorldMatrix(); return x.getMesh().listPrimitives().filter((p) => p.getMaterial().getName() === M(n)).flatMap((p) => { const a = p.getAttribute("POSITION"); return Array.from({ length: a.getCount() }, (_, i) => { const [x1, y1, z1] = a.getElement(i, []); return [0, 1, 2].map((r) => w[r] * x1 + w[4 + r] * y1 + w[8 + r] * z1 + w[12 + r]); }); }); });
  const middle = (list) => [0, 1, 2].map((k) => (Math.min(...list.map((p) => p[k])) + Math.max(...list.map((p) => p[k]))) / 2);
  const signAt = spots("sign");
  check("the sign's hinge is the top edge of the sign as the view has it", near(swing.pivot[1], Math.max(...signAt.map((p) => p[1]))) && near(swing.pivot[0], middle(signAt)[0]) && near(swing.pivot[2], middle(signAt)[2]) && swing.amount === 20, JSON.stringify(swing.pivot));
  // Turned a third, the rotor's blades must fall on each other: only right about the true hub and axis.
  const blades = spots("rotor"), m3 = motionMatrix(turn, 1 / 3);
  const turned = blades.map((p) => [0, 1, 2].map((r) => m3[r] * p[0] + m3[4 + r] * p[1] + m3[8 + r] * p[2] + m3[12 + r]));
  const off = Math.max(...turned.map((t) => Math.min(...blades.map((p) => Math.hypot(...p.map((v, k) => v - t[k]))))));
  check("a third of a turn puts each blade where the next one was", off < 0.005, `${(off * 1000).toFixed(1)} mm`);
  const tagged = (await core.viewMotions(mill, { look: "tagged" })).parts;
  const patchOf = Object.keys(tagged).filter((k) => /_tagged_decal_/.test(k));
  const lookView = await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).read(path.join(rawOf(mill), "weathering", "tagged", "view.glb"));
  check("in the look's view the decal swings with the sign", patchOf.length === 1 && JSON.stringify(tagged[patchOf[0]]) === JSON.stringify(tagged[M("sign")]) && lookView.getRoot().listMaterials().some((m) => m.getName() === patchOf[0]) && !Object.keys(seen.parts).some((k) => /decal/.test(k)), patchOf.join());
  const file0 = fs.readFileSync(path.join(rawOf(mill), "motion.json"), "utf8");
  const picked = await core.viewMotions(mill, { draft: { material: M("rotor"), motion: { kind: "bob", axis: "Z", speed: 0.5, amount: 0.1, reverse: true } } });
  const rest = await core.viewMotions(mill, { draft: { material: M("rotor") } });
  check("a motion being picked shows with the ones it has, and nothing is saved", picked.parts[M("rotor")].map((m) => m.kind).join() === "bob,spin" && picked.parts[M("rotor")][0].axis.join() === "0,1,0" && picked.parts[M("rotor")][0].reverse && !picked.parts[M("rotor")][0].pivot && !rest.parts[M("rotor")] && !!rest.parts[M("sign")] && fs.readFileSync(path.join(rawOf(mill), "motion.json"), "utf8") === file0);
  const pj = path.join(rawOf(mill), "prepared.json"), pjWas = fs.readFileSync(pj, "utf8"), many = JSON.parse(pjWas);
  many.submeshes = Array.from({ length: 65 }, () => many.submeshes[0]);
  fs.writeFileSync(pj, JSON.stringify(many));
  const over = await core.viewMotions(mill), overWhole = await core.viewMotions(mill, { draft: { motion: { kind: "spin", axis: "Z", speed: 45, reverse: true } } });
  fs.writeFileSync(pj, pjWas);
  check("over 64 pieces the parts stand still, as in the game, and the whole still turns", over === null && !overWhole.parts && overWhole.whole[0].axis.join() === "0,1,0" && overWhole.whole[0].reverse === true && near(overWhole.whole[0].pivot[0], 0));

  // ---- into a project ---------------------------------------------------------------------------------------------------------
  const readJson = async (f) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: f })).json).Data.RootChunk;
  const val = (v) => (v && typeof v === "object" && "$value" in v ? v.$value : v);
  const entity = async (game) => {
    const root = await readJson(file(game));
    const all = new Map();
    const walk = (o) => { if (o && typeof o === "object") { if (o.HandleId !== undefined) all.set(o.HandleId, o.Data); for (const k in o) walk(o[k]); } };
    walk(root);
    const at = (h) => (h?.HandleRefId !== undefined ? all.get(h.HandleRefId) : h?.Data);
    const list = root.components.map((c) => ({ type: c.$type, name: val(c.name), to: val(at(c.parentTransform)?.bindName), at: ["x", "y", "z"].map((k) => (c.localTransform?.Position?.[k]?.Bits ?? 0) / 131072), mask: c.chunkMask === undefined ? undefined : BigInt(c.chunkMask), mesh: val(c.mesh?.DepotPath), look: val(c.meshAppearance), items: c.animations?.[0].timeline.items.map((i) => at(i.impl)) }));
    // Where a component stands at rest: its own place and every carrier's.
    const rest = (c) => { const p = [...c.at]; for (let n = c.to; n; ) { const up = list.find((x) => x.name === n); up.at.forEach((v, i) => (p[i] += v)); n = up.to; } return p; };
    return { list, rest };
  };
  const added = await core.addToProject({ item: mill, project, mod: Mod, call: bridge.call });
  const mesh = await readJson(file(added.mesh));
  const chunks = mesh.appearances[0].Data.chunkMaterials.map(val);
  const lods = mesh.renderResourceBlob.Data.header.renderChunkInfos.map((c) => c.lodMask);
  const e = await entity(added.entity);
  const meshes = e.list.filter((c) => c.mesh);
  const wearing = (c) => chunks.filter((_, i) => (c.mask >> BigInt(i)) & 1n);
  const [still, r, s] = ["old_windmill", "old_windmill_moving_1", "old_windmill_moving_2"].map((n) => e.list.find((c) => c.name === n));
  check("one mesh, shown by three components", meshes.length === 3 && meshes.every((c) => c.mesh === added.mesh), `${chunks.length} submeshes over levels ${[...new Set(lods)].join(", ")}`);
  check("each moving part shows its own submeshes, at every level of detail", wearing(r).every((m) => /_rotor$/.test(m)) && wearing(r).length === new Set(lods).size && wearing(s).filter((m) => /_sign$/.test(m)).length === new Set(lods).size, `rotor ${wearing(r).length}, sign ${wearing(s).join(", ")}`);
  const full = (1n << BigInt(chunks.length)) - 1n;
  check("no submesh is shown twice or left out", !(still.mask & r.mask) && !(still.mask & s.mask) && !(r.mask & s.mask) && ((still.mask | r.mask | s.mask) & full) === full);
  check("the decal is on the sign's component", !wearing(still).some((m) => /^off$|decal/.test(m)) && wearing(s).some((m) => m === "off"));
  check("a still root first, the still part solid beside it", e.list[0].type === "entPlaceholderComponent" && !e.list[0].to && still.type === "entPhysicalMeshComponent" && !still.to && r.type === "entMeshComponent" && s.type === "entMeshComponent");
  check("every piece stands in its own place at rest", meshes.every((c) => e.rest(c).every((v) => near(v, 0, 1e-3))), meshes.map((c) => e.rest(c).map((v) => v.toFixed(3)).join(" ")).join("; "));
  const hub = e.rest(e.list.find((c) => c.name === "old_windmill_moving_1_motion"));
  check("the rotor turns about its hub, 2.2 m up", near(hub[0], 0) && near(hub[2], 2.2, 0.01), hub.map((v) => v.toFixed(3)).join(", "));
  const hinge = e.rest(e.list.find((c) => c.name === "old_windmill_moving_2_motion"));
  check("the sign swings from its top edge, 1.25 m up", near(hinge[2], 1.25, 0.01), hinge.map((v) => v.toFixed(3)).join(", "));
  const body = mesh.parameters.find((p) => p?.Data?.$type === "meshMeshParamPhysics").Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data;
  check("the solid box is the tower's, not the blades'", near(body.halfExtents.X, 0.15, 0.01) && near(body.halfExtents.Z, 1.2, 0.01), `${(body.halfExtents.X * 2).toFixed(2)} m wide, ${(body.halfExtents.Z * 2).toFixed(2)} m tall`);
  const look = added.looks[0], l = await entity(look.entity);
  check("its look moves the same way", l.list.length === e.list.length && l.list.filter((c) => c.mesh).every((c, i) => c.look === look.appearance && c.mask === meshes[i].mask));
  const record = JSON.parse(fs.readFileSync(added.record, "utf8"));
  check("what moves is in the record and the answer", record.motion.length === 2 && added.motion.length === 2 && added.notes.some((n) => /isn't solid/.test(n)), added.motion.join("; "));

  check("the answer says what isn't solid, for the message", added.solid === true && added.motionNotes.join(" ") === "What moves isn't solid: V walks through it. The rest is.", added.motionNotes.join(" "));

  // ---- the whole prop moving, and a part of it by itself as well ------------------------------------------------------------------
  const cubes = await model("idol", [["base", boxFaces([0.6, 0.2, 0.6], [0, 0.1, 0]), [0.2, 0.2, 0.25]], ["head", boxFaces([0.35, 0.5, 0.2], [0.05, 0.45, 0]), [0.05, 0.3, 0.8]]]);
  await core.addMotion({ item: cubes, motion: { kind: "bob", amount: 0.15 }, ...V });
  await core.addMotion({ item: cubes, part: "head", motion: { kind: "spin", speed: 60 }, ...V });
  const idol = await core.addToProject({ item: cubes, project, mod: Mod, call: bridge.call });
  const i = await entity(idol.entity);
  const by = (n) => i.list.find((c) => c.name === n);
  check("the whole floats and carries its turning head", by("idol_moving_1").to === "idol_moving_1_motion" && by("idol_moving_1_motion").to === "idol_motion" && by("idol").to === "idol_motion" && by("idol_motion").to === "entPlaceholderComponent");
  check("each still in its own place at rest", i.list.filter((c) => c.mesh).every((c) => i.rest(c).every((v) => near(v, 0, 1e-3))));
  check("a prop that moves whole isn't solid, and says so", i.list.every((c) => !/Physical|Collider/.test(c.type)) && idol.notes.some((n) => /isn't solid/.test(n)) && idol.notes.some((n) => /dips 15 cm/.test(n)));

  check("a prop that moves whole is answered as not solid", idol.solid === false && idol.motionNotes.length === 2, idol.motionNotes.join(" "));

  // ---- the box collision, and motion taken off ---------------------------------------------------------------------------------------
  const crate = await model("ventbox", [["case", boxFaces([0.8, 0.8, 0.4], [0, 0.4, 0]), [0.4, 0.42, 0.45]], ["fan", shift([0, 1, 2, 3].flatMap((n) => boxFaces([0.12, 0.34, 0.03], [0, 0.17, 0], (n * Math.PI) / 2)), [0, 0.4, 0.23]), [0.7, 0.72, 0.75]]]);
  await core.addMotion({ item: crate, part: "fan", motion: { kind: "spin", speed: 180, reverse: true }, ...V });
  const vent = await core.addToProject({ item: crate, project, mod: Mod, call: bridge.call, collision: "box" });
  const v = await entity(vent.entity);
  check("the box collision stays with a turning fan", v.list.some((c) => c.type === "entColliderComponent") && v.list.find((c) => c.name === "ventbox_moving_1")?.to === "ventbox_moving_1_motion" && v.list.find((c) => c.name === "ventbox_moving_1_motion").items[0].reverseDirection === 1);

  if (given > 0) {
    await bridge.call("project.pack", { dir: project.archive, outDir: path.join(dir, "tests"), modName: Mod });
    fs.mkdirSync(path.join(dir, "models"), { recursive: true });
    fs.copyFileSync(path.join(data, "windmill.glb"), path.join(dir, "models", "windmill.glb")); // for the VS Code steps
    console.log(`\nPacked in ${path.join(dir, "tests", `${Mod}.archive`)}\n${[added, idol, vent].map((x) => `${x.entity}: ${x.motion.join("; ")}`).join("\n")}\n${look.entity}`);
  } else {
    // ---- fab_motion, through the MCP server ----
    const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/edgefab-mcp");
    const mcp = createRequire(path.join(pkg, "package.json"));
    const { Client } = mcp("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } = mcp("@modelcontextprotocol/sdk/client/stdio.js");
    const client = new Client({ name: "propmotion-check", version: "1" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
    const ask = async (name, a) => { const r = await client.callTool({ name, arguments: a }); return { bad: r.isError, text: r.content[0].text, json: r.isError ? undefined : JSON.parse(r.content[0].text) }; };
    try {
      const said = (await ask("fab_motion", { prop: "ventbox" })).json;
      const fan = said.parts.find((x) => x.part === "fan");
      check("fab_motion describe: each part, what it does and what is proposed", said.parts.length === 2 && fan.motions.length === 1 && fan.words[0].startsWith("spins upright") && fan.proposed.length === 4, fan.words[0]);
      const set = await ask("fab_motion", { action: "set", prop: "ventbox", part: "case", kind: "slide", amount: 0.3 });
      const desk = await ask("fab_desk", {});
      check("fab_motion set, seen in fab_desk", !set.bad && set.json.set.amount === 0.3 && /"moves"/.test(desk.text) && desk.text.includes(set.json.words), set.json?.words ?? set.text);
      const none = await ask("fab_motion", { action: "set", prop: "ventbox" });
      const gone = await ask("fab_motion", { action: "remove", prop: "ventbox", part: "case" });
      check("fab_motion remove, and a set with no kind is refused", none.bad && /Pass kind/.test(none.text) && gone.json.removed === 1);
    } finally {
      await client.close();
    }
    // The fan's part gone from the model (renamed in Blender, say): nothing moves, and that is said.
    const kept = path.join(rawOf(crate), "motion.json"), was = fs.readFileSync(kept, "utf8");
    fs.writeFileSync(kept, was.replaceAll("ventbox_fan", "ventbox_gone"));
    const lost = await core.addToProject({ item: crate, project, mod: Mod, call: bridge.call });
    check("a motion on a part that is gone is said, also when nothing else moves", !lost.motion.length && lost.solid && lost.motionNotes.some((n) => /no such part now/.test(n)) && lost.notes.some((n) => /no such part now/.test(n)), lost.motionNotes.join(" "));
    fs.writeFileSync(kept, was);

    // The Library carries it, and its Add to Project says so as the Desk's does.
    const root = path.join(data, "library"), other = path.join(data, "other");
    for (const d of [root, path.join(other, "source", "archive"), path.join(other, "source", "raw")]) fs.mkdirSync(d, { recursive: true });
    fs.copyFileSync(path.join(dir, `${Mod}.cpmodproj`), path.join(other, "other.cpmodproj"));
    const stored = await core.addToLibrary({ item: crate, root, modder: "checker", call: bridge.call, tool: "EDGEfab check" });
    const copied = core.addFromLibrary(core.readAsset(root, stored.folder), core.projectFolders(other), root);
    check("from the Library: what moves is in the answer", copied.motion.length === 1 && /^fan spins/.test(copied.motion[0]) && copied.motionNotes.length === 1, copied.motion.join("; "));

    core.removeMotion({ item: crate, part: "fan", ...V });
    const plain = await entity((await core.addToProject({ item: crate, project, mod: Mod, call: bridge.call })).entity);
    check("with no motion it is the plain prop again", !core.hasMotion(rawOf(crate)) && plain.list.length === 1 && plain.list[0].type === "entPhysicalMeshComponent");
  }
} finally {
  bridge.client?.dispose?.();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
