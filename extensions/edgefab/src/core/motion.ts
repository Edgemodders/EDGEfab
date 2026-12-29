// Simple motion (docs/plan.md, "Simple motion"): a prop, or one part of it, that spins, swings, bobs or slides forever
// with no skeleton and no animation clip. The game's own fans, wind turbines and holograms do it this way: a
// gameTransformAnimatorComponent on the entity plays a looping timeline by itself, and the moving mesh is bound to it
// by name. Kinds, speeds and amounts read as EDGEspace's `motion` does (its docs/design.md), so a level's object and a
// prop say the same thing.
export type Vec3 = [number, number, number];

export type MotionKind = "spin" | "swing" | "bob" | "slide";
export type Axis = "X" | "Y" | "Z";

/** One looping motion, in the game's axes (Z up, Y the prop's front to back, X its side to side). */
export interface Motion {
  kind: MotionKind;
  /** What it turns about, or moves along. Default: Z for spin and bob, Y for swing, X for slide. */
  axis?: Axis;
  /** spin: degrees a second. The others: times a second, there and back. */
  speed: number;
  /** swing: degrees to each side. bob and slide: metres to each side of where it rests. Not used by spin. */
  amount?: number;
  /** The other way round. */
  reverse?: boolean;
}

export const MotionDefaults: Record<MotionKind, Required<Omit<Motion, "reverse">>> = {
  spin: { kind: "spin", axis: "Z", speed: 45, amount: 0 },
  swing: { kind: "swing", axis: "Y", speed: 0.25, amount: 20 },
  bob: { kind: "bob", axis: "Z", speed: 0.25, amount: 0.15 },
  slide: { kind: "slide", axis: "X", speed: 0.2, amount: 0.5 },
};

/** One mesh of a moving prop. */
export interface Piece {
  mesh: string;
  name: string;
  appearance?: string;
  /** Where its pivot sits in the prop, in metres. Default: the prop's origin. */
  at?: Vec3;
  /** Its pivot inside its own mesh: what it turns about. For a part cut from a whole prop, the same as `at`. */
  pivot?: Vec3;
  /** Its motions, the outermost first: a bob then a spin is a thing that turns while it floats. None: it stands still. */
  motions?: Motion[];
}

type Json = any;
const cn = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const v3 = (a: Vec3) => ({ $type: "Vector3", X: a[0], Y: a[1], Z: a[2] });
const fixed = (v: number) => ({ $type: "FixedPoint", Bits: Math.round(v * 131072) });
export const placed = (p: Vec3 = [0, 0, 0]): Json => ({
  $type: "WorldTransform",
  Orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 },
  Position: { $type: "WorldPosition", x: fixed(p[0]), y: fixed(p[1]), z: fixed(p[2]) },
});

/** Refuses a motion the game couldn't play, in plain words. */
export function readMotion(m: Motion): Required<Motion> {
  const d = MotionDefaults[m.kind];
  if (!d) throw new Error(`"${m.kind}" isn't a motion EDGEfab knows: spin, swing, bob or slide.`);
  const speed = m.speed ?? d.speed;
  const amount = m.amount ?? d.amount;
  if (!(speed > 0) || !Number.isFinite(speed)) throw new Error("The speed must be more than 0. For the other way round, use reverse.");
  if (m.kind !== "spin" && (!(amount > 0) || !Number.isFinite(amount))) throw new Error(`A ${m.kind} needs an amount more than 0.`);
  if (m.kind === "swing" && amount >= 180) throw new Error("A swing goes less than 180 degrees to each side. To go all the way round, use spin.");
  return { kind: m.kind, axis: m.axis ?? d.axis, speed, amount, reverse: m.reverse ?? false };
}

