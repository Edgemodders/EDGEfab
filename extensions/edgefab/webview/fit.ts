// The Fit on Body tab's page (src/fitTab.ts): V's doll and a Desk prop on it, in three.js. The prop is moved, turned and
// sized by handles on the standing doll; in a clip it follows the bone its spot is on, to see what an arm or a step does
// to it. What is done goes to the extension, which keeps it in the prop's wear.json and answers with the new state.
//
// The space is the doll's (core/doll.ts): metres, up +Y, V's front -Z, V's left -X.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

type V3 = [number, number, number];
type Body = "female" | "male";
interface Place { at: V3; turn: [number, number, number, number]; size: number }
interface State {
  title: string;
  spots: { id: string; title: string; for: string; bone: string; round: boolean }[];
  clips: { clip: string; title: string; why: string }[];
  spot?: string;
  bodies: Partial<Record<Body, Place>>;
  dolls: Partial<Record<Body, string>>;
  model?: string;
  middle?: V3;
  across?: number;
  skin: Partial<Record<Body, string>>;
  notes: string[];
  busy?: string;
  error?: string;
  outOfDate?: boolean;
  item?: { title?: string; description?: string; extra: string; baseWords: string; own: boolean };
  slots: Record<string, string>;
  undo: boolean;
  redo: boolean;
}

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): { folder?: string; body?: Body } | undefined; setState(s: unknown): void };
const vscode = acquireVsCodeApi();
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const folder = document.body.dataset.folder;
let body: Body = vscode.getState()?.body ?? "female";
let s: State | undefined;
const keep = () => vscode.setState({ folder, body });
keep();

// ---- the scene -----------------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$("view").append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-1.5, 3.2, -2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.004;
Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.5, far: 8 });
sun.target.position.set(0, 0.9, 0);
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
camera.position.set(-0.9, 1.35, -3.4);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 0.95, 0);
orbit.minDistance = 0.08;
orbit.maxDistance = 8;
orbit.enableDamping = true;
orbit.dampingFactor = 0.15;

// The prop hangs in `holder`, which stands still on the standing doll and follows a bone in a clip.
const holder = new THREE.Group(), prop = new THREE.Group();
holder.matrixAutoUpdate = false;
holder.add(prop);
scene.add(holder);
const handles = new TransformControls(camera, renderer.domElement);
handles.setSize(0.75);
handles.setSpace("local");
scene.add(handles.getHelper());
let dragging = false;
handles.addEventListener("dragging-changed", (e) => {
  dragging = !!e.value;
  orbit.enabled = !dragging;
  if (!dragging) send();
});
handles.addEventListener("objectChange", () => {
  // One size for the whole thing: what the pulled handle says.
  if (handles.getMode() === "scale") {
    const now = prop.scale.toArray(), far = now.map((v) => Math.abs(Math.log(Math.max(1e-3, v) / held)));
    const v = Math.min(100, Math.max(0.01, now[far.indexOf(Math.max(...far))]));
    prop.scale.setScalar(v);
  }
  numbers();
});
handles.addEventListener("mouseDown", () => { held = prop.scale.x; });
let held = 1;

// ---- loading --------------------------------------------------------------------------------------------------
const loader = new GLTFLoader();
interface Doll { url: string; root: THREE.Object3D; bones: Map<string, THREE.Object3D>; rest: Map<string, THREE.Matrix4>; mixer: THREE.AnimationMixer; clips: THREE.AnimationClip[]; still: Map<THREE.Object3D, [THREE.Vector3, THREE.Quaternion]> }
const dolls = new Map<Body, Doll>();
let shown: Doll | undefined, modelUrl: string | undefined, loading = 0, loadError: string | undefined;

