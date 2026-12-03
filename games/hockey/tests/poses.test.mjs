// Every hockey action bakes inside the sprite footprint, and the DRAWN stick is a real stick held by the sprite:
// rigid shaft (HELD.shaft), both hands on it, blade continuing the shaft, blade centred on the physics contact
// point. The physics stick (poseAt / sim.bladeOf) is not changed by any of this.
import { HOCKEY, poseAt, heldAt, frameU, HELD, DRAWN_BLADE } from '../src/poses.js';
const ROLE_G = { gStance: 1, gButterfly: 1, gGlove: 1, gBlocker: 1 };
import { ACTIONS } from '../vendor/stack/actions.js';
import { voxelize, BAKE } from '../vendor/stack/body.js';
import { bladeOf, stickWorld } from '../src/sim.js';
let fail = 0;
const bad = (...m) => { console.log('FAIL', ...m); fail++; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (v) => Math.hypot(...v);
const offSeg = (P, A, B) => { const d = sub(B, A), t = Math.max(0, Math.min(1, ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1] + (P[2] - A[2]) * d[2]) / (len(d) ** 2 || 1))); return len(sub(P, [A[0] + d[0] * t, A[1] + d[1] * t, A[2] + d[2] * t])); };
// bottom hand tolerance: on the shaft for every action except the slap wind-up's top frame and the fall
// (mid-fall the bottom hand lets go: up to 0.32 m off in frame 3)
const GRIP_TOL = { hSlap: 0.15, hFall: 0.35 };
let worstGrip = 0;
for (const [name, a] of Object.entries(HOCKEY)) {
  for (let i = 0; i < a.frames; i++) {
    const u = frameU(name, i);
    // the sprite bakes from the held pose: it must not touch the edge of the bake footprint
    const v = voxelize(ACTIONS[name].fn(u), 0.035);
    if (v.i0 === 0 || v.j0 === 0 || v.i0 + v.gx >= v.G || v.j0 + v.gz >= v.G) bad(name, i, `held pose touches the ${BAKE.half} m bake footprint edge`);
    const h = heldAt(name, u);
    const L = len(sub(h.H, h.T)), want = HELD.shaft * (h.B ? 1 : 0.85);
    if (Math.abs(L - want) > 1e-6) bad(name, i, 'shaft length', L.toFixed(3));
    if (offSeg(h.Tg, h.T, h.H) > 0.02) bad(name, i, 'top hand off the shaft', offSeg(h.Tg, h.T, h.H).toFixed(3));
    if (h.B) { const o = offSeg(h.B, h.T, h.H); if (!GRIP_TOL[name]) worstGrip = Math.max(worstGrip, o); if (o > (GRIP_TOL[name] ?? 0.03)) bad(name, i, 'bottom hand off the shaft', o.toFixed(3)); }
    // blade continues the shaft (top view)
    const sh = [h.H[0] - h.T[0], h.H[2] - h.T[2]], bl = [h.E[0] - h.H[0], h.E[2] - h.H[2]];
    const ang = Math.acos(Math.max(-1, Math.min(1, (sh[0] * bl[0] + sh[1] * bl[1]) / (Math.hypot(...sh) * Math.hypot(...bl) || 1)))) * 180 / Math.PI;
    if (Math.hypot(...sh) > 0.2 && ang > 2) bad(name, i, 'blade bent off the shaft line by', ang.toFixed(1), 'deg');
    // blade centre = physics contact at this frame's time, at several facings; Cp = bladeOf now
    for (const yaw of [0, 0.7, 2.4, -1.9]) {
      const t = (a.loop ? u + 1e-9 : u) * a.dur, p = { x: 3, z: -2, yaw, bladeMode: DRAWN_BLADE, isG: !!ROLE_G[name], act: a.loop ? name : 'hGlide', ph: a.loop ? u + 1e-9 : 0, one: a.loop ? null : { name, t } };
      const w = stickWorld(p), b = bladeOf(p);
      if (Math.hypot(w.C.x - b.x, w.C.y - b.y, w.C.z - b.z) > 1e-6) bad(name, i, 'drawn blade centre is not the physics contact point');
      if (w.Cp !== undefined && Math.hypot(w.Cp.x - b.x, w.Cp.z - b.z) > 1e-12) bad(name, i, 'Cp is not bladeOf');
    }
  }
}
// blade on the ice when the physics blade is: heel and toe at ice level while skating and gliding
for (const name of ['hGlide', 'hSkate']) {
  const p = { x: 0, z: 0, yaw: 0, act: name, ph: 0.3, one: null, bladeMode: DRAWN_BLADE }, w = stickWorld(p);
  if (!(Math.abs(w.H.y - 0.035) < 0.02 && Math.abs(w.E.y - 0.035) < 0.02)) bad(name, 'blade not flat on the ice: heel', w.H.y.toFixed(3), 'toe', w.E.y.toFixed(3));
}
// the physics stick is untouched: poseAt still uses the authored pose
{ const { stick } = poseAt('hGlide', 0); if (!stick.E0 || !stick.H0) bad('physics stick fields missing'); }
console.log(fail ? `${fail} pose failures` : `poses ok: ${Object.keys(HOCKEY).length} actions, footprint ${BAKE.half} m, drawn stick rigid ${HELD.shaft} m in both hands (worst bottom-hand gap ${worstGrip.toFixed(3)} m outside slap/fall), blade along the shaft, centred on the physics contact`);
process.exitCode = fail ? 1 : 0;
