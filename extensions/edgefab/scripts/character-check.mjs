// CDa, the doll (docs/testing.md, "CDa: The doll"), part A: the character item on a scratch Desk, the MCP tools through
// the built server, and with --bridge the game's side read through REDbridge (reads only: the game need not run):
// every doll file is in the game, each .anims names the doll's rig and holds its idle at the length recorded, and the
// inventory graph's default state plays that idle.
// Usage (after node esbuild.mjs): node scripts/character-check.mjs [--bridge]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const withBridge = process.argv.includes("--bridge");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-character-check-"));
process.env.EDGEFAB_DATA = data; // never the modder's Desk
const core = require("../dist/core.js");

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};
const throwsLike = (fn, re) => {
  try {
    fn();
    return false;
  } catch (e) {
    return re.test(e.message);
  }
};

// ---- the item ------------------------------------------------------------------------------------------------------
const desk = core.deskDir();
const made = core.newCharacter({ name: "Night market fixer", gender: "female", version: "check" });
check("a Desk item, a .character.asset folder", made.folder === path.join(desk, "night_market_fixer.character.asset") && fs.existsSync(made.folder), made.folder);
const asset = JSON.parse(fs.readFileSync(path.join(made.folder, "asset.json"), "utf8"));
check("asset.json: kind character, its name, an id, version 1", asset.kind === "character" && asset.name === "Night market fixer" && /^[0-9a-f-]{36}$/.test(asset.id) && asset.version === 1 && asset.main === "character.json");
check("asset.json: the game's license", asset.license.source === "game" && /mod of the game/.test(asset.license.note));
const record = JSON.parse(fs.readFileSync(path.join(made.folder, "character.json"), "utf8"));
check("character.json: female", record.format === 1 && record.gender === "female");

const again = core.newCharacter({ name: "Night market fixer", gender: "male", version: "check" });
check("the same name again gets _2", again.name === "night_market_fixer_2" && again.title === "Night market fixer");
check("listed, newest first", core.listCharacters().map((c) => c.name).join(",") === "night_market_fixer_2,night_market_fixer");
check("found by its name in words, its own folder first", core.findCharacter("night market FIXER").folder === made.folder);
core.newCharacter({ name: "Fixer", gender: "male", version: "check" });
fs.renameSync(path.join(desk, "fixer.character.asset"), path.join(desk, "street_fixer.character.asset"));
check("found by its name in words alone", core.findCharacter("fixer").name === "street_fixer");
fs.cpSync(path.join(desk, "street_fixer.character.asset"), path.join(desk, "street_fixer_2.character.asset"), { recursive: true });
check("two of one name are refused, naming their folders", throwsLike(() => core.findCharacter("Fixer"), /2 characters are called Fixer.*street_fixer/));
fs.rmSync(path.join(desk, "street_fixer.character.asset"), { recursive: true });
fs.rmSync(path.join(desk, "street_fixer_2.character.asset"), { recursive: true });
check("found by its folder's name", core.findCharacter("night_market_fixer_2").folder === again.folder);
check("found by its folder", core.findCharacter(made.folder).folder === made.folder);
check("an unknown name names the Desk's characters", throwsLike(() => core.findCharacter("nobody"), /Its characters: .*Night market fixer/));
check("no name refused", throwsLike(() => core.newCharacter({ name: "  ", gender: "female", version: "check" }), /name/));
check("no other gender", throwsLike(() => core.newCharacter({ name: "x", gender: "other", version: "check" }), /female or male/));

// A prop's folder is not a character, and a character with a broken record is left off the list.
fs.mkdirSync(path.join(desk, "crate.prop.asset"));
check("a prop's folder is refused", throwsLike(() => core.readCharacter(path.join(desk, "crate.prop.asset")), /not a character/));
const broken = path.join(desk, "broken.character.asset");
fs.mkdirSync(broken);
fs.writeFileSync(path.join(broken, "asset.json"), "{");
check("a half-written character is left off the list", core.listCharacters().length === 2);

// ---- gender --------------------------------------------------------------------------------------------------------
const male = core.setGender(made.folder, "male", "check");
check("switched to male", male.record.gender === "male" && JSON.parse(fs.readFileSync(path.join(made.folder, "character.json"), "utf8")).gender === "male");
check("the switch is in its history", male.asset.history.length === 2 && /male/.test(male.asset.history[1].did));
const same = core.setGender(made.folder, "male", "check");
check("the same gender again changes nothing", same.asset.history.length === 2);
check("no other gender to switch to", throwsLike(() => core.setGender(made.folder, "robot", "check"), /female or male/));

// ---- the doll ------------------------------------------------------------------------------------------------------
const d = core.describeCharacter(male);
check("the doll is the male body, playing UI_full_shot", d.doll.body === "Base male body" && d.doll.clip === "UI_full_shot" && /ui_male\.anims$/.test(d.doll.anims));
const box = core.dollInBox(male);
check("the box gets body, head and eyes", box.length === 3 && box.every((o) => /\.mesh$/.test(o.mesh)));
check("each piece its own key, by the character's id", new Set(box.map((o) => o.key)).size === 3 && box.every((o) => o.key.includes(asset.id)));
check("female and male dolls differ", core.Doll.female.anims !== core.Doll.male.anims && core.Doll.female.rig !== core.Doll.male.rig);

