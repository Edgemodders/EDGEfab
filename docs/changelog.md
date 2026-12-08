---
title: Changelog
---

# Changelog

Every change a modder would notice, newest first. Kept as REDnode's and EDGEmat's are: each such change adds a line under **Unreleased**, in its group (**New**, **Changed**, **Fixed**, **Other**), in the same commit as the change. Before a release, **Unreleased** becomes `## <version> (<date>)` and a new empty **Unreleased** starts above it. Release notes are taken from that section.

With the rename, write the section's **Nexus summary** under its heading: an HTML comment that starts `<!-- nexus` and ends `-->`, with one short plain line per change a modder would notice, each starting `New:`, `Changed:`, `Fixed:`, `Removed:`, `Other:` or `Needs:`, at most 120 characters and 12 lines, no markdown. Nexus shows each line as one entry in a small text field and cannot edit a changelog once posted, so write them for a modder skimming. The comment hides it on GitHub and this site; the release posts it with a "Full changelog" link and stops if it is missing or too long. `npm run release:notes -- --nexus` prints it, or says what is wrong with it.

## Unreleased

**New**

- **Props from Blender, FBX and OBJ files.** Import a Model (it was Import a GLB), Make a Prop in the Explorer and in the Library, and the MCP server's `fab_make` now take `.blend`, `.fbx` and `.obj` files as well as GLB. EDGEfab opens the file in Blender in the background and exports its visible meshes as one model, with modifiers applied and object names kept as part names. From there it is the same path into the game as a GLB. Blender runs with its factory settings, so a `.blend` file's own scripts never run. You're told what was left out (armatures, animation, shape keys, cameras, lights, hidden objects), which materials are made from nodes with no picture (the game gets their plain color), and which texture files are missing.
- **Fix Mesh** on a Desk prop, and the MCP server's `fab_fix`. Blender cleans up the prop's shape in the background, then EDGEfab prepares it again with the same size, facing, parts and glow. It merges doubled vertices, turns faces that point the wrong way back, fills small holes, drops tiny loose bits, and presses near-flat ripples flat (Tripo's flat panels). The rest of the model keeps its own normals, so it looks as before. It always starts from the model the prop was made from, so fixing again doesn't stack. **Undo Fix Mesh** puts the mesh back as it was. A prop already in a project needs Add to Project again. Needs Blender.
- **Edit in Blender** on a Desk prop, and the MCP server's `fab_edit`. Blender opens the prop as the game gets it: one object per part, named by the part, with its materials and textures, at its real size, its front on Blender's Front view. Change it there and save (Ctrl+S): each save comes back to the Desk, made ready for the game again (levels of detail, back faces, facing), with its painted glow kept. A new object with its own material becomes a new part. A part you leave unnamed (Blender's `Cube` with `Material`) is named by where it sits. Your Blender file is kept with the prop, so the next Edit in Blender opens it as you left it, modifiers and all. A prop already in a project needs Add to Project again, which keeps the materials of the parts that didn't change. **Undo Blender Edits** puts the prop back as it was before your first save. For assistants, `fab_edit` also gives the model to start from and takes a model file back, so an assistant driving Blender can hand its work over. Needs Blender.
- **Assistants in Blender.** An assistant such as Claude Code, with a Blender MCP server (Blender Lab's, the one behind Claude's Blender connector, is the one we recommend), can change a Desk prop in the Blender window Edit in Blender opens: "add a handle on each side". Its saves come back to the Desk as yours do. The MCP server's `fab_edit` tells it how, and its new `last` action says what EDGEfab took from the last save, or why it refused it. You install the Blender MCP server yourself; EDGEfab doesn't bundle one.
- **Checks after each save from Blender.** EDGEfab looks for the usual slips and says so, keeping the save all the same: a part that doesn't touch the rest (a handle left floating beside the prop), over three times the triangles (a subdivision left on), or a much bigger or smaller prop (metres and centimetres mixed up). They show in VS Code's message and in `fab_edit`.
- **Weather a Part** on a Desk prop, and the MCP server's `fab_weather`: rust, grime, dust and worn edges as a new look of the prop, the original kept. Pick a part and the kinds (Rusty edges, Rust streaks, Rust all over, Grime in the corners, Dust on top, Worn edges) and how much. EDGEfab works out where each goes from the part's shape (worn edges and corners, grime where surfaces meet and in hollows, dust on faces looking up and not under things, streaks running down from edges) and makes a mask for each, in the form the game's layered materials read. You also pick what the part is under the weathering (painted metal, fine paint, car paint, bare steel, brushed aluminium, tech plastic): in the weathered look its painted texture gives way to that game surface, and its original look keeps the paint. The look shows under the prop on the Desk; click it to see a preview in 3D, the part's colors tinted where each kind goes. **Remove Weathering** takes a look off. Free and offline. **Add to Project** then carries each look into the project as a new appearance of the prop, the part's own game material with the weathering layered over it, and gives it its own entity, `<name>_<look>.ent`, to place beside the clean prop. **Add to Library** carries the looks the same way, so a Library prop brings them into every project. Needs EDGEmat 0.4 or later; without it the look stays on the Desk, and Add to Project and Add to Library say so.
- **A Project view**, between Desk and Library, as other EDGE tools have: the props EDGEfab put in the open REDcode project, from the Desk and from the Library, each with its name there. Click one to open it in 3D; Open in EDGEmat, Reveal in REDcode, Reveal in File Explorer and Copy Entity Path (to paste where the prop is placed) on each, and Refresh Project from Library on those from the Library. With no project open, or none of EDGEfab's props in it, it says so, and where it looks.
- **The Blender Path setting** (`edgefab.blenderPath`). Empty, EDGEfab uses REDcode's Blender Path, then the newest Blender installed from blender.org, then Blender on Steam.

**Changed**

- **A model of a few named pieces keeps their names as parts.** A model with up to ten pieces and more than one material, from Blender or a GLB from anywhere, gets one part per material, named after its object (`body`, `lid`), else after its material, so each can take a game material in EDGEmat. Before, only Tripo's models came in named parts, and these came as `crate_00`, `crate_01` and so on. Made-up names such as `Cube.001` don't count: such a part is named by where it sits (`top`, `left`), and the others keep theirs. A part set apart from the rest is named by the side it is on, so a box on the floor beside a tall prop is `left` or `right`, not `base_2` next to the prop's own base. Pieces that share a material become one part.
- **Models from Blender, and GLBs from anywhere, are turned to face forward.** Their front (the side Blender's Front view shows, glTF's own front) used to land at the back of the game's object, so a placed prop showed its back. EDGEfab now turns them half round, and says so. A game mesh exported by WolvenKit or REDcode, also after an edit in Blender, already faces the game's way and is left as it is. Tripo's models are turned a quarter, as before.
- **A part too detailed for the game is named, in plain words.** A model with a part over the game's 65,535 vertices used to be refused with `submesh_00_LOD_1 has 99946 vertices after tangents`. Now it says which part is too detailed, by how much, and how to make it lighter (a lower subdivision level, or Blender's Decimate modifier). The Desk's note on a part simplified to fit names the part too ("Part front was simplified from 150,216 to 69,238 triangles..."), where it said "Part 1" and wrote its numbers without separators.

**Fixed**

- **A model without normals comes out smooth, and a dense one is no longer refused.** For a GLB that carries no normals, EDGEfab made flat ones: every triangle its own three corners, so curved surfaces looked faceted and a part over about 16,000 triangles was refused as too detailed, since its corners couldn't be joined or simplified. Now it makes them as Blender's Auto Smooth does: smooth, with edges sharper than 30° kept sharp (a box stays a box), and a dense part is simplified to fit like any other.


## 0.2.1 (2026-11-25)

<!-- nexus
Fixed: The MCP server uses the REDbridge EDGEchat names for Add to Project and the Library too, not only for keys
Needs: Nothing new. In VS Code nothing changes; this is for assistants connected through EDGEchat
-->

A fix for assistants connected through EDGEchat.

**Fixed**

- **The MCP server finds REDbridge where EDGEchat says it is**, for Add to Project and the Library too, not only for your keys: `EDGEFAB_REDBRIDGE` (a REDbridge.exe, or the folder it is in) now comes first for every REDbridge the server starts. Before, an assistant connected through EDGEchat on a PC without REDcode's `redcode.bridgePath` setting could read your keys but not add a prop to a project (EDGEchat #5).

## 0.2.0 (2026-11-22)

<!-- nexus
Changed: Your Tripo and OpenAI keys live in REDcode's Keys, shared by every EDGE tool; set each once
Changed: REDcode asks once whether EDGEfab may read a key; after Don't Allow, EDGEfab says how to change it
Changed: Keys EDGEfab kept itself move to REDcode's Keys the first time, and EDGEfab says so
Changed: The MCP server reads keys there too, so an assistant needs no key in its settings
Needs: REDcode 0.10.16 or later for the shared keys (with an older REDcode, keys stay in EDGEfab)
-->

Your keys move to REDcode's Keys, shared by every EDGE tool.

**Changed**

- **Your Tripo and OpenAI keys live in REDcode's Keys**, shared by every EDGE tool: set a key once in REDcode's Keys view and EDGEfab, EDGEmat and the rest use it. REDcode asks once whether EDGEfab may read each key; if you choose Don't Allow, EDGEfab says so and how to change it, and never opens a key box over it. The keys EDGEfab kept itself move there the first time, and EDGEfab says so. EDGEfab's MCP server reads them there too, so an assistant needs no key in its settings or your environment. Needs REDcode with its Keys view; with an older REDcode, EDGEfab keeps its keys as before. An environment variable (`TRIPO_API_KEY`, `OPENAI_API_KEY`) still wins.


## 0.1.0 (2026-11-18)

<!-- nexus
New: The first EDGEfab, a preview: props for your mod, from your own 3D model or from your words
New: Import a GLB: sized, standing on its base, with levels of detail and game materials
New: Generate from Words: GPT Image draws it from four sides, Tripo makes it 3D (your own keys)
New: Pictures tab: change a picture by words, keep every take, then Generate 3D Model
New: Generated models come in named parts, each with its own material
New: Add to Project: mesh, materials and a solid entity to place with EDGEbuilder or spawn
New: Adding a prop again keeps unchanged materials and the parts you gave another material
New: The Library: keep props outside projects and add them to any mod
New: Make the Painted Lights Glow, with a strength for each part
New: Set Size, Rename and Open in 3D on the Desk
New: For AI assistants: an MCP server in the extension; one command connects Claude Code
Needs: REDcode for Add to Project and the 3D view. Windows only
-->

The first EDGEfab, a preview: props, from a model of your own or from your words, into your mod project.

**New**

- **The first EDGEfab** (F1 of the [build plan](https://edgemodders.github.io/EDGEfab/plan.html)): an **EDGEfab** icon in the activity bar with a **Desk** view: EDGEfab's own scratch workspace, kept between sessions, where what you make waits until it goes into a project or your Library. **Import a GLB...** takes a textured model of your own; **Generate from Words...** draws it first, then has Tripo make it 3D, with your own keys (below). EDGEfab gets it ready for the game: its real size, standing on its base, three levels of detail (full, half, a fifth), and its textures written out for its materials. A model too detailed for the game (over 65,535 vertices in a part, such as Tripo's 1.4 million triangles without a limit) is simplified to fit, and the Desk says so. **Add to Project** puts it into your REDcode project.
- **Generate from Words, picture first:** describe an object and OpenAI's GPT Image draws it from four sides in about 30 seconds, for a few cents of your own OpenAI credit (**Set OpenAI Key**). The picture opens in its own **Pictures** tab. There, change it by words ("make the cabinet red and the glow blue"): GPT Image changes what the words say and keeps the rest. Any picture in the tab's history can be changed again, and each one shows the words that made it and when. **Draw Picture** starts again from words alone. When one looks right, **Generate 3D Model**: Tripo makes the model from its four views, true to every side and far crisper than from words alone. The pictures wait on the Desk until you do; **Open the Pictures** brings the tab back. Without an OpenAI key, **Straight to 3D** makes it from the words alone. For assistants, `fab_picture` (with `from` to change a picture), then `fab_make` from `picture` (with `take` for any picture).
- **In parts:** a generated model comes in a few named parts (body, front, back, base, glass, details...), each with its own material, so EDGEmat can give one part a new look. EDGEfab groups Tripo's many pieces (79 for a vending machine) and packs each part's textures into one picture. Costs Tripo about 20 credits more; the **edgefab.generateInParts** setting turns it off. A model imported with many pieces is grouped the same way. A model of ten pieces or fewer has its parts named by place too.
- **Set Size:** Tripo gives no real size for models in parts, so EDGEfab asks how tall the object is before making it, and the Desk warns until it has a size. Right-click a prop, **Set Size...**, to change it any time. For assistants, `fab_size`.
- **Add to Project:** a prop on the Desk goes into your open REDcode project (or one you pick) as files the game uses: its mesh with its levels of detail, its own textures as game materials (made by EDGEmat's core, glow included), and an entity to place with EDGEbuilder or spawn, solid with a box its size. The **edgefab.collision** setting picks how it is solid (a physical mesh, a box collider, or none). The model and a note of where it came from and its license go in the project's `source\raw`. Adding it again replaces it. For assistants, `fab_add`.
- **Add to Project again keeps what didn't change:** a material made from the same pictures as last time keeps its files, so adding a prop again after only its size or shape changed takes seconds, not minutes. Only the materials whose pictures or glow changed are made again. A part you gave another material since (one of the game's, through EDGEmat) keeps it. The message says what was kept, and **Start Over...** makes every texture again and puts every part back on the model's own. For assistants and other tools: `fab_add`'s `textures` and `parts`, and `kept` and `swapped` in its answer (EDGEfab #6).
- **Open in EDGEmat**, on a prop on the Desk (its menu, and the palette icon on its line) and on Add to Project's message: the prop's mesh opens on EDGEmat's Desk with one row per part, where a part takes one of the game's surfaces or materials. A prop that isn't in the project yet is added first. The message's **Reveal in REDcode** shows the prop's mesh in REDcode's Project view.
- **The Library:** the EDGE Library is one folder every EDGE tool shares, outside any project, for props and other things you reuse across mods, in folders you name yourself. **Add to Library** on a prop on the Desk puts it there with its game files made, ready for any project: in a folder you pick, or in folders matching its game path if you like the Library to browse like the game's files. Its game files go under a folder of your own (asked once, such as your modder name), so it's the same in every mod. Add it again after changing it and the Library's copy is updated, one version up. The **Library** view shows your folders, the props in them, other tools' items, and models you keep to convert later. On a prop: **Add to Project** (a copy, no waiting), **Open in 3D**, and **Edit on the Desk** to change it. **Refresh Project from Library** finds the props a project took that are newer in the Library and copies them in. The Library is optional: without it the Desk and Add to Project work the same. For assistants, `fab_library`, `fab_library_add`, `fab_library_edit`, `fab_refresh`, and `fab_add` from `library`.
- **Rename** a prop on the Desk: its name, and its files' names to match, all the way in: its folder, its model, its textures and its materials, so a renamed prop goes into a project under one name. It stays the same prop for the Library. Its 3D view, if open, closes and opens again on the renamed files. For assistants, `fab_rename`.
- **Make a Prop** on a `.glb` in VS Code's Explorer, or on a model in the Library, puts it on the Desk, as Import a GLB does.
- **Make the Painted Lights Glow:** Tripo's lights are only painted on, so EDGEfab can make the bright, strongly colored painted areas really glow: right-click a prop on the Desk and choose how much counts as a light. They glow bright by default, since thin painted strips barely show at night otherwise. Look at it in 3D, and try again if it caught too much. It works offline and costs nothing. For assistants, `fab_glow`.
- **Glow Strength:** how strongly a prop glows is your choice, from a deep color for small lights through a soft glow and bright to white-hot, or a number, per part of the prop. **Stop the Glow** turns it off. After changing a prop that is already in a project, Add to Project again.
- **Tripo's models face forward:** Tripo makes models facing sideways; EDGEfab turns them a quarter so their front faces the way the game's props do, and says so on the Desk. It knows a Tripo model by its file, so a Tripo GLB you import is turned too; other models keep their facing.
- **Glow kept:** a model whose materials glow (glTF's emissive, from Blender or a store) keeps its glow colour, strength and map for its game material, shows it in the 3D view, and the Desk says it glows. Tripo's models don't glow: their lights are painted in.
- **Open in 3D:** click a prop on the Desk to see it turn in REDcode's 3D view, with its textures, its parts to show or hide, and a picker for its levels of detail. Also in its right-click menu, and on the message when a model is made. Needs REDcode; without it, EDGEfab offers to install it or opens Tripo's preview picture.
- Your Tripo and OpenAI keys are kept encrypted in VS Code's own secret storage, for EDGEfab only (**Set Tripo Key**, **Set OpenAI Key**, and Clear to remove them); `TRIPO_API_KEY` and `OPENAI_API_KEY` in your environment win. EDGEfab's MCP server takes its keys from its own environment only (EDGEchat's plugin settings set them). And EDGEfab asks once whether your Tripo plan is paid or free: on a free plan Tripo keeps the rights to the models, so EDGEfab marks them as not yours to release.
- **More detail:** generated models get Tripo's detailed texture (4096², labels, screws and vents crisp) by default, and **High detail** adds Tripo's detailed shape. Before Tripo is paid, EDGEfab says what it will cost and your balance: about 60 credits from a picture in parts, 80 with High detail.
- **Clean levels of detail:** the simpler levels a prop switches to with distance keep to its texture, without black shards across flat panels where a simplified triangle ran over the black between Tripo's texture charts, and shade closer to full detail. On Tripo's textures they save fewer triangles for it.
- **Bumps the right way round:** Add to Project writes normal maps the way the game reads them (green down, DirectX), where models come green up (glTF), so raised details don't shade as dents under light from above.
- **Not see-through:** a part open on one side and marked double-sided (thin panels, open shells, many store models) gets back faces, since the game draws one side.
- **For other EDGE tools:** EDGEfab's core goes to npm with each release as `@edgemodders/edgefab-core` (EDGEfab #5), so EDGEbuilder can import a model from inside the game: prepare a GLB and add it to the open project. Modders don't need it.
- **For assistants:** an MCP server inside the extension, with `fab_make` (a prop from a GLB, or from words through Tripo), `fab_desk` (what is on the Desk) and `fab_tripo`. **Connect an Assistant (MCP)...** registers it with Claude Code; agents in VS Code see it on their own.
