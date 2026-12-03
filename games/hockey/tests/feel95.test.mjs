// engine.feel = 'nhl95' (the playable page's engine): each control, through the same input object the page sends.
import { createGame, step, DT } from '../src/sim.js';
import { RINK, FEEL95, PLAY_ENGINE } from '../src/config.js';
let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) fail++; };
const base = { active: true, x: 0, z: 0 };
const sp = (u) => Math.hypot(u.vx, u.vz);

// the user alone on the ice (everyone else benched and parked), facing +x, attacking +x
function alone(seed, engine = PLAY_ENGINE) {
  const S = createGame('regulation', seed, { auto: false, engine });
  for (let i = 0; i < 70; i++) step(S, {});
  const u = S.user;
  for (const p of S.skaters) if (p !== u) { p.benched = true; p.x = 0; p.z = p.team ? -12 : 12; p.vx = p.vz = 0; }
  Object.assign(u, { x: -13.5, z: 0, vx: 0, vz: 0, yaw: 0, one: null, down: 0, cool: 0 });
  Object.assign(S.puck, { owner: null, x: 0, y: 0, z: 2000, vx: 0, vy: 0, vz: 0, lock: 9, settle: 0 });
  return { S, u };
}
const run = (S, n, inp) => { for (let i = 0; i < n; i++) step(S, inp); };
// press SHOOT with the puck, hold `hold` s with the stick at (ax, az), release; follow the puck to the goal line
function shoot(seed, hold, ax = 0, az = 0) {
  const { S, u } = alone(seed);
  Object.assign(u, { x: RINK.goalX - 9 });
  Object.assign(S.puck, { owner: u, x: u.x + 0.9, z: 0, lock: 0 });
  const inp = { ...base, x: ax, z: az };
  step(S, { ...inp, shootDown: true });
  const windOnPress = !!(u.one && u.one.wind);
  let n = 1, firedWhileHeld = false;
  for (; n < Math.round(hold / DT); n++) { step(S, inp); if (!S.puck.owner) firedWhileHeld = true; }
  step(S, { ...inp, shootUp: true });
  let after = null, at = null;
  for (let i = 1; i < 200 && !at; i++) {
    const prev = { y: S.puck.y, z: S.puck.z };
    step(S, base);
    if (after === null && !S.puck.owner) after = i * DT;
    if (S.puck.x >= RINK.goalX) at = prev;   // the goal logic zeroes y on the crossing step: read the step before
  }
  const sh = S.log.find((e) => e.type === 'shot');
  return { sh, windOnPress, firedWhileHeld, releaseToPuck: after, at };
}

{ const r = shoot('tap', 0.05);
  check(r.windOnPress, 'SHOOT press starts the wind-up at once (not on release)');
  check(r.sh && r.sh.kind === 'wrist' && r.releaseToPuck <= 0.1, `tap: wrist shot, puck leaves ${r.releaseToPuck && r.releaseToPuck.toFixed(2)} s after release (legacy 0.30 s)`); }
{ const half = shoot('half', 0.5), full = shoot('full', 0.85);
  check(half.sh.kind === 'slap' && full.sh.kind === 'slap' && full.sh.speed > half.sh.speed + 3 && full.sh.speed >= FEEL95.shot.slapMax - 0.1, `hold builds slap power: 0.5 s ${half.sh.speed} m/s, 0.85 s ${full.sh.speed} m/s`);
  check(full.releaseToPuck <= 0.1, `held slap leaves ${full.releaseToPuck.toFixed(2)} s after release`); }
{ const r = shoot('auto', 2.0);
  check(r.firedWhileHeld, `a slap held past ${FEEL95.shot.auto} s fires by itself`); }
{ const right = shoot('aimR', 0.05, 0, 1), left = shoot('aimL', 0.05, 0, -1), mid = shoot('aimM', 0.05, 0, 0);
  check(right.at.z > 0.5 && left.at.z < -0.5 && Math.abs(mid.at.z) < 0.25, `stick sideways aims: right z=${right.at.z.toFixed(2)}, left ${left.at.z.toFixed(2)}, neutral ${mid.at.z.toFixed(2)} at the goal line`); }
{ const hi = shoot('hi', 0.05, 1, 0), lo = shoot('lo', 0.05, -1, 0), mid = shoot('mid', 0.05, 0, 0), slapHi = shoot('shi', 0.85, 1, 0);
  check(hi.at.y > 0.8 && hi.at.y < RINK.crossbar && lo.at.y < 0.3 && mid.at.y > 0.35 && mid.at.y < 0.8, `stick toward the net goes high: high ${hi.at.y.toFixed(2)} m, neutral ${mid.at.y.toFixed(2)}, back ${lo.at.y.toFixed(2)} (crossbar ${RINK.crossbar.toFixed(2)})`);
  check(slapHi.at.y > 0.8 && slapHi.at.y < RINK.crossbar, `a slap shot can go high too: ${slapHi.at.y.toFixed(2)} m`); }
{ // stick released at speed
  const go = (engine) => { const { S, u } = alone('stop', engine); run(S, 120, { ...base, x: 1 }); const v0 = sp(u), x0 = u.x; let t = 0; while (sp(u) > 0.05 && t < 6) { step(S, base); t += DT; } return { v0, t, m: u.x - x0 }; };
  const n = go(PLAY_ENGINE), l = go({});
  check(n.t < 1.5 && n.m < 7, `let go of the stick at ${n.v0.toFixed(1)} m/s: stops in ${n.t.toFixed(2)} s, ${n.m.toFixed(1)} m (legacy: still moving after ${l.t.toFixed(0)} s, ${l.m.toFixed(0)} m)`); }
{ // burst
  const { S, u } = alone('burst');
  run(S, 120, { ...base, x: 1 }); const cruise = sp(u);
  step(S, { ...base, x: 1, burst: true }); const e1 = u.energy;
  let peak = 0; for (let i = 0; i < 40; i++) { step(S, { ...base, x: 1 }); peak = Math.max(peak, sp(u)); }
  check(peak > cruise * 1.15, `BURST: ${cruise.toFixed(2)} -> ${peak.toFixed(2)} m/s`);
  check(e1 < 1 - FEEL95.burst.cost + 0.05, `BURST costs energy (${e1.toFixed(2)} left)`);
  u.energy = 0.1; const t0 = u.burstT; step(S, { ...base, x: 1, burst: true });
  check(u.burstT <= t0, 'no BURST without enough energy');
}
{ // full auto game on the play engine
  const S = createGame('regulation', 'feel-full', { auto: true, engine: PLAY_ENGINE });
  for (let i = 0; i < 60 * 60 * 30 && S.phase !== 'final'; i++) step(S, {});
  const goals = S.log.filter((e) => e.type === 'goal').length;
  check(S.phase === 'final' && goals === S.score[0] + S.score[1], `a full game on the play engine reaches the final (${S.score.join('-')}, ${S.stats[0].shots + S.stats[1].shots} shots)`);
}
console.log(fail ? `${fail} feel check(s) failed` : 'all feel checks pass');
process.exitCode = fail ? 1 : 0;
