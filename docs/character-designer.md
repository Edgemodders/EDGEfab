---
title: Character designer
---

# The Character Designer

**Status: design draft 1, 2026-12-21.** Asked for by the owner the same day. **CDa built the same day** on the branch `character` ([below](#cda-as-built)), its VS Code and game steps waiting; the owner's decisions 4 and 5 still open. The game's side was read from game 2.5 (with Phantom Liberty) through the `redcode` server on 2026-12-21; the mods' side from their own pages the same day (sources at the end). **Inferred** marks what follows from what was read but was not checked; **unverified** marks what was not read at all.

## What the owner asked

As a modder, design an NPC that looks a very specific way and wears specific clothes, from the game's clothes first and EDGEfab's own later:

1. **A doll** to start: female or male, the plain grey body EDGEanim draws, standing in **the inventory idle** V plays in the wardrobe. One switch for gender.
2. **The game's character creator, whole, inside EDGEfab**: face, skin, hair and its color, eyes, tattoos, scars, makeup, and the rest.
3. **Every clothing slot** the game has, and Equipment-EX's, edited the way the wardrobe mods do in the game: add a slot, see every item for it by its icon, pick one, and the doll wears it, moving with it.
4. **Into an NPC.** If the doll has to be V's own body to make all this work, that is fine: the design is then turned into an NPC, as community mods already do ("NPV", V as an NPC).

## The short answer

| Part | Possible? | Why |
|---|---|---|
| The doll in the inventory idle, female or male | **Yes** | V's third-person body is a puppet on the same rig NPCs use (`woman_base.rig`, `man_base.rig`). The inventory clips are in `ui_female.anims` and `ui_male.anims`. REDcode already draws the base bodies grey on those rigs and plays game clips on them |
| The character creator's controls | **Yes, all of them** | The creator is plain data: four `.inkcharcustomization` files whose every control is an appearance pick in a `.app`, a morph pick, or a switch between the two. Nothing is hard-coded. They are **lists, not sliders**: the game's eyes, nose, mouth, jaw and ears each have 21 or 22 shapes |
| The face shapes, live | **Yes** | V's head is a morph target mesh. REDbridge exports it as a glTF with its **100 named shape keys** (`h011_eyes` to `h205_ear`), which a web 3D view plays as they are |
| Skin, hair, makeup, tattoos, scars, piercings, cyberware | **Yes**, as the game does it: the right appearance of the right `.app` | The doll shows the meshes and their place exactly. How close the colors look depends on the 3D view's shading (skin and hair use the game's own shaders); the true look is one click away in the game's own renderer, the Shadow Box |
| Clothing slots and items, with icons | **Yes** | 2,074 clothing items in the game's TweakDB, 6 slots plus Outfit and underwear, each item with its own icon per gender in an `.inkatlas`. edgemat-core already lists them and walks an item to its meshes for each body |
| Clothes moving on the doll | **Yes** | V's garments are skinned to the same rig as the body, so they play the same clip. Garments drawn over one another may poke through, as they do on an NPC in the game (no garment support there); the modder hides what is under them, as NPV makers do |
| Equipment-EX's slots | **Yes**, as a finer list of places on the body with a drawing order | Equipment-EX (1.3.0, maintained, game 2.5) adds 50 and more slots for V in TweakDB, each with a layering offset. The per-slot screen with icons the owner described is **Equipment-EX's Wardrobe** (Instant Wardrobe only skips the wardrobe's loading intro) |
| The design as an NPC | **Yes**: modders already do it ("NPV"), by hand or with an in-game mod | V's meshes go into an NPC appearance. The face shapes are applied by the game at run time, not written in a file, so **EDGEfab bakes the face** into plain meshes and sets the matching facial rig. Garment support (the game tucking one garment under another) **does not work on NPCs**, so the designer shows exactly what the NPC will |

## Where it fits in the plan

This changes two things the plan says, so the owner should confirm them:

| The plan says | This asks | Proposed |
|---|---|---|
| **V's face and the character creator: out of scope** (the owner, 2026-11-26; [plan](plan.html#bodies-and-npc-looks-the-owner-2026-11-26)) | The whole character creator in EDGEfab | **In scope, for designing NPCs.** V's own look in the game stays the game's character creator; EDGEfab's designer makes NPCs (and, later, could hand a look to V through the game's own preset format, below) |
| **FW Wearables** (the owner, 2026-12-07): the doll in the inventory idle, base and Equipment-EX slots, then accessories | The same doll and slots, plus the creator | **FW's doll and slots become the designer's first stages.** Nothing in FW is lost; accessories (FWc) stay |
| **FN NPC looks** (2026-11-26): an NPC assembled from the game's parts, a new look as `.app`, `.ent` and `Character` record | The design turned into an NPC | **FN becomes the designer's last stage** for a designed character, and keeps its other way in (open a game NPC, swap its parts) |

So the designer is **one tab** that FW and FN become stages of, rather than a fourth phase beside them. Its stages are proposed [below](#proposed-stages).

## What the game has

### The character creator

Four files hold it, one per gender, each with a Phantom Liberty version that the game uses:

| File | Root type |
|---|---|
| `base\gameplay\gui\fullscreen\main_menu\female_cco.inkcharcustomization`, `male_cco` | `gameuiCharacterCustomizationInfoResource` |
| `ep1\gameplay\gui\fullscreen\main_menu\female_cco_ep1.inkcharcustomization`, `male_cco_ep1` | The same |

Each has three parts, `head`, `body` and `arms`, each a list of options and named groups of them (`TPP`, `FPP`, `hairs`, `character_customization`, `TPP_photomode`, ...). An option is one of three kinds:

| Kind | What it does | Examples |
|---|---|---|
| `gameuiAppearanceInfo` | Picks one named appearance in one `.app` (`resource`) | Skin color: `t0_000_base__full.app`, appearance `t0_000_pwa_base__01_ca_pale`. Hair: `hh_000_pwa__hairs_059.app`, 35 color appearances. Body tattoos: `t0_000_base__tattoo_01.app` to `_07` |
| `gameuiMorphInfo` | Picks one named morph target (`morphNames`) | Eyes `h011` … `h201`, nose `h012` …, mouth, jaw, ears; breast small or big; long nails |
| `gameuiSwitcherInfo` | Picks one of several options, each a list of names of the other two kinds | Hairstyle (70 for women, 60 for men), eyebrows (14), facial tattoo (16), piercings (15 and 17), cyberware (17), makeup (eyes 37, cheeks 25, lips) |

Each option also carries `editTags` (`NewGame`, `HairDresser`, `Ripperdoc`: where the game lets it change), `hidden` and `enabled`, a `link` to the options it moves with, and `randomizationInfo`.

**The controls a player sees** (visible, `NewGame`, with a name), read from the Phantom Liberty files:

| | Woman | Man |
|---|---|---|
| Controls | 37 | 39 (beard, beard color) |
| Skin | Skin color 12, skin type 5 | The same |
| Face shapes | Eyes, nose, mouth, jaw, ears: 22 each | 21 each |
| Hair | Hairstyle 70, hair color 35 | Hairstyle 60, hair color 35, beard 13 |
| Eyes and brows | Eye color 71, eyebrows 14, eyebrow color 35, eyelash color 35 | The same |
| Marks | Scars 14, facial tattoo 16, piercings 15, teeth 5, face cyberware 17 | Piercings 17 |
| Makeup | Eyes 37, lips (type 4, then colors), cheeks 25, pimples 4 | The same |
| Body | Breast 3, nipples 4, body tattoo 8, body scars 3, genitals 4 | Nipples 2 |
| Arms | Nails 2 lengths, nail color 54 | The same |

Colors (skin, hair, eyes, brows, lashes, teeth, nails) carry icons in the game's `OptionsIcons` atlas; the rest are numbered ("01", "02", ...), as in the game. The arms part also holds the arm cyberware V can install (Mantis Blades, Gorilla Arms, Projectile Launch System, Monowire, each with gang and brand variants), switched by the arm's state rather than by the player.

**A saved look** is a `.charcustpreset` file (root `gameuiCharacterCustomizationUiPreset`, with `isMaleVO` and `values`): a list of `optionName` and `value` (an index) pairs, 281 of them in `ui_preset_female_corpo.charcustpreset`. **This is the game's own record of a look, and the natural thing for EDGEfab to save** (inferred: it round-trips to the game's own creator).

### V's head, and the face shapes

V's head `.app` (`base\characters\head\player_base_heads\appearances\head\h0_000__basehead.app`, 36 appearances, one per skin color and body) is built from `entMorphTargetSkinnedMeshComponent`s: the face, eyes, teeth, brows, pimples, freckles and face cyberware, each over a `.morphtarget` (the face's is `player_man_average\h0_000_pma__morphs.morphtarget`), plus the hair as an ordinary skinned mesh.

- **REDbridge exports the face's `.morphtarget` as a glTF with 100 named shape keys**, five features by twenty shapes (`h011_eyes`, `h012_nose`, `h013_mouth`, `h014_jaw`, `h015_ear`, ... to `h20x`); "01", the first choice, is the base face (tried 2026-12-21: one mesh, the first level of detail, 27 MB).
- **The morph component has no field for a target or its weight.** The weights are set while the game runs by the entity's `entMorphTargetManagerComponent`, driven by the character customization system. So a file alone can't say "eyes 05" (read from the component types; how scripts reach it: [below](#from-a-designed-v-to-an-npc)).

### V's body, and how close it is to an NPC

`base\characters\entities\player\player_wa_tpp.ent` (and `player_ma_tpp.ent`, and Phantom Liberty's `player_wa_tpp_ep1.ent`):

| Component | What it says |
|---|---|
| `root` (`entAnimatedComponent`) | Rig `base\characters\base_entities\woman_base\woman_base.rig`, **the same rig as an NPC woman**; graph `base\gameplay\anim_graphs\player_paperdoll.animgraph` |
| `deformations`, `breasts` | `woman_base`'s deformation and breast rigs and graphs, as NPCs have |
| Character customization controllers | `gameuiCharacterCustomizationFaceController`, `...HairstyleController`, `...NailsController`, `...FeetController`, `...GenitalsController`, `...ArmCyberwareController`, and the `entMorphTargetManagerComponent`: the game's own creator, running on the entity |
| The rest | NPC puppet parts: `AIHumanComponent`, `NPCStatesComponent`, `gameInventory`, `gameAttachmentSlots`, `HitReactionComponent`, and more |

V's body meshes are V's own (`player_base_bodies\player_female_average`, the `pwa` and `pma` codes), skinned to the base rigs. **The game also goes the other way:** photo mode's NPC characters (River, Lana Prince, Adam Smasher and others, `base\characters\entities\player\photo_mode\`) are NPC looks wrapped as player-style entities with a `PhotoModePlayerEntityComponent`, on NPC rigs (River's on `man_big`).

### The doll's animation

| What | Read |
|---|---|
| The graph | `player_paperdoll.animgraph`: an animation feature `Paperdoll`, inputs `inventoryScreen` and one per screen part (`inventoryScreen_Head`, `_Face`, `_OuterChest`, `_InnerChest`, `_Legs`, `_Feet`, `_Outfit`, `_Weapon`, `_Cyberware`, ...), states `Idle` and `loop` |
| The clips | `base\animations\ui\female\ui_female.anims` (70 clips, 1.4 MB), `ui_male.anims`, the face's `ui_female_face.anims`, and Phantom Liberty's `ui_female_ep1.anims` |
| For the wardrobe | **`UI_full_shot`** (11.07 s for the woman, 14.57 s for the man, tagged `idle`): the clip the graph's default `Idle` state plays, **read** from the graph on 2026-12-21 (the first draft inferred `fists_idle`, 11.4 s, which plays elsewhere in the graph), and per slot `ui_check_jacket` (5.6 s), `ui_check_pants` (5.2 s), `ui_check_boots` (3.7 s); a weapon's own idle when one is shown (`katana_idle`, `rifle_idle`, ...) |
| For the creator | `ui_gender_selection` (15.6 s), `ui_fullbody_shot`, `ui_closeup_shot`, and close-ups for the camera on each feature: `ui_closeup_shot_eyes`, `_nose`, `_lips`, `_hair`, `_chin`; `ui_expose_teeth`, `ui_expose_hand` (nails) |

So the designer can play exactly what the game plays: the idle by default, a slot's check clip when a slot is picked, a close-up when a face feature is picked.

### Clothing

| What | Read |
|---|---|
| Items | **2,074** `Clothing` records in TweakDB |
| Slots (`placementSlots`, with `equipArea`) | Torso (outer, 696), Legs (332), Head (301), Chest (inner, 290), Feet (231), Eyes (face, 179), Outfit (39), UnderwearTop and UnderwearBottom (2 each) |
| The item's entity | `player_outer_torso_item`, `player_legs_item`, `player_head_item`, `player_inner_torso_item`, `player_feet_item`, `player_face_item`, `player_outfit_item` (and `_ep1`): the usual chain from record to factory, `.ent`, `.app` and mesh, with appearances per gender and per first or third person |
| Its meshes | Per body: `pwa` (V female) and `pma` (V male) garment meshes (`entGarmentSkinnedMeshComponent`) |
| Its icon | `UIIcon.clothing_<entity>_<appearance>__Female_` and `__Male_`: a part of `base\gameplay\gui\common\icons\items\item_iconsNN.inkatlas` (for example `UIIcon.clothing_player_legs_item_l1_pants_01_basic_01__Female_` in `item_icons23.inkatlas`). The record's own `icon` flat is the generic `UIIcon.ItemIcon` |
| Its name | `displayName`, a LocKey ("Comfy rocker aramid-weave slim-fits") |

edgemat-core 0.3.2 already does the listing: `loadItems` (every clothing record with its English name, entity, appearance and slot; 14 s once per game version, then cached), `searchItems`, and `itemMaterials` (an item's meshes per body, about half a second an item) ([REDcode's item search](https://edgemodders.github.io/REDcode/design/item-search.html)).

## Equipment-EX and Instant Wardrobe

Read from Equipment-EX's README and source on GitHub, and the mods' listings, 2026-12-21.

**The screen the owner described is Equipment-EX's own Wardrobe**, not Instant Wardrobe. Instant Wardrobe (spicy2332, 2022) only removes the wardrobe's loading intro, so the game's wardrobe opens at once. Equipment-EX's Wardrobe (a button in the Inventory, V's apartment wardrobes and photo mode) lists items by slot, from a source the player picks (the wardrobe store, inventory and stash, or inventory only), and dresses V in them.

| Equipment-EX | Read |
|---|---|
| State | Release 1.3.0 (2026-11-12), last change 2026-12-04, for game 2.5; needs ArchiveXL 1.28.7+, TweakXL 1.12.1+, Codeware 1.21.3+, redscript 0.5.32+ |
| Its slots | **50 and more `OutfitSlots`**: Head, Balaclava, Mask, Glasses, Eyes, EyeLeft and EyeRight, Wreath, EarLeft and EarRight; Neckwear, NecklaceTight, NecklaceShort, NecklaceLong; TorsoUnder, TorsoInner, TorsoMiddle, TorsoOuter, TorsoAux, Back; shoulders, elbows, wrists, Hands, hands, fingers and fingernails, left and right; Waist, LegsInner, LegsMiddle, LegsOuter, thighs, knees, ankles; Feet, toes and toenails; BodyUnder, BodyInner, BodyMiddle, BodyOuter; HandPropLeft and HandPropRight |
| How | A redscript tweak makes an `AttachmentSlot` record per slot (with `parentSlot` and `dependencySlots`) and adds them to the player's `Character` records. An item opts in by naming an outfit slot in its `placementSlots`; the game's items are mapped from their base slot (an inner torso item to TorsoInner). Layering is each slot's `garmentOffset` (Head 310000, for example), through ArchiveXL's garment offsets |
| Outfits | Named outfits without limit, kept in the save; transmog, over what V has equipped |
| NPCs | None of it: it is for V only |

So in the designer, Equipment-EX's slots are **a way to sort and layer** the wardrobe: a finer list of places on the body, with an order for drawing one garment over another. For V they are real slots in the game; for an NPC they only say where a garment goes and what goes over what (below).

## From a designed V to an NPC

Read from the RED modding wiki's NPV pages and their sources, 2026-12-21. Modders call V made into an NPC an **NPV**.

| Way | How | What it shows |
|---|---|---|
| **In the game** (the wiki's way since October 2026, by MaximiliumM) | Appearance Creator Mod (ACM) 2.71+, AMM 2.17+ and the Appearance Runtime Plugin: in photo mode, target V, ACM's NPV tab, Save Look, Create NPV, Install, restart. Each saved look is one outfit; cyberware, tattoos, makeup, hair and the face come along. More outfits by dressing the spawned NPV in ACM's editor | It works, and needs the game running. What files it writes and how it makes the head: **unverified** (its Nexus pages could not be read) |
| **With WolvenKit and Blender** (the wiki's older guides, 2023 to 2024) | The face is **baked**: V's `.morphtarget` files are exported, a Blender script applies V's choices as shape keys, and the result goes back over `h0_000_pwa_c__basehead.mesh` and the eyes, brows and marks meshes (`he_`, `heb_`, `hx_`), with the `.morphtarget` files dropped. The NPV's `.app` then points at plain meshes | **No guide has an NPC `.app` choose V's morph targets.** It may be possible; nobody shows it |

What both say about the parts:

| Part | For an NPV |
|---|---|
| Body, head, garments | **V's own meshes** (`pwa`, `pma`), as the game's player items have them |
| Hair | The hair's components from `base\characters\common\hair`, copied into the `.app` |
| Eyebrows, skin, marks | The meshes' appearances; piercings and cyberware cut down with `chunkMask` |
| **The facial rig** | The game has **22 female and 21 male facial rigs**, one per face. V always uses rig `000` (which makes some faces' eyes clip, fixed for V by mods 7179 and 22849); an NPV needs **the facial rig that matches its face**, or its eyes clip through its lids |
| Clothes | Garment components in each appearance of the `.app` |
| **Garment support** | **Does not work on NPCs**: it works only for items V equips through the game's equipment system. Clipping is fixed with chunk masks or by refitting the garment |
| Spawning | An AMM "Custom Entities" Lua file naming the root `.ent`, a borrowed `Character` record and the appearances; the `.ent` maps appearance names to the `.app`. Or a TweakXL `Character` record of its own (FN's plan) |
| The entity's rig | **Unverified** (no guide says). **Inferred**: `woman_base`/`man_base`, since V's own third-person entity uses them |

And from the scripts: the game exposes the creator to scripts through `GameInstance.GetCharacterCustomizationSystem(game)` (`GetState`, `GetHeadOptions`, `GetBodyOptions`, `GetArmsOptions`, `GetUnitedOptions`, `ApplyChangeToOption`, `ApplyUIPreset`, `FinalizeState`, ...). A CET mod, CP77-Character-Preset-Loader, reads and sets every option of V that way. So **a designed look can be put on V in the running game** by a script, and V's current look can be read into the designer (both **unverified** through REDnode; the calls are the game's).

### What this means for EDGEfab

| Point | Proposed |
|---|---|
| **The face** | **EDGEfab bakes it itself, without Blender**: it has the shape keys as glTF (exported above), applies the chosen five, and writes plain meshes through REDbridge's import, for the face and for every mesh that carries the same shapes (eyes, brows, teeth, marks). Then it sets **the facial rig that matches the face** (the rig per face is to read first; the wiki's eye-clipping page lists them). So the NPC's face moves and talks as V's would |
| Layering | What the NPC will show is what the designer shows: **no garment support**, garments drawn in their slot's order, and per part **Hide under clothes** (the body's and other garments' `chunkMask`), as ACM does |
| The base | The NPV is V's body and V's garments: the designer's doll is V's body from the start, as the owner allowed. NPC bodies (`wa`, `ma`, `mb`, ...) stay FN's other way in (open a game NPC) and FB's |
| ACM | The in-game way stays the community's. EDGEfab's is offline, before the game: a design kept as a record, made again after a change, in the Library, by words through the MCP server |
| V's own look | Later: **Put on V** applies the design to V in the running game through the creator's script calls (REDnode), and **From V** reads V's current look into a new design. Both are what a modder asks first, and both are a REDnode request |

## What EDGE already has

| Need | Already there | Where |
|---|---|---|
| A grey base body on the game's rig | REDcode's animation view draws `man_base` and `woman_base`'s bodies, exported once through REDbridge without materials; EDGEanim's Desk makes clips "for Man, Woman, V (man), V (woman)" | REDcode ([bodies](https://edgemodders.github.io/REDcode/design/bodies.html)), EDGEanim |
| Playing a game clip on a body or on a whole entity | `REDcodeApi.openAnimation(path, clip, { entity, appearance })`: a clip on a character's own meshes | REDcode 0.10.12 |
| A game file to glTF | `.anims` with its rig, `.mesh`, `.morphtarget` with its shape keys (checked 2026-12-21), entities | REDbridge `project.export` |
| Clothing by name, slot and body | `loadItems`, `searchItems`, `itemMaterials` | `@edgemodders/edgemat-core` |
| Looks on any part | Game surfaces and materials on a part, generated looks | EDGEmat |
| The game's own renderer | The Shadow Box: a black room in the running game where one object stands, turned with the mouse | EDGEfab's `shadow-box` REDnode package |
| Spawning beside V, hot loading | `world.spawn`, `archives.reload` | REDnode |
| Placing an NPC in a scene | Its `npc` scene kind (B3c) | EDGEbuilder (**unverified** whether built) |

What is **not** there: a 3D view where parts are added, removed and swapped while it plays, and shape keys moved live. REDcode's view takes a file (`openModel`, `openMesh`, `openAnimation`); it has no call to change the parts of what it shows.

## The design

### The tab

**EDGEfab: New Character** (the Desk's +, and the command palette) makes a Desk item, `<name>.character.asset`, and opens the **Character** tab on it. Three areas:

| Area | What it holds |
|---|---|
| **The stage** (middle) | The doll, turned and zoomed with the mouse, playing the inventory idle. **Female / Male** at the top. Camera buttons: Full body, Face, and per feature as the game's close-ups. **See in the Game** opens the current design in the Shadow Box |
| **Body and Face** (left, a tab) | The game's controls, grouped as the game's creator groups them: Skin, Hair, Eyes and Brows, Face (eyes, nose, mouth, jaw, ears), Marks (scars, tattoos, piercings, cyberware), Makeup, Body. Each is a strip of choices: color swatches where the game has them, numbered tiles elsewhere, each tile a small render of that choice on the doll (made once, cached). **Random** and **Start from a preset** (the game's corpo, nomad and street looks) |
| **Wardrobe** (right, a tab) | The slots down the side: Head, Face, Outer Torso, Inner Torso, Legs, Feet, Outfit (and Equipment-EX's when its switch is on). A click on a slot opens a grid of every item for it, with the game's icon and name, a search box, and the doll plays that slot's check clip. A click on an item dresses the doll. **Off** empties the slot |

Every change shows at once on the doll: an appearance pick swaps a mesh or its appearance; a face shape moves a shape key; a garment adds its meshes for the shown body. Undo and redo cover every pick.

The plain grey doll is the start, as the owner asked. **Show Colors** turns on the textures the parts come with, as far as the view can draw them; the exact look is in the game, through See in the Game.

### What is saved

The character is a record, not a pile of files, so it can be changed and made again:

| Part | Form |
|---|---|
| Body and face | The game's own preset form: option name and index pairs, as a `.charcustpreset` holds them, with the gender |
| Clothes | Item records by slot (`Items.Pants_01_basic_01` in Legs), and later Desk or Library clothing from F4 |
| Where it came from | The game version, and the creator file it was read from |

In the Library it is a `character` asset, `<name>.character.asset`, by the Library's rules.

### What it makes

| Output | What EDGEfab writes | Stage |
|---|---|---|
| **An NPC** | The NPC look FN describes, for a designed character: an `.ent`, an `.app` with the parts, and a TweakXL `Character` record that names it, so it spawns; the face as [below](#from-a-designed-v-to-an-npc) | CDd |
| A preset for V (later) | The `.charcustpreset`, for a modder who wants their designed look on V through the game's creator or a preset mod (**unverified** how a mod adds a preset) | Later |

### Where the 3D lives

The stage needs what no EDGE view has yet: parts added and swapped while a clip plays, and shape keys moved live. Three ways:

| Way | For | Against |
|---|---|---|
| **A: REDcode gains a character stage** in its 3D view: an API to add, remove and swap skinned parts on one rig, set shape key weights, and play a clip, from another extension | One 3D view for every EDGE tool, as the plan has kept it; REDcode already draws bodies, plays clips and owns the animation view (EDGEanim's base bodies are its) | A request to REDcode; EDGEfab waits on it |
| B: EDGEfab draws its own stage in a webview, with REDcode's view code or its own | No wait | A second 3D view to keep, against the plan's rule that REDcode's view is shared |
| C: EDGEfab writes a whole GLB after each pick and REDcode reopens it | Nothing new in REDcode | Slow (seconds a pick), and the clip restarts each time |

**Proposed: A**, asked of REDcode once the owner agrees this draft, with C as the first stage's stopgap if REDcode can't take it soon. The game's own render stays the Shadow Box either way.

## Proposed stages

Each ends in a test the owner runs, as every phase does.

| Stage | Builds | Its test |
|---|---|---|
| **CDa The doll** (FW's FWa) | The Character tab and its Desk item; the grey doll, female or male, playing the inventory idle; turned and zoomed; Female/Male; See in the Game with the plain body | The doll stands and breathes in the idle, switches gender, and shows in the Shadow Box |
| **CDb Body and Face** | Every visible control of the game's creator, from the `.inkcharcustomization` files; face shapes as shape keys; the close-up clips; presets in and out; Random | The owner makes a face with the game's own choices and it matches the game's creator when the same preset is loaded there |
| **CDc Wardrobe** (FW's FWb) | The base slots, every item by icon and name, the doll dressed and moving, slot check clips; Equipment-EX's slots as a switch | The doll wears a full outfit from the game, female and male, through the idle and each slot's clip |
| **CDd Into the game as an NPC** (FN, for a designed character) | The NPC files from the design, spawned beside V and in the Shadow Box; on the Desk and in the Library | **The designed character stands beside V in the game**, face, hair, makeup and clothes as designed |
| CDe EDGEfab's own clothes | F4's garments in the wardrobe beside the game's | After F4 |
| FWc, FWd stay | Accessories with no bones, then into the game for V | As FW planned |

### CDa, as built

Built 2026-12-21 on the branch `character`, by the Character Designer session on the dev PC; its test is [CDa: The doll](testing.html#cda-the-doll).

| Part | As built |
|---|---|
| The item | **New Character...** makes `<name>.character.asset` on the Desk: `asset.json` (kind `character`, an id, the game's license) and `character.json` (`format`, `gender`). Later stages add the creator's choices and the clothes to `character.json` |
| The tab | **Character: <name>**: **Female** / **Male**, **Show Doll**, **See in Game**; Body and Face and Wardrobe say what comes next. Restored after a window reload; closed before its folder moves |
| The doll | The game's **base** body on `woman_base.rig` or `man_base.rig`, playing `UI_full_shot`, in REDcode's animation view beside the tab (`openAnimation`, way C). The inventory's clips are on the base rigs, so REDcode draws the base body (`wa`, `ma`), grey, not V's (`pwa`, `pma`), which it draws only for clips on V's skeleton. V's body comes with the wardrobe (CDc), whose garments are V's |
| In the game | **See in Game** shows the base body's mesh, head and eyes in the Shadow Box, each at the floor's middle, at rest. **Unverified** whether the box draws a skinned mesh spawned alone; the idle there waits for the REDnode request below |
| MCP | `fab_character_new`, `fab_character_list`, `fab_character_set`, `fab_character_box` |
| Code | `src/core/character/`, `src/character/`, `packages/edgefab-mcp/src/character.ts`, `scripts/character-check.mjs`; small hunks in `extension.ts`, `deskView.ts`, `package.json`, `server.ts` |

### CDb, as built so far

Built 2026-12-21 on the branch `character`, its first part; its test is [CDb: Body and Face](testing.html#cdb-body-and-face). Read from the game the same day: the creator's visible controls are its **uiSlots**, 38 for the woman and 40 for the man (the beard's three), close to the 37 and 39 counted above.

| Part | As built |
|---|---|
| The creator | Read from Phantom Liberty's `female_cco_ep1` and `male_cco_ep1` (the base game's when missing) through REDbridge, labels and color names through the game's English text, kept in EDGEfab's folder (`character\creator_<gender>.json`) until `bridge.info`'s counts change. About 2 s the first time, 5 ms after |
| Controls | By uiSlot, grouped Skin, Hair, Eyes and brows, Face, Marks, Makeup, Body, Arms. A slot can have many options (one hair color list per hairstyle); the **switchers** decide which fills it, through two levels (cyberware, then the hairstyle list, then its hair colors). A control another choice turns off says so |
| Choices | As the game numbers them ("01" is the first); colors by the game's name (hair, brows: "Black carbon") or numbered with their swatch's words ("02 · Warm ivory", "05 · Gradient green") |
| Kept | `character.json` `choices`, per gender: the game's preset form, an option's name and its choice's index, only those changed from the default |
| Presets, Random | The game's corpo, nomad and street presets read from their `.charcustpreset`; Random over the controls the game's Randomize changes (its `excludedFromRandomize` left alone), uniformly, not by the choices' ratings |
| MCP | `fab_character_creator` (the controls in words, or one control's every choice), `fab_character_set` with `choose`, `preset`, `random`, `start_over` |

**Left for CDb:** the doll showing the choices (face shapes as the head's 100 shape keys, skin, hair and marks as the parts' appearances), which needs a 3D view that changes parts and shape keys live: decision 4. Also the close-up clips per feature, the game's swatch pictures (`OptionsIcons`), and a preset written out as a `.charcustpreset`.

### CDc, as built so far

Built 2026-12-21 on the branch `character`, its first part; its test is [CDc: The Wardrobe](testing.html#cdc-the-wardrobe). Read from the game the same day:

| What | Read |
|---|---|
| Items | edgemat-core's `loadItems`: 2,074 Clothing records, **1,903 with an appearance** (the rest are templates such as `Items.ArmoredInnerChestClothing`) |
| Base slots | The equip areas: HeadArmor 266, FaceArmor 159, ChestArmor (outer torso) 649, InnerChest 263, LegArmor 312, Feet 215, Outfit 37, UnderwearTop 1, UnderwearBottom 1 (items with an appearance) |
| Icons | `UIIcon.clothing_<entity>_<appearance>_<Female\|Male>_` (694 items), the same with `TPP_` after it (1,169), and `UIIcon.outfit_...` for outfits: **1,901 of 1,903** have one. Each is a part of an `.inkatlas`, a UV rectangle on its texture; the atlas's second slot is a 1080p copy (`*_1080p.xbm`). An item's own `icon` flat is the generic `UIIcon.ItemIcon` |
| Meshes | `itemMaterials` per body: V's own garments (`l1_012_pwa_pants__jeans_tight.mesh`, `..._pma_...`) |
| Check clips | `ui_check_jacket`, `ui_check_pants`, `ui_check_boots` in both bodies' ui `.anims` |

| Part | As built |
|---|---|
| The wardrobe | Read once a game version into EDGEfab's folder (`character\wardrobe.json`, about 9 s the first time, 5 ms after); icons cut as they are needed into `character\icons\` (130 to 250 ms each, the atlas's texture read once a session) |
| Kept | `character.json` `clothes`: slot to item record, one outfit for both bodies (an item is the same record on either, its meshes per body) |
| The tab | Wardrobe: the slots with what each wears and its icon, Off; a slot's grid with icons, search and Show More; a slot's check clip on the doll when it is open beside |
| MCP | `fab_character_wardrobe` (slots, a slot's items, an item's meshes per body and its icon), `fab_character_set` `wear`, `take_off` |

**Left for CDc:** the doll wearing the clothes (decision 4); **Equipment-EX's slots as a switch**, read from an installed copy of the mod (its slots exist only with it installed, made by its scripts; reading an installed copy waits for the game folder's repair); hiding a garment under another for the NPC (the `chunkMask`s an NPV maker sets).

### CDd, as built so far

Built 2026-12-21 on the branch `character`, its first part (the main session's go for CDd's parts that don't hang on decision 5); its test is [CDd: Into the game as an NPC](testing.html#cdd-into-the-game-as-an-npc). Read from the game the same day:

| What | Read |
|---|---|
| A plain NPC | `base\characters\entities\citizen\citizen__default_wa.ent` (and `_ma`): an `NPCPuppet` of 108 components, **none visual**; its appearances name `.app` looks. Its `.app` look holds every visible part: the face rig, head, eyes, teeth, brows, makeup, body, nails, garments, hair with its shadow, an accessory on a head slot, a proxy |
| V's parts in the creator | The creator's options name the `.app` looks V wears: the face rig (`h0_000__basehead_face_rig_ep1.app`: face rig, jaw slot, light blocking, face animations), the head by skin tone (`h0_000__basehead.app`, morph target components), hair per hairstyle, eyes, brows, lashes, teeth, makeup, cyberware, piercings, the body (`t0_000_base__full.app`), arms, nails, feet. **Hidden options follow a shown one by `link`**: `skin_color` (no `.app` of its own) drives the head's, body's, arms', feet's and neck's looks to the same index |
| Left out | First person, photo mode, proxies, censored variants, a quest's bruises, the censor's underpants; **V's arm cyberware** (holstered launcher, mantis blades, gorilla arms, monowire and their gangs' previews: all active in the file, switched by the arm's state in the game); hidden body scars (always active, quest-set, unverified); lifted feet, and bare feet under shoes |
| Records | No game Character record uses `citizen__default_wa.ent`; four quest characters use `_ma.ent` (mq062). The record's `$base` is a friendly civilian: `Character.q000_traveller_female`, `Character.mq021_doctor` (unverified which behaves best) |

| Part | As built |
|---|---|
| The look | The parts' looks made whole (their parents' components, outside handles copied in), each component once by name, handles numbered apart, the sources' dependencies merged; written on the plain citizen's `.app` as one look by the character's name, visual tags its gender, no proxy. REDbridge cooks its `compiledData` on write (read back: 32 components for a woman in pants and shoes) |
| The `.ent` | The plain citizen's, its appearances this one look, its default this look |
| The record | `Character.<mod>_<name>` by `$base`, `entityTemplatePath`, `appearanceName`, `displayName` through an onscreens file and an `.xl` of its own (as EDGEhack's texts and the car looks') |
| Files | `<mod>\characters\<name>\` (`.app`, `.ent`, `.onscreens.json`), `source\resources\<mod>_<name>.character.archive.xl`, `source\resources\r6\tweaks\<mod>\<name>.yaml`, `source\raw\<mod>\characters\<name>\<name>.edgefab.json`; adding again writes them over |
| The Library | `<name>.character.asset` (`asset.json`, `character.json`), updated in place by its id; the kind asked of EDGEbuilder's shared rules as [EDGEbuilder #18](https://github.com/Edgemodders/EDGEbuilder/issues/18) |
| MCP | `fab_character_add` (`project`, `library`) |

**The face bake, built the same day** (the owner's decision 5; core `faceBake.ts`). Read from the game for it:

| What | Read |
|---|---|
| The shapes | The creator's eyes, nose, mouth, jaw and ears each choose one morph name (label 01 the base, then `h011`, `h021`, ... for the eyes, the region digit last: 1 eyes, 2 nose, 3 mouth, 4 jaw, 5 ears). REDbridge exports a `.morphtarget` as a GLB whose 105 targets are named `h011_eyes` ... `h215_ear`, with POSITION, NORMAL and TANGENT offsets; each `.morphtarget` names its base mesh |
| The joints | Each face's joints sit elsewhere: one skeleton rig per face in V's head folders, **22 for the woman, 21 for the man** (`player_female_average\h0_0NN_pwa_...\..._skeleton.rig`, `player_man_average\h0_0NN_pma_...`), with a facial setup beside each. A rig is 344 bones with local `boneTransforms`; faces 000 and 011 differ in 128 eye, 72 mouth, 54 jaw, 11 nose and 21 other bones. Each morph target entry also carries its own `boneRigMatrices` |
| The bind pose | REDbridge's export of the face has inverse bind matrices C · inverse(rig model space) · C⁻¹, C = (x, z, −y): checked on rig 000 to 1e-7. WolvenKit's import takes a mesh's bone matrices from the GLB's (read back: the baked head's eyelid moved, its Head joint as before) |

| Part | As built |
|---|---|
| The rig | As the RED modding wiki's NPV guide builds it ("fixing eye clipping in NPVs by replacing facial rigs"): the eyes choice's rig, then the `_jaw_`, `_ear_`, `_nose_` and `_mug_` (mouth) bones from those choices' rigs, then `_eye_` again, by name; the choice's index the folder's number. Written as `<folder>\face\<name>_skeleton.rig`; `face_rig` points at it (its `facialSetup` left as V's, as the guide's script method does) |
| The meshes | Every morph target part of the look (head, eyes, brows, teeth, makeup, cyberware, earrings, the body for the chest, nails) exported, the chosen shapes applied, every target taken out, the joints that moved given the combined rig's bind pose; imported over its own base mesh (its materials and appearances kept) as `<folder>\face\<morph>.mesh`; its component a plain mesh (`entGarmentSkinnedMeshComponent`, as a game NPC's head is) with the same appearance and bindings |
| Seen | Rendered in Blender beside V's base face (eyes 05, nose 08, jaw 12): a clean face, the eyes narrower, the nose longer, the jaw changed; nothing torn |
| Time | About 16 s for a whole character (14 parts) |

**Unverified until the game:** the baked face moving and talking in the game, the eyes not clipping, the facial setup left as V's.

**Left for CDd:** in the game: spawning beside V and in the Shadow Box (after the hold); garments hidden under others; the Library item back onto a Desk; the Project view listing characters.

## Decisions for the owner

| # | Question | Proposed | Decided |
|---|---|---|---|
| 1 | The character creator was **out of scope** (2026-11-26). In now, for designing NPCs? | **Yes**, for NPCs; V's own look stays the game's | Yes (plan.md, 2026-12-21) |
| 2 | One Character tab that FW's doll and slots and FN's output become stages of? | **Yes** (CDa to CDd above) | Yes (plan.md, 2026-12-21) |
| 3 | Where in the order? Today: F0, F1, F3, FM, FVa, FW, FS, ... | **In FW's place** (CDa to CDc), with CDd straight after, ahead of FS | Yes (plan.md, 2026-12-21) |
| 4 | Where the 3D lives | **A**: ask REDcode for a character stage in its 3D view | **A**, the owner, 2026-12-21: asked as [REDcode #60](https://github.com/Edgemodders/REDcode/issues/60); C (REDcode's animation view) stays the stopgap until it ships |
| 5 | The NPC's face | **EDGEfab bakes it** into plain meshes and sets the matching facial rig, as the wiki's NPV guides do by hand ([above](#what-this-means-for-edgefab)) | **Yes**, the owner, 2026-12-21: built (above) |
| 6 | Put on V and From V (the design on V in the running game, and V's look into a design) | **Later**, after CDd, through REDnode | Later |

## Requests this needs

| Tool | Request | For |
|---|---|---|
| REDcode | **Filed as [REDcode #60](https://github.com/Edgemodders/REDcode/issues/60)** (2026-12-21, decision 4 A): a character stage in the 3D view: skinned parts added, removed and swapped on one rig while a clip plays, shape key weights, camera presets, from `REDcodeApi` (`openStage`, checked with `typeof`) | CDa to CDc |
| EDGEbuilder | **Filed as [EDGEbuilder #18](https://github.com/Edgemodders/EDGEbuilder/issues/18)** (2026-12-21): the Library's kind `character` (draft 8) | CDd |
| REDbridge | Not needed so far: the parts are read as JSON, the icons cut from the atlas's texture by EDGEfab | (was CDa, CDc) |
| REDnode | The Shadow Box showing a whole character entity (an NPC look, or the doll), playing a clip | CDa, CDd |
| REDnode | V's look read and set through the game's character customization system (`GetUnitedOptions`, `ApplyChangeToOption`, `FinalizeState`) | Put on V, From V (later) |

## Sources

Read from the game (2.5) through REDbridge, 2026-12-21: the four `.inkcharcustomization` files, `ui_preset_female_corpo.charcustpreset`, `h0_000__basehead.app`, `h0_000_pma__morphs.morphtarget` (exported), `player_wa_tpp.ent`, `river_photomode.ent` and its `.app`, `player_paperdoll.animgraph`, `ui_female.anims`, TweakDB's `AttachmentSlots` and `Clothing` records and `UIIcon` records. Mods and the wiki, read 2026-12-21: [NPV, V as a custom NPC](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/npcs/npv-v-as-custom-npc) and its older guides (preparing the head in Blender, creating the NPC, adding an appearance; read from the wiki's source, [Cyberpunk-Modding-Docs](https://github.com/CDPR-Modding-Documentation/Cyberpunk-Modding-Docs)); [fixing eye clipping in NPVs by replacing facial rigs](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/npcs/fixing-eye-clipping-in-npvs-by-replacing-facial-rigs); [garment support](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/3d-modelling/garment-support-how-does-it-work); [rigs cheat sheet](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/references-lists-and-overviews/cheat-sheet-rigs-and-animations); [AMM custom appearances](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/npcs/amm-custom-npcs/amm-custom-npc-appearances); [Equipment-EX](https://github.com/psiberx/cp2077-equipment-ex) (README and its `RegisterOutfitSlots.reds`, `OutfitSystem.reds`) and [on Nexus](https://www.nexusmods.com/cyberpunk2077/mods/6945); [Appearance Creator Mod](https://www.nexusmods.com/cyberpunk2077/mods/10795) (its page could not be read); the creator's script calls in [MOD_Development_Reference](https://github.com/In-Question/MOD_Development_Reference) and [CP77-Character-Preset-Loader](https://github.com/Nats-ji/CP77-Character-Preset-Loader); Instant Wardrobe from Nexus's listings. EDGE: REDcode's [API](https://edgemodders.github.io/REDcode/api.html) and designs ([bodies](https://edgemodders.github.io/REDcode/design/bodies.html), [item search](https://edgemodders.github.io/REDcode/design/item-search.html)), EDGEanim's design, EDGEfab's [plan](plan.html) and [Shadow Box](shadow-box.html).
