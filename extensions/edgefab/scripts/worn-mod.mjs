// Makes the test mod for FW3 (docs/testing.md, "FW3: Worn in the game"): a watch with a rusty look, a hip pouch, glasses,
// a hat and a ring, each put on V's both bodies with Fit on Body and added to one project as a modder does it, then packed
// in its tests folder, laid out as the game's folders. Needs REDbridge and the game's files (not the game running). Writes
// only to the project folder given, which it makes or knows by its own .cpmodproj, and to a scratch Desk; never the game.
// Usage (after npm run build:edgemat, and wear-check.mjs --keep <desk folder>):
//   node scripts/worn-mod.mjs --data <desk folder> --edgemat <edgemat core .cjs> --project <folder>
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const opt = (n) => { const i = process.argv.indexOf(n); return i > 0 ? path.resolve(process.argv[i + 1]) : undefined; };
const from = opt("--data"), bundle = opt("--edgemat"), dir = opt("--project");
if (!from || !bundle || !dir) throw new Error("Pass --data <wear-check's --keep folder>, --edgemat <a bundle of EDGEmat's core> and --project <folder>.");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-worn-mod-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
for (const d of ["desk", "dolls"]) fs.cpSync(path.join(from, d), path.join(data, d), { recursive: true });
const core = require("../dist/core.js"), edgemat = require(bundle);

const Mod = "edgefab_worn", own = path.join(dir, `${Mod}.cpmodproj`);
if (fs.existsSync(dir) && fs.readdirSync(dir).length && !fs.existsSync(own)) throw new Error(`${dir} holds something else.`);
for (const d of ["source/archive", "source/raw"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
fs.writeFileSync(own, `<?xml version="1.0" encoding="utf-8"?>\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <Name>${Mod}</Name>\n  <ModName>${Mod}</ModName>\n  <Version>1.0.0</Version>\n</CP77Mod>\n`);
const project = { ...core.projectFolders(dir), name: Mod };

const Things = {
  watch: { spot: "left wrist", title: "EDGEfab Test Watch", description: "A box on a strap. It should sit still on the left wrist.", look: true },
  pouch: { spot: "right hip", title: "EDGEfab Test Pouch", description: "On the right hip, as if on a belt." },
  night_shades: { spot: "eyes", title: "EDGEfab Test Shades", description: "On the nose, and out of V's own sight." },
  hat: { spot: "head", title: "EDGEfab Test Hat", description: "Over the head." },
  ring: { spot: "left ring finger", title: "EDGEfab Test Ring", description: "On the left ring finger." },
};
const bridge = await core.startBridge(), { call } = bridge;
try {
  const cache = edgemat.defaultCacheDir?.(), lib = cache && edgemat.loadLibrary(cache) ? cache : path.join(data, "edgemat-cache");
  const layerPart = core.layerPartFrom(edgemat, bridge.client, project.archive, lib), records = [];
  for (const [name, t] of Object.entries(Things)) {
    const item = path.join(data, "desk", `${name}.prop.asset`);
    if (t.look) await core.weatherPart({ item, part: "face", recipes: ["rusty-edges"], look: "rusty", base: "steel", version: "test" });
    // Put on anew, where Fit on Body puts it: the Desk given may hold places a check or a hand moved.
    const { record: wear } = await core.wearAt({ item, spot: t.spot });
    console.log(`     ${name}: ${Object.entries(wear.bodies).map(([b, p]) => `${b} at ${p.at.map((v) => v.toFixed(3)).join(", ")}, size ${p.size}`).join("; ")}`);
    core.setWornItem(item, { title: t.title, description: t.description });
    const r = await core.addToProject({ item, project, call, name, mod: Mod, layerPart });
    for (const n of r.notes) console.log(`     ${name}: ${n}`);
    records.push(...r.worn.items.map((i) => i.record));
  }
  const pack = path.join(dir, "tests", Mod), archives = path.join(pack, "archive", "pc", "mod"), resources = path.join(dir, "source", "resources");
  if (fs.existsSync(pack)) fs.rmSync(pack, { recursive: true }); // this script's own, in the project it made
  fs.mkdirSync(archives, { recursive: true });
  const packed = await call("project.pack", { dir: project.archive, outDir: archives, modName: Mod });
  for (const w of packed.warnings ?? []) console.log(`     pack: ${w}`);
  for (const f of fs.readdirSync(resources)) if (f.endsWith(".xl")) fs.copyFileSync(path.join(resources, f), path.join(archives, f));
  fs.cpSync(path.join(resources, "r6"), path.join(pack, "r6"), { recursive: true });
  console.log(fs.readdirSync(pack, { recursive: true }).join("\n"));
  console.log(records.map((r) => `Game.AddToInventory("${r}", 1)`).join("; "));
} finally {
  bridge.client?.dispose?.();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(0);
