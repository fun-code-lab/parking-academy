# Parking Academy — Implementation Plan

Version 1.0 · 2026-12-09 · Requirements: see `SPEC.md` (FR-n, NFR-n).

## Model matrix (single source of truth)

Verified on 2026-12-09 against the providers' current documentation (Codex
models page, Gemini CLI model and configuration docs) and Claude Code's model
list. If a provider renames models, update this table and regenerate every
`models` block.

| Tier | Use for | Claude Code | Codex | Gemini CLI |
|---|---|---|---|---|
| T1 | Kinematics, collisions, reference manoeuvre authoring, diagnosis, guidance engine, 3D cameras | `claude-opus-5-5` | `gpt-6-astra` | `gemini-3-pro-preview` |
| T2 | Standard features: game modules, renderers, UI screens, tests | `claude-sonnet-5-5` | `gpt-6.1-sol` | `gemini-3-pro-preview` |
| T3 | Boilerplate, config, CI, docs | `claude-haiku-5-5` | `gpt-6.1-terra` | `gemini-3.8-flash` |

Effort scale `low | medium | high | max`, mapped by `tools/orchestrate.py`:

| Effort | Claude Code (`--effort`) | Codex (`model_reasoning_effort`) | Gemini CLI |
|---|---|---|---|
| low | low | low | set in Gemini settings (no per-run flag) |
| medium | medium | medium | ″ |
| high | high | high | ″ |
| max | max | high (Codex UI calls the next level "Extra High"; set `xhigh` in `orchestrator.json` if your CLI accepts it) | ″ |

Note: for unpaid and Google One accounts Gemini CLI was replaced by
Antigravity CLI on 2026-06-18. Gemini CLI still works with paid API or
Vertex access. See DECISIONS #14.

## Phases overview

| Phase | Goal | Subtasks |
|---|---|---|
| P0 | Scaffolding: build, lint, unit and E2E harness, CI | 3 |
| P1 | Pure simulation core: vehicle model, steering, transmission, scenario model | 6 |
| P2 | Drive the car in the browser: input, 2D rendering, loop, HUD, test hooks | 3 |
| P3 | Collisions, parking validation, the 10-variant scenario catalogue | 4 |
| P4 | Reference manoeuvres for every variant | 3 |
| P5 | Attempt recording, evaluation, diagnosis, guided/practice/exam logic | 5 |
| P6 | Learning UI: i18n, menus, persistence, overlays, results, demo, replay | 7 |
| P7 | First-person 3D view: interior, mirrors, rear camera | 5 |

Standard **Definition of done** for every subtask (repeated in each one):
listed tests pass; full unit suite passes (`npm test`); `npm run lint` and
`npm run build` pass; acceptance criteria met; `PROGRESS.md` updated. Validated changes stay in the
working tree during orchestrated runs.

---

## P0 — Scaffolding

**Goal:** an empty but complete project where unit and E2E tests run from the
first subtask of P1.

**Exit criteria:** `npm ci && npm run lint && npm test && npm run build && npm run test:e2e`
all succeed on a clean clone; CI workflow runs the same.

**Phase-level tests:** `e2e/smoke.spec.ts` (page loads, canvas present, no
console errors).

```mermaid
graph TD
  P0.S1 --> P0.S2 --> P0.S3
```

#### P0.S1 — Vite + TypeScript project, lint and unit test harness

