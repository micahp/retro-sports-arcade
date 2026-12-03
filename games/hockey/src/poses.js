// Hockey adapter for Gridiron's sprite-stack body (web/stack/, copied unmodified
// from gridiron-physics@49c4000). It adds a stick and skate blades to the body
// and authors hockey actions on Gridiron's skeleton. Nothing in web/stack/ is
// edited: this file only pushes parts and actions into the exported PARTS and
// ACTIONS objects before anything bakes.
//
// Gridiron's body has no world-space props except its hard-coded football
// (ballPart). A part's shape only sees its own joint frame, so the stick is
// solved here in body space for each pose (top hand to blade on the ice) and
// handed to the part through a module variable. That hook is the main adapter
// cost and the first thing to generalise if the stack becomes shared tech.
// (Since the render branch: the stick is no longer a baked part. It is drawn per frame in world space
// from stickOf, the same geometry the physics uses; see render.js.)
import { PARTS, PAL, sdRoundBox, BAKE } from '../vendor/stack/body.js';
import { ACTIONS } from '../vendor/stack/actions.js';
import { fk, D, sampleKeys, apply } from '../vendor/stack/skeleton.js';
import { solveArmToPoint, gripPoint } from './ik.js';
// Bake footprint: with the stick drawn separately, only the body bakes. Falls stretch the arms past the
// vendor default (1.15 m: fall frames 7-9 clipped); 1.3 m clears every frame (tests/poses.test.mjs).
BAKE.half = 1.3;

const deg = (a) => a.map((x) => (typeof x === 'number' ? x * D : x));
const at = (J, n, c) => { const o = J[n].R, p = J[n].p; return [p[0] + o[0] * c[0] + o[1] * c[1] + o[2] * c[2], p[1] + o[3] * c[0] + o[4] * c[1] + o[5] * c[2], p[2] + o[6] * c[0] + o[7] * c[1] + o[8] * c[2]]; };
const SOLE = -0.125, BLADE_HALF = 0.15;
/** Lowest point of the skate blades in FK body space: where the ice is for this pose. */
export function groundY(J) {
  let y = 1e9;
  for (const a of ['anR', 'anL']) for (const x of [-BLADE_HALF + 0.05, BLADE_HALF + 0.05]) y = Math.min(y, at(J, a, [x, SOLE, 0])[1]);
  return y;
}

// Stick geometry per pose, in body space: top hand T, blade heel H, blade toe E, ice level g.
// THIS IS THE PHYSICS STICK: the sim's puck-contact point (bladeOf) is the midpoint of H and E, and
// the renderer draws exactly this geometry as a separate world-space mesh (render.js), so the drawn
// blade is where the physics blade is. It is not baked into the player sprite any more (the bake's
// +-1.15 m footprint cut the blade off). Known issue, left for a separate mechanics change: the blade
// is bent sideways off the shaft (a real stick is planar, blade continuing the shaft's line); fixing
// it moves the contact point, so it needs its own paired-seed experiment.
export function stickOf(J, s) {
  const T = at(J, 'wrL', [0.02, -0.07, 0]);
  const g = groundY(J);
  let B;
  if (s.blade === 'drop') {
    // dropped stick lies on the real floor (the lowest body point), not at skate height
    let floor = 1e9; for (const k in J) if (k[0] !== '_') floor = Math.min(floor, J[k].p[1] - 0.1);
    B = [T[0] + 0.9, floor + 0.02, T[2] + 0.7];
  }
  else B = [s.blade[0], g + (s.blade[1] === 'ice' ? 0.03 : s.blade[1]), s.blade[2]];
  // shaft length is fixed: slide the heel along the hand-to-target line
  const L = 1.5, d = [B[0] - T[0], B[1] - T[1], B[2] - T[2]], dl = Math.hypot(...d) || 1;
  const H = s.blade === 'drop' ? B : [T[0] + d[0] / dl * Math.min(L, dl), T[1] + d[1] / dl * Math.min(L, dl), T[2] + d[2] / dl * Math.min(L, dl)];
  const hx = d[0] / dl, hz = d[2] / dl, side = [hz, 0, -hx];
  const sl = Math.hypot(side[0], side[2]) || 1;
  const E = [H[0] - side[0] / sl * 0.3, H[1] + 0.01, H[2] - side[2] / sl * 0.3];
  // PLANAR blade (correctness fix, engine.blade = 'planar'): a stick is planar, so the blade continues the
  // shaft line from the heel, toe away from the player, 0.27 m long. The legacy E points back toward the
  // player (about -0.29 m along the facing in every action); see tests/blade.test.mjs.
  const sh = [H[0] - T[0], H[2] - T[2]], shl = Math.hypot(sh[0], sh[1]) || 1;
  const Ep0 = [H[0] + sh[0] / shl * 0.27, H[1] + 0.01, H[2] + sh[1] / shl * 0.27];
  // H0 / E0: the physics names (the drawn stick is the physics stick since the render branch)
  return { T, H, E, H0: H, E0: E, Ep0, g };
}

