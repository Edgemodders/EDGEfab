// CDa the doll, CDb Body and Face and CDc the Wardrobe (docs/testing.md, their sections), part A: the character item on
// a scratch Desk, the creator's switchers on a small creator made here, dressing on a small wardrobe made here, the MCP
// tools through the built server, and with --bridge the game's side read through REDbridge (reads only: the game need
// not run): every doll file is in the game, each .anims names the doll's rig and holds its idle at the length recorded,
// the inventory graph's default state plays that idle, the game's own creators, presets, choices by words and Random,
// and the game's clothes with their icons and each body's meshes.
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
/** A scratch WolvenKit project in the scratch folder. */
const makeProject = (name) => {
  const dir = path.join(data, name);
  fs.mkdirSync(path.join(dir, "source", "archive"), { recursive: true });
  fs.mkdirSync(path.join(dir, "source", "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.cpmodproj`), `<?xml version="1.0" encoding="utf-8"?>\n<CP77Mod><Name>${name}</Name><ModName>${name}</ModName><Version>1.0.0</Version></CP77Mod>\n`);
  return dir;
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
  // The count is the dots: an option no control shows now (hair_color1 under cyberware's list) doesn't count (EDGEweb's run 1: 50 against 13).
  check("CDb: the changed count is the controls off their default", core.changedControls(creator, {}) === 0 && core.changedControls(creator, ch) < Object.keys(ch).length, `${core.changedControls(creator, ch)} of ${Object.keys(ch).length}`);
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

// ---- CDc: dressing, on a small wardrobe made here --------------------------------------------------------------------
{
  const item = (id, name, slot) => ({ id, name, slot, entity: "e", appearance: "a_", icons: {} });
  const w = { format: 1, items: [item("Items.Pants_A", "Rocker pants", "legs"), item("Items.Pants_B", "Cargo pants", "legs"), item("Items.Boots_A", "Boots", "feet"), item("Items.Jacket_A", "Leather jacket", "outer_torso")] };
  check("CDc: nine base slots, found by label, id or the game's area", core.BaseSlots.length === 9 && core.findSlot("Outer Torso").id === "outer_torso" && core.findSlot("legs").id === "legs" && core.findSlot("LegArmor").id === "legs");
  check("CDc: a slot's items by name", core.slotItems(w, "Legs").map((i) => i.name).join(",") === "Cargo pants,Rocker pants");
  check("CDc: a slot's items by search words", core.slotItems(w, "legs", "rocker")[0]?.id === "Items.Pants_A");
  check("CDc: an item found with or without Items.", core.findItem(w, "pants_b")?.id === "Items.Pants_B" && core.findItem(w, "Items.Boots_A")?.slot === "feet");
  let r = core.dressIn(w, {}, [{ item: "Items.Pants_A" }, { slot: "Feet", item: "Items.Boots_A" }]);
  check("CDc: an item goes in its own slot", r.clothes.legs === "Items.Pants_A" && r.clothes.feet === "Items.Boots_A" && r.said.join("|") === "Rocker pants in Legs|Boots in Feet");
  r = core.dressIn(w, r.clothes, [{ item: "Items.Pants_B" }]);
  check("CDc: another item replaces what the slot wore", r.clothes.legs === "Items.Pants_B");
  r = core.dressIn(w, r.clothes, [{ slot: "Legs", item: null }]);
  check("CDc: a slot taken off", !("legs" in r.clothes) && r.said[0] === "Legs off");
  check("CDc: the history says a slot was taken off in words (EDGEweb's run 1: 'Wears Legs off')", core.dressedWords(["Legs off"]) === "Took Legs off" && core.dressedWords(["Boots in Feet", "Legs off"]) === "Wears Boots in Feet; took Legs off");
  const withTest = { ...w, items: [...w.items, item("TEST.ItemPass_LegArmor", "Test pants", "legs")] };
  check("CDc: the game's test records aren't in a slot's items", !core.slotItems(withTest, "Legs").some((i) => i.id.startsWith("TEST.")) && !core.slotItems(withTest, "Legs", "pants").some((i) => i.id.startsWith("TEST.")));
  check("CDc: an item for another slot is refused in words", throwsLike(() => core.dressIn(w, {}, [{ slot: "Feet", item: "Items.Jacket_A" }]), /Leather jacket goes in Outer Torso, not Feet/));
  check("CDc: an item the game hasn't got is refused", throwsLike(() => core.dressIn(w, {}, [{ item: "Items.Nope" }]), /no clothing item Items.Nope/));
  check("CDc: a slot the game hasn't got is refused", throwsLike(() => core.dressIn(w, {}, [{ slot: "Wings", item: null }]), /No slot Wings/));
  const worn = core.wornOf(w, { feet: "Items.Boots_A", head: "Items.Gone" });
  check("CDc: what is worn, a record the game no longer has said", worn.find((x) => x.slot.id === "feet").item?.name === "Boots" && worn.find((x) => x.slot.id === "head").missing === "Items.Gone" && !worn.find((x) => x.slot.id === "legs").item);
  const who = core.newCharacter({ name: "Clothes", gender: "female", version: "check" });
  core.setClothes(who.folder, { feet: "Items.Boots_A" }, "Wears Boots in Feet", "check");
  const now = core.setGender(who.folder, "male", "check");
  check("CDc: clothes kept in character.json, one outfit for both bodies", core.clothesOf(now).feet === "Items.Boots_A" && now.asset.history.some((h) => h.did === "Wears Boots in Feet"));
  fs.rmSync(who.folder, { recursive: true });
}

// ---- CDd: the face bake, on a GLB made here ---------------------------------------------------------------------------
{
  const { Document, NodeIO } = createRequire(path.resolve(here, "../package.json"))("@gltf-transform/core");
  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (arr, type) => doc.createAccessor().setArray(new Float32Array(arr)).setType(type).setBuffer(buf);
  const prim = doc.createPrimitive().setAttribute("POSITION", acc([0, 0, 0, 1, 0, 0, 0, 1, 0], "VEC3")).setAttribute("NORMAL", acc([0, 0, 1, 0, 0, 1, 0, 0, 1], "VEC3"));
  for (const [name, dz, nx] of [["h051_eyes", 0.1, 0], ["h062_nose", 0.5, 1]]) prim.addTarget(doc.createPrimitiveTarget(name).setAttribute("POSITION", acc([0, 0, dz, 0, 0, dz, 0, 0, dz], "VEC3")).setAttribute("NORMAL", acc([nx, 0, 0, nx, 0, 0, nx, 0, 0], "VEC3")));
  const mesh = doc.createMesh("face").addPrimitive(prim).setWeights([0, 0]);
  doc.createScene().addChild(doc.createNode("face").setMesh(mesh));
  const file = path.join(data, "bake.glb");
  await new NodeIO().write(file, doc);
  const r = await core.bakeGlb(file, ["h051", "breast_big"]);
  const after = await new NodeIO().read(file);
  const p = after.getRoot().listMeshes()[0].listPrimitives()[0];
  const z = p.getAttribute("POSITION").getArray()[2];
  const n = p.getAttribute("NORMAL").getArray();
  check("CDd bake: the chosen shape applied by its morph name, the other left", r.applied.join() === "h051_eyes" && Math.abs(z - 0.1) < 1e-6, `${r.applied} z ${z}`);
  check("CDd bake: every target taken out, normals kept whole", p.listTargets().length === 0 && Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) < 1e-6);
}

// ---- CDd: names, and the Library --------------------------------------------------------------------------------------
{
  const who = core.newCharacter({ name: "Night Owl", gender: "female", version: "check" });
  const n = core.npcNames(who, "My Mod!");
  check("CDd: an NPC's names: its own folder, record and text key", n.app === "my_mod\\characters\\night_owl\\night_owl.app" && n.ent === "my_mod\\characters\\night_owl\\night_owl.ent" && n.record === "Character.my_mod_night_owl" && n.textKey === "EDGEfab-my_mod-night_owl-name", JSON.stringify(n));
  check("CDd: a plain citizen of the game for each body", /citizen__default_wa\.ent$/.test(core.NpcBase.female.ent) && /citizen__default_ma\.ent$/.test(core.NpcBase.male.ent));
  const root = path.join(data, "library");
  fs.mkdirSync(path.join(root, "Development", "Characters"), { recursive: true });
  const a = core.addCharacterToLibrary({ folder: who.folder, root, rel: "Development/Characters", tool: "check" });
  check("CDd: into the Library as <name>.character.asset", a.rel === "Development/Characters/night_owl.character.asset" && a.version === 1 && !a.updated && fs.existsSync(path.join(a.folder, "character.json")));
  const listed = core.libraryFolder(root, "Development/Characters").assets[0];
  check("CDd: the Library lists it by its kind", listed?.kind === "character" && listed.title === "Night Owl" && listed.id === who.asset.id);
  core.setGender(who.folder, "male", "check");
  const b = core.addCharacterToLibrary({ folder: who.folder, root, rel: "Elsewhere", tool: "check" });
  check("CDd: again, updated where it is, one version up", b.folder === a.folder && b.version === 2 && b.updated && JSON.parse(fs.readFileSync(path.join(b.folder, "character.json"), "utf8")).gender === "male");
  check("CDd: the Desk item knows where it went", JSON.parse(fs.readFileSync(path.join(who.folder, "asset.json"), "utf8")).library?.path === a.rel);
  const v2 = JSON.parse(fs.readFileSync(path.join(b.folder, "asset.json"), "utf8"));
  check("CDd: version 2 keeps version 1's line and has no Desk note of its own (EDGEweb's run 1)", v2.version === 2 && v2.library === undefined && v2.history.some((h) => h.did === "Added to the Library") && v2.history.some((h) => h.did === "Updated in the Library, version 2"), JSON.stringify(v2.library ?? v2.history.map((h) => h.did)));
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
    // An NPC's add bakes its face (minutes the first time): past the SDK's 60 s default.
    const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 15 * 60_000 });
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
  check("seven fab_character_ tools", mine.join(",") === "fab_character_add,fab_character_box,fab_character_creator,fab_character_list,fab_character_new,fab_character_set,fab_character_wardrobe", mine.join(", "));
  check("fab_character_add stays on this PC", tools.find((t) => t.name === "fab_character_add")?.annotations?.openWorldHint === false);
  check("fab_character_wardrobe only reads", tools.find((t) => t.name === "fab_character_wardrobe")?.annotations?.readOnlyHint === true);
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
    const wr = await call("fab_character_wardrobe", { character: "Ripperdoc" });
    check("fab_character_wardrobe: the nine slots, nothing worn", !wr.error && wr.json?.slots?.length === 9 && wr.json.slots.every((s) => s.wears === "nothing"), wr.error ? wr.text : "");
    const legs = await call("fab_character_wardrobe", { character: "Ripperdoc", slot: "Legs", query: "pants", limit: 5 });
    check("fab_character_wardrobe: a slot's items by words, a page at a time", !legs.error && legs.json?.items?.length === 5 && legs.json.total > 5, legs.error ? legs.text : `${legs.json?.total} found`);
    const one = await call("fab_character_wardrobe", { character: "Ripperdoc", item: "Items.Pants_01_basic_01" });
    check("fab_character_wardrobe: an item's meshes for each body and its icon", !one.error && /pma_/.test(one.json?.meshes?.male?.[0] ?? "") && /pwa_/.test(one.json?.meshes?.female?.[0] ?? "") && /\.png$/.test(one.json?.icon ?? ""), one.error ? one.text : JSON.stringify(one.json?.meshes));
    const on = await call("fab_character_set", { character: "Ripperdoc", wear: ["Items.Pants_01_basic_01"], take_off: ["Feet"] });
    check("fab_character_set: wear and take_off", !on.error && on.json?.slots?.find((s) => s.slot === "Legs")?.wears?.item === "Items.Pants_01_basic_01", on.error ? on.text : on.json?.said);
    const wrong = await call("fab_character_set", { character: "Ripperdoc", wear: ["Items.Pants_01_basic_01"], random: true });
    check("fab_character_set: wear is a change of its own", wrong.error && /One of choose/.test(wrong.text));
    const mcpProject = makeProject("McpNpc");
    const added = await call("fab_character_add", { character: "Ripperdoc", to: "project", project: mcpProject });
    check("fab_character_add: into a project as an NPC", !added.error && added.json?.record === "Character.mcpnpc_ripperdoc" && added.json.files.some((f) => /ripperdoc\.app$/.test(f)), added.error ? added.text : "");
    const noProject = await call("fab_character_add", { character: "Ripperdoc", to: "project", project: data });
    check("fab_character_add: a folder that isn't a project is said", noProject.error && /not a WolvenKit project/.test(noProject.text));
  }
  // Without the game the box says so; it never starts or touches the game. With the game running (REDnode answers on
  // its port) the check is left out, so it never opens the box in someone's game (EF16's sitting, 2026-12-25).
  const gameOn = await fetch("http://127.0.0.1:41820/mcp", { method: "GET", signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (gameOn) console.log("skip the Shadow Box with no game says so: the game is running");
  else {
    const b = await call("fab_character_box", { character: "Ripperdoc" });
    check("the Shadow Box with no game says so", b.error && /Start the game with REDnode|Shadow Box/.test(b.text), b.text);
  }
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
    const asset = JSON.parse(fs.readFileSync(path.join(street.item.folder, "asset.json"), "utf8"));
    check("CDb: where the choices came from in character.json, no from in asset.json", /female_cco_ep1\.inkcharcustomization$/.test(street.item.record.creator?.female ?? "") && !("from" in asset), street.item.record.creator?.female);
    const hairNow = street.controls.find((s) => s.label === "Hair Color");
    check("CDb: the preset's hair color in words", /^[A-Z][a-z]+ [a-z]+/.test(hairNow.choices.find((x) => x.index === hairNow.value)?.label ?? ""), hairNow.choices.find((x) => x.index === hairNow.value)?.label);
    const chosen = await core.chooseControls(bridge.call, fem.folder, [{ which: "Eye Color", value: "gradient green" }], "check");
    check("CDb: an eye color by its swatch's words", /Eye Color 05/.test(chosen.said), chosen.said);
    const rnd = await core.randomize(bridge.call, fem.folder, "check");
    check("CDb: Random leaves genitals alone", !Object.keys(core.choicesOf(rnd.item)).some((k) => /^(genitals|penis|vagina)/.test(k)) && Object.keys(core.choicesOf(rnd.item)).length > 20);
    const clean = await core.startOver(bridge.call, fem.folder, "check");
    check("CDb: Start Over empties the choices", Object.keys(core.choicesOf(clean.item)).length === 0);

    // ---- CDc on the game's own clothes ----
    let t1 = Date.now();
    const w = await core.readWardrobe(bridge.call, { rebuild: true });
    const wRead = Date.now() - t1;
    t1 = Date.now();
    await core.readWardrobe(bridge.call);
    const wKept = Date.now() - t1;
    const per = Object.fromEntries(core.BaseSlots.map((s) => [s.id, w.items.filter((i) => i.slot === s.id).length]));
    check("CDc: the game's clothes with an appearance, in the nine slots", w.items.length > 1800 && core.BaseSlots.every((s) => per[s.id] > 0), `${w.items.length} items in ${wRead} ms, kept ${wKept} ms: ${JSON.stringify(per)}`);
    const withIcon = w.items.filter((i) => i.icons.female || i.icons.male).length;
    check("CDc: nearly every item has an icon (clothing_ and outfit_, plain and TPP_)", withIcon / w.items.length > 0.99, `${withIcon} of ${w.items.length}`);
    check("CDc: the kept read is quick", wKept < 200, `${wKept} ms`);
    const pants = core.findItem(w, "Items.Pants_01_basic_01");
    check("CDc: an item's name in the game", pants?.name === "Comfy rocker aramid-weave slim-fits", pants?.name);
    const icon = await core.itemIcon(bridge.call, pants, "female");
    const png = icon && fs.readFileSync(icon);
    const pw = png ? png.readUInt32BE(16) : 0;
    const ph = png ? png.readUInt32BE(20) : 0;
    check("CDc: its icon cut from the 1080p atlas, a real picture", !!png && png.slice(1, 4).toString() === "PNG" && pw > 20 && ph > 40 && ph > pw, `${pw}x${ph}`);
    const outfit = w.items.find((i) => i.slot === "outfit" && i.icons.female);
    const oicon = outfit && (await core.itemIcon(bridge.call, outfit, "female"));
    check("CDc: an outfit's icon too (UIIcon.outfit_)", !!oicon && fs.existsSync(oicon), outfit?.id);
    const meshes = await core.itemMeshes(bridge.call, pants);
    check("CDc: its meshes for each body, V's own (pwa, pma)", /_pwa_/.test(meshes.female[0] ?? "") && /_pma_/.test(meshes.male[0] ?? ""), JSON.stringify(meshes));
    const dressed = await core.dress(bridge.call, fem.folder, [{ item: "Items.Pants_01_basic_01" }], "check");
    check("CDc: dressed through REDbridge's wardrobe", dressed.said === "Preset check: Comfy rocker aramid-weave slim-fits in Legs", dressed.said);

    // ---- CDd: the design as an NPC in a project ----
    await core.usePreset(bridge.call, fem.folder, "street", "check");
    await core.dress(bridge.call, fem.folder, [{ item: "Items.Pants_01_basic_01" }, { item: w.items.find((i) => i.slot === "feet").id }], "check");
    await core.chooseControls(bridge.call, fem.folder, [{ which: "Eyes", value: "05" }, { which: "Nose", value: "08" }, { which: "Jaw", value: "12" }], "check");
    const project = core.projectFolders(makeProject("NpcCheck"));
    let t2 = Date.now();
    const npc = await core.addCharacterToProject({ folder: fem.folder, project, call: bridge.call, version: "check" });
    const took = Date.now() - t2;
    const readBack = async (gamePath) => JSON.parse((await bridge.call("cr2w.fileToJson", { file: path.join(project.archive, ...gamePath.split("\\")) })).json).Data.RootChunk;
    const appRoot = await readBack(npc.names.app);
    const look = appRoot.appearances[0]?.Data;
    const comps = look?.components ?? [];
    const has = (re) => comps.some((c) => re.test(String(v(c.mesh?.DepotPath) ?? v(c.morphResource?.DepotPath) ?? v(c.rig?.DepotPath) ?? "")));
    check("CDd: the .app, one look by the character's name, cooked", appRoot.appearances.length === 1 && v(look.name) === "preset_check" && !!look.compiledData?.Data, `${comps.length} components in ${took} ms`);
    check("CDd: the face rig, V's head by its skin tone, hair, body, arms", has(/\\face\\preset_check_skeleton\.rig$/) && has(/\\face\\h0_000_pwa__morphs\.mesh$/) && has(/\\hair\\/) && has(/t0_000_pwa_base__full/) && has(/a0_000_pwa_base_hq__[lr]\.mesh$/));
    // The face bake (decision 5).
    check("CDd bake: no morph target part left, each a baked mesh", !comps.some((c) => c.$type === "entMorphTargetSkinnedMeshComponent") && comps.filter((c) => /\\face\\.*\.mesh$/.test(String(v(c.mesh?.DepotPath) ?? ""))).length >= 8, `${comps.filter((c) => /\\face\\/.test(String(v(c.mesh?.DepotPath) ?? ""))).length} baked parts`);
    const head = comps.find((c) => /\\face\\h0_000_pwa__morphs\.mesh$/.test(String(v(c.mesh?.DepotPath) ?? "")));
    check("CDd bake: the head keeps its skin tone and its bindings", head?.$type === "entGarmentSkinnedMeshComponent" && v(head.meshAppearance) === "03_ca_senna" && !!head.skinning && !head.morphResource);
    // Labels count from 01, the base: eyes 05 is index 4, its morph h041.
    check("CDd bake: the head took the eyes, nose and jaw chosen", npc.face.baked.some((b) => /^h0_000_pwa__morphs: .*h041_eyes.*h072_nose.*h114_jaw/.test(b)), npc.face.baked[0]);
    check("CDd bake: each feature's rig from its choice", /h0_004_/.test(npc.face.donors.eyes) && /h0_007_/.test(npc.face.donors.nose) && /h0_011_/.test(npc.face.donors.jaw) && /h0_000_/.test(npc.face.donors.ear), JSON.stringify(Object.fromEntries(Object.entries(npc.face.donors).map(([f, p]) => [f, path.win32.basename(p)]))));
    const rig = await readBack(npc.face.rig);
    const eyes04 = JSON.parse((await bridge.call("cr2w.toJson", { path: npc.face.donors.eyes })).json).Data.RootChunk;
    const jaw11 = JSON.parse((await bridge.call("cr2w.toJson", { path: npc.face.donors.jaw })).json).Data.RootChunk;
    const bone = (r, name) => r.boneTransforms[r.boneNames.map((x) => v(x)).indexOf(name)];
    check("CDd bake: the rig the eyes' with the jaw's jaw bones", rig.boneNames.length === 344 && JSON.stringify(bone(rig, "l_J_eye_lid_up_rowA_0_JNT")) === JSON.stringify(bone(eyes04, "l_J_eye_lid_up_rowA_0_JNT")) && JSON.stringify(bone(rig, "l_J_jaw_nosabial_rowA_0_JNT")) === JSON.stringify(bone(jaw11, "l_J_jaw_nosabial_rowA_0_JNT")));
    const baked = await readBack(head.mesh.DepotPath.$value);
    const base = JSON.parse((await bridge.call("cr2w.toJson", { path: "base\\characters\\head\\player_base_heads\\player_female_average\\h0_000_pwa_c__basehead\\h0_000_pwa_c__basehead.mesh" })).json).Data.RootChunk;
    const brm = (m, name) => m.boneRigMatrices[m.boneNames.map((x) => v(x)).indexOf(name)];
    check("CDd bake: the baked head's eyelid bound where the rig has it, its Head joint as before", JSON.stringify(brm(baked, "l_J_eye_lid_up_rowA_0_JNT")) !== JSON.stringify(brm(base, "l_J_eye_lid_up_rowA_0_JNT")) && Math.abs(brm(baked, "Head").W.X - brm(base, "Head").W.X) < 1e-4);
    check("CDd bake: its materials and appearances the base mesh's", baked.appearances.length === base.appearances.length);
    check("CDd: the clothes for her body, V's own (pwa)", has(/l1_012_pwa_pants__jeans_tight\.mesh$/) && comps.some((c) => /\\feet\\.*_pwa_/.test(String(v(c.mesh?.DepotPath) ?? ""))));
    const faceRigComp = comps.find((c) => c.$type === "entAnimatedComponent" && v(c.name) === "face_rig");
    check("CDd: the face animated by a citizen's graph, not the creator's paperdoll (EF16: no blinking)", v(faceRigComp?.graph?.DepotPath) === core.NpcFaceGraph.female, v(faceRigComp?.graph?.DepotPath));
    check("CDd: the facial setup the eyes' donor face's, beside its skeleton", v(faceRigComp?.facialSetup?.DepotPath) === npc.face.donors.eyes.replace(/_skeleton\.rig$/i, "_rigsetup.facialsetup") && (await exists(v(faceRigComp.facialSetup.DepotPath))), v(faceRigComp?.facialSetup?.DepotPath));
    const vc = comps.find((c) => c.$type === "entVisualControllerComponent");
    const meshComps = comps.filter((c) => c.mesh?.DepotPath && c.$type !== "entVisualControllerComponent");
    check("CDd: a visual controller listing every mesh of the look, as a citizen's (EF16: without it the face never animated)", !!vc && vc.appearanceDependency.length === meshComps.length && vc.appearanceDependency.every((d, k) => v(d.componentName) === v(meshComps[k].name)) && [undefined, "0"].includes(v(vc.cookedAppearanceData?.DepotPath)), vc ? `${vc.appearanceDependency.length} of ${meshComps.length}` : "none");
    check("CDd: no arm cyberware, first person, photo mode or proxy", !has(/mantisblade|launcher|strongarms|monowire|_fpp_|photo_mode|\\proxy\\/));
    check("CDd: under shoes, no bare feet", !has(/l0_000_pwa_base__(cs_flat|full)\.mesh$/));
    const compNames = comps.map((c) => v(c.name));
    const handleIds = [...JSON.stringify(look).matchAll(/"HandleId":\s*"(\d+)"/g)].map((m) => m[1]);
    check("CDd: each component and handle once", new Set(compNames).size === compNames.length && new Set(handleIds).size === handleIds.length, `${compNames.length} names, ${handleIds.length} handles`);
    const entRoot = await readBack(npc.names.ent);
    check("CDd: the .ent, the plain citizen's with this one look", entRoot.components.length > 100 && entRoot.appearances.length === 1 && v(entRoot.appearances[0].appearanceResource.DepotPath) === npc.names.app && v(entRoot.defaultAppearance) === "preset_check");
    const yaml = fs.readFileSync(path.join(project.dir, "source", "resources", npc.names.yaml), "utf8");
    check("CDd: the TweakXL record names the .ent, the look and the name", yaml.includes("Character.npccheck_preset_check:") && yaml.includes(`  $base: ${core.NpcBase.female.record}`) && yaml.includes(`  entityTemplatePath: ${npc.names.ent}`) && yaml.includes("  appearanceName: preset_check") && yaml.includes(`LocKey#${npc.names.textKey}`));
    check("CDd: the scanner's name too, fullDisplayName (EF16: the base NPC's name showed)", yaml.includes(`  fullDisplayName: LocKey#${npc.names.textKey}`));
    const xl = fs.readFileSync(path.join(project.dir, "source", "resources", npc.names.xl), "utf8");
    const texts = await readBack(npc.names.texts);
    check("CDd: its name in the game, through the .xl", xl.includes(npc.names.texts) && texts.root.Data.entries[0].secondaryKey === npc.names.textKey && texts.root.Data.entries[0].femaleVariant === "Preset check");
    const again = await core.addCharacterToProject({ folder: fem.folder, project, call: bridge.call, version: "check" });
    const lookAgain = (await readBack(again.names.app)).appearances[0].Data;
    check("CDd: adding again writes the same files over", again.files.join("|") === npc.files.join("|") && lookAgain.components.length === comps.length);
    const inProject = core.projectCharacters(project);
    const others = core.projectMeshes(project, [], inProject.map((c) => c.folder));
    check("CDd: the Project view names the character, and its face's meshes aren't other meshes (EDGEweb's run 1)", inProject.length === 1 && inProject[0].title === "Preset check" && inProject[0].record === npc.names.record && fs.existsSync(inProject[0].entFile) && !others.some((m) => m.mesh.toLowerCase().startsWith(inProject[0].folder.toLowerCase())), JSON.stringify({ chars: inProject.map((c) => c.folder), meshes: others.length }));
    const man = core.newCharacter({ name: "Night Owl", gender: "male", version: "check" });
    const he = await core.addCharacterToProject({ folder: man.folder, project, call: bridge.call, version: "check" });
    const hisLook = (await readBack(he.names.app)).appearances[0].Data;
    check("CDd: a man, on his own citizen, his body (pma)", JSON.stringify(hisLook).includes("t0_000_pma_base__full") && (await readBack(he.names.ent)).appearances.length === 1);
  } finally {
    bridge.client.stop();
  }
}

fs.rmSync(data, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
