// The Shadow Box (EDGEfab docs/plan.md, "The Shadow Box"; the contract for other tools in docs/shadow-box.md): a black
// room straight above V, one lamp, objects on its floor and a camera of its own. This file holds the box and what it
// changed in the game; service.mjs offers it to every package, tool and assistant; index.html is the mouse and a panel.
//
// V is never moved or hidden: only the view goes up there. What is changed (the view, time, the HUD) is written to
// open.json first, so a start after a crash gives it back.

import fs from 'node:fs';
import path from 'node:path';
import { api, archives, channel, game, pkg, service, tweakdb, ui, world } from 'rednode';

const ARCHIVE = 'edge_shadowbox.archive';
const ROOM = 'edge\\shadowbox\\room.ent';
const LAMP = 'edge\\shadowbox\\lamp.ent';
// A bare gameObject with no components, from the game's own files: it carries the camera.
const EMPTY = 'base\\quest\\minor_quests\\mq061\\entities\\mq061_empty_entity.ent';
const CAMERA = 'edge_shadowbox_camera';
const PAUSE = 'EDGEShadowBox';
const TAG = 'edge-shadow-box';
/**
 * The game's own volume settings turned down while the box is open: stopping time doesn't stop the world's sound (the
 * owner, SB1 step 9). Music stays. Set as the Settings menu sets them; opening the game's menu closes the box first.
 */
const QUIET = ['SfxVolume', 'DialogueVolume', 'CarRadioVolume', 'RadioportVolume'];
/**
 * The game's own restrictions put on V while the box is open, so a click the overlay doesn't take fires no gun and
 * moves no one (the owner, SB1 step 4 on 0.1.3: sparks behind the drum). Taken off when the box closes.
 */
const RESTRICT = ['GameplayRestriction.NoCombat', 'GameplayRestriction.NoMovement'];
/** The scene tier that hides the game's HUD, as its cutscenes do. */
const HUD_HIDDEN = 4;

/** The height the room's floor stands at, in world metres: over every building in Night City and the Badlands. */
export const AboveWorld = 1500;
/** The room inside: metres from its middle to a wall, and its height. */
export const Room = { half: 16, height: 12 };
const Reach = 15.7; // the camera and the lamp stay this side of the walls
const Lift = 0.02; // objects stand this far over the floor, so the two don't flicker
const Fov = 40;
/** The lamp's beam at first, in degrees: its outer angle, as the lamp's entity has it (make-assets.mjs). */
const Beam = 75;
export const MostObjects = 12;

const rad = (d) => (d * Math.PI) / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const NoMouse = "The Shadow Box couldn't take the mouse: allow Solo for it in REDnode's Mod Manager (F10). Press F10 once meanwhile.";
/** The same once F10 is on: the panel shows only then, so this is what the player reads. */
const NoMouseNext = "To have the mouse here without F10, allow Solo for the Shadow Box in REDnode's Mod Manager.";
/**
 * The lamp's brightness by itself, in lumen, by its distance, as seen in the game: 360 at 2.2 m, where a small object has
 * it (the drum in its own colours), about 540 at 2.6 m, and 4,000 at 6 m, where a car has it. A fixed 4,000 burnt out the
 * small ones; the distance squared alone, 2,700 for a car, left its wheels and front in the dark (EDGEweb, 2026-12-31).
 * A truck's nose and half an AV stayed dark with the lamp at 6 m, so it stands at 11.5 m for them, at about 19,000.
 */
const litFor = (distance) => Math.round((360 * (distance / 2.2) ** 2.4) / 10) * 10;
/** The lamp as the box opens with it. `auto`: its brightness follows its distance, until someone sets one. */
const firstLight = () => ({ around: 65, above: 45, distance: 5.5, brightness: litFor(5.5), color: '#ffffff', beam: 75, auto: true });
/** The furthest the lamp goes: overhead at 45 degrees it is still under the roof. */
const LampReach = 12;
const recordFile = path.join(pkg.dataDir, 'open.json');

// ---- the box's state ---------------------------------------------------------------------------------------------------

