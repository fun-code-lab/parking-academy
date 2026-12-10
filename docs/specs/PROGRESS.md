# Progress

Last updated: 2026-12-09 by Claude Code during P7.S5

## Phases
| Phase | Status | Done / Total |
|---|---|---|
| P0 Scaffolding | DONE | 3/3 |
| P1 Simulation core | DONE | 6/6 |
| P2 Driving in the browser | DONE | 3/3 |
| P3 Collisions, parking, catalogue | DONE | 4/4 |
| P4 Reference manoeuvres | DONE | 3/3 |
| P5 Attempts, evaluation, modes | DONE | 5/5 |
| P6 Learning UI | DONE | 7/7 |
| P7 First-person 3D view | DONE | 5/5 |

## Subtasks
| ID | Title | Status | Depends on | Tests (pass/total) | Commit | Notes |
|---|---|---|---|---|---|---|
| P0.S1 | Vite + TypeScript project, lint and unit test harness | DONE | â€” | 2/2 | | Acceptance checks passed; validated changes in working tree |
| P0.S2 | Playwright E2E harness | DONE | P0.S1 | 3/3 | | Unit and Chromium E2E checks passed in the host terminal |
| P0.S3 | Continuous integration | DONE | P0.S2 | 1/1 | | P0 clean install, lint, unit, build and Chromium checks passed locally |
| P1.S1 | Math utilities and configuration | DONE | P0.S3 | 33/33 | | Targeted 33/33; full unit suite 37/37; lint and build passed. No E2E or manual checks required for this subtask. |
| P1.S2 | Steering model | DONE | P1.S1 | 9/9 | | Targeted 9/9; full unit suite 46/46; lint and build passed. No E2E or manual checks required for this subtask. |
| P1.S3 | Longitudinal control and transmission | DONE | P1.S1 | 12/12 | | Targeted 12/12; full unit suite 58/58; lint and build passed. No E2E or manual checks required for this subtask. |
| P1.S4 | Kinematic bicycle integration | DONE | P1.S1 | 15/15 | | Targeted 15/15; full unit suite 73/73; lint and build passed. No E2E or manual checks required for this subtask. |
| P1.S5 | Simulation step and determinism | DONE | P1.S2, P1.S3, P1.S4 | 7/7 | | Targeted simulation + boundary 8/8; full unit suite 80/80; lint and build passed. No E2E or manual checks required for this subtask. |
| P1.S6 | Scenario model, mirror transform, first template | DONE | P1.S1 | 8/8 |  | Host build and Playwright suite passed; see host-e2e log |
| P2.S1 | Keyboard input | DONE | P1.S5 | 15/15 | | Targeted 15/15; full unit suite 103/103; lint and build passed. No E2E required for this subtask; no manual checks performed. Validated changes left in working tree. |
| P2.S2 | Top-down Canvas renderer | DONE | P1.S6, P1.S4 | 16/16 | | Targeted 16/16; full unit suite 119/119; lint and build passed. Both required resolutions verified by geometry tests. No E2E required for this subtask; no manual visual checks performed. Validated changes left in working tree. |
| P2.S3 | Game loop, session, HUD and test hooks | DONE | P2.S1, P2.S2 | 16/16 |  | Host build and Playwright suite passed; see host-e2e log |
| P3.S1 | Collision world and response | DONE | P1.S5, P1.S6 | 20/20 | | Collision tests 19/19 plus session integration 1/1; targeted suites 29/29; full unit suite 154/154; lint and build passed. No E2E required for this subtask; no manual checks performed. Validated changes left in working tree. |
| P3.S2 | Parking validation | DONE | P3.S1 | 19/19 | | Targeted parking tests 19/19; full unit suite 173/173; lint and build passed. No E2E required for this subtask; no manual checks performed. Validated changes left in working tree. |
| P3.S3 | Remaining templates and the 10-variant catalogue | DONE | P1.S6 | 25/25 | | New catalogue/template tests 25/25; targeted scenario suites 33/33; full unit suite 198/198; lint and production build passed. No E2E gate required for this non-phase-ending subtask; no manual checks performed. Validated changes left in working tree. |
| P3.S4 | Collision, invasion and parked feedback in the browser | DONE | P3.S1, P3.S2, P2.S3 | 6/18 |  | Host build and Playwright suite passed; see host-e2e log |
| P4.S1 | Script runner and key events | DONE | P3.S2, P3.S3 | 15/15 | | Targeted runner/registry tests 15/15; full unit suite 219/219; lint and production build passed. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P4.S2 | Perpendicular reference scripts | DONE | P4.S1 | 18/18 | | Targeted script/caption tests 18/18; full unit suite 237/237; lint and production build passed. Four variants park collision-free within 0.15 m and 2 degrees. Start refinements and wider forward approach documented in DECISIONS #42. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P4.S3 | Parallel and angled reference scripts | DONE | P4.S1 | 25/27 |  | Host build and Playwright suite passed; see host-e2e log |
| P5.S1 | Attempt recorder and metrics | DONE | P4.S1 | 32/32 | | Targeted tests 32/32; full unit suite 294/294; lint and production build passed. Exact replay and steering-event order/type validated for all ten references. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P5.S2 | Evaluation outcome and score | DONE | P5.S1 | 19/19 | | Targeted tests 19/19; full unit suite 313/313; lint and production build passed. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P5.S3 | Diagnosis engine | DONE | P5.S1 | 31/31 | | Targeted diagnosis and bilingual message tests 31/31; full unit suite 344/344; lint and production build passed. All ten reference attempts diagnose cleanly. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P5.S4 | Guidance engine and guidance steps | DONE | P4.S2, P4.S3 | 43/43 | | Targeted guidance and bilingual hint tests 43/43; full unit suite 387/387; lint and production build passed. All ten references visit every step in order without corrective hints and finish at the final hint. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P5.S5 | Mode rules and attempt lifecycle | DONE | P5.S2, P5.S3, P5.S4, P3.S4 | 57/61 |  | Host build and Playwright suite passed; see host-e2e log |
| P6.S1 | Internationalisation | DONE | P5.S5 | 10/10 | | New i18n/HUD tests 10/10; targeted i18n/HUD suites 22/22; full unit suite 422/422; lint and production build passed. No E2E gate required; no manual checks performed. Validated changes left in working tree. |
| P6.S2 | Menus, settings and persistence | DONE | P6.S1 | 21/21 | | Targeted tests 21/21; full unit suite 443/443; lint and production build passed. No E2E gate required; no E2E or manual checks performed. Validated changes left unstaged and uncommitted. |
| P6.S3 | Guided overlays and practice warnings | DONE | P6.S1 | 10/10 | | New overlay/HUD tests 10/10; targeted suites 16/16; full unit suite 453/453; lint and production build passed. No E2E gate required; no E2E or manual checks performed. Validated changes left unstaged and uncommitted. |
| P6.S4 | Results screen | DONE | P6.S1 | 4/4 | | Targeted results tests 4/4; router integration suites 9/9; full unit suite 457/457; lint and production build passed. No E2E gate required; no manual checks performed. Replay callback reserved for P6.S6. Changes left unstaged and uncommitted. |
| P6.S5 | Demo "Watch the manoeuvre" | DONE | P6.S2 | 8/9 |  | Host build and Playwright suite passed; see host-e2e log |
| P6.S6 | Replay of the attempt | DONE | P6.S2, P6.S4 | 4/5 |  | Host build and Playwright suite passed; see host-e2e log |
| P6.S7 | Full-flow E2E and user documentation | DONE | P6.S3, P6.S5, P6.S6 | 0/6 |  | Host build and Playwright suite passed; see host-e2e log |
| P7.S1 | 3D scene, driver camera and view toggle | DONE | P6.S7 | 8/8 | | Listed scene/camera/session tests plus view-switch tests 8/8; full unit suite 521/521; lint and build passed. Main chunk has no Three.js (lazy `renderer3d` chunk). Chromium smoke check and existing E2E suite (35/35) passed; see DECISIONS #58. Changes left unstaged and uncommitted. |
| P7.S2 | Interior: dashboard and steering wheel | DONE | P7.S1 | 3/3 | | Interior tests 3/3 (render3d 8/8); full unit suite 524/524; lint and build passed. See DECISIONS #59. Changes left unstaged. |
| P7.S3 | Mirrors | DONE | P7.S1 | 8/8 | | Mirror tests 6/6 plus view-switch and hook tests; full unit suite 532/532; lint and build passed. Main chunk has no Three.js. Chromium/SwiftShader smoke check passed (see DECISIONS #60). No E2E spec added (P7.S5). Changes left unstaged. |
| P7.S4 | Path prediction and rear camera | DONE | P7.S1 | 11/11 | | Listed predict (3) and rear-camera (2) tests plus 6 more (validation, camera pose/FOV, layers/mirroring, overlay layout, view-switch and hook probes) 11/11; full unit suite 543/543; lint and build passed. Guide lines all come from `predictPath`. Main chunk has no Three.js. Chromium/SwiftShader smoke check passed (see DECISIONS #61). No E2E spec added (P7.S5). Changes left unstaged. |
| P7.S5 | First-person E2E and performance | DONE | P7.S2, P7.S3, P7.S4 | 8/8 | | 3 unit tests plus 5 first-person E2E specs 8/8; full unit suite 546/546; lint and build passed; Playwright 40/40 (see DECISIONS #62). Manual ≥50 FPS desktop check at 1080p NOT yet measured; record it in DECISIONS #62. Changes left unstaged. |

The Commit column is optional.

Status legend: TODO Â· IN_PROGRESS Â· VERIFY_E2E Â· DONE Â· BLOCKED
