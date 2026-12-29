// SB2, a Desk prop for the Shadow Box (docs/testing.md, "SB2: A Desk prop in the Shadow Box"): a crate made here packed
// as a preview with no project of the modder's, again with nothing changed (quick), renamed, and in a weathered look;
// then the MCP server's fab_shadowbox against a stand-in for REDnode's editor channel. Needs REDbridge and the game's
// files, not the game running. The look needs EDGEmat's layerPart: --edgemat <a bundle of EDGEmat's core>.
// Usage (after npm run build here and npm run mcp:build): node scripts/shadowbox-check.mjs [--edgemat <core .cjs>]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-shadowbox-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");
const { Document, NodeIO } = require("@gltf-transform/core");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const refused = async (p) => {
  try {
    await p();
    return "";
  } catch (e) {
    return e.message;
  }
};

// ---- a crate: a body and a lid, a material each ----------------------------------------------------------------------
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
for (const [name, cy, size, color] of [["body", 0.4, [1, 0.8, 0.6], [0.5, 0.35, 0.2, 1]], ["lid", 0.85, [1.04, 0.1, 0.64], [0.2, 0.3, 0.5, 1]]]) {
  const p = [], n = [], uv = [], idx = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const u = (axis + 1) % 3, w = (axis + 2) % 3, at = p.length / 3, f = axis * 2 + (side > 0 ? 1 : 0);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const c = [0, 0, 0], nn = [0, 0, 0];
        c[axis] = (side * size[axis]) / 2;
        c[u] = (a * size[u]) / 2;
        c[w] = (b * size[w]) / 2;
        nn[axis] = side;
        p.push(c[0], c[1] + cy, c[2]);
        n.push(...nn);
        uv.push(((f % 3) + 0.1 + 0.4 * (a + 1)) / 3, (Math.floor(f / 3) + 0.1 + 0.4 * (b + 1)) / 2);
      }
      idx.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => at + i));
    }
  }
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(p))).setAttribute("NORMAL", acc("VEC3", new Float32Array(n))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv))).setIndices(acc("SCALAR", new Uint16Array(idx))).setMaterial(doc.createMaterial(name).setBaseColorFactor(color));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
}
const glb = path.join(data, "crate.glb");
await new NodeIO().write(glb, doc);
const made = await core.makeModel({ from: "file", file: glb }, { version: "check" });

