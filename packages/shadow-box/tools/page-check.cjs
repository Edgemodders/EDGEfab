// The Shadow Box's page (app/index.html), run for real: in REDnode's own Electron, drawn off screen as REDnode draws it,
// with REDnode's preload script, UI kit and rednode package. This file stands in for the host and the box: it sends what
// box.mjs sends, plays the mouse as the plugin does, and reads what the page answers and which pixels take the mouse.
// app-check.mjs tests box.mjs with a stand-in page; this is the other half. Nothing of REDnode's is changed.
//
// Usage: <REDnode>/node_modules/electron/dist/electron.exe tools/page-check.cjs --rednode <REDnode's checkout> [--out <folder for pictures>]
// (with ELECTRON_RUN_AS_NODE unset)
"use strict";
const { app, BrowserWindow, ipcMain, protocol } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const arg = (n) => (process.argv.includes(n) ? path.resolve(process.argv[process.argv.indexOf(n) + 1]) : undefined);
const rednode = arg("--rednode");
const out = arg("--out");
const page = path.join(__dirname, "../app/index.html");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shadow-box-page-"));
app.setPath("userData", tmp);
protocol.registerSchemesAsPrivileged([{ scheme: "rednode", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let failed = 0;
const check = (what, ok, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${more ? `: ${more}` : ""}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const Box = {
  open: true, opening: false, mouse: true, by: "EDGEfab", title: "barrel_drum_a", yaw: 0, time: "stopped", note: "",
  objects: [{ key: "drum", title: "Oil drum", by: "EDGEfab" }],
  view: { around: 30, above: 12, distance: 2, height: 0.5, right: 0 },
  light: { around: 65, above: 45, distance: 5, brightness: 512, color: "#ffffff" },
};
const Closed = { ...Box, open: false, title: "", objects: [] };

async function main() {
  protocol.handle("rednode", (request) => {
    const url = new URL(request.url);
    const root = { ui: path.join(rednode, "packages/ui/src"), sdk: path.join(rednode, "packages/rednode/dist") }[url.host];
    const file = root && path.join(root, decodeURIComponent(url.pathname));
    if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { "content-type": "text/javascript; charset=utf-8", "access-control-allow-origin": "*" } });
  });

  const posts = []; // what the page sent to box.mjs
  const errors = [];
  const host = { lock: true, locked: false, locks: [] };
  const win = new BrowserWindow({
    width: 1920, height: 1080, show: false, frame: false, transparent: true, backgroundColor: "#00000000",
    webPreferences: { offscreen: true, preload: path.join(rednode, "packages/overlay/preload.js"), contextIsolation: true, sandbox: true },
  });
  const wc = win.webContents;
  wc.setFrameRate(60);
  let picture = null;
  wc.on("paint", (_e, _dirty, image) => (picture = image));
  wc.on("console-message", (e) => (e.level === "error" || /Uncaught/.test(e.message)) && errors.push(e.message));
  const toPage = (m) => wc.send("rednode:event", m);
  const say = async (state) => {
    toPage({ event: "channel", data: { type: "state", state } });
    await wait(150);
  };
  ipcMain.on("rednode:pkg:post", (_e, data) => posts.push(data));
  ipcMain.on("rednode:drag-regions", () => {});
  ipcMain.handle("rednode:state", () => ({ connected: true, mode: "interactive", windowed: false, theme: "hud", developer: false, tooltips: true }));
  ipcMain.handle("rednode:app:info", () => ({ spaces: { names: ["Main"], current: "Main" }, space: "Main", tool: false, onHud: false, canPin: true, canKey: true, canReset: false, resizable: false, fill: "screen", size: { width: 1920, height: 1080 }, version: "0", showVersion: true }));
  ipcMain.handle("rednode:app:pointer-lock", (_e, on) => {
    host.locks.push(on);
    const give = () => {
      host.locked = on && host.lock;
      toPage({ event: "pointer-lock", window: 1, locked: host.locked, why: "the window is not in use" });
    };
    setTimeout(give, host.slow ?? 5);
  });

  // The mouse as the plugin and the host send it: locked, only its raw movement; otherwise its place.
  const held = new Set();
  const mods = (shift) => [...[...held].map((b) => `${b}ButtonDown`), ...(shift ? ["shift"] : [])];
  const mouse = async (type, x, y, button, { shift = false, clickCount = 1 } = {}) => {
    if (type === "mouseDown") held.add(button);
    if (type === "mouseUp") held.delete(button);
    wc.sendInputEvent({ type, x, y, button, clickCount, modifiers: mods(shift) });
    await wait(40);
  };
  const drag = async (button, dx, dy, o) => {
    posts.length = 0;
    await mouse("mouseMove", 700, 500);
    await mouse("mouseDown", 700, 500, button, o);
    for (let i = 1; i <= 10; i++) {
      if (host.locked) toPage({ event: "pointer-move", dx: dx / 10, dy: dy / 10 });
      else wc.sendInputEvent({ type: "mouseMove", x: Math.round(700 + (dx * i) / 10), y: Math.round(500 + (dy * i) / 10), modifiers: mods(o?.shift) });
      await wait(12);
    }
    await mouse("mouseUp", 700 + (host.locked ? 0 : dx), 500 + (host.locked ? 0 : dy), button, o);
    await wait(60);
    const all = posts.filter((p) => p.type === "drag");
    return { what: [...new Set(all.map((p) => p.what))].join(), x: all.reduce((n, p) => n + p.x, 0), y: all.reduce((n, p) => n + p.y, 0), sent: all.length };
  };
  const js = (code) => wc.executeJavaScript(code);
  const shown = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`);
  // The alpha the plugin reads to decide who gets a click: 8 or less falls through to the game.
  const alpha = async (x, y) => {
    await js("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
    await wait(60);
    const size = picture.getSize();
    return picture.toBitmap()[(Math.round((y * size.height) / 1080) * size.width + Math.round((x * size.width) / 1920)) * 4 + 3];
  };
  const save = async (name) => out && (fs.mkdirSync(out, { recursive: true }), fs.writeFileSync(path.join(out, name), (await wc.capturePage()).toPNG()));

  await win.loadFile(page);
  win.focusOnWebView();
  await wait(500);
  check("the page's script runs, with no error", !errors.length, errors.join(" | "));
  check("and says hello to the box", posts.some((p) => p.type === "hello"));

  await say(Closed);
  check("closed: clear, so every click falls through", (await alpha(700, 500)) === 0 && (await alpha(1700, 200)) === 0);

  await say({ ...Closed, opening: true });
  check("opening: it takes the mouse and says so", (await alpha(700, 300)) > 8 && (await shown("#opening")) && !(await shown("rn-window")), `alpha ${await alpha(700, 300)}`);
  await save("opening.png");

  await say(Box);
  check("open: it takes the mouse everywhere, with its panel at the right", (await alpha(700, 500)) > 8 && (await alpha(5, 5)) > 8 && (await alpha(1915, 1075)) > 8 && (await shown("rn-window")) && !(await shown("#opening")));
  check("the panel names the object and who showed it", (await js(`document.getElementById("title").textContent + " / " + document.getElementById("by").textContent`)) === "barrel_drum_a / from EDGEfab");
  await save("open.png");

  const turn = await drag("left", 200, 0);
  check("a drag turns it, the pointer held", turn.what === "turn" && Math.round(turn.x) === 200 && host.locks.join() === "true,false" && !host.locked, JSON.stringify(turn));
  const look = await drag("right", -100, 50);
  check("a right drag looks round it", look.what === "view" && Math.round(look.x) === -100 && Math.round(look.y) === 50, JSON.stringify(look));
  const pan = await drag("middle", 30, 60);
  check("a middle drag moves the view", pan.what === "pan" && Math.round(pan.y) === 60, JSON.stringify(pan));
  const lamp = await drag("left", 80, 0, { shift: true });
  check("a Shift drag moves the lamp", lamp.what === "lamp" && Math.round(lamp.x) === 80, JSON.stringify(lamp));
  host.lock = false;
  const free = await drag("left", 200, 40);
  check("with the pointer lock refused, a drag still turns it", free.what === "turn" && Math.round(free.x) === 200 && Math.round(free.y) === 40, JSON.stringify(free));
  host.lock = true;
  host.slow = 120;
  host.locks.length = 0;
  await mouse("mouseDown", 700, 500, "left");
  await mouse("mouseUp", 700, 500, "left");
  await wait(300);
  check("a click quicker than the lock lets go of the pointer again", host.locks.at(-1) === false && !host.locked, host.locks.join());
  host.slow = 5;

  posts.length = 0;
  wc.sendInputEvent({ type: "mouseWheel", x: 700, y: 500, deltaX: 0, deltaY: 120 });
  await wait(150);
  const zoom = posts.filter((p) => p.type === "zoom").reduce((n, p) => n + p.steps, 0);
  check("the wheel forward comes closer", zoom < 0, `${zoom} steps`);
  posts.length = 0;
  for (const clickCount of [1, 2]) {
    await mouse("mouseDown", 700, 500, "left", { clickCount });
    await mouse("mouseUp", 700, 500, "left", { clickCount });
  }
  check("a double click goes back", posts.some((p) => p.type === "reset"));

  const centre = (code) => js(`(() => { const r = (${code}).getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), Math.round(r.left), Math.round(r.width)]; })()`);
  const click = async (code) => {
    posts.length = 0;
    const [x, y] = await centre(code);
    await mouse("mouseMove", x, y);
    await mouse("mouseDown", x, y, "left");
    await mouse("mouseUp", x, y, "left");
    await wait(80);
  };
  const el = (id, inner) => `document.getElementById("${id}")${inner ? `.shadowRoot.querySelector("${inner}")` : ""}`;
  const [, sy, sx] = await centre(el("bright", "input"));
  const said = await wc.executeJavaScript(`document.getElementById("bright").shadowRoot.querySelector(".value").textContent`);
  posts.length = 0;
  await mouse("mouseDown", sx + 3, sy, "left");
  await mouse("mouseUp", sx + 3, sy, "left");
  check("the lamp's 512 lm said beside its slider", said === "16% (512 lm)", said);
  check("the Lamp slider to 0", posts.some((p) => p.type === "light" && p.light.brightness === 0), JSON.stringify(posts));
  await click(el("time"));
  check("Let time run", posts.some((p) => p.type === "time" && p.time === "running"), JSON.stringify(posts));
  await click(el("reset"));
  check("Reset View", posts.some((p) => p.type === "reset"));
  await click(el("what", "input"));
  for (const c of "Vehicle.x") wc.sendInputEvent({ type: "char", keyCode: c });
  wc.sendInputEvent({ type: "keyDown", keyCode: "Return" });
  wc.sendInputEvent({ type: "keyUp", keyCode: "Return" });
  await wait(100);
  check("Show something else", posts.some((p) => p.type === "show" && p.object.record === "Vehicle.x"), JSON.stringify(posts));
  await click(el("done"));
  check("Close", posts.some((p) => p.type === "close"));
  await click(`document.querySelector("rn-window").shadowRoot.querySelector(".close")`);
  check("the panel's own close button closes the box, and the page stays", posts.some((p) => p.type === "close") && (await shown("rn-window")));
  // Esc is the page's while the box holds the mouse (ui.takeMouse, REDnode #73): it closes the box, never the game's menu.
  posts.length = 0;
  await mouse("mouseMove", 700, 500);
  wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  wc.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
  await wait(100);
  check("Esc closes the box", posts.some((p) => p.type === "close"), JSON.stringify(posts));

  await say({ ...Box, objects: [...Box.objects, { key: "post", title: "Lamp post", by: "EDGEfab" }] });
  await click(`document.querySelector(".thing rn-button")`);
  check("two objects get a row each, with Remove", posts.some((p) => p.type === "remove" && p.key === "drum"), JSON.stringify(posts));

  await say(Closed);
  check("closed again: clear", (await alpha(700, 500)) === 0 && (await alpha(1700, 200)) === 0);
  check("no error all the way", !errors.length, errors.join(" | "));
}

app
  .whenReady()
  .then(main)
  .catch((e) => (failed++, console.log(`FAIL ${e.stack ?? e}`)))
  .finally(() => {
    console.log(failed ? `${failed} failed` : "all checks passed");
    app.exit(failed ? 1 : 0);
  });
