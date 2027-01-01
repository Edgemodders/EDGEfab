// The Project view (docs/testing.md, "The Project view"): the props EDGEfab put in a project, read from their records,
// on a scratch project made here. Offline: no REDcode, no REDbridge, no VS Code. Also the view's place and menus in
// package.json, against the EDGE tools' convention (after Desk, before Library; the rows' commands).
// Usage (after npm run build): node scripts/project-view-check.mjs
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const here = path.dirname(fileURLToPath(import.meta.url));

let failed = 0;
const check = (what, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed++;
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgefab-project-view-"));
const raw = path.join(dir, "source", "raw"), archive = path.join(dir, "source", "archive");
const project = { dir, raw, archive };
const write = (rel, data) => {
  const f = path.join(dir, ...rel.split("/"));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data, null, 2));
  return f;
};

check("an empty project has no props", core.projectProps(project).length === 0);

// A prop from the Desk, with its model; one from the Library (noted in library.json), without one; a broken record;
// a record with no mesh; and another tool's note.
write("source/raw/mymod/props/vending/vending.edgefab.json", { name: "vending", asset: { name: "Neon Vending" }, mesh: "mymod\\props\\vending\\vending.mesh", entity: "mymod\\props\\vending\\vending.ent", collision: "physical", added: "2026-12-07T10:00:00Z" });
write("source/raw/mymod/props/vending/vending.glb", "glb");
write("source/raw/modder/props/crate/crate.edgefab.json", { name: "crate", asset: { name: "Crate" }, mesh: "modder\\props\\crate\\crate.mesh", entity: "modder\\props\\crate\\crate.ent" });
write("source/raw/mymod/props/broken/broken.edgefab.json", "{ not json");
write("source/raw/mymod/props/half/half.edgefab.json", { name: "half" });
write("source/library.json", {
  format: 1,
  items: [
    { id: "a1", kind: "prop", path: "Production/Props/crate.prop.asset", version: 3, added: "2026-12-07", by: "edgefab", files: ["source/raw/modder/props/crate/crate.edgefab.json", "source/archive/modder/props/crate/crate.ent"] },
    { id: "b2", kind: "mix", path: "Sounds/x.sound.asset", version: 1, added: "2026-12-07", by: "edgewave", files: ["source/raw/mymod/props/vending/vending.edgefab.json"] },
  ],
});

const props = core.projectProps(project);
check("two props, a broken record and one without a mesh left out", props.length === 2, props.map((p) => p.name).join(", "));
check("sorted by their names in the project, each with its Desk name", props.map((p) => `${p.name}/${p.title}`).join(",") === "crate/Crate,vending/Neon Vending");
const crate = props.find((p) => p.name === "crate"), vending = props.find((p) => p.name === "vending");
check("the Library's prop is marked, with its path and version", crate?.library?.path === "Production/Props/crate.prop.asset" && crate.library.version === 3);
check("another tool's note doesn't mark a prop", !vending?.library);
check("the model beside a record, for Open in 3D", vending?.glb === path.join(raw, "mymod", "props", "vending", "vending.glb") && !crate?.glb);
check("the entity and mesh on disk, for Reveal and Open in EDGEmat", vending?.entityFile === path.join(archive, "mymod", "props", "vending", "vending.ent") && vending.meshFile === path.join(archive, "mymod", "props", "vending", "vending.mesh"));
check("its game paths, for Copy Entity Path", vending?.entity === "mymod\\props\\vending\\vending.ent" && vending.collision === "physical");
check("where it looks, in plain words", /edgefab\.json/.test(core.ProjectPropsWhere) && /source\\raw/.test(core.ProjectPropsWhere) && /source\\archive/.test(core.ProjectPropsWhere));

// The project's other meshes (the owner, 2026-12-15: a crate added in REDcode didn't show), and its car looks.
const named = { ...project, name: "mymod" };
write("source/archive/ep1/vehicles/common/meshes/cargo_crate_a.mesh", "mesh");
write("source/archive/base/environment/Barrel.MESH", "mesh");
write("source/archive/base/environment/barrel.xbm", "texture");
write("source/archive/mymod/props/vending/vending.mesh", "mesh");
write("source/archive/mymod/vehicles/type66/night/body__patch.mesh", "mesh");
write("source/archive/mymod/vehicles/type66/night/flag.mesh", "mesh");
write("source/raw/mymod/vehicles/type66/night.edgefab.json", {
  kind: "car-look", format: 1, car: "Type-66", title: "Night Rider", app: "mymod\\vehicles\\type66\\night\\night.app",
  patches: [{ patch: "mymod\\vehicles\\type66\\night\\body__patch.mesh", target: "base\\x.mesh" }], decals: ["mymod\\vehicles\\type66\\night\\flag.mesh"], files: [],
});
const meshes = core.projectMeshes(named, core.projectProps(named));
check("a game mesh added in REDcode shows, EDGEfab's own meshes don't twice", meshes.map((m) => m.mesh).join(",") === "base\\environment\\Barrel.MESH,ep1\\vehicles\\common\\meshes\\cargo_crate_a.mesh", meshes.map((m) => m.mesh).join(", "));
check("each with its file, for REDcode and the Desk", meshes.every((m) => fs.existsSync(m.file)));
const looks = core.projectCarLooks(named);
check("its car looks, once each", looks.length === 1 && looks[0].title === "Night Rider" && looks[0].appFile === path.join(archive, "mymod", "vehicles", "type66", "night", "night.app"), looks.map((l) => l.title).join(", "));

