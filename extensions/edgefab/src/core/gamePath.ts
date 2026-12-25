// Game paths and this computer's. A game path has backslashes on every system (base\props\crate.mesh), and only
// Windows takes a backslash as a folder: on Linux, path.join and path.basename see one long file name (EDGEfab #14).
// So a game path goes onto disk through onDisk, and is taken apart with path.win32, which reads both slashes.

import * as path from "node:path";

/** A game path, or a file a record or REDbridge names relative to a folder, under that folder on this disk. */
export const onDisk = (root: string, gamePath: string) => path.join(root, ...gamePath.split(/[\\/]+/));
