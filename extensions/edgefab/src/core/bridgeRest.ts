// A REDbridge that ends when nobody uses it and starts again at the next call (EDGEfab #15). Each holds about 1 GB, and
// every assistant session has one of its own.
//
// It also answers REDcode's Stop REDbridge (REDcode's docs/api.md): the one that asks writes free-request.json in
// %LOCALAPPDATA%\REDcode, and each tool with a REDbridge ends it or keeps it and puts its answer in free\<id>.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeCall } from "@edgemodders/edgemat-core";

/** What is needed of a REDbridge client: EDGEmat's BridgeClient, or a stand-in in the check. */
export interface RestingClient {
  stop(): void;
  /** False once its process has ended by itself: the next call starts another. */
  readonly running?: boolean;
}

export interface RestOptions<C extends RestingClient> {
  start: () => Promise<{ client: C; call: BridgeCall }>;
  /** REDbridge's process id, for the answer. */
  pid: (client: C) => number | undefined;
  /** Ended after this long without a call; 15 minutes unless said. */
  idleMs?: number;
  /** Who it belongs to, for REDcode's message: the window's workspace, or "assistant". */
  where?: string;
  log?: (line: string) => void;
  /** REDcode's folder; another one in the check. */
  stateDir?: string;
  /** A REDbridge used this short a time ago is likely in the middle of a longer job, so Stop REDbridge leaves it. */
  quietMs?: number;
}

export type FreeResult = "freed" | "busy" | "documents" | "off";

const redcodeState = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "REDcode");

/** One REDbridge at a time, started by the first call and again by the first one after a rest. */
export class RestingBridge<C extends RestingClient> {
  private running?: Promise<{ client: C; call: BridgeCall }>;
  private client?: C;
  private calls = 0;
  private lastCall = 0;
  private readonly documents = new Set<string>();
  private idle?: NodeJS.Timeout;
  private watcher?: fs.FSWatcher;
  private seen = "";

  constructor(private readonly o: RestOptions<C>) {}

  /** REDbridge's call function: good for as long as this lives, whatever process answers. */
  readonly call: BridgeCall = async (method, params) => {
    this.calls++;
    clearTimeout(this.idle);
    try {
      const { client, call } = await this.started();
      const result = await call(method, params);
      // An answer from a process ended meanwhile gave no document of the one running now.
      if (client === this.client) {
        if (method === "cr2w.open") this.documents.add(String((result as { doc?: unknown } | undefined)?.doc));
        else if (method === "cr2w.close") this.documents.delete(String((params as { doc?: unknown } | undefined)?.doc));
      }
      return result;
    } finally {
      this.calls--;
      this.lastCall = Date.now();
      this.rest();
    }
  };

  private started(): Promise<{ client: C; call: BridgeCall }> {
    if (this.client?.running === false) this.end();
    this.running ??= this.o.start().then(
      (b) => {
        this.client = b.client;
        this.answer();
        return b;
      },
      (e) => {
        this.running = undefined;
        throw e;
      },
    );
    return this.running;
  }

  private rest(): void {
    clearTimeout(this.idle);
    if (!this.client || this.calls > 0 || this.documents.size > 0) return;
    const ms = this.o.idleMs ?? 15 * 60_000;
    this.idle = setTimeout(() => {
      if (this.free(0) === "freed") this.o.log?.(`REDbridge was idle for ${Math.round(ms / 60_000)} minutes and was ended to free its memory; the next call starts it again`);
    }, ms);
    this.idle.unref?.();
  }

  /** Ends REDbridge now unless it is in use; the next call starts it again. */
  free(quietMs: number): FreeResult {
    if (!this.client) return this.running ? "busy" : "off";
    if (this.calls > 0 || Date.now() - this.lastCall < quietMs) return "busy";
    if (this.documents.size > 0) return "documents";
    this.end();
    return "freed";
  }

  private end(): void {
    clearTimeout(this.idle);
    const client = this.client;
    this.client = undefined;
    this.running = undefined;
    this.documents.clear();
    client?.stop();
  }

  /** Ends it for good, with the server. */
  stop(): void {
    this.watcher?.close();
    this.watcher = undefined;
    const late = this.client ? undefined : this.running;
    this.end();
    void late?.then((b) => b.client.stop(), () => undefined);
  }

  private get dir(): string {
    return this.o.stateDir ?? redcodeState();
  }

  /** Listens for Stop REDbridge, from the first start on. Only where REDcode has been: its folder is not made here. */
  private answer(): void {
    if (this.watcher || !fs.existsSync(this.dir)) return;
    try {
      this.watcher = fs.watch(this.dir, (_event, file) => {
        if (!file || String(file).toLowerCase() === "free-request.json") setTimeout(() => this.asked(), 50);
      });
      this.watcher.on("error", () => undefined);
      this.watcher.unref();
    } catch {
      // No watch: it ends after its idle time only.
    }
  }

  private asked(): void {
    let request: { id?: string; at?: string };
    try {
      request = JSON.parse(fs.readFileSync(path.join(this.dir, "free-request.json"), "utf8"));
    } catch {
      return;
    }
    const id = request.id;
    if (!id || id === this.seen || !/^[\w-]+$/.test(id)) return;
    this.seen = id;
    if (!(Math.abs(Date.now() - Date.parse(request.at ?? "")) <= 10_000)) return;
    const pid = this.client && this.o.pid(this.client);
    const result = this.free(this.o.quietMs ?? 5000);
    if (result === "off" || pid === undefined) return;
    if (result === "freed") this.o.log?.("REDbridge was ended for REDcode's Stop REDbridge; the next call starts it again");
    try {
      const file = path.join(this.dir, "free", id, `${pid}.json`);
      fs.writeFileSync(`${file}.part`, JSON.stringify({ pid, tool: "EDGEfab", where: this.o.where, result }));
      fs.renameSync(`${file}.part`, file);
    } catch {
      // The one that asked has gone.
    }
  }
}

/** REDbridge's process id from EDGEmat's BridgeClient, which keeps its process to itself. */
export const bridgePid = (client: unknown): number | undefined => (client as { process?: { pid?: number } })?.process?.pid;
