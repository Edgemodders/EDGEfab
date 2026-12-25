// The wiki buttons' pages (src/wikiPages.ts, EDGEfab #13): wikiPageForTab over EDGEfab's editor tabs, then every page
// and heading the buttons can open, fetched from the live wiki. Run it when the wiki's EDGEfab pages change, and
// before a release:
//   npm run check:wiki
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const ext = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const esbuild = createRequire(path.join(ext, "package.json"))("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-wiki-"));
const out = path.join(tmp, "wikiPages.mjs");
esbuild.buildSync({ entryPoints: [path.join(ext, "src/wikiPages.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const w = await import(pathToFileURL(out).href);
fs.rmSync(tmp, { recursive: true, force: true });

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const tab = (viewType, want, what) => {
  const got = w.wikiPageForTab(viewType);
  check(got === want, `${what}: ${got}`);
};
tab("edgefab.pictures", "edgefab/pictures.html#the-pictures-tab", "the Pictures tab");
tab("mainThreadWebview-edgefab.pictures", "edgefab/pictures.html#the-pictures-tab", "a panel's type with VS Code's prefix");
tab("edgefab.other", "edgefab/index.html", "a tab with no page of its own");
tab(undefined, "edgefab/index.html", "no tab");

// Each view in package.json has its button, and its command a page.
const pkg = JSON.parse(fs.readFileSync(path.join(ext, "package.json"), "utf8"));
for (const v of pkg.contributes.views.edgefab) {
  const key = v.id.replace(/^edgefab\./, "");
  const cmd = `edgefab.wiki.${key}`;
  const menu = (pkg.contributes.menus["view/title"] ?? []).find((m) => m.command === cmd && m.when === `view == ${v.id}` && m.group === "navigation@9");
  check(!!w.WikiPages[key] && !!menu && pkg.contributes.commands.some((c) => c.command === cmd), `${v.id}: a page (${w.WikiPages[key]}) and its button`);
}

// EDGEkit's side bar header: its proposed menu is put in when packaging, never in the source, where F5 shows an error.
const repo = path.resolve(ext, "../..");
const flow = fs.readFileSync(path.join(repo, ".github/workflows/release.yml"), "utf8");
check(!("viewContainer/title" in pkg.contributes.menus) && !pkg.enabledApiProposals, "package.json has neither viewContainer/title nor enabledApiProposals");
check(/HeaderBook = "edgefab\.wiki"/.test(fs.readFileSync(path.join(repo, "tools/package-extension.mjs"), "utf8")) && pkg.contributes.commands.some((c) => c.command === "edgefab.wiki") && pkg.contributes.viewsContainers.activitybar[0].id === "edgefab", "the packaging tool's header book is a command EDGEfab has, in its own container");
check(/vsce publish --packagePath "\$\{VSIX\}"/.test(flow) && /ovsx publish "\$\{OPENVSX:-\$\{VSIX\}\}"/.test(flow), "the Marketplace gets the plain copy, Open VSX EDGEkit's");

// Every page and heading the buttons can open, from the source, on the live wiki.
const src = fs.readFileSync(path.join(ext, "src/wikiPages.ts"), "utf8");
const pages = [...new Set([...src.matchAll(/"((?:edgefab\/)?[a-z-]+\.html(?:#[a-z0-9-]+)?)"/g)].map((m) => m[1]))];
const base = "https://edgemodders.ai/wiki/";
for (const p of pages) {
  const [file, anchor] = p.split("#");
  const r = await fetch(base + file).catch(() => undefined);
  const html = r?.ok ? await r.text() : "";
  check(!!r?.ok && (!anchor || html.includes(`id="${anchor}"`)), `${p} ${r ? (r.ok ? (anchor && !html.includes(`id="${anchor}"`) ? "(no such heading)" : "") : `(${r.status})`) : "(no answer)"}`);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