// ---- the MCP tools -------------------------------------------------------------------------------------------------
{
  const mcpRequire = createRequire(path.resolve(here, "../../../packages/edgefab-mcp/package.json"));
  const { Client } = mcpRequire("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = mcpRequire("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "character-check", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.resolve(here, "../dist/mcp/edgefab-mcp.cjs")], env: { ...process.env, EDGEFAB_DATA: data }, stderr: "ignore" }));
  const call = async (name, args) => {
    const r = await client.callTool({ name, arguments: args });
    const t = r.content?.[0]?.text ?? "";
    let json;
    try {
      json = JSON.parse(t);
    } catch {
      json = undefined;
    }
    return { error: !!r.isError, text: t, json };
  };
  const { tools } = await client.listTools();
  const mine = tools.filter((t) => t.name.startsWith("fab_character_")).map((t) => t.name).sort();
  check("four fab_character_ tools", mine.join(",") === "fab_character_box,fab_character_list,fab_character_new,fab_character_set", mine.join(", "));
  const list = tools.find((t) => t.name === "fab_character_list");
  check("fab_character_list only reads", list?.annotations?.readOnlyHint === true && list?.annotations?.openWorldHint === false);
  check("the others stay on this PC", tools.filter((t) => /^fab_character_(new|set|box)$/.test(t.name)).every((t) => t.annotations?.openWorldHint === false && t.annotations?.destructiveHint === false));

  const n = await call("fab_character_new", { name: "Ripperdoc", gender: "female" });
  check("fab_character_new makes one", !n.error && n.json?.gender === "female" && fs.existsSync(path.join(data, "desk", "ripperdoc.character.asset")), n.error ? n.text : "");
  const s = await call("fab_character_set", { character: "Ripperdoc", gender: "male" });
  check("fab_character_set switches it", !s.error && s.json?.gender === "male" && /ui_male\.anims$/.test(s.json?.doll?.anims ?? ""));
  const all = await call("fab_character_list", {});
  check("fab_character_list lists all three", !all.error && Array.isArray(all.json) && all.json.length === 3);
  const one = await call("fab_character_list", { character: "ripperdoc" });
  check("fab_character_list describes one", !one.error && one.json?.name === "Ripperdoc");
  const missing = await call("fab_character_set", { character: "nobody", gender: "male" });
  check("an unknown character is said in plain words", missing.error && /No character called nobody/.test(missing.text));
  // Without the game the box says so; it never starts or touches the game.
  const b = await call("fab_character_box", { character: "Ripperdoc" });
  check("the Shadow Box with no game says so", b.error && /Start the game with REDnode|Shadow Box/.test(b.text), b.text);
  await client.close();
}

// ---- the game's side, through REDbridge (reads only) ---------------------------------------------------------------
if (withBridge) {
  const bridge = await core.startBridge();
  try {
    const v = (x) => (x && typeof x === "object" && "$value" in x ? x.$value : x);
    const toJson = async (p) => JSON.parse((await bridge.call("cr2w.toJson", { path: p })).json).Data.RootChunk;
    const exists = async (p) => (((await bridge.call("archive.search", { query: p, limit: 5 })).items ?? []).some((i) => i.name.toLowerCase() === p.toLowerCase()));
    for (const gender of ["female", "male"]) {
      const doll = core.Doll[gender];
      for (const m of doll.meshes) check(`${gender}: ${path.win32.basename(m)} is in the game`, await exists(m));
      const anims = await toJson(doll.anims);
      check(`${gender}: ${path.win32.basename(doll.anims)} is on ${path.win32.basename(doll.rig)}`, v(anims.rig?.DepotPath)?.toLowerCase() === doll.rig.toLowerCase(), v(anims.rig?.DepotPath));
      const clip = anims.animations.map((a) => a.Data.animation.Data).find((a) => v(a.name) === doll.idle);
      check(`${gender}: it holds ${doll.idle}, ${doll.idleSeconds} s`, !!clip && Math.abs(clip.duration - doll.idleSeconds) < 0.01, clip ? `${clip.duration} s` : "missing");
    }
    // The inventory's graph: its state machines whose default state is Idle play the doll's idle there.
    const graph = await toJson("base\\gameplay\\anim_graphs\\player_paperdoll.animgraph");
    const idleClips = new Set();
    const walk = (x) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== "object") return;
      if (x.$type === "animAnimNode_StateMachine" && Array.isArray(x.states)) {
        const first = x.states[x.defaultStateIndex ?? 0]?.Data;
        if (first && v(first.name) === "Idle") {
          const collect = (y) => {
            if (Array.isArray(y)) return y.forEach(collect);
            if (!y || typeof y !== "object") return;
            if (typeof v(y.animation) === "string") idleClips.add(v(y.animation));
            Object.values(y).forEach(collect);
          };
          collect(first);
        }
      }
      Object.values(x).forEach(walk);
    };
    walk(graph);
    check("the inventory graph's default Idle state plays UI_full_shot", idleClips.has("UI_full_shot"), [...idleClips].join(", "));
  } finally {
    bridge.client.stop();
  }
}

fs.rmSync(data, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
