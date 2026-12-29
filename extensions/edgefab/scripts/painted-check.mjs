// GM8, what's painted on a part (docs/testing.md, "GM8: What's painted on a part"): pictures made here, clean and with
// rust, a shadow, lettering and a camouflage, sorted; then a crate whose painted body has rust and lettering, matched:
// the paint by itself, the rust as a game layer, the lettering as a decal over it in the view and in a project; a thing
// called something else; Rename. The second half needs REDbridge and the game's files, not the game running, and a build
// with EDGEmat's `given` (its #32): npm run build:edgemat until edgemat-core 0.6 is on npm.
// Usage: node scripts/painted-check.mjs [--sort]   (--sort: only the first half, without the game's files)
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-painted-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");
const { PNG } = require("pngjs");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

// ---- the pictures ----------------------------------------------------------------------------------------------------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const cloud = (x, y) => smooth(x * 5, y * 5) * 0.55 + smooth(x * 13 + 7, y * 13) * 0.3 + smooth(x * 40, y * 40 + 3) * 0.15;
const Size = 512, N0 = core.SortSize;
const picture = (at) => {
  const p = new PNG({ width: Size, height: Size });
  for (let y = 0; y < Size; y++) for (let x = 0; x < Size; x++) p.data.set([...at(x / Size, y / Size).map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], (y * Size + x) * 4);
  return p;
};
const paint = (x, y, c = [49, 56, 62]) => { const v = (hash(x * 999, y * 777) - 0.5) * 6; return c.map((q) => q + v); };
const rusty = (x, y) => cloud(x, y) > 0.62;
const rust = (x, y) => { const v = hash(x * 555, y * 333) * 0.5 + 0.75; return [102 * v, 52 * v, 24 * v]; };
// Three upright strokes and a bar, as letters are: a few pixels wide, sharp.
const lettered = (x, y) => y > 0.42 && y < 0.58 && ((x > 0.3 && x < 0.7 && y < 0.445) || [0.32, 0.45, 0.6].some((q) => Math.abs(x - q) < 0.018));
const share = (s, k) => s.layers.filter((l) => l.kind === k).reduce((n, l) => n + l.share, 0);
const say = (s) => s.layers.map((l) => `${l.kind} ${Math.round(l.share * 100)}% ${l.color}`).join(", ") + (s.busy ? ", busy" : "");
const far = (a, b) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
const count = (at) => { let n = 0; for (let y = 0; y < Size; y++) for (let x = 0; x < Size; x++) if (at(x / Size, y / Size)) n++; return n / Size / Size; };

const clean = core.sortPaint(picture(paint));
check("clean paint is one thing", clean.layers.length === 1 && !clean.busy, say(clean));
const shaded = core.sortPaint(picture((x, y) => paint(x, y).map((v) => v * (0.6 + 0.6 * smooth(x * 3, y * 3)))));
check("a shadow painted in is part of its paint", shaded.layers.length === 1, say(shaded));
const dirty = picture((x, y) => (lettered(x, y) ? [235, 50, 150] : rusty(x, y) ? rust(x, y) : paint(x, y)));
const sorted = core.sortPaint(dirty);
const rustShare = count((x, y) => rusty(x, y) && !lettered(x, y)), drawnShare = count(lettered);
check("rust and lettering are found, and nothing else", sorted.layers.map((l) => l.kind).sort().join() === "base,drawing,rust", say(sorted));
check("each about as much as was painted", Math.abs(share(sorted, "rust") - rustShare) < 0.03 && Math.abs(share(sorted, "drawing") - drawnShare) < 0.01, `painted rust ${rustShare.toFixed(3)}, lettering ${drawnShare.toFixed(3)}`);
check("the paint under them keeps the clean one's color", far(sorted.layers[0].color, clean.layers[0].color) <= 3, `${sorted.layers[0].color}, clean ${clean.layers[0].color}`);
const camo = core.sortPaint(picture((x, y) => { const v = cloud(x, y); return paint(x, y, v < 0.44 ? [64, 64, 58] : v < 0.53 ? [124, 128, 116] : v < 0.6 ? [103, 116, 80] : [170, 160, 130]); }));
check("a camouflage has no wear and no drawings on it", !camo.layers.some((l) => core.isWear(l.kind) || l.kind === "drawing"), say(camo));