const box = {
  open: false,
  /** The room is being made, which takes some seconds: the page already takes the mouse, so a click doesn't end F10. */
  opening: false,
  /** Who asked last, such as "EDGEfab", and the title they gave. */
  by: '',
  title: '',
  /** The middle of the room's floor, in the world. */
  centre: null,
  /**
   * How far what is in the box has been turned. Nothing in it moves: the view and the lamp go round the other way, which
   * looks the same in a black room. Moving the objects didn't turn a car, a truck or a bike: the game's physics holds
   * them where they stand (EDGEweb, 2026-12-31).
   */
  yaw: 0,
  view: { around: 30, above: 12, distance: 3, height: 0.5, right: 0 },
  light: firstLight(),
  time: 'stopped',
  note: '',
};
/** key -> { key, title, by, what, at, yaw, size, id } */
const objects = new Map();
let room = null;
let lamp = null; // { id, ref }
let camera = null; // { id, ref }
let home = null; // the view a double click goes back to
let was = {}; // the game's state as last heard
let interactive = false; // the player has had the mouse in the box since it opened
let lampPlaced = false; // a caller set the lamp's distance: frame() leaves it, until the box closes
let took = false; // the box took the mouse itself (REDnode 0.102.0's ui.takeMouse, REDnode #73), so no F10 is needed

/** The box in plain values, for callers and the page. */
export function state() {
  return {
    open: box.open,
    opening: box.opening,
    // Whether the player has the mouse in REDnode's windows (F10). Without it the game keeps it, and the panel is hidden.
    mouse: was.overlay === 'interactive',
    // Whether the box took the mouse itself, or will as soon as the game is in front: no F10 to press.
    takes: took,
    by: box.by,
    title: box.title,
    objects: [...objects.values()].map((o) => ({ key: o.key, title: o.title, by: o.by, ...o.what, at: o.at, yaw: o.yaw, entityId: o.id?.hash ?? '' })),
    yaw: Math.round(box.yaw * 10) / 10,
    view: { ...box.view },
    light: { ...box.light },
    time: box.time,
    note: box.note,
  };
}

/** Where things go in the box, for a package that spawns its own objects there. */
export function stage() {
  return {
    open: box.open,
    centre: box.centre ? { x: box.centre.x, y: box.centre.y, z: box.centre.z + Lift } : { x: 0, y: 0, z: 0 },
    half: Room.half,
    height: Room.height,
    yaw: 0, // what stands in the box is never moved by a turn, so there is nothing for another package to follow
  };
}

function changed(event = 'changed') {
  const s = state();
  channel.post({ type: 'state', state: s });
  service.emit(event, s);
}

// ---- what was changed in the game, kept so it can be given back --------------------------------------------------------

function readRecord() {
  try {
    return JSON.parse(fs.readFileSync(recordFile, 'utf8'));
  } catch {
    return {};
  }
}
/** Notes a change; a value of undefined takes the note away. */
function remember(change) {
  fs.mkdirSync(pkg.dataDir, { recursive: true });
  fs.writeFileSync(recordFile, JSON.stringify({ ...readRecord(), ...change }));
}
const forget = () => fs.rmSync(recordFile, { force: true });

// ---- the game's side ---------------------------------------------------------------------------------------------------

async function player() {
  const v = await api.GetPlayer(game.instance);
  if (!v) throw new Error('Load a save first: the Shadow Box stands above V.');
  return v;
}
const timeSystem = () => api.GameInstance.GetTimeSystem(game.instance);

/** RESTRICT on V, or off again. */
async function restrict(on) {
  const v = await player();
  for (const id of RESTRICT) {
    if (on) await api.$static('StatusEffectHelper', 'ApplyStatusEffect;GameObjectTweakDBIDFloat', v, id, 0);
    else await api.$static('StatusEffectHelper', 'RemoveStatusEffect;GameObjectTweakDBIDUint32', v, id, 1);
  }
}

/** The game's volume settings: read them, or set the ones given. Answers what they were. */
async function volumes(set) {
  const settings = await api.GameInstance.GetSettingsSystem(game.instance);
  if (!settings) throw new Error('the game has no settings system');
  const was = {};
  for (const name of set ? Object.keys(set) : QUIET) {
    const v = await settings.GetVar('/audio/volume', name);
    if (!v) continue;
    was[name] = await v.GetValue();
    if (set && was[name] !== set[name]) await v.SetValue(set[name]);
  }
  return was;
}

/** Sets the scene tier (4 hides the game's HUD) and answers the one before. */
async function sceneTier(value) {
  const v = await player();
  const defs = await api.GetAllBlackboardDefs();
  const psm = await defs.$get('PlayerStateMachine');
  const system = await api.GameInstance.GetBlackboardSystem(game.instance);
  const board = await system.GetLocalInstanced(await v.GetEntityID(), psm);
  if (!board) throw new Error("V's player-state blackboard is not there");
  const id = await psm.$get('SceneTier');
  const before = await board.GetInt(id);
  await board.SetInt(id, value, true);
  return before;
}

