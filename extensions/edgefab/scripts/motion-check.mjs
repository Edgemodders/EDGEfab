// Simple motion (docs/testing.md, "Simple motion"): makes simple shapes that spin, swing, bob and slide by themselves,
// with no skeleton and no clip, as the game's own fans and holograms do; writes each as an .ent in a test project,
// packs it, and reads every file back. Needs REDbridge and the game's files, not the game running. The in-game half
// spawns the entities it names.
// Usage: node scripts/motion-check.mjs [--project <folder>]  (without it, a scratch project that is thrown away)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-motion-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = (f) => { try { f(); return ""; } catch (e) { return e.message; } };

// ---- the words ------------------------------------------------------------------------------------------------------
check("a motion in plain words", core.motionWords({ kind: "spin", axis: "Y", speed: 45 }) === "spins upright, like a fan seen from the front, once every 8 s" && core.motionWords({ kind: "bob", speed: 0.25 }) === "bobs up and down, 15 cm each way, every 4 s");
check("what the game can't play is refused", /more than 0/.test(refused(() => core.readMotion({ kind: "spin", speed: 0 }))) && /use spin/.test(refused(() => core.readMotion({ kind: "swing", speed: 1, amount: 200 }))) && /isn't a motion/.test(refused(() => core.readMotion({ kind: "pulse", speed: 1 }))));

// ---- the shapes: flat faces, one plain color each, some of them lit ----------------------------------------------------
const solids = {
  box: ([w, h, d], [x, y, z] = [0, 0, 0]) => {
    const c = (a, b, e) => [x + (a * w) / 2, y + (b * h) / 2, z + (e * d) / 2];
    return [[c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)], [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)], [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)], [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)], [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)]];
  },
  gem: (r, h) => [0, 1, 2, 3].flatMap((i) => {
    const p = (k) => [r * Math.cos((k * Math.PI) / 2), h / 2, r * Math.sin((k * Math.PI) / 2)];
    return [[p(i + 1), p(i), [0, h, 0]], [p(i), p(i + 1), [0, 0, 0]]];
  }),
};
async function shape(name, faces, color, glow) {
  const doc = new Document(), buf = doc.createBuffer(), p = [], n = [], uv = [], idx = [];
  for (const f of faces) {
    const at = p.length / 3, a = f[0].map((v, i) => f[1][i] - v), b = f[0].map((v, i) => f[2][i] - v);
    const x = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...x);
    f.forEach((v, i) => { p.push(...v); n.push(...x.map((c) => c / l)); uv.push([0, 1, 1, 0][i], [0, 0, 1, 1][i]); });
    for (let i = 2; i < f.length; i++) idx.push(at, at + i - 1, at + i);
  }
  const acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
  const mat = doc.createMaterial(name).setBaseColorFactor([...color, 1]).setRoughnessFactor(0.45).setMetallicFactor(0.1);
  if (glow) mat.setEmissiveFactor(glow);
  const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat);
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  const file = path.join(data, `${name}.glb`);
  await new NodeIO().write(file, doc);
  return (await core.makeModel({ from: "file", file }, { version: "check" })).folder;
}