async function loadDoll(b: Body, url: string): Promise<Doll> {
  const had = dolls.get(b);
  if (had?.url === url) return had;
  const g = await loader.loadAsync(url), root = g.scene;
  root.updateMatrixWorld(true);
  const d: Doll = { url, root, bones: new Map(), rest: new Map(), mixer: new THREE.AnimationMixer(root), clips: g.animations, still: new Map() };
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      d.bones.set(o.name, o);
      d.rest.set(o.name, o.matrixWorld.clone().invert());
      d.still.set(o, [o.position.clone(), o.quaternion.clone()]);
    }
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false; // its box is the standing one's
    }
  });
  dolls.set(b, d);
  return d;
}

/** Only full detail of a prop's model is shown: the others are in the file for the game. */
function fullDetail(g: GLTF): void {
  const names: { name?: string }[] = g.parser.json.meshes ?? [], drop: THREE.Object3D[] = [];
  g.scene.traverse((o) => {
    const at = (g.parser.associations.get(o) as { meshes?: number } | undefined)?.meshes;
    const name = `${at === undefined ? "" : (names[at]?.name ?? "")} ${o.name}`;
    if (/_LOD_[248]\b/i.test(name)) drop.push(o);
    else if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  for (const o of drop) o.removeFromParent();
}

async function load(): Promise<void> {
  if (!s) return;
  const turn = ++loading, want = s, url = s.dolls[body];
  loadError = undefined;
  try {
    if (url) {
      const d = await loadDoll(body, url);
      if (turn !== loading) return;
      if (shown !== d) {
        shown?.root.removeFromParent();
        shown = d;
        scene.add(d.root);
        pose();
      }
    }
    if (want.model && want.model !== modelUrl) {
      const g = await loader.loadAsync(want.model);
      if (turn !== loading) return;
      const first = !modelUrl;
      modelUrl = want.model;
      fullDetail(g);
      for (const o of [...prop.children]) {
        o.removeFromParent();
        o.traverse((x) => (x as THREE.Mesh).geometry?.dispose());
      }
      g.scene.position.set(...(want.middle ?? [0, 0, 0])).negate();
      prop.add(g.scene);
      place();
      if (first && s?.bodies[body]) look("close", true);
    }
  } catch (e) {
    if (turn === loading) loadError = `It couldn't be shown: ${e instanceof Error ? e.message : String(e)}`;
  }
  place();
  draw();
}

// ---- where it is ------------------------------------------------------------------------------------------------
const now = () => s?.bodies[body];
function place(): void {
  const p = now();
  prop.visible = !!p && !!prop.children.length;
  if (p && !dragging) {
    prop.position.set(...p.at);
    prop.quaternion.set(...p.turn);
    prop.scale.setScalar(p.size);
  }
  const edit = prop.visible && standing();
  if (edit) handles.attach(prop);
  else handles.detach();
  numbers();
}
function send(): void {
  if (!now()) return;
  vscode.postMessage({ type: "place", body, place: { at: prop.position.toArray(), turn: prop.quaternion.toArray(), size: prop.scale.x } });
}

const fields: Record<string, { read(): number; write(v: number): void }> = {
  left: { read: () => -prop.position.x * 100, write: (v) => (prop.position.x = -v / 100) },
  up: { read: () => prop.position.y * 100, write: (v) => (prop.position.y = v / 100) },
  forward: { read: () => -prop.position.z * 100, write: (v) => (prop.position.z = -v / 100) },
  size: { read: () => prop.scale.x * 100, write: (v) => prop.scale.setScalar(Math.min(100, Math.max(0.01, v / 100))) },
};
function numbers(): void {
  for (const [id, f] of Object.entries(fields)) {
    const box = $<HTMLInputElement>(id);
    if (document.activeElement !== box) box.value = now() ? String(+f.read().toFixed(1)) : "";
  }
}
for (const [id, f] of Object.entries(fields)) {
  $<HTMLInputElement>(id).addEventListener("change", (e) => {
    const v = Number((e.target as HTMLInputElement).value);
    if (!now() || !Number.isFinite(v) || (id === "size" && v <= 0)) return numbers();
    f.write(v);
    send();
  });
}

// ---- the camera ----------------------------------------------------------------------------------------------------
let glide: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; at: number } | undefined;
function look(how: "whole" | "close", jump = false): void {
  const target = new THREE.Vector3(0, 0.92, 0), from = new THREE.Vector3(-0.9, 1.35, -3.4);
  if (how === "close" && now()) {
    prop.getWorldPosition(target);
    // From outside: away from the middle of the body, a little above.
    const out = new THREE.Vector3(target.x, 0, target.z - 0.03);
    if (out.length() < 0.03) out.set(0, 0, -1);
    out.normalize();
    // A limb's outside is at V's side; seen a bit from the front, as a person would.
    out.add(new THREE.Vector3(0, 0.25, out.z > 0.5 ? 0 : -0.45)).normalize();
    const far = Math.max(0.32, (s?.across ?? 0.1) * now()!.size * 3.2);
    from.copy(target).addScaledVector(out, far);
  }
  if (jump || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    orbit.target.copy(target);
    camera.position.copy(from);
  } else glide = { from: [orbit.target.clone(), camera.position.clone()], to: [target, from], at: performance.now() };
}
orbit.addEventListener("start", () => { glide = undefined; });
$("whole").onclick = () => look("whole");
$("close").onclick = () => look("close");

// ---- poses ------------------------------------------------------------------------------------------------------------
const standing = () => !$<HTMLSelectElement>("pose").value;
let paused = false;
function pose(): void {
  const d = shown;
  if (!d) return;
  const name = $<HTMLSelectElement>("pose").value;
  d.mixer.stopAllAction();
  const clip = d.clips.find((c) => c.name === name);
  if (clip) d.mixer.clipAction(clip).reset().play();
  else for (const [o, [p, q]] of d.still) {
    o.position.copy(p);
    o.quaternion.copy(q);
  }
  paused = false;
  place();
  draw();
}
$("pose").onchange = pose;
$("pause").onclick = () => { paused = !paused; draw(); };

// ---- the panel -----------------------------------------------------------------------------------------------------------
const el = (tag: string, cls = "", text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
let listed = "";
function draw(): void {
  if (!s) return;
  const p = now(), on = !!p, still = standing(), busy = !!s.busy;
  const key = JSON.stringify([s.spots.map((x) => x.id), s.clips.map((x) => x.clip)]);
  if (key !== listed) {
    listed = key;
    const first = new Option("Pick where it is worn...", "");
    first.disabled = true;
    $("spot").replaceChildren(first, ...s.spots.map((x) => new Option(x.title, x.id)));
    $("pose").replaceChildren(new Option("Standing still", ""), ...s.clips.map((x) => new Option(x.title, x.clip)));
    $("slot").replaceChildren(...Object.entries(s.slots).map(([id, title]) => new Option(title, id)));
  }
  $<HTMLSelectElement>("spot").value = s.spot ?? "";
  $<HTMLSelectElement>("spot").disabled = busy;
  $("for").textContent = s.spots.find((x) => x.id === s!.spot)?.for ?? "A watch on a wrist, a gadget on the hip: it starts there, sized where it goes round.";
  for (const b of ["female", "male"] as Body[]) {
    $(b).classList.toggle("on", b === body);
    $(b).setAttribute("aria-pressed", String(b === body));
    $<HTMLButtonElement>(b).disabled = !s.dolls[b];
  }
  for (const [id, mode] of [["move", "translate"], ["turn", "rotate"], ["resize", "scale"]]) {
    $(id).classList.toggle("on", handles.getMode() === mode);
    $(id).setAttribute("aria-pressed", String(handles.getMode() === mode));
    $<HTMLButtonElement>(id).disabled = !on || !still;
  }
  $("axes").textContent = handles.space === "local" ? "Its Own Axes" : "V's Axes";
  $<HTMLButtonElement>("axes").disabled = !on || !still;
  for (const id of [...Object.keys(fields), ...document.querySelectorAll<HTMLElement>("[data-by]")].map((x) => (typeof x === "string" ? $(x) : x)) as HTMLInputElement[]) id.disabled = !on || busy || !still;
  for (const id of ["mirror", "match", "refit", "again", "off"]) $<HTMLButtonElement>(id).disabled = !on || busy;
  $("item").hidden = !s.item;
  if (s.item) {
    const it = s.item, put = (id: string, v: string) => { const box = $<HTMLInputElement>(id); if (document.activeElement !== box) box.value = v; box.disabled = busy; };
    $<HTMLInputElement>("name").placeholder = s.title;
    put("name", it.title ?? "");
    put("about", it.description ?? "");
    put("slot", it.extra);
    $("without").textContent = `Add to Project makes it an item V equips. Without Equipment-EX it takes the place of ${it.baseWords}.`;
  }
  $("refit").hidden = !s.spots.find((x) => x.id === s!.spot)?.round;
  const other = body === "female" ? "Male" : "Female";
  $("match").textContent = `Match on ${other}`;
  $("match").title = `Puts it in the same place on the ${other.toLowerCase()} body, as near to the skin`;
  $<HTMLButtonElement>("undo").disabled = !s.undo || busy;
  $<HTMLButtonElement>("redo").disabled = !s.redo || busy;
  $("pause").hidden = still;
  $("pause").textContent = paused ? "Play" : "Pause";
  const why = s.clips.find((x) => x.clip === $<HTMLSelectElement>("pose").value)?.why;
  $("why").textContent = still ? "The handles work on the standing doll." : `${why ? `${why[0].toUpperCase()}${why.slice(1)}. ` : ""}Stand still to move it.`;
  const st = $("status");
  st.replaceChildren();
  if (s.busy) st.append(el("span", "spinner"), el("span", "", s.busy));
  else if (s.error ?? loadError) st.append(el("span", "error", s.error ?? loadError));
  else if (on) {
    const lines = [s.skin[body] ? `${s.skin[body]![0].toUpperCase()}${s.skin[body]!.slice(1)}.` : "", s.outOfDate ? "The model changed since it was placed: look at it, or Start Over." : "", ...s.notes.filter((n) => !n.startsWith(body === "female" ? "Male:" : "Female:")).map((n) => n.replace(/^(Fem|M)ale: /, ""))].filter(Boolean);
    st.append(...lines.map((l) => el("div", "", l)));
  } else st.append(el("span", "", "Pick where it is worn to put it on V."));
}

const setBody = (b: Body) => {
  if (b === body || !s?.dolls[b]) return;
  body = b;
  keep();
  void load();
};
$("female").onclick = () => setBody("female");
$("male").onclick = () => setBody("male");
$("spot").onchange = () => vscode.postMessage({ type: "spot", spot: $<HTMLSelectElement>("spot").value });
const mode = (m: "translate" | "rotate" | "scale") => { handles.setMode(m); draw(); };
$("move").onclick = () => mode("translate");
$("turn").onclick = () => mode("rotate");
$("resize").onclick = () => mode("scale");
const axes = () => { handles.setSpace(handles.space === "local" ? "world" : "local"); draw(); };
$("axes").onclick = axes;
$("mirror").onclick = () => vscode.postMessage({ type: "mirror" });
$("match").onclick = () => vscode.postMessage({ type: "match", from: body });
$("refit").onclick = () => vscode.postMessage({ type: "refit", body });
$("again").onclick = () => s?.spot && vscode.postMessage({ type: "spot", spot: s.spot });
for (const [id, key] of [["name", "title"], ["about", "description"], ["slot", "slot"]]) $(id).onchange = (e) => vscode.postMessage({ type: "item", [key]: (e.target as HTMLInputElement).value });
$("off").onclick = () => vscode.postMessage({ type: "off" });
$("undo").onclick = () => vscode.postMessage({ type: "undo" });
$("redo").onclick = () => vscode.postMessage({ type: "redo" });
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-by]")) b.onclick = (e) => {
  const [what, by] = b.dataset.by!.split(":"), step = Number(by) * (e.shiftKey ? 5 : 1);
  vscode.postMessage({ type: "change", body, change: { [what]: step } });
};
document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b || b.disabled) return;
  b.classList.add("hit");
  setTimeout(() => b.classList.remove("hit"), 100);
}, true);
// Shift held: even steps of 15 degrees and 5 mm.
const snap = (on: boolean) => {
  handles.setRotationSnap(on ? Math.PI / 12 : null);
  handles.setTranslationSnap(on ? 0.005 : null);
};
addEventListener("keyup", (e) => { if (e.key === "Shift") snap(false); });
addEventListener("blur", () => snap(false));
addEventListener("keydown", (e) => {
  if (e.key === "Shift") snap(true);
  const t = e.target as HTMLElement, typing = t.matches("input, select, textarea");
  if ((e.ctrlKey || e.metaKey) && !typing) {
    const k = e.key.toLowerCase();
    if (k === "z" || k === "y") {
      e.preventDefault();
      vscode.postMessage({ type: k === "y" || e.shiftKey ? "redo" : "undo" });
    }
    return;
  }
  if (typing || e.altKey || e.ctrlKey) return;
  const act: Record<string, () => void> = { w: () => mode("translate"), e: () => mode("rotate"), r: () => mode("scale"), q: axes, f: () => look("close"), a: () => look("whole") };
  act[e.key.toLowerCase()]?.();
});
addEventListener("message", (e: MessageEvent<{ type: string; state?: State; look?: boolean; body?: Body }>) => {
  if (e.data.type !== "state" || !e.data.state) return;
  const was = s?.spot, first = !s;
  s = e.data.state;
  if (!s.dolls[body]) body = s.dolls.female ? "female" : s.dolls.male ? "male" : body;
  place();
  draw();
  void load().then(() => { if (!first && s?.spot && s.spot !== was) look("close"); });
});