const bridge = await core.startBridge();
try {
  const list = async (archive) => {
    const r = await bridge.call("archive.openMod", { path: archive });
    return JSON.stringify(r).toLowerCase();
  };
  // ---- as it is --------------------------------------------------------------------------------------------------------
  let t = Date.now();
  const a = await core.packPreview({ item: made.folder, call: bridge.call });
  const first = Date.now() - t;
  check("packed, with no project of the modder's", fs.existsSync(a.archive) && path.basename(a.archive) === "edgefab_preview.archive" && a.archive.startsWith(data), `${(first / 1000).toFixed(1)} s, ${a.entity}`);
  const inside = await list(a.archive);
  const last = (p) => p.split("\\").pop().toLowerCase();
  check("its entity and mesh are in the archive", inside.includes(last(a.entity)) && inside.includes(last(a.entity).replace(".ent", ".mesh")));
  check("under EDGEfab's own preview folder, by the prop's id", /^edgefab_preview\\props\\p_[a-z0-9]{12}\\/.test(a.entity));
  check("its title and size for the box", a.title === "crate" && Math.abs(a.size.height - 0.9) < 0.01 && Math.abs(a.size.width - 1.04) < 0.01, `${a.title}, ${a.size.height} x ${a.size.width} m`);
  t = Date.now();
  const b = await core.packPreview({ item: made.folder, call: bridge.call });
  check("again with nothing changed: the same entity, quicker", b.entity === a.entity && Date.now() - t < Math.max(first, 6000), `${((Date.now() - t) / 1000).toFixed(1)} s`);
  check("a look it hasn't got is refused", /has no look called rusty/.test(await refused(() => core.packPreview({ item: made.folder, look: "rusty", call: bridge.call }))));
  const renamed = await core.renameItem(made.folder, "Blue crate", { version: "check" });
  const c = await core.packPreview({ item: renamed.folder, call: bridge.call });
  check("renamed on the Desk: the same files in the game, the new name on the panel", c.entity === a.entity && c.title === "Blue crate");

  // Without collision, but for a test that walks V into the preview where it stands in the world.
  const kindOf = async (p) => {
    const rel = p.entity.split("\\").slice(1);
    const dir = fs.readdirSync(path.join(data, "preview")).map((d) => path.join(data, "preview", d, "source", "archive", "edgefab_preview", ...rel)).find((f) => fs.existsSync(f));
    return JSON.parse((await bridge.call("cr2w.fileToJson", { file: dir })).json).Data.RootChunk.components.map((q) => q.$type).join();
  };
  const plainKind = await kindOf(c);
  process.env.EDGEFAB_PREVIEW_COLLISION = "physical";
  const solid = await kindOf(await core.packPreview({ item: renamed.folder, call: bridge.call }));
  delete process.env.EDGEFAB_PREVIEW_COLLISION;
  const back = await kindOf(await core.packPreview({ item: renamed.folder, call: bridge.call }));
  check("no collision in the box; EDGEFAB_PREVIEW_COLLISION gives it Add to Project's", /entPhysicalMesh/.test(solid) && !/Physical|Collider/.test(plainKind) && back === plainKind, `${plainKind} | ${solid}`);

  // ---- a weathered look ------------------------------------------------------------------------------------------------
  await core.weatherPart({ item: renamed.folder, part: "body", recipes: ["rusty-edges"], look: "rusty", base: "steel", version: "check" });
  check("its looks, by name", core.previewLooks(renamed.folder).join() === "rusty");
  const why = await refused(() => core.packPreview({ item: renamed.folder, look: "rusty", call: bridge.call }));
  check("without EDGEmat's layers the look says why", /can't be shown: .*EDGEmat/.test(why), why);
  if (opt("--edgemat")) {
    const edgemat = require(path.resolve(opt("--edgemat")));
    const own = edgemat.defaultCacheDir?.();
    const lib = own && fs.existsSync(path.join(own, "library.json")) && edgemat.loadLibrary(own) ? own : path.join(data, "edgemat-cache");
    const d = await core.packPreview({ item: renamed.folder, look: "rusty", call: bridge.call, layerPartFor: (p) => core.layerPartFrom(edgemat, bridge.client, p.archive, lib) });
    const now = await list(d.archive);
    check("the look: its own entity, its mask and layers in the archive", /_rusty\.ent$/.test(d.entity) && now.includes(last(d.entity)) && now.includes(".mlmask") && now.includes(".mlsetup"), `${d.title}: ${d.entity}`);
    const e = await core.packPreview({ item: renamed.folder, look: "blue_crate_rusty", call: bridge.call, layerPartFor: (p) => core.layerPartFrom(edgemat, bridge.client, p.archive, lib) });
    check("by its whole appearance too", e.entity === d.entity);
    check("another look has the prop's own name in the box, so the view is kept", !!a.key && d.key === a.key && d.entity !== a.entity, d.key);
  } else console.log("     (no --edgemat: the weathered look not packed)");
} catch (e) {
  check("ran", false, e.stack);
} finally {
  bridge.client.stop();
}

// ---- fab_shadowbox, through the MCP server ------------------------------------------------------------------------------
const calls = [];
const channel = http.createServer(async (req, res) => {
  let body = "";
  for await (const x of req) body += x;
  const m = JSON.parse(body);
  calls.push(m);
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true, result: { open: m.call !== "close", by: m.editor, title: m.args[0]?.[0]?.title ?? "", objects: [], time: "stopped", note: "" } }));
});
await new Promise((r) => channel.listen(0, "127.0.0.1", r));
const door = path.join(data, "editor.json");
const pkg = path.resolve(here, "../../../packages/edgefab-mcp");
const mcp = createRequire(path.join(pkg, "package.json"));
const { Client } = mcp("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = mcp("@modelcontextprotocol/sdk/client/stdio.js");
const client = new Client({ name: "shadowbox-check", version: "1" });
try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(pkg, "dist", "server.cjs")], env: { ...process.env, EDGEFAB_DATA: data, EDGE_REDNODE_EDITOR: door }, stderr: "ignore" }));
  const ask = async (a) => {
    const r = await client.callTool({ name: "fab_shadowbox", arguments: a }, undefined, { timeout: 300000 });
    return { error: !!r.isError, said: r.content[0].text };
  };
  const t = Date.now();
  const none = await ask({ prop: "blue_crate" });
  check("no game: said at once, nothing packed", none.error && /Start the game/.test(none.said) && Date.now() - t < 2000);
  fs.writeFileSync(door, JSON.stringify({ port: channel.address().port, token: "t", pid: process.pid }));
  const shown = await ask({ prop: "blue_crate" });
  const show = calls.find((m) => m.call === "show");
  check("show a Desk prop: asked first, then its entity with the preview's archive", !shown.error && calls[0].call === "state" && /^edgefab_preview\\props\\p_/.test(show?.args[0][0].entity) && /edgefab_preview\.archive$/.test(show.args[1].files[0]) && show.args[0][0].title === "Blue crate", shown.error ? shown.said : "");
  check("the prop's own name in the box, not its file's", /^edgefab:[\w-]+$/.test(show?.args[0][0].key));
  check("by a name the player sees", show?.editor === "EDGEfab MCP" && show.package === "shadow-box");
  calls.length = 0;
  await ask({ mesh: "base\\x\\drum.mesh", appearance: "red", beside: 1.2 });
  const add = calls.find((m) => m.call === "add");
  check("a game mesh beside it: nothing packed", add?.args[0][0].mesh === "base\\x\\drum.mesh" && add.args[0][0].at.x === 1.2 && !add.args[1]?.files);
  calls.length = 0;
  await ask({ prop: "blue_crate", beside: 1.2 });
  const next = calls.find((m) => m.call === "add");
  check("a Desk prop beside what is there takes no one's place", !!next?.args[0][0].entity && next.args[0][0].key === undefined);
  calls.length = 0;
  await ask({ action: "view", turn: 90, distance: 0.3, brightness: 8000 });
  check("view: only what was given", calls.map((m) => m.call).join() === "turn,look,light,state" && calls[1].args[0].distance === 0.3 && !("around" in calls[1].args[0]) && calls[2].args[0].brightness === 8000, calls.map((m) => m.call).join(", "));
  check("two things at once refused", /Pass one of/.test((await ask({ mesh: "a.mesh", record: "Vehicle.x" })).said));
  calls.length = 0;
  await ask({ action: "close" });
  check("close", calls[0].call === "close");
} catch (e) {
  check("through the MCP server", false, e.stack);
} finally {
  await client.close().catch(() => undefined);
  channel.closeAllConnections?.();
  channel.close();
}

console.log(failed ? `${failed} failed` : "all passed");
fs.rmSync(data, { recursive: true, force: true });
process.exitCode = failed ? 1 : 0;
