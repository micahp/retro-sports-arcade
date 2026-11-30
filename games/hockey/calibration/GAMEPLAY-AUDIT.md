# Headless gameplay interaction audit
Baseline engine: 8003495. This is a diagnostic suite, not a calibration or a claim of playability. Run from repository root: `node games/hockey/calibration/run-gameplay-audit.mjs`. Output includes per-frame engine state and event traces, summary JSON and SVG trajectory sheets. No browser or rendering engine required. Compare changes using identical seeds and scenario inputs. The two movement modes share the current stick geometry; neither is an original NHL 95 replay.

Coverage: acceleration, coasting, reversal, 90-degree turn; matched poke attempts with facing toward/away, same carrier and puck geometry; ground pickup versus remote and elevated puck; stationary and moving loose puck pursuit; carried-puck position/velocity mismatch. The facing comparison changes only defender yaw; both poke cases must reach the real action gate. Poke success means puck knocked loose, not possession awarded.

Provisional behavioral gates (not empirical NHL measurements): unobstructed loose puck is recoverable, backwards/out-of-reach poke cannot succeed, pickup requires a compatible height and reach/contact action, no unexplained puck velocity/position disagreement, and stable steering without unintended oscillation. Measure against actual Genesis ROM scripted inputs when available. Add body checks, contested pickups, wall recovery, user control switch, 1v1 and 2v1 scenarios before declaring a gameplay milestone. Do not tune goal totals or change assertions merely to obtain passes. This suite intentionally records failures.

## First corrective experiment (parent 5775202)
Same audit, seed lists and fixture inputs, neutral ratings, 60 Hz. No score calibration. Three source changes: blade-aware loose puck approach with explicit facing in edges mode; grounded/reachable loose pickup and poke checks; latched reversal braking and travel-aligned facing during ordinary turns. All are enabled in the existing playable edges profile; the legacy movement mode deliberately retains its old chase algorithm. The contact gates apply in both movement modes on this experimental branch. The unchanged milestone branch remains the prior baseline.

| Case | Baseline | Candidate |
|---|---:|---:|
| Stationary loose puck (edges) | 0/8 | 8/8 |
| Moving loose puck (edges) | 0/8 | 8/8 |
| Forward contact poke (32) | 18 | 18 |
| Facing-away poke (32) | 18 | 0 |
| Ground pickup (32) | 32 | 32 |
| Remote pickup (32) | 32 | 0 |
| Elevated pickup (32) | 32 | 0 |
| Reversal clip changes | 12 | 2 |
| First reverse velocity, seconds | 0.650 | 0.417 |
| 90-degree turn max facing/travel mismatch | 53.4 deg | 0 deg |
| Reversal max facing/travel mismatch above 1.5 m/s | 8.65 deg | 86.42 deg (regression) |
| Max carry displacement/velocity mismatch | 7.2 m/s | 4.04 m/s |

The candidate passes all nine existing puck scenarios, but lane interception declines from 11/12 to 6/12 (minimum existing gate); off-lane 0/12 remains unchanged. A stricter .35 m intended-pass radius failed the moving reception fixture. Preserve the former 1.10 m intended-receiver planar assist for now rather than hiding the regression. Elevated captures still prohibited. The new .20 m general contact margin and .12 m height limit are provisional geometric gameplay allowances, not measured NHL95 parameters or swept physical collisions. No new poke animation/extension, body-check correction, carry model, or full-game verification. Reversal now stops properly but has an unresolved facing mismatch during acceleration in the new direction. Coasting unchanged. Legacy AI still fails both pursuit cases. No claim of playability or NHL equivalence. Next: reference-driven pivot and glide, moving pass reception without remote assist, body-check geometry, contested recovery and 1v1. Keep tests failing on unresolved metrics in the diagnostic summary, rather than treating them as success.