// skate blades under the boots
for (const an of ['anR', 'anL']) {
  PARTS.push({
    prio: 2, thin: true, joint: an, bounds: [[-0.14, -0.15, -0.03], [0.24, -0.06, 0.03]],
    sdf: (p) => sdRoundBox(p, [0.05, SOLE + 0.025, 0], [BLADE_HALF, 0.022, 0.007], 0.006),
    mat: () => PAL.MASK,
  });
}

/** Attach the stick for one pose and return the pose (called inside each action fn). */
function withStick(pose, s) { pose._stick = s; return pose; }

// ---------------------------------------------------------------- poses
const UPPER = {
  spine: deg([10, 0, 0]), chest: deg([6, 0, 0]), neck: deg([-30, 0, 0]), head: deg([-8, 0, 0]),
  shL: deg([62, 22, 10]), elL: 70 * D, wrL: deg([10, 0]), gripL: 0.9,
  shR: deg([40, 12, 0]), elR: 30 * D, wrR: deg([0, 0]), gripR: 0.9,
};
const ON_ICE = { blade: [0.85, 'ice', 0.25] };

function skate(ph) {
  const leg = (q) => {
    const push = Math.max(0, Math.sin(q * Math.PI * 2));       // 0..1 while this leg pushes out
    const rec = Math.max(0, -Math.sin(q * Math.PI * 2));       // 0..1 while it swings back under
    return { hip: deg([62 - 46 * push + 10 * rec, 6 + 30 * push, -6 * push]), kn: (84 - 52 * push + 14 * rec) * D };
  };
  const R = leg(ph), L = leg(ph + 0.5), sw = Math.sin(ph * Math.PI * 2);
  return withStick({
    ...UPPER,
    root: { pitch: 34 * D, roll: 5 * D * sw, yaw: 4 * D * sw, lift: 0, x: 0, z: -0.05 * sw },
    chest: deg([6, 0, -8 * sw]), shL: deg([62 + 6 * sw, 22, 10]), shR: deg([40 - 8 * sw, 12, 0]),
    hipR: R.hip, knR: R.kn, hipL: L.hip, knL: L.kn, flatR: true, flatL: true,
  }, { blade: [0.85, 'ice', 0.25 - 0.08 * sw] });
}
function glide(ph) {
  const b = Math.sin(ph * Math.PI * 2) * 0.5 + 0.5;
  return withStick({
    ...UPPER,
    root: { pitch: (28 + 3 * b) * D, roll: 0, yaw: 0, lift: 0, x: 0, z: 0 },
    hipR: deg([52 + 4 * b, 9, 0]), knR: (70 + 6 * b) * D, hipL: deg([46 + 4 * b, 9, 0]), knL: (64 + 6 * b) * D, flatR: true, flatL: true,
  }, ON_ICE);
}
const stance = (o) => ({ ...UPPER, root: { pitch: 30 * D, roll: 0, yaw: 0, lift: 0, x: 0, z: 0 }, hipR: deg([50, 10, 0]), knR: 70 * D, hipL: deg([50, 10, 0]), knL: 70 * D, flatR: true, flatL: true, ...o });
const keysWithStick = (list, blades, extra = {}) => (t) => {
  const pose = sampleKeys(list, t, { base: stance({}) });
  // blade target: piecewise-linear over the same key times
  let i = 0; while (i < blades.length - 2 && t > blades[i + 1].t) i++;
  const a = blades[i], b = blades[i + 1], u = Math.max(0, Math.min(1, (t - a.t) / ((b.t - a.t) || 1)));
  const s = u * u * (3 - 2 * u);
  const y = (v) => (v === 'ice' ? 0.03 : v);
  return withStick(pose, { ...extra, blade: [a.b[0] + (b.b[0] - a.b[0]) * s, y(a.b[1]) + (y(b.b[1]) - y(a.b[1])) * s, a.b[2] + (b.b[2] - a.b[2]) * s] });
};

