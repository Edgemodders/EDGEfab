# EDGEfab

The EDGE asset maker for Cyberpunk 2077. **A preview: it makes props, buildings, looks for the game's cars, and things V wears.** Clothing comes in later versions.

Turn a textured 3D model into a prop the game can use: one of your own (GLB, or a `.blend`, FBX or OBJ, opened in Blender), or one made from your words with your own OpenAI and Tripo keys.

- **Import a Model...**, or **Generate from Words...** in the EDGEfab view: OpenAI's GPT Image draws it from four sides and the picture opens in its **Pictures** tab. Change it by words as often as you like ("make the cabinet red and the glow blue"), going back to any earlier picture, then **Generate 3D Model**: Tripo makes it 3D, in named parts. **Make a Prop** on a model file in the Explorer does the same as Import. A `.blend`, FBX or OBJ needs Blender on the PC: EDGEfab runs it in the background and tells you what it left out.
- EDGEfab gets the model ready for the game: real size, standing on its base, three levels of detail, and its textures taken out for its materials. It waits on your **Desk** until you use it.
- **Fix Mesh** on a prop on the Desk tidies its shape with Blender in the background: doubled vertices merged, flipped faces turned back, small holes filled, loose bits dropped, rippled flat panels pressed flat. It looks as before otherwise, and **Undo Fix Mesh** puts it back.
- **Edit in Blender** opens a prop on the Desk in Blender, one object per part, at its real size. Each save there (Ctrl+S) comes back to the Desk ready for the game; **Undo Blender Edits** puts it back.
- **Match Materials** gives each part one of the game's own materials, matched to its painted texture, while you watch in 3D. Or pick one yourself (**Use a Game Material...**), and change it in EDGEmat.
- **Weather a Part** and **Put a Decal On** add rust, grime, dust, worn edges and the game's own decals as a new look beside the original.
- **Add Motion** makes a prop or a part of it spin, swing, bob or slide by itself in the game.
- **Fit on Body** places a prop on V's female and male body: a watch, glasses, a hat, a pouch. Add to Project then makes it an item V equips, in the game's own slots or Equipment-EX's.
- **Open a Game Prop...** and **Open a Game Car...** put one of the game's own on your Desk, to give it a look of your own. A car's look goes into your project as a car of its own.
- **Make a Building...** puts a building together from the city's own pieces by your words, in 22 styles, and **Place in the City...** stands it where you say.
- **View in Shadow Box** shows a prop or a car alone in the running game, under one lamp, with time stopped. Needs REDnode.
- **Add to Project** puts it in your REDcode project with collision and its materials, ready to place with EDGEbuilder or spawn.
- **Add to Library** keeps it in the EDGE Library, the folder every EDGE tool shares, ready for any project. **Refresh Project from Library** brings newer versions in.
- Your Tripo and OpenAI keys are kept encrypted in REDcode's Keys, shared by every EDGE tool (set one once, in REDcode's Keys view), and sent only to Tripo and OpenAI. REDcode asks once whether EDGEfab may read each. With an older REDcode, EDGEfab keeps them in VS Code's secret storage. EDGEfab asks once whether your Tripo plan is paid or free: on a free plan Tripo keeps the rights to the models.
- Assistants (Claude Code, agents in VS Code) get the same through EDGEfab's MCP server: **Connect an Assistant (MCP)...**.

Needs [REDcode](https://marketplace.visualstudio.com/items?itemName=edgemodders.redcode-cyberpunk) for projects, the 3D view and the game's files. In the game, buildings, cars and worn items need ArchiveXL; cars and worn items need TweakXL and redscript too.

The guide: [edgemodders.ai/wiki/edgefab](https://edgemodders.ai/wiki/edgefab/).

Docs: [edgemodders.github.io/EDGEfab](https://edgemodders.github.io/EDGEfab/). Part of the [EDGE tools](https://github.com/Edgemodders). MIT license.
