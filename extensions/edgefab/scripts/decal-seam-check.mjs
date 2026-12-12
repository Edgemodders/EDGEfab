// FMb, a decal over a seam (docs/testing.md, "FMb: Decals on a part", the logo cut by the panels' seams, 2026-12-11):
// makePatch on surfaces built here, offline. Two flat panels meeting at a groove: the decal lies flat over it, with no
// gap, and says how deep. A curved surface keeps its shape; a deep step isn't bridged; a screw head doesn't lift the
// sticker. Usage (after npm run build): node scripts/decal-seam-check.mjs
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

/**
 * A surface facing -Z (the front) over x in [-w/2, w/2]: rows at the given y, each with its depth z (larger is further
 * back). Two rows at the same y with different z make a wall, as a groove's.
 */
function surface(w, rows, cols = 40, depthAt = () => 0) {
  const p = [];
  const xs = Array.from({ length: cols + 1 }, (_, i) => -w / 2 + (w * i) / cols);
  for (const r of rows) for (const x of xs) p.push(x, r.y, r.z + depthAt(x, r.y));
  const tris = [], fn = [];
  const n = xs.length;
  const at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i + 1 < n; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      for (const t of [[a, c, b], [b, c, d]]) {
        const [A, B, C] = t.map(at);
        const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        let nv = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const len = Math.hypot(...nv);
        if (len < 1e-12) continue;
        nv = nv.map((v) => v / len);
        // Face the front (-Z); a wall (z 0) stays as wound.
        if (nv[2] > 1e-9) {
          tris.push(t[0], t[2], t[1]);
          fn.push(-nv[0], -nv[1], -nv[2]);
        } else {
          tris.push(...t);
          fn.push(...nv);
        }
      }
    }
  const P = Float64Array.from(p);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  const T = tris.length / 3;
  return { p: P, tris: Uint32Array.from(tris), fn: Float64Array.from(fn), inPart: new Uint8Array(T).fill(1), uv: new Map(), size: Math.max(...max.map((v, k) => v - min[k])), min, max };
}

const front = core.decalSide("front");
const patchOn = (m, size = 0.15) => core.makePatch(m, { side: front, at: [0.5, 0.5], width: size, height: size, turn: 0, lift: 0.002 });

/** The patch's area seen from the front, and its depth range (z). */
function measure(patch) {
  const P = patch.positions, I = patch.indices;
  let area = 0, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    area += Math.abs((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1])) / 2;
  }
  for (let i = 2; i < P.length; i += 3) { z0 = Math.min(z0, P[i]); z1 = Math.max(z1, P[i]); }
  return { area, z0, z1 };
}

// Rows of a panel from y0 to y1 at depth z, every `step`.
const rowsOf = (y0, y1, z, step = 0.01) => {
  const r = [];
  for (let y = y0; y < y1 - 1e-9; y += step) r.push({ y, z });
  r.push({ y: y1, z });
  return r;
};

// ---- 1. Two panels and a groove 6 mm wide, 5 mm deep, across the middle -----------------------------------------
{
  const g = 0.003, deep = 0.005;
  const rows = [...rowsOf(-0.3, -g, 0), { y: -g, z: deep }, { y: g, z: deep }, ...rowsOf(g, 0.3, 0)];
  const m = surface(0.6, rows);
  const patch = patchOn(m);
  const s = measure(patch);
  check("over a seam: the whole picture, no gap (area 15 × 15 cm)", s.area >= 0.0225 * 0.995, `${(s.area * 1e4).toFixed(1)} cm² of 225`);
  check("over a seam: flat, at the panels' face, lifted 2 mm", Math.abs(s.z0 + 0.002) < 0.0005 && Math.abs(s.z1 + 0.002) < 0.0005, `z ${s.z0.toFixed(4)} to ${s.z1.toFixed(4)}`);
  check("over a seam: it says how deep (5 mm)", Math.abs((patch.bridged ?? 0) - deep) < 0.0005, String(patch.bridged));
}