const given = process.argv.indexOf("--project");
const dir = given > 0 ? path.resolve(process.argv[given + 1]) : path.join(data, "EDGEfab_Motion");
const Mod = "edgefab_motion";
for (const d of ["source/archive", "source/raw", "tests"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
const project = core.projectFolders(dir);
const file = (game) => path.join(project.archive, ...game.split("\\"));

const bridge = await core.startBridge();
try {
  const read = async (f) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: f })).json).Data.RootChunk;
  const add = async (name, faces, color, glow) => {
    const item = await shape(name, faces, color, glow);
    const a = await core.addToProject({ item, project, mod: Mod, call: bridge.call, collision: "none" });
    return { mesh: a.mesh, box: core.boxOf(await read(file(a.mesh))) };
  };
  const tower = await add("tower", solids.box([0.25, 2.4, 0.25]), [0.55, 0.56, 0.6]);
  const blades = await add("blades", [...solids.box([2, 0.22, 0.06]), ...solids.box([0.22, 2, 0.06])], [0.8, 0.12, 0.08]);
  const cube = await add("cube", solids.box([0.8, 0.8, 0.8]), [0.05, 0.3, 0.8]);
  const gem = await add("gem", solids.gem(0.4, 1.1), [0.02, 0.4, 0.45], [0.05, 0.9, 1]);
  const block = await add("block", solids.box([0.6, 0.6, 0.6]), [0.9, 0.65, 0.05]);
  const sign = await add("sign", solids.box([0.7, 0.9, 0.06]), [0.1, 0.6, 0.2]);

  // Every shape's origin is at its foot: the pivot is where it turns, in its own axes.
  const middle = (m) => m.box.center;
  const top = (m) => [m.box.center[0], m.box.center[1], m.box.center[2] + m.box.half[2]];
  const props = {
    windmill: [{ mesh: tower.mesh, name: "tower" }, { mesh: blades.mesh, name: "blades", at: [0, 0.2, 2.2], pivot: middle(blades), motions: [{ kind: "spin", axis: "Y", speed: 45 }] }],
    spin: [{ mesh: cube.mesh, name: "cube", at: [0, 0, 1], pivot: middle(cube), motions: [{ kind: "spin", speed: 60 }] }],
    bob: [{ mesh: gem.mesh, name: "gem", at: [0, 0, 1.2], pivot: middle(gem), motions: [{ kind: "bob", speed: 0.25, amount: 0.3 }] }],
    float: [{ mesh: gem.mesh, name: "gem", at: [0, 0, 1.2], pivot: middle(gem), motions: [{ kind: "bob", speed: 0.25, amount: 0.2 }, { kind: "spin", speed: 90 }] }],
    slide: [{ mesh: block.mesh, name: "block", at: [0, 0, 1], pivot: middle(block), motions: [{ kind: "slide", speed: 0.25, amount: 0.6 }] }],
    swing: [{ mesh: sign.mesh, name: "sign", at: [0, 0, 2], pivot: top(sign), motions: [{ kind: "swing", speed: 0.4, amount: 30 }] }],
  };
  const entities = {};
  for (const [name, pieces] of Object.entries(props)) {
    entities[name] = `${Mod}\\motion\\${name}.ent`;
    fs.mkdirSync(path.dirname(file(entities[name])), { recursive: true });
    await bridge.call("cr2w.fromJson", { outFile: file(entities[name]), json: JSON.stringify(core.movingEntityJson(pieces)) });
  }

  // ---- read back, as the game will -----------------------------------------------------------------------------------
  const handles = (o, all = new Map()) => { if (o && typeof o === "object") { if (o.HandleId !== undefined) all.set(o.HandleId, o.Data); for (const k in o) handles(o[k], all); } return all; };
  const back = {};
  for (const [name, game] of Object.entries(entities)) {
    const root = await read(file(game)), all = handles(root), at = (h) => (h?.HandleRefId !== undefined ? all.get(h.HandleRefId) : h?.Data);
    back[name] = root.components.map((c) => ({ type: c.$type, name: c.name.$value, to: at(c.parentTransform)?.bindName.$value, z: c.localTransform.Position.z.Bits / 131072, still: ["x", "y", "z"].every((k) => c.localTransform.Position[k].Bits === 0), anim: c.animations?.[0], items: c.animations?.[0].timeline.items.map((i) => ({ ...i, impl: at(i.impl) })), at }));
  }
  const find = (p, n) => back[p].find((c) => c.name === n);
  // The game puts an entity's first component where the entity is and drops its own place (seen in the game, 2026-12-28).
  const Root = "entPlaceholderComponent";
  const heights = { windmill: ["blades_motion", 2.2], spin: ["cube_motion", 1], bob: ["gem_motion", 1.2], float: ["gem_motion_1", 1.2], slide: ["block_motion", 1], swing: ["sign_motion", 2] };
  const low = Object.entries(heights).filter(([p, [n, z]]) => {
    const [first, ...rest] = back[p];
    return first.type !== Root || first.name !== Root || first.to || !first.still || rest.some((c) => !c.to) || find(p, n).to !== Root || Math.abs(find(p, n).z - z) > 1e-3;
  });
  check("each stands on a still root with no place of its own, and keeps its height", !low.length, low.map(([p]) => p).join(", "));
  const own = Object.values(back).flat().filter((c) => c.anim);
  check("every motion starts by itself and loops", own.length === 7 && own.every((c) => c.type === "gameTransformAnimatorComponent" && c.anim.autoStart === 1 && c.anim.looping === 1), `${own.length} motions`);
  const w = find("windmill", "blades_motion");
  check("the blades turn about their hub, the tower stands still", w.items[0].impl.axis === "Y" && w.items[0].duration === 8 && Math.abs(w.z - 2.2) < 1e-3 && find("windmill", "blades").to === "blades_motion" && Math.abs(find("windmill", "blades").z + 1) < 0.02 && find("windmill", "tower").to === Root);
  check("a floating thing turns while it bobs", find("float", "gem").to === "gem_motion_2" && find("float", "gem_motion_2").to === "gem_motion_1" && find("float", "gem_motion_1").to === Root);
  const s = find("swing", "sign_motion").items;
  check("a swing goes there and back", s.length === 2 && s[0].impl.startAngle === -30 && s[1].impl.startAngle === 30 && s[1].impl.reverseDirection === 1 && Math.abs(s[0].impl.numberOfFullRotations - 1 / 6) < 1e-5);
  const b = find("bob", "gem_motion"), ends = b.items.map((i) => [b.at(i.impl.startPositionEvaluator).offset.Z, b.at(i.impl.targetPositionEvaluator).offset.Z]);
  check("a bob goes down to up and back, eased at the ends", JSON.stringify(ends.map((e) => e.map((v) => Number(v.toFixed(3))))) === "[[-0.3,0.3],[0.3,-0.3]]" && b.at(b.items[0].impl.movement).function.transitionType === "EET_Sine");

  const packed = await bridge.call("project.pack", { dir: project.archive, outDir: path.join(dir, "tests"), modName: Mod });
  const archive = path.join(dir, "tests", `${Mod}.archive`);
  check("packed", fs.existsSync(archive), fs.existsSync(archive) ? `${archive}, ${(fs.statSync(archive).size / 1024).toFixed(0)} KB` : JSON.stringify(packed).slice(0, 300));
  // The game's own turning things, for the same shape of file.
  const chip = JSON.parse((await bridge.call("cr2w.toJson", { path: "base\\gameplay\\devices\\holograms\\casino_chip_a.ent" })).json).Data.RootChunk;
  const fields = (o) => Object.keys(o).sort().join();
  const theirs = chip.components.find((c) => c.$type === "gameTransformAnimatorComponent"), ours = (await read(file(entities.spin))).components.find((c) => c.$type === "gameTransformAnimatorComponent");
  check("written with the same fields as the game's spinning casino chip", fields(theirs) === fields(ours) && fields(theirs.animations[0]) === fields(ours.animations[0]));
  console.log(`\n${Object.entries(entities).map(([n, e]) => `${n.padEnd(9)} ${e}\n          ${props[n].flatMap((p) => (p.motions ?? []).map((m) => `${p.name} ${core.motionWords(m)}`)).join("; ")}`).join("\n")}`);
} finally {
  bridge.dispose?.();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
