// The Shadow Box run against a stand-in for the rednode package, without the game: its service called as a package, an
// assistant and a tool on the PC call it (the tool through the real client and a stand-in for REDnode's editor channel),
// the page's messages sent, and what was asked of the game noted. It finds a wrong call, a camera or lamp that isn't
// aimed at the object, and anything not given back; what shows on the screen is the game's test (docs/testing.md, "SB1").
// Usage: node tools/app-check.mjs [--verbose] [--rednode <REDnode's checkout>, to read the service as REDnode does]
import { createRequire, registerHooks } from "node:module";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "../app");
const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shadowbox-check-"));
const dataDir = path.join(tmp, "data");
let failed = 0;
const print = console.log;
const check = (what, ok, detail = "") => {
  print(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
if (!verbose) console.log = () => undefined;

// ---- the stand-in ------------------------------------------------------------------------------------------------------
// The app runs from a copy with an archive in it, as make-assets.mjs lays it out.
const appDir = path.join(tmp, "shadow-box");
fs.cpSync(app, appDir, { recursive: true });
fs.writeFileSync(path.join(appDir, "edge_shadowbox.archive"), "stand-in");

const g = { calls: [], spawned: new Map(), next: 100, paused: false, active: "V", tier: 1, lumen: null, color: null, solo: false, posts: [], events: [], caller: null, allowArchives: true, restricted: new Set(), state: { connected: true, menu: false, mainMenu: false, world: true, overlay: "passive" }, refuseSpawn: null };
const on = { channel: [], state: [], respawn: [] };
const component = (name) => ({
  Activate: async () => void (g.active = name),
  Deactivate: async () => void (g.active = "none"),
  SetFOV: async (x) => void (g.fov = x),
  SetIntensity: async (x) => void (g.lumen = x),
  SetAngles: async (inner, outer) => void (g.angles = [inner, outer]),
  SetColor: async (c) => void (g.color = c),
});
const sound = { SfxVolume: 80, DialogueVolume: 90, CarRadioVolume: 70, RadioportVolume: 60, MusicVolume: 50 };
const board = { GetInt: async () => g.tier, SetInt: async (_id, x) => void (g.tier = x) };
const v = { GetWorldPosition: async () => ({ X: 100, Y: 200, Z: 20, W: 1 }), GetFPPCameraComponent: async () => component("V"), GetEntityID: async () => ({ hash: "1" }) };
globalThis.__rednode = {
  pkg: { dataDir, dir: appDir },
  game: { instance: {}, state: async () => ({ ...g.state }), onState: (h) => (on.state.push(h), h({ ...g.state })) },
  api: {
    GetPlayer: async () => v,
    GetAllBlackboardDefs: async () => ({ $get: async () => ({ $get: async () => "SceneTier" }) }),
    $new: async (type, props) => ({ type, ...props, ...component(props.name) }),
    // V's restrictions (GameplayRestriction.NoCombat, NoMovement), by the overloads box.mjs names.
    $static: async (cls, fn, target, id) => {
      if (cls !== "StatusEffectHelper" || target !== v) throw new Error(`unexpected ${cls}.${fn}`);
      if (fn === "ApplyStatusEffect;GameObjectTweakDBIDFloat") return void g.restricted.add(id);
      if (fn === "RemoveStatusEffect;GameObjectTweakDBIDUint32") return void g.restricted.delete(id);
      throw new Error(`unexpected ${cls}.${fn}`);
    },
    GameInstance: {
      GetTimeSystem: async () => ({ SetPausedState: async (x, source) => (g.calls.push(`pause ${x} ${source}`), void (g.paused = x)) }),
      GetBlackboardSystem: async () => ({ GetLocalInstanced: async () => board }),
      GetSettingsSystem: async () => ({ GetVar: async (group, name) => (group === "/audio/volume" && name in sound ? { GetValue: async () => sound[name], SetValue: async (x) => void (sound[name] = x) } : null) }),
    },
  },
  archives: {
    reload: async (files) => {
      if (!g.allowArchives) throw new Error('rednode: "shadow-box" may not swap archives yet');
      g.calls.push(`reload ${files.map((f) => path.basename(f)).join(",")}`);
      return { reloaded: files, failed: files.filter((f) => /broken/.test(f)).map((file) => ({ file, why: "not an archive" })), ms: 1 };
    },
  },
  world: {
    spawn: async (o) => {
      if (g.refuseSpawn?.(o)) throw new Error("it was not in the world after 10 s");
      g.onSpawn?.(o);
      const hash = String(g.next++);
      g.spawned.set(hash, { id: { hash }, o, at: o.position, q: o.orientation, paused: g.paused });
      const names = (o.components ?? []).map((c) => c.name);
      return { id: { hash }, entity: { FindComponentByName: async (n) => (names.includes(n) || (n === "lamp" && /lamp/.test(o.template ?? "")) ? component(n) : null) } };
    },
    move: async (id, at, q) => {
      await new Promise((r) => setTimeout(r, 2));
      g.moves = (g.moves ?? 0) + 1;
      const e = g.spawned.get(id.hash);
      if (e) Object.assign(e, { at, q: q ?? e.q });
      return !!e;
    },
    remove: async (id) => g.spawned.delete(id.hash),
    entity: async () => null,
    spawned: () => [...g.spawned.values()],
    onRespawn: (h) => on.respawn.push(h),
  },
  ui: {
    solo: async (x) => {
      g.solo = x;
      if (!x) g.pinsHidden = false; // REDnode gives them back when solo ends, however it ends
    },
    // REDnode 0.102.2's (#75), with the take: an older REDnode has none.
    get hidePins() {
      return g.takes ? async (x) => (g.pinsHidden = x) : undefined;
    },
    // REDnode 0.102.0's take (#73), only while g.takes is on (an older REDnode has none): interactive mode as a
    // package's change, and the mode from before given back.
    get takeMouse() {
      if (!g.takes) return undefined;
      return async (take) => {
        g.calls.push(`takeMouse ${take}`);
        if (take && g.refuseTake) return false; // no Solo permission: REDnode says no, the reason in its log
        if (take) {
          g.modeBefore = g.state.overlay;
          g.taken = true;
          g.state = { ...g.state, overlay: "interactive", overlayBy: "package" };
        } else {
          g.taken = false;
          g.state = { ...g.state, overlay: g.modeBefore ?? "passive", overlayBy: "package" };
        }
        // The plugin's mode event comes after the call answers.
        const now = { ...g.state };
        setTimeout(() => {
          for (const h of on.state) h(now);
        }, 1);
        return true;
      };
    },
  },
  channel: { post: (d) => g.posts.push(d), on: (h) => on.channel.push(h) },
  // The wheels' sizes, as the game's records have them: Vehicle.x is one TweakDB hasn't got.
  tweakdb: {
    record: async (id) => {
      if (id === "Vehicle.broken") throw new Error("no answer");
      const r = { "Vehicle.v_sport2_quadra_type66_player": 0.4, "Vehicle.av_x": 0.34 }[id];
      return r ? { VehWheelDimensionsSetup: async () => ({ FrontPreset: async () => ({ TireRadius: async () => r - 0.02 }), BackPreset: async () => ({ TireRadius: async () => r }) }) } : null;
    },
  },
  service: { caller: () => g.caller, emit: (name, data) => g.events.push({ name, data }) },
};
registerHooks({
  resolve: (s, c, next) => (s === "rednode" ? { url: "stand-in:rednode", shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === "stand-in:rednode" ? { format: "module", shortCircuit: true, source: "export const { pkg, game, api, archives, world, tweakdb, ui, channel, service } = globalThis.__rednode;" } : next(u, c)),
});

const settle = () => new Promise((r) => setTimeout(r, 40));
const page = async (m) => {
  for (const h of on.channel) h(m);
  await settle();
};
const gameState = async (change) => {
  g.state = { ...g.state, ...change };
  for (const h of on.state) h({ ...g.state });
  await settle();
};
const find = (test) => [...g.spawned.values()].find((e) => test(e.o));
const refused = async (p) => {
  try {
    await p();
    return "";
  } catch (e) {
    return e.message;
  }
};
/** How far off, in degrees, an entity's forward (+Y) is from a point. */
const off = (e, to) => {
  const { i, j, k, r } = e.q;
  const f = [2 * (i * j - k * r), 1 - 2 * (i * i + k * k), 2 * (j * k + i * r)];
  const d = [to.x - e.at.x, to.y - e.at.y, to.z - e.at.z];
  return (Math.acos(Math.min(1, (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / Math.hypot(...d))) * 180) / Math.PI;
};
const inside = (e) => Math.abs(e.at.x - 100) < 15.9 && Math.abs(e.at.y - 200) < 15.9 && e.at.z > 1500 && e.at.z < 1512;
const cam = () => find((o) => o.components);
const lampOf = () => find((o) => /lamp/.test(o.template ?? ""));
const thing = (re) => find((o) => re.test(o.mesh ?? o.record ?? "") || (re.test(o.template ?? "") && !/shadowbox|mq061/.test(o.template)));
const Drum = "base\\environment\\decoration\\containers\\barrel\\drum\\barrel_drum_a.mesh";

try {
  const s = await import(pathToFileURL(path.join(appDir, "service.mjs")).href);

  // ---- a package ---------------------------------------------------------------------------------------------------
  g.caller = { id: "edgebuilder", name: "EDGEbuilder" };
  check("closed at first, and nothing asked of the game", !s.state().open && !g.spawned.size && !g.calls.length);
  check("turning a closed box is refused in plain words", /is closed: show something/.test(await refused(() => s.turn({ by: 10 }))));
  const a = await s.show([{ mesh: Drum.replace(/\\/g, "/"), title: "Drum", size: { height: 0.9, width: 0.6 } }]);
  await settle();
  const roomAt = find((o) => /room/.test(o.template ?? ""))?.at;
  check("show() opens it: a room over V high above the world (1,500 m), a lamp, a camera and the drum", a.open && roomAt?.x === 100 && roomAt.y === 200 && roomAt.z === 1500 && !!lampOf() && !!cam() && !!thing(/barrel_drum_a/), a.title);
  check("its own archive swapped in first", g.calls[0] === "reload edge_shadowbox.archive");
  const mid = { x: 100, y: 200, z: 1500 + 0.45 };
  const lit = () => { const l = s.state().light; return l.auto && l.brightness === 360 && l.distance === 2.2 && g.lumen === l.brightness; };
  check("the lamp's brightness follows its distance: the drum isn't washed out", lit() && g.lumen < 700, `${g.lumen} lm at ${s.state().light.distance.toFixed(2)} m`);
  check("the camera and the lamp are aimed at its middle", off(cam(), mid) < 0.01 && off(lampOf(), mid) < 0.01, `${off(cam(), mid).toFixed(3)}°, ${off(lampOf(), mid).toFixed(3)}°`);
  check("near enough to fill the view, for a drum", a.view.distance > 0.8 && a.view.distance < 3, `${a.view.distance.toFixed(2)} m`);
  check("the view is the box's, the HUD hidden, time stopped under its own name", g.active === "edge_shadowbox_camera" && g.tier === 4 && g.paused && g.calls.at(-1) === "pause true EDGEShadowBox");
  check("everything came before time was stopped", [...g.spawned.values()].every((e) => !e.paused));
  check("the world's sound is down while it is open, the music left", sound.SfxVolume === 0 && sound.DialogueVolume === 0 && sound.CarRadioVolume === 0 && sound.RadioportVolume === 0 && sound.MusicVolume === 50);
  check("V can't fire or move while it is open", g.restricted.has("GameplayRestriction.NoCombat") && g.restricted.has("GameplayRestriction.NoMovement"));
  check("it says who asked, and sends opened", a.by === "EDGEbuilder" && g.events.at(-1).name === "opened" && g.posts.at(-1).state.open);

  // ---- beside it, from an assistant ----------------------------------------------------------------------------------
  g.caller = { assistant: "claude-code" };
  const b = await s.add([{ entity: "base\\x\\lamp_post.ent", appearance: "rusty", key: "post", at: { x: 1.5 }, size: { height: 3, width: 0.4 } }]);
  await settle();
  const post = thing(/lamp_post/);
  check("add() puts one beside it and steps back", b.objects.length === 2 && post.o.appearance === "rusty" && Math.abs(post.at.x - 101.5) < 0.01 && b.view.distance > a.view.distance);
  // Where the camera and the lamp are as seen from the objects: round the middle of the floor, in degrees.
  const roundMiddle = (e) => (Math.atan2(e.at.y - 200, e.at.x - 100) * 180) / Math.PI;
  const flatOf = (e) => Math.hypot(e.at.x - 100, e.at.y - 200);
  const wasAt = { cam: roundMiddle(cam()), lamp: roundMiddle(lampOf()), far: flatOf(cam()), post: JSON.stringify([post.at, post.q]) };
  s.turn({ to: 90 });
  await settle();
  const went = (from, e) => (((roundMiddle(e) - from) % 360) + 360) % 360;
  check("the game still has the mouse: show() says so", a.mouse === false && b.mouse === false);
  check("the page took the mouse while the room was made, and not after", g.posts.some((p) => p.state.opening && !p.state.open) && !g.posts.at(-1).state.opening);
  check("a turn moves nothing that stands there (a car's physics wouldn't let it)", JSON.stringify([post.at, post.q]) === wasAt.post && s.state().yaw === 90 && s.stage().yaw === 0);
  check("the view and the lamp go round the other way, as far off as before", Math.abs(went(wasAt.cam, cam()) - 270) < 0.01 && Math.abs(went(wasAt.lamp, lampOf()) - 270) < 0.01 && Math.abs(flatOf(cam()) - wasAt.far) < 0.01);
  await s.remove("post");
  check("remove() takes one out", s.state().objects.length === 1 && !thing(/lamp_post/));
  check("one that isn't there is refused", /no "post"/.test(await refused(() => s.remove("post"))));

  // ---- the same object, changed ------------------------------------------------------------------------------------
  s.look({ distance: 0.4, around: 200 });
  const changed = path.join(tmp, "edgefab_preview.archive");
  await s.show([{ mesh: Drum, title: "Drum, rusty" }], { files: [changed] });
  await settle();
  const st = s.state();
  check("shown again, changed: its files swapped in, the view kept", g.calls.includes("reload edgefab_preview.archive") && st.view.distance === 0.4 && st.view.around === 200 && st.objects.length === 1);
  check("one drum, not two", [...g.spawned.values()].filter((e) => /barrel/.test(e.o.mesh ?? "")).length === 1);
  g.spawned.delete(st.objects[0].entityId); // as REDnode does: the old one out, the new one in, then the handlers
  g.spawned.set("777", { id: { hash: "777" }, o: { mesh: Drum } });
  for (const h of on.respawn) h({ hash: st.objects[0].entityId }, { hash: "777" });
  check("one REDnode spawned again after a swap is followed", s.state().objects[0].entityId === "777");
  // A swap with refresh, then show() before REDnode has made the old one again: its copy comes late.
  const drums = () => [...g.spawned.values()].filter((e) => /barrel/.test(e.o.mesh ?? "")).length;
  const late = (before, hash) => {
    g.spawned.set(hash, { id: { hash }, o: { mesh: Drum } });
    for (const h of on.respawn) h({ hash: before }, { hash });
  };
  await s.show([{ mesh: Drum, title: "Drum" }]);
  const was = s.state().objects[0].entityId;
  await s.show([{ mesh: Drum, title: "Drum" }]);
  late(was, "888");
  await settle();
  check("a copy REDnode makes of one already replaced is taken out", drums() === 1 && s.state().objects[0].entityId !== "888" && !g.spawned.has("888"));
  late("12345", "889");
  await settle();
  check("a copy of something the box never had is left alone", g.spawned.delete("889"));
  check("a broken file is refused by name", /broken\.archive did not load: not an archive/.test(await refused(() => s.show([{ mesh: Drum }], { files: [path.join(tmp, "broken.archive")] }))));
  check("a file that isn't an archive is refused", /is not one/.test(await refused(() => s.show([{ mesh: Drum }], { files: ["C:\\x\\y.exe"] }))));
  check("two kinds in one object are refused", /An object is one of/.test(await refused(() => s.show([{ mesh: Drum, record: "Vehicle.x" }]))));
  g.refuseSpawn = (o) => /nothere/.test(o.mesh ?? "");
  check("a file the game hasn't got is refused, and what was there stays", /Is its file in the game/.test(await refused(() => s.show([{ mesh: "mod\\nothere.mesh" }]))) && s.state().open && s.state().objects.length === 1);
  g.refuseSpawn = null;

  // ---- the player's mouse ------------------------------------------------------------------------------------------
  const stands = async (record) => (await s.show([{ record }]), Math.round((find((o) => o.record === record).at.z - 1500.02) * 100) / 100);
  check("an AV, a car TweakDB hasn't got and one it can't read stand on their own middle", (await stands("Vehicle.av_x")) === 0 && (await stands("Vehicle.x")) === 0 && (await stands("Vehicle.broken")) === 0);
  await s.show([{ record: "Vehicle.v_sport2_quadra_type66_player", title: "Type-66" }]);
  check("a car stands on its tyres, by its own wheels' size", Math.abs(find((o) => /type66/.test(o.record ?? "")).at.z - 1500.39) < 0.001, `${(find((o) => /type66/.test(o.record ?? "")).at.z - 1500.02).toFixed(2)} m up`);
  const carView = s.state().view.distance;
  await s.show([{ record: "Vehicle.av_x" }]);
  check("an AV is looked at from further off than a car, and both fit in the room", s.state().view.distance > carView + 3 && carView > 7 && inside(cam()), `${carView.toFixed(1)} m and ${s.state().view.distance.toFixed(1)} m`);
  const big = s.state().light;
  check("a long thing's lamp stands further off and brighter, still inside the room", big.distance > 11 && big.brightness > 17000 && big.brightness < 21000 && inside(lampOf()), `${big.distance.toFixed(1)} m, ${big.brightness} lm`);
  s.look({ distance: 99, above: 0 });
  const seenFrom = [];
  for (let to = 0; to < 360; to += 45) {
    s.turn({ to });
    await settle();
    seenFrom.push(inside(cam()) && Math.abs(flatOf(cam()) - 15.7) < 0.01);
  }
  check("as far back as it goes, it stays as far all the way round", seenFrom.every(Boolean));
  await s.show([{ record: "Vehicle.v_sport2_quadra_type66_player", title: "Type-66" }]);
  await gameState({ overlay: "interactive" });
  check("F10 pressed: the box knows it has the mouse", s.state().mouse === true && g.posts.at(-1).state.mouse === true);
  const yaw = s.state().yaw;
  const before = g.moves;
  for (let i = 0; i < 50; i++) for (const h of on.channel) h({ type: "drag", what: "turn", x: 4, y: 0 });
  await new Promise((r) => setTimeout(r, 150));
  check("a drag turns it, and fifty movements are not fifty moves", Math.abs(s.state().yaw - ((yaw + 80) % 360)) < 0.2 && g.moves - before < 30, `${g.moves - before} moves`);
  await page({ type: "drag", what: "view", x: -60, y: 40 });
  await page({ type: "drag", what: "pan", x: 30, y: 30 });
  await page({ type: "drag", what: "lamp", x: 90, y: 20 });
  await page({ type: "zoom", steps: 8 });
  check("looked round, moved, lit and zoomed: both still in the room", inside(cam()) && inside(lampOf()));
  await page({ type: "zoom", steps: -8 });
  for (let i = 0; i < 6; i++) await page({ type: "zoom", steps: -8 });
  check("as close as 5 cm", s.state().view.distance === 0.05);
  await page({ type: "reset" });
  check("a double click goes back", s.state().yaw === 0 && s.state().view.distance > 3);
  await page({ type: "light", light: { brightness: 9000, color: "#ff8000" } });
  check("a brightness that was set stays, whatever comes in or moves", s.state().light.auto === false);
  check("the lamp's brightness and color", g.lumen === 9000 && g.color.Red === 255 && g.color.Green === 128 && g.color.Blue === 0);

  // ---- for measuring materials (EDGEmat's ask, 2026-12-22) ----------------------------------------------------------
  s.light({ above: 90, distance: 6, beam: 150 });
  await settle();
  check("a lamp moved keeps the brightness that was set", g.lumen === 9000, `${g.lumen}`);
  const lampNow = lampOf();
  check("an even light: the lamp straight overhead, its beam 150° wide (inner 130°)", g.angles?.[0] === 130 && g.angles?.[1] === 150 && Math.hypot(lampNow.at.x - 100, lampNow.at.y - 200) < 0.01 && s.state().light.beam === 150);
  s.look({ above: 90, around: 30 });
  await settle();
  const down = cam();
  // The camera looks along its +Y: that axis turned by its rotation must point straight down.
  const { r: qr, i: qi, j: qj, k: qk } = down.q;
  const forwardZ = 2 * (qj * qk + qr * qi);
  check("a view straight down: above 90, over the middle, looking down", s.state().view.above === 90 && Math.hypot(down.at.x - 100, down.at.y - 200) < 0.01 && forwardZ < -0.999, `forward z ${forwardZ.toFixed(4)}`);
  const viewBefore = JSON.stringify(s.state().view);
  await s.add([{ mesh: Drum, key: "panelC", at: { x: -2 }, size: { height: 0.9, width: 0.6 } }], { keepView: true });
  await settle();
  check("add() with keepView: the view stays exactly where it was", JSON.stringify(s.state().view) === viewBefore, `${viewBefore} then ${JSON.stringify(s.state().view)}`);
  const turned = s.state().yaw, held = JSON.stringify(s.state().view), had = s.state().objects.map((o) => o.key);
  await s.add([{ entity: "base\\x\\look_two.ent", key: "panelC", at: { x: -2 }, size: { height: 0.9, width: 0.6 } }]);
  check("another file under the same key takes its place and keeps the view", JSON.stringify(s.state().view) === held && s.state().yaw === turned && s.state().objects.map((o) => o.key).sort().join() === had.sort().join() && s.state().objects.some((o) => o.key === "panelC" && o.entity === "base\\x\\look_two.ent"));
  await s.add([{ mesh: Drum, key: "panelC", at: { x: -2 }, size: { height: 0.9, width: 0.6 } }]);
  s.look({ object: "panelC", above: 20 });
  await settle();
  const pc = thing(/barrel_drum_a/) && [...g.spawned.values()].find((e) => e.o.mesh === Drum && Math.abs(e.at.x - 98) < 0.01);
  check("look at one object: aimed at its middle, near enough to see it whole", s.state().view.object === "panelC" && off(cam(), { x: pc.at.x, y: pc.at.y, z: pc.at.z + 0.45 }) < 0.01 && s.state().view.distance < 3, `${off(cam(), { x: pc.at.x, y: pc.at.y, z: pc.at.z + 0.45 }).toFixed(3)}°`);
  s.look({ object: "" });
  await settle();
  check("and back to the middle of the floor", s.state().view.object === undefined);
  await s.remove("panelC");
  await s.show([{ mesh: Drum, key: "small", size: { height: 0.3, width: 0.3 } }]);
  check("show() keeps a lamp the caller placed (its distance 6, not moved in for a small object)", s.state().light.distance === 6 && s.state().light.beam === 150, JSON.stringify(s.state().light));
  s.light({ above: 45, beam: 75 });
  await page({ type: "time", time: "running" });
  check("time let run", !g.paused && s.state().time === "running");
  await page({ type: "show", object: { mesh: "nothing" } });
  check("a mistake on the panel is said on the panel", /not a \.mesh/.test(g.posts.at(-1).state.note));
  await gameState({ overlay: "passive" });
  const given = () => g.active === "V" && !g.paused && g.tier === 1 && !g.solo && !g.spawned.size && !fs.existsSync(path.join(dataDir, "open.json")) && sound.SfxVolume === 80 && sound.DialogueVolume === 90 && sound.CarRadioVolume === 70 && sound.RadioportVolume === 60 && !g.restricted.size;
  check("Esc closes it: the view, time, the HUD and the sound as they were, nothing left", given() && !s.state().open && g.events.at(-1).name === "closed", `${g.active}, tier ${g.tier}, ${g.spawned.size} left`);

  // ---- opened for a package's own objects ----------------------------------------------------------------------------
  g.caller = { id: "edgefx", name: "EDGEfx" };
  const stage = await s.open({ time: "running" });
  check("open() for a package's own: where the floor is, time running", stage.open && stage.centre.z === 1500.02 && stage.half === 16 && stage.yaw === 0 && !g.paused);
  await s.close();
  check("close() gives it all back", given());
  await s.show([{ record: "Vehicle.x_car", size: { height: 1.4, width: 4.8 } }]);
  const reopened = s.state().light;
  check("the next one opens with the lamp as at first, brighter for a car", reopened.auto && reopened.color === "#ffffff" && reopened.beam === 75 && reopened.around === 65 && reopened.brightness >= 3900 && reopened.brightness <= 4100 && g.lumen === reopened.brightness, JSON.stringify(reopened));
  s.light({ distance: 4 });
  await settle();
  check("a lamp moved by a caller who set no brightness: it follows", s.state().light.brightness > 1300 && s.state().light.brightness < 1700 && g.lumen === s.state().light.brightness, `${g.lumen}`);
  await s.close();
  check("and closed again", given());

  // Opened with F10 already on, as right after Allow: a click outside or Esc still closes it.
  await gameState({ overlay: "interactive" });
  const on10 = await s.show([{ mesh: Drum }]);
  await gameState({ overlay: "passive" });
  check("opened with the cursor already there: Esc closes it too", on10.mouse === true && given() && !s.state().open);

  // F10 in, F10 out (it closes), then shown again with the game's state changing while it builds: the last box's mouse
  // must not close the new one (the owner, SB1 on 0.1.4: it showed for a moment and went).
  await s.show([{ mesh: Drum }]);
  await gameState({ overlay: "interactive" });
  await gameState({ overlay: "passive" });
  const closedFirst = !s.state().open;
  g.onSpawn = (o) => {
    if (/lamp/.test(o.template ?? "")) for (const h of on.state) h({ ...g.state, scene: true });
  };
  await s.show([{ mesh: Drum }]);
  await settle();
  g.onSpawn = null;
  check("closed by F10, then shown again: it stays open", closedFirst && s.state().open && s.state().objects.length === 1);
  await s.close();

  // REDnode 0.102.0's ui.takeMouse (#73): the box takes the mouse as it opens, so no F10 (the owner, SB1 run 5).
  g.takes = true;
  await gameState({ overlay: "hidden" });
  await s.show([{ mesh: Drum }]);
  await settle();
  check("with REDnode 0.102: it takes the mouse as it opens, no F10", g.taken && s.state().open && s.state().takes && s.state().mouse && g.calls.includes("takeMouse true"));
  check("with REDnode 0.102.2: the world's pins are hidden in it", g.pinsHidden === true);
  await page({ type: "close" });
  await settle();
  check("and shown again once it closes", !g.pinsHidden);
  check("Esc on its page closes it and gives the mouse back, the overlay as it was", !s.state().open && !g.taken && g.state.overlay === "hidden" && !s.state().takes && given());
  await s.show([{ mesh: Drum }]);
  await settle();
  await gameState({ overlay: "passive", overlayBy: "player" });
  check("F10 during the take still closes it", !s.state().open && given());
  g.refuseTake = true;
  await gameState({ overlay: "hidden" });
  const refusedTake = await s.show([{ mesh: Drum }]);
  check("a take refused (no Solo permission): it opens all the same and says to allow Solo, F10 meanwhile", refusedTake.open && !refusedTake.takes && /allow Solo/.test(refusedTake.note) && /F10/.test(refusedTake.note));
  await gameState({ overlay: "interactive" });
  check("once F10 is on, the panel no longer asks for it, only how to do without", /without F10, allow Solo/.test(g.posts.at(-1).state.note), g.posts.at(-1).state.note);
  await s.close();
  await gameState({ overlay: "hidden" });
  g.refuseTake = false;
  g.takes = false;
  await gameState({ overlay: "passive", overlayBy: "player" });

  g.refuseSpawn = (o) => /nothere/.test(o.mesh ?? "");
  check("opened for something the game hasn't got: it closes again", /Is its file in the game/.test(await refused(() => s.show([{ mesh: "mod\\nothere.mesh" }]))) && given() && !s.state().open && !g.posts.at(-1).state.opening);
  g.refuseSpawn = null;

  // ---- what ends it otherwise --------------------------------------------------------------------------------------
  await s.show([{ mesh: Drum }]);
  await gameState({ menu: true });
  check("the game's menu closes it", given() && /menu/.test(s.state().note));
  check("not opened over a menu", /Close the game's menu/.test(await refused(() => s.show([{ mesh: Drum }]))));
  await gameState({ menu: false });
  await s.show([{ mesh: Drum }]);
  g.spawned.clear(); // a load takes the world away
  g.active = "V";
  await gameState({ world: false });
  check("a save loading closes it", !s.state().open && /save was loaded/.test(s.state().note));
  check("not opened without a save", /Load a save first/.test(await refused(() => s.show([{ mesh: Drum }]))));
  await gameState({ world: true });
  check("and what it held is given back once V is in the world", given());

  g.allowArchives = false;
  const again = await import(`${pathToFileURL(path.join(appDir, "box.mjs")).href}?fresh`);
  g.refuseSpawn = (o) => /room/.test(o.template ?? "");
  const why = await refused(() => again.show([{ mesh: Drum }]));
  check("without the Archives permission it says what to allow, and leaves nothing", /Allow Archives for the Shadow Box/.test(why) && given(), why);
  g.allowArchives = true;
  g.refuseSpawn = null;

  // A crash with the box open: the next start gives it back.
  await s.show([{ mesh: Drum }]);
  g.spawned.clear(); // REDnode removes a stopped package's spawns
  on.state.length = on.channel.length = 0;
  await import(`${pathToFileURL(path.join(appDir, "box.mjs")).href}?restart`);
  await settle();
  check("after a crash, the next start gives it back", given(), `${g.active}, paused ${g.paused}, tier ${g.tier}`);

  // ---- a tool on the PC, through the real client -----------------------------------------------------------------------
  const fresh = path.join(tmp, "again");
  fs.cpSync(appDir, fresh, { recursive: true });
  globalThis.__rednode.pkg.dir = fresh;
  const t = await import(pathToFileURL(path.join(fresh, "service.mjs")).href);
  const answers = { allow: true, installed: true };
  const token = "t0ken";
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const send = (status, o) => (res.writeHead(status, { "content-type": "application/json" }), res.end(JSON.stringify(o)));
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { ok: false, reason: "no" });
    const m = JSON.parse(body);
    if (!answers.installed) return send(404, { ok: false, reason: `No package "${m.package}" is installed` });
    if (!answers.allow) return send(403, { ok: false, reason: "The player said no" });
    g.caller = { editor: m.editor, name: `editor:${m.editor}` };
    try {
      send(200, { ok: true, result: JSON.parse(JSON.stringify(await t[m.call](...m.args))) });
    } catch (e) {
      send(422, { ok: false, reason: e.message });
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const door = path.join(tmp, "editor.json");
  process.env.EDGE_REDNODE_EDITOR = door;
  const esbuild = createRequire(path.join(here, "../../../extensions/edgefab/package.json"))("esbuild");
  const clientOut = path.join(tmp, "client.mjs");
  esbuild.buildSync({ entryPoints: [path.join(here, "../client/shadowBox.ts")], bundle: true, platform: "node", format: "esm", outfile: clientOut, logLevel: "error" });
  const c = await import(pathToFileURL(clientOut).href);
  const none = await c.showInShadowBox("EDGEmat", { mesh: Drum });
  check("from the PC with no game: said plainly", !none.ok && none.why === "noGame" && /Start the game/.test(none.say));
  fs.writeFileSync(door, JSON.stringify({ port: server.address().port, token, pid: process.pid }));
  const shown = await c.showInShadowBox("EDGEmat", { mesh: Drum, title: "Drum, blue" });
  check("from the PC: shown, by the tool's name", shown.ok && shown.result.open && shown.result.by === "EDGEmat" && shown.result.title === "Drum, blue");
  const two = await c.addToShadowBox("EDGEmat", [{ mesh: Drum, appearance: "red", at: { x: 1 } }]);
  check("from the PC: another look of it beside it", two.ok && two.result.objects.length === 2 && two.result.objects[1].key.endsWith("#2"), two.ok ? two.result.objects.map((o) => path.win32.basename(o.key)).join(", ") : two.say);
  const bad = await c.showInShadowBox("EDGEmat", { mesh: "x.txt" });
  check("from the PC: the box's own words for a mistake", !bad.ok && bad.why === "failed" && /not a \.mesh/.test(bad.say));
  const shut = await c.closeShadowBox("EDGEmat");
  check("from the PC: closed, all given back", shut.ok && !shut.result.open && given());
  answers.allow = false;
  check("from the PC: the player said no", (await c.shadowBoxState("EDGEmat")).why === "denied");
  answers.installed = false;
  check("from the PC: not installed", (await c.shadowBoxState("EDGEmat")).why === "noBox");
  server.close();

  // ---- as REDnode reads it -------------------------------------------------------------------------------------------
  const at = args.indexOf("--rednode");
  if (at >= 0) {
    const d = await import(pathToFileURL(path.resolve(args[at + 1], "packages/rednode/dist/describe.js")).href);
    const read = d.describeSource(fs.readFileSync(path.join(app, "service.mjs"), "utf8"), Object.keys(s));
    const tools = Object.entries(read.functions).filter(([, f]) => f.tool).map(([n]) => n).sort();
    check("REDnode reads its tools for assistants", tools.join(",") === "add,close,light,look,remove,show,state,time,turn", tools.join(", "));
    check("and its events", Object.keys(read.events ?? {}).sort().join(",") === "changed,closed,opened", Object.keys(read.events ?? {}).join(", "));
    const wrong = (fn, a) => d.checkArgs(read.functions[fn], a);
    const good = [["show", [[{ mesh: Drum, at: { x: 1 } }], { files: ["C:\\a.archive"], time: "running" }]], ["show", [[{ record: "Vehicle.x" }]]], ["turn", [{ by: 10 }]], ["look", [{ reset: true }]], ["light", [{ color: "#ffffff" }]], ["time", ["running"]], ["remove", ["x"]], ["open", [{}]], ["close", []]];
    const said = good.map(([fn, a]) => wrong(fn, a)).filter(Boolean);
    check("its argument checks let every right call through", !said.length, said.join(" | "));
    check("and stop a wrong one", !!wrong("time", ["later"]) && !!wrong("show", ["a drum"]), `${wrong("time", ["later"])}`);
  }
  const names = Object.keys(s).sort().join(",");
  check("the functions other tools rely on", names === "add,close,light,look,open,remove,show,stage,state,time,turn", names);
  const manifest = JSON.parse(fs.readFileSync(path.join(app, "rednode-app.json"), "utf8"));
  check("always on call, found by its id or its role", manifest.open === true && manifest.id === "shadow-box" && manifest.provides.includes("shadow-box") && manifest.service === "service.mjs");
} catch (e) {
  check("ran", false, e.stack);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
print(failed ? `${failed} check(s) failed` : "all checks passed");
// Node on Windows asserts when it exits right after a fetch, its sockets still closing.
await new Promise((r) => setTimeout(r, 200));
process.exit(failed ? 1 : 0);