```yaml
id: P0.S1
requirements: [NFR-4, NFR-8, NFR-1]
depends_on: []
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** create the project skeleton with strict TypeScript, ESLint, Prettier
and Vitest, including the `src/sim` architecture boundary rule.

**Scope:** in: `package.json` (exact versions from SPEC §6, scripts from
SPEC §6 except `test:e2e`), `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`),
`vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc`,
`.gitignore` (node_modules, dist, test-results, playwright-report,
`.orchestrator/`), `index.html` with a full-window `<canvas id="game">`,
`src/main.ts`, empty folders from SPEC §5.1 with an `index.ts` each.
Out: Playwright, any game logic.

**Implementation notes:**
- ESLint flat config with typescript-eslint `strictTypeChecked`. For
  `src/sim/**`: `no-restricted-imports` for `three`, `../game/*`,
  `../render2d/*`, `../render3d/*`, `../ui/*`, and `no-restricted-globals` for
  `window`, `document`, `requestAnimationFrame`, `performance`, `localStorage`,
  `Date`, plus `no-restricted-properties` for `Math.random`.
- Vitest: `environment: 'node'` by default; tests colocated as `*.test.ts`.
- `npm run lint` = `tsc --noEmit && eslint . && prettier --check .`.
- No external fonts or CDN links in `index.html` (NFR-1).

**Tests:**
- `src/sim/boundary.test.ts › sim modules import nothing outside src/sim` — scans
  every `.ts` file under `src/sim` and fails on imports of `three` or of paths
  leaving `src/sim`.
- `src/main.test.ts › smoke` — trivial assertion so the suite is non-empty.
- Lint check: a temporary file using `window` under `src/sim` is rejected
  (verify manually once, then remove the temporary file).

**Acceptance criteria:**
- [ ] `npm ci`, `npm run lint`, `npm test`, `npm run build` pass.
- [ ] `npm run dev` serves a page with a full-window canvas.
- [ ] TypeScript is pinned to 6.0.3.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P0.S2 — Playwright E2E harness

```yaml
id: P0.S2
requirements: [FR-25, NFR-5]
depends_on: [P0.S1]
parallelizable_with: []
tier: T3
effort: medium
models:
  claude-code: claude-haiku-5-5
  codex: gpt-6.1-terra
  gemini: gemini-3.8-flash
```

**Goal:** E2E tests run against the production build with a test-hook stub.

**Scope:** in: `@playwright/test` (exact version), `playwright.config.ts`
(Chromium only, `webServer` = `npm run build && npm run preview -- --port 4173 --strictPort`,
`baseURL` `http://localhost:4173`), script `test:e2e`, `src/game/testHooks.ts`
stub that installs `window.__parkingAcademy = { getState: () => ({ ready: true }) }`
only when the URL has `?testHooks=1`, `e2e/smoke.spec.ts`. Out: game logic.

**Implementation notes:** keep `testHooks.ts` a tiny module imported from
`main.ts`; it will grow in P2.S3. Document `npx playwright install chromium` in
AGENTS.md (already there).

**Tests:**
- `e2e/smoke.spec.ts › loads the page with a canvas and no console errors`.
- `e2e/smoke.spec.ts › exposes test hooks only with ?testHooks=1`.
- `src/game/testHooks.test.ts › installs hooks only when the query flag is present`
  (happy-dom environment).

**Acceptance criteria:**
- [ ] `npm run test:e2e` passes from a clean build.
- [ ] Without `?testHooks=1`, `window.__parkingAcademy` is `undefined`.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P0.S3 — Continuous integration

```yaml
id: P0.S3
requirements: [NFR-8]
depends_on: [P0.S2]
parallelizable_with: []
tier: T3
effort: low
models:
  claude-code: claude-haiku-5-5
  codex: gpt-6.1-terra
  gemini: gemini-3.8-flash
```

**Goal:** a GitHub Actions workflow that runs the same checks as local.

**Scope:** in: `.github/workflows/ci.yml` (Node 24, `npm ci`, lint, unit, build,
`npx playwright install --with-deps chromium`, E2E, upload Playwright report on
failure). Out: deployment, pushing (agents never push).

**Tests:**
- Build/lint check: `npm run lint` passes with the workflow file present.
- `src/ci.test.ts › workflow runs lint, unit, build and e2e` — parses
  `ci.yml` as text and asserts the four commands appear.

**Acceptance criteria:**
- [ ] Workflow file is valid YAML and uses only official `actions/*` actions.
- [ ] Commands match SPEC §6.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P1 — Simulation core

**Goal:** a pure, deterministic, fully unit-tested simulation of the car,
independent of any rendering.

**Exit criteria:** all P1 unit tests green; boundary test green; determinism
test green.

**Phase-level tests:** full unit suite plus `npm run test:e2e` (smoke, no
regressions). No new E2E specs: nothing visible yet.

```mermaid
graph TD
  P1.S1 --> P1.S2
  P1.S1 --> P1.S3
  P1.S1 --> P1.S4
  P1.S1 --> P1.S6
  P1.S2 --> P1.S5
  P1.S3 --> P1.S5
  P1.S4 --> P1.S5
```

Parallel: P1.S2, P1.S3, P1.S4, P1.S6 after P1.S1.

#### P1.S1 — Math utilities and configuration

```yaml
id: P1.S1
requirements: [FR-1, FR-8, NFR-9]
depends_on: [P0.S3]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** geometry primitives and typed configuration used by every sim module.

**Scope:** in: `src/sim/math/` — `Vec2` helpers (add, sub, scale, rotate, dot,
length), `normalizeAngle` to (−π, π], `angleDiff`, degrees/radians, `Obb` type
with `corners()`, `obbIntersects(a, b)` (SAT, 4 axes), `pointInPolygon`,
`polygonContainsObb(poly, obb, tolerance)`; `src/sim/config.ts` with
`VehicleConfig`, `PhysicsConfig`, `Tolerances`, `ScoringConfig` and defaults
from SPEC §5.3, FR-10, FR-15. Out: vehicle behaviour.

**Implementation notes:** plain functions on readonly objects; no classes
needed. Shared types (`Pose`, `Gear`, `InputFrame`, `VehicleState`) go to
`src/sim/types.ts` exactly as SPEC §5.2.

**Tests:**
- `math/angle.test.ts › normalizeAngle wraps to (−π, π]` (cases 0, π, −π, 3π, −7π/2).
- `math/obb.test.ts › corners of a rotated box` (45° box, known coordinates).
- `math/obb.test.ts › SAT detects overlap, separation and touching-edge` (≥ 6 cases incl. rotated).
- `math/polygon.test.ts › polygonContainsObb respects tolerance`.
- `config.test.ts › default max steer gives rear radius ≈ 3.71 m`.

**Acceptance criteria:**
- [ ] All math functions are pure and covered by tests.
- [ ] Default config values equal SPEC §5.3.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P1.S2 — Steering model

```yaml
id: P1.S2
requirements: [FR-2]
depends_on: [P1.S1]
parallelizable_with: [P1.S3, P1.S4, P1.S6]
tier: T2
effort: low
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `updateSteering(delta, input, dt, config, centerAllowed): number`.

**Scope:** in: `src/sim/vehicle/steering.ts`. Out: wiring into the simulation.

**Implementation notes:** left positive. Rate = `2·δmax / fullLockSeconds`.
Left only → increase; right only → decrease; both or none → hold; `center`
(only when `centerAllowed`) → move towards 0 at the same rate without
overshooting. Clamp to `±δmax`.

**Tests:**
- `steering.test.ts › left increases at the configured rate`.
- `steering.test.ts › clamps at max steer`.
- `steering.test.ts › holds the angle when keys are released`.
- `steering.test.ts › holds the angle when both keys are held`.
- `steering.test.ts › center returns to zero without overshoot`.
- `steering.test.ts › center is ignored when not allowed`.
- `steering.test.ts › full lock to full lock takes 1.5 s (90 ticks)`.

**Acceptance criteria:**
- [ ] Behaviour matches FR-2 exactly.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P1.S3 — Longitudinal control and transmission

```yaml
id: P1.S3
requirements: [FR-3, FR-4]
depends_on: [P1.S1]
parallelizable_with: [P1.S2, P1.S4, P1.S6]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `updateLongitudinal({ v, gear }, input, dt, config) → { v, gear, gearChanged }`.

**Scope:** in: `src/sim/vehicle/longitudinal.ts`, `transmission.ts`. Out:
position integration.

**Implementation notes:** `v` is signed (negative in R). Decision table:
brake (Space, or Up+Down) → decelerate towards 0 at brake rate; arrow of
current gear → accelerate towards the gear limit; opposite arrow while
`|v| > 0` → brake; opposite arrow at `v = 0` → switch gear (`gearChanged = true`)
and start accelerating in the new direction in the same tick; nothing →
coast. Snap `|v| < 0.01` to 0. Never overshoot through zero in one tick.

**Tests:**
- `longitudinal.test.ts › accelerates forward to 6 km/h and stays capped`.
- `longitudinal.test.ts › reverse is capped at 4 km/h`.
- `longitudinal.test.ts › coasts to exactly zero`.
- `longitudinal.test.ts › space brake overrides the accelerator`.
- `longitudinal.test.ts › up+down brakes and never changes gear`.
- `transmission.test.ts › opposite arrow brakes, switches at zero, then accelerates the other way` (tick-by-tick sequence, speed never jumps sign without passing 0).
- `transmission.test.ts › opposite arrow while stopped switches immediately`.
- `transmission.test.ts › gearChanged is true exactly once per switch`.

**Acceptance criteria:**
- [ ] Behaviour matches FR-3 and FR-4.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P1.S4 — Kinematic bicycle integration

```yaml
id: P1.S4
requirements: [FR-1]
depends_on: [P1.S1]
parallelizable_with: [P1.S2, P1.S3, P1.S6]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** `integratePose(pose, v, delta, dt, wheelbase): Pose` plus helpers
`frontAxle(pose, L)`, `carObb(pose, config)`.

**Scope:** in: `src/sim/vehicle/kinematics.ts`. Out: speed and steering logic.

**Implementation notes:** exact arc update: with `κ = tan δ / L`,
`s = v·dt`, `Δθ = κ·s`; if `|κ| > 1e-9`: `x += (sin(θ+Δθ) − sin θ)/κ`,
`y += (cos θ − cos(θ+Δθ))/κ`; else straight. Normalise θ. `carObb` places the
box centre at `L/2 + (frontOverhang − rearOverhang)/2` ahead of the rear axle
(front overhang = length − L − rear overhang).

**Tests:**
- `kinematics.test.ts › straight forward moves along heading`.
- `kinematics.test.ts › constant left steer forward closes a circle (error < 1 cm)`.
- `kinematics.test.ts › turning radius equals L / tan δ`.
- `kinematics.test.ts › forward left increases heading`.
- `kinematics.test.ts › reverse left decreases heading and moves rear axle to the car's left`.
- `kinematics.test.ts › reverse retraces the forward arc (forward n ticks then reverse n ticks returns to start)`.
- `kinematics.test.ts › front axle radius is sqrt(R² + L²)`.
- `kinematics.test.ts › no lateral slip: velocity of rear axle is always along heading` (finite differences).
- `kinematics.test.ts › carObb centre and size for default config`.

**Acceptance criteria:**
- [ ] All numeric scenarios pass with stated tolerances.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P1.S5 — Simulation step and determinism

```yaml
id: P1.S5
requirements: [FR-1, FR-2, FR-3, FR-4, NFR-3, NFR-4]
depends_on: [P1.S2, P1.S3, P1.S4]
parallelizable_with: [P1.S6]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `Simulation` class composing steering, longitudinal and kinematics
with a fixed tick.

**Scope:** in: `src/sim/simulation.ts` — `constructor(config, initial: VehicleState, options: { centerAllowed })`,
`step(input): StepResult` (new state + events `GEAR_CHANGED`), `state`,
`tick` counter, `reset(initial)`; `TICK_DT = 1/60`. Out: collisions (P3.S1),
scenarios.

**Implementation notes:** order per tick: steering → longitudinal → integrate
pose with the new `v` and `δ`. Events carry the tick number. No randomness or
clock (NFR-3).

**Tests:**
- `simulation.test.ts › reverse + left for 2 s produces the expected pose` (golden values computed in the test with the closed-form arc).
- `simulation.test.ts › gear change emits one GEAR_CHANGED event with tick`.
- `simulation.test.ts › determinism: same 600-frame random input sequence (seeded PRNG in the test) gives bit-identical states twice`.
- `simulation.test.ts › reset restores the initial state and tick 0`.
- `boundary.test.ts` still passes.

**Acceptance criteria:**
- [ ] The simulation can be driven entirely from tests with InputFrames.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P1.S6 — Scenario model, mirror transform, first template

```yaml
id: P1.S6
requirements: [FR-9]
depends_on: [P1.S1]
parallelizable_with: [P1.S2, P1.S3, P1.S4, P1.S5]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** data model for scenarios, the mirror transform and the
`perp-rev-right` template geometry.

**Scope:** in: `src/sim/scenario/types.ts` (SPEC §5.2 `Scenario`, obstacles as
OBBs with id and kind `car|kerb|wall|pole`, spot line segments, `TargetSpot` =
polygon + required heading + optional `kerbEdge`), `mirror.ts`
(`mirrorScenario`, `mirrorPose`, `mirrorInput`), `templates/perpRev.ts`,
`catalog.ts` (`getScenario(id)`, `listScenarios()` with only the two
`perp-rev-*` variants for now). `guidance` and `referenceScriptId` may be
empty placeholders. Out: other templates (P3.S3).

**Implementation notes:** template geometry from FR-9 defaults: a row of
five 2.5 × 5.0 m perpendicular spots on the right of a 6.0 m aisle, target in
the middle, parked cars in the two neighbours, start pose in the aisle
parallel to the row with the car's rear axle about 1.5 m past the target spot
centre and 1.5 m from the spot line ends (initial guess; P4 may adjust). Lot
bounded by walls.

**Tests:**
- `mirror.test.ts › mirroring twice is identity` (scenario, pose, input).
- `mirror.test.ts › mirrored pose flips y and heading`.
- `mirror.test.ts › mirrored input swaps left and right`.
- `catalog.test.ts › perp-rev-left is the mirror of perp-rev-right`.
- `perpRev.test.ts › start pose does not overlap any obstacle` (uses `obbIntersects`).
- `perpRev.test.ts › target spot is between two parked cars`.

**Acceptance criteria:**
- [ ] Scenarios are plain data; left variants are generated, not hand-written.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P2 — Driving in the browser

**Goal:** the player can drive the car in the `perp-rev-right` scenario with
the keyboard and see it from above.

**Exit criteria:** E2E specs below pass; manual run shows smooth driving.

**Phase-level tests** (`e2e/driving.spec.ts`, using `?testHooks=1` with manual
clock and `stepTicks`):
- holding ↑ for 60 ticks moves the car forward and shows gear D;
- holding ↓ + ← reverses while steering left (heading decreases);
- ↓ while moving forward brakes, then switches to R;
- arrows and Space do not scroll the page;
- Esc pauses (ticks do not advance with the real clock) and resumes;
- `R` restarts the attempt to the start pose.

```mermaid
graph TD
  P2.S1 --> P2.S3
  P2.S2 --> P2.S3
```

Parallel: P2.S1 and P2.S2.

#### P2.S1 — Keyboard input

```yaml
id: P2.S1
requirements: [FR-5]
depends_on: [P1.S5]
parallelizable_with: [P2.S2]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `KeyboardInput` that tracks key state and produces InputFrames plus
one-shot actions (pause, restart, view toggle).

**Scope:** in: `src/game/input.ts`. Out: game loop.

**Implementation notes:** listen on `window` `keydown`/`keyup` using
`event.code` (`ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, `Space`,
`KeyC`, `Escape`, `KeyR`, `KeyV`); `preventDefault` for arrows and Space;
ignore `event.repeat` for one-shot actions; clear all keys on `blur` and
`visibilitychange`. `sample(): InputFrame`, `consumeActions(): Action[]`,
`dispose()`.

**Tests** (happy-dom):
- `input.test.ts › combined keys produce a combined frame`.
- `input.test.ts › keyup releases only that key`.
- `input.test.ts › blur releases all keys`.
- `input.test.ts › arrow and space keydown are default-prevented`.
- `input.test.ts › Escape produces a single pause action even with key repeat`.

**Acceptance criteria:**
- [ ] FR-5 behaviours covered (except `V` handling, which only emits the action).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P2.S2 — Top-down Canvas renderer

```yaml
id: P2.S2
requirements: [FR-6]
depends_on: [P1.S6, P1.S4]
parallelizable_with: [P2.S1]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** draw a scenario and the player car from a `VehicleState`.

**Scope:** in: `src/render2d/camera.ts` (`fitCamera(bounds, canvasSize)`,
`worldToScreen`, flips y), `drawWorld.ts`, `drawCar.ts` (body, windscreen
mark, four wheels with front wheels rotated by δ), `renderer2d.ts`
(`render(ctx, scenario, state, overlays?)`). Out: overlays content (P6.S3),
HUD.

**Implementation notes:** colours from a single `palette.ts` (asphalt grey,
white lines, target spot outlined in a high-contrast colour plus a pattern,
player car blue, parked cars neutral greys); handle `devicePixelRatio`.

**Tests:**
- `camera.test.ts › fitCamera keeps aspect ratio and centres bounds`.
- `camera.test.ts › worldToScreen flips y`.
- `drawCar.test.ts › front wheels are drawn rotated by delta` (mock 2D context recording `rotate` calls).
- `renderer2d.test.ts › renders every obstacle once` (mock context).

**Acceptance criteria:**
- [ ] The whole scenario is visible at 1280×720 and 1920×1080.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P2.S3 — Game loop, session, HUD and test hooks

```yaml
id: P2.S3
requirements: [FR-7, FR-21, FR-25, NFR-3, NFR-6]
depends_on: [P2.S1, P2.S2]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** a playable loop: fixed-step accumulator, session state, HUD, pause and
restart, and the full test-hook API.

**Scope:** in: `src/game/loop.ts` (rAF + accumulator, max 5 ticks per frame,
manual clock mode), `src/game/session.ts` (holds scenario, simulation, mode,
paused, attempt timer; handles restart and pause), `src/ui/hud.ts` (FR-7 fields
that exist so far: speed, gear, steering indicator, timer, Pause and Restart
buttons), `src/game/testHooks.ts` full API (FR-25; fields that do not exist yet
return defaults), `main.ts` wiring. Create `src/i18n/es.json` and
`src/i18n/en.json` with the same keys (real Spanish and English text). All UI
strings go through a temporary `t(key)` that returns the Spanish string (the
full i18n with language switch comes in P6.S1). Every later subtask that adds
text adds the key to both files. Out: menus, modes.

**Implementation notes:** the loop never calls `step` while paused; in manual
clock mode it only renders, and `stepTicks(n)` samples input and steps
synchronously. HUD is DOM over the canvas, positioned away from the target
spot.

**Tests:**
- `loop.test.ts › accumulator runs floor(elapsed / dt) ticks, capped at 5`.
- `loop.test.ts › paused session does not step`.
- `session.test.ts › restart restores the start pose, gear and timer`.
- `hud.test.ts › shows speed in km/h with one decimal and gear letter` (happy-dom).
- `testHooks.test.ts › stepTicks advances exactly n ticks`.
- E2E `e2e/driving.spec.ts` (phase-level list above).

**Acceptance criteria:**
- [ ] The car can be driven smoothly in `npm run dev`.
- [ ] All phase-level E2E tests pass.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P3 — Collisions, parking validation, scenario catalogue

**Goal:** the car cannot pass through obstacles, parking is detected, and all
ten variants exist.

**Exit criteria:** E2E and unit tests green; every scenario loads and renders.

**Phase-level tests** (`e2e/collisions.spec.ts`, `e2e/scenarios.spec.ts`):
- driving straight into a parked car stops it, increments the collision
  counter once and shows the warning;
- the car can back away after a collision;
- each of the 10 scenario ids loads via the test hook without errors;
- placing the car parked (test-only `setVehicleState` hook added here) and
  waiting 1 s reports `parked: true`.

```mermaid
graph TD
  P3.S1 --> P3.S2
  P3.S1 --> P3.S4
  P3.S2 --> P3.S4
  P3.S3
```

Parallel: P3.S3 with P3.S1/P3.S2.

#### P3.S1 — Collision world and response

```yaml
id: P3.S1
requirements: [FR-8]
depends_on: [P1.S5, P1.S6]
parallelizable_with: [P3.S3]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** collisions integrated in `Simulation.step` with contact episodes.

**Scope:** in: `src/sim/collision.ts` (`CollisionWorld` from scenario
obstacles, `firstHit(obb)`), simulation changes: candidate pose → if hit, keep
previous pose, `v = 0`, emit `COLLISION { obstacleId, gear }` only when a new
episode starts; track contacts; expose `inContact`. Out: UI warning (P3.S4).

**Implementation notes:** an episode with obstacle X ends when the car's OBB
grown by 1 cm no longer intersects X. Steering still updates while blocked.
Keep the check cheap (broad-phase by bounding circles before SAT).

**Tests:**
- `collision.test.ts › driving into a parked car stops at the previous pose`.
- `collision.test.ts › pushing against the car for 60 ticks counts one collision`.
- `collision.test.ts › separating and hitting again counts two`.
- `collision.test.ts › can reverse away after a collision`.
- `collision.test.ts › rotated contact (corner) is detected`.
- `collision.test.ts › the car never overlaps an obstacle during a 1000-tick random drive` (seeded PRNG).

**Acceptance criteria:**
- [ ] FR-8 fully met; determinism test still passes.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P3.S2 — Parking validation

```yaml
id: P3.S2
requirements: [FR-10]
depends_on: [P3.S1]
parallelizable_with: [P3.S3]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `ParkingValidator` that reports per-condition status and the parked
state after 1 s stationary.

**Scope:** in: `src/sim/parking.ts` — `evaluateParking(scenario, state, inContact): ParkingCheck`
(`insideSpot`, `invadesNeighbour`, `headingOk`, `kerbOk`, `stopped`, `allOk`),
`ParkingTracker` counting stationary ticks; emits `PARKED` once. Out: UI.

**Tests:**
- `parking.test.ts › centred, aligned, stopped car is parked after 60 ticks`.
- `parking.test.ts › not parked before 60 stationary ticks`.
- `parking.test.ts › heading error of 6° fails, 4° passes`.
- `parking.test.ts › one corner 10 cm outside fails; 4 cm passes (tolerance 5 cm)`.
- `parking.test.ts › parallel: 0.35 m from kerb fails, 0.25 m passes`.
- `parking.test.ts › reverse entry requires nose towards the aisle`.
- `parking.test.ts › invadesNeighbour true when crossing a side line`.

**Acceptance criteria:**
- [ ] FR-10 met with tolerances from config.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P3.S3 — Remaining templates and the 10-variant catalogue

```yaml
id: P3.S3
requirements: [FR-9]
depends_on: [P1.S6]
parallelizable_with: [P3.S1, P3.S2]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** templates `perp-fwd`, `par-rev`, `ang-fwd`, `ang-rev` (right) and
the full catalogue with mirrored left variants.

**Scope:** in: `src/sim/scenario/templates/*.ts`, `catalog.ts` listing the 10
ids of FR-9. Out: reference scripts.

**Implementation notes:** geometry per FR-9 defaults. Parallel: kerb obstacle
along the spot's outer edge, cars in front and behind the 6.0 m gap, start
pose alongside the front car at ≈ 0.8 m lateral gap with rear bumpers aligned.
Angled 45°: forward entry is approached from the side where the spots open;
reverse entry passes the spot and backs in. Perpendicular forward: start in
the aisle before the spot. Start poses are initial guesses; P4 may adjust.

**Tests:**
- `catalog.test.ts › lists exactly the 10 ids of FR-9`.
- `catalog.test.ts › every left variant equals the mirror of its right template`.
- `templates.test.ts › every start pose is collision-free` (all 10).
- `templates.test.ts › every target spot is bounded by parked cars`.
- `templates.test.ts › parallel target has a kerb edge`.

**Acceptance criteria:**
- [ ] All 10 scenarios are valid data.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P3.S4 — Collision, invasion and parked feedback in the browser

```yaml
id: P3.S4
requirements: [FR-8, FR-10, FR-7, FR-25]
depends_on: [P3.S1, P3.S2, P2.S3]
parallelizable_with: []
tier: T2
effort: low
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** show collision warnings, collision counter, invasion warning and a
"Parked!" banner; extend test hooks.

**Scope:** in: session handles `COLLISION` and `PARKED` events; HUD collision
counter; transient warning overlay (1.5 s); invasion warning flag (shown
according to mode later; for now always); test hooks `getState().collisions`,
`parked`, and test-only `setVehicleState(state)`. Phase E2E specs. Out:
results screen (P6.S4).

**Tests:**
- `session.test.ts › collision event increments counter and raises warning for 1.5 s`.
- `session.test.ts › parked event ends the attempt as success`.
- E2E specs of the phase-level list.

**Acceptance criteria:**
- [ ] Phase-level E2E tests pass.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P4 — Reference manoeuvres

**Goal:** every variant has a reference script that parks the car correctly.

**Exit criteria:** the 10 scripted runs park with 0 collisions.

**Phase-level tests:** `e2e/reference.spec.ts` — for two variants
(`perp-rev-right`, `par-rev-left`) inject the reference script through the
keyboard (Playwright `keyboard.down/up` + `stepTicks`) and assert `parked: true`
and `collisions: 0`.

```mermaid
graph TD
  P4.S1 --> P4.S2
  P4.S1 --> P4.S3
```

Parallel: P4.S2 and P4.S3.

#### P4.S1 — Script runner and key events

```yaml
id: P4.S1
requirements: [FR-11]
depends_on: [P3.S2, P3.S3]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** run a `ReferenceScript` through the simulation and return the
trajectory, key events and final parking check.

**Scope:** in: `src/sim/reference/types.ts`, `runner.ts`
(`runScript(scenario, script) → { frames, trajectory: {rear, front, state}[], events, parked, collisions }`),
`expandScript` to InputFrames, `mirrorScript`, registry `getReferenceScript(scenarioId)`
(left variants mirror the right script). Out: actual scripts (temporary
fixture script in tests only).

**Tests:**
- `runner.test.ts › expands segments into the right number of frames`.
- `runner.test.ts › labelled events are reported at the segment start tick with pose`.
- `runner.test.ts › mirrored script on mirrored scenario gives mirrored trajectory`.
- `runner.test.ts › reports parked and collisions from the real simulation`.

**Acceptance criteria:**
- [ ] Runner uses `Simulation` and `ParkingTracker`, no duplicated physics.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P4.S2 — Perpendicular reference scripts

```yaml
id: P4.S2
requirements: [FR-11, FR-9]
depends_on: [P4.S1]
parallelizable_with: [P4.S3]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** scripts for `perp-rev-right` and `perp-fwd-right` that follow the
driving-school technique and park correctly (left variants by mirror).

**Scope:** in: `src/sim/reference/scripts/perpRev.ts`, `perpFwd.ts`, events
with caption keys (`ref.perpRev.*`, `ref.perpFwd.*`) added to `es.json` and
`en.json` (Spanish text real, English text real). Out: guidance steps.

**Implementation notes:** reverse technique: drive forward past the spot until
the rear axle is about one spot width past the far line, stop, select R, full
lock towards the spot, reverse until the car is nearly aligned, straighten,
reverse to the final position, stop. Forward technique: approach with ≈ 1.5 m
lateral clearance, full lock when the front bumper reaches the near line of the
spot, straighten when aligned, stop. Use a short Node script or a test helper
to iterate the segment lengths; the start pose may be adjusted (log it in
DECISIONS.md). Final car must be within 0.15 m of the spot centre line and 2°.

**Tests:**
- `scripts.test.ts › perp-rev-right parks with 0 collisions`.
- `scripts.test.ts › perp-rev-left parks with 0 collisions`.
- `scripts.test.ts › perp-fwd-right parks with 0 collisions`.
- `scripts.test.ts › perp-fwd-left parks with 0 collisions`.
- `scripts.test.ts › perpendicular scripts contain START_TURN and STRAIGHTEN events`.
- `scripts.test.ts › final lateral offset ≤ 0.15 m and heading error ≤ 2°`.

**Acceptance criteria:**
- [ ] Manoeuvres look like the driving-school technique (one main reverse arc,
  no zig-zag).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P4.S3 — Parallel and angled reference scripts

```yaml
id: P4.S3
requirements: [FR-11, FR-9]
depends_on: [P4.S1]
parallelizable_with: [P4.S2]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** scripts for `par-rev-right`, `ang-fwd-right`, `ang-rev-right`
(left by mirror).

**Scope:** in: `src/sim/reference/scripts/parRev.ts`, `angFwd.ts`, `angRev.ts`,
caption keys in both i18n files.

**Implementation notes:** parallel technique: alongside the front car, rear
bumpers aligned, R, reverse straight until the rear axle passes the front car's
rear bumper, full lock towards the kerb until ≈ 45°, straighten and reverse,
counter-steer full lock away from the kerb when the front clears the front car,
straighten when parallel, small forward correction allowed. Must end ≤ 0.30 m
from the kerb. Angled forward: approach, turn ≈ 45° into the spot, straighten.
Angled reverse: pass the spot, reverse turning into it, straighten.

**Tests:**
- `scripts.test.ts › par-rev-right and par-rev-left park with 0 collisions and kerb ≤ 0.30 m`.
- `scripts.test.ts › parallel script contains COUNTER_STEER`.
- `scripts.test.ts › ang-fwd-right/left park with 0 collisions`.
- `scripts.test.ts › ang-rev-right/left park with 0 collisions`.
- `scripts.test.ts › all 10 variants have a reference script` (registry completeness).
- E2E `e2e/reference.spec.ts`.

**Acceptance criteria:**
- [ ] All 10 reference runs park with 0 collisions.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P5 — Attempts, evaluation, diagnosis and modes

**Goal:** every attempt is recorded, evaluated and explained; the three modes
behave as specified (logic level; screens in P6).

**Exit criteria:** unit tests green; E2E below green.

**Phase-level tests** (`e2e/modes.spec.ts`):
- guided mode shows a hint key in `getState().hintKey` that changes as the
  reference script is driven;
- exam mode: `C` does not centre the wheel; timer limit ends the attempt as
  `NOT_COMPLETED` (manual clock, 18 000 ticks);
- a reference-driven attempt in practice ends `CORRECT`.

```mermaid
graph TD
  P5.S1 --> P5.S2
  P5.S1 --> P5.S3
  P5.S2 --> P5.S5
  P5.S3 --> P5.S5
  P5.S4 --> P5.S5
```

Parallel: P5.S4 with P5.S1–P5.S3; P5.S2 with P5.S3.

#### P5.S1 — Attempt recorder and metrics

```yaml
id: P5.S1
requirements: [FR-15, FR-18]
depends_on: [P4.S1]
parallelizable_with: [P5.S4]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** record InputFrames and events of an attempt and compute metrics.

**Scope:** in: `src/sim/attempt/recorder.ts`, `metrics.ts` (collisions,
direction changes, ticks → seconds, final lateral offset from spot centre line,
final heading error, detected attempt key events: steer onset, counter-steer,
straighten per gear segment, using thresholds: onset when |δ| rises above
15 % of δmax; counter-steer when δ changes sign beyond 15 %; straighten when
|δ| falls below 10 % after a turn). `replayAttempt(record)` re-simulates
deterministically.

**Tests:**
- `recorder.test.ts › replaying a record reproduces the final state exactly`.
- `metrics.test.ts › counts direction changes`.
- `metrics.test.ts › detects START_TURN, COUNTER_STEER, STRAIGHTEN on the parallel reference`.
- `metrics.test.ts › final offset and heading error for a known pose`.

**Acceptance criteria:**
- [ ] Attempt key-event detection on each reference run matches its labelled
  events in order and type.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P5.S2 — Evaluation outcome and score

```yaml
id: P5.S2
requirements: [FR-15]
depends_on: [P5.S1]
parallelizable_with: [P5.S3, P5.S4]
tier: T2
effort: low
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** `evaluate(metrics, referenceMetrics, mode, parked) → Evaluation`.

**Scope:** in: `src/sim/evaluation.ts` with outcome rules and score formula of
FR-15, weights from `ScoringConfig`.

**Tests:**
- `evaluation.test.ts › reference-like attempt is CORRECT with score ≥ 90`.
- `evaluation.test.ts › one collision gives COMPLETED_WITH_ERRORS and −25`.
- `evaluation.test.ts › direction changes beyond reference + 2 give COMPLETED_WITH_ERRORS`.
- `evaluation.test.ts › extra direction change penalty is capped at −20`.
- `evaluation.test.ts › not parked gives NOT_COMPLETED and 0`.
- `evaluation.test.ts › exam over 3 min loses 10 points; practice does not`.

**Acceptance criteria:**
- [ ] FR-15 rules exactly as specified.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P5.S3 — Diagnosis engine

```yaml
id: P5.S3
requirements: [FR-16]
depends_on: [P5.S1]
parallelizable_with: [P5.S2, P5.S4]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** `diagnose(attempt, reference, scenario) → Diagnosis[]` (max 3,
ordered) with message codes and parameters.

**Scope:** in: `src/sim/diagnosis.ts`; message keys `diag.*` in both i18n files
(real Spanish and English text with `{distance}`, `{obstacle}` placeholders).
Out: UI.

**Implementation notes:** follow FR-16. Priority: collisions > missing events >
early/late > insufficient steer > final positioning. Distances rounded to 0.1 m.

**Tests:**
- `diagnosis.test.ts › reference attempt yields "clean manoeuvre"`.
- `diagnosis.test.ts › turning 1 m late is reported as late by 1.0 m` (built by delaying the START_TURN segment of the perp-rev script).
- `diagnosis.test.ts › turning early is reported as early`.
- `diagnosis.test.ts › half lock reports insufficient steering`.
- `diagnosis.test.ts › parallel attempt without counter-steer reports it`.
- `diagnosis.test.ts › collision is reported first with obstacle and direction`.
- `diagnosis.test.ts › at most three items`.

**Acceptance criteria:**
- [ ] Every message key exists in `es.json` and `en.json`.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P5.S4 — Guidance engine and guidance steps

```yaml
id: P5.S4
requirements: [FR-12]
depends_on: [P4.S2, P4.S3]
parallelizable_with: [P5.S1, P5.S2, P5.S3]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** a step engine that turns scenario guidance steps and the reference
trajectory into the current hint, corrective hints and the next ghost pose.

**Scope:** in: `src/sim/guidance.ts` (predicates of FR-12, `GuidanceEngine.update(state) → { hintKey, params, ghostPose?, corrective }`),
guidance steps for the 5 templates (mirrored automatically), hint keys `hint.*`
in both i18n files.

**Implementation notes:** predicates refer to reference key events by type and
index (`nearPoint({event: 'START_TURN', index: 0}, 0.4)`), never to absolute
coordinates. Corrective hint when the car passes the next marker by > 1.5 m or
moves away from the reference path by > 1.5 m.

**Tests:**
- `guidance.test.ts › driving each reference script walks through every step in order and ends at the final hint` (all 10 variants).
- `guidance.test.ts › overshooting the marker gives the corrective hint`.
- `guidance.test.ts › predicates are mirror-invariant (left variant uses the mirrored side)`.
- `guidance.test.ts › ghost pose is the next key-event pose`.

**Acceptance criteria:**
- [ ] No guidance step uses absolute coordinates.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P5.S5 — Mode rules and attempt lifecycle

```yaml
id: P5.S5
requirements: [FR-12, FR-13, FR-14, FR-15]
depends_on: [P5.S2, P5.S3, P5.S4, P3.S4]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** session supports guided/practice/exam with their rules and produces
an `AttemptResult` (evaluation + diagnosis + record) when the attempt ends.

**Scope:** in: `src/game/modes.ts` (`ModeRules`: hints, ghost, referencePath,
centerKey, invasionWarning, collisionWarning, timeLimit), session changes:
`centerAllowed` per mode, exam time limit 5 min, `finish()` (give up) →
`NOT_COMPLETED`, parked → result; test hooks `mode`, `hintKey`, `outcome`.
Phase E2E specs. Out: screens.

**Tests:**
- `modes.test.ts › rules table matches FR-12/13/14`.
- `session.test.ts › exam ends NOT_COMPLETED at the time limit`.
- `session.test.ts › finish() ends NOT_COMPLETED`.
- `session.test.ts › parked attempt produces evaluation and diagnosis`.
- `session.test.ts › C centres only in guided mode`.
- E2E `e2e/modes.spec.ts`.

**Acceptance criteria:**
- [ ] Phase-level E2E tests pass.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P6 — Learning UI

**Goal:** the complete 2D product: languages, menus, persistence, guided
overlays, results, demo and replay.

**Exit criteria:** full E2E flow green; manual walkthrough of every screen with
keyboard only.

**Phase-level tests** (`e2e/flow.spec.ts`):
- menu → scenario → guided → drive the reference (keyboard + stepTicks) →
  results show `CORRECT` and the "clean manoeuvre" diagnosis → replay plays to
  the end → back to menu shows the best result;
- switching language to English changes menu texts; reload keeps English and
  the best result (localStorage);
- "Watch the manoeuvre" plays to the end and shows the key-event captions;
- every screen is operable with the keyboard only (Tab/Enter/Esc).

```mermaid
graph TD
  P6.S1 --> P6.S2
  P6.S1 --> P6.S3
  P6.S1 --> P6.S4
  P6.S2 --> P6.S5
  P6.S4 --> P6.S6
  P6.S2 --> P6.S6
  P6.S5 --> P6.S7
  P6.S6 --> P6.S7
  P6.S3 --> P6.S7
```

Parallel: P6.S2, P6.S3, P6.S4 after P6.S1; P6.S5 with P6.S6.

#### P6.S1 — Internationalisation

```yaml
id: P6.S1
requirements: [FR-19]
depends_on: [P5.S5]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** real i18n with Spanish and English and a language switch.

**Scope:** in: `src/i18n/i18n.ts` (`t(key, params)`, `setLanguage`, change
listeners, fallback to Spanish and to the key), complete `es.json` / `en.json`
for every existing string, replace the temporary `t`. Out: settings screen
(P6.S2).

**Tests:**
- `i18n.test.ts › es.json and en.json have identical key sets`.
- `i18n.test.ts › interpolates parameters`.
- `i18n.test.ts › missing key falls back to the key itself`.
- `i18n.test.ts › no hard-coded user-visible strings in src/ui` (scan for string literals in `textContent`/`innerText` assignments).

**Acceptance criteria:**
- [ ] All visible text comes from the catalogues.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S2 — Menus, settings and persistence

```yaml
id: P6.S2
requirements: [FR-20, FR-21, NFR-7]
depends_on: [P6.S1]
parallelizable_with: [P6.S3, P6.S4]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** main menu, scenario selection (grouped, with best results), mode
selection, pause overlay, settings (language, reset progress) and
localStorage persistence.

**Scope:** in: `src/ui/menu.ts`, `scenarioSelect.ts`, `pause.ts`,
`settings.ts`, `src/game/persistence.ts` (versioned key
`parkingAcademy.v1`, schema validation, safe on corrupt data), simple screen
router. Out: results, demo, replay screens.

**Tests:**
- `persistence.test.ts › saves and loads best results per scenario and mode`.
- `persistence.test.ts › keeps the higher score only`.
- `persistence.test.ts › corrupt JSON is ignored`.
- `persistence.test.ts › reset clears progress but keeps language`.
- `scenarioSelect.test.ts › groups the 10 variants by manoeuvre and shows best results` (happy-dom).
- `pause.test.ts › Esc toggles the overlay and focus moves to Resume`.

**Acceptance criteria:**
- [ ] Every screen reachable and operable with keyboard only.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S3 — Guided overlays and practice warnings

```yaml
id: P6.S3
requirements: [FR-12, FR-13, FR-14]
depends_on: [P6.S1]
parallelizable_with: [P6.S2, P6.S4]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** draw the guided aids and show mode-dependent warnings.

**Scope:** in: `src/render2d/overlays.ts` (faint reference path, ghost car
outline at the next key-event pose, key-event markers), hint panel in the HUD,
invasion warning visibility by mode rules.

**Tests:**
- `overlays.test.ts › guided renders ghost and reference path; practice and exam do not` (mock context).
- `hud.test.ts › hint panel shows the translated hint and hides outside guided`.
- `hud.test.ts › invasion warning only in guided and practice`.

**Acceptance criteria:**
- [ ] Overlays follow `ModeRules` exclusively (no mode checks in renderers).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S4 — Results screen

```yaml
id: P6.S4
requirements: [FR-15, FR-16]
depends_on: [P6.S1]
parallelizable_with: [P6.S2, P6.S3]
tier: T2
effort: low
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** results screen with outcome, score, metrics vs reference and the
diagnosis messages; buttons Retry, Replay, Back.

**Scope:** in: `src/ui/results.ts`; saves best result via persistence when
available (wire later if P6.S2 not done: inject a persistence interface).

**Tests:**
- `results.test.ts › renders outcome, score and metrics` (happy-dom).
- `results.test.ts › renders up to three translated diagnosis messages with parameters`.
- `results.test.ts › retry restarts the same scenario and mode`.

**Acceptance criteria:**
- [ ] Wording is encouraging (learning, not competition).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S5 — Demo "Watch the manoeuvre"

```yaml
id: P6.S5
requirements: [FR-17]
depends_on: [P6.S2]
parallelizable_with: [P6.S6]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** animated playback of the reference manoeuvre with front- and
rear-axle traces and captions.

**Scope:** in: `src/ui/demo.ts`, `src/game/playback.ts` (shared with replay:
play/pause, speed 0.5/1/2, seek to tick), trace drawing in `overlays.ts`.

**Tests:**
- `playback.test.ts › advances ticks according to speed`.
- `playback.test.ts › seek renders the state at that tick`.
- `demo.test.ts › shows each key-event caption when reached` (happy-dom + fake timers).
- E2E part of `e2e/flow.spec.ts` (demo).

**Acceptance criteria:**
- [ ] Front and rear traces are visibly different colours with a legend.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S6 — Replay of the attempt

```yaml
id: P6.S6
requirements: [FR-18]
depends_on: [P6.S2, P6.S4]
parallelizable_with: [P6.S5]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** replay the recorded attempt with the reference ghost and both paths,
scrub bar and diagnosis markers.

**Scope:** in: `src/ui/replay.ts` using `replayAttempt` and `playback.ts`
(create `playback.ts` here if P6.S5 has not, with the same API).

**Tests:**
- `replay.test.ts › replay final state equals the attempt final state`.
- `replay.test.ts › scrub bar seeks to the chosen tick`.
- `replay.test.ts › diagnosis markers are placed at attempt event poses`.
- E2E part of `e2e/flow.spec.ts` (replay).

**Acceptance criteria:**
- [ ] Replay is driven by re-simulation, not by stored poses.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P6.S7 — Full-flow E2E and user documentation

```yaml
id: P6.S7
requirements: [FR-21, NFR-1, NFR-6, NFR-7]
depends_on: [P6.S3, P6.S5, P6.S6]
parallelizable_with: []
tier: T3
effort: medium
models:
  claude-code: claude-haiku-5-5
  codex: gpt-6.1-terra
  gemini: gemini-3.8-flash
```

**Goal:** the phase-level E2E flow and a README for players and developers.

**Scope:** in: `e2e/flow.spec.ts`, `e2e/offline.spec.ts` (block all
non-localhost requests and assert the game still loads and no external request
was attempted), `README.md` (what it is, controls table, modes, how to run,
how to test, how to run the orchestrator), viewport test at 1280×720.

**Tests:**
- `e2e/flow.spec.ts` (phase-level list).
- `e2e/offline.spec.ts › no external requests`.
- `e2e/layout.spec.ts › HUD and canvas fit at 1280×720 without overlap of the target spot`.

**Acceptance criteria:**
- [ ] README controls table matches FR-5.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P7 — First-person 3D view

**Goal:** an optional first-person view with interior, three working mirrors
and an automatic rear camera with dynamic guide lines, sharing the same
simulation.

**Exit criteria:** E2E below green with WebGL; FPS and render-target limits
respected; 2D product unaffected.

**Phase-level tests** (`e2e/first-person.spec.ts`, Chromium launched with
`--use-angle=swiftshader --enable-unsafe-swiftshader`):
- `V` switches to first-person (`view: 'first-person'`) and back;
- selecting R while stopped shows the rear camera (`rearCameraVisible: true`);
  selecting D hides it;
- `mirrorsActive` lists the three mirrors and their last render tick advances;
- steering left rotates the 3D steering wheel (hook exposes wheel rotation);
- the reference script still parks the car in first-person view;
- screenshot of the canvas is not blank (pixel variance check).

```mermaid
graph TD
  P7.S1 --> P7.S2
  P7.S1 --> P7.S3
  P7.S1 --> P7.S4
  P7.S2 --> P7.S5
  P7.S3 --> P7.S5
  P7.S4 --> P7.S5
```

Parallel: P7.S2, P7.S3, P7.S4 after P7.S1.

#### P7.S1 — 3D scene, driver camera and view toggle

```yaml
id: P7.S1
requirements: [FR-22, FR-5]
depends_on: [P6.S7]
parallelizable_with: []
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** build a Three.js scene from scenario data and render it from the
driver's eye, switching with `V`.

**Scope:** in: dependencies `three` and `@types/three` (exact versions),
`src/render3d/scene.ts` (ground plane, line meshes, boxes for cars and kerbs,
cylinders for poles, one directional + ambient light), `driverCamera.ts`
(world `(x, y)` → Three `(x, 0, −y)`; eye 1.2 m high, 0.35 m left of the
centre line, ≈ 1.1 m ahead of the rear axle; FOV 70°), `renderer3d.ts`, view
toggle in session and HUD, minimap (reuse `renderer2d` on a small canvas) per
mode rules; lazy-load the 3D module (dynamic `import()`) so the 2D game does
not load Three.js until needed.

**Tests:**
- `scene.test.ts › builds one mesh per obstacle with matching size and position` (Three.js runs headless for scene graph tests; no WebGL).
- `driverCamera.test.ts › camera follows pose and heading`.
- `session.test.ts › V toggles view; exam hides the minimap`.

**Acceptance criteria:**
- [ ] The 2D bundle does not include Three.js (check the build output chunks).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P7.S2 — Interior: dashboard and steering wheel

```yaml
id: P7.S2
requirements: [FR-22]
depends_on: [P7.S1]
parallelizable_with: [P7.S3, P7.S4]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** a minimal interior attached to the driver camera rig.

**Scope:** in: `src/render3d/interior.ts` (dashboard box, windscreen frame
pillars, steering wheel torus + spokes rotating by `δ × steeringRatio`),
test hook `wheelRotation`.

**Tests:**
- `interior.test.ts › wheel rotation equals delta × steering ratio`.
- `interior.test.ts › interior moves with the camera rig`.

**Acceptance criteria:**
- [ ] The interior leaves the windscreen view mostly clear (dashboard below
  ≈ 25 % of the screen height).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P7.S3 — Mirrors

```yaml
id: P7.S3
requirements: [FR-23, NFR-2]
depends_on: [P7.S1]
parallelizable_with: [P7.S2, P7.S4]
tier: T2
effort: high
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** interior and two side mirrors rendered from auxiliary cameras into
low-resolution render targets, flipped horizontally.

**Scope:** in: `src/render3d/mirrors.ts` (three `PerspectiveCamera`s looking
backwards from the mirror positions, `WebGLRenderTarget`s ≤ 256×128 for side
mirrors and ≤ 512×128 for the interior one, displayed on planes in the interior
with the texture `repeat.x = −1`), hook `mirrorsActive` with last render tick.
Hide the player's own interior from mirror cameras with layers.

**Tests:**
- `mirrors.test.ts › three mirror cameras look backwards relative to heading`.
- `mirrors.test.ts › mirror textures are horizontally flipped`.
- `mirrors.test.ts › render targets respect the size limits`.

**Acceptance criteria:**
- [ ] A parked car on the right appears in the right mirror on the correct side.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P7.S4 — Path prediction and rear camera

```yaml
id: P7.S4
requirements: [FR-24]
depends_on: [P7.S1]
parallelizable_with: [P7.S2, P7.S3]
tier: T1
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6-astra
  gemini: gemini-3-pro-preview
```

**Goal:** `predictPath` in the sim and a rear camera overlay that appears in R
with distance lines and dynamic trajectory lines.

**Scope:** in: `src/sim/predict.ts` (`predictPath(pose, delta, distance, gear, config)` →
left/right rear-corner paths using `integratePose`), `src/render3d/rearCamera.ts`
(camera at rear bumper, 0.9 m high, pitched down ≈ 25°, FOV 120°, render
target ≤ 480×270, overlay top-right), guide lines drawn as 3D lines on the
ground projected through the same camera (distance lines at 0.5/1/2 m, dynamic
lines for the two rear corners over 3 m), auto show/hide on gear, hook
`rearCameraVisible`.

**Tests:**
- `predict.test.ts › straight wheel gives straight parallel lines`.
- `predict.test.ts › predicted path equals the simulated path for constant input` (reverse, left lock, 3 m).
- `predict.test.ts › mirror invariance`.
- `rearCamera.test.ts › visible in R even when stopped, hidden in D`.
- `rearCamera.test.ts › dynamic lines update when delta changes`.

**Acceptance criteria:**
- [ ] Guide lines come from `predictPath`, not from a separate formula.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P7.S5 — First-person E2E and performance

```yaml
id: P7.S5
requirements: [FR-22, FR-23, FR-24, NFR-2]
depends_on: [P7.S2, P7.S3, P7.S4]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** phase-level E2E specs and a performance pass.

**Scope:** in: `e2e/first-person.spec.ts` (phase list) with a separate
Playwright project using the SwiftShader flags; an FPS meter shown with
`?fps=1`; dispose of Three.js resources when leaving the view (no leaks across
10 toggles); update README with the first-person controls.

**Tests:**
- `e2e/first-person.spec.ts` (phase-level list).
- `renderer3d.test.ts › toggling 10 times keeps geometry and texture counts constant`.

**Acceptance criteria:**
- [ ] Manual check on desktop: ≥ 50 FPS at 1920×1080 with mirrors and rear
  camera (record the measured value in DECISIONS.md).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P8 — Kerbs and mirror visibility

**Goal:** the player can see kerbs and pavements, both directly and in the
side mirrors, and can tilt the side mirrors down to check the kerb.

**Exit criteria:** unit and E2E suites green; all ten reference scripts still
park collision-free; driver view overlays still clear of the mirrors.

**Phase-level tests** (`e2e/first-person.spec.ts`, `e2e/layout.spec.ts`):
- in every scenario with a kerb, the top-down canvas shows the kerb colour
  along the target spot;
- `mirrorTilt` changes with the tilt keys, is clamped to its range and
  survives a reload;
- at 560×560, 1100×460 and 1920×1080 the side mirrors are fully on screen and
  do not overlap the minimap or sensor panel.

```mermaid
graph TD
  P8.S1
  P8.S2 --> P8.S3
  P8.S1 --> P8.S4
  P8.S3 --> P8.S4
```

Parallel: P8.S1 and P8.S2.

#### P8.S1 — Visible kerbs and pavements

```yaml
id: P8.S1
requirements: [FR-26]
depends_on: [P7.S5]
parallelizable_with: [P8.S2]
tier: T2
effort: high
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** kerbs and pavements are easy to see in every scenario that has them, and perpendicular spots end at a kerb instead of a wall.

**Scope:** in: kerb and pavement colours in `src/render2d/palette.ts` and the 3D
materials (`src/render3d/scene.ts`) with clear contrast against asphalt; the
pavement drawn in the top-down view behind every kerb; in `perpRev.ts` and
`perpFwd.ts` replace the back wall of the spot row with a `kerb` obstacle plus
pavement (the same 0.15 m height used for parallel). Re-run and, only if
needed, adjust the perpendicular reference start poses (log any change in
DECISIONS.md). out: mirror changes, new scenarios.

**Tests:**
- `templates.test.ts › perpendicular scenarios end the spot row with a kerb, not a wall`.
- `renderer2d.test.ts › a pavement is drawn behind every kerb`.
- `scene.test.ts › kerb and pavement colours differ clearly from asphalt` (contrast ratio ≥ 1.5).
- `scripts.test.ts` (existing) still parks all ten variants within tolerance.

**Acceptance criteria:**
- [ ] Screenshot of one perpendicular and one parallel scenario, top-down and
  first-person, shows the kerb as a distinct edge (attach to DECISIONS.md entry).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P8.S2 — Larger side mirrors pitched down

```yaml
id: P8.S2
requirements: [FR-27]
depends_on: [P7.S5]
parallelizable_with: [P8.S1]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** side mirrors that are bigger without dominating the view and look slightly down at the kerb.

**Scope:** in: `src/render3d/mirrors.ts` — enlarge `SIDE_PANE` (about +30 % area,
keep the 2:1 render-target ratio and the NFR-2 size limits), add a `pitch`
to `MirrorSpec` applied in `placeMirror` (default about −10°, interior mirror
stays level), widen the side `fov` a little if the kerb is still out of
frame; update `sidePaneOffset`/`widthBetweenSideMirrors` and the assumed
mirror position used by `--panel-scale` (DECISIONS #75) so the bottom panels
stay clear. out: user control of the tilt (P8.S3).

**Tests:**
- `mirrors.test.ts › side mirror cameras are pitched down by the default tilt; interior is level`.
- `mirrors.test.ts › side panes are larger than in P7 and stay inside the view at aspect 1.0, 2.4 and 16/9`.
- `mirrors.test.ts › render targets respect the size limits` (existing).
- the panel-scale test from #75 updated to the new mirror position, still passing.

**Acceptance criteria:**
- [ ] Parked along the kerb in `par-rev-right`, the kerb is visible in the
  right mirror near its bottom edge (screenshot in DECISIONS.md).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P8.S3 — Mirror tilt control

```yaml
id: P8.S3
requirements: [FR-28, FR-25, FR-20]
depends_on: [P8.S2]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** the player can level or lower the side mirrors and the choice is remembered.

**Scope:** in: a `mirrorTilt` setting (degrees, steps of 3°, range 0° to −20°,
default from P8.S2) in `src/game/persistence.ts`; keys (proposal: `PageUp`/
`PageDown`, reset with `Home`; log the final choice in DECISIONS.md) and an
on-screen ▲/▼/reset control next to the mirrors, keyboard reachable (NFR-7);
`Mirrors.setTilt(deg)` applied in `placeMirror`; `mirrorTilt` in the test
hook; Spanish and English labels and controls help in `es.json`/`en.json`.
Works in every mode (it is a mirror adjustment, not a driving aid). out: per-
mirror independent tilt.

**Tests:**
- `mirrors.test.ts › setTilt changes the pitch of both side cameras and clamps to the range`.
- `persistence.test.ts › mirror tilt is saved and restored; invalid values fall back to the default`.
- `input.test.ts › tilt keys step the tilt and reset restores the default`.
- `i18n.test.ts` (existing key-parity test) passes with the new keys.

**Acceptance criteria:**
- [ ] With the control the kerb can be brought into the middle of the mirror
  and back to a level view, by keyboard and by mouse/touch.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P8.S4 — P8 E2E and visual check

```yaml
id: P8.S4
requirements: [FR-26, FR-27, FR-28]
depends_on: [P8.S1, P8.S3]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** phase-level E2E specs and a visual regression pass.

**Scope:** in: the phase-level tests above in `e2e/first-person.spec.ts` and
`e2e/layout.spec.ts`; README controls updated with the tilt keys. out: new
features.

**Tests:**
- the phase-level E2E list of P8.

**Acceptance criteria:**
- [ ] Manual check on desktop: mirrors are readable, not oversized, FPS still
  ≥ 50 at 1080p (record in DECISIONS.md).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## P9 — Challenge mode

**Goal:** a "Challenge" mode with Practice rules and much less room to
manoeuvre, for the tight car parks and streets found in real life.

**Exit criteria:** every catalogue scenario has a challenge geometry whose
reference script parks collision-free within tolerance; the mode is
selectable to the right of Exam; unit and E2E suites green.

**Phase-level tests** (`e2e/modes.spec.ts`):
- the mode selector shows Guided, Practice, Exam, Challenge in that order;
- selecting Challenge loads the scenario with `mode: 'challenge'` and the
  narrow geometry (hook bounds smaller than in Practice, same target polygon);
- Practice rules apply: no hints, no ghost, warnings shown, sensors and
  minimap available, no time limit;
- the demo ("Watch the manoeuvre") in Challenge plays the challenge
  reference script and parks.

```mermaid
graph TD
  P9.S1 --> P9.S2
  P9.S1 --> P9.S3
  P9.S2 --> P9.S4
  P9.S3 --> P9.S4
```

Parallel: P9.S2 and P9.S3 after P9.S1.

#### P9.S1 — Challenge geometry for every template

```yaml
id: P9.S1
requirements: [FR-29, FR-9]
depends_on: [P8.S4]
parallelizable_with: []
tier: T3
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** a narrower manoeuvring space for each template, with the target spot unchanged.

**Scope:** in: a `CHALLENGE_GEOMETRY` per template (perpendicular, parallel, angled)
built with the existing geometry parameters — smaller `aisleWidth` and tighter
`bounds`, closed by obstacles on the far side of the aisle (parked cars or a
wall/kerb, as on a real street) — and `getScenario(id, { challenge: true })`
in `src/sim/scenario/catalog.ts` covering the ten variants (mirror transform
included). Starting values to calibrate (log the final ones in DECISIONS.md):
perpendicular aisle 6 → 4.5 m, angled 6 → 4 m, parallel lane 6 → 3.8 m with
cars parked opposite. Must be solvable with the default vehicle (turning
radius from `config.ts`). Do not touch tolerances in `config.ts`. out: UI.

**Tests:**
- `catalog.test.ts › every challenge scenario keeps the target polygon and heading of its normal variant`.
- `catalog.test.ts › every challenge scenario has a smaller aisle and smaller bounds area than its normal variant`.
- `catalog.test.ts › challenge start pose is collision-free and inside bounds`.
- `mirror.test.ts › left challenge variants mirror the right ones`.

**Acceptance criteria:**
- [ ] The reduced space is at least 20 % smaller in area than the normal one
  for every template.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P9.S2 — Challenge reference scripts

```yaml
id: P9.S2
requirements: [FR-11, FR-29]
depends_on: [P9.S1]
parallelizable_with: [P9.S3]
tier: T3
effort: high
models:
  claude-code: claude-opus-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** a validated reference manoeuvre for each challenge scenario, used for evaluation and the demo.

**Scope:** in: ten challenge scripts in `src/sim/reference/` (more direction changes
are expected; keep them human-plausible), registered so that the evaluation
(FR-15) and the diagnosis compare against the challenge reference, and key
events/captions for the demo. If a geometry from P9.S1 cannot be solved
cleanly in 3 attempts, widen that aisle by the smallest step that works and
log it in DECISIONS.md. out: UI.

**Tests:**
- `scripts.test.ts › every challenge script parks collision-free within 0.15 m and 2°`.
- `recorder.test.ts › challenge references replay exactly`.
- `diagnosis.test.ts › challenge reference attempts diagnose cleanly`.

**Acceptance criteria:**
- [ ] No challenge script needs more than 3 extra direction changes over its
  normal counterpart (otherwise record why in DECISIONS.md).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P9.S3 — Challenge mode rules and selector

```yaml
id: P9.S3
requirements: [FR-29, FR-13, FR-19, FR-25]
depends_on: [P9.S1]
parallelizable_with: [P9.S2]
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** the player can choose Challenge to the right of Exam and play with Practice rules.

**Scope:** in: `'challenge'` in `Mode` with the Practice rules in `MODE_RULES`,
`MINIMAP_ALLOWED` and `SENSORS_ALLOWED` (`src/game/modes.ts`); `Session`
loads the challenge geometry for this mode; the button to the right of
Exam in the router/menu (keyboard reachable); "Desafío"/"Challenge" texts
and a one-line description in `es.json`/`en.json`; results screen and saved
progress record the mode; the top-down camera and minimap frame the smaller
bounds. out: new scoring rules (Challenge uses the Practice evaluation).

**Tests:**
- `modes.test.ts › challenge rules equal practice rules`.
- `session.test.ts › challenge mode loads the challenge geometry with the same target`.
- `router.test.ts › mode buttons render in order guided, practice, exam, challenge`.
- `i18n.test.ts` key parity with the new keys.

**Acceptance criteria:**
- [ ] The button sits to the right of Exam and reads "Desafío" in Spanish.

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

#### P9.S4 — Challenge E2E and documentation

```yaml
id: P9.S4
requirements: [FR-29]
depends_on: [P9.S2, P9.S3]
parallelizable_with: []
tier: T2
effort: medium
models:
  claude-code: claude-sonnet-5-5
  codex: gpt-6.1-sol
  gemini: gemini-3-pro-preview
```

**Goal:** phase-level E2E specs and user documentation for Challenge.

**Scope:** in: the phase-level tests above in `e2e/modes.spec.ts`; README section on
the modes updated. out: new features.

**Tests:**
- the phase-level E2E list of P9.

**Acceptance criteria:**
- [ ] Manual check: every challenge scenario feels clearly tighter than
  Practice and can be completed by hand (record in DECISIONS.md).

**Definition of done:**
- [ ] All tests listed above pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build and lint pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated.

---

## Requirement coverage

| Requirement | Subtasks |
|---|---|
| FR-1 | P1.S1, P1.S4, P1.S5 |
| FR-2 | P1.S2, P1.S5 |
| FR-3, FR-4 | P1.S3, P1.S5 |
| FR-5 | P2.S1, P7.S1 |
| FR-6 | P2.S2 |
| FR-7 | P2.S3, P3.S4 |
| FR-8 | P1.S1, P3.S1, P3.S4 |
| FR-9 | P1.S6, P3.S3, P4.S2, P4.S3 |
| FR-10 | P3.S2, P3.S4 |
| FR-11 | P4.S1, P4.S2, P4.S3 |
| FR-12 | P5.S4, P5.S5, P6.S3 |
| FR-13, FR-14 | P5.S5, P6.S3 |
| FR-15 | P5.S1, P5.S2, P5.S5, P6.S4 |
| FR-16 | P5.S3, P6.S4 |
| FR-17 | P6.S5 |
| FR-18 | P5.S1, P6.S6 |
| FR-19 | P6.S1 |
| FR-20 | P6.S2 |
| FR-21 | P2.S3, P6.S2, P6.S7 |
| FR-22 | P7.S1, P7.S2, P7.S5 |
| FR-23 | P7.S3, P7.S5 |
| FR-24 | P7.S4, P7.S5 |
| FR-25 | P0.S2, P2.S3, P3.S4 |
| NFR-1 | P0.S1, P6.S7 |
| NFR-2 | P7.S3, P7.S5 |
| NFR-3 | P1.S5, P2.S3 |
| NFR-4 | P0.S1, P1.S5 |
| NFR-5 | P0.S2 |
| NFR-6 | P2.S3, P6.S7 |
| NFR-7 | P6.S2, P6.S7 |
| NFR-8 | P0.S1, P0.S3 |
| NFR-9 | P1.S1 |
| FR-26 | P8.S1, P8.S4 |
| FR-27 | P8.S2, P8.S4 |
| FR-28 | P8.S3, P8.S4 |
| FR-29 | P9.S1, P9.S2, P9.S3, P9.S4 |
