// EDGEfab's MCP server for assistants ships inside the extension (dist/mcp/edgefab-mcp.cjs, built by
// esbuild.mjs from packages/edgefab-mcp). On start the extension copies it to a fixed path in EDGEfab's own
// folder, so a Claude Code registration survives updates and each update refreshes the file. It also
// registers the server with VS Code's own MCP support where the editor has it (1.101 and later); without
// that API, or where it fails (EDGEkit without Copilot), nothing is registered and the rest works as before.
// "Connect an Assistant (MCP)..." registers it with Claude Code or Codex, writes its entry into the settings file of
// Claude Desktop, Gemini CLI, Cursor, Windsurf or OpenCode, or copies the command or a JSON entry for other clients.
// No keys are passed: the server reads the Tripo and OpenAI keys from REDcode's Keys, shared by every EDGE tool,
// through its own REDbridge (EDGEfab #10), or from TRIPO_API_KEY and OPENAI_API_KEY in its environment. Without them
// the server still prepares, glows and adds props; only Tripo and the picture need keys.

import * as vscode from "vscode";
import { execFile, exec } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { type Assistant, type Run, SERVER, addLine, connect, findAssistants, stateOf, titled, withCommands } from "./connect";
import { dataDir } from "./core";
import { hasKeyStore } from "./keys";

type Log = (line: string) => void;

/** Where the server lives for assistants: the same path for every version of EDGEfab. */
export const serverFile = () => path.join(dataDir(), "mcp", "edgefab-mcp.cjs");

/** Copies the bundled server to its fixed path when it is missing or differs. */
export function installServer(extensionPath: string, log: Log): void {
  const from = path.join(extensionPath, "dist", "mcp", "edgefab-mcp.cjs");
  const to = serverFile();
  try {
    if (!fs.existsSync(from)) return log(`MCP: no server in the extension at ${from}`);
    const bundled = fs.readFileSync(from);
    if (fs.existsSync(to) && fs.readFileSync(to).equals(bundled)) return;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const temp = `${to}.${process.pid}.tmp`;
    fs.writeFileSync(temp, bundled);
    fs.renameSync(temp, to);
    log(`MCP: server updated at ${to}`);
  } catch (e) {
    log(`MCP: could not copy the server to ${to}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

interface McpApi {
  registerMcpServerDefinitionProvider?: (id: string, provider: unknown) => vscode.Disposable;
}
type McpDefinition = new (label: string, command: string, args: string[], env: Record<string, string>, version?: string) => unknown;

const editorMcp = () => {
  const lm = (vscode as unknown as { lm?: McpApi }).lm;
  const Def = (vscode as unknown as { McpStdioServerDefinition?: McpDefinition }).McpStdioServerDefinition;
  return lm?.registerMcpServerDefinitionProvider && Def ? { lm, Def } : undefined;
};

/** Registers the server with the editor's own MCP support, when it has one. VS Code's binary runs it as Node. */
export function registerWithEditor(version: string, log: Log): vscode.Disposable[] {
  const api = editorMcp();
  if (!api) return [];
  try {
    return [
      api.lm.registerMcpServerDefinitionProvider!("edgefab.mcp", {
        provideMcpServerDefinitions: () => [new api.Def("EDGEfab", process.execPath, [serverFile()], { ELECTRON_RUN_AS_NODE: "1" }, version)],
      }),
    ];
  } catch (e) {
    log(`MCP: the editor's MCP support is here but refused the server, so agents in this editor won't see it: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  }
}

/** Node 20 or later on the PATH, for Claude Code to run the server with; else VS Code's own binary as Node. */
function runner(): Promise<{ command: string; env: Record<string, string> }> {
  return new Promise((resolve) => {
    execFile("node", ["--version"], { windowsHide: true, timeout: 10000 }, (err, out) => {
      const major = Number(/^v(\d+)/.exec(String(out).trim())?.[1] ?? 0);
      resolve(!err && major >= 20 ? { command: "node", env: {} } : { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } });
    });
  });
}

/** Where the server's Tripo and OpenAI keys come from, said once it is connected: EDGEfab puts none in an assistant's settings. */
const keyWords = async (): Promise<string> =>
  (await hasKeyStore())
    ? " It uses your Tripo and OpenAI keys from REDcode's Keys, shared by every EDGE tool."
    : " To make models from words there too, the server needs TRIPO_API_KEY (and OPENAI_API_KEY for the picture) in its environment, or a REDcode with its Keys view: EDGEfab doesn't hand on the keys you keep in VS Code.";

/**
 * "Connect an Assistant (MCP)...": a "Connect ..." row for each assistant found on the PC (Claude Code and Codex through
 * their own commands, five apps by an entry in their own settings file), a "Copy the ..." row for each, then the rows for
 * any MCP client, last. EDGEfx's pattern for every EDGE tool (the owner's yes, 2026-12-26 and 27); the
 * detection, the commands and the writing are in connect.ts. EDGEFAB_CONNECT_HOME points it at a scratch home folder, for tests.
 */
