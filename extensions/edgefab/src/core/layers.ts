// EDGEmat's layerPart (EDGEmat #22) as Add to Project's hook for weathered looks, from whichever edgemat-core the caller
// has: the npm package from 0.4.0 on (the MCP server), or a checkout's build in a check. The extension uses EDGEmat's own
// API instead. Found by name, so EDGEfab still builds against an edgemat-core without it.

import type { LayerPartCall } from "./addToProject";

/** The parts of edgemat-core this needs; all from 0.4.0 on. */
interface EdgematLayers {
  layerPart?: (bridge: unknown, lib: unknown, archive: string, req: Record<string, unknown>) => Promise<{ written?: string[]; notes?: string[]; kept?: number }>;
  loadLibrary?: (dir: string) => unknown;
  buildLibrary?: (bridge: unknown, dir: string) => Promise<unknown>;
  defaultCacheDir?: () => string;
}

/**
 * The hook for a project's archive folder, or undefined when this edgemat-core has no layerPart. `bridge` is
 * edgemat-core's BridgeClient (its layerPart reads and writes the mesh through it). The Game Materials library is
 * EDGEmat's own (its cache folder, shared with EDGEmat), built from the game the first time if it has none.
 */
export function layerPartFrom(edgemat: unknown, bridge: unknown, archive: string, libraryDir?: string): LayerPartCall | undefined {
  const m = edgemat as EdgematLayers;
  if (typeof m?.layerPart !== "function" || typeof m.loadLibrary !== "function") return undefined;
  const dir = libraryDir ?? m.defaultCacheDir?.();
  if (!dir) return undefined;
  let lib: unknown;
  return async (ask) => {
    lib ??= m.loadLibrary!(dir) ?? (m.buildLibrary ? await m.buildLibrary(bridge, dir) : undefined);
    if (!lib) throw new Error("EDGEmat's Game Materials library isn't built yet: open EDGEmat once.");
    const r = await m.layerPart!(bridge, lib, archive, { ...ask });
    return { written: r.written, notes: r.notes, kept: r.kept };
  };
}
