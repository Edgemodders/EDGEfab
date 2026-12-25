// Finds, on Windows, the places in EDGEfab's source that would go wrong on Linux (EDGEfab #14): a path with a
// backslash given to path.join, resolve, basename or dirname, which only Windows takes as folders. Load it into any
// check; the places it met are added to the file PATHWATCH names, one per line: call|file:line|the path.
//   PATHWATCH=out.log NODE_OPTIONS="--enable-source-maps --require=./scripts/pathwatch.cjs" node scripts/gameprop-check.mjs
// It also lists path.relative with a backslash in its answer: right on both systems unless the answer is taken for a
// game path or split at "\\". So read each line; an entry is a place to look at, not a fault. Slow: it reads a stack
// for every such call.
const p = require("node:path");
const fs = require("node:fs");

// On Windows path.win32 is path itself; path.win32 is the right call for a game path, so it stays unwatched.
p.win32 = { ...p };

const real = { join: p.join, resolve: p.resolve, basename: p.basename, dirname: p.dirname, relative: p.relative, isAbsolute: p.isAbsolute };
const seen = new Map();
let busy = false;

function note(call, value) {
  if (busy) return;
  busy = true;
  try {
    const line = (new Error().stack || "").split("\n").slice(3).find((x) => !/node:|pathwatch|node_modules/.test(x));
    const at = line?.match(/\(?((?:[A-Z]:|file:).*?):(\d+):(\d+)\)?$/);
    if (!at || !/[\\/]src[\\/]/.test(at[1])) return;
    const key = `${call}|${at[1].replace(/^file:\/+/, "").replace(/\\/g, "/")}:${at[2]}`;
    if (!seen.has(key)) seen.set(key, String(value).slice(0, 110));
  } finally {
    busy = false;
  }
}
const mixed = (a) => typeof a === "string" && a.includes("\\") && !real.isAbsolute(a);

for (const call of ["join", "resolve"])
  p[call] = (...a) => {
    if (a.some(mixed)) note(call, a.filter(mixed).join(" , "));
    return real[call](...a);
  };
for (const call of ["basename", "dirname"])
  p[call] = (a, ...rest) => {
    if (mixed(a)) note(call, a);
    return real[call](a, ...rest);
  };
p.relative = (a, b) => {
  const r = real.relative(a, b);
  if (r.includes("\\")) note("relative", r);
  return r;
};

process.on("exit", () => {
  if (seen.size && process.env.PATHWATCH) fs.appendFileSync(process.env.PATHWATCH, [...seen].map(([k, v]) => `${k}|${v}`).join("\n") + "\n");
});
