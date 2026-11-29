// F3c, Edit in Blender in Blender's own window (docs/testing.md, "F3c: Edit in Blender", part A): the session as
// the extension runs it (openInBlender), on a crate on a scratch Desk, with a timer in Blender standing in for the
// modder: twice, it raises the lid and saves (Ctrl+S), then Blender quits. Each save must come back onto the Desk.
// Opens a Blender window for a few seconds.
// Usage (after npm run build): node scripts/edit-window-check.mjs [--blender <blender.exe>]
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
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-edit-window-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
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

// The modder, by timer: the lid up 2 cm and a save, twice, then quit.
const modder = path.join(data, "modder.py");
fs.writeFileSync(
  modder,
  `import bpy
steps = ["save", "save", "quit"]
def step():
    what = steps.pop(0)
    if what == "save":
        bpy.data.objects["lid"].location.z += 0.02
        bpy.ops.wm.save_mainfile()
        return 3.0
    bpy.ops.wm.quit_blender()
    return None
bpy.app.timers.register(step, first_interval=4.0)
`,
);

const taken = [];
const failures = [];
const lines = [];
const t0 = Date.now();
const exited = new Promise((resolve) => {
  core
    .openInBlender(made.folder, {
      version: "check",
      blender,
      alsoRun: [modder],
      onTaken: (r) => taken.push(r),
      onFailed: (m) => failures.push(m),
      onExit: resolve,
      log: (l) => lines.push(l),
    })
    .then((s) => check("a new Blender file started from the prop", s.started && !s.stale))
    .catch((e) => {
      check("Blender opened", false, e.message);
      resolve();
    });
});
const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), 3 * 60_000));
check("Blender closed by itself", (await Promise.race([exited, timeout])) !== "timeout", `${((Date.now() - t0) / 1000).toFixed(1)} s`);
// The last save may still be being taken when Blender quits.
for (let i = 0; i < 100 && taken.length + failures.length < 2; i++) await new Promise((r) => setTimeout(r, 200));
console.log(lines.map((l) => `     ${l}`).join("\n"));
check("Blender said it started the file and saved twice", lines.some((l) => l.startsWith("EDGEfab: started")) && lines.filter((l) => l.startsWith("EDGEfab: saved")).length === 2);
check("both saves came back to the Desk", taken.length === 2 && !failures.length, `${taken.length} taken${failures.length ? `; ${failures.join(" ")}` : ""}`);
if (taken.length) console.log(`     ${taken.at(-1).said.join(" ")}`);
const raw = path.join(made.folder, "source", "raw", made.name);
const record = core.editState(made.folder).record;
check("the record counts both saves", record?.saves === 2, `${record?.saves}`);
check("the lid 4 cm up in the end (the model 4 cm taller)", taken.length === 2 && Math.abs(taken[1].prepared.size.height - made.prepared.size.height - 0.04) < 0.002, taken.length ? `${made.prepared.size.height.toFixed(3)} → ${taken.at(-1).prepared.size.height.toFixed(3)} m` : "");
check("the Blender file kept, Undo ready", fs.existsSync(path.join(raw, "edit.blend")) && core.editState(made.folder).edited);

console.log(`\n${failed ? `${failed} failed` : "all passed"} (scratch: ${data})`);
process.exit(failed ? 1 : 0);