// EDGEweb's run on the building, 2026-12-28: a window was cut in half where it faded, a sign kept only its ring, streaks went.
const maskAt = (s, kind) => { const l = s.layers.find((q) => q.kind === kind); const m = l && PNG.sync.read(l.mask); return (x, y) => (m ? m.data[(Math.floor(y * m.height) * m.width + Math.floor(x * m.width)) * 4] : 0); };
const maskOf = (l) => { const m = PNG.sync.read(l.mask); return (x, y) => m.data[(Math.floor(y * m.height) * m.width + Math.floor(x * m.width)) * 4]; };
const wall = (x, y) => paint(x, y, [140, 135, 118]);
const mix = (a, b, k) => a.map((v, i) => v * (1 - k) + b[i] * k);
const pane = core.sortPaint(picture((x, y) => (x > 0.3 && x < 0.55 && y > 0.3 && y < 0.6 ? (x < 0.315 || x > 0.535 || y < 0.315 || y > 0.585 ? [96, 92, 80] : mix([36, 62, 110], [128, 124, 112], Math.max(0, (y - 0.42) / 0.18)).map((v) => v + (hash(x * 999, y * 777) - 0.5) * 6)) : wall(x, y))));
const inPane = maskAt(pane, "drawing");
check("a window fading to grey is one drawing, and stops at its frame", inPane(0.42, 0.34) > 128 && inPane(0.42, 0.5) > 128 && inPane(0.42, 0.56) > 128 && inPane(0.42, 0.7) === 0 && inPane(0.2, 0.45) === 0, say(pane));
const ring = (x, y) => { const d = Math.hypot(x - 0.5, y - 0.48); return (d > 0.018 && d < 0.024) || (d < 0.02 && Math.abs(x - 0.5 - (y - 0.48)) < 0.004); };
const sign = core.sortPaint(picture((x, y) => (Math.abs(x - 0.5) < 0.032 && Math.abs(y - 0.49) < 0.04 ? (ring(x, y) ? [150, 14, 28] : [205, 210, 222]) : wall(x, y))));
const onSign = maskAt(sign, "drawing");
check("a small sign comes with its plate", onSign(0.476, 0.522) > 128 && onSign(0.5, 0.48) > 128 && onSign(0.5, 0.56) === 0, say(sign));
// The same building, its second run that day: windows and a dark floor came out as torn grime, the wall showing in the panes.
const inBox = (x, y, x0, y0, x1, y1) => x > x0 && x < x1 && y > y0 && y < y1;
const grain = (c, x, y) => c.map((v) => v + (hash(x * 999, y * 777) - 0.5) * 8);
const dark = core.sortPaint(picture((x, y) => (inBox(x, y, 0.2, 0.2, 0.25, 0.26) ? grain([58, 58, 56], x, y)
  : inBox(x, y, 0.188, 0.188, 0.262, 0.272) ? grain([176, 178, 186], x, y)
    : inBox(x, y, 0.6, 0.6, 0.82, 0.8) ? grain([64, 62, 60], x, y)
      : mix(wall(x, y), [52, 50, 48], Math.max(0, Math.min(1, (cloud(x * 2 + 3, y) - 0.6) / 0.1))))));
const drawnAt = maskAt(dark, "drawing"), paintAt = maskAt(dark, "paint"), grimeAt = maskAt(dark, "grime");
check("a pane in a wall is a drawing with its frame, a dark floor a paint of its own, and neither is dirt", drawnAt(0.225, 0.23) > 128 && drawnAt(0.194, 0.23) > 128 && drawnAt(0.15, 0.23) === 0
  && paintAt(0.7, 0.7) > 128 && paintAt(0.62, 0.78) > 128 && grimeAt(0.225, 0.23) === 0 && grimeAt(0.7, 0.7) === 0 && share(dark, "grime") > 0.03, say(dark));