// Game Assets: the tree and its filter, on a few made-up paths.
const some = ["base\\a\\b\\c\\crate_01.mesh", "base\\a\\b\\c\\crate_02.mesh", "base\\a\\d\\drum.mesh", "ep1\\vehicles\\cargo_crate_a.mesh"];
const tree = new core.MeshTree(some);
const rootRows = tree.children();
check("Game Assets: folders with their counts, a run of single folders in one row", rootRows.map((r) => `${r.name}:${r.meshes}`).join(",") === "base\\a:3,ep1\\vehicles:1", rootRows.map((r) => `${r.name}:${r.meshes}`).join(", "));
check("a folder's own meshes, by name", tree.children("base\\a\\b\\c").map((r) => r.name).join(",") === "crate_01.mesh,crate_02.mesh");
check("the filter takes words in any order, and wildcards", core.filterMeshes(some, "crate cargo").meshes.join() === some[3] && core.filterMeshes(some, "*_0?.mesh").meshes.length === 2 && core.filterMeshes(some, " ") === undefined);

// The extension's contributions.
const pkg = JSON.parse(fs.readFileSync(path.join(here, "..", "package.json"), "utf8"));
const views = pkg.contributes.views.edgefab.map((v) => v.id);
check("Project sits after Desk and before Library", views.join(",") === "edgefab.desk,edgefab.project,edgefab.library,edgefab.gameAssets", views.join(", "));
const welcome = pkg.contributes.viewsWelcome.filter((w) => w.view === "edgefab.project");
check("two welcome texts: no project, and a project with none (saying where it looks)", welcome.length === 2 && welcome.some((w) => /No REDcode project is open/.test(w.contents)) && welcome.some((w) => /edgefab\.json/.test(w.contents) && /library\.json/.test(w.contents)));
const all = pkg.contributes.menus["view/item/context"];
const onMesh = all.filter((m) => /gamemesh/.test(m.when)).map((m) => `${m.command}@${m.group}`);
check("a game mesh's row: Add to Desk inline and first in the menu, View in REDcode, View in Shadow Box, Copy Game Path", onMesh.join(",") === "edgefab.addToDesk@inline@1,edgefab.addToDesk@0@0,edgefab.showMesh@0@1,edgefab.shadowBox@0@4,edgefab.copyMeshPath@1@1", onMesh.join(", "));
check("REDcode's Game Assets and Project views offer Open in EDGEfab on a mesh", ["redcode.assets", "redcode.project"].every((v) => all.some((m) => m.command === "edgefab.openInEdgefab" && m.when.includes(`view == ${v} `))));
const menus = all.filter((m) => /view == edgefab\.project/.test(m.when) && /projprop/.test(m.when));
const cmds = (group) => menus.filter((m) => (group === "inline" ? m.group.startsWith("inline") : !m.group.startsWith("inline"))).map((m) => m.command).sort().join(",");
check("rows carry Open in EDGEmat and Reveal inline", cmds("inline") === "edgefab.openInEdgemat,edgefab.reveal", cmds("inline"));
check("and Open in 3D, Reveal in REDcode, Copy Entity Path, Refresh from Library in the menu", cmds() === "edgefab.copyEntityPath,edgefab.copyItemCommand,edgefab.openInEdgemat,edgefab.refreshFromLibrary,edgefab.reveal,edgefab.revealInRedcode,edgefab.view", cmds());
const revealIcon = pkg.contributes.commands.find((c) => c.command === "edgefab.reveal")?.icon;
check("Reveal in File Explorer's icon is the open folder", revealIcon === "$(folder-opened)");
check("a Refresh button in the title", pkg.contributes.menus["view/title"].some((m) => m.command === "edgefab.project.refresh" && /edgefab\.project/.test(m.when)));

console.log(failed ? `${failed} failed` : "all passed");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
