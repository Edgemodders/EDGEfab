// The Shadow Box as a mod folder for EDGEdeck: a copy of the app with the room's archive in it, made by EDGEfab's core
// (shadowBoxAssets.ts says what is in it), laid out as the game's folders. Nothing made here is committed.
// Usage (after npm run build in extensions/edgefab): node tools/make-assets.mjs <out folder>
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, "../../../extensions/edgefab");
const require = createRequire(path.join(ext, "package.json"));
const core = require(path.join(ext, "dist/core.js"));

const out = path.resolve(process.argv[2] ?? path.join(here, "../dist"));
const Mark = ".edge-shadow-box-assets";
// Only a folder this script made is ever cleared: its own dist, or one carrying its mark.
if (process.argv[2] && fs.existsSync(out) && !fs.existsSync(path.join(out, Mark))) {
  console.error(`${out} is there already and this script didn't make it: name a folder that doesn't exist yet.`);
  process.exit(1);
}

const bridge = await core.startBridge();
try {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, Mark), "Made by EDGE Shadow Box's make-assets.mjs, which clears this folder when it runs again.\n");
  // The app, where REDnode looks for apps, its archive in its own folder.
  const app = path.join(out, "game", "red4ext", "plugins", "REDnode", "apps", "shadow-box");
  fs.cpSync(path.join(here, "../app"), app, { recursive: true });
  for (const line of await core.makeBoxArchive({ work: out, appDir: app, call: bridge.call })) console.log(line);
  console.log(`for EDGEdeck: ${path.join(out, "game")}`);
} finally {
  bridge.client.stop?.();
}
process.exit(0);
