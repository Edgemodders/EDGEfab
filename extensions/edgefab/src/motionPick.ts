// Add Motion... on a Desk prop or a part's row (docs/plan.md, "Simple motion", MOb): what moves, the loop, then one list
// with EDGEfab's own proposal ready to take and each setting a pick away. The settings are core/propMotion.ts's. With the
// prop open in REDcode's 3D view, what is picked plays there at once, each choice as it is gone over (MOc).

import * as vscode from "vscode";
import { addMotion, describeMotions, motionWords, removeMotion, AxisWords, PivotWords, type Axis, type MotionDraft, type MotionKind, type MotionTarget, type PivotPlace, type PropMotion } from "./core";

type Pick<T> = vscode.QuickPickItem & { value: T };

const KindWords: Record<MotionKind, { label: string; icon: string; what: string }> = {
  spin: { label: "Spin", icon: "sync", what: "Turns round and round" },
  swing: { label: "Swing", icon: "arrow-swap", what: "Turns a little one way and back" },
  bob: { label: "Bob", icon: "arrow-both", what: "Floats up and down" },
  slide: { label: "Slide", icon: "arrow-right", what: "Moves one way and back" },
};

const metres = (n: number) => (n >= 1 ? `${n.toFixed(2)} m` : `${Math.round(n * 100)} cm`);
const seconds = (m: PropMotion) => (m.kind === "spin" ? 360 / m.speed : 1 / m.speed);
const speedFor = (kind: MotionKind, s: number) => (kind === "spin" ? 360 / s : 1 / s);
const said = (list: PropMotion[]) => list.map(motionWords).join(" and ");

/** `over` hears each row the modder goes over, before they take one. */
const pick = <T>(items: Pick<T>[], title: string, over?: (value: T) => void) =>
  vscode.window.showQuickPick(items, { title: `EDGEfab: ${title}`, ignoreFocusOut: true, ...(over ? { onDidSelectItem: (item: Pick<T> | string) => void (typeof item !== "string" && over(item.value)) } : {}) });

/** The prop in REDcode's 3D view, where a motion shows as it is picked. */
export interface MotionView {
  isOpen(): boolean;
  open(): Promise<void>;
  /** Plays what is saved, with `draft` put with it when given. Never fails. */
  show(draft?: MotionDraft): void;
}
type Show = (m?: PropMotion) => void;

async function number(title: string, prompt: string, value: number, max: number): Promise<number | undefined> {
  const got = await vscode.window.showInputBox({
    title: `EDGEfab: ${title}`,
    prompt,
    value: String(Number(value.toFixed(2))),
    ignoreFocusOut: true,
    validateInput: (v) => (Number(v) > 0 && Number(v) <= max ? undefined : `A number above 0, up to ${max}.`),
  });
  return got === undefined ? undefined : Number(got);
}

async function askSpeed(m: PropMotion, show: Show): Promise<number | undefined> {
  const what = m.kind === "spin" ? "a turn" : "there and back";
  const got = await pick(
    [
      ...[["Very slow", 16], ["Slow", 8], ["Medium", 4], ["Fast", 2], ["Very fast", 0.5]].map(([label, s]) => ({ label: String(label), description: `${what} every ${s} s`, value: Number(s) })),
      { label: "Other...", description: "in seconds", value: 0 },
    ],
    "how fast?",
    (s) => s && show({ ...m, speed: speedFor(m.kind, s) }),
  );
  if (!got) return undefined;
  const s = got.value || (await number("how fast?", `Seconds for ${what}`, seconds(m), 600));
  return s ? speedFor(m.kind, s) : undefined;
}

async function askFar(m: PropMotion, show: Show): Promise<number | undefined> {
  const over = (v: number) => v && show({ ...m, amount: v });
  if (m.kind === "swing") {
    const got = await pick([5, 10, 20, 45, 90].map((v) => ({ label: `${v}°`, description: "each way", value: v })).concat({ label: "Other...", description: "in degrees", value: 0 }), "how far does it swing?", over);
    return got && (got.value || (await number("how far does it swing?", "Degrees each way", m.amount ?? 15, 179)));
  }
  const got = await pick([0.05, 0.1, 0.25, 0.5, 1].map((v) => ({ label: metres(v), description: "each way from where it rests", value: v })).concat({ label: "Other...", description: "in metres", value: 0 }), "how far does it move?", over);
  return got && (got.value || (await number("how far does it move?", "Metres each way from where it rests", m.amount ?? 0.1, 100)));
}

async function askPivot(target: MotionTarget, now: PropMotion, show: Show): Promise<PivotPlace | [number, number, number] | undefined> {
  const at = Array.isArray(now.pivot) ? (now.pivot as number[]) : undefined;
  const got = await pick<PivotPlace | "point">(
    [
      ...(Object.entries(PivotWords) as [PivotPlace, string][]).filter(([k]) => k !== "hub" || target.part).map(([value, label]) => ({ label, value })),
      { label: "A point...", description: "in metres from the prop's foot", value: "point" as const },
    ],
    "what does it turn about?",
    (v) => v !== "point" && show({ ...now, pivot: v }),
  );
  if (!got) return undefined;
  if (got.value !== "point") return got.value;
  const text = await vscode.window.showInputBox({
    title: "EDGEfab: the point it turns about",
    prompt: "Three numbers in metres from the prop's foot: side to side (its own left is +), front to back (its front is +), up",
    value: (at ?? [0, 0, 1]).map((v) => Number(v.toFixed(3))).join(", "),
    ignoreFocusOut: true,
    validateInput: (v) => (/^\s*-?[\d.]+\s*[, ]\s*-?[\d.]+\s*[, ]\s*-?[\d.]+\s*$/.test(v) && v.split(/[, ]+/).filter(Boolean).every((n) => Number.isFinite(Number(n))) ? undefined : "Three numbers, such as 0, 0.1, 2.2"),
  });
  return text ? (text.trim().split(/[, ]+/).filter(Boolean).map(Number) as [number, number, number]) : undefined;
}