// ---- 2. Panels at two depths, 3 mm apart (the lower panel set back) -------------------------------------------
{
  const rows = [...rowsOf(-0.3, 0, 0.003), { y: 0, z: 0 }, ...rowsOf(0.01, 0.3, 0)];
  const m = surface(0.6, rows);
  const s = measure(patchOn(m));
  check("over a step of 3 mm: no gap", s.area >= 0.0225 * 0.995, `${(s.area * 1e4).toFixed(1)} cm²`);
}

// ---- 3. A curved surface (a drum 30 cm across the decal's width): it keeps its shape -----------------------------
{
  const R = 0.3;
  const m = surface(0.6, rowsOf(-0.3, 0.3, 0, 0.01), 120, (x) => R - Math.sqrt(Math.max(0, R * R - x * x)));
  const patch = patchOn(m);
  const s = measure(patch);
  const sag = R - Math.sqrt(R * R - 0.075 * 0.075);
  check("on a curve: not laid flat", !patch.bridged, String(patch.bridged));
  check("on a curve: it follows the surface (its edges set back as the drum's)", Math.abs(s.z1 - s.z0 - sag) < 0.001, `${((s.z1 - s.z0) * 1000).toFixed(1)} mm against ${(sag * 1000).toFixed(1)}`);
}

// ---- 4. A deep step (3 cm, a recess, past the 1.5 cm a 15 cm decal bridges): not bridged ------------------------
{
  const rows = [...rowsOf(-0.3, -0.03, 0), { y: -0.03, z: 0.03 }, ...rowsOf(-0.03, 0.3, 0.03).slice(1)];
  const m = surface(0.6, rows);
  const patch = core.makePatch(m, { side: front, at: [0.5, 0.42], width: 0.15, height: 0.15, turn: 0, lift: 0.002 });
  const s = measure(patch);
  check("over a 3 cm step: not bridged, follows both levels", !patch.bridged && s.z1 - s.z0 > 0.025, `${((s.z1 - s.z0) * 1000).toFixed(0)} mm, bridged ${patch.bridged}`);
}

// ---- 5. A screw head 4 mm proud on a flat panel: the sticker stays on the panel ---------------------------------
{
  const m = surface(0.6, rowsOf(-0.3, 0.3, 0, 0.005), 120, (x, y) => (Math.hypot(x - 0.03, y - 0.02) < 0.006 ? -0.004 : 0));
  const patch = patchOn(m);
  const P = patch.positions;
  let flatOk = 0, all = 0;
  for (let i = 0; i < P.length; i += 3) {
    if (Math.hypot(P[i] - 0.03, P[i + 1] - 0.02) < 0.012) continue;
    all++;
    if (Math.abs(P[i + 2] + 0.002) < 0.0005) flatOk++;
  }
  check("a screw head doesn't lift the sticker off the panel", flatOk === all, `${flatOk} of ${all} corners 2 mm off the panel`);
}

// ---- 6. A shelf's lip 4 cm in front of the wall, across the decal's top (the vending machine's back, 2026-12-11) --
{
  const rows = [...rowsOf(-0.3, 0.03, 0), { y: 0.03, z: -0.04 }, { y: 0.05, z: -0.04 }, { y: 0.05, z: 0 }, ...rowsOf(0.06, 0.3, 0)];
  const m = surface(0.6, rows);
  const patch = patchOn(m);
  const s = measure(patch);
  check("under a shelf's lip: nothing of the decal on the lip", s.z0 > -0.01, `nearest z ${s.z0.toFixed(3)}`);
  check("under a shelf's lip: it says 4 cm in front, about 13% hidden", patch.ahead && Math.abs(patch.ahead.by - 0.04) < 0.002 && Math.abs(patch.ahead.share - 0.133) < 0.02, JSON.stringify(patch.ahead));
}

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