/** The timeline's items: when each starts, how long it takes, and what it does. */
function timeline(motion: Motion, handle: () => string): Json[] {
  const m = readMotion(motion);
  const ease = (transition: string, type: string) => ({
    HandleId: handle(),
    Data: { $type: "gameTransformAnimation_Movement_PredefinedFunction", function: { $type: "EasingFunction", easingType: type, transitionType: transition } },
  });
  const item = (startTime: number, duration: number, data: Json) => ({ $type: "gameTransformAnimationTrackItem", startTime, duration, impl: { HandleId: handle(), Data: data } });
  if (m.kind === "spin")
    return [item(0, 360 / m.speed, { $type: "gameTransformAnimation_RotateOnAxis", axis: m.axis, movement: ease("EET_Linear", "EET_In"), numberOfFullRotations: 1, reverseDirection: m.reverse ? 1 : 0, startAngle: 0 })];
  // There and back, half the time each, slowing down at both ends.
  const half = 1 / m.speed / 2;
  const first = m.reverse ? 1 : -1;
  const ends = [first, -first];
  if (m.kind === "swing")
    return ends.map((from, i) =>
      item(i * half, half, { $type: "gameTransformAnimation_RotateOnAxis", axis: m.axis, movement: ease("EET_Sine", "EET_InOut"), numberOfFullRotations: (2 * m.amount) / 360, reverseDirection: from > 0 ? 1 : 0, startAngle: from * m.amount }),
    );
  const along = (v: number): Vec3 => [m.axis === "X" ? v : 0, m.axis === "Y" ? v : 0, m.axis === "Z" ? v : 0];
  const place = (v: number) => ({ HandleId: handle(), Data: { $type: "gameTransformAnimation_Position_InitialPosition", offset: v3(along(v)), offsetInWorldSpace: 0 } });
  return ends.map((from, i) =>
    item(i * half, half, {
      $type: "gameTransformAnimation_Move",
      movement: ease("EET_Sine", "EET_InOut"),
      startPositionEvaluator: place(from * m.amount),
      targetPositionEvaluator: place(-from * m.amount),
    }),
  );
}

const bindTo = (name: string, handle: () => string): Json => ({
  HandleId: handle(),
  Data: {
    $type: "entHardTransformBinding",
    bindName: cn(name),
    enableMask: { $type: "entTagMask", excludedTags: { $type: "redTagList", tags: [cn("NoBinding")] }, hardTags: { $type: "redTagList", tags: [] }, softTags: { $type: "redTagList", tags: [] } },
    enabled: 1,
    slotName: cn("None"),
  },
});

/**
 * The components of one piece: an animator per motion, each carried by the one before it, and the mesh carried by the
 * last, moved so that its pivot sits on it. What nothing carries is carried by `root`, the entity's still first
 * component. `handle` and `id` give numbers unused in the entity; `mesh` makes the entity's kind of mesh component.
 */
export function pieceComponents(piece: Piece, use: { root: string; handle: () => string; id: () => string; mesh: (piece: Piece, extra: Json) => Json }): Json[] {
  const at = piece.at ?? [0, 0, 0];
  const pivot = piece.pivot ?? [0, 0, 0];
  const motions = piece.motions ?? [];
  if (!motions.length) return [use.mesh(piece, { localTransform: placed([at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]]), parentTransform: bindTo(use.root, use.handle) })];
  const out: Json[] = [];
  let carrier = use.root;
  motions.forEach((motion, i) => {
    const name = `${piece.name}_motion${motions.length > 1 ? `_${i + 1}` : ""}`;
    out.push({
      $type: "gameTransformAnimatorComponent",
      animations: [{
        $type: "gameTransformAnimationDefinition",
        autoStart: 1, autoStartDelay: 0, looping: 1, name: cn(motion.kind.toUpperCase()), reverse: 0, timeScale: 1, timesToPlay: 1,
        timeline: { $type: "gameTransformAnimationTimeline", items: timeline(motion, use.handle) },
      }],
      id: use.id(),
      isReplicable: 0,
      localTransform: placed(i ? undefined : at),
      name: cn(name),
      parentTransform: bindTo(carrier, use.handle),
    });
    carrier = name;
  });
  out.push(use.mesh(piece, { localTransform: placed([-pivot[0], -pivot[1], -pivot[2]]), parentTransform: bindTo(carrier, use.handle) }));
  return out;
}

/** A motion in plain words, for a row or a message. */
export function motionWords(motion: Motion): string {
  const m = readMotion(motion);
  const n = (v: number) => String(Number(v.toFixed(2)));
  const every = `every ${n(1 / m.speed)} s`;
  if (m.kind === "spin") return `spins about ${m.axis}, once every ${n(360 / m.speed)} s${m.reverse ? ", the other way" : ""}`;
  if (m.kind === "swing") return `swings ${n(m.amount)}° to each side, ${every}`;
  return `${m.kind === "bob" ? "bobs" : "slides"} ${n(m.amount * 100)} cm each way, ${every}`;
}
