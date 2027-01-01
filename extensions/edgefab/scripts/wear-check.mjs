// Fit on Body (docs/testing.md, "FW1: Fit on Body"): V's two dolls made from the game's files, and five props made on a
// scratch Desk (a watch, a pouch, glasses, a hat and a ring) put where they belong on both: round the wrist and the
// finger at a size that clears the skin, against the hip, before the eyes, over the head; moved, turned, sized, mirrored,
// carried to the other body, kept by Rename, taken off. Needs REDbridge and the game's files, not the game running.
// Last, the same through the MCP server's fab_wear, pictures and all.
// Usage (after npm run build here and in packages/edgefab-mcp): node scripts/wear-check.mjs [--pictures <folder>] [--dolls <folder>] [--keep <folder>]
//   --pictures keeps a picture of each, --dolls takes the dolls from a folder of EDGEfab's (data\dolls), made already,
//   --keep makes the scratch Desk in a folder that isn't there yet and leaves it, for a test window's EDGEFAB_DATA.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const argOf = (n) => { const i = process.argv.indexOf(n); return i > 0 ? path.resolve(process.argv[i + 1]) : undefined; };
const kept = argOf("--keep");
if (kept && fs.existsSync(kept)) throw new Error(`${kept} is there already: name a folder that isn't.`);
const data = kept ? (fs.mkdirSync(kept, { recursive: true }), kept) : fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-wear-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const pictures = argOf("--pictures"), dolls = argOf("--dolls");

let failed = 0, passed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  ok ? passed++ : failed++;
};
const near = (a, b, tol = 0.002) => Math.abs(a - b) <= tol;
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const refused = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };

// ---- the props: glTF, metres, Y up, the front toward +Z as Blender's ---------------------------------------------------
const box = ([w, h, d], [x, y, z]) => {
  const c = (a, b, e) => [x + (a * w) / 2, y + (b * h) / 2, z + (e * d) / 2];
  return [[c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)], [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)], [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)], [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)], [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)]];
};
/** A band with its hole along X: `inside` and `outside` its radii, `wide` along X. */
const band = (inside, outside, wide, steps = 36) => {
  const at = (r, i, x) => { const a = (i / steps) * 2 * Math.PI; return [x, r * Math.sin(a), r * Math.cos(a)]; };
  const out = [], h = wide / 2;
  for (let i = 0; i < steps; i++) out.push(
    [at(outside, i, -h), at(outside, i, h), at(outside, i + 1, h), at(outside, i + 1, -h)], [at(inside, i, h), at(inside, i, -h), at(inside, i + 1, -h), at(inside, i + 1, h)],
    [at(inside, i, -h), at(outside, i, -h), at(outside, i + 1, -h), at(inside, i + 1, -h)], [at(outside, i, h), at(inside, i, h), at(inside, i + 1, h), at(outside, i + 1, h)]);
  return out;
};
/** A hat: a shell open underneath, 1 cm thick, with a brim. */
const hat = (r, h) => {
  const out = [], n = 28, p = (q, i, y) => { const a = (i / n) * 2 * Math.PI; return [q * 0.85 * Math.cos(a), y, q * Math.sin(a)]; };
  for (let i = 0; i < n; i++) out.push(
    [p(r, i, 0), p(r, i + 1, 0), p(r, i + 1, h), p(r, i, h)], [p(r - 0.01, i + 1, 0), p(r - 0.01, i, 0), p(r - 0.01, i, h - 0.01), p(r - 0.01, i + 1, h - 0.01)],
    [p(0, i, h), p(r, i, h), p(r, i + 1, h), p(0, i, h)], [p(0, i, h - 0.01), p(r, i + 1, h - 0.01), p(r, i, h - 0.01), p(0, i, h - 0.01)], [p(r, i, 0), p(r + 0.04, i, 0), p(r + 0.04, i + 1, 0), p(r, i + 1, 0)],
    [p(r, i, -0.003), p(r, i + 1, -0.003), p(r + 0.04, i + 1, -0.003), p(r + 0.04, i, -0.003)]);
  // Listed clockwise above; a face is seen from where its corners run the other way.
  return out.map((f) => [...f].reverse());
};
async function make(name, parts) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
  for (const [part, faces, color] of parts) {
    const p = [], uv = [], idx = [], side = Math.ceil(Math.sqrt(faces.length));
    faces.forEach((f, n) => {
      const at = p.length / 3, u = (n % side) / side, v = Math.floor(n / side) / side, s = 0.9 / side;
      f.forEach((q, i) => { p.push(...q); uv.push(u + [0, s, s, 0][i], v + [s, s, 0, 0][i]); });
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx)))
      .setMaterial(doc.createMaterial(part).setBaseColorFactor([...color, 1]).setRoughnessFactor(0.5).setMetallicFactor(0.1)))));
  }
  const file = path.join(data, `${name}.glb`);
  await new NodeIO().write(file, doc);
  return (await core.makeModel({ from: "file", file }, { version: "check" })).folder;
}

