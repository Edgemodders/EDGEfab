// Bundles the extension (CommonJS, VS Code's module loader), the core on its own (for the smoke test and other
// Node tools) and the MCP server. Everything is bundled, glTF-Transform and its WebAssembly helpers included, so
// the extension ships with no node_modules. `node esbuild.mjs --watch` rebuilds on change.
import * as esbuild from "esbuild";
import { inlineMikktspace, noSharp, shadowBoxApp } from "../../tools/build/plugins.mjs";
import * as fs from "node:fs";

const watch = process.argv.includes("--watch");
const mcpVersion = JSON.parse(fs.readFileSync("../../packages/edgefab-mcp/package.json", "utf8")).version;
const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;

// With --edgemat <checkout>, EDGEmat's core comes from that checkout's source (only read) in place of the npm package:
// to try what isn't released yet, such as Match Materials before edgemat-core 0.6. Never for a release.
const at = process.argv.indexOf("--edgemat");
// EDGEFAB_EDGEMAT names it too, for a test package: vsce runs the plain build itself.
const checkout = at > 0 ? process.argv[at + 1] : process.env.EDGEFAB_EDGEMAT;
const edgemat = checkout ? fs.realpathSync(`${checkout}/extensions/edgemat/src/core/index.ts`) : undefined;
if (edgemat) console.log(`EDGEmat's core from ${edgemat}: a development build`);

const common = { bundle: true, platform: "node", format: "cjs", target: "node20", sourcemap: true, logLevel: "info", plugins: [noSharp, inlineMikktspace, shadowBoxApp], ...(edgemat ? { alias: { "@edgemodders/edgemat-core": edgemat } } : {}) };

const builds = [
  { ...common, entryPoints: ["src/extension.ts"], outfile: "dist/extension.js", external: ["vscode"], define: { __VERSION__: JSON.stringify(version) } },
  { ...common, entryPoints: ["src/core/index.ts"], outfile: "dist/core.js" },
  // The MCP server ships inside the extension (src/mcp.ts copies it to a fixed path and registers it), built as
  // packages/edgefab-mcp builds it, with the MCP SDK bundled in, so any Node 20 runs it.
  { ...common, entryPoints: ["../../packages/edgefab-mcp/src/server.ts"], outfile: "dist/mcp/edgefab-mcp.cjs", define: { __VERSION__: JSON.stringify(mcpVersion) }, banner: { js: "#!/usr/bin/env node" } },
  // The Fit on Body tab's page: three.js, for the editor's browser.
  { bundle: true, platform: "browser", format: "iife", target: "es2022", minify: true, sourcemap: true, logLevel: "info", entryPoints: ["webview/fit.ts"], outfile: "dist/fit.js" },
];


if (watch) {
  const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
  await Promise.all(contexts.map((c) => c.watch()));
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
}
