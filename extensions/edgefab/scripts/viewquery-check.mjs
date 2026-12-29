// Search and Filter's shared helper (src/viewQuery.ts), run for real with a stand-in for VS Code: the cases the
// review rounds of 2026-12-20 found (docs/testing.md, "Search and Filter in the side bar views").
// Usage: node scripts/viewquery-check.mjs
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-viewquery-"));
const stub = path.join(tmp, "vscode.mjs");
// The bundle carries its own copy of the stand-in, so the context keys it sets are kept on globalThis.
fs.writeFileSync(stub, `export const commands = { executeCommand: async (c, k, v) => { if (c === "setContext") (globalThis.contexts ??= {})[k] = v; } };\nexport const window = { showInputBox: async () => undefined };\nexport const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };\n`);
const out = path.join(tmp, "viewQuery.mjs");
esbuild.buildSync({ entryPoints: [path.join(here, "../src/viewQuery.ts")], bundle: true, platform: "node", format: "esm", outfile: out, alias: { vscode: stub }, logLevel: "error" });
const { OpenRows, ViewQuery } = await import(pathToFileURL(out).href);

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
let changes = 0;
const q = new ViewQuery("desk", "Desk", () => changes++);
const tree = { description: undefined };
q.attach(tree);

// ---- Filter -----------------------------------------------------------------------------------------------------------
q.setFilter("crate barrel");
check("a filter: every word in one name or path, any order", q.passes(["barrel_crate_a"]) && q.passes(["props\\crate\\barrel.ent"]));
check("never words split between a name and a path", !q.passes(["crate_a", "props\\barrel\\x.mesh"]));
q.setFilter("r*l");
check("a * pattern never spans two names", !q.passes(["rusty drum", "old_barrel"]) && q.passes(["rusty_barrel"]));
await new Promise((r) => setTimeout(r, 0));
check("its context key on, for Clear the Filter", globalThis.contexts?.["edgefab.deskFiltered"] === true);

// ---- Search -----------------------------------------------------------------------------------------------------------
q.setFilter();
q.setSearch("a rusty barrel");
check("every meaningful word must be there: 'a rusty barrel' isn't everything", q.score(["crate", "vending machine"]) === 0 && q.score(["Rusty oil barrel"]) > 0);
check("loosely: part of a word, any order", q.score(["barrels, very rusty"]) > 0);
check("short and common words only rank", q.score(["a rusty barrel"]) > q.score(["rusty barrel"]) || q.score(["a rusty barrel"]) === 3);
q.setSearch("neon-sign");
check("a word with - matches the same words spaced", q.score(["Neon sign"]) > 0 && q.score(["neonsign"]) > 0);
q.setSearch('"neon sign"');
check("quotes and brackets never stay in a word", q.score(["Neon sign"]) > 0 && q.search.words.join() === "neon,sign");
q.setSearch("barrel (rusty)!");
check("nor other punctuation", q.score(["Rusty oil barrel"]) > 0);
q.setSearch("v");
check("a one-letter search stays on (it doesn't clear itself)", !!q.search && q.score(["vending"]) > 0 && q.score(["crate"]) === 0);
q.setSearch("   ");
check("only an empty search clears it", !q.search);

// ---- Both, the header, the empty notes ----------------------------------------------------------------------------------
q.setSearch("rusty");
q.setFilter("barrel");
q.mark(2, 9);
check("both marks in the header at once, with the counts", tree.description === 'Search: "rusty" · Filter: barrel (2 of 9)', tree.description);
q.setSearch();
q.mark(3, 9);
check("clearing the search keeps the filter", !!q.filter && tree.description === "Filter: barrel (3 of 9)", tree.description);
q.setSearch("rusty");
q.setFilter();
q.mark(4, 9);
check("clearing the filter keeps the search", !!q.search && tree.description === 'Search: "rusty" (4 of 9)', tree.description);
check("the whole state on a line above the rows too (cut short beside the title while pointed at)", tree.message === tree.description, tree.message);
q.mark(4, 4);
check("always n of m, all shown too", tree.description === 'Search: "rusty" (4 of 4)', tree.description);
check("an empty list says the search emptied it, short, the sentence on hover", q.emptyNote(0) === "The search found nothing" && /search "rusty" found nothing/.test(q.emptyTip(0)));
q.setFilter("zzz");
check("or the filter, when the search found some", q.emptyNote(5) === "Nothing passes the filter" && /Nothing passes the filter "zzz"/.test(q.emptyTip(5)));
q.mark(0, 0);
check("nothing listed at all: the mark stays beside the title, without counts", tree.description === 'Search: "rusty" · Filter: zzz', tree.description);
check("and no line above the rows, which would hide the view's welcome", tree.message === undefined);
q.setFilter();
q.setSearch();
q.mark(9, 9);
check("neither on: no mark", tree.description === undefined && tree.message === undefined);

