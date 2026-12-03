# Rink '95: 5-on-5 hockey milestone

A playable arcade hockey game: regulation 5 on 5 with goalies, 3-on-3 sudden-death overtime and a shootout. It has puck physics that are tested on their own, passing, wrist and slap shots, body checks and poke checks, goalie saves and rebounds, and formation-based team AI. It uses one visual style: Gridiron's sprite stack, picked in `experiments/r0-renderer-test/`.

The mechanics are in the arcade-hockey genre. The teams (Harbor, Foundry), the art and the rink branding are original. **The physics are physically understandable but tuned for play:** a slap shot is faster than a wrist shot, which is faster than a pass; the puck slows on ice; the boards absorb energy; skaters have momentum and edge grip. The game is not a biomechanics simulation.

## Play

- **Phone or desktop:** `dist/rink95.html` is one self-contained file. It needs a `<!doctype html>` wrapper or the artifact viewer. Rebuild it with `npm run build`.
- **Development:** serve this folder (`python -m http.server`) and open `index.html`.

**Controls** (the page runs `PLAY_ENGINE`: `feel: 'nhl95'`, rated skating, spread roster):
- **With the puck:** PASS (J), and SHOOT (K). SHOOT starts the wind-up on press and shoots on release: a tap is a 26 m/s wrist shot that leaves 0.05 s after release; holding winds up a slap shot whose speed builds from 28 to 38 m/s over 0.8 s (the ring shows the power) and fires by itself at 1.2 s.
- **Aim:** the stick at release. Sideways picks how far toward a post; toward the net goes high (about 1.0 m at the goal line), neutral is mid (0.55 m), back is low (0.12 m). Letting go of the stick in the same instant as SHOOT keeps the aim it had.
- **Without the puck:** SWITCH (J) to the skater nearest the puck, and CHECK (K). A hit needs 4.5 m/s of closing speed; slow and close is a poke check.
- **BURST (L or Shift):** +20% top speed and +80% acceleration for 0.6 s; costs 40% energy, refills at 15%/s (the green ring).
- **Stopping:** let go of the stick (9 m/s² braking, about 1 s from top speed), or push it hard against your direction for a hockey stop.
- **Keyboard:** WASD or arrows, J, K, L. With a mouse and keyboard the key names show on the on-screen controls; on a phone they are hidden.

### `engine.feel = 'nhl95'` (config `FEEL95`)

Modelled on NHL 95's input code (wind-up on press, power while held, auto-release; brake on a neutral pad; C-button burst). The default engine (`feel: 'legacy'`) is unchanged: the same event logs and positions as `main` in all 7 configurations checked (regulation, a penalties game, NHL 95 rules, power play, 3-on-3, shootout, rated skating with rules).
- **Shots** are lofted so they reach the goal line at the aimed height, with an error that grows past 8 m. AI shooters pick a side and a height and have 2.2x the player's error.
- **Goalie:** reacts after 0.1 s, then moves a pad, glove or blocker at 3.5 m/s up to 0.4 m (at least 0.17 m: he is square to the shooter). Save probability is logistic in how far from him the puck passes, by height zone. A faster shot gives him less time, and a puck over the bar is left alone.
- **Measured** (`tests/feel95.test.mjs`; a set goalie, 150 shots per case): straight at him 1% goals, wrist to a slot corner 11–16% (low, mid, high), full slap high from the slot 29%, far side from the circle 7–10%, point slap 7%. The legacy engine on the same cases: straight 8%, slot corners 16–21%, slap 13%.
- **AI vs AI** (`npm run season -- 40 play`, with blade `reach`): save % on goal .907 (legacy engine .901), 7.3 goals and 94 shots per game (legacy 6.2 and 79), hits 13.7, longest dead puck 0.8 s. Share of attempts on goal is still 0.83 (NHL about 0.55). Player shot cases with `reach`: straight 1%, slot corners 12-13%, full slap high 31%, circle 6-10%, point 5%.
- Fixed along the way (nhl95 feel only): a body could push a loose puck into the net behind the goal line without a goal, where nobody could reach it; and with no glide the AI chaser stopped with its blade short of a loose puck. In 20 games, one stall lasted 163 s.

