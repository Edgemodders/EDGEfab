// The Shadow Box's service: how every other package, EDGE tool and assistant puts objects in it (EDGEfab
// docs/shadow-box.md). A REDnode package connects by this package's id or its role:
//
//   const box = await service.connect('shadow-box');       // or: await use('shadow-box')
//   await box.show({ mesh: 'base\\...\\crate.mesh' });
//
// A tool on the PC calls the same functions through REDnode's editor channel (packages/shadow-box/client), and an
// assistant sees each one marked @tool as shadow_box__<name>. REDnode reads the JSDoc below for the descriptions and the
// argument checks, so it is written by hand. Functions are only ever added: a change that breaks callers gets a new name.

import { service } from 'rednode';
import * as box from './box.mjs';

/** Who is calling, as the panel shows it: "EDGEmat", "EDGEbuilder", an assistant's client. */
function caller() {
  const c = service.caller();
  return c?.editor ?? c?.assistant ?? c?.name ?? 'A package';
}

/**
 * @event opened {{ open: boolean, by: string }} The box opened with something in it. The data is what state() answers.
 * @event changed {{ open: boolean, by: string }} What is in the box, the view, the lamp or the time changed. The data is what state() answers.
 * @event closed {{ open: boolean, note: string }} The box closed, by a call or by the player; note says why when it wasn't asked for.
 */

/**
 * Shows objects in the Shadow Box: a black room above V with one lamp, time standing still, where the player turns the object with the mouse. Opens the box if it is closed, and replaces what was in it. Each object is one of: record (a TweakDB record, such as Vehicle.v_sport2_quadra_type66_player), entity (an .ent game path) or mesh (a .mesh game path), each with an optional appearance. The game must have the file: give changed or new archives in files, and they are swapped in first. Showing an object again with the same key keeps the view, so a before and an after can be compared. V is not moved; the box closes with Esc, or with close().
 * @tool
 * @param {{ record?: string, entity?: string, mesh?: string, appearance?: string, title?: string, key?: string, at?: { x?: number, y?: number, z?: number }, yaw?: number, size?: { height?: number, width?: number } }[]} objects The objects, 12 at most. title: its name on the panel. key: its name for remove() and for showing it again; made from its file when left out. at: metres from the middle of the floor. yaw: degrees. size: its height and width in metres when known, so the view stands at the right distance.
 * @param {{ title?: string, files?: string[], time?: 'stopped' | 'running', keepView?: boolean }} [options] title: a line for the panel, such as "Rusty crate, before and after". files: full paths of .archive files (and their .xl or .yaml) to swap into the game first; they stay installed. time: 'running' for something that moves, such as an animation or an effect; 'stopped' otherwise. keepView: true leaves the view exactly where it is, even for a new object, so pictures taken for measuring stay comparable; otherwise a new object makes the view step back to see everything.
 * @returns {{ open: boolean, by: string, title: string, time: string, note: string }} The box as it is now; state() answers the same with its objects, view and lamp.
 * @timeout 60000
 */
export function show(objects, options = {}) {
  return box.show(objects, { ...options, by: caller() });
}

/**
 * Puts objects in the Shadow Box beside what is there, for comparing. Give each an at, or they stand in the same place. Opens the box if it is closed.
 * @tool
 * @param {{ record?: string, entity?: string, mesh?: string, appearance?: string, title?: string, key?: string, at?: { x?: number, y?: number, z?: number }, yaw?: number, size?: { height?: number, width?: number } }[]} objects As in show().
 * @param {{ title?: string, files?: string[], time?: 'stopped' | 'running', keepView?: boolean }} [options] As in show().
 * @returns {{ open: boolean, by: string, title: string, time: string, note: string }} The box as it is now.
 * @timeout 60000
 */
export function add(objects, options = {}) {
  return box.show(objects, { ...options, by: caller(), keep: true });
}

/**
 * Takes one object out of the Shadow Box.
 * @tool
 * @param {string} key The object's key, as state() lists it.
 * @returns {{ open: boolean, by: string, title: string, time: string, note: string }} The box as it is now.
 */
export function remove(key) {
  return box.remove(key);
}

