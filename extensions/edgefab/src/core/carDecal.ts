// FVa2's second step, decals (plan.md, "FVa in stages"): FMb's game decals (core decal.ts) on a part of a car, in a
// look of the modder's own. A decal is a patch of the part's surface, lifted 2 mm, in the car's space as the view draws
// it (the game's forward is the view's -Z, so FMb's sides hold: front, back, left and right as you face the car's
// front, top). Unlike weathering it adds no layer to the paint, so the paint's 20-layer limit doesn't touch it. It
// stays on the Desk: FVa3 writes each patch into the game as a mesh of its own on the part's slot.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";
import { onDisk } from "./gamePath";
import { decalPicture, decalSide, findDecal, gameDecals, makePatch, writePatch, DecalError } from "./decal";
import { history, readShape } from "./weather";
import { findLook, plainLook, readVehicleItem, showLook, vehicleFile, vehicleRaw, VehicleError, viewIsCurrent, type CarDecal, type VehicleLook, type VehicleRecord } from "./vehicle";

const writeItem = (folder: string, v: VehicleRecord) => fs.writeFileSync(vehicleFile(vehicleRaw(folder)), JSON.stringify(v, null, 2));
const round = (x: number) => Math.round(x * 1000) / 1000;

function ownLook(v: VehicleRecord, words: string): VehicleLook {
  const l = findLook(v, words) ?? v.looks.find((x) => x.made && x.made.title.toLowerCase() === words.toLowerCase().trim());
  if (!l) throw new VehicleError(`${v.title} has no look ${words}. Its looks: ${v.looks.map(plainLook).join(", ")}.`);
  if (!l.made) throw new VehicleError(`${plainLook(l)} is one of the game's looks, which stay as they are. Make a new look from it first (New Look from This One), then put decals on that.`);
  return l;
}

export interface CarDecalRequest {
  folder: string;
  look: string;
  /** The part, by its plain name ("body", "hood", "front left door") or its component. */
  part: string;
  /** The game decal: its .mi path, file name, or words in its name (fab_decal 'list' lists them). */
  decal: string;
  /** front (default for most parts; top for the hood, trunk and roof), back, left, right or top; left and right are the
   *  car's own (the driver's left), as its parts are named. */
  side?: string;
  /** Across that side of the part, 0 to 1: left to right, bottom to top. The middle by default. */
  at?: [number, number];
  /** Its width in metres (0.3 by default); its height follows the picture's shape unless given. */
  width?: number;
  height?: number;
  turn?: number;
  call: BridgeCall;
  log?: (line: string) => void;
  version?: string;
}

export interface CarDecalResult {
  look: string;
  decal: CarDecal;
  triangles: number;
  /** Another part in front of the spot, seen from the side placed from, and how far in front (metres). */
  hidden?: { part: string; by: number };
  setBack: number;
  bridged?: number;
  ahead?: { by: number; share: number };
  notes: string[];
}

/** The sides a decal goes on from, in a car's own words. The spot across a side is as you look at it; the top as
 *  seen from in front of the car (a hood's picture reads upright from there). */
export const CarDecalSides = [
  { id: "left", label: "Left side", detail: "the driver's side, as the front left door" },
  { id: "right", label: "Right side", detail: "as the front right door" },
  { id: "front", label: "Front", detail: "" },
  { id: "back", label: "Back", detail: "" },
  { id: "top", label: "Top", detail: "the hood, roof and trunk, as seen from in front of the car" },
] as const;

/** A part of a look by its plain name or component. */
function partOf(look: VehicleLook, words: string) {
  const w = words.toLowerCase().trim();
  const flat = (s: string) => s.toLowerCase().replace(/[\s_\-]+/g, "");
  const p = look.parts.find((x) => x.name.toLowerCase() === w) ?? look.parts.find((x) => x.component.toLowerCase() === w) ?? look.parts.find((x) => flat(x.name) === flat(w));
  if (!p) throw new VehicleError(`${plainLook(look)} has no part ${words}. Its parts: ${look.parts.filter((x) => !x.off).map((x) => x.name).join(", ")}.`);
  if (p.off) throw new VehicleError(`${p.name} is off in ${plainLook(look)}: turn it on first (Parts On or Off...).`);
  return p;
}

