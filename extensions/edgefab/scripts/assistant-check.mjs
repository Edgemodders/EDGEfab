// F3d, assistants in Blender (docs/testing.md, "F3d: Assistants in Blender", part A): a crate on a scratch Desk opened
// in Blender's window as Edit in Blender opens it (openInBlender, as the extension and fab_edit 'open' do), with a
// stand-in for an assistant driving that Blender through a Blender MCP server (scripts/assistant-fixture.py: timers,
// the data API, bpy.ops.wm.save_mainfile). It checks it is in the prop's file, adds a handle on each side, then makes
// three slips (a badge left floating; everything twice as big and far too fine; a part without UVs). Each save must
// come back with EDGEfab's checks, and the record an assistant reads (fab_edit 'last') must say so, through the built
// MCP server too. Opens a Blender window for a minute or two.
// Usage (after npm run build): node scripts/assistant-check.mjs [--blender <blender.exe>]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-assistant-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const assistantLog = path.join(data, "assistant.jsonl");
process.env.EDGEFAB_ASSISTANT_LOG = assistantLog; // Blender inherits it
const core = require("../dist/core.js");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

const blender = await core.findBlender(opt("--blender"));
check("Blender found", !!blender, blender ?? "install Blender or pass --blender");
if (!blender) process.exit(1);

const src = path.join(data, "src");
execFileSync(blender, ["--background", "--factory-startup", "--python", path.join(here, "blender-fixture.py"), "--", src], { stdio: "ignore", windowsHide: true });
const made = await core.makeModel({ from: "file", file: path.join(src, "crate.blend") }, { version: "check", blender });
const raw = path.join(made.folder, "source", "raw", made.name);
const partsOf = () => (core.readPrepared(raw)?.parts ?? []).map((p) => p.name).sort();
console.log(`     ${made.name}: ${partsOf().join(", ")}, ${made.prepared.size.height.toFixed(2)} m`);
check("nothing to report before any save", core.lastEdit(made.folder) === undefined);

