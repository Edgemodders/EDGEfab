# EDGE<span class="y">fab</span> docs

EDGEfab is the EDGE fabricator for Cyberpunk 2077, a VS Code extension with an MCP server. It is not a mesh editor: its goal is the **game asset**, whole. Props, clothing, characters and NPCs, with everything that goes with them: materials, rigs, animations, voice, records. Right-click an asset, **Open in EDGEfab**, and change any part of it by prompts, while EDGEfab orchestrates the other EDGE tools, Blender, Unreal Engine and AI services: "make the jacket green and the sleeves red", "make an old worn trenchcoat", "animate the pinwheel", "give this NPC a deeper voice".

| Document | What it covers |
|---|---|
| [Build plan](plan.html) | The owner's vision (2026-10-25 and 26), what it changes in the design, Blender and Unreal assets alike, animation as a key focus, the decisions for F0, the phases F0 to F9, what other repos are asked for. Proposed |
| [Design](design.html) | The mission, what EDGEfab owns and what the other EDGE tools do, what a game asset is made of, clothing fitted to the body, Blender and Blender MCP, its shape, the MCP server, open questions. Draft 0.1, a brief, extended 2026-10-19 |
| [Library assets](library.html) | Assets in the EDGE Library, shared across tools and projects: found in REDcode, made and changed in EDGEfab, pulled into any project. In F1 (decided 2026-10-31); EDGEfab's part built 2026-11-13 |
| [Tools working together](tools-together.html) | How EDGE tools share code (packages), move between tabs (extension APIs), talk to assistants (MCP) and share REDbridge. For every tool's builders. A proposal (2026-11-04); its home is asked of EDGEweb ([#6](https://github.com/Edgemodders/EDGEweb/issues/6)) |
| [Props, the parallel proposal](props.html) | A first version of props written with the owner in a parallel session (2026-10-27 to 30): takes, parts and a material planner, changes in Blender, edits merged back. Kept for reference; the build plan places each part (reviewed 2026-11-04) |
| [UE5 assets](ue-assets.html) | Research: Unreal Engine 5 props and characters, with materials, rigs and animations, into the game; driving Unreal headless and through its MCP server; feasibility, effort, tradeoffs |
| [Tests](testing.html) | Every test with its steps and results. None yet |
| [Changelog](changelog.html) | Changes a modder would notice. Nothing yet |
| [Dev setup](dev-setup.html) | What a PC needs to work on EDGEfab |
| [EDGEmat docs](https://edgemodders.github.io/EDGEmat/) | Materials and looks, which EDGEfab builds on |
| [REDcode docs](https://edgemodders.github.io/REDcode/) | The editor extensions and the bridge EDGEfab builds on |

## Roadmap status

As of 2026-12-07. The first build (F1) is released (0.1.0 on 2026-11-18, 0.2.0 on 2026-11-22, 0.2.1 on 2026-11-25); the other phases are proposals ([build plan](plan.html)). EDGEfab covers **props, clothing and wearables, buildings, bodies and NPC looks** (the owner, 2026-11-22, 2026-11-26 and 2026-12-07); animation editing is REDcode's (2026-11-24). The order, agreed with the owner 2026-11-26, 29 and 2026-12-07: F0, F1, F3, FM, FW, FS, F4a, F4b, F2, FN, FB, F7a, FA, F8, F9. 1.0 is props, clothing and NPC looks (F1, F3, FM, F4a, F4b, F2, FN).

| Phase | Status |
|---|---|
| F0 Decisions | Done: Tripo and the GLB import over a game prop checked (2026-10-31 and 11-01); both collisions solid in the game (2026-11-09) |
| F1 Props: a textured GLB, imported or from Tripo, added to the project and placed with EDGEbuilder | Started 2026-11-01: the extension and MCP server, Tripo, the prepare step (smoke tested), Open in 3D, glow kept. **Add to Project** built 2026-11-04 (passed without the game; its in-game check is built). Make the Painted Lights Glow and Glow Strength built 2026-11-05. In the game 2026-11-09: both collisions solid, the facing right. Generate from Words (picture first, in parts) and Set Size built 2026-11-10; keys in VS Code's secret storage 2026-11-11; **the Library** (Add to Library, the Library view, Add to Project from it, Refresh) and Make a Prop in the Explorer built 2026-11-13. Rename built the same day. The owner's VS Code pass and **F1's phase test in the game with EDGEbuilder passed** 2026-11-14 and 15; the normal maps' green flipped by default, confirmed in the game. **Released** as 0.1.0 (2026-11-18) and 0.2.0 (keys in REDcode's Keys, 2026-11-22) |
| F3 Blender sources (FBX, `.blend`) | **Started 2026-11-26**, in four stages ([plan](plan.html#f3-blender-sources-in-stages-started-2026-11-26)). **F3a Blender files onto the Desk** built: Import a Model, Make a Prop and `fab_make` take `.blend`, FBX and OBJ through Blender in the background; its offline check passed (47 checks), steps 1 to 4 of its VS Code steps ran by script, step 5 waits for the owner. **F3b Fix Mesh** built 2026-11-28: Fix Mesh and Undo Fix Mesh on the Desk and `fab_fix`; its offline check passed (35 checks), VS Code steps 1 to 4 ran by script, step 5 waits for the owner. **F3c Edit in Blender** built 2026-11-29: a Desk prop opened in Blender by hand, each save back on the Desk, Undo Blender Edits, `fab_edit`; its offline check passed (53 checks, and Blender's window by timer), VS Code steps 1 to 5 ran by script, step 6 waits for the owner. **F3d Assistants in Blender** built 2026-11-30: an assistant changes a Desk prop in that Blender through a Blender MCP server (Blender Lab's recommended), `fab_edit` `last` says what EDGEfab took, with checks after each save (a part that doesn't touch the rest, many more triangles, a big change of size); its offline check passed (24 checks, a stand-in assistant in Blender's window), the hand test with a real assistant waits for the owner. Next: FM |
| FM Looks, weathering, live in the game (a part of a game mesh or a Desk prop given a game material, weathering layers and decals as a new look, seen on a copy in the running game) | **Started 2026-12-06** (the owner's go), in five stages ([plan](plan.html#fm-in-stages-started-2026-12-06)): FMa weathering on a part, FMb decals, FMc weathering in the Library, FMd a game prop in EDGEfab, FMe the game as the viewport. Three of its four checks ran offline the same day: a prop's decals are submeshes of its own mesh, EDGEfab's own mask goes into an `.mlmask` and back, REDcode's 3D view draws layered materials through EDGEmat ([Tests](testing.html#fm-checks)). The layered material is asked of EDGEmat (#22). **FMa's EDGEfab side built 2026-12-06:** Weather a Part on the Desk and `fab_weather` (rust, grime, dust, worn edges placed from the part's shape, masks in the game's form, a preview look in 3D); its offline check passed (34 checks), its VS Code steps wait; the game waits for EDGEmat #22. Added by the owner 2026-11-29, right after F3 |
| FW Wearables (V's doll, female or male, in a 3D view playing the inventory idle, dressed with game clothes in the base slots or Equipment-EX's; accessories and gadgets with no bones placed on it; then into the game) | Not started. Added by the owner 2026-12-07, right after FM and before buildings ([plan](plan.html#wearables-the-owner-2026-12-07)); the doll starts as the game's two base bodies. F4a and F4b clothing then work in it |
| FS Buildings (a building's shell from words, put together from the game's own kits, with game looks and FM's weathering, placed with EDGEbuilder) | Not started. Added by the owner 2026-12-07, right after FM ([plan](plan.html#buildings-the-owner-2026-12-07)). Read the same day: the game builds on a grid from per-style kits (`wat_kab_building_f_floor_w600`, storeys 400 cm) |
| F2 Workspace and prompts | Not started |
| F4a Reshape a game garment (from EDGEmat's Reshape, EDGEfab #3) | Not started. Proposed right after F3 |
| F4b New clothing, fitted to both bodies | Not started. Proposed right after F4a |
| FN NPC looks (an NPC assembled, its parts swapped, a new look that spawns) | Not started. Proposed 2026-11-26 right after F2 |
| FB Bodies (a body for V or an NPC, with its own refitter for clothing) | Not started. Proposed 2026-11-26; after FN (the owner, the same day). After 1.0, which is props, clothing and NPC looks |
| F5a Characters, seen | Left EDGEfab 2026-11-22 (props and clothing only) |
| F5b Characters, heard and read | Left EDGEfab 2026-11-22 (props and clothing only) |
| FA The agent (moved out of F2, 2026-11-04) | Not started |
| F6 Characters, edited | Left EDGEfab 2026-11-22 (props and clothing only) |
| F7a Animated props (a skeleton made in EDGEfab, the entity that plays its clip; the clip made in REDcode's Animation Editor or Blender) | Not started. Kept by the owner 2026-11-26, after FB |
| F7b-1 Small animation edits (a key focus) | Left EDGEfab 2026-11-22 (props and clothing only) |
| F7b-2 Character animation (a key focus) | Left EDGEfab 2026-11-22 (props and clothing only) |
| F8 Unreal assets | Not started |
| F9 Ship | Not started |

Source code and issues: [github.com/Edgemodders/EDGEfab](https://github.com/Edgemodders/EDGEfab)
