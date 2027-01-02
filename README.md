<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEfab: the EDGE asset maker for Cyberpunk 2077. Make new clothes and objects, from a model to the game. Makes items and objects, engine REDbridge, MIT." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEfab/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: 0.2.2 preview">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <img src="docs/assets/brand/badges/makes.svg" alt="makes: items and objects">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

The EDGE asset maker for Cyberpunk 2077, a VS Code extension in the EDGE family. Bring a 3D model from Blender or an AI model service, and EDGEfab turns it into a new object or a piece of clothing that works in the game: materials and looks, the files the game needs, a name and an icon, and one click to try it in the running game. Or skip the UI: EDGEfab's MCP server lets REDagent or Claude do it when you say "make this model a jacket V can wear".

EDGEfab orchestrates the other EDGE tools: [EDGEmat](https://github.com/Edgemodders/EDGEmat) for materials and looks, [REDcode](https://github.com/Edgemodders/REDcode) for the project and the 3D viewer, [REDbridge](https://github.com/Edgemodders/REDbridge) for game files, [EDGEdeck](https://github.com/Edgemodders/EDGEdeck) and [REDnode](https://github.com/Edgemodders/REDnode) to try the result, and [EDGEbuilder](https://github.com/Edgemodders/EDGEbuilder) to place objects in the world.

EDGEfab is a fabricator, not a mesh editor: its goal is the whole game asset. Props, clothing and accessories, buildings, vehicles and weapons, with their materials, looks, rigs and records. EDGEfab makes things; [EDGEnpc](https://github.com/Edgemodders/EDGEnpc) makes persons. Right-click an asset and **Open in EDGEfab** to change any part of it by prompts, in one place: "make the jacket green and the sleeves red" (through EDGEmat), "make an old worn trenchcoat" (through a text-to-3D service such as Tripo), "animate the pinwheel" (through REDcode's Animation Editor or Blender). Assets come in from Blender and Unreal Engine alike (meshes, materials, rigs, animations). In time, EDGEfab also brings free and royalty-free Unreal Engine assets into the game.

**[Read the docs](https://edgemodders.github.io/EDGEfab/)** &middot; [Build plan](docs/plan.md) &middot; [Design](docs/design.md) &middot; [UE5 assets](docs/ue-assets.md) &middot; [Dev setup](docs/dev-setup.md)

> [!NOTE]
> **Status: 0.2.2 preview released on 2027-01-02** on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=edgemodders.edgefab) and [Open VSX](https://open-vsx.org/extension/edgemodders/edgefab), with its MCP server on npm (`@edgemodders/edgefab-mcp`), the core for other tools (`@edgemodders/edgefab-core`), and a page on [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/38605). It makes:
>
> - **Props**, from a model of your own (GLB, `.blend`, FBX, OBJ) or from your words (a picture drawn by OpenAI's GPT Image, then a 3D model by Tripo, in named parts), or one of the game's own opened to change. Fixed up and edited with Blender, in the game's own materials (**Match Materials**), weathered, with the game's decals, moving by themselves.
> - **Buildings** from words, put together from the city's own walls, windows and roofs in 22 styles, weathered and placed in the city.
> - **Looks for the game's cars**: paint, weathering and decals, added as a car of its own.
> - **Things V wears**: a watch, glasses, a hat or a pouch fitted on V's body, equipped in the game's slots or Equipment-EX's.
>
> The **Shadow Box** shows any of these props and cars alone in the running game, under one lamp. What you make goes into your REDcode project or the EDGE Library. Every step is there for an AI assistant too. Every part passed its tests, in VS Code and in the game ([Tests](https://edgemodders.github.io/EDGEfab/testing.html)). Clothing and animated props come in later phases: the [build plan](docs/plan.md).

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