const asKept = (q) => ({ format: 1, picture: "", busy: q.busy, baseVariation: q.baseVariation, things: q.layers.map((l) => ({ id: "", kind: l.kind, color: l.color, share: l.share, ...(l.solid ? { solid: true } : {}) })) });
check("a wall with a dark floor is still matched, a camouflage still kept as its picture", !core.whyKept({ variation: 0.5 }, 0, true, false, () => asKept(dark)) && /it's a picture/.test(core.whyKept({ variation: 0.5 }, 0, true, false, () => asKept(camo))));
const shade = core.sortPaint(picture((x, y) => mix(wall(x, y), [52, 50, 48], Math.max(0, 1 - Math.hypot(x - 0.5, y - 0.5) / 0.25))));
check("a soft shadow is no floor", !shade.layers.some((l) => l.kind === "paint" || l.kind === "drawing"), say(shade));
// Its third run: a pale green side and a beige one came out as one grey-brown, a curtain and a counter half gone with them.
// Pieces of a texture, as Tripo lays them out: a green wall drifting to a pale one with rust on it, a beige wall, a curtain, plain plaster.
const pieces = [[0.03, 0.03, 0.97, 0.45], [0.03, 0.5, 0.6, 0.75], [0.65, 0.5, 0.8, 0.65], [0.85, 0.5, 0.97, 0.62]];
const pieceAt = (x, y) => pieces.findIndex((q) => inBox(x, y, ...q));
const walls = core.sortPaint(picture((x, y) => {
  const k = pieceAt(x, y);
  if (k === 0) return grain(mix(mix([119, 117, 104], [140, 146, 136], Math.max(0, Math.min(1, (x - 0.4) / 0.2))), [92, 58, 38], Math.max(0, Math.min(1, (cloud(x * 4 + 7, y * 2) - 0.62) / 0.06)) * (x > 0.6 ? 1 : 0)), x, y);
  return k === 1 ? grain([112, 102, 80], x, y) : k === 2 ? grain([150, 120, 128], x, y) : k === 3 ? grain([88, 76, 66], x, y) : [0, 0, 0];
}), picture((x, y) => (pieceAt(x, y) < 0 ? [0, 0, 0] : [255, 255, 255])));
const wallAt = walls.layers.filter((l) => l.kind === "paint").map((l) => ({ color: l.color, at: maskOf(l) })), drawnOn = maskAt(walls, "drawing"), rustOn = maskAt(walls, "rust");
const main = walls.layers[0];
const wears = (x, y) => { const on = wallAt.filter((w) => w.at(x, y) > 128); return on.length ? on[0].color : main.color; };
const green = wears(0.1, 0.2), pale = wears(0.8, 0.44), beige = wears(0.3, 0.65);
const mid = Math.max(...wallAt.map((w) => { const a = [...Array(20)].map((_, i) => w.at(0.3 + i * 0.02, 0.2)); return a.filter((v) => v > 20 && v < 235).length; }));
check("a wall in several paints is each of them, one fading into the next, with the rust over both", new Set([green, pale, beige]).size === 3 && mid > 1 && share(walls, "rust") > 0.01, `green ${green}, pale ${pale}, beige ${beige}, ${mid} steps between; ${say(walls)}`);
check("a curtain and a plain piece near the rust's color stay as painted, whole", [[0.66, 0.51], [0.72, 0.57], [0.79, 0.64], [0.86, 0.51], [0.91, 0.56]].every(([x, y]) => drawnOn(x, y) > 128) && drawnOn(0.3, 0.65) === 0 && drawnOn(0.1, 0.2) === 0 && !rustOn(0.91, 0.56), say(walls));
// A clean object in small pieces: a red panel, whole pieces of a dark paint, one of them with the red beside it, and slivers thinner than the mask of what is used sees.
const slivers = [...Array(12)].map((_, i) => [0.62 + i * 0.03, 0.72, 0.62 + i * 0.03 + 0.0012, 0.92]);
// The red panel's own thin tail, two pixels from a dark piece.
const tail = [0.785, 0.24, 0.788, 0.42];
const bits = [[0.02, 0.02, 0.55, 0.9], [0.6, 0.02, 0.78, 0.2], [0.6, 0.24, 0.783, 0.42], [0.82, 0.02, 0.98, 0.3], ...slivers, tail], bitAt = (x, y) => bits.findIndex((q) => inBox(x, y, ...q));
const Fine = 2048, tidyPicture = new PNG({ width: Fine, height: Fine });
for (let y = 0; y < Fine; y++) for (let x = 0; x < Fine; x++) {
  const [u, v] = [(x + 0.5) / Fine, (y + 0.5) / Fine], k = bitAt(u, v);
  tidyPicture.data.set([...(k < 0 ? [0, 0, 0] : k > 3 && k < bits.length - 1 ? [54, 54, 54] : k === bits.length - 1 || (k === 0 && v < 0.75) ? [200, 38, 42] : [58, 28, 28]), 255], (y * Fine + x) * 4);
}
const tidyUsed = picture((x, y) => { const k = bitAt(x, y); return k >= 0 && k < 4 ? [255, 255, 255] : [0, 0, 0]; });
const tidyOn = { pos: new Float32Array(N0 * N0 * 3), facing: new Uint8Array(N0 * N0).fill(255), uv: new Float32Array(N0 * N0 * 2), on: new Uint8Array(N0 * N0), piece: new Int32Array(N0 * N0) };
bits.forEach(([x0, y0, x1, y1], k) => {
  for (let y = Math.floor(y0 * N0); y <= y1 * N0; y++) for (let x = Math.floor(x0 * N0); x <= x1 * N0; x++) {
    const i = y * N0 + x, u = Math.max(x0, Math.min(x1, (x + 0.5) / N0)), v = Math.max(y0, Math.min(y1, (y + 0.5) / N0));
    tidyOn.on[i] = inBox((x + 0.5) / N0, (y + 0.5) / N0, x0, y0, x1, y1) ? 2 : 1;
    tidyOn.facing[i] = 4;
    tidyOn.piece[i] = k === bits.length - 1 ? 0 : k;
    tidyOn.uv.set([u, v], i * 2);
  }
});
const tidy = core.sortPaint(tidyPicture, tidyUsed, true, tidyOn), second = tidy.layers.find((l) => l.kind === "paint"), kept = maskAt(tidy, "drawing");
check("a clean object's other plain color is a paint of the same surface, not a drawing or dirt", second?.same === true && far(second.color, "#3a1c1c") < 6 && maskOf(second)(0.7, 0.1) > 128 && maskOf(second)(0.9, 0.15) > 128 && maskOf(second)(0.3, 0.3) === 0 && !tidy.layers.some((l) => l.kind === "grime"), say(tidy));
check("pieces too thin to be sorted stay as they are painted, none left to the main surface", !!kept && slivers.every(([x0, y0, x1]) => kept((x0 + x1) / 2, y0 + 0.1) > 128), say(tidy));
check("a red piece's thin tail beside a dark piece stays red, and the dark piece dark", [0.26, 0.3, 0.35, 0.4].every((y) => maskOf(second)(0.7865, y) < 128 && maskOf(second)(0.77, y) > 128), [0.26, 0.4].map((y) => maskOf(second)(0.7865, y)).join());
const near = core.sortPaint(picture((x, y) => grain(x < 0.5 ? [122, 121, 113] : [116, 115, 120], x, y)));
const stool = core.sortPaint(picture((x, y) => grain(mix([78, 63, 50], [128, 119, 109], Math.max(0, Math.min(1, (cloud(x * 2, y * 2) - 0.45) / 0.05))), x, y)));
const shutter = core.sortPaint(picture((x, y) => grain(x < 0.5 ? [105, 98, 95] : [89, 78, 76], x, y)), undefined, false);
// One wall 3 m by 1.5 m, its texture cut in two halves and a small square from the middle of the first: that square is paler, the wall round it isn't.
const cut = [[0.02, 0.02, 0.48, 0.48], [0.52, 0.02, 0.98, 0.48], [0.1, 0.6, 0.18, 0.68]], cutAt = (x, y) => cut.findIndex((q) => inBox(x, y, ...q)), N = core.SortSize;
const wallPos = new Float32Array(N * N * 3), wallFace = new Uint8Array(N * N).fill(255);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const [u, v] = [(x + 0.5) / N, (y + 0.5) / N], k = cutAt(u, v), i = y * N + x;
  if (k < 0) continue;
  wallFace[i] = 4;
  wallPos.set(k === 2 ? [0.6 + (u - 0.1) * 3.2, 0.6 + (v - 0.6) * 3.2, 0] : [k * 1.5 + (u - cut[k][0]) * 3.26, (v - 0.02) * 3.26, 0], i * 3);
}
const cutPicture = picture((x, y) => { const k = cutAt(x, y); return k < 0 ? [0, 0, 0] : grain(k === 0 ? [119, 117, 104] : k === 1 ? [140, 146, 136] : [133, 137, 126], x, y); });
const cutUsed = picture((x, y) => (cutAt(x, y) < 0 ? [0, 0, 0] : [255, 255, 255]));
const paleAt = (q) => { const ms = q.layers.filter((l) => l.kind === "paint").map(maskOf); return (x, y) => (ms.some((m) => m(x, y) > 128) ? 1 : 0) ^ (q.layers[0].light > 0.6 ? 1 : 0); };
const flat = paleAt(core.sortPaint(cutPicture, cutUsed)), stood = paleAt(core.sortPaint(cutPicture, cutUsed, () => ({ pos: wallPos, facing: wallFace })));
check("a paler square cut from the middle of a wall goes with the wall it stands in", stood(0.14, 0.64) === stood(0.1, 0.1) && stood(0.9, 0.3) !== stood(0.1, 0.1) && flat(0.14, 0.64) !== flat(0.1, 0.1), `by its texture ${flat(0.14, 0.64)}, by the wall ${stood(0.14, 0.64)}; the wall ${stood(0.1, 0.1)}, the pale one ${stood(0.9, 0.3)}`);
check("a small part of a prop is one thing in one paint", !shutter.layers.some((l) => l.kind === "paint" && l.solid), say(shutter));
check("light and shade on one thing is no second paint", !stool.layers.some((l) => l.kind === "paint" && l.solid), say(stool));
check("two paints no one could tell apart are one", near.layers.length === 1, say(near));
check("such a wall is still matched", !core.whyKept({ variation: 0.5 }, 0, true, false, () => asKept(walls)), `base variation ${walls.baseVariation}; ${say(walls)}`);
const things = (...q) => ({ format: 1, picture: "", busy: false, baseVariation: 0.25, things: q.map(([kind, share]) => ({ id: "", kind, color: "#777777", share, solid: true })) });
check("a rack of magazines, whose rust is only its covers' color, stays a picture; a rusty wall doesn't", /it's a picture/.test(core.whyKept({ variation: 0.5 }, 0, true, false, () => things(["base", 0.35], ["rust", 0.18], ["paint", 0.18], ["paint", 0.17], ["drawing", 0.12])))
  && !core.whyKept({ variation: 0.5 }, 0, true, false, () => things(["base", 0.64], ["rust", 0.36])));
