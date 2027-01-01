// EDGEfab's Install for the Shadow Box (docs/testing.md, "The Shadow Box, installed by EDGEfab"): into a stand-in for the
// game's folder made here, never the game: refused without REDnode, every file in place and the room's archive read back,
// an install of EDGEfab's own brought up to date, anything else's left alone, nothing half done after a failure.
// Needs REDbridge and the game's files (only read), not the game running.
// Usage (after npm run build): node scripts/boxinstall-check.mjs
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url), core = require("../dist/core.js");
const source = path.resolve(import.meta.dirname, "../../../packages/shadow-box/app");
let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = async (run) => { try { await run(); return ""; } catch (e) { return e.message; } };
const temps = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("edgefab-shadow-box-")).length;

const game = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-boxinstall-check-")), apps = path.join(game, "red4ext", "plugins", "REDnode", "apps"), dir = path.join(apps, "shadow-box");
const before = temps(), bridge = await core.startBridge(), { call } = bridge, install = (c = call) => core.installShadowBox({ game, call: c });
try {
  const brings = JSON.parse(fs.readFileSync(path.join(source, "rednode-app.json"), "utf8")).version;
  check("no game folder known: it says which setting", /redcode\.gamePath/.test(await refused(() => core.installShadowBox({ game: undefined, call }))));
  check("no game folder, no REDnode: said, nothing made", core.shadowBoxPlace(undefined).state === "noGame" && core.shadowBoxPlace(game).state === "noRednode" && /REDnode isn't in the game/.test(await refused(install)) && !fs.readdirSync(game).length);
  fs.mkdirSync(apps, { recursive: true });
  check("missing, and where it goes", core.shadowBoxPlace(game).state === "missing" && core.shadowBoxPlace(game).dir === dir);
  check("a failure leaves nothing in the game", /no such luck/.test(await refused(() => install(async () => { throw new Error("no such luck"); }))) && !fs.existsSync(dir));

  const t = Date.now(), done = await install();
  const files = fs.readdirSync(dir).sort(), own = fs.readdirSync(source).sort();
  check("installed", done.version === brings && !done.updated && done.dir === dir, `${brings}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  check("the app's files as they are, its archive and EDGEfab's mark", own.every((f) => fs.readFileSync(path.join(dir, f), "utf8") === fs.readFileSync(path.join(source, f), "utf8")) && files.join() === [...own, "edge_shadowbox.archive", "edgefab-install.json"].sort().join(), files.join(", "));
  const list = await call("archive.openMod", { path: path.join(dir, "edge_shadowbox.archive") });
  const names = JSON.stringify(list);
  check("the archive holds the room, its mesh and the lamp", ["room.mesh", "room.ent", "lamp.ent"].every((f) => names.includes(f)), names.slice(0, 200));
  check("there now, and up to date", core.shadowBoxPlace(game).state === "here" && !core.shadowBoxPlace(game).older && /in the game already/.test(await refused(install)));

  // An older one of EDGEfab's own; the same with no mark of its own, as EDGEdeck or a hand puts it there.
  const manifest = path.join(dir, "rednode-app.json"), old = JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, "utf8")), version: "0.1.9" });
  fs.writeFileSync(manifest, old);
  check("an older one of its own is seen", core.shadowBoxPlace(game).older && core.shadowBoxPlace(game).version === "0.1.9");
  const again = await install();
  check("and brought up to date", again.updated && core.shadowBoxPlace(game).version === brings);
  fs.writeFileSync(manifest, old);
  fs.rmSync(path.join(dir, "edgefab-install.json"));
  check("one put there some other way is left alone", !core.shadowBoxPlace(game).older && /in the game already/.test(await refused(install)) && fs.readFileSync(manifest, "utf8") === old);
  fs.writeFileSync(manifest, old.replace("0.1.9", "9.0.0"));
  fs.writeFileSync(path.join(dir, "edgefab-install.json"), "{}");
  check("a newer one too", !core.shadowBoxPlace(game).older);
  check("no scratch folder left behind", temps() === before);
} finally {
  bridge.client.stop?.();
  fs.rmSync(game, { recursive: true, force: true }); // made by this run
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