/** A rotation that looks from `at` to `to`: +Y forward, yaw about Z, then pitch about X. */
function lookAt(at, to, around = 0) {
  const d = { x: to.x - at.x, y: to.y - at.y, z: to.z - at.z };
  // Straight down (or up) there is no heading to take from the line: the one it came round from (EDGEmat's ask, 90°).
  const flat = Math.hypot(d.x, d.y) < 1e-4;
  const yaw = (flat ? Math.atan2(-Math.sin(rad(around)), -Math.cos(rad(around))) : Math.atan2(d.y, d.x)) - Math.PI / 2;
  const pitch = Math.atan2(d.z, Math.hypot(d.x, d.y));
  const cz = Math.cos(yaw / 2), sz = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
  return { i: cz * sx, j: sz * sx, k: sz * cx, r: cz * cx };
}
/**
 * A point on a ball round `to`, kept inside the room, and the rotation that looks back at it. `around` is as the player
 * sees it: a turn of the objects takes it round the other way.
 */
function onBall({ around: seen, above, distance }, to) {
  const around = seen - box.yaw;
  const x = Math.cos(rad(around)), y = Math.sin(rad(around));
  // Closer at a wall, never along it: the side it looks from stays.
  const room = (d, from) => (Math.abs(d) < 1e-6 ? Infinity : (Reach - Math.sign(d) * from) / Math.abs(d));
  const flat = Math.min(Math.cos(rad(above)) * distance, Math.max(0, room(x, to.x - box.centre.x)), Math.max(0, room(y, to.y - box.centre.y)));
  const at = {
    x: to.x + x * flat,
    y: to.y + y * flat,
    z: clamp(to.z + Math.sin(rad(above)) * distance, box.centre.z + 0.05, box.centre.z + Room.height - 0.3),
  };
  return { at, orientation: lookAt(at, to, around) };
}
/**
 * What the view turns round: the middle of the floor, or the object `look({ object })` named (EDGEmat's ask: a close-up
 * of one candidate among several), at the view's height, moved sideways by a pan.
 */
function target() {
  const side = rad(box.view.around - box.yaw + 90);
  const o = box.view.object ? objects.get(box.view.object) : undefined;
  const base = o ? poseOf(o).at : box.centre;
  return { x: base.x + Math.cos(side) * box.view.right, y: base.y + Math.sin(side) * box.view.right, z: (o ? base.z : box.centre.z) + box.view.height };
}
/** Where an object stands: its own place on the floor. */
function poseOf(o) {
  const half = rad(o.yaw) / 2;
  return {
    at: { x: box.centre.x + o.at.x, y: box.centre.y + o.at.y, z: box.centre.z + Lift + (o.lift ?? 0) + o.at.z },
    orientation: { i: 0, j: 0, k: Math.sin(half), r: Math.cos(half) },
  };
}

// The mouse moves faster than the game answers: only the newest place is sent, one round at a time.
const dirty = new Set();
let pumping = null;
function move(...what) {
  for (const w of what) dirty.add(w);
  pumping ??= (async () => {
    try {
      while (dirty.size && box.open) {
        const now = new Set(dirty);
        dirty.clear();
        const moves = [];
        if (now.has('view') && camera) {
          const p = onBall(box.view, target());
          moves.push(world.move(camera.id, p.at, p.orientation));
        }
        if (now.has('light') && lamp) {
          const p = onBall(box.light, { x: box.centre.x, y: box.centre.y, z: box.centre.z + box.view.height });
          moves.push(world.move(lamp.id, p.at, p.orientation));
        }
        if (now.has('objects')) {
          for (const o of objects.values()) {
            if (!o.id) continue;
            const p = poseOf(o);
            moves.push(world.move(o.id, p.at, p.orientation));
          }
        }
        for (const r of await Promise.allSettled(moves)) if (r.status === 'rejected') console.log(`Not moved: ${r.reason?.message}`);
      }
    } finally {
      pumping = null;
    }
  })();
  return pumping;
}

// ---- objects -----------------------------------------------------------------------------------------------------------