const faint = core.sortPaint(picture((x, y) => mix(wall(x, y), [92, 58, 38], Math.max(0, Math.min(1, (cloud(x * 2, y) - 0.45) / 0.2)))));
const rusted = maskAt(faint, "rust");
let soft = 0;
for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = rusted(x / 256, y / 256); if (v > 20 && v < 235) soft++; }
check("streaks thin out into the wall", soft > 256 * 256 * 0.03, `${say(faint)}; thin on ${Math.round((soft / 65536) * 100)}%`);

// The wear's mask says how much is left; the game shows it where the mask and its grain add up past 1.
const ramp = PNG.sync.read(core.thinWear(PNG.sync.write((() => { const p = new PNG({ width: 1024, height: 1024 }); for (let i = 0; i < 1024 * 1024; i++) { const v = Math.round(((i % 1024) / 1023) * 255); p.data.set([v, v, v, 255], i * 4); } return p; })())));
const thin = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((v) => ramp.data[(512 * 1024 + Math.round(v * 1023)) * 4] / 255);
check("a wear mask grows with what was painted, from none to whole", thin[0] < 0.02 && thin[6] > 0.99 && thin.every((v, i) => !i || v > thin[i - 1]), thin.map((v) => v.toFixed(2)).join(" "));

if (process.argv.includes("--sort") || !core.canMatch()) {
  if (!process.argv.includes("--sort")) console.log("This build has no Match a picture: the rest needs npm run build:edgemat.");
  fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
}

