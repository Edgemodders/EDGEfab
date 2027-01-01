// The Project view: what the open REDcode project holds for EDGEfab. The EDGE tools' Project view convention (EDGEmat,
// EDGEwave, EDGEdirector): after Desk, before Library; three states (no project; a project with nothing for EDGEfab,
// saying where it looked; rows); the rows carry the commands EDGEfab's other views have. In groups: the props EDGEfab
// put there (Add to Project, from the Desk or from the Library), its car looks, its buildings, and every other mesh, such as a game
// mesh added in REDcode (the owner, 2026-12-15: until then only EDGEfab's own showed).

import * as path from "node:path";
import * as vscode from "vscode";
import { projectBuildings, projectCarLooks, projectMeshes, projectProps, type PlacedBuilding, type ProjectCarLook, type ProjectMesh, type ProjectProp } from "./core";
import { OpenRows, ViewQuery } from "./viewQuery";

const RedcodeId = "edgemodders.redcode-cyberpunk";

export interface OpenProject {
  name: string;
  dir: string;
  archive: string;
  raw?: string;
}

interface RedcodeProjects {
  readonly apiVersion: 1;
  project?(): OpenProject | undefined;
  onDidChangeProject?: vscode.Event<OpenProject | undefined>;
}

interface Contents {
  props: ProjectProp[];
  cars: ProjectCarLook[];
  buildings: PlacedBuilding[];
  meshes: ProjectMesh[];
}

type Row = { kind: "projprop"; prop: ProjectProp } | { kind: "projcar"; look: ProjectCarLook } | { kind: "projbuilding"; building: PlacedBuilding; sceneFile: string } | { kind: "projmesh"; mesh: ProjectMesh };
type Group = "desk" | "library" | "cars" | "buildings" | "meshes";
export type ProjectNode = { kind: "projgroup"; group: Group; rows: Row[] } | Row | { kind: "projnote"; text: string; tip?: string };

const Groups: Record<Group, { label: string; icon: string; tooltip: string }> = {
  desk: { label: "Props", icon: "package", tooltip: "Props added from EDGEfab's Desk" },
  library: { label: "Props from the Library", icon: "library", tooltip: "Props added from the EDGE Library: Refresh from Library brings newer versions" },
  cars: { label: "Car looks", icon: "dashboard", tooltip: "Car looks added from EDGEfab's Desk (Change Look...)" },
  buildings: { label: "Buildings", icon: "home", tooltip: "Buildings stood in the city from EDGEfab's Desk (Place in the City...). Each is a scene that EDGEbuilder opens too." },
  meshes: { label: "Meshes", icon: "symbol-structure", tooltip: "The project's other meshes, such as ones added from the game in REDcode. Add to Desk opens one in EDGEfab." },
};

/** More rows than this and the group starts closed. */
const OpenUpTo = 30;

/** A Project view row's prop, for the commands the row carries. */
export const projectPropOf = (item: unknown): ProjectProp | undefined =>
  item && typeof item === "object" && (item as ProjectNode).kind === "projprop" ? (item as { prop: ProjectProp }).prop : undefined;

/** A Project view row's mesh, when it isn't one of EDGEfab's props. */
export const projectMeshOf = (item: unknown): ProjectMesh | undefined =>
  item && typeof item === "object" && (item as ProjectNode).kind === "projmesh" ? (item as { mesh: ProjectMesh }).mesh : undefined;

/** A Project view row's building. */
export const projectBuildingOf = (item: unknown): PlacedBuilding | undefined =>
  item && typeof item === "object" && (item as ProjectNode).kind === "projbuilding" ? (item as { building: PlacedBuilding }).building : undefined;

/** The file a Project view row stands for, to show it in a file tree. */
export function projectFileOf(item: unknown): string | undefined {
  if (!item || typeof item !== "object") return undefined;
  const n = item as ProjectNode;
  return n.kind === "projprop" ? n.prop.entityFile : n.kind === "projmesh" ? n.mesh.file : n.kind === "projcar" ? n.look.appFile : n.kind === "projbuilding" ? n.sceneFile : undefined;
}

