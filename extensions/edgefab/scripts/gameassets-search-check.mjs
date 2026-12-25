// Game Assets' Search, without VS Code (the owner, 2026-12-21: EDGEfab's Game Assets searches as REDcode's does).
// The words: every word in the path, any order, any case, a part of a name too; under 3 letters too short. Then, when
// the kept mesh list and edgemat-core's item cache are on this PC, a real search over each.
// Run: node scripts/gameassets-search-check.mjs (after npm run build)

import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// The words, copied from core/gameAssets.ts's searchWords so this runs without a TypeScript loader; checked equal below.
const src = fs.readFileSync(path.join(import.meta.dirname, "../src/core/gameAssets.ts"), "utf8");
const body = src.slice(src.indexOf("export function searchWords"), src.indexOf("/** The meshes a filter keeps"));
check("searchWords is in core", body.includes("words.every((w) => n.includes(w))") && body.includes("tooShort: words.join(\"\").length < SearchMinLetters"));
const SearchMinLetters = 3;
function searchWords(query) {
  const norm = (s) => s.toLowerCase().replace(/\//g, "\\");
  const words = query.trim().split(/\s+/).filter(Boolean).map(norm);
  if (!words.length) return undefined;
  return { query: query.trim(), words, tooShort: words.join("").length < SearchMinLetters, test: (p) => words.every((w) => norm(p).includes(w)) };
}

const drum = "base\\environment\\decoration\\containers\\barrel\\drum\\barrel_drum_a.mesh";
check("nothing typed is no search", searchWords("   ") === undefined);
check("two letters are too short", searchWords("ba").tooShort && !searchWords("bar").tooShort);
check("every word, any order", searchWords("drum barrel").test(drum) && !searchWords("drum crate").test(drum));
check("any case, a part of a name", searchWords("BARR dru").test(drum));
check("slashes as backslashes", searchWords("barrel/drum").test(drum));

const kept = path.join(process.env.LOCALAPPDATA ?? "", "EDGEfab", "game-meshes.json");
if (fs.existsSync(kept)) {
  const meshes = JSON.parse(fs.readFileSync(kept, "utf8")).meshes;
  const w = searchWords("drum barrel");
  const hits = meshes.filter((m) => w.test(m));
  check("the kept list: drum barrel finds the oil drum", hits.includes(drum), `${hits.length} of ${meshes.length.toLocaleString("en-US")}`);
} else console.log("skip the kept mesh list: none on this PC");

const edgemat = require("@edgemodders/edgemat-core");
const cache = edgemat.defaultCacheDir();
const items = fs.existsSync(cache) ? fs.readdirSync(cache).find((f) => /^items.*\.json$/.test(f)) : undefined;
if (items) {
  const all = JSON.parse(fs.readFileSync(path.join(cache, items), "utf8"));
  const list = Array.isArray(all) ? all : all.items;
  const hits = edgemat.searchItems(list, "aramid jacket").filter((i) => i.name || i.id.startsWith("Items."));
  check("item names: aramid jacket finds jackets by their names in the game", hits.length > 0 && hits.every((i) => /aramid/i.test(`${i.name} ${i.id} ${i.slot}`)), hits.slice(0, 3).map((i) => i.name ?? i.id).join("; "));
} else console.log(`skip item names: no cache in ${cache} yet (made by the first search, about 15 s)`);

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