// ---- a crate ----------------------------------------------------------------------------------------------------------
const doc = new Document();
const buf = doc.createBuffer(), scene = doc.createScene();
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
{
  // Six sides, each the whole picture, in a grid, so the lettering lies on some triangles and not on others.
  const p = [], n = [], uv = [], idx = [], N = 8;
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3;
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      const c = [0, 0, 0], nn = [0, 0, 0];
      c[axis] = side * 0.5; c[u] = a / N - 0.5; c[w] = b / N - 0.5; nn[axis] = side;
      p.push(...c); n.push(...nn); uv.push(a / N, b / N);
    }
    idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => at + k));
  }
  const mat = doc.createMaterial("body").setBaseColorTexture(doc.createTexture("body_color").setImage(new Uint8Array(PNG.sync.write(dirty))).setMimeType("image/png")).setRoughnessFactor(0.5).setMetallicFactor(0.4);
  scene.addChild(doc.createNode("body").setMesh(doc.createMesh("body").addPrimitive(doc.createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)))
    .setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(mat))));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
let made = await core.makeModel({ from: "file", file: glb }, { version: "check" });
const raw = () => path.join(made.folder, "source", "raw", made.name);
const material = () => core.readPrepared(raw()).materials[0];
const chosen = () => core.readPartMaterials(raw()).parts[material()];
const bridge = await core.startBridge();
try {
  const part = (await core.describeParts(made.folder))[0];
  check("the crate's body varies as a picture does", part.variation > core.PictureVariation, String(part.variation));
  const r = await core.matchMaterials({ item: made.folder, call: bridge.call, partWords: { [part.name]: "metal painted" } });
  const row = r.rows[0], regions = row.choice?.regions ?? [];
  check("and is matched all the same, since a plain paint is under it", row.state === "done", row.made ?? row.why);
  check("the paint and the rust each a surface of the game's", regions.map((g) => g.painted).join() === "base,rust" && /rust/i.test(regions[1].surface) && !/rust/i.test(regions[0].surface), regions.map((g) => `${g.painted}: ${g.surface} ${g.hex ?? g.color ?? ""}`).join(" | "));
  const base = regions[0]?.hex ?? regions[0]?.color ?? "#000000";
  check("the paint in the clean one's color", far(base, clean.layers[0].color) <= 8, `${base}, clean ${clean.layers[0].color}`);
  const at = async (u, v) => {
    const view = await new NodeIO().read(core.partMaterialsView(raw()));
    const img = PNG.sync.read(Buffer.from(view.getRoot().listMaterials()[0].getBaseColorTexture().getImage()));
    const k = (Math.floor(v * img.height) * img.width + Math.floor(u * img.width)) * 4;
    return [...img.data.slice(k, k + 3)];
  };
  const pink = await at(0.45, 0.5);
  check("the lettering over it in the 3D view", pink[0] > 200 && pink[1] < 90 && pink[2] > 110, pink.join(","));
  // REDcode draws EDGEmat's live material in place of that picture, so it is kept with the lettering in it.
  const live = async () => core.liveOf((await core.wornMaterials(raw()))[material()]);
  const over = (l, u, v) => { const t = l?.textures?.edgefabOver; if (!t) return undefined; const p = PNG.sync.read(Buffer.from(t.png)); const k = (Math.floor(v * p.height) * p.width + Math.floor(u * p.width)) * 4; return [...p.data.slice(k, k + 4)]; };
  const kept = await live(), on = over(kept, 0.45, 0.5), off = over(kept, 0.05, 0.05);
  check("and in the live material kept with the prop", !!kept?.arrays.edgematMasks && on?.[0] > 200 && on[1] < 90 && on[3] > 200 && off?.[3] === 0 && (kept.glsl.match(/void edgematSurface\(/g) ?? []).length === 1 && /void edgefabUnder\(/.test(kept.glsl), `${on}; clear ${off}`);

  // ---- into a project ------------------------------------------------------------------------------------------------
  const project = async (name) => {
    const dir = path.join(data, name);
    for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(dir, "source", d), { recursive: true });
    const added = await core.addToProject({ item: made.folder, project: core.projectFolders(dir), call: bridge.call });
    const disk = (g) => path.join(dir, "source", "archive", ...g.split("\\"));
    const read = async (g) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: disk(g) })).json).Data.RootChunk;
    const root = await read(added.mesh);
    return { added, disk, read, root, chunks: root.appearances[0].Data.chunkMaterials.map((c) => c.$value) };
  };
  const one = await project("one");
  const entry = one.chunks.find((c) => /_drawing$/.test(c));
  const mi = one.added.files.find((f) => /_drawing\.mi$/.test(f));
  check("Add to Project gives the lettering a decal, shown", !!entry && !!mi, one.chunks.join(" "));
  const miRoot = mi ? await one.read(path.relative("source/archive", mi).replace(/\//g, "\\")) : undefined;
  check("on the game's mesh decal shader, with a picture of its own", /mesh_decal\.mt$/.test(miRoot?.baseMaterial.DepotPath.$value) && one.added.files.some((f) => /_drawing_d\.xbm$/.test(f)));
  const setup = await one.read(one.added.gameMaterials[material()].mi);
  check("over the matched material", setup.values.some((v) => v.MultilayerSetup));
  const layers = (await one.read(setup.values.find((v) => v.MultilayerSetup).MultilayerSetup.DepotPath.$value)).layers.map((l) => l.microblend.DepotPath.$value);
  check("the rust layer cut by a grain of the game's, the paint not", layers[1] === regions[1].microblend && /stone_quartz/.test(layers[1]) && !/stone_quartz/.test(layers[0]), layers.map((l) => path.win32.basename(l)).join(", "));
  const glbOut = await new NodeIO().read(one.added.raw);
  const tris = (test) => glbOut.getRoot().listMeshes().filter((m) => /_LOD_1$/.test(m.getName()) && test(m.listPrimitives()[0].getMaterial().getName())).reduce((q, m) => q + m.listPrimitives()[0].getIndices().getCount() / 3, 0);
  const drawn = tris((m) => /_drawing$/.test(m)), all = tris((m) => !/_drawing$/.test(m));
  check("only on the triangles it lies on", drawn > 0 && drawn < all * 0.6, `${drawn} of ${all}`);

  // ---- sorted by an older EDGEfab -----------------------------------------------------------------------------------
  {
    const { sorter, ...old } = core.readPaintedOn(raw(), material());
    core.writePaintedOn(raw(), material(), { ...old, things: old.things.slice(0, 1) });
    const { painted } = await core.lookPainted(made.folder, part.name);
    core.writePaintedOn(raw(), material(), { ...old, things: old.things.map((t, i) => (i === 1 ? { ...t, kind: "grime", found: t.kind } : t)) });
    const mine = (await core.lookPainted(made.folder, part.name)).painted;
    check("a part sorted by an older EDGEfab is sorted again, not one someone corrected", painted.things.length === old.things.length && painted.sorter === sorter && mine.things[1].kind === "grime");
    core.writePaintedOn(raw(), material(), { ...old, sorter });
  }

  // ---- called something else -----------------------------------------------------------------------------------------
  const seen = core.readPaintedOn(raw(), material());
  const n = seen.things.findIndex((t) => t.kind === "drawing");
  core.sayPainted(made.folder, part.name, n, "base");
  const again = await core.matchMaterials({ item: made.folder, call: bridge.call, parts: [part.name], partWords: { [part.name]: "metal painted" } });
  const plain = await at(0.45, 0.5);
  check("the lettering said to be nothing is gone", again.rows[0].state === "done" && !chosen().drawing && plain[0] < 130 && core.readPaintedOn(raw(), material()).things[n].found === "drawing", plain.join(","));
  const now = await live();
  check("and gone from the live material", !!now && !over(now, 0.45, 0.5) && !/edgefab/.test(now.glsl) && now.glsl === core.bareLive(now).glsl);
  check("Undo brings it back", !!(await core.undoMatch(made.folder)) && !!chosen().drawing);
  core.sayPainted(made.folder, part.name, n, "drawing");
  const refused = (() => { try { core.sayPainted(made.folder, part.name, 9, "rust"); return ""; } catch (e) { return e.message; } })();
  check("a number that isn't there is refused", /nothing numbered 9/.test(refused));
  const renamed = await core.renameItem(made.folder, "Steel box", { version: "check" });
  made = { ...made, folder: renamed.folder, name: renamed.name };
  check("Rename carries what was found and the match's masks", core.thingsOn(core.readPaintedOn(raw(), material())).length === 2 && core.drawingsOn(raw()).length === 1);
  const two = await project("two");
  check("and it builds the same in another project", two.chunks.some((c) => /_drawing$/.test(c)) && (await two.read(two.added.gameMaterials[material()].mi)).values.some((v) => v.MultilayerMask), two.added.notes.filter((q) => /couldn't/.test(q)).join(" | "));
} finally {
  bridge.client.stop();
  if (process.argv.includes("--keep")) console.log(`Kept: ${data}`);
  else fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
