// An item's asset.json as the EDGE tools share it: `from` a game path or nothing, where the item started in `madeFrom`,
// and items written before 2026-12-30 (an object in `from`) still read and put right when written to (docs/testing.md,
// "asset.json's from"). No game, no REDbridge.
// Usage (after npm run build): node scripts/record-check.mjs
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-record-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
process.env.EDGE_LIBRARY_CONFIG = path.join(data, "library.json");
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const recordOf = (folder) => JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

try {
  // ---- the rule itself, on every kind of record EDGEfab has written ------------------------------------------------------
  const mesh = "base\\environment\\decoration\\crate.mesh", ent = "base\\vehicles\\car.ent";
  const old = {
    "a game prop": [{ game: { mesh, file: "D:\\p\\crate.mesh" } }, mesh],
    "a car": [{ game: { vehicle: "Vehicle.x", ent } }, ent],
    "a file": [{ file: "C:\\crate.glb", blender: "5.3.0" }, undefined],
    "a picture": [{ picture: { words: "a crate", model: "m", take: 1 } }, undefined],
    "Tripo's": [{ tripo: { task: "t", prompt: "a crate", model: "v3.1" } }, undefined],
  };
  for (const [what, [from, path]] of Object.entries(old)) {
    const up = core.upgradeRecord({ id: "1", from, name: "x" });
    check(`${what}, as written before: its details in madeFrom, from ${path ? "its game path" : "left out"}`, up.from === path && ("from" in up) === !!path && same(up.madeFrom, from) && up.id === "1" && up.name === "x");
  }
  const now = { id: "1", from: mesh, madeFrom: { game: { mesh } } };
  check("a record as it is now, and another tool's with a string, stay as they are", same(core.upgradeRecord(now), now) && same(core.upgradeRecord({ from: "base\\fx\\fire.effect" }), { from: "base\\fx\\fire.effect" }));

  // ---- a new item, then the same item as an older EDGEfab left it --------------------------------------------------------
  const doc = new Document(), buf = doc.createBuffer();
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const P = [], U = [], I = [];
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const s of [-1, 1]) {
    const at = P.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; (p[a] = i / 2), (p[b] = j / 2), (p[3 - a - b] = s / 2); P.push(...p); U.push((i + 1) / 2, (j + 1) / 2); }
    I.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => at + k));
  }
  doc.createScene().addChild(doc.createNode("crate").setMesh(doc.createMesh("crate").addPrimitive(doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(P))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(U))).setIndices(acc("SCALAR", new Uint16Array(I))).setMaterial(doc.createMaterial("crate")))));
  const file = path.join(data, "crate.glb");
  await new NodeIO().write(file, doc);
  const { folder } = await core.makeModel({ from: "file", file }, { version: "check" });
  const made = recordOf(folder);
  check("a new prop from a file: madeFrom names the file, no from", same(made.madeFrom, { file }) && !("from" in made));

  const { madeFrom, ...rest } = made;
  fs.writeFileSync(path.join(folder, "asset.json"), JSON.stringify({ ...rest, from: madeFrom }, null, 2));
  check("an older item reads as a new one", same(core.readRecord(folder).madeFrom, { file }) && !("from" in core.readRecord(folder)) && same(core.readItem(folder).asset.madeFrom, { file }));
  await core.setSize(folder, 2, { version: "check" });
  const sized = recordOf(folder);
  check("and is put right when written to (Set Size), its history kept", same(sized.madeFrom, { file }) && !("from" in sized) && sized.history.length === made.history.length + 1 && sized.id === made.id);

  // From the Library, an older item copied back to the Desk.
  const root = path.join(data, "Library"), kept = path.join(root, "old_crate.prop.asset");
  fs.mkdirSync(path.join(kept, "source", "raw"), { recursive: true });
  fs.cpSync(path.join(folder, "source", "raw", "crate"), path.join(kept, "source", "raw", "old_crate"), { recursive: true });
  fs.writeFileSync(path.join(kept, "asset.json"), JSON.stringify({ ...rest, id: "old", from: { tripo: { task: "t", prompt: "a crate", model: "m" } } }));
  const back = core.editOnDesk(core.readAsset(root, kept), root, { tool: "EDGEfab check" });
  check("an older Library item, copied to the Desk to change", recordOf(back.folder).madeFrom.tripo.prompt === "a crate" && !("from" in recordOf(back.folder)));
} catch (e) {
  console.error(e);
  failed++;
} finally {
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