export class ProjectView implements vscode.TreeDataProvider<ProjectNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  /** Filter by a row's name and game paths (the view holds only names, so no Search). */
  readonly query = new ViewQuery("project", "Project view", () => (this.open.queryChanged(), this.changed.fire()));
  /** A group's open state, kept across a filter. */
  readonly open = new OpenRows<ProjectNode>((r) => (r.kind === "projgroup" ? `group:${r.group}` : undefined), () => this.query.now);
  private project: OpenProject | undefined;
  private watchers: vscode.FileSystemWatcher[] = [];
  private timer: NodeJS.Timeout | undefined;
  private contents: Contents = { props: [], cars: [], buildings: [], meshes: [] };

  constructor(private readonly context: vscode.ExtensionContext) {
    context.subscriptions.push(this.changed, { dispose: () => this.unwatch() });
    void this.setState();
    void this.connect();
  }

  /** REDcode's project, once REDcode has started; without REDcode the view says to open a project. */
  private async connect(): Promise<void> {
    const ext = vscode.extensions.getExtension<RedcodeProjects>(RedcodeId);
    if (!ext) return;
    let api: RedcodeProjects | undefined;
    try {
      api = await ext.activate();
    } catch {
      return;
    }
    if (api?.apiVersion !== 1 || typeof api.project !== "function") return;
    this.follow(api.project());
    if (api.onDidChangeProject) this.context.subscriptions.push(api.onDidChangeProject((p) => this.follow(p)));
  }

  private follow(project: OpenProject | undefined): void {
    this.project = project;
    this.unwatch();
    if (project) {
      const later = () => {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.refresh(), 300);
      };
      // Records come and go with Add to Project and Delete; the Library's note with Add to Project from the Library.
      const records = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(project.dir, "source/{raw/**/*.edgefab.json,library.json}"));
      records.onDidCreate(later);
      records.onDidChange(later);
      records.onDidDelete(later);
      // A folder deleted or moved in or out is reported as the folder alone, not the record or mesh inside it,
      // so anything under source\raw and source\archive (or the folders themselves) appearing or going reads them again.
      const folders = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(project.dir, "source/{raw,raw/**,archive,archive/**}"), false, true, false);
      folders.onDidCreate(later);
      folders.onDidDelete(later);
      this.watchers = [records, folders];
    }
    this.refresh();
  }

  private unwatch(): void {
    for (const w of this.watchers) w.dispose();
    this.watchers = [];
  }

  /** The open project, for commands. */
  current(): OpenProject | undefined {
    return this.project;
  }

  refresh(): void {
    this.contents = this.read();
    void this.setState();
    this.changed.fire();
  }

  private read(): Contents {
    const p = this.project;
    if (!p) return { props: [], cars: [], buildings: [], meshes: [] };
    const folders = { dir: p.dir, name: p.name, archive: p.archive, raw: p.raw ?? path.join(p.dir, "source", "raw") };
    const or = <T>(read: () => T[]): T[] => {
      try {
        return read();
      } catch {
        return [];
      }
    };
    const props = or(() => projectProps(folders));
    return { props, cars: or(() => projectCarLooks(folders)), buildings: or(() => projectBuildings(folders)), meshes: or(() => projectMeshes(folders, props)) };
  }

  /** "none" (no project), "empty" (a project with nothing for EDGEfab) or "rows", for the welcome texts. */
  private async setState(): Promise<void> {
    const { props, cars, buildings, meshes } = this.contents;
    const state = !this.project ? "none" : props.length + cars.length + buildings.length + meshes.length ? "rows" : "empty";
    await vscode.commands.executeCommand("setContext", "edgefab.projectState", state);
  }

  getChildren(node?: ProjectNode): ProjectNode[] {
    if (node) return node.kind === "projgroup" ? node.rows : [];
    const { props, cars, buildings, meshes } = this.contents;
    const q = this.query;
    // Filter: a row's name and game paths; the groups stay, those left empty go.
    const passes = (r: Row) =>
      r.kind === "projprop" ? q.passes([r.prop.name, r.prop.title, r.prop.entity, r.prop.mesh])
      : r.kind === "projcar" ? q.passes([r.look.title, r.look.car, r.look.app])
      : r.kind === "projbuilding" ? q.passes([r.building.asset.name, r.building.name, r.building.sector ?? ""])
      : q.passes([r.mesh.mesh]);
    const groups: [Group, Row[]][] = [
      ["desk", props.filter((p) => !p.library).map((prop) => ({ kind: "projprop", prop }))],
      ["library", props.filter((p) => p.library).map((prop) => ({ kind: "projprop", prop }))],
      ["cars", cars.map((look) => ({ kind: "projcar", look }))],
      ["buildings", buildings.map((building) => ({ kind: "projbuilding", building, sceneFile: path.join(this.project!.dir, ...building.scene.split("/")) }))],
      ["meshes", meshes.map((mesh) => ({ kind: "projmesh", mesh }))],
    ];
    const total = groups.reduce((n, [, rows]) => n + rows.length, 0);
    const kept = groups.map(([g, rows]) => [g, rows.filter(passes)] as [Group, Row[]]);
    const shown = kept.reduce((n, [, rows]) => n + rows.length, 0);
    q.mark(shown, total);
    if (!shown && total && q.filter) return [{ kind: "projnote", text: q.emptyNote(total)!, tip: q.emptyTip(total) }];
    return kept.filter(([, rows]) => rows.length).map(([group, rows]) => ({ kind: "projgroup", group, rows }));
  }

  getTreeItem(node: ProjectNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "projnote") {
      const t = new vscode.TreeItem(node.text, C.None);
      t.iconPath = new vscode.ThemeIcon("info");
      t.tooltip = node.tip;
      return t;
    }
    if (node.kind === "projgroup") {
      const g = Groups[node.group];
      const t = new vscode.TreeItem(`${g.label} (${node.rows.length})`, this.open.state(node, node.rows.length <= OpenUpTo ? C.Expanded : C.Collapsed));
      t.iconPath = new vscode.ThemeIcon(g.icon);
      t.tooltip = g.tooltip;
      t.contextValue = "projgroup";
      return t;
    }
    if (node.kind === "projmesh") {
      const { mesh, file } = node.mesh;
      const t = new vscode.TreeItem(path.win32.basename(mesh), C.None);
      t.description = path.win32.dirname(mesh);
      t.iconPath = new vscode.ThemeIcon("symbol-structure");
      t.tooltip = `${mesh}\nClick to see it in REDcode; + puts it on EDGEfab's Desk.`;
      t.contextValue = "projmesh";
      t.resourceUri = vscode.Uri.file(file);
      t.command = { command: "edgefab.showMesh", title: "View in REDcode", arguments: [node] };
      return t;
    }
    if (node.kind === "projcar") {
      const { look } = node;
      const t = new vscode.TreeItem(look.title, C.None);
      t.description = look.car;
      t.iconPath = new vscode.ThemeIcon("dashboard");
      t.tooltip = new vscode.MarkdownString([`**${look.title}**`, `Appearance: \`${look.app}\``, look.record ? `Record: \`${look.record}\`` : ""].filter(Boolean).join("\n\n"));
      t.contextValue = "projcar";
      t.command = { command: "edgefab.revealInRedcode", title: "Reveal in REDcode", arguments: [node] };
      return t;
    }
    if (node.kind === "projbuilding") {
      const b = node.building;
      const t = new vscode.TreeItem(b.asset.name, C.None);
      t.description = b.at.map((v) => Math.round(v * 10) / 10).join(", ");
      t.iconPath = new vscode.ThemeIcon("home");
      t.tooltip = new vscode.MarkdownString(
        [
          `**${b.asset.name}**`,
          `Stands at ${b.at.join(", ")}, turned ${b.turn} degrees${b.base ? `, ${b.base} storey${b.base === 1 ? "" : "s"} of wall under the ground` : ""}`,
          `Scene: \`${b.scene}\``,
          b.sector ? `Baked: \`${b.sector}\`` : "Not baked: open its scene in EDGEbuilder",
          `Placed ${new Date(b.added).toLocaleString()}`,
        ].join("\n\n"),
      );
      t.contextValue = "projbuilding";
      t.resourceUri = vscode.Uri.file(node.sceneFile);
      t.command = { command: "edgefab.revealInRedcode", title: "Reveal in REDcode", arguments: [node] };
      return t;
    }
    const { prop } = node;
    // Its name in the project tells props apart: several can come from one Desk prop, and a Desk name may be a whole prompt.
    const t = new vscode.TreeItem(prop.name, C.None);
    const from = prop.title !== prop.name ? `from ${prop.title.length > 40 ? `${prop.title.slice(0, 40)}...` : prop.title}` : "";
    t.description = [from, prop.worn ? "V can wear it" : "", prop.library ? `Library v${prop.library.version ?? 1}` : ""].filter(Boolean).join(", ") || undefined;
    t.iconPath = new vscode.ThemeIcon(prop.library ? "library" : "package");
    const added = prop.added ? new Date(prop.added).toLocaleString() : undefined;
    t.tooltip = new vscode.MarkdownString(
      [
        `**${prop.name}**${prop.title !== prop.name ? ` (on the Desk: ${prop.title})` : ""}`,
        `Entity: \`${prop.entity}\``,
        `Mesh: \`${prop.mesh}\``,
        prop.collision ? `Collision: ${prop.collision}` : "",
        prop.worn ? `V can wear it: ${prop.worn.items.map((i) => `\`${i.record}\``).join(", ")}, in Equipment-EX's ${prop.worn.slots.extraWords.toLowerCase()} slot, or in place of ${prop.worn.slots.baseWords} without it` : "",
        prop.library ? `From the Library: ${prop.library.path}, version ${prop.library.version ?? 1}` : "",
        added ? `Added ${added}` : "",
        prop.glb ? "Click to open it in 3D." : "No model beside its record to open in 3D.",
      ].filter(Boolean).join("\n\n"),
    );
    t.contextValue = `projprop${prop.library ? ".library" : ""}${prop.worn ? ".worn" : ""}`;
    t.resourceUri = vscode.Uri.file(prop.entityFile);
    if (prop.glb) t.command = { command: "edgefab.view", title: "Open in 3D", arguments: [node] };
    return t;
  }
}
