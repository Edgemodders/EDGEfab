// The scripts EDGEfab writes: a mod's cars made V's (docs/testing.md, "FVa4: The unlock script") and what V wears given
// to V ("FW: Worn things given to V"): core's unlockScript and giveScript
// compiled by the game's own script compiler (engine\tools\scc.exe, redscript) against the game's own scripts, in a
// scratch copy of the game's folder layout: alone, for two mods side by side, with names that need care, and beside the
// scripts of the mods in the game. A script that doesn't compile stops every mod's, so a broken one has to be seen to
// fail too. Nothing in the game folder is written; nothing of the game's is kept.
// Usage (after npm run build): node scripts/carunlock-check.mjs [--game <folder>] [--keep] [--verbose]
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const core = require("../dist/core.js");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

/** The game's folder: --game, else the one REDcode's settings name. */
function gameFolder() {
  const at = args.indexOf("--game");
  if (at >= 0) return args[at + 1];
  const settings = path.join(process.env.APPDATA ?? "", "Code", "User", "settings.json");
  const m = fs.existsSync(settings) ? /"redcode\.gamePath"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(fs.readFileSync(settings, "utf8")) : undefined;
  return m ? JSON.parse(m[1]) : undefined;
}
const game = gameFolder();
const scc = game && path.join(game, "engine", "tools", "scc.exe");
if (!scc || !fs.existsSync(scc)) {
  console.log("No redscript in the game's folder (engine\\tools\\scc.exe): pass --game <folder>, with redscript installed.");
  process.exit(1);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-carunlock-check-"));
const scripts = path.join(root, "r6", "scripts");
const cache = path.join(root, "r6", "cache", "final.redscripts");
fs.mkdirSync(path.join(root, "engine", "tools"), { recursive: true });
fs.mkdirSync(path.dirname(cache), { recursive: true });
for (const f of ["scc.exe", "scc_lib.dll"]) fs.copyFileSync(path.join(game, "engine", "tools", f), path.join(root, "engine", "tools", f));

/** Compiles the given scripts (path under r6\scripts -> text, or a folder to copy) against the game's own scripts. */
function compile(files, folders = []) {
  fs.rmSync(scripts, { recursive: true, force: true });
  fs.rmSync(path.dirname(cache), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.copyFileSync(path.join(game, "r6", "cache", "final.redscripts"), cache);
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(scripts, f)), { recursive: true });
    fs.writeFileSync(path.join(scripts, f), text);
  }
  for (const [from, to] of folders) fs.cpSync(from, path.join(scripts, to), { recursive: true, filter: (p) => fs.statSync(p).isDirectory() || p.endsWith(".reds") });
  const r = spawnSync(path.join(root, "engine", "tools", "scc.exe"), ["-compile", scripts, cache], { cwd: root, encoding: "utf8", timeout: 120_000 });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (args.includes("--verbose")) console.log(out);
  const errors = [...out.matchAll(/\[ERROR[^\]]*\] (\[[A-Z_]+\][^\n]*)/g)].map((m) => m[1]);
  return { ok: r.status === 0 && !errors.length && /Compilation complete/.test(out), errors, out };
}

try {
  const night = { record: "Vehicle.v_sport2_quadra_type66_player_carcheck_night_rider", title: 'Type-66 "Night Rider"' };
  const one = core.unlockScript("carcheck", [night]);
  let r = compile({ "carcheck/edgefab_cars.reds": one });
  check("one mod, one car: compiles with the game's scripts alone", r.ok, r.errors.join(" | "));
  check("the car named in it", one.includes(`this.GiveOnce("${night.record}");`));

  // Two mods, one with a name that starts with a digit; a title over two lines and one that ends a comment.
  const two = core.unlockScript("2077_cars", [
    { record: "Vehicle.v_standard2_thorton_galena_player_2077_cars_a", title: "Line one\nthis.Broken();" },
    { record: "Vehicle.v_standard2_thorton_galena_player_2077_cars_b", title: "*/ \"quoted\" \\ backslash" },
  ]);
  r = compile({ "carcheck/edgefab_cars.reds": one, "2077_cars/edgefab_cars.reds": two });
  check("two mods side by side, awkward names", r.ok, r.errors.join(" | "));

  // What V wears, given once: alone, and a mod with both, beside another.
  const worn = core.giveScript("carcheck", [{ record: "Items.carcheck_watch", title: "Watch\nthis.Broken();" }, { record: "Items.carcheck_watch_rusty", title: '*/ "Rusty"' }]);
  r = compile({ "carcheck/edgefab_items.reds": worn });
  check("worn things: compiles with the game's scripts alone", r.ok, r.errors.join(" | "));
  const other = core.giveScript("2077_hats", [{ record: "Items.2077_hats_hat", title: "Hat" }]);
  r = compile({ "carcheck/edgefab_cars.reds": one, "carcheck/edgefab_items.reds": worn, "2077_hats/edgefab_items.reds": other });
  check("a car and worn things in one mod, beside another mod's", r.ok, r.errors.join(" | "));
  check("each thing remembered under its own name", new Set([...(worn + other).matchAll(/n"(edgefab_given_[^"]+)"/g)].map((m) => m[1])).size === 3);

  // Beside what is in the game: the mods' scripts and the frameworks' own.
  const r6 = path.join(game, "r6", "scripts");
  const plugins = path.join(game, "red4ext", "plugins");
  const folders = fs.existsSync(r6) ? [[r6, "game"]] : [];
  for (const p of fs.existsSync(plugins) ? fs.readdirSync(plugins) : []) if (fs.existsSync(path.join(plugins, p, "Scripts"))) folders.push([path.join(plugins, p, "Scripts"), `plugins_${p}`]);
  const without = compile({}, folders);
  if (without.ok) {
    r = compile({ "carcheck/edgefab_cars.reds": one, "carcheck/edgefab_items.reds": worn }, folders);
    check("beside the scripts of the mods in the game", r.ok, r.ok ? folders.map((f) => path.basename(path.dirname(f[0])) === "r6" ? "r6\\scripts" : path.basename(path.dirname(f[0]))).join(", ") : r.errors.slice(0, 3).join(" | "));
  } else console.log(`     skipped, beside the mods in the game: they don't compile here without EDGEfab's either (${without.errors[0] ?? "no reason given"})`);

  // The check sees a script that doesn't compile.
  r = compile({ "carcheck/edgefab_cars.reds": one.replace("GetPlayerUnlockedVehicles", "GetNoSuchVehicles") });
  const broken = compile({ "carcheck/edgefab_items.reds": worn.replace("IsReplacer", "IsNobody") });
  check("a broken one for worn things too", !broken.ok && broken.errors.length > 0, broken.errors[0] ?? "");
  check("a broken script is seen to fail", !r.ok && r.errors.length > 0, r.errors[0] ?? "");
} finally {
  if (args.includes("--keep")) console.log(`     kept: ${root}`);
  else fs.rmSync(root, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