// ---- Rows keep their open state across a filter (EDGEfx's finding: VS Code forgets it) ---------------------------------
let query = "";
const handlers = {};
const fakeTree = { onDidExpandElement: (h) => ((handlers.expand = h), { dispose() {} }), onDidCollapseElement: (h) => ((handlers.collapse = h), { dispose() {} }) };
const rows = new OpenRows((r) => r.key, () => query);
rows.watch(fakeTree);
const a = { key: "folder:a" }, b = { key: "folder:b" }, line = { key: undefined };
handlers.expand({ element: a });
check("a folder opened by hand is given back open", rows.state(a, 1) === 2);
check("others keep their own state", rows.state(b, 1) === 1 && rows.state(line, 0) === 0);
query = "f:crate:";
check("while a filter is on, the view opens rows by its own rules", rows.state(a, 1) === 1 && rows.state(b, 2) === 2);
handlers.expand({ element: b });
check("but a row opened by hand then stays open", rows.state(b, 1) === 2);
query = "";
check("once it's cleared, each row is as it was left before", rows.state(a, 1) === 2 && rows.state(b, 1) === 1);
query = "f:crate:";
handlers.collapse({ element: b });
check("a row the filter opened, folded by hand, stays folded when the view is drawn again", rows.state(b, 2) === 1);
query = "f:barrel:";
check("and through other words typed in the filter", rows.state(b, 2) === 1);
check("a row only the new words match still opens", rows.state(a, 2) === 2);
query = "s:rusty:f:barrel:";
check("and with a search added", rows.state(b, 2) === 1);
query = "s:rusty:";
check("and with the filter cleared while the search is on", rows.state(b, 2) === 1);
handlers.collapse({ element: a });
query = "";
check("folded under a filter, still folded once it's cleared", rows.state(a, 2) === 1 && rows.state(b, 2) === 1);
query = "f:crate:";
check("a new filter after that opens what it finds", rows.state(a, 2) === 2 && rows.state(b, 2) === 2);
handlers.collapse({ element: b });
query = "";
rows.queryChanged();
query = "f:crate:";
check("so does one set after a Clear the view was never drawn for", rows.state(b, 2) === 2);
query = "";
handlers.expand({ element: a });
handlers.collapse({ element: a });
check("closed by hand with nothing on, given back closed", rows.state(a, 2) === 1);
q.setFilter("crate");
const one = q.now;
q.setSearch("rusty");
check("what is on is one string, new with each change, empty with neither", !!one && q.now !== one && (q.setFilter(), q.setSearch(), q.now === ""));

// One Clear button per view (EDGEweb's rule, 2026-12-23): the same icon, in the same place, the filter's first.
const pkg = JSON.parse(fs.readFileSync(path.join(here, "../package.json"), "utf8")).contributes;
const icon = (id) => pkg.commands.find((c) => c.command === id)?.icon;
const button = (id) => pkg.menus["view/title"].find((m) => m.command === id);
for (const v of ["desk", "library", "gameAssets"]) {
  const f = button(`edgefab.${v}.clearFilter`), s = button(`edgefab.${v}.clearSearch`);
  check(`${v}: one Clear button at a time, the filter first`, icon(f.command) === "$(clear-all)" && icon(s.command) === "$(clear-all)" && f.group === s.group && s.when.endsWith(`edgefab.${v}Searched && !edgefab.${v}Filtered`));
  check(`${v}: both in the command palette while they are on`, ["Filter", "Search"].every((w) => pkg.menus.commandPalette.find((m) => m.command === `edgefab.${v}.clear${w}`)?.when === `edgefab.${v}${w}ed`));
}

// The funnel is filled while a filter is on (the owner, 2026-12-25): two commands, one shown at a time, one place.
for (const v of ["desk", "project", "library", "gameAssets"]) {
  const off = button(`edgefab.${v}.filter`), on = button(`edgefab.${v}.filterChange`);
  check(`${v}: the funnel is filled while a filter is on, and only then`, icon(off.command) === "$(filter)" && icon(on.command) === "$(filter-filled)" && off.group === on.group && off.when === `view == edgefab.${v} && !edgefab.${v}Filtered` && on.when === `view == edgefab.${v} && edgefab.${v}Filtered`);
  check(`${v}: once in the command palette`, pkg.menus.commandPalette.find((m) => m.command === on.command)?.when === "false");
}

// The magnifier too, while a search is on (the owner, 2026-12-28): VS Code has no filled one, so it comes from a font.
const own = pkg.icons?.["edgefab-search-filled"]?.default;
check("the filled magnifier's font is in the extension", !!own && own.fontCharacter === "\\E001" && fs.existsSync(path.join(here, "..", own.fontPath)));
for (const v of ["desk", "library", "gameAssets"]) {
  const off = button(`edgefab.${v}.search`), on = button(`edgefab.${v}.searchChange`);
  check(`${v}: the magnifier is filled while a search is on, and only then`, icon(off.command) === "$(search)" && icon(on.command) === "$(edgefab-search-filled)" && off.group === on.group && off.when === `view == edgefab.${v} && !edgefab.${v}Searched` && on.when === `view == edgefab.${v} && edgefab.${v}Searched` && pkg.menus.commandPalette.find((m) => m.command === on.command)?.when === "false");
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