/** About how big a truck or an AV is, for the view's first distance when nobody says. */
const Big = { height: 3.5, width: 9 };
/** And a motorcycle: its records have bike in their names (Vehicle.v_sportbike1_yaiba_kusanagi_player). */
const Bike = { height: 1.2, width: 2.3 };
const gamePath = (p) => p.trim().replace(/\//g, '\\');
const num = (x, fallback) => (Number.isFinite(x) ? x : fallback);

/** An object as a caller gives it, checked and filled in. Throws in plain words. */
function readObject(o, by) {
  if (!o || typeof o !== 'object') throw new Error('Give an object: { record }, { entity } or { mesh }.');
  const kinds = ['record', 'entity', 'mesh'].filter((k) => typeof o[k] === 'string' && o[k].trim());
  if (kinds.length !== 1) throw new Error('An object is one of: a TweakDB record (record), an .ent (entity) or a .mesh (mesh).');
  const kind = kinds[0];
  const value = kind === 'record' ? o.record.trim() : gamePath(o[kind]);
  if (kind === 'entity' && !/\.ent$/i.test(value)) throw new Error(`${value} is not an .ent file.`);
  if (kind === 'mesh' && !/\.mesh$/i.test(value)) throw new Error(`${value} is not a .mesh file.`);
  const what = { [kind]: value, ...(o.appearance ? { appearance: String(o.appearance) } : {}) };
  const guess = /^Vehicle\.av_/i.test(value) ? Big : /^Vehicle\..*bike/i.test(value) ? Bike : /^Vehicle\./.test(value) ? { height: 1.5, width: 4.8 } : /^Character\./.test(value) ? { height: 1.8, width: 0.8 } : { height: 1, width: 1 };
  const title = String(o.title ?? (kind === 'record' ? value : path.win32.basename(value).replace(/\.\w+$/, '')));
  return {
    // By its file alone, whoever shows it: another look of it, or the same from another tool, takes its place and
    // keeps the view. Two of one file get a number (keysApart).
    key: String(o.key ?? value),
    named: o.key !== undefined,
    title,
    by,
    what,
    at: { x: num(o.at?.x, 0), y: num(o.at?.y, 0), z: num(o.at?.z, 0) },
    yaw: num(o.yaw, 0),
    sized: Number.isFinite(o.size?.height) || Number.isFinite(o.size?.width),
    size: { height: clamp(num(o.size?.height, guess.height), 0.01, Room.height), width: clamp(num(o.size?.width, guess.width), 0.01, Room.half * 2) },
    id: null,
  };
}

/** Objects of one file with no key of their own, told apart: in one call, and beside what is there when `keep`. */
function keysApart(wanted, keep) {
  const taken = new Set(keep ? objects.keys() : []);
  for (const o of wanted) {
    if (!o.named) for (let n = 2, base = o.key; taken.has(o.key); n++) o.key = `${base}#${n}`;
    taken.add(o.key);
  }
  return wanted;
}

const spawnOf = ({ record, entity, mesh, appearance }) =>
  mesh ? { mesh, ...(appearance ? { meshAppearance: appearance } : {}) } : { ...(record ? { record } : { template: entity }), ...(appearance ? { appearance } : {}) };

// What the box took out: REDnode may be making one of them again after an archive swap, and its copy comes a second or
// two later (EDGEweb, 2026-12-30: two of one object in one place, see-through parts drawn twice).
const gone = new Set();
async function letGo(id) {
  gone.add(id.hash);
  await world.remove(id).catch(() => false);
}

/**
 * How far a vehicle is raised to stand on its tyres. Its own middle is at the height of its wheel hubs (its rig), so on
 * the floor as it is it stands half a wheel deep in it (EDGEweb, 2026-12-31). The tyre's radius is in its record; 3 cm
 * less touches the floor, as measured on a car, a pickup and a truck. An AV has no wheels and stands on its own middle.
 */
async function tyres(record) {
  if (!/^Vehicle\./i.test(record ?? '') || /^Vehicle\.av_/i.test(record)) return 0;
  try {
    const wheels = await (await tweakdb.record(record, 'Vehicle'))?.VehWheelDimensionsSetup();
    const radii = [];
    for (const preset of [await wheels?.FrontPreset(), await wheels?.BackPreset()]) if (preset) radii.push(num(await preset.TireRadius(), 0));
    return clamp(Math.max(0, ...radii) - 0.03, 0, 2);
  } catch (err) {
    console.log(`${record}: its wheels' size isn't known, so it may stand in the floor: ${err.message}`);
    return 0;
  }
}

async function put(o) {
  const old = objects.get(o.key);
  if (!old && objects.size >= MostObjects) throw new Error(`The Shadow Box holds ${MostObjects} objects at most.`);
  o.lift = await tyres(o.what.record);
  if (!o.sized && o.lift > 0.5) o.size = { ...Big }; // only a truck has tyres over half a metre
  const p = poseOf(o);
  let id;
  try {
    id = (await world.spawn({ ...spawnOf(o.what), position: p.at, orientation: p.orientation, ground: false, alwaysSpawned: true, tags: [TAG] })).id;
  } catch (err) {
    throw new Error(`${o.title} did not come into the box: ${err.message}. Is its file in the game?`);
  }
  // The new one is in before the old one goes, so a changed object never leaves the box empty.
  objects.set(o.key, { ...o, id });
  if (old?.id) await letGo(old.id);
}
async function take(key) {
  const o = objects.get(key);
  if (!o) return false;
  objects.delete(key);
  if (o.id) await letGo(o.id);
  return true;
}

/** Steps back far enough to see every object whole. */
function frame() {
  let height = 0.2, reach = 0.2;
  for (const o of objects.values()) {
    height = Math.max(height, o.at.z + o.size.height);
    reach = Math.max(reach, Math.hypot(o.at.x, o.at.y) + o.size.width / 2);
  }
  const radius = Math.hypot(height / 2, reach);
  box.view = { around: 30, above: 12, distance: clamp((radius / Math.tan(rad(Fov / 2))) * 1.1, 0.3, Reach), height: height / 2, right: 0 };
  // A lamp a caller placed stays where they put it (EDGEmat's measuring, 2026-12-22: show() moved it in to 2.2 m).
  if (!lampPlaced) box.light.distance = clamp(radius * 2.4, 2.2, 11.5);
  if (box.light.auto) box.light.brightness = litFor(box.light.distance);
  home = { ...box.view };
}

// ---- opening and closing -----------------------------------------------------------------------------------------------

let mounted = false;
/** The room's archive, carried in this package's folder, swapped into the game the first time the box opens. */
async function mount() {
  if (mounted) return '';
  const file = path.join(pkg.dir, ARCHIVE);
  if (!fs.existsSync(file)) return `${ARCHIVE} is missing from the Shadow Box's folder: install it again.`;
  try {
    const r = await archives.reload([file], { refresh: false });
    if (r.failed?.length) return `Its room did not load: ${r.failed[0].why}`;
    mounted = true;
    return '';
  } catch (err) {
    return `${err.message.replace(/^rednode:\s*/, '')}. Allow Archives for the Shadow Box in REDnode's Mod Manager.`;
  }
}

async function open() {
  if (box.open) return;
  box.opening = true;
  changed();
  try {
    await makeRoom();
  } finally {
    box.opening = false;
    if (!box.open) changed();
  }
}

async function makeRoom() {
  const s = await game.state();
  if (!s.world) throw new Error('Load a save first: the Shadow Box stands above V.');
  if (s.menu) throw new Error("Close the game's menu first, then open the Shadow Box.");
  const p = await (await player()).GetWorldPosition();
  // The last box's mouse doesn't count for this one: kept, the first change of state while this one opened closed it
  // (the owner, SB1 on 0.1.4: F10 twice, then View again, showed it for a moment).
  interactive = false;
  const why = await mount();
  // High above anything the game builds, over V, whatever V stands in: indoors, 40 m above V put the room among a
  // building's upper floors (SB1 run 4). The camera goes there and comes back, as EDGEbuilder's editor camera does;
  // EDGEbuilder's B2b test found the world stays loaded with the camera far from V (the owner's idea, 2026-12-21).
  box.centre = { x: p.X, y: p.Y, z: Math.max(AboveWorld, p.Z + 40) };
  box.yaw = 0;
  box.note = '';
  const at = { ground: false, alwaysSpawned: true, tags: [TAG] };
  try {
    try {
      room = (await world.spawn({ template: ROOM, position: box.centre, ...at })).id;
    } catch (err) {
      throw new Error(why || `The Shadow Box's room did not come: ${err.message}`);
    }
    box.open = true;
    const l = onBall(box.light, { x: box.centre.x, y: box.centre.y, z: box.centre.z + box.view.height });
    const lampIn = await world.spawn({ template: LAMP, position: l.at, orientation: l.orientation, ...at });
    const lampEntity = lampIn.entity ?? (await world.entity(lampIn.id));
    lamp = { id: lampIn.id, ref: lampEntity ? await lampEntity.FindComponentByName('lamp') : null };
    await lampLook();
    const c = onBall(box.view, target());
    const component = await api.$new('gameCameraComponent', { name: CAMERA });
    const camIn = await world.spawn({ template: EMPTY, position: c.at, orientation: c.orientation, components: [component], ...at });
    const camEntity = camIn.entity ?? (await world.entity(camIn.id));
    camera = { id: camIn.id, ref: (camEntity ? await camEntity.FindComponentByName(CAMERA) : null) ?? component };
    remember({ camera: true });
    await camera.ref.SetFOV(Fov).catch(() => undefined);
    await camera.ref.Activate(0, false);
    await sceneTier(HUD_HIDDEN)
      // Tier 0 is what a save reads while it is still loading; play is tier 1.
      .then((was) => remember({ tier: was === HUD_HIDDEN || was === 0 ? 1 : was }))
      .catch((err) => console.log(`The HUD stays: ${err.message}`));
    await ui.solo(true).catch(() => undefined); // until the player allows it, other windows stay
    // Written down before it is changed, so a crash gives it back too.
    await volumes()
      .then((was) => (remember({ volumes: was }), volumes(Object.fromEntries(Object.keys(was).map((k) => [k, 0])))))
      .catch((err) => console.log(`The world's sound stays: ${err.message}`));
    // Noted first, so a crash takes them off too.
    remember({ restricted: true });
    await restrict(true).catch((err) => console.log(`V can still fire and move: ${err.message}`));
    interactive = was.overlay === 'interactive'; // opened with the cursor already there: leaving it closes the box
    // The mouse, the keys and Esc for the box at once, with only its window shown (the owner, SB1 run 5: no control
    // until F10, and Esc opened the game's menu). F10 still wins, and closes the box as before.
    if (typeof ui.takeMouse === 'function') {
      took = await ui.takeMouse(true).catch((err) => (console.log(`The mouse stays the game's: ${err.message}`), false));
      // Refused, most often for want of the Solo permission (reset after an update, the owner's sitting of 2026-12-21):
      // said, so the player knows why F10 is needed and how to have the box take the mouse itself.
      if (!took) box.note = NoMouse;
    }
    // The world's glowing pins stay out of the room (REDnode 0.102.2, #75). They come back when solo ends.
    if (typeof ui.hidePins === 'function') await ui.hidePins(true).catch((err) => console.log(`The world pins stay: ${err.message}`));
  } catch (err) {
    box.open = true; // so giveBack takes out what came
    await giveBack();
    throw err;
  }
}

/** V's view, time and the HUD as they were, and everything the box spawned gone. */
async function giveBack() {
  const was = readRecord();
  const tries = async (what, p) => {
    try {
      await p();
    } catch (err) {
      console.log(`${what} was not given back: ${err.message}`);
    }
  };
  if (camera || was.camera) {
    await tries("V's view", async () => {
      if (camera) await camera.ref.Deactivate(0, false).catch(() => undefined);
      await (await (await player()).GetFPPCameraComponent()).Activate(0, false);
    });
  }
  if (was.paused) await tries('Time', async () => (await timeSystem()).SetPausedState(false, PAUSE));
  if (was.tier !== undefined) await tries('The HUD', () => sceneTier(was.tier));
  if (was.volumes) await tries('The sound', () => volumes(was.volumes));
  if (was.restricted) await tries("V's weapons and movement", () => restrict(false));
  // One being made again right now is in neither list of REDnode's, so the box's own ids count too.
  for (const id of [room, lamp?.id, camera?.id, ...[...objects.values()].map((o) => o.id)]) if (id) gone.add(id.hash);
  for (const s of world.spawned()) await letGo(s.id);
  if (took) await ui.takeMouse(false).catch(() => undefined);
  took = false;
  await ui.solo(false).catch(() => undefined);
  objects.clear();
  dirty.clear();
  room = lamp = camera = home = box.centre = null;
  box.open = false;
  interactive = false;
  // The next one opens with the lamp as it is at first, not as the last tool or player left it (EDGEweb, 2026-12-31).
  lampPlaced = false;
  box.light = firstLight();
  box.title = '';
  forget();
}

async function stopTime(stopped) {
  if (stopped) remember({ paused: true });
  await (await timeSystem()).SetPausedState(stopped, PAUSE);
  if (!stopped) remember({ paused: undefined });
  box.time = stopped ? 'stopped' : 'running';
}

async function lampLook() {
  if (!lamp?.ref) throw new Error("The Shadow Box's lamp has no light in it.");
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(box.light.color.slice(i, i + 2), 16));
  await lamp.ref.SetIntensity(box.light.brightness, 0);
  // The beam's width: the outer angle, the inner 20° less, so its edge stays soft. Wide and overhead, the floor is lit
  // evenly enough to compare materials side by side (EDGEmat's ask, 2026-12-22).
  const beam = box.light.beam ?? Beam;
  await Promise.resolve()
    .then(() => lamp.ref.SetAngles(Math.max(5, beam - 20), beam, 0))
    .catch((err) => console.log(`The lamp's beam: ${err.message}`));
  await lamp.ref.SetColor({ Red: r, Green: g, Blue: b, Alpha: 255 }, 0).catch((err) => console.log(`The lamp's color: ${err.message}`));
}

