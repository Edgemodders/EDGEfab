// Edit in Blender's VS Code side (F3c): a Desk prop open in Blender's window, its saves taken back onto the Desk
// (core/edit.ts does the work). One session per prop, a status bar item while EDGEfab watches it.

import * as vscode from "vscode";
import { editFiles, openInBlender, undoEdit, type EditResult, type EditSession } from "./core";
import type { DeskEntry } from "./deskView";

interface Watching {
  session: EditSession;
  status: vscode.StatusBarItem;
  title: string;
  saves: number;
}

const sessions = new Map<string, Watching>();
const key = (folder: string) => folder.toLowerCase();

/** Whether a Desk prop is open in Blender with EDGEfab watching its saves. */
export const inBlender = (folder: string): boolean => sessions.has(key(folder));

export interface SessionHooks {
  version: string;
  blender: () => Promise<string | undefined>;
  log: (line: string) => void;
  refresh: () => void;
  openIn3D: (glb: string | undefined) => Promise<void>;
}

/** Edit in Blender on a Desk prop: Blender opens it, and each save comes back to the Desk. */
export async function editInBlender(entry: DeskEntry, hooks: SessionHooks): Promise<void> {
  const open = sessions.get(key(entry.folder));
  if (open) {
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title} is open in Blender. Change it there and save (Ctrl+S): each save comes back to the Desk.`);
    return;
  }
  const blender = await hooks.blender();
  if (!blender) return;
  let fresh = false;
  try {
    const files = await editFiles(entry.folder);
    if (files.stale) {
      const pick = await vscode.window.showWarningMessage(
        `EDGEfab: ${entry.title} changed since you last saved it in Blender (Fix Mesh, Set Size or Undo). Open your Blender file as you left it, or start again from the prop as it is now? Starting again replaces your Blender file.`,
        "As I Left It",
        "Start From Now",
      );
      if (!pick) return;
      fresh = pick === "Start From Now";
    }
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }

  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 44);
  status.text = `$(edit) Blender: ${entry.title}`;
  status.tooltip = `${entry.title} is open in Blender. Save there (Ctrl+S) and EDGEfab takes it back to the Desk. Click to stop watching.`;
  status.command = { command: "edgefab.stopEdit", title: "Stop Watching Blender", arguments: [entry.folder] };
  const watching: Watching = { session: undefined as unknown as EditSession, status, title: entry.title, saves: 0 };

  const taken = async (r: EditResult): Promise<void> => {
    watching.saves++;
    hooks.log(`Edit in Blender, ${entry.title}: ${r.said.join(" ")}`);
    for (const n of r.notes) hooks.log(`  Note: ${n}`);
    for (const c of r.checks) hooks.log(`  Check: ${c}`);
    hooks.refresh();
    // The Desk's count (every save since the first), so the two agree when Blender was opened more than once.
    status.text = `$(edit) Blender: ${entry.title}, ${r.saves} save${r.saves === 1 ? "" : "s"}`;
    const also = [...r.notes, ...r.checks];
    const pick = await (also.length ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(
      `EDGEfab took ${entry.title}'s save from Blender: ${r.said.join(" ")}${also.length ? ` ${also.join(" ")}` : ""} If it's in a project already, Add to Project again to carry it over.`,
      "Open in 3D",
    );
    if (pick === "Open in 3D") await hooks.openIn3D(r.prepared.view);
  };

  try {
    watching.session = await openInBlender(entry.folder, {
      version: hooks.version,
      blender,
      fresh,
      onTaken: (r) => void taken(r),
      onFailed: (m) => {
        hooks.log(`Edit in Blender, ${entry.title}: ${m}`);
        void vscode.window.showWarningMessage(`EDGEfab: ${m}`);
      },
      onExit: () => {
        if (sessions.get(key(entry.folder)) !== watching) return;
        sessions.delete(key(entry.folder));
        status.dispose();
        hooks.log(`Blender closed: ${entry.title}, ${watching.saves} save${watching.saves === 1 ? "" : "s"} taken.`);
        if (!watching.saves) void vscode.window.showInformationMessage(`EDGEfab: Blender closed without a save, so ${entry.title} is as it was.`);
      },
      log: (line) => hooks.log(`  blender | ${line}`),
    });
  } catch (e) {
    status.dispose();
    void vscode.window.showErrorMessage(`EDGEfab: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  if (watching.session.process.exitCode !== null) {
    status.dispose(); // Blender stopped at once (onFailed said why)
    return;
  }
  sessions.set(key(entry.folder), watching);
  status.show();
  hooks.log(`Edit in Blender: ${entry.title} in ${blender}${fresh ? ", started again from the prop" : ""}`);
  void vscode.window.showInformationMessage(`EDGEfab: Blender is opening ${entry.title}. Change it there and save (Ctrl+S): each save comes back to the Desk. Its front is the side Blender's Front view shows.`);
}

/** Stops watching a prop's Blender (or every one): Blender stays open, its saves no longer come back. */
export function stopEditing(folder?: string, quiet = false): void {
  for (const [k, w] of [...sessions]) {
    if (folder && k !== key(folder)) continue;
    w.session.stop();
    w.status.dispose();
    sessions.delete(k);
    if (!quiet) void vscode.window.showInformationMessage(`EDGEfab stopped watching Blender for ${w.title}. Blender stays open; its saves no longer come back to the Desk.`);
  }
}

/** Undo Blender Edits, after asking: the Blender file with the edits goes too. */
export async function undoBlenderEdits(entry: DeskEntry, hooks: Pick<SessionHooks, "version" | "refresh" | "log">): Promise<void> {
  if (inBlender(entry.folder)) {
    void vscode.window.showWarningMessage(`EDGEfab: ${entry.title} is open in Blender. Close Blender (or stop watching it, on the status bar) first, then Undo Blender Edits.`);
    return;
  }
  const go = await vscode.window.showWarningMessage(
    `Undo Blender Edits on ${entry.title}?`,
    { modal: true, detail: "It goes back to how it was before your first save from Blender, and the Blender file with your edits is removed." },
    "Undo Edits",
  );
  if (go !== "Undo Edits") return;
  try {
    await undoEdit(entry.folder, { version: hooks.version });
    hooks.log(`Undid Edit in Blender on ${entry.title}`);
    hooks.refresh();
    void vscode.window.showInformationMessage(`EDGEfab: ${entry.title} is as it was before Edit in Blender. If it's in a project already, Add to Project again to carry it over.`);
  } catch (e) {
    void vscode.window.showErrorMessage(`EDGEfab: ${e instanceof Error ? e.message : String(e)}`);
  }
}