## Formats (`src/config.js` `MODES`, `LINEUPS`)

| Mode | Skaters | Notes |
|---|---|---|
| Regulation | 5 + G vs 5 + G | 3 × 3-minute periods; ends switch each period; tie → 3-on-3 OT → shootout |
| Overtime | 3 + G vs 3 + G | sudden death, then a shootout |
| Power play | 5 vs 4 | test format for manpower states |
| Empty net | 6 + 0 vs 5 + G | extra attacker, goalie pulled |
| Shootout | 1 vs G, alternating | best of 3, then sudden death |

Lineups are built from a skater count per side, so 4 on 4 and 5 on 3 are one config line each. Penalties that *create* those states are not implemented yet.

## What is tested (`npm test`, all passing)

**`tests/puck.test.mjs`: the puck on its own.** The same nine scenarios run in the in-game Puck Lab, which can replay each one on the rink.

| Scenario | Result |
|---|---|
| Free slide | 15 m/s stops after 8.8 s and 63 m; never speeds up between board hits |
| Board rebound | in at (10, 10) m/s, out at (7.8, −5.5): mirrored angle, energy lost |
| Corner wrap | a rimmed puck follows the curved boards round the corner (110 frames in contact) |
| Goal and crossbar | low through the mouth scores; over 1.22 m does not |
| Post | rings off the post and stays out (puck is sub-stepped so it can't tunnel through) |
| Net from behind | bounces off the back of the net, no goal |
| Lead pass | arrives on a teammate skating across at 6 m/s; largest unexplained puck jump 0.09 m |
| Interception | a defender in the lane picks it off 12 of 12 |
| Goalie | from 10 m: 100% saved at the goalie, 23% at the corner |

**`tests/match.test.mjs`: rules and formats.**
- The lineups are correct for all four formats.
- Full games reach the final horn, with the score equal to the goal events.
- Every goal is followed by a faceoff.
- A carried puck never moves more than 0.12 m per frame beyond the skater's own motion.
- Overtime is sudden death, and the shootout reaches a decision.

**`tests/controls.test.mjs`: every button through the real input path.**
- Tapping SHOOT gives a 25 m/s wrist shot; holding it gives a 35 m/s slap shot.
- A pass goes out and control follows it.
- SWITCH picks the skater nearest the puck.
- Stick up skates; reversing the stick at speed is a hockey stop.

**`tests/feel95.test.mjs`: the play engine's controls.** Wind-up on press; wrist shot 0.05 s after release; slap power builds with the hold and auto-releases; stick aims side and height (a high shot at 1.03 m under the 1.22 m bar); letting go of the stick stops the skater in under 1 s; BURST speeds up and costs energy; a full game reaches the final.

**`tests/poses.test.mjs`: the drawn stick is a real stick.** The physics stick (`stickOf`, used by `sim.bladeOf`) was never one: its length varied 0.75–1.5 m, the bottom hand was about 0.55 m off it, and the blade stuck out at 90° pointing back at the skater. It is kept unchanged, because the puck contact point and every test and calibration depend on it. What is drawn is built per sprite frame (`poses.heldAt`): a rigid 1.45 m shaft, the blade lying along the shaft and centred on the physics contact point (so a carried puck is on the drawn blade), and both arms solved with two-bone IK (`src/ik.js`, from the parked `wip/hermes-stick-rig`) so the top hand holds the end and the bottom hand holds it lower down. The sprites bake from these held poses. Every frame of every action is checked: constant shaft length, both hands on the shaft (worst gap 0.008 m; the slap shot's top frame and the fall are allowed more), blade along the shaft, blade centre = physics contact. Default-engine games are still identical to `main` (7 of 7 configurations). Still not right: facing straight up the screen, the leaning body hides the blade.

**`engine.blade = 'reach'` (the play engine): the puck sits where NHL 95 puts it.** NHL 95's stick contact is a per-frame hotspot (ROM `HotList` at $137B66, read by `GetHot`, middle95.asm:157). Over its with-puck frames (331-402) it carries the puck about 2.2 m ahead of a player whose collision radius is 8 units (0.74 m); scaled to our 0.39 m skaters that is 1.14 m (0.81-1.55) skating and 1.00 m gliding, centred. Legacy carried it 0.70 m ahead, which also forced a rigid 1.45 m drawn stick nearly upright with the top hand at head height. `reach` moves the contact 0.5 m out and toward the middle while the blade is on the ice (1.20 m ahead, 0.08-0.15 m to the side), fading out as the blade lifts; goalies are not moved. The drawn stick now has the top hand at 1.00-1.05 m (waist) while skating. Knock-on fixes in reach mode only: pickups measure to the stick line from 0.35 m ahead of the skates to the blade (measuring to the blade alone left a dead zone: a 94 s stall in a corner); the AI chaser aims at the same spot relative to the carrier as before (otherwise pokes +45%, hits -29%); the AI judges shots from the puck, not its body (otherwise twice as many shots from behind the goal line); a carried puck is kept inside the boards; the shot lift has a floor on flight time (a shot from the goal line went 2 km up). Paired 40 seeds against the legacy contact on the same engine, before the goalie retune: shots +17 and turnovers +23 per game (players control loose pucks better). The goalie was retuned for it. Figures: `E:\claude-work\stick-svgs\` (outside the repo).

**`npm run season`:** 10 full auto-played games, as a calibration report rather than a pass/fail test.

| | value | reference |
|---|---|---|
| goals per game | 9.0 | NHL about 6; arcade games run higher |
| save % on shots on goal | .859 | NHL about .905 |
| shots per game (attempts) | 82 | each game is 9 minutes of play |
| share of attempts on goal | 0.78 | NHL about 0.55: **too accurate** |
| pass completion | 0.73 | |
| hits per game | 18 | |
| posts per game | 3.6 | |
| longest dead puck | 0.7 s | before the fix, a board battle could deadlock for 27 s |

## Defects found and fixed while building this

- A slow loose puck got stuck in an endless deflection off the skaters next to it.
- A 50-50 puck could deadlock because each skater had only one pickup try.
- Fast pucks tunnelled through posts.
- Board friction compounded per substep and killed rims dead in the corners.
- The carried puck jumped up to 0.36 m in one frame on animation changes.
- The goalie saved 94% of shots on goal.

## Not done yet (next)

- **Rules:** offside, icing, penalties, line changes, and faceoff placement after offside or icing.
- **Gameplay:**
  - one-timers and deflection shots;
  - the AI passes rarely in the offensive zone and checks too often (about 200 attempts a game);
  - shots are too accurate (0.78 on goal);
  - the goalie has no glove or blocker hand rules beyond picking the animation.
- **Animation:**
  - The goalie uses the skater body with goalie poses; there are no pads or blocker models.
  - The team palette also colours the goalie.
  - Skating turns have no crossover animation.
- **Real playtests:** a structured comparison against arcade-hockey footage, and feel tests on real phones. Only headless and simulated checks have been run; nobody has played this with their hands yet.

## Layout

```
src/config.js     rink, rules, physics constants and game formats
src/puck.js       pure puck physics: friction, height, boards, posts, net, bodies, lead passes
src/sim.js        match flow, possession, shots, passes, checks, goalies, overtime, shootout
src/ai.js         role and formation targets by possession and zone, carrier and defender decisions
src/helpers.js    shared rule helpers
src/poses.js      hockey actions on Gridiron's skeleton (skate, glide, wrist, slap, pass, check, stop, fall, goalie stance and saves)
src/render.js     sprite-stack renderer, portrait camera, puck readability, debug overlays
src/scenarios.js  puck lab scenarios (shared by tests and the in-game lab)
src/main.js       loop, controls, menus, lab
vendor/           gridiron-physics web/stack + mesh/footlock @ 49c4000 (one import path changed), three.js r160
tests/            node tests; season.mjs calibration
build.py          bundles everything into dist/rink95.html
```