const SHOOT = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.45, root: { pitch: 26 * D }, chest: deg([4, 0, 38]), spine: deg([8, 0, 16]), shL: deg([96, 34, 10]), elL: 50 * D, shR: deg([20, 46, 0]), elR: 40 * D, hipR: deg([40, 16, 0]), knR: 62 * D, hipL: deg([58, 8, 0]), knL: 80 * D },
  { t: 0.62, root: { pitch: 36 * D }, chest: deg([8, 0, -6]), spine: deg([10, 0, -4]), shL: deg([60, 20, 10]), elL: 70 * D, shR: deg([56, 8, 0]), elR: 20 * D, hipR: deg([60, 8, 0]), knR: 82 * D, hipL: deg([40, 16, 0]), knL: 60 * D },
  { t: 1, root: { pitch: 22 * D }, chest: deg([2, 0, -30]), spine: deg([6, 0, -14]), shL: deg([70, 30, 10]), elL: 40 * D, shR: deg([110, 20, 0]), elR: 20 * D, hipR: deg([56, 8, 0]), knR: 76 * D, hipL: deg([36, 18, 0]), knL: 58 * D },
], [
  { t: 0, b: [0.85, 'ice', 0.25] }, { t: 0.45, b: [-0.55, 0.9, 0.75] }, { t: 0.62, b: [0.75, 'ice', 0.35] }, { t: 1, b: [1.0, 1.05, -0.35] },
]);
const CHECK = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.4, root: { pitch: 30 * D }, chest: deg([4, 0, 30]), shR: deg([30, 70, 0]), elR: 100 * D, shL: deg([50, 30, 10]), elL: 80 * D, hipR: deg([58, 18, 0]), knR: 84 * D, hipL: deg([40, 22, 0]), knL: 70 * D },
  { t: 0.6, root: { pitch: 38 * D }, chest: deg([6, 0, -24]), shR: deg([60, 64, 0]), elR: 70 * D, shL: deg([40, 20, 10]), elL: 70 * D, hipR: deg([30, 20, 0]), knR: 50 * D, hipL: deg([66, 14, 0]), knL: 90 * D },
  { t: 1, ...stance({}) },
], [{ t: 0, b: [0.85, 'ice', 0.25] }, { t: 0.5, b: [0.6, 0.35, 0.6] }, { t: 1, b: [0.85, 'ice', 0.25] }]);
const BRAKE = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.3, root: { pitch: 8 * D, yaw: 62 * D, roll: -14 * D }, chest: deg([10, 0, -40]), neck: deg([-24, 0, -40]), hipR: deg([66, 30, 0]), knR: 96 * D, hipL: deg([60, 26, 0]), knL: 92 * D },
  { t: 0.7, root: { pitch: 10 * D, yaw: 62 * D, roll: -10 * D }, chest: deg([10, 0, -40]), neck: deg([-24, 0, -40]), hipR: deg([62, 28, 0]), knR: 92 * D, hipL: deg([56, 24, 0]), knL: 88 * D },
  { t: 1, ...stance({}) },
], [{ t: 0, b: [0.85, 'ice', 0.25] }, { t: 1, b: [0.85, 'ice', 0.25] }]);

