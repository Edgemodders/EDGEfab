# edgefab-mcp

EDGEfab for AI assistants over MCP (stdio): make Cyberpunk 2077 props from a 3D model or from words (through OpenAI and Tripo, with the modder's own keys), buildings, looks for the game's cars and things V wears, prepared for the game. It ships inside the EDGEfab extension, which registers it; this package is the same server on its own.

| Tool | Does |
|---|---|
| `fab_picture` | Draws an object from four sides with OpenAI's GPT Image, about 30 seconds and a few cents. With `prop` and `from` (a picture's number), it changes that picture by words ("make the cabinet red and the glow blue") and keeps the rest. Every picture is kept |
| `fab_make` | A prop from a `.glb`, `.gltf`, `.blend`, `.fbx` or `.obj` (`from: "file"`; the last three need Blender), from a picture made with `fab_picture` (`from: "picture"`, any of its pictures with `take`, about 60 credits), or from words through Tripo (`from: "tripo"`, about 50 credits): real size, standing on its base, three levels of detail, tangents, textures written out |
| `fab_size` | A Desk prop's height in metres |
| `fab_glow` | Makes a prop's painted lights glow, sets how strongly, or stops it |
| `fab_desk` | What is on the Desk: the props and pictures made so far, waiting to go into a project or the Library |
| `fab_rename` | Renames a prop on the Desk, its files too |
| `fab_fix` | Tidies a prop's shape with Blender in the background, or undoes it |
| `fab_edit` | Opens a prop in Blender, takes its saves back onto the Desk, says what the last save gave, or undoes the edits |
| `fab_material` | The game's own materials on a prop's parts: shows each part, finds surfaces by words or color, sets one, matches every part, sorts painted wear and drawings from the surface under them, keeps a spot as painted |
| `fab_weather`, `fab_decal` | Rust, grime, dust and worn edges, or one of the game's decals, on a part, as a new look. Recipes too |
| `fab_motion` | A prop or a part of it spins, swings, bobs or slides by itself |
| `fab_wear` | Places a prop on V's female and male body, and names the item it becomes |
| `fab_open` | Finds one of the game's own props by words and puts it on the Desk |
| `fab_vehicle`, `fab_vehicle_look` | A game car on the Desk, its looks, and a look of the modder's own: paint, weathering, decals, into a project |
| `fab_building` | The city's building kits, a building from words, its changes, and its place in the city |
| `fab_shadowbox` | Shows a prop or a car in the Shadow Box, in the running game; installs the Shadow Box |
| `fab_add` | Puts a prop into a WolvenKit project: mesh, materials, an entity with collision. Adding it again keeps the materials that didn't change and the parts given another material (`textures`, `parts` to start over) |
| `fab_library`, `fab_library_add`, `fab_library_edit`, `fab_refresh` | The EDGE Library: list it, add a prop, bring one back to the Desk to change, refresh a project's props from it |
| `fab_tripo` | Whether a Tripo key is set and where it comes from (never the key itself), the plan recorded (paid or free), the credit balance; `set_plan` records the plan |

The keys come from REDcode's Keys, the key store every EDGE tool shares (`%APPDATA%\Edgemodders\keys`): the server reads them at each call through its own REDbridge (0.18.0 or later, found as REDcode finds it), so set a key once in VS Code, in REDcode's Keys view, and the server has it. `TRIPO_API_KEY` for Tripo and `OPENAI_API_KEY` for pictures in the server's environment win over the store. No key goes in the assistant's settings. Made props go on EDGEfab's Desk, `%LOCALAPPDATA%\EDGEfab\desk`.

Docs: [edgemodders.github.io/EDGEfab](https://edgemodders.github.io/EDGEfab/). MIT license.
