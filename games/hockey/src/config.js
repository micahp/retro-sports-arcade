// Rink, rules and physics constants. SI units: metres, seconds, m/s.
// Rink markings follow standard North American dimensions (200 x 85 ft).
// Physics values are arcade-tuned: physically ordered (slap > wrist > pass,
// puck slows on ice, boards absorb energy) but chosen for readability at 60 fps.

const FT = 0.3048;
export const RINK = {
  hx: 100 * FT,            // half length, 30.48 m
  hz: 42.5 * FT,           // half width, 12.95 m
  corner: 28 * FT,         // corner radius, 8.53 m
  goalX: (100 - 11) * FT,  // goal line, 11 ft from the end boards
  blueX: 25 * FT,          // blue lines, 25 ft either side of centre
  mouth: 3 * FT,           // half the goal mouth (6 ft wide)
  crossbar: 4 * FT,        // 1.22 m
  netDepth: 3.67 * FT,     // 1.12 m
  crease: 6 * FT,          // crease radius
  centreR: 15 * FT,
  dotX: (100 - 31) * FT,   // end-zone faceoff dots, 20 ft out from the goal line
  dotZ: 22 * FT,
  nzDotX: 20 * FT,         // neutral-zone dots, 5 ft inside the blue lines
  boardH: 42 / 12 * FT,
};

export const PUCK = {
  radius: 0.0381,
  iceDecel: 0.9,           // m/s^2 sliding friction (arcade: real ice is lower, passes would never die)
  drag: 0.05,              // 1/s
  gravity: 9.81,
  boardRest: 0.6, boardTan: 0.85,
  postR: 0.03, postRest: 0.55,
  bodyR: 0.36, bodyRest: 0.25,  // loose puck hitting a skater's body
  maxControl: 19,          // fastest puck a skater can settle on the stick
  receiveReach: 0.75,      // stick reach for a pickup, from the blade
  settle: 0.09,            // seconds to draw a received puck onto the blade (no snapping)
};

export const SHOT = {
  wrist: { speed: 25, lift: [0.2, 3.0], spread: 0.45, windup: 0.5, release: 0.6 },
  slap: { speed: 35, lift: [0.0, 4.0], spread: 0.9, windup: 0.95, release: 0.62 },
  pass: { min: 11, max: 19, lead: true },
};

export const SKATE = {
  max: 9.0, carryFactor: 0.92, accel: 6.5, brake: 15, glide: 0.6, lateral: 14,
  turnRate: 7, bodyR: 0.39, mass: 90,
  checkMinSpeed: 3.2,      // closing speed needed to knock a skater down
  checkReach: 1.35, pokeReach: 1.7,
};

// Penalties. Minor = 2:00 of a 20-minute period. 'proportional' scales it with the period
// length (18 s in a 3-minute period); 'fixed' keeps 2:00 of game clock whatever the period.
// The infraction chances are UNTUNED placeholders: they say how often contact of each kind
// is called, and must be calibrated against power-play opportunities per game, not guessed.
export const PENALTY = {
  enabled: true, minorSec: 120, scale: 'proportional', maxServing: 2,
  chargingSpeed: 7.5,                // closing speed (m/s) above which a hit can be charging
  chance: { hooking: 0.10, interference: 0.35, charging: 0.25, boarding: 0.30 },
};

export const GOALIE = { lateral: 4.5, depthMin: 0.5, depthMax: 1.4, body: 0.3, reach: 0.34, react: 0.22, catchSpeed: 27 };