/**
 * Turns what is in the Shadow Box round the middle of its floor.
 * @tool
 * @param {{ to?: number, by?: number }} turn to: an angle in degrees, 0 as it was shown. by: some degrees more.
 * @returns {{ open: boolean, yaw: number }} The box as it is now. Nothing in it moves: the view and the lamp go round it, so a car turns too, and so does what another package put there.
 */
export function turn(turn) {
  return box.turn(turn);
}

/**
 * Moves the Shadow Box's view. Leave out what should stay.
 * @tool
 * @param {{ around?: number, above?: number, distance?: number, height?: number, right?: number, object?: string, reset?: boolean }} view around: degrees round the object. above: degrees over it, -60 to 90 (90 looks straight down). distance: metres from it, 0.05 for a close-up. height: how high over the floor the view looks, in metres. right: metres to the side. object: an object's key, as state() lists it, to aim at its middle from near enough to see it whole; '' goes back to the middle of the floor. reset: back to where it stood when the object was shown.
 * @returns {{ open: boolean, view: { around: number, above: number, distance: number, height: number, right: number, object?: string } }} The box as it is now.
 */
export function look(view) {
  return box.look(view);
}

/**
 * Moves or changes the Shadow Box's lamp. Leave out what should stay.
 * @tool
 * @param {{ around?: number, above?: number, distance?: number, brightness?: number, color?: string, beam?: number }} lamp around and above: degrees, as in look() (above 90 is straight overhead). distance: metres. brightness: in lumen, 0 is off; until one is set it follows the lamp's distance (about 360 for a small prop, 4000 for a car), so a small object isn't washed out. color: #rrggbb. beam: how wide the lamp's light spreads, in degrees, 20 to 170, 75 at first. A low lamp (above 5 to 15) shows scratches and bumps. To compare materials side by side, light the floor evenly: above 90, distance 6, beam 150.
 * @returns {{ open: boolean, light: { around: number, above: number, distance: number, brightness: number, color: string, beam: number, auto: boolean } }} The box as it is now. light.auto: nobody has set the brightness, so it follows the distance.
 */
export function light(lamp) {
  return box.light(lamp);
}

/**
 * Stops the game's time in the Shadow Box, or lets it run so an animation or an effect plays.
 * @tool
 * @param {'stopped' | 'running'} time
 * @returns {{ open: boolean, time: string }} The box as it is now.
 */
export function time(time) {
  return box.time(time);
}

/**
 * Closes the Shadow Box: the view, the time and the HUD as they were, everything in it gone.
 * @tool
 * @returns {{ open: boolean }} The box as it is now.
 */
export function close() {
  return box.close();
}

/**
 * What is in the Shadow Box: whether it is open, who showed it, its objects (with their keys and entity ids), the view, the lamp and the time.
 * @tool
 * @readonly
 * @returns {{ open: boolean, by: string, title: string, objects: { key: string, title: string, by: string, entityId: string }[], yaw: number, time: string, note: string }}
 */
export function state() {
  return box.state();
}

/**
 * Where the Shadow Box is, for a package that spawns its own objects in it, such as a person playing a clip or an effect: the middle of its floor in world metres, and the room's size. Show something first, or an empty box with open(). What such a package spawns is its own: it removes it when closed is sent.
 * @readonly
 * @returns {{ open: boolean, centre: { x: number, y: number, z: number }, half: number, height: number, yaw: number }} centre: the middle of the floor. half: metres from there to a wall. height: to the ceiling. yaw: always 0. A turn takes the view and the lamp round, so what stands in the box, yours too, turns in the picture and stays where it was put.
 */
export function stage() {
  return box.stage();
}

/**
 * Opens the Shadow Box with nothing in it, for a package that spawns its own objects there (see stage()).
 * @param {{ title?: string, files?: string[], time?: 'stopped' | 'running' }} [options] As in show().
 * @returns {{ open: boolean, centre: { x: number, y: number, z: number }, half: number, height: number, yaw: number }} As stage() answers.
 * @timeout 60000
 */
export async function open(options = {}) {
  await box.show([], { ...options, by: caller() });
  return box.stage();
}