const taken = [];
const failures = [];
const lines = [];
const t0 = Date.now();
let blend;
const exited = new Promise((resolve) => {
  core
    .openInBlender(made.folder, {
      version: "check",
      blender,
      alsoRun: [path.join(here, "assistant-fixture.py")],
      onTaken: (r) => taken.push(r),
      onFailed: (m) => failures.push(m),
      onExit: resolve,
      log: (l) => lines.push(l),
    })
    .then((s) => (blend = s.blend))
    .catch((e) => {
      check("Blender opened", false, e.message);
      resolve();
    });
});
const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), 10 * 60_000));
check("Blender closed by itself", (await Promise.race([exited, timeout])) !== "timeout", `${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (let i = 0; i < 100 && taken.length + failures.length < 5; i++) await new Promise((r) => setTimeout(r, 200));
console.log(lines.map((l) => `     ${l}`).join("\n"));

const steps = Object.fromEntries((fs.existsSync(assistantLog) ? fs.readFileSync(assistantLog, "utf8").trim().split("\n") : []).filter(Boolean).map((l) => JSON.parse(l)).map((s) => [s.step, s]));
for (const s of Object.values(steps)) if (s.error) check(`the assistant's step ${s.step} ran`, false, s.error);
const said = (s) => (s?.last ? [...s.last.said, ...s.last.checks.map((c) => `Check: ${c}`)].join(" ") : "no record");

check("the assistant is in the prop's Blender file (bpy.data.filepath is fab_edit's `blend`)", steps.check?.file_ok === true && path.resolve(steps.check.filepath).toLowerCase() === path.resolve(blend ?? "").toLowerCase(), steps.check?.filepath);

const h = steps.handles?.last;
console.log(`     handles: ${said(steps.handles)} (${steps.handles?.seconds} s)`);
check("handles: taken, one new part for both (one material)", h?.taken === true && h.parts.added.length === 1 && /^handle/.test(h.parts.added[0]), h?.parts?.added?.join(", "));
check("handles: no checks (they touch the sides, same size)", h?.checks?.length === 0, h?.checks?.join(" "));

const b = steps.badge?.last;
console.log(`     badge: ${said(steps.badge)} (${steps.badge?.seconds} s)`);
check("badge: taken, a new part", b?.taken === true && b.parts.added.includes("badge"), b?.parts?.added?.join(", "));
check("badge: checked as not touching the rest, with how far", b?.checks?.length === 1 && /^badge doesn't touch the rest: it is \d+ cm from /.test(b.checks[0]), b?.checks?.join(" "));

const f = steps.toofine?.last;
console.log(`     toofine: ${said(steps.toofine)} (${steps.toofine?.seconds} s)`);
check("too fine for the game: refused in plain words, naming the part", f?.taken === false && /^Part body is too detailed for the game: [\d,]+ vertices, and the game takes 65,535 per part\./.test(f.said.join(" ")), f?.said?.join(" "));
check("too fine: the prop as it was (the badge still there)", partsOf().includes("badge"));

const g = steps.big?.last;
console.log(`     big: ${said(steps.big)} (${steps.big?.seconds} s)`);
check("big: taken", g?.taken === true);
check("big: checked as twice the size", g?.checks?.some((c) => /2\.00 times what it was/.test(c)), g?.checks?.join(" "));
check("big: checked as far heavier", g?.checks?.some((c) => /times the triangles it had at full detail/.test(c)), g?.checks?.join(" "));
check("big: the badge, apart before, isn't checked again", !g?.checks?.some((c) => /^badge/.test(c)));
const partsAfterBig = partsOf();

const n = steps.nouv?.last;
console.log(`     nouv: ${said(steps.nouv)} (${steps.nouv?.seconds} s)`);
check("no UVs: refused, recorded for the assistant with why", n?.taken === false && /UV/i.test(n.said.join(" ")), n?.said?.join(" "));
check("no UVs: the prop as it was after the last save taken", partsOf().join() === partsAfterBig.join() && !partsOf().includes("sticker"), partsOf().join(", "));
check("the extension's side heard the same: 3 taken, 2 refused", taken.length === 3 && failures.length === 2, `${taken.length} taken, ${failures.length} refused`);
check("each taken save carries its checks (EditResult.checks)", taken.length === 3 && taken[0].checks.length === 0 && taken[1].checks.length === 1 && taken[2].checks.length >= 2);

const last = core.lastEdit(made.folder);
check("lastEdit: the refused save, nothing waiting", last?.taken === false && last.waiting === false);

// Through the built MCP server, as an assistant asks.
const server = path.resolve(here, "../../../packages/edgefab-mcp/dist/server.cjs");
const transport = new StdioClientTransport({ command: process.execPath, args: [server], env: { ...process.env, EDGEFAB_DATA: data, EDGE_LIBRARY_CONFIG: path.join(data, "library.json") }, stderr: "ignore" });
const client = new Client({ name: "assistant-check", version: "1" });
await client.connect(transport);
const call = async (a) => {
  const r = await client.callTool({ name: "fab_edit", arguments: a });
  const text = r.content?.[0]?.text ?? "";
  return { error: !!r.isError, text, json: r.isError ? undefined : JSON.parse(text) };
};
const tools = await client.listTools();
const edit = tools.tools.find((t) => t.name === "fab_edit");
check("fab_edit offers 'last' and tells an assistant with a Blender MCP server what to do", edit?.inputSchema?.properties?.action?.enum?.includes("last") && /Blender MCP server/.test(edit.description) && /bpy\.data\.filepath/.test(edit.description) && /save_mainfile/.test(edit.description));
let r = await call({ prop: made.name, action: "last" });
check("fab_edit 'last': refused, why, the Blender file to check against", !r.error && r.json.taken === false && /UV/i.test(r.json.said.join(" ")) && /Refused/.test(r.json.note) && path.basename(r.json.blend) === "edit.blend", r.text.slice(0, 300));
// A save after the record: still being taken (or nothing watching).
const saved = path.join(raw, "edit_saved.glb");
const later = new Date(Date.now() + 5000);
fs.utimesSync(saved, later, later);
r = await call({ prop: made.name, action: "last" });
check("fab_edit 'last' after a newer save: waiting, and says so", !r.error && r.json.waiting === true && /isn't watching|being taken/.test(r.json.note), r.json?.note);
await core.undoEdit(made.folder, { version: "check" });
r = await call({ prop: made.name, action: "last" });
check("after Undo Blender Edits: no save to report", !r.error && r.json.none === true && !fs.existsSync(path.join(raw, "edit_last.json")), r.text.slice(0, 200));
check("after Undo: the crate's own parts", partsOf().join() === made.prepared.parts.map((p) => p.name).sort().join(), partsOf().join(", "));
await client.close();

console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${data})`);
process.exit(failed ? 1 : 0);
