// The Project view: the open REDcode project's props that EDGEfab put there (Add to Project, from the Desk or from
// the Library), grouped by where they came from. The EDGE tools' Project view convention (EDGEwave, EDGEdirector):
// after Desk, before Library; three states (no project; a project with none, saying where they are looked for; rows);
// the rows carry the commands EDGEfab's other views have. Only EDGEfab's own: the meshes and textures are REDcode's.

import * as path from "node:path";
import * as vscode from "vscode";
import { projectProps, type ProjectProp } from "./core";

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

type Group = "desk" | "library";
export type ProjectNode = { kind: "projgroup"; group: Group; props: ProjectProp[] } | { kind: "projprop"; prop: ProjectProp };

/** A Project view row's prop, for the commands the row carries. */
export const projectPropOf = (item: unknown): ProjectProp | undefined =>
  item && typeof item === "object" && (item as ProjectNode).kind === "projprop" ? (item as { prop: ProjectProp }).prop : undefined;

export class ProjectView implements vscode.TreeDataProvider<ProjectNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private project: OpenProject | undefined;
  private watchers: vscode.FileSystemWatcher[] = [];
  private timer: NodeJS.Timeout | undefined;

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
      // A prop's folder deleted or moved in or out is reported as the folder alone, not the record inside it,
      // so anything under source\raw (or source\raw itself) appearing or going reads the records again.
      const folders = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(project.dir, "source/{raw,raw/**}"), false, true, false);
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
    void this.setState();
    this.changed.fire();
  }

  private props(): ProjectProp[] {
    const p = this.project;
    if (!p) return [];
    try {
      return projectProps({ dir: p.dir, archive: p.archive, raw: p.raw ?? path.join(p.dir, "source", "raw") });
    } catch {
      return [];
    }
  }

  /** "none" (no project), "empty" (a project with no props of EDGEfab's) or "rows", for the welcome texts. */
  private async setState(): Promise<void> {
    const state = !this.project ? "none" : this.props().length ? "rows" : "empty";
    await vscode.commands.executeCommand("setContext", "edgefab.projectState", state);
  }

  getChildren(node?: ProjectNode): ProjectNode[] {
    if (!node) {
      const props = this.props();
      const groups: ProjectNode[] = [];
      const desk = props.filter((p) => !p.library);
      const library = props.filter((p) => p.library);
      if (desk.length) groups.push({ kind: "projgroup", group: "desk", props: desk });
      if (library.length) groups.push({ kind: "projgroup", group: "library", props: library });
      return groups;
    }
    return node.kind === "projgroup" ? node.props.map((prop) => ({ kind: "projprop", prop })) : [];
  }

  getTreeItem(node: ProjectNode): vscode.TreeItem {
    if (node.kind === "projgroup") {
      const t = new vscode.TreeItem(`${node.group === "desk" ? "Props" : "Props from the Library"} (${node.props.length})`, vscode.TreeItemCollapsibleState.Expanded);
      t.iconPath = new vscode.ThemeIcon(node.group === "desk" ? "package" : "library");
      t.tooltip = node.group === "desk" ? "Props added from EDGEfab's Desk" : "Props added from the EDGE Library: Refresh from Library brings newer versions";
      t.contextValue = "projgroup";
      return t;
    }
    const { prop } = node;
    // Its name in the project tells props apart: several can come from one Desk prop, and a Desk name may be a whole prompt.
    const t = new vscode.TreeItem(prop.name, vscode.TreeItemCollapsibleState.None);
    const from = prop.title !== prop.name ? `from ${prop.title.length > 40 ? `${prop.title.slice(0, 40)}...` : prop.title}` : "";
    t.description = [from, prop.library ? `Library v${prop.library.version ?? 1}` : ""].filter(Boolean).join(", ") || undefined;
    t.iconPath = new vscode.ThemeIcon(prop.library ? "library" : "package");
    const added = prop.added ? new Date(prop.added).toLocaleString() : undefined;
    t.tooltip = new vscode.MarkdownString(
      [
        `**${prop.name}**${prop.title !== prop.name ? ` (on the Desk: ${prop.title})` : ""}`,
        `Entity: \`${prop.entity}\``,
        `Mesh: \`${prop.mesh}\``,
        prop.collision ? `Collision: ${prop.collision}` : "",
        prop.library ? `From the Library: ${prop.library.path}, version ${prop.library.version ?? 1}` : "",
        added ? `Added ${added}` : "",
        prop.glb ? "Click to open it in 3D." : "No model beside its record to open in 3D.",
      ].filter(Boolean).join("\n\n"),
    );
    t.contextValue = prop.library ? "projprop.library" : "projprop";
    t.resourceUri = vscode.Uri.file(prop.entityFile);
    if (prop.glb) t.command = { command: "edgefab.view", title: "Open in 3D", arguments: [node] };
    return t;
  }
}