// engine.feel = 'nhl95': controls and goalie modelled on NHL 95's input code (research/nhl95-reference-study,
// genesis-src input95.asm / skate95.asm / control95.asm). 'legacy' (the default) leaves all of this unused.
export const FEEL95 = {
  stopDecel: 9,            // m/s^2 with the stick released: NHL 95 brakes on a neutral pad (dostop); legacy glides at 0.6
  shot: {
    tapMax: 0.25,          // SHOOT released before this is a wrist shot; held longer winds up a slap shot
    full: 0.8,             // hold time for a full-power slap shot (NHL 95 builds power while the button is held)
    auto: 1.2,             // a held slap shot fires by itself (NHL 95 auto-releases the wind-up)
    wristSpeed: 26, slapMin: 28, slapMax: 38,
    aimZ: 0.78,            // stick fully sideways aims this far from the middle of the mouth (half-width 0.914 m)
    heights: [0.12, 0.55, 1.0],   // puck height at the goal line: stick back = low, neutral = mid, toward the net = high
    errZ: { wrist: 0.12, slap: 0.22 }, errY: { wrist: 0.1, slap: 0.18 },
  },
  burst: { time: 0.6, top: 1.2, accel: 1.8, cost: 0.4, regen: 0.15 },   // speed burst (NHL 95's C button), costs energy
  checkMinSpeed: 4.5,      // a body check needs real closing speed (legacy 3.2): skate or burst into him
  // aim error grows with distance beyond errNear metres (a point shot misses the net more than a slot shot)
  errNear: 8,
  aiErr: 2.2,              // AI shooters' aim error, as a multiple of the player's (the AI has no stick to aim with)
  // goalie: he reacts after `react` s, then moves a pad, glove or blocker at `limb` m/s, up to the zone's reach.
  // cover = body + that reach (at least minReach: he is already square to the shooter); P(save) = 1 / (1 + exp((miss distance - cover) / soft)). Zones by puck height.
  goalie: { react: 0.1, limb: 3.5, soft: 0.155, minReach: 0.19, low: { body: 0.492, reach: 0.4 }, mid: { body: 0.512, reach: 0.4 }, high: { body: 0.482, reach: 0.42 } },
};
// Engine the playable page uses (tests and calibration keep the legacy defaults unless they ask for this).
export const PLAY_ENGINE = { feel: 'nhl95', skating: 'rated', roster: 'spread', blade: 'reach' };

// Game formats. Roles listed per side; 'G' is the goalie.
export const LINEUPS = {
  0: [],
  5: ['LW', 'C', 'RW', 'LD', 'RD'],
  4: ['LW', 'C', 'LD', 'RD'],
  3: ['C', 'RW', 'LD'],
  6: ['LW', 'C', 'RW', 'LD', 'RD', 'X'],   // extra attacker, goalie pulled
};
export const MODES = {
  // NHL 95 rules profile (manual p. 6-7; emulator pilot, research/nhl95-reference-study/STUDY.md §3a):
  // period length is only the clock, so events accumulate with play (no compression); a minor is a fixed
  // 2:00 of game clock at any period length; regular-season OT is one 10-minute 5-on-5 sudden-death
  // period, and a game still tied after it is a tie (no shootout).
  nhl95: { label: 'NHL 95 rules', skaters: [5, 5], periods: 3, periodSec: 600, periodOptions: [300, 600, 1200], ot: 'ot95', goalies: [true, true], penalties: true, penaltyScale: 'fixed' },
  ot95: { label: 'Overtime 5 on 5', banner: 'OVERTIME', skaters: [5, 5], periods: 1, periodSec: 600, suddenDeath: true, goalies: [true, true], penaltyScale: 'fixed', keepBox: true },   // same 5 on 5: penalties carry into OT
  regulation: { label: 'Regulation 5 on 5', skaters: [5, 5], periods: 3, periodSec: 180, ot: 'ot3', goalies: [true, true], penalties: true },
  ot3: { label: 'Overtime 3 on 3', banner: 'OVERTIME 3 ON 3', skaters: [3, 3], periods: 1, periodSec: 300, suddenDeath: true, then: 'shootout', goalies: [true, true] },
  pp: { label: 'Power play 5 on 4', skaters: [5, 4], periods: 1, periodSec: 120, goalies: [true, true], penalties: true },
  en: { label: 'Empty net 6 on 5', skaters: [6, 5], periods: 1, periodSec: 90, goalies: [false, true] },
  shootout: { label: 'Shootout', shootout: true, rounds: 3 },
  lab: { label: 'Puck lab', skaters: [0, 0], periods: 1, periodSec: 9999, goalies: [false, false], lab: true },
};
