// GM6b, Match Materials in REDcode's 3D view (docs/testing.md, "GM6: Match Materials"): src/matchLive.ts against
// REDcode's own checks of a section, its rows and materials (modelSection.js, from REDcode's checkout), so a call it
// would refuse shows here. No VS Code, no game.
// Usage: node scripts/matchlive-check.mjs [REDcode's checkout, default ../../../REDcode]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-matchlive-"));
const bundle = async (from, name) => {
  const out = path.join(tmp, `${name}.mjs`);
  esbuild.buildSync({ entryPoints: [from], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error" });
  return import(pathToFileURL(out).href);
};
const { LivePass, liveApi, restingSection, swatchesOf, LiveButtons, replaceAllButton } = await bundle(path.join(here, "../src/matchLive.ts"), "matchLive");
const redcode = await bundle(path.join(process.argv[2] ?? path.join(here, "../../../../REDcode"), "extensions/redcode/src/modelSection.ts"), "modelSection");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
// A stand-in view that keeps what REDcode would show, refusing what REDcode refuses.
let section, closed = false;
const materials = {}, bars = [], states = [];
const api = {
  async setModelSection(_f, s) {
    if (closed) throw new Error("is not open in a 3D tab");
    const ok = redcode.checkSection(s);
    section = ok && !("rows" in s) ? { ...ok, rows: section.rows } : ok;
    if (s?.progress !== undefined) bars.push(s.progress);
  },
  async updateModelRow(_f, r) {
    if (closed) throw new Error("is not open in a 3D tab");
    section = redcode.mergeRow(section, redcode.checkRow(r));
    states.push(`${r.label} ${r.state}`);
  },
  async setModelMaterials(_f, m) {
    if (closed) throw new Error("is not open in a 3D tab");
    Object.assign(materials, redcode.checkModelMaterials(m));
  },
  onModelEvent: () => ({ dispose() {} }),
};
check("an older REDcode is told from one with the calls", !liveApi(undefined) && !liveApi({ openModel() {} }) && !!liveApi(api));

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const picture = path.join(tmp, "compare.png");
fs.writeFileSync(picture, png);
const long = "a very long reason ".repeat(40);
const choice = { kind: "match", title: "steel", regions: [{ surface: "a", title: "Steel", color: "grey_01", hex: "#334455", share: 0.8 }, { surface: "b", title: "Rubber", color: "#0a0b0c", share: 0.2 }] };
const parts = [["body", "box_body"], ["front", "box_front"], ["lid", "box_lid"], ["bolts", "box_bolts"]].map(([name, material]) => ({ name, material }));
const rows = [
  { part: "body", material: "box_body", state: "waiting", color: "#3a3f45" },
  { part: "front", material: "box_front", state: "kept", why: long, color: "#806040" },
  { part: "lid", material: "box_lid", state: "waiting", color: "#3a3f45" },
  { part: "bolts", material: "box_bolts", state: "kept", why: "it wears the game material chosen for it", color: "#111111" },
];
const state = { parts, chosen: { box_bolts: { kind: "surface", surface: "s", title: "Chrome", color: "#c0c0c0" } }, plain: (c) => c.title, canUndo: false };
const logged = [];
const pass = new LivePass(api, "x.glb", (l) => logged.push(l), restingSection(state).rows);
pass.begin("Looking at the parts", parts);
for (const r of rows) pass.row(r, rows);
const tell = (r, c) => { Object.assign(r, c); pass.row(r, rows); };
for (const step of ["Keeping its shapes", "Looking at its colors", "Building it", "Drawing it"]) tell(rows[0], { state: "working", step });
pass.drawn("box_body", { baseColor: png, roughness: png, metalness: png, fidelity: "approximate" });
tell(rows[0], { state: "done", step: undefined, choice, made: "Steel with Rubber (matched)", compare: picture, seconds: 21 });
tell(rows[2], { state: "working", step: "Keeping its shapes" });
tell(rows[2], { state: "failed", why: long });
await pass.end(restingSection({ ...state, chosen: { ...state.chosen, box_body: choice }, canUndo: true }, new Map(rows.map((r) => [r.material, r]))));
check("REDcode takes every call of a pass", pass.following && !logged.length, logged.join(" | "));
check("the material goes on before its row says done", !!materials.box_body?.baseColor && states.indexOf("body done") > 0);
check("the bar only moves forward and reaches the end", bars.every((b, i) => !i || b >= bars[i - 1]) && bars.at(-1) === 1, bars.map((b) => b.toFixed(2)).join(" "));
const row = (id) => section.rows.find((r) => r.id === id);
check("at rest: the matched part's surfaces, colors and picture, its Edit and its way back", row("box_body").state === "done" && row("box_body").swatches.join() === "#334455,#0a0b0c" && row("box_body").pictures?.length === 1 && row("box_body").buttons.map((b) => b.id).join() === [LiveButtons.edit, LiveButtons.own, LiveButtons.lock].map((b) => b.id).join());
const edited = restingSection({ ...state, chosen: { box_body: { kind: "edited", title: "steel", layers: [] } }, pictures: { box_body: picture } }).rows.find((r) => r.id === "box_body");
check("an edited part keeps its small picture, with no pass to say of it", redcode.checkRow(edited).pictures?.[0].file === picture);
check("one of the game's materials taken as it is has no Edit", !restingSection({ ...state, chosen: { box_body: { kind: "game", mi: "x.mi", title: "x" } } }).rows.find((r) => r.id === "box_body").buttons.some((b) => b.id === LiveButtons.edit.id));
check("a part kept says why, one that failed too, each with Match", /^Its own picture: a very/.test(row("box_front").detail) && row("box_lid").state === "failed" && [row("box_front"), row("box_lid")].every((r) => r.buttons[0].id === LiveButtons.part.id));
check("a material chosen by hand shows as worn", row("box_bolts").state === "done" && row("box_bolts").detail === "Chrome");
check("Undo and the Shadow Box beside Match Materials", section.buttons.map((b) => b.id).join() === "edgefab.match,edgefab.replaceAll,edgefab.undo,edgefab.box");
check("nothing worn: Match Materials and Replace All alone", restingSection({ ...state, chosen: {} }).buttons.length === 2 && swatchesOf({ kind: "game", mi: "x", title: "x" }).length === 0);

const held = redcode.checkSection(restingSection({ ...state, replaceAll: true, locked: ["box_bolts", "box_front"] }));
const heldRow = (id) => held.rows.find((r) => r.id === id);
check("a locked part says so and only unlocks, the others can be locked", heldRow("box_bolts").detail === "Locked: Chrome" && heldRow("box_front").detail === "Locked: its own picture" && ["box_bolts", "box_front"].every((id) => heldRow(id).buttons.map((b) => b.id).join() === LiveButtons.unlock.id) && heldRow("box_body").buttons.at(-1).id === LiveButtons.lock.id);
check("Replace All shows whether it is on", held.buttons[1].label !== replaceAllButton(false).label && held.buttons[1].label.endsWith("Replace All"));
rows[0].state = "working";
const seen = [];
const spy = new LivePass({ ...api, setModelSection: async (_f, s) => void seen.push(redcode.checkSection(s)) }, "x.glb", () => {});
for (const r of rows) spy.row(r, rows);
spy.stop();
await spy.end(section);
check("Stop is said at once, with what it waits for", seen.at(-2).text === "Stopping once body is done" && !seen.at(-2).buttons?.length, seen.at(-2).text);

const second = new LivePass(api, "x.glb", (l) => logged.push(l));
second.begin("Looking at the parts", parts);
closed = true;
for (const r of rows) second.row(r, rows);
const followed = await second.end(restingSection(state));
check("a tab closed half way ends the showing once, not the pass", !followed && logged.length === 1, logged.join(" | "));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
