<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEfab: the EDGE asset maker for Cyberpunk 2077. Make new clothes and objects, from a model to the game. Makes items and objects, engine REDbridge, MIT." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEfab/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: 0.2.1 preview">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <img src="docs/assets/brand/badges/makes.svg" alt="makes: items and objects">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

The EDGE asset maker for Cyberpunk 2077, a VS Code extension in the EDGE family. Bring a 3D model from Blender or an AI model service, and EDGEfab turns it into a new object or a piece of clothing that works in the game: materials and looks, the files the game needs, a name and an icon, and one click to try it in the running game. Or skip the UI: EDGEfab's MCP server lets REDagent or Claude do it when you say "make this model a jacket V can wear".

EDGEfab orchestrates the other EDGE tools: [EDGEmat](https://github.com/Edgemodders/EDGEmat) for materials and looks, [REDcode](https://github.com/Edgemodders/REDcode) for the project and the 3D viewer, [REDbridge](https://github.com/Edgemodders/REDbridge) for game files, [EDGEdeck](https://github.com/Edgemodders/EDGEdeck) and [REDnode](https://github.com/Edgemodders/REDnode) to try the result, and [EDGEbuilder](https://github.com/Edgemodders/EDGEbuilder) to place objects in the world.

EDGEfab is a fabricator, not a mesh editor: its goal is the whole game asset. Props, clothing and accessories, buildings, vehicles and weapons, with their materials, looks, rigs and records. EDGEfab makes things; [EDGEnpc](https://github.com/Edgemodders/EDGEnpc) makes persons. Right-click an asset and **Open in EDGEfab** to change any part of it by prompts, in one place: "make the jacket green and the sleeves red" (through EDGEmat), "make an old worn trenchcoat" (through a text-to-3D service such as Tripo), "animate the pinwheel" (through REDcode's Animation Editor or Blender). Assets come in from Blender and Unreal Engine alike (meshes, materials, rigs, animations). In time, EDGEfab also brings free and royalty-free Unreal Engine assets into the game.

**[Read the docs](https://edgemodders.github.io/EDGEfab/)** &middot; [Build plan](docs/plan.md) &middot; [Design](docs/design.md) &middot; [UE5 assets](docs/ue-assets.md) &middot; [Dev setup](docs/dev-setup.md)

> [!NOTE]
> **Status: 0.2.1 preview released on 2026-11-25** on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=edgemodders.edgefab) and [Open VSX](https://open-vsx.org/extension/edgemodders/edgefab), with its MCP server on npm (`@edgemodders/edgefab-mcp`), the core for other tools (`@edgemodders/edgefab-core`), and a page on [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/38605). It makes **props**: a textured GLB of your own, or an object from your words (a picture drawn by OpenAI's GPT Image, then a 3D model by Tripo, in named parts), made ready for the game (real size, three levels of detail, glow, back faces) and put into your REDcode project with **Add to Project** (mesh, materials, an entity that is solid), or kept in the EDGE Library. F1, the first build, passed its tests on 2026-11-14 and 15, in VS Code and in the game with two props placed with EDGEbuilder ([Tests](https://edgemodders.github.io/EDGEfab/testing.html)). **On main, not released:** F3 Blender sources started on 2026-11-26, with `.blend`, FBX and OBJ files onto the Desk through Blender in the background, Blender models and GLBs turned to face forward, **Fix Mesh** (F3b, 2026-11-28) to tidy a prop's shape with Blender, and **Edit in Blender** (F3c, 2026-11-29): a prop opened in Blender by hand, each save back on the Desk, both with Undo, and **assistants in Blender** (F3d, 2026-11-30): Claude or another assistant changes a prop in that Blender through a Blender MCP server, with EDGEfab's checks after each save (each stage passed, in the game too, by 2026-12-29; the phase's own test with EDGEbuilder is left). **FM** looks, started on 2026-12-06: **Weather a Part** (rust, grime, dust, worn edges from the part's own shape, as a new look beside the original), **Put a Decal On** (the game's own mesh decals on a part), **weathering recipes** (a part's weathering saved by name in the Library, five starters), **Open a Game Prop** (one of the game's own props on the Desk to weather, its own surfaces kept, into a project as a copy), all carried into a project or the Library as their own appearance and entity (weathering through EDGEmat 0.4's layered materials), and a **Project** view of the props in the open REDcode project (tests passed, in the game too, 2026-12-29). **FVa** vehicle appearances, started on 2026-12-11: **Open a Game Car** (a game car on the Desk by its name in the game, every look listed, one drawn whole in 3D with its paint, Switch Look) and, on 2026-12-13, **Change Look** (a look of your own beside the game's: its paint by words, stickers, stripes and decals on or off, parts on or off; on 2026-12-14, its paint weathered and the game's decals put on its parts), and **Add to Project** for a car look (a car of its own in the game through ArchiveXL patches and a TweakXL record, the game's files left as they are; seen in the game on 2026-12-15). The **Shadow Box**, started on 2026-12-16: a black room in the running game, time stopped and the world quiet, one lamp on an object any EDGE tool puts there, turned and zoomed with the mouse (tests passed). **Game materials** on a Desk prop's parts, started on 2026-12-18: Tripo's flat textures swapped part by part for the game's own surfaces and materials, by hand (**Use a Game Material...**) or by an assistant through `fab_material`, compared side by side in the Shadow Box; **Match Materials** does every part with one press, telling painted rust, dirt and drawings from the surface under them (tests nearly done: which looks better in the game is the owner's to say). **Add Motion**, on 2026-12-29: a prop or a part of it spins, swings, bobs or slides by itself in the game (tests passed). Buildings, clothing, wearables and animated props come in later phases: the [build plan](docs/plan.md).

## Repository layout

| Path | Contents |
|---|---|
| `extensions/edgefab/` | The VS Code extension; its core (`src/core`, no VS Code imports) is shared with the MCP server and the core package |
| `packages/edgefab-mcp/` | The MCP server, `@edgemodders/edgefab-mcp` |
| `packages/edgefab-core/` | The core for other EDGE tools, `@edgemodders/edgefab-core` |
| `docs/` | Documentation site: the plan, design, tests, changelog and dev setup |
| `nexus/` | The Nexus Mods page's description and upload settings |
| `tools/release/` | The release's checks, notes and Nexus zip |
| `tools/brand/` | Renders the banner, icon and badges; `activity.svg` is the activity bar icon |

## Legal

EDGEfab is MIT. Like REDcode, it talks to REDbridge (GPL-3.0, because it links WolvenKit) only as a separate process and never links it. This repository contains no game files and no data extracted from them. Single-player modding only. EDGEfab is not affiliated with CD Projekt RED.

## License

[MIT](LICENSE)
