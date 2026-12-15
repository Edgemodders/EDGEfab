// The Shadow Box's checks, SB0 (EDGEfab docs/plan.md, "The Shadow Box"; steps in docs/testing.md, "SB0"). A black room
// straight above V, one lamp, an object on its floor and a camera of our own, with a button per question:
//
//   1 The box     does the room draw above V, does our lamp light the object, is it dark otherwise (by day, by night)
//   2 Stop time   is the world still and silent, and does the overlay still work
//   3 In stopped time   does an object turned, a lamp moved or dimmed, a camera moved or an object spawned still show
//   4 Give back   time, the camera and the hour as they were, everything spawned gone
//
// V is never moved or hidden: the room is above V's head and only the camera goes there. What was changed is written down
// first, so a start after a crash gives it back. Every call and its answer go to the log; what shows is for the player to
// say. The room and the lamp are in edgefab_shadowbox.archive (tools/make-assets.mjs).

import fs from 'node:fs';
import path from 'node:path';
import { api, game, pkg, ui, world } from 'rednode';

const ROOM = 'edgefab\\shadowbox\\room.ent';
const LAMP = 'edgefab\\shadowbox\\lamp.ent';
// A bare gameObject with no components, from the game's own files: it carries the camera.
const EMPTY = 'base\\quest\\minor_quests\\mq061\\entities\\mq061_empty_entity.ent';
const CAMERA = 'edgefab_shadowbox_camera';
const PAUSE = 'EDGEfabShadowBox';

// What can stand in the box: how it is spawned, the height of its middle and a distance that shows it whole.
const OBJECTS = [
  { label: 'The Night Rider (your car look)', spawn: { record: 'Vehicle.v_sport2_quadra_type66_player_edgefab_carlook_night_rider' }, middle: 0.7, far: 6 },
  { label: "The game's Type-66 Jen Rowley", spawn: { record: 'Vehicle.v_sport2_quadra_type66_player' }, middle: 0.7, far: 6 },
  { label: 'An oil drum', spawn: { mesh: 'base\\environment\\decoration\\containers\\barrel\\drum\\barrel_drum_a.mesh' }, middle: 0.45, far: 2.2 },
  { label: 'A woman of Night City', spawn: { record: 'Character.CitizenRichFemale' }, middle: 1, far: 3 },
];

const recordFile = path.join(pkg.dataDir, 'open.json');
const rad = (d) => (d * Math.PI) / 180;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let up = 40; // metres above V
let which = 0;
let centre = null; // the middle of the room's floor
let room = null;
let lamp = null; // { id, ref }
let thing = null; // { id, object, yaw }
let camera = null; // { id, ref }
let view = { around: 30, above: 12, distance: 6 };
let light = { around: 60, above: 45, distance: 5.5, intensity: 4000 };
let busy = '';

const log = ui.list({ keep: 600 });
const status = ui.text('Load a save, stand outside, then press Open the Box.', { tone: 'dim' });
function say(text) {
  log.push(`${new Date().toLocaleTimeString()}  ${text}`);
  console.log(text);
}
async function step(label, fn) {
  if (busy) return say(`${label}: not run, ${busy} is still running`);
  busy = label;
  const t0 = performance.now();
  try {
    const answer = await fn();
    say(`${label} (${Math.round(performance.now() - t0)} ms): ${answer ?? 'done'}`);
  } catch (err) {
    say(`${label} FAILED (${Math.round(performance.now() - t0)} ms): ${err.message}`);
  } finally {
    busy = '';
  }
}

// ---- what was changed, kept so it can be given back --------------------------------------------------------------------

const readRecord = () => {
  try {
    return JSON.parse(fs.readFileSync(recordFile, 'utf8'));
  } catch {
    return {};
  }
};
/** Notes a change; a value of undefined takes the note away. */
function remember(change) {
  fs.mkdirSync(pkg.dataDir, { recursive: true });
  fs.writeFileSync(recordFile, JSON.stringify({ ...readRecord(), ...change }));
}
const forget = () => fs.rmSync(recordFile, { force: true });

// ---- places ------------------------------------------------------------------------------------------------------------

