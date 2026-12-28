# Parking Academy — Product and Technical Specification

Version 1.0 · 2026-12-09

## 1. Overview

Parking Academy is an educational browser game that teaches how to park a car.
The player drives a car with the keyboard arrow keys and practises the standard
parking manoeuvres taught at driving schools: perpendicular (*batería*),
parallel (*línea*) and angled (*oblicuo*).

Graphics are deliberately minimal. What matters is that the car behaves
coherently (front wheels steer, rear wheels follow, reversing inverts the
trajectory correctly) so that what the player learns transfers to a real car.

### 1.1 Goals

1. Teach when to steer left or right, and when to go forward or backward.
2. Make the difference between steering forward and steering in reverse visible.
3. Explain mistakes ("you started turning 0.8 m too late") instead of only
   saying "failed".
4. Run entirely offline in a desktop browser, with no backend.

### 1.2 Priorities

1. Didactic value. 2. Coherent vehicle behaviour. 3. Ease of control.
4. Visual clarity. 5. Implementation simplicity.

### 1.3 Out of scope

- Gamepads. (Touch driving on phones and tablets was added later, FR-30.)
- Traffic, pedestrians, weather, day/night.
- Engine, clutch, manual gearbox, tyre or suspension physics.
- Realistic sound (only synthesised sensor beeps and a collision thud).
- Backend, accounts, online leaderboards, analytics.
- External 3D models or image assets: everything is drawn from code.
- A geometric path planner. Reference manoeuvres are hand-written scripts from a
  fixed start pose (see DECISIONS #9).

## 2. Glossary

| Term | Meaning |
|---|---|
| Pose | Position of the rear-axle centre `(x, y)` in metres plus heading `θ` in radians |
| Steer angle `δ` | Angle of the (virtual, single) front wheel, positive = left |
| Gear | `D` (forward) or `R` (reverse) |
| Tick | One fixed simulation step of 1/60 s |
| InputFrame | Snapshot of the controls for one tick: `up, down, left, right, brake, center` |
| Scenario | Data describing a parking lot, obstacles, target spot, start pose and manoeuvre |
| Template | Right-hand version of a scenario; left variants are its mirror image |
| Reference script | Hand-written sequence of InputFrames that parks the car correctly from the start pose |
| Key event | Notable moment of a manoeuvre: gear change, start turning, counter-steer, straighten, stop |
| Attempt | One try of a scenario from start to end, recorded as InputFrames |
| Direction change | Switching gear between D and R while driving an attempt |

## 3. Functional requirements

Conventions: world units are metres, radians and seconds. World axes: `x` to
the right, `y` up (top-down view, counter-clockwise positive heading). The
renderer flips `y` for the screen.

### Vehicle and controls

**FR-1 Kinematic bicycle model.** The player car moves with a kinematic
bicycle model referenced to the rear axle:
`ẋ = v·cos θ`, `ẏ = v·sin θ`, `θ̇ = (v / L)·tan δ`, with `L` the wheelbase.
The update per tick uses the exact circular-arc solution when `|tan δ| > 1e-9`
and a straight line otherwise, so a constant steer angle produces a perfect
circle of radius `L / tan δ`. The car never slides sideways.
*Acceptance:* with `δ` constant and `v > 0` the rear axle returns to its start
after one full circle (error < 1 cm). Forward with left steer increases `θ`.
Reverse with left steer decreases `θ` and moves the rear axle to the car's left.
The front-axle path and rear-axle path differ (front radius
`√(R² + L²)` > rear radius `R`).

**FR-2 Steering.** Progressive steering with the left and right arrows.
- Holding Left/Right changes `δ` at a constant rate (default: full lock to full
  lock in 1.5 s), clamped to `±δmax` (default 35°).
- Releasing both keys **keeps** the current angle (as in a real car at
  manoeuvring speed). Holding both keys keeps the angle.
- Key `C` returns the wheel progressively to centre at the same rate. It works
  only in guided mode (FR-12).

**FR-3 Speed control.**
- Holding the arrow of the current gear accelerates (default 0.8 m/s²) up to
  the gear's speed limit (default D 6 km/h, R 4 km/h).
- With no pedal input the car coasts down (default 0.6 m/s²) to 0.
- Space brakes (default 3 m/s²) and overrides acceleration.
- Holding Up and Down together acts as a brake and never changes gear.
- Speeds below 0.01 m/s snap to exactly 0.

**FR-4 Transmission D/R with brake-and-change.**
- The car starts each attempt stopped in `D` with `δ = 0` unless the scenario
  says otherwise.
- Pressing the arrow opposite to the current gear while moving brakes
  (brake deceleration). When the speed reaches 0 the gear switches
  (`D↔R`) and, if the key is still held, the car starts accelerating in the new
  direction.
- Pressing the opposite arrow while stopped switches gear immediately.
- Every gear switch during an attempt counts as one direction change.

**FR-5 Keyboard handling.**
- Controls: ↑ D/forward, ↓ R/backward, ← steer left, → steer right, Space brake,
  `C` centre wheel (guided only), Esc pause/resume, `R` restart attempt,
  `V` toggle top-down / first-person view (from phase P7).
- Keys combine freely (e.g. ↓ + ← reverses while steering left).
- Arrow keys and Space never scroll the page (`preventDefault` while the game
  has focus).
- Keys held when the window loses focus are released (no stuck keys).
- Key state is sampled once per tick into an InputFrame.

### World

**FR-6 Top-down 2D rendering.** Canvas 2D drawing of: asphalt, white spot
lines, kerbs, parked cars (rectangles with a windscreen mark), the player car
(distinct colour, with the four wheels drawn and the front wheels rotated by
`δ`), and the target spot highlighted. The camera is fixed per scenario and
fits the scenario bounds to the canvas, keeping the aspect ratio.

**FR-7 HUD.** Speed in km/h (one decimal), gear `D`/`R`, steering indicator
(wheel icon rotated by `δ × steeringRatio` plus a bar from −100 % to +100 %),
current mode, scenario name, attempt timer, collision counter, Pause and
Restart buttons. The HUD never covers the target spot.

**FR-8 Collisions.**
- Player car, parked cars and fixed obstacles (kerbs, walls, poles) are
  oriented boxes (OBB); intersection uses the separating-axis theorem.
- Each tick the candidate pose is checked. If it intersects any obstacle the
  car keeps its previous pose, `v` becomes 0, a visual warning is shown and a
  collision event (with obstacle id) is recorded.
- A collision counts once per contact episode: a new collision is counted only
  after the car has separated from that obstacle.
- The car can always drive away in another direction. It can never pass
  through an obstacle.
- Painted lines are not obstacles.

**FR-9 Scenario catalogue.** Scenarios are data, not code. Ten variants:

| ID | Manoeuvre | Entry | Side |
|---|---|---|---|
| `perp-rev-right` / `perp-rev-left` | Perpendicular 90° | Reverse | Right / Left |
| `perp-fwd-right` / `perp-fwd-left` | Perpendicular 90° | Forward | Right / Left |
| `par-rev-right` / `par-rev-left` | Parallel | Reverse | Right / Left |
| `ang-fwd-right` / `ang-fwd-left` | Angled 45° | Forward | Right / Left |
| `ang-rev-right` / `ang-rev-left` | Angled 45° | Reverse | Right / Left |

- Only the five right-hand templates are written. Left variants are generated
  with a mirror transform: `(x, y) → (x, −y)`, `θ → −θ`, and Left↔Right in
  reference scripts.
- A scenario defines: id, i18n name key, bounds, spot geometry, obstacles,
  target spot, required final heading (nose towards the aisle for reverse
  entries, nose in for forward entries), start pose, manoeuvre type, guidance
  steps (FR-12), and an optional spot-type rule (parallel: kerb distance).
- Default geometry (configurable): perpendicular spot 2.5 × 5.0 m, aisle 6.0 m;
  parallel spot 6.0 × 2.4 m with a kerb, the parked cars 0.4 m from it; angled spot 45°, 2.5 m wide, 5.0 m deep,
  with a kerb behind the bays.
  Each target spot is bounded by parked cars on both sides (front and back for
  parallel).

**FR-10 Parking validation.** The car is parked when, at the same time:
- all four corners of the car are inside the target spot polygon grown by the
  position tolerance (default 0.05 m), so the car does not invade the
  neighbouring spots;
- the heading differs from the required heading by ≤ the angle tolerance
  (default 5°);
- no obstacle is in contact;
- `v = 0` continuously for ≥ 1.0 s;
- parallel only: the distance from the kerb-side of the car to the kerb is
  ≤ 0.55 m.
Tolerances are configuration values. When the car is parked the attempt ends
successfully and the results screen opens (FR-15).

### Reference manoeuvres

**FR-11 Reference scripts.** Each template has a reference script: a list of
segments `{ ticks, input }` replayed through the same simulation from the start
pose. Running a script yields the reference trajectory (rear-axle and
front-axle positions per tick) and its key events, labelled in the script
(`GEAR_R`, `GEAR_D`, `START_TURN`, `COUNTER_STEER`, `STRAIGHTEN`, `STOP`) with an
i18n caption. Every reference script, including mirrored ones, must park the
car (FR-10) with zero collisions. The start pose may be adjusted while authoring
the script; the change is logged in DECISIONS.md.

### Learning

**FR-12 Guided mode.**
- Contextual hints shown one at a time, e.g. "Drive forward to the marker",
  "Select reverse", "Turn the wheel fully right", "Keep reversing",
  "Start straightening the wheel", "Stop".
- Hints come from the scenario's guidance steps. Each step has a hint key and a
  completion condition built from predicates on the simulation state that are
  relative to the spot or reference events, never absolute screen positions:
  `reachedPoint(eventRef, lead)`, `stoppedAt(eventRef, tolerance)`,
  `nearPoint(eventRef, radius)`, `gearIs(g)`, `steerAtLeast(fraction, side)`,
  `steerCentred(tol)`, `headingErrorBelow(deg)`, `insideSpot`, `stopped`.
- Hints must tolerate human imprecision and reaction time (DECISIONS #57).
- If the player deviates (passes a marker by > 1.5 m, or stops more than 0.3 m
  from a turning point, or ends a movement crooked), the step shows a
  corrective hint ("Stop and back up a little").
- Visual aids: a ghost car at the next key-event pose of the reference
  trajectory and the reference path drawn faintly.
- Key `C` (centre wheel) is available.

**FR-13 Practice mode.** No hints, no ghost car, no reference path. Collision
warnings and an "invading the next spot" warning are shown. Results at the end.

**FR-14 Exam mode.** No hints, no aids, no `C` key, no invasion warning.
Collisions still stop the car and show a short warning. Time limit 5 minutes;
when it expires the attempt ends as not completed.

**FR-15 Evaluation.** At the end of an attempt the results screen shows:
- Outcome: `CORRECT` (parked, 0 collisions, direction changes ≤ reference + 2),
  `COMPLETED_WITH_ERRORS` (parked but collisions > 0 or more direction
  changes) or `NOT_COMPLETED` (not parked: player gave up with the "Finish"
  button, or the exam timed out).
- Metrics: collisions, direction changes (and the reference's), time, final
  lateral offset from the spot centre line, final heading error.
- Score 0–100: start at 100; −25 per collision; −5 per direction change
  beyond reference + 1 (max −20); −0…10 linear for heading error 0…5°;
  −0…10 linear for lateral offset 0…0.5 m; exam only: −10 if time > 3 min.
  `NOT_COMPLETED` scores 0. Corrections are penalised lightly by design.

**FR-16 Diagnosis.** The results screen lists up to three explanations, most
important first, each built from a message code plus numbers (i18n):
- For each reference key event `START_TURN`/`COUNTER_STEER`/`STRAIGHTEN`, find
  the matching attempt event (same type, same gear segment, in order). Project
  the attempt's rear-axle position onto the reference path tangent at that
  event; a signed offset beyond ±0.5 m gives "too early" / "too late by X m".
- Maximum steer in a segment below 70 % of the reference's gives "you did not
  turn the wheel enough".
- Missing matching event gives "you never counter-steered / straightened".
- Final lateral offset > 0.25 m or heading error > 3° gives a positioning tip.
- Each collision gives "you hit <obstacle> while <going forward/reversing>".
If there is nothing to report: "Clean manoeuvre".

**FR-17 Demo "Watch the manoeuvre".** From the scenario menu the player can
play the reference manoeuvre: the car moves along the reference trajectory in
real time, leaving traces of the front-axle path and rear-axle path in two
colours; key events show markers and their caption. Controls: play/pause,
restart, speed 0.5×/1×/2×.

**FR-18 Replay.** From the results screen the player can replay the attempt:
the recorded InputFrames are re-simulated (deterministic, FR-1/NFR-3) and drawn
with the reference ghost car and both paths overlaid. Controls: play/pause,
scrub bar, speed 0.5×/1×/2×. Diagnosis markers are drawn where the attempt's
key events happened.

### Application

**FR-19 Languages.** UI in Spanish (default) and English, with a selector in
settings. All user-visible text comes from `src/i18n/es.json` and
`src/i18n/en.json`; both files have exactly the same keys.

**FR-20 Persistence.** `localStorage` keeps: language, last mode, and the best
result per scenario and mode (outcome, score, date). A "Reset progress" button
clears it. Corrupt or missing data is ignored safely.

**FR-21 Menus and flow.** Main menu → scenario selection (grouped by
manoeuvre, showing best results) → mode selection (guided / practice / exam) or
"Watch the manoeuvre" → driving → results (retry, replay, back). Pause overlay
(Esc) with resume, restart, settings, quit to menu. Restart (`R` key or button)
resets the attempt immediately.

### First-person view (phase P7)

**FR-22 First-person view.** Key `V` and a HUD toggle switch between the
top-down view and a 3D first-person view built with Three.js from the same
scenario data (boxes, planes, cylinders and car shapes built in code; no external models). The driver camera
sits at eye height (≈ 1.2 m) on the driver side and follows the simulation
pose. A minimal interior is drawn: dashboard and a steering wheel that rotates
by `δ × steeringRatio` (default ratio 15). In guided and practice modes a small
top-down minimap is shown; not in exam mode.

**FR-23 Mirrors.** Interior rear-view mirror and left/right side mirrors,
always visible in first-person view, each rendered by an auxiliary camera into
a low-resolution render target and flipped horizontally like a real mirror.

**FR-24 Rear camera.** In first-person view, selecting `R` shows a rear camera
overlay (large, centred) automatically, even while stopped; selecting `D` hides it.
It renders the same 3D scene from the rear bumper with a wide field of view and
draws: horizontal distance lines at 0.5 m, 1 m and 2 m behind the bumper, and
dynamic trajectory lines predicted from the current `δ` with the same
kinematic function used by the simulation (`predictPath`).

### Testing support

**FR-25 Test hooks.** When the page is opened with `?testHooks=1`, the game
exposes `window.__parkingAcademy` with: `getState()` (pose, speed, gear, δ,
mode (guided, practice, exam, challenge), scenarioId, view, collisions, parked, outcome, hint key,
rearCameraVisible, mirrorsActive), `loadScenario(id, mode)`, `setManualClock(on)`
and `stepTicks(n)` (advance the simulation exactly `n` ticks reading the live
keyboard state). Without the query parameter the object does not exist.

### Visibility and challenge (phases P8–P9)

**FR-26 Visible kerbs.** Every scenario whose target spot borders a pavement
draws the kerb and the pavement with clear contrast against the asphalt, in
the top-down and the first-person views. Perpendicular scenarios replace the
back wall of the spot row with a kerb (collision obstacle, `kind: 'kerb'`)
and a pavement behind it.

**FR-27 Side mirror view.** The side mirror panes are larger than in P7 (about
+30 % area, never covering the minimap or sensor panel, always on screen) and
their cameras are pitched slightly down by default so the kerb next to the
rear wheel is visible when the car is parked along it.

**FR-28 Mirror tilt control.** In first-person view the player can change the
side mirror tilt in steps (keys and an on-screen ▲/▼ control) between a
level position and a maximum downward tilt, plus a reset to the default. The
chosen tilt is saved with the settings and exposed by the test hook
(`mirrorTilt`).

**FR-29 Challenge mode.** A fourth mode, "Challenge" (`challenge`), shown to
the right of Exam in the mode selector. Rules are those of Practice (FR-13).
Each scenario is played in a challenge geometry: the target spot keeps its
size, but the manoeuvring space (aisle width and scenario bounds) is reduced
and closed by obstacles, while staying solvable by a validated reference
script.

**FR-30 Touch driving pad.** When the main pointer is a finger (phone or
tablet), an on-screen pad is shown bottom-left while driving, in both views:
up, down, left, right, diagonals (drive and steer at once) and a brake in the
middle. It never covers the parking lot of the top-down view. Desktops with a
mouse or trackpad do not show it.

**FR-31 Minimap setting.** Settings has a switch to hide the minimap of the
driver view; it is on by default and saved with the preferences. Exam mode
hides the minimap regardless.

## 4. Non-functional requirements

- **NFR-1 Offline.** After `npm ci` and `npm run build`, the game runs from the
  built files with no network access. No CDN, web fonts or external requests.
- **NFR-2 Performance.** 60 FPS target on a common desktop at 1920×1080 in the
  top-down view; ≥ 50 FPS in first-person view with mirrors and rear camera
  (render targets ≤ 512 px wide, updated every frame).
- **NFR-3 Determinism.** The simulation is a pure function of the scenario and
  the sequence of InputFrames: same input, bit-identical states. Fixed 60 Hz
  tick independent of the render frame rate (accumulator loop, max 5 ticks per
  frame). No `Math.random` and no wall-clock time inside `src/sim`.
- **NFR-4 Architecture boundary.** `src/sim` has no dependency on the DOM,
  Canvas, Three.js or browser globals. Enforced by an ESLint
  `no-restricted-imports` / `no-restricted-globals` rule on `src/sim/**` and a
  unit test that scans its imports.
- **NFR-5 Browsers.** Latest Chrome, Edge and Firefox on desktop. E2E runs on
  Chromium only.
- **NFR-6 Layout.** Reference resolution 1920×1080; usable down to 1280×720.
  The canvas resizes with the window; text stays legible.
- **NFR-7 Accessibility.** Keyboard-only operation of every screen; focus
  visible; player car, target spot and warnings distinguishable without relying
  on red/green alone; text contrast ≥ 4.5:1.
- **NFR-8 Quality.** TypeScript `strict`. ESLint and Prettier clean. Every
  subtask adds unit tests; the full suite stays green.
- **NFR-9 Configuration.** Vehicle parameters, physics rates, tolerances and
  scoring weights live in `src/sim/config.ts` as typed constants with defaults.

## 5. Architecture

### 5.1 Modules

```
src/
  sim/                 # Pure TypeScript. No DOM, no Three.js (NFR-4)
    math/              # Vec2, angles, OBB, SAT, polygon helpers
    config.ts          # VehicleConfig, PhysicsConfig, Tolerances, ScoringConfig
    vehicle/           # steering.ts, longitudinal.ts, transmission.ts, kinematics.ts
    simulation.ts      # Simulation: state + step(input: InputFrame): StepResult
    collision.ts       # obstacle world, collision checks and episodes
    scenario/          # types.ts, mirror.ts, templates/*.ts, catalog.ts
    parking.ts         # parked-state validation
    reference/         # script types, runner, key events, scripts/*.ts
    attempt/           # recorder, metrics
    evaluation.ts      # outcome + score
    diagnosis.ts       # message codes from attempt vs reference
    guidance.ts        # guided-mode step engine and predicates
    predict.ts         # predictPath(state, δ, distance) for trajectory lines
  game/                # Browser glue: loop.ts, input.ts, session.ts, modes.ts,
                       # persistence.ts, testHooks.ts
  render2d/            # Canvas renderer: camera.ts, drawWorld.ts, drawCar.ts,
                       # overlays.ts (ghost car, paths, markers)
  render3d/            # Three.js (P7): scene.ts, driverCamera.ts, interior.ts,
                       # mirrors.ts, rearCamera.ts
  ui/                  # DOM screens: menu, scenarioSelect, hud, pause,
                       # results, demo, replay, settings
  i18n/                # es.json, en.json, i18n.ts
  main.ts
e2e/                   # Playwright specs
```

Data flows one way: `game/input` → InputFrame → `sim/Simulation.step` →
state → renderers and UI. Renderers never modify simulation state.

### 5.2 Core data model (TypeScript outline)

```ts
type Gear = 'D' | 'R';
interface Pose { x: number; y: number; theta: number }
interface InputFrame { up: boolean; down: boolean; left: boolean; right: boolean;
                       brake: boolean; center: boolean }
interface VehicleState { pose: Pose; v: number; delta: number; gear: Gear }
interface Obb { id: string; cx: number; cy: number; halfL: number; halfW: number; theta: number }
interface Scenario { id: string; nameKey: string; bounds: Rect; obstacles: Obstacle[];
  spots: SpotLines[]; target: TargetSpot; startPose: Pose; startGear: Gear;
  manoeuvre: 'perpendicular' | 'parallel' | 'angled'; entry: 'forward' | 'reverse';
  side: 'left' | 'right'; guidance: GuidanceStep[]; referenceScriptId: string }
interface ScriptSegment { ticks: number; input: Partial<InputFrame>;
  event?: { type: KeyEventType; captionKey: string } }
interface AttemptRecord { scenarioId: string; mode: Mode; frames: InputFrame[];
  events: SimEvent[] }
type Outcome = 'CORRECT' | 'COMPLETED_WITH_ERRORS' | 'NOT_COMPLETED';
```

### 5.3 Default vehicle configuration

| Parameter | Default |
|---|---|
| Length / width | 4.20 m / 1.80 m |
| Wheelbase `L` | 2.60 m |
| Rear overhang (rear bumper to rear axle) | 0.75 m |
| Max steer `δmax` | 35° (min rear-axle radius ≈ 3.71 m) |
| Steer rate | 2·δmax / 1.5 s ≈ 46.7°/s |
| Steering ratio (wheel display) | 15 |
| Max speed D / R | 6 km/h / 4 km/h |
| Acceleration / coast / brake | 0.8 / 0.6 / 3.0 m/s² |
| Tick | 1/60 s |

### 5.4 No API

There is no server API. The only "contract" exposed to the outside is the
test hook (FR-25), used by the E2E suite.

## 6. Stack and commands

| Item | Version |
|---|---|
| Node.js | 24 LTS (verified locally: 24.21.0) |
| npm | 11 |
| TypeScript | 6.0.3 (TypeScript 7 is not yet supported by typescript-eslint) |
| Vite | 8.4.x |
| Vitest | 5.1.x (environment `node` for `src/sim`, `happy-dom` only where DOM is needed) |
| Playwright (`@playwright/test`) | 1.65.x, Chromium |
| ESLint / typescript-eslint / Prettier | 10.x / 8.75.x / 3.10.x |
| Three.js / @types/three | 0.187.x (phase P7 only) |

Versions are pinned in `package.json` (exact versions, with
`package-lock.json` maintained alongside it).

| Command | Purpose |
|---|---|
| `npm ci` | Install |
| `npm run dev` | Dev server (Vite) |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run lint` | `tsc --noEmit` + ESLint + `prettier --check` |
| `npm test` | Full unit suite (`vitest run`) |
| `npm run test:e2e` | Playwright against `npm run preview` (builds first) |

## 7. Future work (not in this plan)

- Geometric planner so reference manoeuvres work from any start pose.
- Random start poses, different car and spot sizes, tighter spaces.
- Touch controls, gamepad, sound.

## 8. Overridden defaults

| Skill default | Override | Reason |
|---|---|---|
| Front-end in Angular | Vite + TypeScript + Canvas 2D (Three.js in P7) | Single-screen canvas game with no backend; Angular adds weight without value (DECISIONS #2) |
| Java + Maven | Not applicable | No backend |
