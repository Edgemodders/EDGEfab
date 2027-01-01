// Checks that REDbridge ends when nobody uses it and starts again at the next call, and that EDGEfab answers REDcode's
// Stop REDbridge (EDGEfab #15). With a stand-in for REDbridge and a folder of its own, a few seconds; --real then does the
// rest once with a real REDbridge, whose process must go and come back.
// Usage: node scripts/bridge-rest-check.mjs [--real]   (run `npm run build` here first)
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const core = createRequire(import.meta.url)(path.join(here, "..", "dist", "core.js"));
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const state = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-rest-"));
let started = 0, stopped = 0, slow = 0;
const clients = [];
const make = (more = {}) =>
  new core.RestingBridge({
    start: async () => {
      const n = ++started;
      const client = { n, running: true, stop: () => { client.running = false; stopped++; } };
      clients.push(client);
      return { client, call: async (method) => { if (slow) await wait(slow); return method === "cr2w.open" ? { doc: "d1" } : { n, method }; } };
    },
    pid: (c) => 1000 + c.n,
    where: "assistant",
    stateDir: state,
    idleMs: 400,
    quietMs: 40,
    ...more,
  });

/** Asks as REDcode does, and gives the answers. */
let asks = 0;
async function ask(at = new Date().toISOString()) {
  const id = `${process.pid}-${++asks}`, dir = path.join(state, "free", id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(state, "free-request.json");
  fs.writeFileSync(`${file}.part`, JSON.stringify({ id, at, pid: 1 }));
  fs.renameSync(`${file}.part`, file);
  await wait(250);
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ f, ...JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }));
}

try {
  const b = make();
  check(started === 0 && b.free(0) === "off", "nothing starts before the first call");
  const both = await Promise.all([b.call("a"), b.call("b")]);
  check(started === 1 && both.every((r) => r.n === 1), "two calls at once start one REDbridge");
  await wait(150);
  await b.call("c");
  await wait(200);
  check(stopped === 0, "a call puts its rest off");
  await wait(350);
  check(stopped === 1, "it ends after its idle time");
  check((await b.call("d")).n === 2, "the next call starts it again");

  slow = 600;
  const long = b.call("long");
  await wait(150);
  check(stopped === 1 && (await ask())[0]?.result === "busy", "a call longer than the idle time keeps it, and Stop REDbridge hears \"busy\"");
  await long;
  slow = 0;

  await b.call("cr2w.open");
  await wait(550);
  check(stopped === 1, "an open document keeps it awake");
  const doc = await ask();
  check(doc.length === 1 && doc[0].result === "documents", "Stop REDbridge hears \"documents\"");
  await b.call("cr2w.close", { doc: "d1" });
  await wait(60);
  const freed = await ask();
  check(freed.length === 1 && freed[0].f === "1002.json" && freed[0].pid === 1002 && freed[0].tool === "EDGEfab" && freed[0].where === "assistant" && freed[0].result === "freed", `Stop REDbridge frees it: ${JSON.stringify(freed[0])}`);
  check(stopped === 2 && (await ask()).length === 0, "with none running it says nothing");
  await b.call("e");
  await wait(60);
  check((await ask(new Date(Date.now() - 60_000).toISOString())).length === 0 && stopped === 2, "an old request is left alone");

  clients.at(-1).running = false;
  check((await b.call("f")).n === 4, "one that ended by itself is started again");
  b.stop();
  check(stopped === 4 || stopped === 3, "stop() ends it with the server");
  const before = started;
  const bad = make({ start: async () => { throw new Error("no REDbridge"); } });
  await bad.call("x").then(() => check(false, "a start that fails says so"), (e) => check(e.message === "no REDbridge" && bad.free(0) === "off", "a start that fails says so, and the next call tries again"));
  check(started === before, "and nothing is left running");

  if (process.argv.includes("--real")) {
    const r = new core.RestingBridge({ start: () => core.startBridge(), pid: core.bridgePid, stateDir: state, idleMs: 60_000, quietMs: 0 });
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    const pidNow = () => core.bridgePid(r.client);
    await r.call("archive.search", { query: "barrel_drum_a", limit: 1 });
    const first = pidNow();
    const told = await ask();
    await wait(1000);
    check(told[0]?.pid === first && told[0].result === "freed" && !alive(first), `a real REDbridge (${first}) ends when asked`);
    const found = await r.call("archive.search", { query: "barrel_drum_a", limit: 1 });
    check(found.items.length === 1 && pidNow() !== first && alive(pidNow()), "and another finds the same file at the next call, the game loaded");
    const last = pidNow();
    r.stop();
    await wait(1000);
    check(!alive(last), "nothing is left running");
  }
} finally {
  // The folder this run made.
  fs.rmSync(state, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
