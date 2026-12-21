// CDa, the doll, and CDb, Body and Face (docs/testing.md, "CDa: The doll" and "CDb: Body and Face"), part A: the
// character item on a scratch Desk, the creator's switchers on a small creator made here, the MCP tools through the
// built server, and with --bridge the game's side read through REDbridge (reads only: the game need not run): every
// doll file is in the game, each .anims names the doll's rig and holds its idle at the length recorded, the inventory
// graph's default state plays that idle, and the game's own creators, presets, choices by words and Random.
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

// ---- CDb: the creator's logic, on a small creator made here ----------------------------------------------------------
{
  const cn = (s) => ({ $type: "CName", $storage: "string", $value: s });
  const shown = { hidden: 0, editTags: [cn("NewGame")] };
  const appearance = (name, slot, label, n, extra = {}) => ({ Data: { $type: "gameuiAppearanceInfo", name: cn(name), uiSlot: cn(slot), localizedName: cn(label), defaultIndex: 0, resource: { DepotPath: cn("x.app") }, definitions: Array.from({ length: n }, (_, i) => ({ index: i, localizedName: cn(String(i + 1).padStart(2, "0")), name: cn(`${name}_${i}`), icon: cn(i === 1 ? "OptionsIcons.WarmIvory" : "0") })), ...shown, ...extra } });
  const switcher = (name, slot, label, names, extra = {}) => ({ Data: { $type: "gameuiSwitcherInfo", name: cn(name), uiSlot: cn(slot), localizedName: cn(label), defaultIndex: 0, options: names.map((ns, i) => ({ index: i, localizedName: cn(String(i + 1).padStart(2, "0")), names: ns.map(cn) })), ...shown, ...extra } });
  const morph = (name, label, n) => ({ Data: { $type: "gameuiMorphInfo", name: cn(name), uiSlot: cn(name), localizedName: cn(label), defaultIndex: 1, morphNames: Array.from({ length: n }, (_, i) => ({ index: i, localizedName: cn(String(i + 1).padStart(2, "0")), morphName: cn(`h0${i}`) })), ...shown } });
  const root = {
    headCustomizationOptions: [
      appearance("skin_color", "skin_color", "Skin Tone", 3),
      // cyberware picks the hairstyle list; each hairstyle its hair color list: two levels, as the game has it
      switcher("cyberware", "cyberware", "Cyberware", [["hairstyle"], ["hairstyle_cw"]]),
      switcher("hairstyle", "hairstyle", "Hairstyle", [[], ["hair_color1"], ["hair_color2"]]),
      switcher("hairstyle_cw", "hairstyle", "Hairstyle", [["hair_color2"]]),
      appearance("hair_color1", "hair_color", "Hair Color", 4),
      appearance("hair_color2", "hair_color", "Hair Color", 2),
      appearance("hidden_thing", "hidden_thing", "Hidden", 2, { hidden: 1 }),
      switcher("loop_a", "loop_a", "Loop", [["loop_b"]]),
      switcher("loop_b", "loop_b", "Loop", [["loop_a"]]),
    ],
    bodyCustomizationOptions: [morph("breast", "Chest", 3), switcher("genitals", "genitals", "Genitals", [[], []])],
    armsCustomizationOptions: [],
    uiPresets: [{ name: cn("street"), resource: { DepotPath: cn("p.charcustpreset") } }],
    excludedFromRandomize: [cn("genitals")],
  };
  const p = core.parseCreator(root, "female", "made here");
  const creator = { format: 1, ...p };
  check("CDb: controls by slot, the hidden left out", p.controls.map((c) => c.slot).join(",") === "skin_color,cyberware,hairstyle,hair_color,loop_a,loop_b,breast,genitals", p.controls.map((c) => c.slot).join(","));
  check("CDb: a slot's options gathered (two hairstyle lists, two hair colors)", p.controls.find((c) => c.slot === "hair_color").options.join(",") === "hair_color1,hair_color2" && p.controls.find((c) => c.slot === "hairstyle").options.length === 2);
  check("CDb: groups by what a modder looks for", p.controls.find((c) => c.slot === "skin_color").group === "Skin" && p.controls.find((c) => c.slot === "hair_color").group === "Hair" && p.controls.find((c) => c.slot === "breast").group === "Body");
  check("CDb: a swatch gives words, a '0' swatch none", p.options.skin_color.choices[1].words === "Warm ivory" && !p.options.skin_color.choices[0].icon);
  const on = core.activeOptions(creator, {});
  check("CDb: defaults: no hair, so no hair color", on.has("hairstyle") && !on.has("hairstyle_cw") && !on.has("hair_color1") && !on.has("hair_color2"));
  check("CDb: a loop in the file counts as off", !on.has("loop_a") || !on.has("loop_b"));
  let ch = core.chooseIn(creator, {}, "Hairstyle", "02");
  check("CDb: a hairstyle by its label turns its hair color on", ch.hairstyle === 1 && core.activeOptions(creator, ch).has("hair_color1"));
  ch = core.chooseIn(creator, ch, "Hair Color", 3);
  check("CDb: the hair color chosen goes on the option filling the slot", ch.hair_color1 === 3);
  ch = core.chooseIn(creator, ch, "cyberware", 1);
  const states = core.controlStates(creator, ch);
  check("CDb: cyberware switches the hairstyle list, two levels down", states.find((s) => s.slot === "hairstyle").option === "hairstyle_cw" && states.find((s) => s.slot === "hair_color").option === "hair_color2");
  // Labels here are the slots' (readCreator gives the game's words): "Skin color".
  check("CDb: a color by its swatch's words", core.chooseIn(creator, {}, "skin color", "warm ivory").skin_color === 1);
  check("CDb: a morph keeps its own default", core.valueOf(creator, {}, "breast") === 1);
  check("CDb: no such control named in words", throwsLike(() => core.chooseIn(creator, {}, "Wings", 1), /no control Wings.*Skin color/));
  check("CDb: a choice out of range named", throwsLike(() => core.chooseIn(creator, {}, "skin_color", 9), /choices 01 to 03, not 9/));
  check("CDb: a control turned off says so", throwsLike(() => core.chooseIn(creator, {}, "Hair Color", 0), /nothing to choose/));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const r = core.randomChoices(creator, rnd);
  check("CDb: Random leaves the excluded alone and reaches what switchers turn on", !("genitals" in r) && "skin_color" in r && ("hairstyle" in r || "hairstyle_cw" in r), JSON.stringify(r));

  // Kept per gender in character.json, so switching back finds the first face again.
  const who = core.newCharacter({ name: "Choices", gender: "female", version: "check" });
  core.setChoices(who.folder, { skin_color: 2 }, "Chose Skin Tone 03", "check");
  core.setGender(who.folder, "male", "check");
  check("CDb: the other gender starts on its defaults", Object.keys(core.choicesOf(core.readCharacter(who.folder))).length === 0);
  core.setChoices(who.folder, { eyes: 4 }, "Chose Eyes 05", "check");
  const back = core.setGender(who.folder, "female", "check");
  check("CDb: switching back keeps each gender's choices", core.choicesOf(back).skin_color === 2 && back.record.choices.male.eyes === 4);
  check("CDb: each change in the history", back.asset.history.some((h) => h.did === "Chose Skin Tone 03"));
  fs.rmSync(who.folder, { recursive: true });
}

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
  check("five fab_character_ tools", mine.join(",") === "fab_character_box,fab_character_creator,fab_character_list,fab_character_new,fab_character_set", mine.join(", "));
  const list = tools.find((t) => t.name === "fab_character_list");
  check("fab_character_list only reads", list?.annotations?.readOnlyHint === true && list?.annotations?.openWorldHint === false);
  check("fab_character_creator only reads", tools.find((t) => t.name === "fab_character_creator")?.annotations?.readOnlyHint === true);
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
  if (withBridge) {
    // The MCP server's own REDbridge, reading the game's files only.
    const cr = await call("fab_character_creator", { character: "Ripperdoc" });
    const groups = cr.json?.groups ?? {};
    check("fab_character_creator: the male creator by group", !cr.error && cr.json?.gender === "male" && Array.isArray(groups.Face) && groups.Face.some((c) => c.control === "Nose"), cr.error ? cr.text : Object.keys(groups).join(", "));
    const hc = await call("fab_character_creator", { character: "Ripperdoc", control: "Skin Tone" });
    check("fab_character_creator: one control's every choice, colors in words", !hc.error && hc.json?.groups?.Skin?.[0]?.choices?.some((c) => c.label === "02 (Warm ivory)"), hc.error ? hc.text : "");
    const ch = await call("fab_character_set", { character: "Ripperdoc", choose: [{ control: "Skin Tone", value: "warm ivory" }, { control: "Nose", value: "05" }] });
    check("fab_character_set: choose by words and by label", !ch.error && /Skin Tone 02, Nose 05/.test(ch.json?.said ?? ""), ch.error ? ch.text : ch.json?.said);
    const pr = await call("fab_character_set", { character: "Ripperdoc", preset: "nomad" });
    check("fab_character_set: the game's nomad preset", !pr.error && /nomad preset/.test(pr.json?.said ?? ""), pr.error ? pr.text : "");
    const two = await call("fab_character_set", { character: "Ripperdoc", random: true, start_over: true });
    check("fab_character_set: one change per call", two.error && /One of choose/.test(two.text));
  }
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

    // ---- CDb on the game's own creator ----
    for (const gender of ["female", "male"]) {
      let t0 = Date.now();
      const c = await core.readCreator(bridge.call, gender, { rebuild: true });
      const read = Date.now() - t0;
      t0 = Date.now();
      await core.readCreator(bridge.call, gender);
      const again = Date.now() - t0;
      check(`CDb ${gender}: the creator read from Phantom Liberty's file`, /ep1\\.*_cco_ep1\.inkcharcustomization$/.test(c.file), `${c.controls.length} controls in ${read} ms, kept ${again} ms`);
      check(`CDb ${gender}: ${gender === "female" ? 38 : 40} controls, every label in words`, c.controls.length === (gender === "female" ? 38 : 40) && c.controls.every((x) => !/LocKey|UI-Character/.test(x.label)), c.controls.filter((x) => /LocKey|UI-/.test(x.label)).map((x) => x.label).join(", "));
      const face = ["Eyes", "Nose", "Mouth", "Jaw", "Ears"].map((l) => c.controls.find((x) => x.label === l));
      check(`CDb ${gender}: the five face shapes are morphs of ${gender === "female" ? 22 : 21}`, face.every((x) => x && x.kind === "morph" && c.options[x.options[0]].choices.length === (gender === "female" ? 22 : 21)));
      const hair = core.controlStates(c, core.chooseIn(c, {}, "Hairstyle", "02")).find((s) => s.label === "Hair Color");
      check(`CDb ${gender}: a hairstyle's hair colors, named`, hair.choices.length === 35 && hair.choices.some((x) => x.label === "Black carbon"), hair.choices.slice(0, 3).map((x) => x.label).join(", "));
      check(`CDb ${gender}: the presets corpo, nomad, street`, ["corpo", "nomad", "street"].every((n) => c.presets.some((p) => p.name === n)));
      check(`CDb ${gender}: the kept read is quick`, again < 200, `${again} ms`);
    }
    const fem = core.newCharacter({ name: "Preset check", gender: "female", version: "check" });
    const street = await core.usePreset(bridge.call, fem.folder, "street", "check");
    const file = await core.readPreset(bridge.call, street.creator.presets.find((p) => p.name === "street").file);
    const kept = core.choicesOf(street.item);
    check("CDb: the street preset kept as the game's file says, defaults left out", Object.keys(kept).length > 20 && Object.entries(kept).every(([k, v]) => file[k] === v), `${Object.keys(kept).length} kept`);
    const hairNow = street.controls.find((s) => s.label === "Hair Color");
    check("CDb: the preset's hair color in words", /^[A-Z][a-z]+ [a-z]+/.test(hairNow.choices.find((x) => x.index === hairNow.value)?.label ?? ""), hairNow.choices.find((x) => x.index === hairNow.value)?.label);
    const chosen = await core.chooseControls(bridge.call, fem.folder, [{ which: "Eye Color", value: "gradient green" }], "check");
    check("CDb: an eye color by its swatch's words", /Eye Color 05/.test(chosen.said), chosen.said);
    const rnd = await core.randomize(bridge.call, fem.folder, "check");
    check("CDb: Random leaves genitals alone", !Object.keys(core.choicesOf(rnd.item)).some((k) => /^(genitals|penis|vagina)/.test(k)) && Object.keys(core.choicesOf(rnd.item)).length > 20);
    const clean = await core.startOver(bridge.call, fem.folder, "check");
    check("CDb: Start Over empties the choices", Object.keys(core.choicesOf(clean.item)).length === 0);
  } finally {
    bridge.client.stop();
  }
}

fs.rmSync(data, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