export async function connectAssistant(context: vscode.ExtensionContext, log: Log): Promise<void> {
  const file = serverFile();
  const home = process.env.EDGEFAB_CONNECT_HOME || os.homedir();
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const plain: Run = (line, cwd) =>
    new Promise((resolve) => exec(line, { windowsHide: true, timeout: 60000, ...(cwd ? { cwd } : {}) }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() })));
  const shell = await withCommands(home, plain);
  const [run, found] = await Promise.all([runner(), findAssistants(home, shell, folder)]);
  // Only VS Code's own chat reads the editor's registration, and only with AI features on: EDGEkit switches them off
  // (chat.disableAIFeatures), and Claude Code never reads it in any editor (EDGEfx's pattern, 1cd8735).
  const chatOn = !!editorMcp() && vscode.workspace.getConfiguration("chat").get<boolean>("disableAIFeatures") !== true;
  const inEditor = chatOn ? "VS Code's own chat already sees EDGEfab's tools. For any other assistant, pick one below." : "Pick how to connect an assistant to EDGEfab's tools.";
  type Row = vscode.QuickPickItem & { act: "connect" | "copy" | "json" | "reveal"; who?: Assistant };
  const rows: Row[] = [
    ...found.map((a): Row => ({
      label: `$(plug) Connect ${a.name}`,
      description: stateOf(a),
      detail: a.connected.plugin && (a.connected.user || a.connected.here)
        ? "Every tool runs twice. Pick it for the line that removes EDGEfab's own entry, leaving the plugin's."
        : a.connected.plugin
          ? `Nothing to do: the plugin brings EDGEfab's tools to ${a.name}. A second registration would run every tool twice.`
          : a.config
          // The short words first: a long path at the front cut off the part a careful modder reads (EDGEmat's 9ec1c08).
          ? `${a.id === "desktop" ? "Close Claude Desktop first. " : ""}${fs.existsSync(a.config) ? "Adds EDGEfab to its settings file, after a copy. Nothing else changes." : `Makes ${path.basename(a.config)} with EDGEfab's entry in it.`} (${a.config})`
          : `Registers EDGEfab for every ${a.name} session, replacing an older registration. Then start a new ${a.name} session.`,
      act: "connect", who: a,
    })),
    ...found.filter((a) => !a.connected.plugin).map((a): Row => a.config
      ? { label: `$(json) Copy the ${a.name} entry`, description: "to add it yourself", detail: `The same entry, to paste into ${path.basename(a.config)}.`, act: "copy", who: a }
      : { label: `$(terminal) Copy the ${a.name} command`, description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", act: "copy", who: a }),
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server entry for a client's MCP settings file.", act: "json" },
    { label: "$(file) Reveal the server file", description: file, detail: "Any MCP client can run it with Node 20 or later.", act: "reveal" },
  ];
  const picked = await vscode.window.showQuickPick(rows, { title: "EDGEfab: Connect an Assistant (MCP)", placeHolder: inEditor });
  if (!picked) return;
  const a = picked.who;

  // The server goes to its fixed path only for a pick that uses it: looking at the list, or a row the plugin connects,
  // leaves the file an assistant runs now as it is (a development build would replace it).
  if (!a?.connected.plugin) {
    installServer(context.extensionPath, log);
    if (!fs.existsSync(file)) {
      void vscode.window.showErrorMessage("EDGEfab: the MCP server file is missing. Reinstall EDGEfab, then try again. The log says why.");
      return;
    }
  }
  const node = run.command === process.execPath ? " It runs with VS Code's own Node, since Node 20 or later isn't on the PATH: connect again if VS Code moves." : "";

  if (picked.act === "reveal") {
    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
    return;
  }
  // No keys: they never go into a client's settings from here (the server reads REDcode's Keys itself).
  if (picked.act === "json" || !a) {
    await vscode.env.clipboard.writeText(JSON.stringify({ [SERVER]: { command: run.command, args: [file], ...(Object.keys(run.env).length ? { env: run.env } : {}) } }, null, 2));
    void vscode.window.showInformationMessage(`Copied the JSON entry for EDGEfab's server.${node}`);
    return;
  }
  const line = addLine(a.id, run, file);
  if (picked.act === "copy") {
    await vscode.env.clipboard.writeText(line);
    void vscode.window.showInformationMessage(a.config ? `Copied. Add it to ${a.config}, then start ${a.name} again.${node}` : `Copied. Paste it in a terminal, then start a new ${a.name} session.${node}`);
    log(`MCP: ${line}`);
    return;
  }

  const result = await connect(a, shell, run, file, folder);
  if (result.removed.length) log(`MCP: took away EDGEfab's earlier registration with ${a.name} (${result.removed.join(", ")})`);
  if (result.ok) log(`MCP: ${line}`);
  log(`MCP: ${result.said}`);
  if (result.ok) {
    void vscode.window.showInformationMessage(`${result.said}${await keyWords()}${node}`);
    return;
  }
  if (a.connected.plugin) {
    if (!result.copy) {
      void vscode.window.showInformationMessage(result.said);
      return;
    }
    // Connected twice: the modder's own entry is theirs to remove, so the line is only copied.
    if ((await vscode.window.showWarningMessage(titled(result.said), "Copy the Remove Command")) === "Copy the Remove Command") await vscode.env.clipboard.writeText(result.copy);
    return;
  }
  const copyIt = a.config ? "Copy the Entry" : "Copy the Command";
  const choice = await vscode.window.showWarningMessage(titled(result.said), copyIt, "Show Log");
  if (choice === copyIt) await vscode.env.clipboard.writeText(result.copy ?? line);
  if (choice === "Show Log") void vscode.commands.executeCommand("edgefab.showLog");
}