// ---- what callers and the page ask -------------------------------------------------------------------------------------

// One change at a time: two tools may ask at once, and each waits for the game.
let line = Promise.resolve();
function inTurn(fn) {
  const run = line.then(fn, fn);
  line = run.catch(() => undefined);
  return run;
}

/** Objects into the box, opening it first. `keep`: beside what is there; otherwise they replace it. */
export function show(list, { by = 'A package', title = '', files = [], time, keep = false, keepView = false } = {}) {
  return inTurn(async () => {
    const given = (Array.isArray(list) ? list : [list]).filter((x) => x !== undefined && x !== null);
    const wanted = keysApart(given.map((o) => readObject(o, by)), keep);
    if (wanted.length > MostObjects) throw new Error(`The Shadow Box holds ${MostObjects} objects at most.`);
    for (const f of files) if (typeof f !== 'string' || !path.isAbsolute(f) || !/\.(archive|xl|yaml)$/i.test(f)) throw new Error(`files takes full paths of .archive, .xl or .yaml files; ${f} is not one.`);
    if (files.length) {
      const r = await archives.reload(files, { refresh: false });
      if (r.failed?.length) throw new Error(`${path.basename(r.failed[0].file)} did not load: ${r.failed[0].why}`);
    }
    const fresh = !box.open;
    await open();
    const before = new Set(objects.keys());
    try {
      for (const o of wanted) await put(o);
    } catch (err) {
      // Opened for something the game can't show: not left standing in an empty black room.
      if (fresh) {
        await giveBack();
        changed('closed');
      }
      throw err;
    }
    if (!keep) for (const key of before) if (!wanted.some((o) => o.key === key)) await take(key);
    box.by = by;
    box.title = title || wanted.map((o) => o.title).join(', ');
    // The same object changed keeps the view, so a before and an after can be compared. keepView keeps it whatever comes
    // in, so pictures taken for measuring stay comparable (EDGEmat's ask, 2026-12-22: add() stepped back).
    if (fresh || (!keepView && !wanted.every((o) => before.has(o.key)))) {
      if (!keep) box.yaw = 0;
      frame();
      await lampLook();
    }
    // Stopped last: something spawned into a stopped world may not draw itself.
    const want = time ?? (fresh ? 'stopped' : box.time);
    if (fresh || want !== box.time) await stopTime(want === 'stopped');
    move('view', 'light', 'objects');
    changed(fresh ? 'opened' : 'changed');
    return state();
  });
}
export const remove = (key) =>
  inTurn(async () => {
    if (!(await take(key))) throw new Error(`There is no "${key}" in the Shadow Box.`);
    changed();
    return state();
  });