/** Puts one of the game's decals on a part of a car, in a look of the modder's own. Draw the look again after. */
export async function decalCar(req: CarDecalRequest): Promise<CarDecalResult> {
  let v = readVehicleItem(req.folder);
  let look = ownLook(v, req.look);
  const part = partOf(look, req.part);
  const decal = findDecal(await gameDecals(req.call, { log: req.log }), req.decal);
  // A car's left and right are its own (the driver's left, as its parts are named: front left door), not FMb's "as you
  // face its front": the first try put a decal for the left door's outside on its inside, coming in from the right.
  const said = decalSide(req.side ?? (part.component.startsWith("hood") || part.component.startsWith("trunk") || /roof/.test(part.component) ? "top" : "front")).id;
  const side = decalSide(said === "left" ? "right" : said === "right" ? "left" : said);
  const at: [number, number] = [Math.min(1, Math.max(0, req.at?.[0] ?? 0.5)), Math.min(1, Math.max(0, req.at?.[1] ?? 0.5))];
  const width = req.width ?? 0.3;
  if (!(width > 0.01 && width <= 10)) throw new DecalError("A decal is between 1 cm and 10 m wide.");
  const height = req.height ?? (decal.width && decal.height ? (width * decal.height) / decal.width : width);
  const turn = req.turn ?? 0;
  const notes: string[] = [];

  // The shape: the look's view, drawn first if another look is shown.
  const raw = vehicleRaw(req.folder);
  const view = path.join(raw, "view.glb");
  if (!viewIsCurrent(req.folder, v, look)) {
    req.log?.(`drawing ${plainLook(look)} to place on`);
    await showLook(req.folder, look.name, { call: req.call, log: req.log });
    v = readVehicleItem(req.folder);
    look = ownLook(v, req.look);
  }
  const model = await readShape(view, (node) => node === part.component, false);
  // A part by the view's node a triangle came from (its nodes are the parts' components).
  const partAt = (tri: number) => {
    const node = tri >= 0 ? model.nodeNames[model.nodeOf[tri]] : undefined;
    return look.parts.find((p) => p.component === node)?.name ?? (node && /^decal_\d+$/.test(node) ? `another decal (${node})` : undefined);
  };
  let patch;
  try {
    patch = makePatch(model, { side, at, width, height, turn, lift: 0.002 });
  } catch (e) {
    // The body has openings where the doors, hood and trunk sit: name what is there instead.
    const there = e instanceof DecalError ? partAt((e as DecalError & { hitTri?: number }).hitTri ?? -1) : undefined;
    if (there) throw new VehicleError(`The ${part.name} isn't there from the ${said} at that spot: the ${there} is. Put the decal on the ${there}, or pick another spot.`);
    throw e;
  }
  let hidden: CarDecalResult["hidden"];
  if (patch.hidden) {
    const by = partAt(patch.hidden.tri) ?? "another part";
    hidden = { part: by, by: round(patch.hidden.by) };
    notes.push(`Seen from the ${said}, ${by} sits ${Math.round(patch.hidden.by * 100)} cm in front of that spot, so the decal may be hidden behind it. Try another spot, or put it on ${by}.`);
  } else if (patch.setBack > 0.05) notes.push(`That spot is ${Math.round(patch.setBack * 100)} cm back from the ${said} of the ${part.name}, in a recess: in the game it may sit in shadow.`);

  const taken = new Set((look.decals ?? []).map((d) => d.id));
  let k = 1;
  while (taken.has(`decal_${k}`)) k++;
  const id = `decal_${k}`;
  const dir = path.join("looks", look.appLook, "decals");
  const patchFile = path.join(dir, `${id}.glb`);
  await writePatch(patch, path.join(raw, patchFile), id);
  const picture = (await decalPicture(req.call, decal, path.join(raw, dir, `${id}.png`), notes)) ? path.join(dir, `${id}.png`) : undefined;
  const placed: CarDecal = {
    id, mi: decal.mi, title: decal.title, part: part.component, partName: part.name, side: said, at, width: round(width), height: round(height), turn,
    patch: patchFile.split(path.sep).join("/"), ...(picture ? { picture: picture.split(path.sep).join("/") } : {}),
  };
  look.decals = [...(look.decals ?? []), placed];
  writeItem(req.folder, v);
  history(req.folder, `put the decal ${decal.title} on the ${part.name} (${said}) in the look ${plainLook(look)}`, req.version);
  if (patch.bridged) notes.push(`It lies flat over a seam or groove there, up to ${Math.max(1, Math.round(patch.bridged * 1000))} mm deep, as a sticker would.`);
  const ahead = patch.ahead ? { by: round(patch.ahead.by), share: Math.round(patch.ahead.share * 100) / 100 } : undefined;
  if (ahead) notes.push(`About ${Math.round(ahead.share * 100)}% of it is hidden from the ${said} behind the ${part.name}'s own surface in front of that spot. Try another spot, or make it smaller.`);
  notes.push("It stays on the Desk with the look: putting a look into a project comes next.");
  return { look: look.name, decal: placed, triangles: patch.indices.length / 3, ...(hidden ? { hidden } : {}), setBack: round(patch.setBack), ...(patch.bridged ? { bridged: round(patch.bridged) } : {}), ...(ahead ? { ahead } : {}), notes };
}

/** Takes a decal off a look (by its id, its title, or "all"). Draw the look again after. */
export function undecalCar(folder: string, lookName: string, which: string): { look: string; changed: string[]; notes: string[] } {
  const v = readVehicleItem(folder);
  const look = ownLook(v, lookName);
  const w = which.toLowerCase().trim();
  const gone = (look.decals ?? []).filter((d) => w === "all" || d.id === w || d.title.toLowerCase() === w);
  if (!gone.length) return { look: look.name, changed: [], notes: [`${plainLook(look)} has no decal ${which}. Its decals: ${(look.decals ?? []).map((d) => `${d.id} ${d.title} on the ${d.partName}`).join(", ") || "none"}.`] };
  const raw = vehicleRaw(folder);
  for (const d of gone) {
    fs.rmSync(onDisk(raw, d.patch), { force: true });
    if (d.picture) fs.rmSync(onDisk(raw, d.picture), { force: true });
  }
  look.decals = (look.decals ?? []).filter((d) => !gone.includes(d));
  if (!look.decals.length) delete look.decals;
  writeItem(folder, v);
  return { look: look.name, changed: gone.map((d) => `${d.title} off the ${d.partName}`), notes: [] };
}

/** A look's decals in plain words. */
export function describeCarDecals(look: VehicleLook): string[] {
  return (look.decals ?? []).map((d) => `Decal ${d.title} on the ${d.partName} (${d.side}, ${Math.round(d.width * 100)} × ${Math.round(d.height * 100)} cm)`);
}