const player = async () => {
  const v = await api.GetPlayer(game.instance);
  if (!v) throw new Error('no player: load a save first');
  return v;
};
/** A rotation that looks from `at` to `to`: +Y forward, yaw about Z, then pitch about X. */
function lookAt(at, to) {
  const d = { x: to.x - at.x, y: to.y - at.y, z: to.z - at.z };
  const yaw = Math.atan2(d.y, d.x) - Math.PI / 2;
  const pitch = Math.atan2(d.z, Math.hypot(d.x, d.y));
  const cz = Math.cos(yaw / 2), sz = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
  return { i: cz * sx, j: sz * sx, k: sz * cx, r: cz * cx };
}
const middle = () => ({ x: centre.x, y: centre.y, z: centre.z + (thing?.object.middle ?? 0.7) });
/** A point on a ball round the object's middle, kept inside the room. */
function around(o) {
  const m = middle();
  const flat = Math.cos(rad(o.above)) * o.distance;
  const inside = (x) => Math.max(-6.7, Math.min(6.7, x));
  return {
    x: centre.x + inside(Math.cos(rad(o.around)) * flat),
    y: centre.y + inside(Math.sin(rad(o.around)) * flat),
    z: Math.max(centre.z + 0.1, Math.min(centre.z + 6.7, m.z + Math.sin(rad(o.above)) * o.distance)),
  };
}
const aimed = (o) => {
  const at = around(o);
  return { at, orientation: lookAt(at, middle()) };
};
const moveCamera = async () => {
  if (!camera) throw new Error('open the box first');
  const p = aimed(view);
  return world.move(camera.id, p.at, p.orientation);
};
const moveLamp = async () => {
  if (!lamp) throw new Error('open the box first');
  const p = aimed(light);
  return world.move(lamp.id, p.at, p.orientation);
};

// ---- the box -----------------------------------------------------------------------------------------------------------

async function putObject() {
  const object = OBJECTS[which];
  if (thing) await world.remove(thing.id).catch(() => false);
  thing = null;
  const { id, entity } = await world.spawn({ ...object.spawn, position: { ...centre, z: centre.z + 0.02 }, yaw: 0, ground: false, alwaysSpawned: true, tags: ['edgefab-shadow-box'] });
  thing = { id, object, yaw: 0 };
  view.distance = object.far;
  light.distance = Math.min(6, Math.max(2.5, object.far));
  return `${object.label} is entity ${id.hash}${entity ? '' : ' (no entity answered yet)'}`;
}

const open = () =>
  step('Open the Box', async () => {
    if (room) throw new Error('it is open already');
    const p = await (await player()).GetWorldPosition();
    centre = { x: p.X, y: p.Y, z: p.Z + up };
    room = (await world.spawn({ template: ROOM, position: centre, ground: false, alwaysSpawned: true, tags: ['edgefab-shadow-box'] })).id;
    say(`  the room is entity ${room.hash}, ${up} m above V`);
    say(`  ${await putObject()}`);
    const at = aimed(light);
    const l = await world.spawn({ template: LAMP, position: at.at, orientation: at.orientation, ground: false, alwaysSpawned: true, tags: ['edgefab-shadow-box'] });
    const le = l.entity ?? (await world.entity(l.id));
    lamp = { id: l.id, ref: le ? await le.FindComponentByName('lamp') : null };
    say(`  the lamp is entity ${l.id.hash}, its light ${lamp.ref ? `there, on: ${await lamp.ref.IsOn().catch((e) => e.message)}` : 'NOT FOUND'}`);
    const c = aimed(view);
    const component = await api.$new('gameCameraComponent', { name: CAMERA });
    const s = await world.spawn({ template: EMPTY, position: c.at, orientation: c.orientation, components: [component], ground: false, alwaysSpawned: true, tags: ['edgefab-shadow-box', CAMERA] });
    const ce = s.entity ?? (await world.entity(s.id));
    const ref = (ce ? await ce.FindComponentByName(CAMERA) : null) ?? component;
    camera = { id: s.id, ref };
    remember({ camera: true });
    await ref.SetFOV(40).catch(() => undefined);
    await ref.Activate(0, false);
    status.set({ text: 'The box is open. F10 hides the cursor for a clear look.' });
    return 'the view is in the box';
  });

// ---- time --------------------------------------------------------------------------------------------------------------

const timeSystem = () => api.GameInstance.GetTimeSystem(game.instance);

const stopTime = (on) =>
  step(on ? 'Stop Time' : 'Start Time', async () => {
    const time = await timeSystem();
    if (on) remember({ paused: true });
    await time.SetPausedState(on, PAUSE);
    if (!on) remember({ paused: undefined });
    return `the game says paused: ${await time.IsPausedState()}`;
  });

const setHour = (hour) =>
  step(hour === 12 ? 'Noon' : 'Midnight', async () => {
    const time = await timeSystem();
    const was = await time.GetGameTime();
    if (readRecord().hour === undefined) {
      const h = await api.$static('GameTime', 'Hours', was);
      const m = await api.$static('GameTime', 'Minutes', was);
      remember({ hour: h, minute: m });
      say(`  the hour was ${h}:${String(m).padStart(2, '0')}; Give Everything Back puts it back`);
    }
    await time.SetGameTimeByHMS(hour, 0, 0);
  });

// ---- turning, lighting, zooming ----------------------------------------------------------------------------------------

const spin = (d) =>
  step(`Turn the object ${d > 0 ? '+' : ''}${d}°`, async () => {
    if (!thing) throw new Error('open the box first');
    thing.yaw = (thing.yaw + d + 360) % 360;
    const half = rad(thing.yaw) / 2;
    return `moved: ${await world.move(thing.id, { ...centre, z: centre.z + 0.02 }, { i: 0, j: 0, k: Math.sin(half), r: Math.cos(half) })}, now ${thing.yaw}°`;
  });