const picture = async (name, item, body) => {
  if (!pictures) return;
  fs.mkdirSync(pictures, { recursive: true });
  fs.writeFileSync(path.join(pictures, `${name}_${body}.png`), await core.drawWorn(item, body));
};
const rawOf = (item) => path.join(item, "source", "raw", path.basename(item, ".prop.asset"));
const at = (item, body) => core.readWear(rawOf(item)).bodies[body];
/** A way of the prop's own (its front is -Z on the Desk), turned as it is worn. */
const facing = ([x, y, z, w], [a, b, c]) => {
  const t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
  return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]];
};
const along = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const spot = (id) => core.WearSpots.find((s) => s.id === id);

try {
  const V = { version: "check" };
  const early = await make("pouch", [["bag", box([0.09, 0.12, 0.05], [0, 0.06, 0]), [0.35, 0.3, 0.2]], ["flap", box([0.07, 0.03, 0.01], [0, 0.1, 0.03]), [0.7, 0.6, 0.1]]]);
  check("without the dolls it says so", /dolls aren't made/.test(await refused(() => core.wearAt({ item: early, spot: "left hip" }))));
  if (dolls) fs.cpSync(dolls, path.join(data, "dolls"), { recursive: true });
  else {
    const bridge = await core.startBridge();
    try { for (const b of core.DollBodies) await core.makeDoll(bridge.call, b); } finally { bridge.client.stop(); }
  }
  const [f, m] = [await core.readDoll("female"), await core.readDoll("male")];
  const ys = (d) => { let lo = 9, hi = 0; for (let i = 1; i < d.skin.length; i += 3) [lo, hi] = [Math.min(lo, d.skin[i]), Math.max(hi, d.skin[i])]; return hi - lo; };
  check("two dolls of V's height, with the game's bones", ys(f) > 1.7 && ys(f) < 1.9 && ys(m) > 1.7 && ys(m) < 1.95 && f.bones.size > 60 && m.bones.size > 60, `${ys(f).toFixed(2)} m and ${ys(m).toFixed(2)} m, ${f.bones.size} bones`);
  const clips = (await new NodeIO().read(core.dollFile("female"))).getRoot().listAnimations().map((a) => a.getName());
  check("with the clips to try it in", clips.length === core.DollClips.length, clips.join(", "));
  check("nothing left of the making", fs.readdirSync(path.join(data, "dolls")).every((n) => n.endsWith(".glb")));

  // ---- a watch, too small for the wrist, its face at the front ---------------------------------------------------------
  const watch = await make("watch", [["strap", band(0.022, 0.025, 0.02), [0.05, 0.05, 0.06]], ["face", box([0.034, 0.034, 0.008], [0, 0, 0.027]), [0.8, 0.5, 0.1]]]);
  const put = await core.wearAt({ item: watch, spot: "a watch on the left wrist", ...V });
  check("a watch goes to the left wrist on both bodies", put.record.spot === "left wrist" && !!put.record.bodies.female && !!put.record.bodies.male, put.notes.join(" "));
  for (const [body, doll] of [["female", f], ["male", m]]) {
    const w = at(watch, body), fr = core.spotFrame(doll, spot("left wrist")), face = facing(w.turn, [0, 0, -1]), hole = facing(w.turn, [1, 0, 0]);
    check(`${body}: its face on the back of the wrist, the arm through its hole`, along(face, fr.out) > 0.99 && Math.abs(along(hole, fr.along)) > 0.99 && gap(w.at, fr.middle) < 0.03, `${(gap(w.at, fr.middle) * 100).toFixed(1)} cm from the wrist's middle`);
    check(`${body}: sized to the wrist`, w.size > 1.02 && w.size < 1.7, `${w.size} times`);
  }
  check("the male wrist takes a bigger one", at(watch, "male").size > at(watch, "female").size);
  const said = await core.describeWear(watch);
  check("said in numbers, and how it meets the skin", said.title === "Left wrist" && /skin/.test(said.bodies.female.skin) && !/^\d\d%/.test(said.bodies.female.skin), `${said.bodies.female.skin}; male ${said.bodies.male.skin}`);
  for (const b of core.DollBodies) await picture("watch", watch, b);

  // ---- a pouch on the hip ----------------------------------------------------------------------------------------------
  await core.wearAt({ item: early, spot: "right hip", ...V });
  const hip = at(early, "female");
  check("a pouch on the right hip, its back to V, upright", hip.at[0] > 0.1 && hip.at[0] < 0.3 && hip.size === 1 && along(facing(hip.turn, [0, 0, -1]), [1, 0, 0]) > 0.99 && along(facing(hip.turn, [0, 1, 0]), [0, 1, 0]) > 0.99, `${(hip.at[0] * 100).toFixed(1)} cm to V's right, ${(hip.at[1] * 100).toFixed(1)} up`);
  const meets = await core.describeWear(early);
  check("it touches the hip", /under the skin|touches|^0\.\d cm off/.test(meets.bodies.female.skin), meets.bodies.female.skin);
  for (const b of core.DollBodies) await picture("pouch", early, b);

  // ---- moved by words ----------------------------------------------------------------------------------------------------
  await core.changeWear({ item: early, body: "female", change: { up: 3, out: 1 } });
  let now = at(early, "female");
  check("up 3 cm and out 1", near(now.at[1], hip.at[1] + 0.03, 1e-4) && near(now.at[0], hip.at[0] + 0.01, 1e-3) && near(at(early, "male").at[1], at(early, "male").at[1]));
  await core.changeWear({ item: early, body: "female", change: { up: -3, out: -1, around: 40 } });
  now = at(early, "female");
  const turnedBy = (Math.acos(Math.min(1, along(facing(now.turn, [0, 0, -1]), facing(hip.turn, [0, 0, -1])))) * 180) / Math.PI;
  check("40° round the waist, turning with it", near(turnedBy, 40, 0.5) && gap(now.at, hip.at) > 0.05, `${turnedBy.toFixed(1)}°, ${(gap(now.at, hip.at) * 100).toFixed(1)} cm along the belt; ${(await core.describeWear(early)).bodies.female.skin}`);
  await picture("pouch_round", early, "female");
  await core.changeWear({ item: early, change: { grow: 0.5, turnFront: 90 } });
  check("half the size, on both bodies", near(at(early, "female").size, 0.5) && near(at(early, "male").size, 0.5));
  check("an impossible place is refused", /5 m/.test(await refused(() => core.changeWear({ item: early, change: { up: 900 } }))));

  // ---- the other side, the other body ------------------------------------------------------------------------------------
  const left = at(watch, "female");
  await core.mirrorWear(watch);
  const right = at(watch, "female");
  check("mirrored to the right wrist", core.readWear(rawOf(watch)).spot === "right wrist" && near(right.at[0], -left.at[0], 1e-4) && near(right.at[1], left.at[1], 1e-4) && along(facing(right.turn, [0, 0, -1]), core.spotFrame(f, spot("right wrist")).out) > 0.99);
  await picture("watch_right", watch, "female");
  await core.changeWear({ item: watch, body: "female", change: { along: -4 } });
  await core.matchWear({ item: watch, from: "female" });
  const fw = core.spotFrame(f, spot("right wrist")), mw = core.spotFrame(m, spot("right wrist")), down = (w, fr) => along([w.at[0] - fr.middle[0], w.at[1] - fr.middle[1], w.at[2] - fr.middle[2]], fr.along);
  check("4 cm up the arm, and the same on the other body", near(down(at(watch, "female"), fw), -0.04, 0.001) && near(down(at(watch, "male"), mw), -0.04, 0.001) && at(watch, "male").size > at(watch, "female").size);

  // A watch lying on its back: the dial up, not at the front.
  const lying = await make("lying_watch", [["strap", band(0.022, 0.025, 0.02), [0.05, 0.05, 0.06]], ["face", box([0.034, 0.008, 0.034], [0, 0.027, 0]), [0.8, 0.5, 0.1]]]);
  await core.wearAt({ item: lying, spot: "left wrist", ...V });
  const lw = at(lying, "female"), lf = core.spotFrame(f, spot("left wrist"));
  check("a watch lying on its back shows its dial too, twelve at the little finger's side", along(facing(lw.turn, [0, 1, 0]), lf.out) > 0.99 && along(facing(lw.turn, [0, 0, 1]), lf.up) > 0.99);
  const was = await core.describeWear(watch);
  await core.refitWear(watch);
  const fits = await core.describeWear(watch), much = (d) => Number(/^(\d+)%/.exec(d.bodies.female.skin)?.[1] ?? 0);
  check("sized again to the arm there", much(was) > much(fits) && much(fits) < 10 && at(watch, "female").size > right.size, `${was.bodies.female.skin}, then ${fits.bodies.female.skin}`);
  check("a pouch isn't sized to a limb", /goes round/.test(await refused(() => core.refitWear(early))));

  // ---- glasses, a hat, a ring -------------------------------------------------------------------------------------------
  const glasses = await make("glasses", [["lenses", box([0.14, 0.035, 0.004], [0, 0, 0]), [0.05, 0.1, 0.3]], ["arms", [...box([0.004, 0.006, 0.12], [-0.072, 0.01, -0.06]), ...box([0.004, 0.006, 0.12], [0.072, 0.01, -0.06])], [0.1, 0.1, 0.1]]]);
  await core.wearAt({ item: glasses, spot: "glasses", ...V });
  const g = at(glasses, "female");
  check("glasses before the eyes, the arms to the ears", near(g.at[1], f.eyes, 0.02) && near(g.at[0], 0, 0.001) && along(facing(g.turn, [0, 0, -1]), [0, 0, -1]) > 0.99, `${(g.at[1] * 100).toFixed(1)} cm up, the eyes at ${(f.eyes * 100).toFixed(1)}`);
  const cap = await make("hat", [["felt", hat(0.115, 0.11), [0.2, 0.1, 0.05]]]);
  await core.wearAt({ item: cap, spot: "a hat", ...V });
  const h = at(cap, "female"), top = Math.max(...f.skin.filter((_, i) => i % 3 === 1));
  check("a hat over the head, not on top of it", h.at[1] + 0.055 > top && h.at[1] - 0.055 < top - 0.05, `its crown ${((h.at[1] + 0.055 - top) * 100).toFixed(1)} cm above the head's top`);
  const ring = await make("ring", [["band", band(0.008, 0.0095, 0.004), [0.9, 0.7, 0.2]], ["stone", box([0.005, 0.005, 0.004], [0, 0, 0.011]), [0.1, 0.8, 0.9]]]);
  await core.wearAt({ item: ring, spot: "ring", ...V });
  const r = at(ring, "female");
  check("a ring on the left ring finger", r.size > 0.7 && r.size < 1.6 && gap(r.at, f.bones.get("LeftHandRing1")) < 0.04, `${r.size} times its size`);
  for (const [n, item] of [["glasses", glasses], ["hat", cap], ["ring", ring]]) for (const b of core.DollBodies) await picture(n, item, b);

  // ---- kept with the item --------------------------------------------------------------------------------------------------
  const renamed = (await core.renameItem(glasses, "shades", V)).folder;
  check("Rename keeps the place", near(at(renamed, "female").at[1], g.at[1], 1e-6) && !(await core.wearOutOfDate(renamed)));
  check("a line for the Desk", core.wearWords(rawOf(renamed)) === "Worn over the eyes" && core.wearWords(rawOf(watch)) === "Worn on the right wrist");
  check("taken off", core.takeOff(renamed) && !core.readWear(rawOf(renamed)) && !core.takeOff(renamed));
  check("a spot it doesn't know is refused, naming them", /left wrist, right wrist/.test(await refused(() => core.wearAt({ item: watch, spot: "tail" }))));

  // ---- as an assistant does it ------------------------------------------------------------------------------------------------
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js"), { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
  const server = path.resolve(import.meta.dirname, "../../../packages/edgefab-mcp/dist/server.cjs"), client = new Client({ name: "wear-check", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
  try {
    const call = async (a) => { const r = await client.callTool({ name: "fab_wear", arguments: a }); return { r, said: r.isError ? r.content[0].text : JSON.parse(r.content[0].text), pictures: r.content.filter((c) => c.type === "image").length }; };
    const spots = await call({ action: "spots" }), shown = await call({ prop: "shades" }), worn = await call({ action: "put", prop: "shades", spot: "eyes" });
    check("fab_wear lists the spots, and says what isn't worn", spots.said.spots.length === core.WearSpots.length && shown.said.worn === null);
    check("fab_wear puts it on, with a picture of each body", worn.said.spot === "eyes" && worn.pictures === 2 && worn.r.content[2].data.length > 5000);
    const moved = await call({ action: "adjust", prop: "shades", body: "male", up: -0.5, turn_side: 3, picture: false });
    check("fab_wear moves it on one body, without a picture when told", near(moved.said.bodies.male.heightCm, worn.said.bodies.male.heightCm - 0.5, 0.11) && moved.said.bodies.female.heightCm === worn.said.bodies.female.heightCm && moved.pictures === 0);
    check("fab_wear refuses an empty change", /what to change/.test(String((await call({ action: "adjust", prop: "shades" })).said)));
    await call({ action: "take_off", prop: "shades" });
  } finally {
    await client.close();
  }
  // Kept for worn-check.mjs and worn-mod.mjs: the glasses back under their own name, and on; the watch on the left wrist.
  if (kept) {
    await core.wearAt({ item: (await core.renameItem(renamed, "night_shades", V)).folder, spot: "eyes" });
    await core.wearAt({ item: watch, spot: "left wrist" });
  }
} finally {
  if (!kept) fs.rmSync(data, { recursive: true, force: true }); // made by this run
}
console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