// slap shot: bigger, slower backswing over the shoulder
const SLAP = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.55, root: { pitch: 22 * D }, chest: deg([0, 0, 52]), spine: deg([6, 0, 22]), shL: deg([120, 40, 10]), elL: 30 * D, shR: deg([60, 60, 0]), elR: 30 * D, hipR: deg([36, 18, 0]), knR: 56 * D, hipL: deg([58, 8, 0]), knL: 80 * D },
  { t: 0.66, root: { pitch: 38 * D }, chest: deg([8, 0, -8]), spine: deg([10, 0, -6]), shL: deg([58, 20, 10]), elL: 60 * D, shR: deg([58, 8, 0]), elR: 14 * D, hipR: deg([62, 8, 0]), knR: 84 * D, hipL: deg([40, 16, 0]), knL: 60 * D },
  { t: 1, root: { pitch: 20 * D }, chest: deg([0, 0, -34]), spine: deg([4, 0, -16]), shL: deg([76, 34, 10]), elL: 30 * D, shR: deg([124, 22, 0]), elR: 14 * D, hipR: deg([56, 8, 0]), knR: 74 * D, hipL: deg([34, 18, 0]), knL: 56 * D },
], [
  { t: 0, b: [0.85, 'ice', 0.25] }, { t: 0.55, b: [-0.6, 1.5, 0.9] }, { t: 0.66, b: [0.8, 'ice', 0.4] }, { t: 1, b: [1.0, 1.4, -0.5] },
]);
// pass: short draw back and a low sweep through the puck
const PASS = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.4, chest: deg([6, 0, 22]), shL: deg([70, 26, 10]), shR: deg([30, 24, 0]) },
  { t: 0.6, chest: deg([6, 0, -10]), shL: deg([58, 20, 10]), shR: deg([50, 10, 0]) },
  { t: 1, ...stance({}), chest: deg([6, 0, -16]) },
], [{ t: 0, b: [0.85, 'ice', 0.25] }, { t: 0.4, b: [0.2, 'ice', 0.6] }, { t: 0.6, b: [0.85, 'ice', 0.3] }, { t: 1, b: [1.0, 0.12, -0.1] }]);

// a hockey fall: stumble forward, knees, then flat on the ice with the stick out
const PRONE = ACTIONS.prone.fn(0);
const FALL = keysWithStick([
  { t: 0, ...stance({}) },
  { t: 0.3, root: { pitch: 58 * D }, neck: deg([-40, 0, 0]), hipR: deg([70, 12, 0]), knR: 100 * D, hipL: deg([40, 12, 0]), knL: 70 * D, shR: deg([90, 20, 0]), elR: 30 * D, shL: deg([100, 20, 10]), elL: 30 * D },
  { t: 1, ...PRONE, shR: deg([150, 20, 0]), elR: 20 * D, shL: deg([150, 20, 10]), elL: 20 * D },
], [{ t: 0, b: [0.85, 'ice', 0.25] }, { t: 1, b: [1.6, 'ice', 0.1] }]);

// goalie: wide crouch with the paddle on the ice, butterfly drop, glove and blocker saves
const G_BASE = { ...UPPER, root: { pitch: 18 * D, roll: 0, yaw: 0, lift: 0, x: 0, z: 0 }, spine: deg([6, 0, 0]), chest: deg([4, 0, 0]), neck: deg([-16, 0, 0]),
  hipR: deg([48, 22, -10]), knR: 76 * D, hipL: deg([48, 22, -10]), knL: 76 * D, flatR: true, flatL: true,
  shL: deg([40, 46, 0]), elL: 70 * D, shR: deg([30, 30, 0]), elR: 40 * D };
const gStance = (ph) => { const b = Math.sin(ph * Math.PI * 2) * 0.5 + 0.5; return withStick({ ...G_BASE, knR: (74 + 4 * b) * D, knL: (74 + 4 * b) * D }, { goalie: true, blade: [0.55, 'ice', -0.05] }); };
const gKeys = (key, blade) => keysWithStick([{ t: 0, ...G_BASE }, { t: 0.35, ...G_BASE, ...key }, { t: 0.8, ...G_BASE, ...key }, { t: 1, ...G_BASE }], blade, { goalie: true });
const G_BUTTERFLY = gKeys({ root: { pitch: 10 * D }, hipR: deg([80, 52, -40]), knR: 128 * D, hipL: deg([80, 52, -40]), knL: 128 * D, flatR: false, flatL: false },
  [{ t: 0, b: [0.55, 'ice', -0.05] }, { t: 1, b: [0.55, 'ice', -0.05] }]);
