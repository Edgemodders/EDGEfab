// FSa, a kit read (docs/testing.md, "FSa: A kit read"): names sorted into kinds, then two styles read from the game
// (Kabuki F, whose glass is its own; Vista del Rey A, whose windows have it in) on a scratch data folder, and a sheet
// of a kit's pieces. Usage (after npm run build:edgemat): node scripts/kit-check.mjs [--draw] (--draw: the sheet in the
// game's materials, about two minutes; without it, plain colors)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-kit-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's own
const core = require("../dist/core.js");
const { NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const box = (a, b) => ({ min: a, max: b });
const is = (style, name, b, want) => {
  const p = core.pieceOf(style, `base\\x\\${style}_${name}.mesh`, b);
  check(`${name} is ${want.join(", ")}`, want.every((w) => [p.kind, p.corner, p.storey, p.broken && "broken", p.whole && "whole", p.angle].includes(w)), JSON.stringify(p));
};

const F = "wat_kab_building_f";
is(F, "wall_w300_h400_ab", box([-3, 0, -0.5], [0, 0.3, 4]), ["wall", "ground"]);
is(F, "wall_w300_h400_ac", box([-3, 0, 0], [0, 0.22, 4]), ["wall", "any"]);
is(F, "window_w300_aa", box([-3, 0, 0], [0, 0.22, 4]), ["window"]);
is(F, "window_w300_aa_window", box([-3, 0.08, 0], [0, 0.15, 2]), ["glass"]);
is(F, "window_corner_ae_merged", box([-3.22, -3, 0], [0, 0.22, 4]), ["window", "outer", "whole"]);
is(F, "wall_corner_concave_ac", box([-3, -3, 0], [0, 0, 4]), ["wall", "inner"]);
is(F, "balcony_w300_aa_destro_a", box([0, 0, -0.84], [3.47, 2.43, 1.1]), ["balcony", "broken"]);
is("wbr_cha_building_b", "wall_w300_h400_a45_ac", box([-4.2, 0, 0], [0, 0.5, 4]), ["wall", 45]);
is("wat_nhr_building_b", "gf_door_w400_a", box([-4, -0.2, -1], [0, 0.4, 4]), ["door", "ground"]);

const bridge = await core.startBridge();
try {
  check("a style by its words", core.findStyle("kabuki f")?.id === F && core.findStyle("no such place") === undefined);
  let t = Date.now();
  const kit = await core.readKit(bridge.call, F);
  const list = (Date.now() - t) / 1000;
  const used = kit.pieces.filter((p) => p.used);
  check("Kabuki F read", kit.pieces.length > 120 && used.length > 80, `${kit.pieces.length} pieces, ${used.length} used, ${kit.leftOut} left out, ${list.toFixed(1)} s (the list of the game's meshes with it)`);
  console.log(`     ${core.describeKit(kit)}`);
  check("nothing of it unsorted", !kit.pieces.some((p) => p.kind === "other"), kit.pieces.filter((p) => p.kind === "other").map((p) => p.name).join(", "));
  check("no far stand-ins among them", !kit.pieces.some((p) => /_mc$|proxy|merged_mesh/.test(p.name)));
  const window = kit.pieces.find((p) => p.name === "window_w300_aa");
  check("its window's glass, 1.1 m up", window?.with?.length === 1 && window.with[0].at[2] === 1.1 && window.with[0].turn === 0 && window.with[0].share > 0.5, JSON.stringify(window?.with));
  check("a storey is 4 m", kit.storey === 4);
  check("looks its pieces share", kit.looks[0].name === "default" && kit.looks.length > 5, kit.looks.slice(0, 5).map((l) => `${l.name} ${l.pieces}`).join(", "));
  // What a shell needs, on both storeys.
  const need = [["wall", "ground"], ["wall", "upper"], ["door", "ground"], ["window", "upper"]];
  check("walls, a door and windows for both storeys", need.every(([kind, storey]) => core.findPieces(kit, { kind, storey, corner: "none", used: true }).length > 0));
  check("an outer corner for both storeys", ["ground", "upper"].every((storey) => core.findPieces(kit, { storey, corner: "outer", used: true }).some((p) => ["wall", "window", "pillar"].includes(p.kind))));
  // The rule every piece is placed by: along -X from its pivot, its outside past the pivot's line.
  const straight = core.findPieces(kit, { used: true, corner: "none" }).filter((p) => ["wall", "window", "door", "shopfront"].includes(p.kind));
  const off = straight.filter((p) => Math.abs(p.box.max[0]) > 0.05 || Math.abs(p.box.min[0] + Math.round(-p.box.min[0])) > 0.05 || p.box.max[1] < 0.1);
  check("straight pieces run along -X from their pivot, whole metres, outside +Y", straight.length > 10 && !off.length, `${straight.length} pieces${off.length ? `; not ${off.map((p) => p.name).join(", ")}` : ""}`);

  t = Date.now();
  await core.readKit(bridge.call, F);
  check("kept: read again at once", Date.now() - t < 1500, `${Date.now() - t} ms`);

  t = Date.now();
  const sheet = await core.drawKit(bridge.call, kit, { render: process.argv.includes("--draw"), kinds: process.argv.includes("--draw") ? undefined : ["window", "door"] });
  const doc = await new NodeIO().registerExtensions(require("@gltf-transform/extensions").ALL_EXTENSIONS).read(sheet.view);
  const names = doc.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName());
  const pieces = sheet.rows.flatMap((r) => r.pieces);
  check("a sheet of its pieces", pieces.length > 10 && pieces.every((p) => names.includes(p)), `${pieces.length} pieces in ${sheet.rows.length} rows, ${((Date.now() - t) / 1000).toFixed(1)} s, ${sheet.rendered} materials drawn, ${sheet.plain} plain`);
  const { getBounds } = require("@gltf-transform/functions");
  const boxes = doc.getRoot().listNodes().filter((n) => n.getMesh() && pieces.includes(n.getName())).map((n) => ({ name: n.getName(), ...getBounds(n) }));
  const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => [0, 2].every((k) => a.min[k] < b.max[k] - 0.01 && b.min[k] < a.max[k] - 0.01)).map((b) => `${a.name} and ${b.name}`));
  check("no two pieces in the same place", !over.length, over.slice(0, 3).join("; "));
  const all = getBounds(doc.getRoot().listScenes()[0]);
  const wide = all.max[0] - all.min[0], deep = all.max[2] - all.min[2];
  check("the sheet is about as deep as it is wide", Math.max(wide, deep) < Math.min(wide, deep) * 1.6, `${wide.toFixed(0)} by ${deep.toFixed(0)} m`);
  const rows = doc.getRoot().listNodes().filter((n) => n.getMesh()).every((n) => n.getMesh().listPrimitives().every((p) => p.getMaterial().getName() === n.getName()));
  check("each piece's name on its rows in the 3D view", rows);
  if (!process.argv.includes("--draw")) check("every one of the kinds asked for is on it", sheet.left === 0 || pieces.length === 48, `${sheet.left} left`);
  const infos = fs.readdirSync(path.join(data, "kits", "meshes"), { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(data, "kits", "meshes", f), "utf8")));
  check("every piece's materials known, the older lists too", infos.length > 10 && infos.every((i) => i.bases.every(([, b]) => b)), `${infos.length} meshes`);
  check("the windows have their glass", names.some((n) => n.endsWith(" glass")));
  check("nothing left out of it", sheet.notes.length === 0, sheet.notes.join(" "));
  if (process.argv.includes("--draw")) check("in the game's materials", sheet.rendered > sheet.plain * 4);
  await core.drawKit(bridge.call, kit, { look: "no such look" }).then(() => check("an unknown look is refused", false), (e) => check("an unknown look is refused, with the ones it has", /It has: default/.test(e.message)));

  t = Date.now();
  const rey = await core.readKit(bridge.call, "hey_rey_building_a");
  check("Vista del Rey A read", rey.pieces.length > 30 && core.findPieces(rey, { kind: "base" }).length > 3, `${core.describeKit(rey)}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
} finally {
  bridge.client.stop?.();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