/** Answers what was set, in plain words, or undefined when the modder stopped. */
export async function motionOnDesk(prop: { folder: string; title: string; material?: string; version: string; view?: MotionView }): Promise<{ words: string; off?: boolean } | undefined> {
  try {
    return await pickMotion(prop);
  } finally {
    prop.view?.show(); // what is saved now: the motion just added, or as it was when the modder stopped
  }
}

async function pickMotion(prop: { folder: string; title: string; material?: string; version: string; view?: MotionView }): Promise<{ words: string; off?: boolean } | undefined> {
  const d = await describeMotions(prop.folder);
  let target: MotionTarget | undefined = prop.material ? (d.parts.find((p) => p.material === prop.material) ?? d.whole) : undefined;
  if (!target && !d.parts.length) target = d.whole;
  if (!target) {
    const row = (t: MotionTarget, label: string): Pick<MotionTarget> => ({ label, description: t.motions.length ? said(t.motions) : `${metres(t.size[2])} tall`, value: t });
    const got = await pick([row(d.whole, "The whole prop"), { label: "Or one part", kind: vscode.QuickPickItemKind.Separator, value: d.whole }, ...d.parts.map((p) => row(p, p.part!))], `what of ${prop.title} moves?`);
    if (!got) return undefined;
    target = got.value;
  }
  if (target.part && d.partsCant) {
    void vscode.window.showInformationMessage(`EDGEfab: ${d.partsCant}`);
    return undefined;
  }
  const who = target.part ?? prop.title;
  const show: Show = (motion) => prop.view?.show({ material: target.part ? target.material : undefined, motion });
  const startOf = (k: MotionKind): PropMotion => ({ ...(target.motions.find((x) => x.kind === k) ?? target.proposed[k]) });
  const kind = await pick<MotionKind | "off">(
    [
      ...(Object.keys(KindWords) as MotionKind[]).map((k) => {
        const now = target.motions.find((m) => m.kind === k);
        return { label: `$(${KindWords[k].icon}) ${KindWords[k].label}`, description: now ? `now: ${motionWords(now)}` : KindWords[k].what, value: k };
      }),
      ...(target.motions.length ? [{ label: "$(discard) Take its motion off", description: said(target.motions), value: "off" as const }] : []),
    ],
    target.motions.length ? `how does ${who} move? Another kind goes with the one it has` : `how does ${who} move?`,
    (k) => show(k === "off" ? undefined : startOf(k)),
  );
  if (!kind) return undefined;
  if (kind.value === "off") {
    removeMotion({ item: prop.folder, part: target.part, version: prop.version });
    return { words: `${who} stands still again`, off: true };
  }
  let m = startOf(kind.value);
  const turns = m.kind === "spin" || m.kind === "swing";
  for (;;) {
    type Step = "add" | "axis" | "speed" | "far" | "pivot" | "reverse" | "see";
    show(m);
    const step = await pick<Step>(
      [
        { label: "$(check) Add it", detail: `${who} ${motionWords(m)}`, value: "add" },
        ...(prop.view && !prop.view.isOpen() ? [{ label: "$(eye) See it in 3D", description: "it moves there as you pick", value: "see" as const }] : []),
        { label: "Or change", kind: vscode.QuickPickItemKind.Separator, value: "add" },
        { label: "Direction...", description: AxisWords[m.kind][m.axis ?? target.proposed[m.kind].axis!], value: "axis" },
        { label: "Speed...", description: `${m.kind === "spin" ? "a turn" : "there and back"} every ${Number(seconds(m).toFixed(2))} s`, value: "speed" },
        ...(m.kind === "spin" ? [] : [{ label: "How far...", description: m.kind === "swing" ? `${m.amount}° each way` : `${metres(m.amount ?? 0)} each way`, value: "far" as const }]),
        ...(turns ? [{ label: "Turns about...", description: Array.isArray(m.pivot) ? `the point ${m.pivot.map((v) => Number(v.toFixed(2))).join(", ")} m` : PivotWords[m.pivot ?? "middle"], value: "pivot" as const }] : []),
        ...(m.kind === "spin" ? [{ label: "The other way round", description: m.reverse ? "on" : "off", value: "reverse" as const }] : []),
      ],
      `${KindWords[m.kind].label.toLowerCase()} ${who}`,
    );
    if (!step) return undefined;
    if (step.value === "add") break;
    if (step.value === "see") await prop.view?.open();
    if (step.value === "reverse") m = { ...m, reverse: !m.reverse };
    if (step.value === "axis") {
      const axis = await pick((Object.entries(AxisWords[m.kind]) as [Axis, string][]).map(([value, words]) => ({ label: words[0].toUpperCase() + words.slice(1), description: value === target.proposed[m.kind].axis ? "proposed from its shape" : undefined, value })), "which way?", (axis) => show({ ...m, axis }));
      if (axis) m = { ...m, axis: axis.value };
    }
    if (step.value === "speed") m = { ...m, speed: (await askSpeed(m, show)) ?? m.speed };
    if (step.value === "far") m = { ...m, amount: (await askFar(m, show)) ?? m.amount };
    if (step.value === "pivot") m = { ...m, pivot: (await askPivot(target, m, show)) ?? m.pivot };
  }
  const r = await addMotion({ item: prop.folder, part: target.part, motion: { ...m, reverse: m.reverse ?? false }, version: prop.version });
  return { words: `${who} ${said(r.motions)}` };
}