const mustBeOpen = () => {
  if (!box.open) throw new Error('The Shadow Box is closed: show something in it first.');
};
/** What is in the box turned, in degrees: `to` an angle, or `by` some more. Time may be stopped or running. */
export function turn({ to, by } = {}) {
  mustBeOpen();
  box.yaw = (((num(to, box.yaw + num(by, 0)) % 360) + 360) % 360);
  move('view', 'light');
  changed();
  return state();
}
export function look(v = {}) {
  mustBeOpen();
  if (v.reset && home) box.view = { ...home };
  // One object to look at: aimed at its middle, near enough to see it whole; '' goes back to the middle of the floor.
  let fit = {};
  if (v.object !== undefined) {
    const o = v.object ? objects.get(String(v.object)) : undefined;
    if (v.object && !o) throw new Error(`There is no "${v.object}" in the Shadow Box.`);
    fit = o
      ? { object: o.key, height: o.size.height / 2, right: 0, distance: clamp((Math.hypot(o.size.height / 2, o.size.width / 2) / Math.tan(rad(Fov / 2))) * 1.2, 0.3, Reach) }
      : { object: undefined, height: home?.height ?? box.view.height, right: 0 };
  }
  const now = { ...box.view, ...fit };
  box.view = {
    around: (((num(v.around, now.around) % 360) + 360) % 360),
    above: clamp(num(v.above, now.above), -60, 90),
    distance: clamp(num(v.distance, now.distance), 0.05, Reach),
    height: clamp(num(v.height, now.height), 0, Room.height - 0.5),
    right: clamp(num(v.right, now.right), -5, 5),
    ...(now.object && !v.reset ? { object: now.object } : {}),
  };
  move('view');
  changed();
  return state();
}
export async function light(v = {}) {
  mustBeOpen();
  if (v.color !== undefined && !/^#[0-9a-f]{6}$/i.test(v.color)) throw new Error('A lamp color is #rrggbb, such as #ffd9a0.');
  const now = box.light;
  const distance = clamp(num(v.distance, now.distance), 0.5, LampReach);
  const auto = v.brightness === undefined && now.auto;
  box.light = {
    around: (((num(v.around, now.around) % 360) + 360) % 360),
    above: clamp(num(v.above, now.above), 0, 90),
    distance,
    brightness: auto ? litFor(distance) : clamp(num(v.brightness, now.brightness), 0, 100000),
    color: (v.color ?? now.color).toLowerCase(),
    beam: clamp(num(v.beam, now.beam ?? Beam), 20, 170),
    auto,
  };
  if (v.distance !== undefined) lampPlaced = true;
  if (box.light.brightness !== now.brightness || v.color !== undefined || v.beam !== undefined) await lampLook();
  move('light');
  changed();
  return state();
}
export const time = (how) =>
  inTurn(async () => {
    mustBeOpen();
    await stopTime(how !== 'running');
    changed();
    return state();
  });
export const close = (why = '') =>
  inTurn(async () => {
    if (box.open) {
      await giveBack();
      box.note = why;
      changed('closed');
    }
    return state();
  });

// ---- the page, and the game's own changes ------------------------------------------------------------------------------

const say = (err) => {
  box.note = err.message;
  console.log(err.message);
  changed();
};
channel.on((m) => {
  Promise.resolve()
    .then(() => {
      switch (m?.type) {
        case 'hello':
          return changed();
        case 'drag': {
          if (!box.open) return;
          const { x = 0, y = 0 } = m;
          if (m.what === 'turn') turn({ by: x * 0.4 });
          else if (m.what === 'view') look({ around: box.view.around - x * 0.3, above: box.view.above + y * 0.3 });
          else if (m.what === 'pan') look({ right: box.view.right + x * box.view.distance * 0.0007, height: box.view.height + y * box.view.distance * 0.0007 });
          else if (m.what === 'lamp') return light({ around: box.light.around + x * 0.4, above: box.light.above - y * 0.3 });
          return;
        }
        case 'zoom':
          return box.open && look({ distance: box.view.distance * 1.12 ** clamp(num(m.steps, 0), -8, 8) });
        case 'reset':
          if (!box.open) return;
          box.yaw = 0;
          move('light');
          return look({ reset: true });
        case 'light':
          return light(m.light);
        case 'time':
          return time(m.time);
        case 'show':
          return show(m.object, { by: 'You' });
        case 'remove':
          return remove(m.key);
        case 'close':
          return close();
      }
    })
    .catch(say);
});

// A spawn REDnode made again after an archive swap (a tool's changed file) has a new id.
world.onRespawn((before, after) => {
  // Its copy of something the box has let go of: nobody else would take it out.
  if (gone.has(before.hash)) return void letGo(after);
  for (const o of objects.values()) if (o.id?.hash === before.hash) o.id = after;
  move('objects');
});

game.onState((s) => {
  const before = was;
  was = s;
  if (box.open && !s.world) {
    // A load took the world, and everything in it, away. What is left to give back waits for the new one.
    objects.clear();
    room = lamp = camera = box.centre = null;
    box.open = false;
    box.note = 'A save was loaded, so the box closed.';
    changed('closed');
    return;
  }
  // Left over from a crash, a hot reload or a load: given back once V is in the world.
  if (!box.open && s.world && !before.world && Object.keys(readRecord()).length) void inTurn(giveBack).catch(say);
  if (!box.open) return;
  if (s.overlay === 'interactive') {
    interactive = true;
    if (box.note === NoMouse) box.note = NoMouseNext;
    if (before.overlay !== s.overlay) changed();
  }
  // Esc, F10 or a click outside: the player is done with the box. One opened from the desktop stays until then.
  else if (interactive) void close();
  if (s.menu && !before.menu) void close("The game's menu was opened, so the box closed.");
});
