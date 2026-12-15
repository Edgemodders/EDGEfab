// The Shadow Box app run against a stand-in for the rednode package, without the game: every button pressed, what it
// asked of the game noted. It finds a wrong call, a camera or lamp that isn't aimed at the object, and anything not
// given back; what shows on the screen is the game's test (docs/testing.md, "SB0").
// Usage: node tools/app-check.mjs [--verbose]
import { registerHooks } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const verbose = process.argv.includes("--verbose");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-shadowbox-check-"));
let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- the stand-in ------------------------------------------------------------------------------------------------------
const state = { calls: [], spawned: new Map(), next: 100, paused: false, hour: [14, 23, 0], active: "V", lumen: null, buttons: new Map(), lines: [], status: "" };
const note = (c) => state.calls.push(c);
const component = (name, owner) => ({
  Activate: async () => void (state.active = name),
  Deactivate: async () => void (state.active = "none"),
  SetFOV: async () => undefined,
  IsOn: async () => true,
  SetIntensity: async (x) => void (state.lumen = x),
  owner,
});
const v = { GetWorldPosition: async () => ({ X: 100, Y: 200, Z: 20, W: 1 }), GetFPPCameraComponent: async () => component("V") };
const time = {
  SetPausedState: async (on, source) => (note(`pause ${on} ${source}`), void (state.paused = on)),
  IsPausedState: async () => state.paused,
  GetGameTime: async () => ({ h: state.hour[0], m: state.hour[1] }),
  SetGameTimeByHMS: async (h, m, s) => void (state.hour = [h, m, s]),
};
globalThis.__rednode = {
  pkg: { dataDir },
  game: { instance: {} },
  api: {
    GetPlayer: async () => v,
    $new: async (type, props) => ({ type, ...props, ...component(props.name) }),
    $static: async (cls, fn, t) => (fn === "Hours" ? t.h : t.m),
    GameInstance: { GetTimeSystem: async () => time },
  },
  world: {
    spawn: async (o) => {
      const hash = String(state.next++);
      const e = { id: { hash }, o, at: o.position, q: o.orientation };
      state.spawned.set(hash, e);
      const names = (o.components ?? []).map((c) => c.name);
      return { id: e.id, entity: { FindComponentByName: async (n) => (names.includes(n) || (n === "lamp" && /lamp/.test(o.template ?? "")) ? component(n, hash) : null) } };
    },
    move: async (id, at, q) => {
      const e = state.spawned.get(id.hash);
      if (e) Object.assign(e, { at, q: q ?? e.q });
      return !!e;
    },
    remove: async (id) => state.spawned.delete(id.hash),
    entity: async () => null,
    spawned: () => [...state.spawned.values()],
  },
  ui: {
    list: () => ({ push: (l) => (state.lines.push(l), verbose && console.log("     |", l)) }),
    text: () => ({ set: (o) => void (state.status = o.text) }),
    button: (label, fn) => void state.buttons.set(label, fn),
    select: (label, options, o) => void state.buttons.set(label, o.onChange),
    heading: () => undefined,
    row: () => undefined,
    window: () => undefined,
  },
};
registerHooks({
  resolve: (s, c, next) => (s === "rednode" ? { url: "stand-in:rednode", shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === "stand-in:rednode" ? { format: "module", shortCircuit: true, source: "export const { pkg, game, api, world, ui } = globalThis.__rednode;" } : next(u, c)),
});
console.log = verbose ? console.log : ((real) => (...a) => (typeof a[0] === "string" && /^(ok |FAIL|all|\d+ check)/.test(a[0]) ? real(...a) : undefined))(console.log);

const press = async (label, ...a) => {
  if (!state.buttons.has(label)) throw new Error(`no button ${label}`);
  const before = state.lines.length;
  await state.buttons.get(label)(...a);
  return state.lines.slice(before).join("\n");
};
const find = (test) => [...state.spawned.values()].find((e) => test(e.o));
/** How far off, in degrees, an entity's forward (+Y) is from a point. */
const off = (e, to) => {
  const { i, j, k, r } = e.q;
  const f = [2 * (i * j - k * r), 1 - 2 * (i * i + k * k), 2 * (j * k + i * r)];
  const d = [to.x - e.at.x, to.y - e.at.y, to.z - e.at.z];
  return (Math.acos(Math.min(1, (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / Math.hypot(...d))) * 180) / Math.PI;
};

try {
  const mod = () => import(`${pathToFileURL(path.join(here, "../app/mod.mjs")).href}?${Math.random()}`);
  await mod();
  check("asks for the box before anything else", /open the box first/.test(await press("Turn 45°")));
  await press("Open the Box");
  const room = find((o) => /room/.test(o.template ?? "")), lamp = find((o) => /lamp/.test(o.template ?? "")), cam = find((o) => o.components), car = find((o) => /night_rider/.test(o.record ?? ""));
  check("a room 40 m above V, a lamp, a camera and the car", room?.at.z === 60 && room.at.x === 100 && !!lamp && !!cam && !!car);
  const middle = { x: 100, y: 200, z: 60.7 };
  check("the camera looks at the object", off(cam, middle) < 0.01, `${off(cam, middle).toFixed(3)}° off`);
  check("the lamp shines on it", off(lamp, middle) < 0.01, `${off(lamp, middle).toFixed(3)}° off`);
  check("the view is the box's camera", state.active === "edgefab_shadowbox_camera");
  for (const b of ["View Left", "Higher", "Higher", "Closer", "View Right", "View Right", "Lower", "Farther", "Farther", "Farther", "Lamp Round 45°"]) await press(b);
  const inside = (e) => Math.abs(e.at.x - 100) < 6.9 && Math.abs(e.at.y - 200) < 6.9 && e.at.z > 60 && e.at.z < 67;
  check("moved about, both still in the room and aimed", inside(cam) && inside(lamp) && off(cam, middle) < 0.01 && off(lamp, middle) < 0.01);
  await press("Turn 45°");
  check("the object turned about its middle", Math.abs(2 * Math.atan2(car.q.k, car.q.r) - Math.PI / 4) < 1e-6 && car.at.x === 100);
  await press("Noon");
  await press("Midnight");
  check("the hour set", state.hour.join(":") === "0:0:0");
  await press("20,000 lm");
  check("the lamp brighter", state.lumen === 20000);
  await press("Stop Time");
  check("time stopped, under a name of its own", state.paused && state.calls.includes("pause true EDGEfabShadowBox"));
  await press("Object", "2");
  await press("Put This Object In");
  check("another object in its place, in stopped time", !!find((o) => /barrel/.test(o.mesh ?? "")) && !find((o) => /night_rider/.test(o.record ?? "")));
  await press("Give Everything Back");
  check("given back: the view, time, the hour, nothing left", state.active === "V" && !state.paused && state.hour.join(":") === "14:23:0" && !state.spawned.size && !fs.existsSync(path.join(dataDir, "open.json")), `${state.active}, ${state.hour.join(":")}, ${state.spawned.size} left`);
  // A crash with the box open and time stopped: the next start puts it back.
  await press("Object", "0");
  await press("Open the Box");
  await press("Stop Time");
  await press("Noon");
  state.buttons.clear();
  await mod();
  await new Promise((r) => setTimeout(r, 50));
  check("after a crash, the next start gives it back", state.active === "V" && !state.paused && state.hour.join(":") === "14:23:0" && !fs.existsSync(path.join(dataDir, "open.json")), `${state.active}, paused ${state.paused}, ${state.hour.join(":")}`);
  check("nothing failed that shouldn't", state.lines.filter((l) => /FAILED/.test(l)).length === 1, state.lines.filter((l) => /FAILED/.test(l)).slice(1).join(" | "));
} finally {
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