const look = (label, change) =>
  step(label, async () => {
    change();
    return `moved: ${await moveCamera()}; ${view.around}° round, ${view.above}° up, ${view.distance.toFixed(2)} m`;
  });
const swing = (d) =>
  step(`Lamp round ${d}°`, async () => {
    light.around += d;
    return `moved: ${await moveLamp()}`;
  });
const bright = (lumen) =>
  step(`Lamp ${lumen} lumen`, async () => {
    if (!lamp?.ref) throw new Error('no lamp');
    light.intensity = lumen;
    await lamp.ref.SetIntensity(lumen, 0);
  });
const turntable = () =>
  step('Turntable', async () => {
    if (!thing) throw new Error('open the box first');
    const t0 = performance.now();
    let n = 0;
    while (performance.now() - t0 < 8000) {
      const half = rad((((performance.now() - t0) / 8000) * 360 + thing.yaw) % 360) / 2;
      await world.move(thing.id, { ...centre, z: centre.z + 0.02 }, { i: 0, j: 0, k: Math.sin(half), r: Math.cos(half) });
      n++;
      await wait(10);
    }
    return `${n} moves in 8 s (${(n / 8).toFixed(0)} a second). Say whether it turned smoothly`;
  });

// ---- giving back -------------------------------------------------------------------------------------------------------

async function giveBack() {
  const was = readRecord();
  const said = [];
  const quiet = async (what, p) => {
    try {
      await p();
      said.push(what);
    } catch (err) {
      said.push(`${what} FAILED: ${err.message}`);
    }
  };
  if (was.camera || camera) {
    await quiet("V's camera", async () => {
      if (camera) await camera.ref.Deactivate(0, false).catch(() => undefined);
      const fpp = await (await player()).GetFPPCameraComponent();
      await fpp.Activate(0, false);
    });
  }
  if (was.paused) await quiet('time', async () => (await timeSystem()).SetPausedState(false, PAUSE));
  if (was.hour !== undefined) await quiet('the hour', async () => (await timeSystem()).SetGameTimeByHMS(was.hour, was.minute ?? 0, 0));
  let gone = 0;
  for (const s of world.spawned()) if (await world.remove(s.id).catch(() => false)) gone++;
  camera = lamp = thing = room = null;
  forget();
  status.set({ text: 'Closed. Everything is as it was.' });
  return `${said.join(', ') || 'nothing to give back'}; ${gone} removed`;
}

ui.window({
  title: 'Shadow Box checks (EDGEfab)',
  anchor: 'left',
  x: 40,
  y: 60,
  width: 560,
  height: 860,
  closable: true,
  children: [
    status,
    ui.heading('1. The box'),
    ui.row(
      ui.select('Object', OBJECTS.map((o, i) => ({ value: String(i), label: o.label })), { value: '0', onChange: (x) => (which = Number(x)) }),
      ui.select('Above V', [10, 40, 100, 300].map((m) => ({ value: String(m), label: `${m} m` })), { value: '40', onChange: (x) => (up = Number(x)) }),
    ),
    ui.row(ui.button('Open the Box', open), ui.button('Put This Object In', () => step('Put This Object In', async () => {
      if (!room) throw new Error('open the box first');
      const said = await putObject();
      await moveCamera();
      await moveLamp();
      return said;
    }))),
    ui.row(ui.button('Noon', () => setHour(12)), ui.button('Midnight', () => setHour(0)), ui.button('Lamp Off', () => bright(0)), ui.button('Lamp On', () => bright(4000))),
    ui.heading('2. Stop time'),
    ui.row(ui.button('Stop Time', () => stopTime(true)), ui.button('Start Time', () => stopTime(false))),
    ui.heading('3. Turn, look, light'),
    ui.row(ui.button('Turn 45°', () => spin(45)), ui.button('Turntable 8 s', turntable)),
    ui.row(
      ui.button('View Left', () => look('View Left', () => (view.around -= 30))),
      ui.button('View Right', () => look('View Right', () => (view.around += 30))),
      ui.button('Higher', () => look('Higher', () => (view.above = Math.min(80, view.above + 15)))),
      ui.button('Lower', () => look('Lower', () => (view.above = Math.max(-5, view.above - 15)))),
    ),
    ui.row(ui.button('Closer', () => look('Closer', () => (view.distance = Math.max(0.4, view.distance * 0.7)))), ui.button('Farther', () => look('Farther', () => (view.distance = Math.min(9, view.distance / 0.7))))),
    ui.row(ui.button('Lamp Round 45°', () => swing(45)), ui.button('1,000 lm', () => bright(1000)), ui.button('4,000 lm', () => bright(4000)), ui.button('20,000 lm', () => bright(20000))),
    ui.heading('4. Give back'),
    ui.row(ui.button('Give Everything Back', () => step('Give Everything Back', giveBack))),
    ui.heading('Log'),
    log,
  ],
});

// A start after a crash, or a hot reload with the box open: put back what is still changed.
if (Object.keys(readRecord()).length) void step('Put back from last time', giveBack);
