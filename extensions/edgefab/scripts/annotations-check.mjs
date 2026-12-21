// EDGEfab #12: every MCP tool carries annotations, so Codex asks only before calls that can reach a paid service.
// Starts the built server (packages/edgefab-mcp/dist/server.cjs), lists its tools and checks each one's group.
// Run: node extensions/edgefab/scripts/annotations-check.mjs (after npm run build in packages/edgefab-mcp).

import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, "../../../packages/edgefab-mcp");
const require = createRequire(path.join(pkg, "package.json"));
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

const reads = ["fab_desk", "fab_library", "fab_character_list", "fab_character_creator", "fab_character_wardrobe"];
const outside = ["fab_picture", "fab_make", "fab_tripo"];

const client = new Client({ name: "annotations-check", version: "1" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], stderr: "ignore" }));
const { tools } = await client.listTools();
await client.close();

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${what}`);
  if (!ok) failed++;
};
check(tools.length >= 16, `${tools.length} tools listed`);
for (const t of tools) {
  const a = t.annotations ?? {};
  const want = reads.includes(t.name)
    ? { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
    : outside.includes(t.name)
      ? { readOnlyHint: false, destructiveHint: false, openWorldHint: true }
      : { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const same = Object.entries(want).every(([k, v]) => a[k] === v);
  const asks = !(a.readOnlyHint === true || (a.destructiveHint === false && a.openWorldHint === false));
  check(same, `${t.name}: ${JSON.stringify(a)}; Codex ${asks ? "asks" : "runs it"}`);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