// ---- each frame ------------------------------------------------------------------------------------------------------------
const box = $("view");
const fit = () => {
  const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
new ResizeObserver(fit).observe(box);
fit();
const clock = new THREE.Clock(), follow = new THREE.Matrix4(), before = new THREE.Vector3(), after = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.1, clock.getDelta());
  if (shown) {
    prop.getWorldPosition(before);
    if (!paused && !standing()) shown.mixer.update(dt);
    shown.root.updateMatrixWorld(true);
    const name = s?.spots.find((x) => x.id === s!.spot)?.bone, bone = name ? shown.bones.get(name) : undefined, rest = name ? shown.rest.get(name) : undefined;
    if (bone && rest && !standing()) follow.multiplyMatrices(bone.matrixWorld, rest);
    else follow.identity();
    holder.matrix.copy(follow);
    holder.updateMatrixWorld(true);
    // Looking close at it, the view goes along with the arm, and back with it when V stands still again. On its way
    // there, the place it is going to does.
    const [aim, eye] = glide ? glide.to : [orbit.target, camera.position];
    if (prop.visible && eye.distanceTo(before) < 1.2) {
      prop.getWorldPosition(after);
      after.sub(before);
      eye.add(after);
      aim.add(after);
    }
  }
  if (glide) {
    const t = Math.min(1, (performance.now() - glide.at) / 350), k = 1 - (1 - t) ** 3;
    orbit.target.lerpVectors(glide.from[0], glide.to[0], k);
    camera.position.lerpVectors(glide.from[1], glide.to[1], k);
    if (t === 1) glide = undefined;
  }
  orbit.update();
  renderer.render(scene, camera);
});
vscode.postMessage({ type: "ready" });