const G_GLOVE = gKeys({ chest: deg([4, -14, 0]), shL: deg([60, 110, 0]), elL: 30 * D, hipL: deg([40, 34, 0]), knL: 60 * D },
  [{ t: 0, b: [0.55, 'ice', -0.05] }, { t: 1, b: [0.55, 'ice', -0.05] }]);
const G_BLOCKER = gKeys({ chest: deg([4, 14, 0]), shR: deg([40, 100, 0]), elR: 20 * D, hipR: deg([40, 34, 0]), knR: 60 * D },
  [{ t: 0, b: [0.55, 'ice', -0.05] }, { t: 0.4, b: [0.4, 0.5, 0.9] }, { t: 1, b: [0.55, 'ice', -0.05] }]);

export const HOCKEY = {
  hSkate: { loop: true, dur: 0.62, frames: 12, fn: skate },
  hGlide: { loop: true, dur: 1.6, frames: 4, fn: glide },
  hShoot: { dur: 0.5, frames: 10, fn: SHOOT, release: 0.6 },
  hSlap: { dur: 0.95, frames: 14, fn: SLAP, release: 0.62 },
  hPass: { dur: 0.32, frames: 8, fn: PASS, release: 0.55 },
  hCheck: { dur: 0.5, frames: 8, fn: CHECK, hit: 0.45 },
  hBrake: { dur: 0.45, frames: 6, fn: BRAKE },
  hFall: { dur: 0.9, frames: 10, fn: FALL },
  gStance: { loop: true, dur: 1.8, frames: 4, fn: gStance },
  gButterfly: { dur: 0.55, frames: 8, fn: G_BUTTERFLY },
  gGlove: { dur: 0.45, frames: 6, fn: G_GLOVE },
  gBlocker: { dur: 0.45, frames: 6, fn: G_BLOCKER },
};
export const HOCKEY_KEYS = Object.keys(HOCKEY);

// ---------------------------------------------------------------- the drawn stick (visual only)
// The physics stick above (stickOf) is not a real stick: it hangs from the top hand to a target spot, its
// length changes with the pose (0.75-1.5 m), the bottom hand is nowhere near it (about 0.55 m off) and the
// blade sticks out at 90 degrees pointing back at the skater. It stays exactly as it is, because the puck's
// contact point (sim.bladeOf) comes from it and every test and calibration depends on that point.
// What is DRAWN is a real stick, built per sprite frame:
//   - the blade lies flat along the shaft's heading, centred on the physics contact point (so the puck,
//     which sits at the contact point, is on the drawn blade);
//   - the shaft is rigid, HELD.shaft from the top hand to the heel;
//   - both arms are solved (src/ik.js) so the top hand holds the end of the shaft and the bottom hand
//     holds it HELD.grip further down. The sprite is baked from this held pose, so the hands in the
//     picture are on the stick.
// Goalies hold theirs in one hand (no bottom-hand solve); a fall drops the stick (left as authored).
// margin / stay / handTop / handW chosen by a sweep (top hand 1.00-1.05 m while skating, both hands within 0.02 m)
export const HELD = { shaft: 1.45, grip: 0.5, blade: 0.27, margin: 0.52, stay: 0.1, handTop: 1.05, handW: 6 };

// Physics contact point (body space, FK y) for a blade mode: the one place sim.bladeOf and the drawn stick
// agree on. 'legacy' / 'planar': the midpoint of the physics blade, as before. 'reach': legacy moved out
// to NHL 95's carry distance while the blade is on the ice. NHL 95 (ROM HotList, with-puck frames 331-402)
// carries the puck about 2.3 m ahead of a player whose collision radius is 8 units = 0.74 m; scaled to our
// 0.39 m skaters that is about 1.2 m ahead, centred. Legacy carries it 0.70 m ahead, 0.25 m to the side, which
// also forced the rigid drawn stick upright (top hand at head height). The shift fades out as the blade
// lifts (0.05 m -> 0.30 m), so wind-ups and follow-throughs keep their arcs. Goalies are not shifted.
export const REACH = { add: 0.5, center: 0.6, low: 0.05, high: 0.3 };
export function contactOf(stick, g, mode, goalie = false) {
  const E = mode === 'planar' ? stick.Ep0 : stick.E0;
  const m = [(stick.H0[0] + E[0]) / 2, (stick.H0[1] + E[1]) / 2, (stick.H0[2] + E[2]) / 2];
  if (mode === 'reach' && !goalie) {
    const w = Math.max(0, Math.min(1, 1 - (m[1] - g - REACH.low) / (REACH.high - REACH.low)));
    m[0] += REACH.add * w; m[2] *= 1 - REACH.center * w;
  }
  return m;
}
// the blade mode the sprites and drawn sticks are built for (the playable page's engine.blade)
export const DRAWN_BLADE = 'reach';
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], k: (a, s) => [a[0] * s, a[1] * s, a[2] * s], len: (a) => Math.hypot(a[0], a[1], a[2]) };
const unit = (a) => v3.k(a, 1 / (v3.len(a) || 1));
const heldCache = new Map();
export const clearHeld = () => heldCache.clear();   // after changing HELD (tuning scripts)
/** Held pose and drawn stick for action `name` at normalized time u (sprite-frame times). Body space. */
export function heldAt(name, u) {
  const key = name + ':' + u;
  if (heldCache.has(key)) return heldCache.get(key);
  const a = HOCKEY[name], pose = a.fn(u), J = fk(pose), s = stickOf(J, pose._stick), g = groundY(J);
  const C = contactOf(s, g, DRAWN_BLADE, !!pose._stick.goalie);   // = sim.bladeOf for a skater in DRAWN_BLADE mode
  let out;
  if (pose._stick.blade === 'drop') out = { pose, T: s.T, H: s.H, E: s.E, B: null, C, g, res: 0 };
  else {
    const goalie = !!pose._stick.goalie;
    const L = HELD.shaft * (goalie ? 0.85 : 1), REACH = 0.56;   // arm 0.29 + 0.26 m, grip a little short of full stretch
    const SL = J.shL.p, SR = J.shR.p;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const blade = (dir) => { const hd = unit([dir[0], 0, dir[2]]); return { H: v3.sub(C, v3.k(hd, HELD.blade / 2)), E: v3.add(C, v3.k(hd, HELD.blade / 2)) }; };
    // choose where the top hand goes: on a sphere of radius L around the heel, searched around the authored
    // hand direction. Cost: the top hand outside the left arm's reach, the bottom grip (0.3-0.8 m down the
    // shaft, nearest the right shoulder) outside the right arm's reach, and distance from the authored hand.
    let bl = blade(v3.sub(C, s.T)), best = null;
    for (let pass = 0; pass < 2; pass++) {
      const H = bl.H, d0 = unit(v3.sub(s.T, H));
      const e1 = unit(Math.abs(d0[1]) < 0.9 ? [-d0[2], 0, d0[0]] : [1, 0, 0]), e2 = [d0[1] * e1[2] - d0[2] * e1[1], d0[2] * e1[0] - d0[0] * e1[2], d0[0] * e1[1] - d0[1] * e1[0]];
      best = null;
      for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
        const a = i * 5 * D, b = j * 5 * D;
        const dir = unit(v3.add(v3.add(v3.k(d0, Math.cos(a) * Math.cos(b)), v3.k(e1, Math.sin(a) * Math.cos(b))), v3.k(e2, Math.sin(b))));
        const X = v3.add(H, v3.k(dir, L)), down = v3.k(dir, -1);
        const k = goalie ? 0 : Math.max(0.3, Math.min(0.8, dot(v3.sub(SR, X), down)));
        const Bp = v3.add(X, v3.k(down, k));
        // aim inside reach (HELD.margin): right at full stretch the arm solve can fold the wrong way.
        // A top hand above HELD.handTop (waist height) costs extra, so the stick is not held up at the chest.
        const cost = Math.max(0, v3.len(v3.sub(X, SL)) - HELD.margin) * 10 + (goalie ? 0 : Math.max(0, v3.len(v3.sub(Bp, SR)) - HELD.margin) * 10)
          + v3.len(v3.sub(X, s.T)) * HELD.stay + (goalie ? 0 : Math.abs(k - HELD.grip) * 0.1)
          + (goalie ? 0 : Math.max(0, X[1] - g - HELD.handTop) * HELD.handW);
        if (!best || cost < best.cost) best = { cost, X, dir, k };
      }
      bl = blade(v3.k(best.dir, -1));   // re-aim the blade along the chosen shaft, and search once more
    }
    const within = (S, X) => { const d = v3.sub(X, S), l = v3.len(d); return l <= REACH ? X : v3.add(S, v3.k(d, REACH / l)); };
    const rT = solveArmToPoint(pose, 'L', within(SL, best.X));
    let P = rT.pose, J2 = fk(P);
    const Tg = gripPoint(J2, 'L');
    const { H, E } = blade(v3.sub(C, Tg));   // final blade: along the shaft from where the top hand really is
    const u = unit(v3.sub(Tg, H)), T = v3.add(H, v3.k(u, L));    // the shaft: rigid, heel through the top hand
    let B = null, res = rT.residual;
    if (!goalie) {
      const down = v3.k(u, -1), dT = v3.len(v3.sub(Tg, H));
      const kMax = Math.min(0.8, dT - 0.05), k0 = Math.max(0.3, Math.min(kMax, dot(v3.sub(J2.shR.p, Tg), down)));
      // grip candidates along the shaft; keep the solve whose hand ends up closest to the shaft
      let bestR = null;
      for (const k of [k0, k0 - 0.1, k0 + 0.1, HELD.grip, 0.4, 0.6]) {
        if (k < 0.3 || k > kMax) continue;
        const r = solveArmToPoint(P, 'R', within(J2.shR.p, v3.add(Tg, v3.k(down, k))));
        const Bq = gripPoint(fk(r.pose), 'R'), w = v3.sub(Bq, Tg), along = dot(w, down);
        const off = v3.len(v3.sub(w, v3.k(down, along)));
        if (!bestR || off < bestR.off) bestR = { r, off };
      }
      P = bestR.r.pose; J2 = fk(P); B = gripPoint(J2, 'R');
      res = Math.max(res, bestR.off);
    }
    out = { pose: { ...P, _stick: pose._stick }, T, Tg, H, E, B, C, g, res };
  }
  heldCache.set(key, out);
  return out;
}
/** Sprite frame index for an action at time t (seconds), exactly as the renderer picks it. */
export function frameIndex(name, t) {
  const a = HOCKEY[name];
  return a.loop ? Math.floor(((t / a.dur) % 1 + 1) % 1 * a.frames) % a.frames : Math.min(a.frames - 1, Math.round(Math.min(1, t / a.dur) * (a.frames - 1)));
}
export const frameU = (name, i) => { const a = HOCKEY[name]; return a.loop ? i / a.frames : (a.frames === 1 ? 0 : i / (a.frames - 1)); };
// the sprites bake from the held pose (the bake samples fn at exactly the frameU times)
for (const [name, a] of Object.entries(HOCKEY)) ACTIONS[name] = { ...a, fn: (u) => heldAt(name, u).pose };

/** Pose of an action at time t (seconds) or loop phase, with its stick, in FK body space. */
export function poseAt(name, t) {
  const a = HOCKEY[name];
  const u = a.loop ? (((t / a.dur) % 1) + 1) % 1 : Math.min(1, t / a.dur);
  const pose = a.fn(u);
  const J = fk(pose);
  return { J, stick: stickOf(J, pose._stick), g: groundY(J) };
}
export { at as jointPoint };
