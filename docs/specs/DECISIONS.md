# Decision log

Append-only. Each entry: date, context, decision, alternatives, decided by,
affected subtasks. Execution-time assumptions are appended by agents with the
next number.

---

### #1 — Top-down 2D first, first-person 3D as the last phase
- **Date:** 2026-12-09
- **Context:** an earlier draft was a 3D first-person simulator. That view is
  more realistic, but in first person a beginner cannot see the wheels, and
  mirrors, the rear camera and visual tests add about 1.5–2× the work.
- **Decision:** the MVP is top-down 2D. The simulation is independent of the
  view. First-person 3D (interior, mirrors, rear camera) is phase P7 of this
  plan.
- **Alternatives:** 2D only; 3D first-person from the start.
- **Decided by:** user (discovery).
- **Affects:** all; P7.

### #2 — Stack: Vite + TypeScript + Canvas 2D, no game engine (overrides the Angular default)
- **Date:** 2026-12-09
- **Context:** single-screen canvas game, no backend. Phaser's physics does not
  fit the kinematic bicycle model; Angular adds weight without value.
- **Decision:** Vite + TypeScript + Canvas 2D; Vitest; Playwright; Three.js
  only in P7.
- **Alternatives:** Phaser 3; Angular shell with a canvas.
- **Decided by:** user (discovery).
- **Affects:** P0 onwards.

### #3 — Executing agents
- **Date:** 2026-12-09
- **Decision:** the plan is run by Codex and/or Claude Code on the user's Windows
  machine. Gemini CLI models are declared as well so any of the three can run it.
- **Recommendation recorded:** unattended runs need broad permissions; prefer a
  devcontainer or disposable VM when possible.
- **Decided by:** user (discovery).

### #4 — Scope of manoeuvres
- **Date:** 2026-12-09
- **Decision:** 10 variants in the MVP: perpendicular reverse and forward,
  parallel reverse, angled forward and reverse, each on the right and the left.
- **Decided by:** user (discovery).
- **Affects:** P1.S6, P3.S3, P4.

### #5 — Learning features in scope
- **Date:** 2026-12-09
- **Decision:** guided / practice / exam modes, "Watch the manoeuvre" demo,
  replay of the attempt against the reference, diagnosis of errors.
- **Decided by:** user (discovery).
- **Affects:** P5, P6.

### #6 — Steering holds its position when keys are released
- **Date:** 2026-12-09
- **Context:** in a real car at manoeuvring speed the wheel does not self-centre
  noticeably; holding position teaches counter-steering.
- **Decision:** the angle is kept when Left/Right are released; key `C` centres
  the wheel progressively, only in guided mode.
- **Alternatives:** auto-centre; configurable.
- **Decided by:** user (discovery).
- **Affects:** P1.S2, P5.S5.

### #7 — Opposite arrow while moving: brake and change
- **Date:** 2026-12-09
- **Decision:** the opposite arrow brakes; at speed 0 the gear switches and, if
  still held, the car accelerates the other way. Up + Down together only brakes.
- **Alternatives:** brake and wait for key release.
- **Decided by:** user (discovery).
- **Affects:** P1.S3.

### #8 — Languages and persistence
- **Date:** 2026-12-09
- **Decision:** UI in Spanish (default) and English with a selector; code and
  docs in English. `localStorage` keeps language, last mode and best results.
- **Decided by:** user (discovery).
- **Affects:** P2.S3, P6.S1, P6.S2.

### #9 — Reference manoeuvres: fixed start pose + scripted inputs + mirror
- **Date:** 2026-12-09
- **Context:** the demo, guided mode, replay overlay and diagnosis need an
  ideal trajectory for 10 variants.
- **Decision:** each right-hand template has a fixed start pose and a
  hand-written input script; left variants are mirrored. Tests prove each script
  parks. A geometric planner is future work.
- **Alternatives:** geometric planner from any pose (more robust, much more
  complex and risky for unattended agents).
- **Decided by:** user (discovery).
- **Affects:** P4, P5.S3, P5.S4, P6.S5, P6.S6.

### #10 — Git: one commit per subtask, never push
- **Date:** 2026-12-09
- **Decision:** agents commit each completed subtask with Conventional Commits
  `type(Pn.Sm): summary`. Agents never push, force-push or rewrite history.
- **Decided by:** user (discovery).

### #11 — Project location
- **Date:** 2026-12-09
- **Decision:** `C:\work\ws\wsClaude\parking-academy`, its own Git repository.
- **Decided by:** user (discovery).

### #12 — Assumptions taken by the spec author (confirmed by the user in the discovery summary)
- **Date:** 2026-12-09
- Units metres/radians/seconds; fixed 60 Hz tick with exact arc integration;
  determinism makes replay a matter of storing InputFrames.
- Default car 4.2 × 1.8 m, wheelbase 2.6 m, max steer 35°, 1.5 s lock to lock,
  6 km/h forward and 4 km/h reverse; all configurable.
- Collisions with OBB + SAT; the car stops at the previous pose; one count per
  contact episode.
- Parked: inside the spot (5 cm tolerance), heading within 5°, no contact,
  stopped ≥ 1 s; parallel also ≤ 0.30 m from the kerb.
- Evaluation outcomes and score formula as FR-15; diagnosis as FR-16.
- E2E reads game state through `window.__parkingAcademy` (only with
  `?testHooks=1`), Chromium only; P7 uses SwiftShader WebGL.
- Out of scope: mobile/touch, traffic, pedestrians, sound, backend, accounts.
- **Decided by:** spec author; confirmed by user.

### #13 — TypeScript 6.0.3 instead of 7.x
- **Date:** 2026-12-09
- **Context:** TypeScript 7.0.2 is the npm `latest`, but typescript-eslint
  8.75 supports `>=4.8.4 <6.1.0`.
- **Decision:** pin TypeScript 6.0.3. Revisit when typescript-eslint supports 7.
- **Decided by:** spec author.
- **Affects:** P0.S1.

### #14 — Model matrix sources
- **Date:** 2026-12-09
- **Context:** model names checked on the Codex models page
  (learn.chatgpt.com/docs/models), Gemini CLI docs (geminicli.com model and
  configuration pages) and Claude Code's current model list.
- **Decision:** T1/T2/T3 = Claude `claude-opus-5-5` / `claude-sonnet-5-5` /
  `claude-haiku-5-5`; Codex `gpt-6.2-astra` / `gpt-6.2-sol` / `gpt-6.1-terra`;
  Gemini `gemini-3-pro-preview` / `gemini-3-pro-preview` / `gemini-3.8-flash`.
  Gemini CLI was replaced by Antigravity CLI for unpaid and Google One accounts
  on 2026-06-18; it still works with paid API or Vertex access. Codex effort
  `max` maps to `high` by default; switch to `xhigh` in `orchestrator.json` if
  your Codex CLI accepts it.
- **Decided by:** spec author.

### #15 — Codex CLI model compatibility on this Windows machine
- **Date:** 2026-12-09
- **Context:** The signed-in Codex CLI rejected GPT-6.2 Sol before P0.S1 could begin.
- **Decision:** Use GPT-6 Astra (T1), GPT-6.1 Sol (T2) and GPT-6.1 Terra (T3), verified with live CLI requests. Keep the planned per-task effort. Use the native Codex executable so the Windows batch shim cannot truncate multiline prompts.
- **Decided by:** Codex during orchestrated setup.

### #16 — Scaffolding boundary harness and formatting scope
- **Date:** 2026-12-09
- **Context:** The import-boundary test lives inside `src/sim` and needs Node file access, the TypeScript parser and Vitest to inspect every TypeScript file, including itself.
- **Decision:** Permit only the boundary test's explicit harness imports (`node:fs`, `node:path`, `node:url`, `typescript`, `vitest`) in that file. Scan every simulation TypeScript file, including tests, and reject every other external import and relative import leaving `src/sim`. Use the TypeScript AST to include re-exports, dynamic imports, require calls and import types. Pin Node type definitions for the Node-based test/configuration harness. Preserve existing specification and orchestration documents' authored formatting via `.prettierignore`; check all new source and configuration files.
- **Alternatives:** Move the scanner outside the specified test path; exclude all tests from the boundary check; reformat unrelated project documents.
- **Decided by:** agent Codex during P0.S1.
- **Affects:** P0.S1.
### #17 — Vitest worker pool on the Windows execution host
- **Date:** 2026-12-09
- **Context:** Vitest's default fork pool failed before running tests with `spawn EPERM` under the execution sandbox.
- **Decision:** Configure the supported `threads` pool while retaining the Node environment and test isolation. Both the targeted tests and the full unit suite pass with worker threads.
- **Alternatives:** Keep process workers and leave validation blocked by the host.
- **Decided by:** agent Codex during P0.S1.
- **Affects:** P0.S1.
### #18 — P0.S1 commit blocked by repository metadata permissions
- **Date:** 2026-12-09
- **Context:** Scaffolding is implemented. `npm ci`, targeted tests (2/2), the full unit suite (2/2), `npm run lint`, `npm run build`, dev-server HTTP checks and the temporary forbidden-`window` lint probe all passed. The probe was removed and the dev server was stopped.
- **Decision:** Mark P0.S1 BLOCKED because its required commit could not be created. Both `git add` and `git commit` failed with `Unable to create .git/index.lock: Permission denied`. This session explicitly grants only read access to `.git` and does not permit approval escalation. Leave the validated files in the working tree for a runner with writable Git metadata to stage and commit as `feat(P0.S1): scaffold Vite TypeScript project and unit harness`.
- **Alternatives:** None within this session's permissions; do not bypass the repository metadata restriction or report the subtask complete without its required commit.
- **Decided by:** agent Codex during P0.S1.
- **Affects:** P0.S1.
### #19 — Orchestrated runs work with read-only Git metadata
- **Date:** 2026-12-09
- **Decision:** Supersede the commit requirement in #10 and resolve the blocker in #18. Leave validated changes in the working tree. Subtasks advance on recorded acceptance and successful verification, including the existing unit and phase gates.
- **Decided by:** user during P0.S1.

### #20 — P0.S2 Playwright validation blocked by process permissions
- **Date:** 2026-12-09
- **Context:** The hook unit test (1/1), full unit suite (3/3), lint and production build pass. Both attempts to run `npm run test:e2e` failed with `spawn EPERM` while starting Playwright's configured web server. The required Playwright Chromium is not installed; `npx playwright install chromium` with a writable temporary browser directory also failed with `spawn EPERM` when starting its downloader.
- **Decision:** Mark P0.S2 BLOCKED until a runner permitting child processes can install Chromium and run both E2E tests. Preserve the implementation and test requirements.
- **Decided by:** agent Codex during P0.S2.
- **Affects:** P0.S2.

### #21 — P0.S2 Chromium verification in the host terminal
- **Date:** 2026-12-09
- **Decision:** Resolve #20 using the host terminal to install the pinned Playwright Chromium and run both E2E tests. Both passed, as did lint, the full unit suite and build. Mark P0.S2 DONE.
- **Affects:** P0.S2.

### #22 — P0.S3 phase E2E validation blocked by process permissions
- **Date:** 2026-12-09
- **Context:** The CI workflow and its unit test are implemented. The targeted test (1/1), full unit suite (4/4), lint and build pass. A clean `npm ci` succeeded using a workspace-local cache after the default cache was denied. The phase E2E command failed twice with `spawn EPERM` before tests started, matching the host restriction recorded in #20; a concurrent retry during the clean install could not load Playwright while dependencies were being replaced.
- **Decision:** Mark P0.S3 BLOCKED until a runner permitting child processes can run the phase E2E suite. Preserve the workflow and all tests for validation.
- **Decided by:** agent Codex during P0.S3.
- **Affects:** P0.S3.

### #23 — P0 phase validation from the host terminal
- **Date:** 2026-12-09
- **Decision:** Resolve #22 after a clean install with the workspace npm cache, passing lint, 4 unit tests, build and 2 Chromium tests from the host terminal. The workflow is ready for its first remote run once published.
- **Affects:** P0.S3 and P0.

### #24 — Math conventions and simulation test globals
- **Date:** 2026-12-09
- **Context:** P1.S1 requires pure geometry helpers and colocated unit tests. The existing boundary scanner permits no external imports in new simulation tests.
- **Decision:** Enable Vitest globals and their TypeScript declarations so new simulation tests need only internal imports; keep the boundary scanner unchanged. Use `angleDiff(from, to)` for the signed shortest rotation from the first angle to the second. Treat SAT edge/corner contact and polygon boundaries as inclusive, with a 1e-12 numerical allowance in metres. Polygon tolerance means Euclidean distance to the nearest boundary segment (a round buffer), checked at all four OBB corners as FR-10 specifies; accept simple polygons in either winding. Configuration defaults use metres, radians, seconds and m/s and are readonly and frozen.
- **Alternatives:** Permit Vitest imports in every simulation test; use square-expanded polygon corners instead of a Euclidean buffer.
- **Decided by:** agent Codex during P1.S1.
- **Affects:** P1.S1.
### #25 — Guided centring priority
- **Date:** 2026-12-09
- **Context:** FR-2 allows keys to combine but does not specify C together with steering arrows.
- **Decision:** When centring is allowed and C is held, move towards zero at the configured steering rate, taking priority over Left/Right. When centring is not allowed, ignore C and process the arrows normally.
- **Alternatives:** Let arrows override C; cancel both commands.
- **Decided by:** agent Codex during P1.S2.
- **Affects:** P1.S2.

### #26 — Transmission tick boundary
- **Date:** 2026-12-09
- **Context:** FR-4 describes braking to zero and changing direction; P1.S3's decision table explicitly checks the speed at the start of the tick and requires reversal to pass through zero.
- **Decision:** An opposite-arrow braking tick returns zero with the original gear. If the arrow remains held, the following tick switches gear and accelerates in the new direction. Space and Up+Down override gear requests even while stopped. Expose the gear-change flag for later attempt accounting; attempt state is outside P1.S3.
- **Alternatives:** Switch and accelerate during the braking tick, hiding the zero-speed state.
- **Decided by:** agent Codex during P1.S3.
- **Affects:** P1.S3.

### #27 — Kinematic arc threshold and geometry helpers
- **Date:** 2026-12-09
- **Context:** FR-1 defines the straight-line cutoff using `abs(tan(delta)) <= 1e-9`, while P1.S4's implementation notes apply that cutoff to curvature instead. The existing OBB type also requires an identifier.
- **Decision:** Follow FR-1's tangent cutoff. Evaluate its exact arc with the equivalent half-angle chord formula to avoid cancellation near zero steering. Use `player` as the body OBB identifier; both geometry helpers use the rear-axle pose and supplied vehicle dimensions.
- **Alternatives:** Use the plan's curvature cutoff; subtract nearly equal trigonometric values directly.
- **Decided by:** agent Codex during P1.S4.
- **Affects:** P1.S4.

### #28 — Simulation snapshots and tick numbering
- **Date:** 2026-12-09
- **Context:** P1.S5 specifies a composed configuration, state access and ticked gear events without prescribing their exact shape or event numbering.
- **Decision:** Accept `{ vehicle, physics }` configuration and `{ centerAllowed }` options. Always advance by `TICK_DT = 1/60`, using the default physics tick constant; a supplied physics tick does not change the fixed simulation rate. Count completed steps from 1 for events, with tick 0 after construction/reset. Gear events include the resulting gear. Copy configuration and initial/reset states, and return detached state snapshots so callers cannot mutate simulation internals or previous results.
- **Alternatives:** Number events from 0; expose mutable internal state; allow variable simulation ticks.
- **Decided by:** agent Codex during P1.S5.
- **Affects:** P1.S5.
### #29 — Scenario geometry and mirror data conventions
- **Date:** 2026-12-09
- **Context:** P1.S6 needs concrete shapes for bounds, spot lines and target data, with guidance and reference scripts deferred by its scope.
- **Decision:** Use min/max axis bounds, named spots containing line segments, and target polygons with a required heading and optional kerb edge. Keep guidance an empty typed placeholder and the reference script id empty until their planned subtasks. Mirror side-qualified scenario, name and script identifiers by their terminal `-right`/`-left` suffix; preserve local obstacle and spot ids. Reflect polygon vertices in their existing order (polygon helpers accept either winding) and negate headings directly for an exact double-mirror identity. The right-hand row lies at y = -5..0, with the aisle at y = 0..6 and the car initially facing +x at (1.5, 1.5). Reverse parking finishes facing +y towards the aisle. Walls border the lot outside its bounds. Geometry dimensions are configurable through the template factory; catalogue loads return fresh plain data and unknown ids throw.
- **Alternatives:** Hand-author left variants; normalize reflected headings (which changes the representation of angles at the wrap boundary); implement guidance or scripts ahead of their subtasks.
- **Decided by:** agent Codex during P1.S6.
- **Affects:** P1.S6.

### #30 — P1.S6 phase smoke E2E requires host verification
- **Date:** 2026-12-09
- **Context:** The scenario model, mirror transform, first template and all listed unit tests are implemented. Targeted tests passed 8/8; the full unit suite passed 88/88, including the simulation import boundary. Lint and production build passed. The phase-ending `npm run test:e2e` command failed before executing tests with `Error: spawn EPERM`.
- **Decision:** Mark P1.S6 VERIFY_E2E for the host orchestrator to run the configured production build and existing Chromium smoke suite. Keep P1 at 5/6 DONE until that gate passes. No manual checks were performed or substituted for the E2E gate.
- **Decided by:** agent Codex during P1.S6.
- **Affects:** P1.S6 and P1.

### #31 — Install pinned Chromium before E2E verification
- **Date:** 2026-12-09
- **Context:** The host retry reached Playwright but failed both smoke tests because Chromium headless shell revision 1254 was missing from its configured browser cache. The existing scenario implementation and all required tests remain present and unchanged.
- **Decision:** Add the cross-platform npm lifecycle script `pretest:e2e` = `playwright install chromium`. Running the existing `npm run test:e2e` command now ensures the browser matching the pinned Playwright package is installed in the runner's configured cache before running the unchanged smoke suite. Playwright reuses an existing matching installation. No dependencies or lockfile dependency entries change.
- **Validation:** Targeted scenario tests passed 8/8; the full unit suite passed 88/88; lint and production build passed. A first direct `npx` invocation was blocked by PowerShell's unsigned-script policy; using the `.cmd` shim resolved that invocation issue. The first targeted test invocation exited 1 without diagnostics; the subsequent targeted npm invocation and full unit suite passed. Browser installation and `npm.cmd run test:e2e` were attempted with a workspace-local `PLAYWRIGHT_BROWSERS_PATH` to respect filesystem permissions; both failed in Playwright's downloader with `spawn EPERM`. No E2E tests executed and no manual checks were performed.
- **Status:** Keep P1.S6 at VERIFY_E2E and P1 at 5/6 until the host runs the configured build and E2E suite. The host command now includes the missing browser installation step.
- **Alternatives:** Require a separate manual browser installation before every host retry; change or bypass the browser tests.
- **Decided by:** agent Codex during P1.S6.
- **Affects:** P1.S6 and P1 phase validation.

### #32 — Keyboard action queue and focus lifecycle
- **Date:** 2026-12-09
- **Context:** P2.S1 specifies one-shot actions and key clearing without prescribing action values or the fate of queued actions after focus loss.
- **Decision:** Expose actions as `pause`, `restart` and `toggleView`, queued in press order and drained by `consumeActions()`. Emit once per physical press, ignoring repeated keydowns. Listen for visibility changes on `document`; on any visibility change, window blur or disposal, clear held keys and pending actions so stale commands cannot execute on return. Construct the adapter only for its active game lifetime and dispose it to remove listeners. Sample `KeyC` as raw input; the existing simulation's `centerAllowed` option enforces guided-only centring.
- **Alternatives:** Retain queued commands across focus loss; filter centring by mode in the keyboard adapter.
- **Decided by:** agent Codex during P2.S1.
- **Affects:** P2.S1.

### #33 — Fixed 2D camera extent and high-DPI rendering
- **Date:** 2026-12-09
- **Context:** P2.S2 requires a fixed camera fitting the whole scenario; existing boundary walls extend outside the scenario's drivable bounds. The renderer API does not prescribe a pixel coordinate convention or overlay shape.
- **Decision:** Fit the union of scenario bounds and obstacle corners with a 24 CSS-pixel margin, independent of player state. Use CSS pixels for camera projection and scale the canvas backing store and world transform by devicePixelRatio. Read the canvas client dimensions on every render to support resizing, falling back to backing dimensions divided by the pixel ratio for non-layout canvases. Draw target hatching inside its polygon and a dashed yellow outline. Accept optional overlay callbacks in world coordinates with the fitted camera, isolating their drawing state. Keep application wiring, the game loop and HUD in P2.S3; overlay content remains in P6.S3.
- **Validation:** Renderer tests passed 16/16, including full geometry and starting player visibility at 1280×720 and 1920×1080 for both scenario sides, plus portrait layout, wheel rotation, all obstacle kinds, target patterns, resize and device pixel ratios 1/1.5/2. Full unit suite passed 119/119; lint and production build passed. No E2E is required for this non-phase-ending subtask, and no manual visual checks were performed.
- **Decided by:** agent Codex during P2.S2.
- **Affects:** P2.S2.


### #34 ? P2.S3 clock, HUD layout and incremental hook contract
- **Date:** 2026-12-09
- **Context:** The session and loop need initial mode, pause/restart timing, a HUD placement that cannot obscure either scenario side, and defaults for features scheduled later.
- **Decision:** Start in guided mode on `perp-rev-right`. Keep attempt time as completed simulation ticks multiplied by the fixed tick duration. Discard wall time beyond five ticks per frame, preserve fractional remainder, and reset the clock baseline on pause/restart/scenario load/manual-clock transitions to avoid catch-up. Manual stepping respects pause and samples live keyboard input separately for every tick; rAF still handles actions and renders in manual mode. Ignore the reserved view action until P7. Reserve a DOM HUD strip above the canvas, fitting the world into the remaining viewport, so the HUD never overlaps any world geometry. Use Spanish through a temporary dictionary lookup with matching English keys. Expose `delta` in radians, signed `speed` in m/s, `view: 'top-down'`, zero collisions, false parking/camera/mirror flags and null outcome/hint until their owning subtasks. Retain `ready: true` from the scaffolding hook and add tick/elapsed/paused observability. Update the original hook tests to assert the expanded contract while preserving flag gating and readiness checks.
- **Validation detail:** happy-dom 21.0.4 incorrectly clamps meter property getters to 0..1 regardless of min/max; the HUD test checks the actual min/max/value attributes, including the full-lock value 100, rather than weakening the steering expectation.
- **Alternatives:** Overlay the HUD over target geometry; accumulate a simulation backlog after stalls; implement later mode/menu/collision/view features now.
- **Decided by:** agent Codex during P2.S3.
- **Affects:** P2.S3.

### #35 ? P2.S3 phase E2E requires host verification
- **Date:** 2026-12-09
- **Context:** Implemented the fixed-step loop, session, Spanish HUD, English dictionary, complete current hook API, all listed unit tests and all six phase driving E2E cases, plus HUD layout/button checks at both required resolutions. Playwright discovers all 10 tests (8 driving/layout and 2 smoke). The configured `npm.cmd run test:e2e` failed in its Chromium installation lifecycle hook with `spawn EPERM`, before any browser tests executed. A workspace-local `PLAYWRIGHT_BROWSERS_PATH` was used to respect filesystem permissions.
- **Decision:** Mark P2.S3 VERIFY_E2E and retain P2 at 2/3 DONE. The host orchestrator must run the configured production build and Chromium E2E suite. Preserve every test and acceptance criterion.
- **Validation:** Targeted unit tests 16/16; full unit suite 134/134; lint and production build passed. E2E discovery passed, but E2E execution remains unverified.
- **Manual checks:** None performed; smooth interactive driving and visual layout have not been manually verified. Automated layout tests are implemented for the host and are not reported as manual checks.
- **Decided by:** agent Codex during P2.S3.
- **Affects:** P2.S3 and P2 phase validation.

### #36 — Collision episodes across a rejected-step gap
- **Date:** 2026-12-09
- **Context:** P3.S1 rolls a colliding candidate back to the previous pose. At the configured maximum forward speed, one tick travels about 2.78 cm, so that previous pose can be more than the 1 cm release margin from the obstacle. Clearing the episode on that gap alone would count repeated attempts to approach the same obstacle as new collisions.
- **Decision:** Preserve each obstacle's episode through idle ticks and approach across the rollback gap. End it on an accepted movement that increases geometric clearance and leaves the player OBB, grown by 1 cm on each side, clear of that obstacle. Test all candidate hits in scenario order and emit one event per newly contacted obstacle, with the completed tick and current gear. A blocked candidate retains the complete previous pose and zeroes speed while keeping updated steering and gear. Expose contact on Simulation and StepResult; reset clears episodes. Copy obstacle data into CollisionWorld and use conservative bounding-circle rejection before SAT. Supply scenario obstacles through Simulation options (empty by default for obstacle-free core tests) and wire Session to those options. UI feedback and collision counters remain owned by P3.S4.
- **Alternatives:** Clear episodes merely because the rolled-back pose is outside the margin, causing duplicate counts; move to an interpolated contact pose, violating the required previous-pose response; report only the first obstacle at a junction and lose independent contact episodes.
- **Validation:** All six listed collision cases are implemented. Collision tests passed 19/19; the session integration adds one passing test. Targeted collision, simulation and session suites passed 29/29; the full unit suite passed 154/154; lint and production build passed. The new painted-line test initially reached the rear wall; its fixture was corrected to cross the target entrance from the aisle without reaching a solid obstacle. Existing tests and tolerances were unchanged. No E2E gate is required for this non-phase-ending subtask, and no manual checks were performed.
- **Decided by:** agent Codex during P3.S1.
- **Affects:** P3.S1.

### #37 — Parking checks and stationary tracking contract
- **Date:** 2026-12-09
- **Context:** P3.S2 requires instantaneous condition flags and a one-shot parked event, without specifying the tracker API, neighbour classification, or how to measure a tilted car's kerb-side distance.
- **Decision:** `evaluateParking` accepts optional vehicle/tolerance configuration and returns instantaneous flags; contact is incorporated into `allOk`. `ParkingTracker.update(check)` is called once per completed simulation tick, counts consecutive ticks with exactly zero speed, and emits `PARKED` once when the configured stationary duration and all instantaneous checks are satisfied. Only movement resets stationary duration; successful parking remains latched until `reset()` starts a new attempt. Events use completed tick numbering from 1. Neighbour invasion uses the target polygon's longitudinal dividers for perpendicular/angled bays and end dividers for parallel bays, with the position tolerance; overflow through the aisle entrance alone is not neighbour invasion. Parallel kerb distance is the larger perpendicular distance of the two endpoints of the nearer longitudinal body side to the supporting kerb line, so both ends must be within tolerance. Missing or degenerate parallel kerb geometry fails the check. Required heading comes from scenario data for both entry directions. Browser/session integration remains in P3.S4.
- **Alternatives:** Count only ticks where all conditions pass; flag every target overflow as neighbour invasion; use only the nearest corner for kerb distance, allowing the other end to remain too far away.
- **Validation:** Parking tests passed 19/19, covering all seven listed cases plus timer reset, one-shot events, contact, exact zero speed, custom configuration, inclusive boundaries, forward headings, mirroring and angled geometry. Full unit suite passed 173/173; lint and production build passed. No E2E gate is required for this non-phase-ending subtask. No manual checks were performed.
- **Decided by:** agent Codex during P3.S2.
- **Affects:** P3.S2.


### #38 - Catalogue geometry and initial poses
- **Date:** 2026-12-09
- **Context:** P3.S3 adds the remaining four right-hand templates and their generated left variants. FR-9 specifies bay dimensions but leaves the detailed angled layout and initial poses open.
- **Decision:** Reuse the perpendicular reverse lot for forward entry, with a nose-in heading and a start before the target. Parallel parking uses a horizontal 6.0 m gap between neighbouring bumpers, a 2.2 m wide bay, a continuous solid kerb whose inner face matches the target kerb edge, and an initial rear bumper aligned with the front car at exactly 0.8 m lateral clearance. Angled bays are rectangular 2.5 by 5.0 m boxes rotated 45 degrees, spaced horizontally by width times sqrt(2), with their uppermost corners at the horizontal aisle. Forward bays point down-right; reverse bays face up-right so reversing enters down-left. Starts face +x in the aisle, before the forward bay or past the reverse bay. Factories accept geometry overrides; P4 may refine starts while authoring scripts. Guidance and reference script placeholders remain unchanged. Supply dictionary names for all catalogue entries so the existing HUD can display them.
- **Alternatives:** Use parallelogram angled bays, which changes the prescribed rectangular depth/width interpretation; hand-author left geometry.
- **Decided by:** agent Codex during P3.S3.
- **Affects:** P3.S3.
- **Validation:** New catalogue/template tests 25/25; all scenario tests 33/33; full unit suite 198/198; lint and production build passed. The new parallel boundary assertion was corrected to allow bumper contact with painted end lines and floating-point representation of 3 m; no pre-existing acceptance assertion or simulation tolerance was loosened. Existing perpendicular-only geometry assertions remain intact and now explicitly select the perpendicular reverse pair. No E2E gate is required for this non-phase-ending subtask, and no manual checks were performed.

### #39 - Browser feedback lifetime and host E2E verification
- **Date:** 2026-12-09
- **Context:** P3.S4 integrates existing collision and parking events into the browser; feedback timing and fixture injection semantics are unspecified.
- **Decision:** Count each COLLISION event, show a warning for 90 subsequent simulation ticks (1.5 s), freeze warning time while paused, and restart its duration on a new collision. Evaluate invasion on every tick in all modes for now. Latch PARKED as successful attempt completion, preventing further simulation steps and freezing the timer; retain the outcome placeholder until P5 evaluation and the results screen until P6. Display accessible feedback banners over the canvas, with the collision count in the HUD. The query-gated setVehicleState hook starts a fresh attempt, resets feedback/timers/contact/parking tracking and copies the supplied state through Simulation.reset. Scenario loads and restarts clear all feedback.
- **Validation:** Required session tests plus invasion, HUD and hook coverage add 5 passing unit tests; targeted suites passed 18/18; full unit suite passed 203/203; lint and production build passed. Implemented the phase E2E cases in collisions.spec.ts and scenarios.spec.ts (12 new tests, including all ten catalogue variants). Playwright discovery passed for all 22 tests. The configured npm.cmd run test:e2e failed before test execution in its Chromium installation hook with spawn EPERM, using a workspace-local PLAYWRIGHT_BROWSERS_PATH.
- **Status:** P3.S4 is VERIFY_E2E; P3 remains 3/4 DONE until host build and E2E verification succeeds. No manual checks performed.
- **Alternatives:** Use wall-clock timers that cannot be advanced by the deterministic manual test clock; implement later evaluation/results features now.
- **Decided by:** agent Codex during P3.S4.
- **Affects:** P3.S4 and P3 phase verification.


### #40 - P3.S4 collision fixture starts outside obstacles
- **Date:** 2026-12-09
- **Context:** Host E2E reported that reverse movement after impact stayed at y = 1.5. The injected rear-axle pose faced down the aisle with a 3.45 m forward body extent, so its front was at y = -1.95, already overlapping the parked neighbour whose front is at y = -0.4. Candidate rollback correctly rejected every small movement from that invalid initial overlap.
- **Decision:** Start the collision approach at rear-axle y = 4, with the front at y = 0.55 and rear at y = 4.75, clear of the neighbour and aisle walls. Apply the same fixture correction to session warning coverage. Preserve all existing E2E assertions and additionally require forward movement before collision. Add a session regression checking initial clearance, forward approach, stopped impact, a single episode during continued acceleration, reverse escape, cleared contact and warning expiry. No simulation behavior or tolerances change.
- **Validation:** Targeted session, hook and HUD suites passed 19/19; full unit suite passed 204/204; lint and production build passed. E2E discovery passed for 22 tests. Configured E2E execution failed before tests in Chromium installation with spawn EPERM using a workspace-local browser cache. Mark P3.S4 VERIFY_E2E pending host build/E2E verification; P3 remains 3/4 DONE.
- **Manual checks:** None performed.
- **Decided by:** agent Codex during P3.S4.
- **Affects:** P3.S4 and P3 phase verification.


### #41 - Reference runner timing, inputs and registry contract
- **Date:** 2026-12-09
- **Context:** P4.S1 specifies a runner and labelled segment events but leaves the script container, tick indexing, partial-input semantics and empty registry behavior open. Actual manoeuvre scripts belong to P4.S2/P4.S3.
- **Decision:** Represent a ReferenceScript as a side-qualified scenario id and segments. Require positive safe-integer segment durations; allow an empty script. Omitted controls are false for each segment, with independent expanded InputFrames. Include the initial state at trajectory index/tick 0, followed by every completed tick. Capture each labelled event's pose before its segment's first input, at the number of already-completed ticks. Replay all frames using Simulation with scenario obstacles and guided centring enabled, and update ParkingTracker after each tick. Return its latched parked flag, counted collision episodes and an additional final instantaneous parkingCheck. The registry snapshots right-hand scripts and derives left variants by swapping steering controls and side-qualified ids, retaining caption keys and event types; each lookup returns detached data. Leave its production source list empty until the authoring subtasks; unknown ids throw. Tests supply fixture scripts through a registry factory without adding production manoeuvres.
- **Alternatives:** Record only post-step trajectory states; carry controls between segments; stop replay at first parking success; add placeholder production manoeuvres ahead of their subtasks.
- **Validation:** Targeted runner/registry tests passed 15/15, covering all four listed cases plus duration validation, direct Simulation/ParkingTracker equivalence, deterministic replay, empty scripts and registry isolation. Full unit suite passed 219/219; lint and production build passed. No E2E gate is required for this non-phase-ending subtask. No manual checks performed.
- **Decided by:** agent Codex during P4.S1.
- **Affects:** P4.S1; script consumers in P4-P6.

### #42 - Perpendicular reference starts and fixed-tick manoeuvres
- **Date:** 2026-12-09
- **Context:** P4.S2 explicitly permits start-pose refinement. With the default 4.2 m body, 3.71 m rear-axle turning radius, finite steering rate and occupied neighbouring bays, the original reverse start at y = 1.5 and forward start at y = 3 cause corner collisions during a single full-lock arc. The plan's approximate 1.5 m forward lateral-clearance cue does not provide enough room for this vehicle's swept front corner.
- **Decision:** Preserve every obstacle, bay dimension, physics parameter and parking tolerance. Move the reverse start from (1.5, 1.5, 0) to (1.5, 2.4, 0), and the forward start from (-6, 3, 0) to (-6, 4.95, 0) in the default six-metre aisle; the forward factory uses aisleWidth - 1.05. Interpret the forward clearance note as an approximate teaching cue and use a wide-aisle approach for this fixed vehicle/lot, as allowed by FR-11. Captions describe the actual wider approach. The front bumper still reaches within 0.15 m of the near line before turning. Reverse drives past the bay until the rear axle is within 0.15 m of one bay width beyond its far line, stops, selects R with one input tick, brakes while applying full lock, then follows one reverse arc, straightens and stops. Both scripts end with at least one stationary second. Right scripts are registered by scenario referenceScriptId; left scripts, starts and captions are derived through the existing mirror contract. Scripts are calibrated for the default geometry and configuration, not arbitrary geometry overrides.
- **Test integrity:** Update the existing exact reverse-start expectation to the expressly authorized new pose; retain every existing geometry and clearance assertion. New tests additionally check every trajectory pose against every obstacle and all bounds, monotonic heading and steering without zig-zags, full lock, stopped gear change, approach markers, both rear-axle and body-centre offsets, final heading, stationary duration, exact mirroring and bilingual caption coverage.
- **Alternatives:** Keep the original close starts and add corrective direction changes; alter vehicle dimensions, neighbouring obstacles or tolerances. Those alternatives would compromise the intended single-arc technique or existing requirements.
- **Decided by:** agent Codex during P4.S2.
- **Affects:** P4.S2; perpendicular start poses and reference identifiers from P1.S6/P3.S3.
- **Validation:** Targeted script/caption tests passed 18/18; full unit suite passed 237/237; lint and production build passed. Reverse runs 803 ticks and finishes with body-centre offset 0.0077 m, rear-axle offset 0.0101 m and heading error 0.1019 degrees. Forward runs 517 ticks and finishes with body-centre offset 0.1121 m, rear-axle offset 0.1428 m and heading error 1.3050 degrees. Both mirrored variants have identical error magnitudes, and all four park with zero collisions. No E2E gate is required for this non-phase-ending subtask. No manual checks performed.

### #43 - Parallel and angled reference starts and teaching sequence
- **Date:** 2026-12-09
- **Context:** P4.S3 authors the remaining three right-hand scripts and their generated mirrors. FR-11 explicitly permits start-pose refinement. The parallel start's original 0.8 m lateral clearance requires more lateral displacement than the planned approximately 45-degree reverse arcs can achieve within the occupied six-metre gap. Angled starts also need longitudinal alignment with the default turning radius and finite steering rate.
- **Decision:** Preserve every bay, obstacle, vehicle/physics parameter and parking tolerance. Refine the parallel start from (3.75, 1.5, 0) to (3.75, 1.0, 0), retaining aligned rear bumpers and setting the side clearance to 0.30 m. Refine angled forward from (-6, 3, 0) to (-8.66, 3, 0), and angled reverse from (2, 3, 0) to (1.53, 3, 0). Mirror these through the existing scenario transform. Parallel reverses straight until the rear axle passes the front car's rear bumper, stops to apply full lock towards the kerb, reverses to about 42 degrees, straightens for a short diagonal reverse, counter-steers fully away from the kerb, straightens while braking into parallel alignment, then makes a 0.856 m forward correction to centre between the neighbours. Angled forward approaches and follows a single 45-degree arc; angled reverse passes the spot, stops, selects reverse, follows one arc and backs straight into the bay. All scripts finish with at least one stationary second and use side-neutral bilingual captions. Scripts remain calibrated for default geometry/configuration, as in #42.
- **Test integrity:** Update only the exact parallel-start clearance expectation to the expressly permitted new pose; retain the rear-bumper alignment, geometry, collision and bounds assertions. Add parking, direct kerb-distance, whole-trajectory clearance/bounds, event/technique, stopped gear change, small forward correction, stationary hold, exact mirror, bilingual caption and ten-variant registry tests. The required E2E cases drive perp-rev-right and par-rev-left through actual Playwright keyboard inputs plus the manual clock and compare the final pose with the reference runner, ensuring that session completion does not omit the forward correction.
- **Alternatives:** Keep the original starts and introduce extra corrective manoeuvres, or change the six-metre gap, neighbouring cars, steering/physics or parking tolerances. The selected start refinements retain the requested teaching sequences.
- **Decided by:** agent Codex during P4.S3.
- **Affects:** P4.S3; parallel and angled start poses and reference identifiers from P3.S3.
- **Validation:** New unit tests passed 25/25; targeted script/caption suites passed 43/43; full unit suite passed 262/262. Lint and production build passed after correcting a new test to use `toSorted` on the readonly corner tuple. All ten reference runs park with zero collisions. Parallel runs 855 ticks and finishes about 0.249 m from the kerb, with heading error 0.021 degrees; angled forward runs 487 ticks with heading error 0.062 degrees; angled reverse runs 1066 ticks with heading error 0.046 degrees. A diagnostic replay through Session also matched the runner's final state, including the parallel forward correction.
- **E2E status:** Both required keyboard-driven tests are implemented in e2e/reference.spec.ts. Playwright discovery passed for all 24 tests. The configured npm.cmd run test:e2e failed before any browser tests executed, during its Chromium installation hook, with spawn EPERM; a workspace-local PLAYWRIGHT_BROWSERS_PATH respected filesystem permissions. Mark P4.S3 VERIFY_E2E and retain P4 at 2/3 DONE until the host orchestrator runs the configured production build and E2E suite. No manual checks were performed.

### #44 - Attempt recording and metric conventions
- **Date:** 2026-12-09
- **Context:** P5.S1 requires deterministic attempt replay and threshold-based steering events without prescribing a record shape, offset reference point or event timestamp convention.
- **Decision:** AttemptRecorder owns a Simulation and records each explicitly stepped InputFrame, all simulation events, one-shot PARKED events and a trajectory including tick zero. Snapshot the scenario, initial state, configuration and centring permission so replayAttempt can recompute the entire record from inputs without trusting cached states/events. Return detached snapshots. Use the existing fixed TICK_DT even when a supplied physics configuration contains another tick value, preserving decision #28. Leave Session wiring, ending attempts and mode lifecycle to P5.S5. Compute absolute lateral distance from the vehicle body centre to the target polygon's vertex-average centre line along requiredHeading; heading error is the absolute shortest angular difference in radians. Count each actual gear switch, including switches while stopped, but never count the initial gear.
- **Event detection:** Emit START_TURN above 15 percent of maximum steering, STRAIGHTEN below 10 percent after a turn, and COUNTER_STEER above 15 percent on the opposite side. Preserve the previous turn sign across a straight section within the same gear segment, as required by the parallel reference. A same-side turn after straightening emits another START_TURN. Reset steering history on a gear switch. Events carry completed tick, rear-axle pose, gear and zero-based gear segment. Detect only steering key events here; gear changes and parking remain recorded simulation/tracker events. Reference labels mark input onset while detected events mark threshold crossing, so matching requires order and type, with threshold timestamps up to 45 ticks later for current references.
- **Alternatives:** Store only an external scenario id, making replay depend on subsequently changed catalogue data; use the rear axle for body positioning error; forget turn sign on straightening, misclassifying the parallel counter-steer.
- **Validation:** New recorder/metrics tests 32/32; full unit suite 294/294; lint and production build passed. Tests cover exact full-record replay for all ten references, event order/type for all ten variants, collision episodes, gear switches, threshold hysteresis, rotated known poses, empty attempts, custom configuration, centring permission and snapshot isolation. Initial checks exposed new test imports incompatible with decision #24 and a readonly fixture assignment; these were corrected without changing the boundary test. Lint-only non-null assertions in new tests were replaced with explicit guards. No existing tests, acceptance criteria or tolerances changed. No E2E gate is required for this non-phase-ending pure simulation subtask; no manual checks performed.
- **Decided by:** agent Codex during P5.S1.
- **Affects:** P5.S1; attempt consumers in P5/P6.
### #45 - Evaluation result and score precision
- **Date:** 2026-12-09
- **Context:** P5.S2 specifies outcome and scoring rules but leaves the result shape and rounding unspecified.
- **Decision:** Return outcome and score from a pure evaluate function using AttemptMetrics and optional ScoringConfig. Preserve fractional scores, cap each linear positioning penalty at its configured maximum, and clamp the final score to 0-100. Accept the existing mode string union without importing game code into the simulation. The parked argument determines completion; exam timeout and ending attempts remain in P5.S5. Metrics remain available separately for result-screen consumers.
- **Alternatives:** Round scores here or duplicate metric data in Evaluation; implement attempt timeout in this scoring-only subtask.
- **Validation:** Targeted evaluation tests passed 19/19; full unit suite passed 313/313; lint and production build passed. Covered all six required cases, inclusive direction-change thresholds, exact time boundary, linear positioning penalties and caps, combined penalties, configuration and score clamping. Used npm.cmd/npx.cmd because PowerShell blocks unsigned ps1 wrappers. No E2E gate required for this non-phase-ending subtask; no manual checks performed.
- **Decided by:** agent Codex during P5.S2.
- **Affects:** P5.S2; evaluation consumers in P5/P6.

### #46 - Diagnosis event alignment, turn phases and message contract
- **Date:** 2026-12-09
- **Context:** P5.S3 compares scripted reference labels with detected attempt events. Decision #44 records that labels mark input onset while detection marks steering threshold crossings, potentially more than half a metre later during a moving straighten. FR-16 also leaves the steering segment boundary and diagnosis result shape unspecified.
- **Decision:** Accept AttemptRecord, ScriptResult and Scenario in a pure diagnose function. Align each labelled reference steering event to its threshold crossing using the same detector as the attempt, preserving reference label order and actual gear segments; retain the label as a fallback if no crossing exists. Compare attempt events by type, gear segment and order without reusing matches. Use heading in D and opposite heading in R as the rear-axle path tangent, including while stationary. The existing runner uses default vehicle configuration, so reference event detection uses that configuration independently of the attempt's configuration. Measure peak steering per turn/counter-steer phase up to the next steering event or gear change, preventing a later full-lock turn from masking an earlier weak turn. Return at most three message codes with numeric/string parameters and event tick context, prioritised as collisions, missing events, timing, insufficient steering and final positioning. Collision messages carry obstacle ids and direction-specific bilingual codes. Distances are numeric values rounded to 0.1 m; presentation can format a trailing decimal. Heading tips include degrees rounded to one decimal. Keep thresholds in typed defaults in config.ts; ignore only IEEE floating-point roundoff at computed distance/angle boundaries. Leave all UI and session integration to their planned subtasks.
- **Alternatives:** Compare input-onset labels directly against threshold crossings, incorrectly flagging clean reference attempts; compare peak steering across a whole gear segment, concealing weak individual turns; generate translated prose inside the simulation.
- **Validation:** Targeted diagnosis and bilingual dictionary tests passed 31/31; full unit suite passed 344/344; lint and production build passed. Tests include all seven listed cases, clean outcomes for all ten references, an actual delayed perpendicular reverse script reporting 1.0 m late, actual early/half-lock/missing-counter-steer scripts, both collision directions, ordered matching without reuse, wrong gear segments, strict thresholds, rotated tangent projection, independent turn amplitudes, priority/cap, positioning, supplied target geometry, determinism and input immutability. The initial exact-three-degree test exposed floating-point roundoff; the comparison was corrected without changing any configured threshold or test assertion. A new test's numeric string interpolation was corrected for lint. No existing tests or acceptance criteria were weakened. No E2E gate is required for this non-phase-ending subtask; no manual checks performed.
- **Decided by:** agent Codex during P5.S3.
- **Affects:** P5.S3; diagnosis consumers in P5/P6.

### #47 - Guidance conditions, marker direction and progress contract
- **Date:** 2026-12-09
- **Context:** P5.S4 specifies seven state predicates, reference-relative steps, corrective hints and ghost poses, but leaves condition composition, marker selection, progression timing and the final hint contract open.
- **Decision:** Store serializable discriminated predicates with an `all` combinator in scenario guidance. Resolve event references by type and zero-based occurrence. Each active step declares its next teaching marker for the ghost and overshoot check; no step contains coordinates. Use rear-axle distance in metres for proximity, signed fractions of the configured maximum for steering, radians for centring tolerance, shortest target-heading error in degrees, the existing whole-body containment tolerance for insideSpot, and exact zero speed for stopped. Author forward, reverse and parallel sequences shared by the five templates, using 0.1 m proximity to input-onset markers and 0.4 m proximity when stopping before selecting reverse. Mirror steering predicates and directional hint-key suffixes automatically; return fresh condition data from template factories.
- **Progress and correction:** GuidanceEngine snapshots scenario/reference/configuration, advances at most one step per update and supports reset. Return the current hint key, detached parameters, optional marker ghost pose, corrective flag and step index. Detect path deviation using minimum rear-axle distance to reference polyline segments. Detect marker overshoot by projection onto its reference approach tangent, searching backwards through stationary reference ticks for the last movement; fall back to reference heading/gear at an initial marker. Both corrections require more than 1.5 m, ignoring only floating-point roundoff. Path deviation takes precedence; correction prevents step advancement and clears after recovery. Keep completed progress monotonic. The final hint asks the player to hold the brake with straight wheels and has no ghost; it does not assert PARKED or replace the existing one-second ParkingTracker/lifecycle rules. Leave session and UI integration to P5.S5/P6.S3.
- **Alternatives:** Use elapsed reference ticks instead of state predicates; embed absolute template coordinates; derive overshoot direction from the player's current gear, which would hide an overshoot when they select the recovery gear; skip several fulfilled steps in one update.
- **Validation:** Targeted guidance and bilingual dictionary tests passed 43/43; full unit suite passed 387/387; lint and production build passed. Covered every step and ghost for all ten references, absence of false corrections on clean runs, predicate/engine/ghost mirroring for all five pairs, both overshoot directions and changed recovery gears, rotated reverse markers, strict 1.5 m boundaries, distance to polyline segments, recovery, all seven predicates, event occurrence selection, whole-body containment, angle wrapping, configured steering limits, snapshot isolation, independent scenario loads, one-transition updates, reset and bilingual key coverage. The first lint run found a new rotation-test helper incorrectly typed as Pose instead of a point; corrected its parameter type without changing assertions. No existing tests, acceptance criteria, configuration tolerances or dependencies changed. No E2E gate is required for this non-phase-ending subtask; no manual checks performed.
- **Decided by:** agent Codex during P5.S4.
- **Affects:** P5.S4; guidance consumers in P5/P6.

### #48 - Mode policy and recorded attempt lifecycle
- **Date:** 2026-12-09
- **Context:** P5.S5 connects the existing recorder, guidance, evaluation and diagnosis engines. The plan leaves result ownership, terminal-state behavior and simultaneous deadline/parking precedence unspecified. Reference scripts use the guided centring aid, while practice and exam prohibit it.
- **Decision:** Define an immutable mode rules table, with a 300-second simulation-time limit only in exam. Guided enables hints, ghost, reference path and centring; guided/practice enable invasion warnings; all modes retain collision warnings and physical response. Preserve raw invasion geometry for existing consumers and gate the HUD through a separate invasionWarning property. Expose recorder-owned Simulation for existing session readers, and expose its latched parking status so Session uses the same recording and parking tracker rather than stepping duplicate simulations. Compute reference metrics from a full recorded reference once on scenario load. Restart or fixture injection creates a fresh recorder, including its initial state, and fresh guidance. Results include evaluation, diagnosis, record, metrics and reference metrics as detached snapshots. Give-up and timeout produce NOT_COMPLETED; the first result is retained until restart/load/injection, with further input and pause toggles ignored. Paused ticks do not count towards time. Timeout takes precedence if parking completes on the exact deadline tick. Clear active guidance on completion. No screens, overlays or menus are added.
- **Reference control interpretation:** Leave the authored scripts and physics unchanged. Practice E2E follows the reference manoeuvre using opposite-arrow steering during scripted centre segments and releases near zero, since the C aid is unavailable. The all-ten exact reference/replay integration tests use guided mode; a separate practice test verifies manual straightening produces CORRECT with clean diagnosis. Replace only the old provisional null guided hint assertion with the scenario's actual hint key, as reserved by decision #34.
- **Alternatives:** Step two simulations, keep an independent session parking tracker, enable C in practice, modify reference scripts, or expose mutable completed records.
- **Validation:** Targeted mode/session/hooks/HUD/recorder suites passed 57/57; full unit suite passed 412/412; lint and production build passed. Added 25 unit cases and four E2E cases. Tests cover exact timeout, pause exclusion, unlimited guided/practice duration, give-up (including paused/empty attempts), terminal idempotence, detached results/guidance, reset/load, all ten clean reference outcomes and exact record replay, hint advancement, manual practice straightening, centring permissions and exam HUD warning suppression. Initial new test expectations used an incorrect hint key and tried guided-only C inputs in practice; corrected the fixtures/control adaptation while preserving every existing acceptance assertion and tolerance. Lint found two unnecessary optional chains in new result assertions; corrected them.
- **E2E status:** Playwright discovery passed for all 28 cases, including all four e2e/modes.spec.ts cases. The configured npm.cmd run test:e2e failed before executing browser tests, in its Chromium installation hook, with spawn EPERM. A workspace-local PLAYWRIGHT_BROWSERS_PATH respected filesystem permissions. Mark P5.S5 VERIFY_E2E and retain P5 at 4/5 DONE pending host production build and complete E2E verification.
- **Manual checks:** None performed.
- **Decided by:** agent Codex during P5.S5.
- **Affects:** P5.S5; lifecycle/result consumers in P6.


### #49 - Internationalisation lookup and live language changes
- **Date:** 2026-12-09
- **Context:** P6.S1 replaces the provisional Spanish lookup. FR-19 requires Spanish by default and English; the settings selector and persistence belong to P6.S2. Parameter formatting and listener lifecycle are unspecified.
- **Decision:** Expose t(key, params), getLanguage, setLanguage and onLanguageChange with an unsubscribe function. Unsupported language codes resolve to Spanish. Look up own catalogue properties only, fall back from English to Spanish, then return the missing key unchanged. Substitute string/number parameters literally in one pass, retain unprovided placeholders and leave numeric formatting to callers. Keep the existing one-decimal HUD speed format. Refresh every HUD label, accessible steering label, button and feedback banner immediately on a language change, including while paused; preserve output nodes and simulation state. Update the document language in browser glue and clean up listeners on pagehide. Put displayed gear letters and value templates in both catalogues and repair three damaged Spanish feedback messages. Do not add a settings screen or persistence in this subtask.
- **Alternatives:** Rebuild the HUD on language changes; silently remove unprovided parameters; implement the P6.S2 selector early.
- **Decided by:** agent Codex during P6.S1.
- **Affects:** P6.S1; language consumers in P6.S2 onwards.
- **Validation:** Added 10 tests, including all four listed checks, Spanish defaults, English/Spanish switching, literal and missing parameter handling, Spanish fallback for a missing English entry, safe own-property lookup, unsupported languages, change notifications/unsubscribe and immediate complete HUD refresh with preserved state/nodes. Targeted i18n/HUD suites passed 22/22; full unit suite passed 422/422; lint and production build passed. No existing tests, acceptance criteria, configuration tolerances or dependencies changed. No E2E gate is required for this non-phase-ending subtask; no manual checks performed. P6.S1 is DONE; validated changes remain unstaged and uncommitted.


### #50 - Menu routing and versioned browser progress
- **Date:** 2026-12-09
- **Context:** P6.S2 requires menus, pause, settings and best-result persistence. The plan leaves equal-score handling, storage failure behavior, reset scope and screen ownership unspecified.
- **Decision:** Use a small DOM router for main menu, grouped scenario selection, mode selection, driving, pause and settings. Keep the simulation paused outside driving, clear held controls at transitions and leave native menu button/select keyboard behavior available. Focus the first control (the stored last mode on mode selection), focus Resume on pause, restore driving focus on resume, wrap overlay Tab focus, and support Escape navigation. R also restarts directly from pause. Render the canvas behind menus and hide the HUD outside driving. Leave results, demo and replay screens to their own subtasks.
- **Persistence:** Store language, last mode and per-scenario/per-mode outcome, score and ISO completion date under parkingAcademy.v1. Validate the entire loaded schema, scenario ids, modes, outcomes, finite scores in 0-100 and dates; safely use defaults for missing/corrupt data. Keep in-memory state when storage is denied or full. Save a completed attempt once through the browser router; replace a best result only for a strictly higher score, retaining the earlier date on ties. Reset clears best results and restores the default last mode while keeping language, as explicitly required by the reset test. Settings changes apply immediately and restore on next startup.
- **Integration:** Add an optional action handler to GameLoop and an optional post-load callback to test hooks; existing standalone consumers retain their behavior. Explicit test-hook scenario loads and vehicle fixture injection enter driving so existing browser tests can continue exercising real controls without menu navigation. No test hooks are exposed without the existing query flag.
- **Validation:** New targeted persistence/scenario/pause/router tests passed 21/21; full unit suite passed 443/443 across 42 files; lint and production build passed. Covered all six required tests plus malformed schemas, unavailable/quota-limited storage, snapshot isolation, equal scores, all mode records, complete menu/settings/pause routing, focus wrapping, native menu key availability, R from pause and one-shot result saving. Corrected new-test initialization order, Unicode transfer encoding and lint findings without weakening existing tests or acceptance criteria. No dependencies, simulation tolerances or existing tests changed. No E2E gate is listed for this non-phase-ending subtask; E2E and manual checks were not performed.
- **Decided by:** agent Codex during P6.S2.
- **Affects:** P6.S2; future results/demo/replay screen integration.


### #51 - Guided overlay rendering and hint presentation
- **Date:** 2026-12-09
- **Context:** P6.S3 connects the guidance engine and reference trajectory to Canvas aids and the HUD. ModeRules has no separate event-marker flag, and marker appearance is unspecified.
- **Decision:** Gate the faint rear-axle reference polyline and cross-shaped key-event markers together through referencePath; gate the dashed ghost body outline independently through ghost. Use the current guidance ghostPose, preserving its rear-axle origin and heading, with a solid nose chevron. Draw in the existing renderer overlay hook with its world transform and isolated Canvas state. Expose borrowed reference trajectory/event data from Session for rendering without replaying scripts or copying the full trajectory on each frame; consumers must not mutate it. Render one accessible status hint panel using the guidance key and parameters, refresh on language changes, highlight corrective guidance and clear/hide the panel when hints are disabled or guidance is absent. Retain the existing Session invasionWarning policy for guided/practice visibility and exam suppression. Renderers contain no mode-name checks.
- **Alternatives:** Introduce a new mode flag solely for event markers; rerun reference scripts each frame; duplicate guidance progression in the HUD.
- **Validation:** Added 10 tests; targeted overlay/HUD suites passed 16/16; full unit suite passed 453/453 across 43 files; lint and production build passed. Covered all three modes, independent rule flags, every reference path point and event marker, ghost dimensions/orientation, missing ghosts, mirrored renderer integration, balanced Canvas saves/restores, input immutability, translated/live-switching hints, corrective recovery, completion, mode transitions and invasion visibility/reset. Corrected a new test's scenario identifier from parallel-rev-left to the catalogue's par-rev-left and applied Prettier after that correction. No existing tests, acceptance criteria, configuration tolerances or dependencies changed.
- **E2E and manual checks:** No E2E gate is listed for this non-phase-ending subtask. No E2E or manual visual checks performed.
- **Decided by:** agent Codex during P6.S3.
- **Affects:** P6.S3.


### #52 - Results presentation and pending replay integration
- **Date:** 2026-12-09
- **Context:** P6.S4 requires a results screen and Replay button while playback belongs to P6.S6. P6.S2 already saves each completed result once through the router.
- **Decision:** Route completed driving attempts to results after the existing one-shot best-result save. Show outcome, score rounded to one decimal for display only, all five metrics alongside reference values, heading in degrees and up to three ordered translated diagnosis messages. Display clean feedback if the diagnosis list is empty. Keep encouraging copy in both dictionaries. Retry restarts the existing session scenario and mode; Back returns to scenario selection. Reuse router language refresh and focus handling. Provide an injectable Replay callback, disabling that button until P6.S6 supplies playback. Preserve R restart behavior on results for the existing router contract. No playback implementation is included.
- **Validation:** Results tests passed 4/4, combined results/router suites 9/9, full unit suite 457/457 across 44 files; lint and production build passed. Covered metric formatting/reference comparison, translated parameterized diagnosis and three-message cap, clean fallback, completion routing/persistence, live language refresh, retry identity/reset, Back and replay callback availability. Corrected new Unicode transfer, fixture typing and test lint issues without changing existing tests or acceptance criteria. No dependencies or simulation tolerances changed.
- **E2E and manual checks:** No E2E gate is listed for this non-phase-ending subtask; none run. No manual checks performed.
- **Decided by:** agent Codex during P6.S4.
- **Affects:** P6.S4; replay integration in P6.S6.


### #53 - Reference demo playback and axle traces
- **Date:** 2026-12-09
- **Context:** P6.S5 requires animated reference playback from the scenario menu, reusable playback controls, axle traces and event captions. Clock ownership, caption duration and seeking behavior are unspecified.
- **Decision:** Add a Watch button for each scenario and a dedicated demo screen above the visible canvas. Replay the existing runScript trajectory by completed-tick index rather than stepping the driving attempt. A shared Playback cursor accumulates fractional ticks from elapsed wall time at 0.5/1/2 speed, clamps seeks to the recording, pauses at the end and restarts at tick zero while preserving speed. Demo owns a disposable timer and language listener; main rendering draws its selected reference state. Keep the existing session paused and its attempt unchanged. Draw accumulated front/rear paths in yellow/cyan, with a matching translated legend and white crosses at reached key events. Show the most recent reached caption until the next event; seeking recomputes it. Keep playback position and controls on live language changes. Back or Escape returns to scenario selection and disposes playback. The reusable cursor is included; attempt replay remains P6.S6.
- **Validation:** Targeted playback/demo unit tests passed 6/6; full unit suite passed 463/463 across 46 files; lint and production build passed. Tests cover speed, fractional accumulation, pause, restart, end clamping, seek state and invalid arguments, natural clock progression through every caption for all ten references, live translation, controls, timer disposal, reference car rendering, both accumulated axle paths, reached markers and router/session isolation. Corrected new-test lint expressions, Windows shell Unicode transfer and event-zero timing in the new fake-clock test without weakening existing tests or acceptance criteria. No dependencies or simulation tolerances changed.
- **E2E status:** Implemented the demo part of e2e/flow.spec.ts. Playwright discovery passed (1/1). The configured npm run test:e2e -- e2e/flow.spec.ts reached its Chromium installation hook without completing; cancelled the pending installer. Direct npx playwright test e2e/flow.spec.ts failed before executing tests with spawn EPERM. Mark P6.S5 VERIFY_E2E pending the host orchestrator's build and browser verification.
- **Manual checks:** None performed; visual/browser verification remains pending.
- **Decided by:** agent Codex during P6.S5.
- **Affects:** P6.S5; shared playback cursor for P6.S6.

### #54 - P6.S5 host verification regression fixes
- **Date:** 2026-12-09
- **Context:** Resumed P6.S5 IN_PROGRESS after host verification reported six browser failures. Error snapshots show reference runs on the pause screen, terminal parked feedback hidden by the results transition, and a demo speed locator matching both a hidden HUD output and the playback select.
- **Decision:** While driving input is enabled, Space always samples the brake and prevents native button activation, including when the router focuses the HUD Pause button. Disabled input still permits native menu/demo/pause controls. Move the existing feedback container into the visible results content, restoring it to the HUD on navigation or disposal; retain a single banner instance and give results feedback normal document flow. Select the demo speed control by its combobox role and exact accessible name. Preserve every existing test assertion, physics parameter and acceptance criterion.
- **Validation:** Playback/demo tests passed 6/6. Added two regression tests for focused-button braking/native menu behavior and parked feedback transfer/restoration; targeted playback/demo/input/results/pause suites passed 32/32. Full unit suite passed 465/465 across 46 files; lint and production build passed. Playwright discovery passed for all 29 cases, including the demo. Direct `npx.cmd playwright test` failed before executing tests with `Error: spawn EPERM`. Mark P6.S5 VERIFY_E2E for host verification of the full browser suite; P6 remains 4/7 DONE.
- **Manual checks:** None performed.
- **Decided by:** agent Codex during P6.S5.
- **Affects:** P6.S5 and its browser integration with earlier driving/results behavior.

### #55 - Input-driven attempt replay and reference comparison
- **Date:** 2026-12-09
- **Context:** P6.S6 requires replay from results, deterministic input re-simulation, reference ghost and paths, scrub controls and diagnosis markers. P6.S5 already supplies the shared Playback cursor. Reference alignment and marker visibility are unspecified.
- **Decision:** Build playback states with replayAttempt, using the recorded scenario, initial state, configuration and centring permission. Never consume cached attempt poses or events for playback or marker detection. Align the reference ghost by completed simulation tick, clamping it to its final state after reference completion. Draw complete rear-axle attempt/reference paths in yellow/cyan with a translated legend. Draw white crosses at detected attempt steering-event poses and at re-simulated poses for diagnoses with an associated tick; missing-event diagnoses without a tick have no invented position. Keep markers visible while scrubbing. Reuse shared play/pause, restart, speed and seek behavior. Results opens replay; Back/Escape returns to the same results. Disable driving input and keep the completed session paused and unchanged. Preserve playback on language changes and dispose its timer/listener on exit.
- **Alternatives:** Trust stored trajectory poses, align by distance instead of time, or invent positions for missing events.
- **Validation:** Replay tests passed 4/4; full unit suite passed 469/469 across 47 files; lint and production build passed. Tests cover exact full trajectory/final-state equality across all ten scenarios even with cached poses/events removed, scrub/render state, speed/pause, live translation, both complete comparison paths, reference ghost clamping, detected key-event and diagnosis-tick marker placement, results routing, session isolation and timer cleanup. Initial type checking found a weak optional-only guidance parameter incompatible with existing complete guidance fixtures; allowed partial GuidanceResult values for the overlay consumer while retaining the existing fixtures and assertions. No existing tests, dependencies, physics settings or acceptance criteria changed.
- **E2E status:** Implemented the replay case in e2e/flow.spec.ts; Playwright discovery passed for both demo and replay cases. Direct npx.cmd playwright test e2e/flow.spec.ts failed before executing tests with Error: spawn EPERM. P6.S6 is VERIFY_E2E pending the host orchestrator's browser verification. P6 remains 5/7 DONE.
- **Manual checks:** None performed.
- **Decided by:** agent Codex during P6.S6.
- **Affects:** P6.S6.

### #56 - Full-flow browser verification and player documentation
- **Date:** 2026-12-09
- **Context:** P6.S7 completes the phase-level flow, offline and viewport browser checks and player/developer documentation.
- **Decision:** Exercise the actual menu-selected guided reference with keyboard inputs and a manual simulation clock, then verify clean results, replay completion, best-result persistence and English after reload. Add keyboard navigation through menu, scenario, mode, driving, pause, settings, results, replay and demo; check offline requests and target geometry at the required viewport. Document V as a future P7 control.
- **Validation:** Full unit suite passed 469/469, lint and production build passed. Playwright discovered 34 tests, including six P6.S7 flow/offline/layout cases. Direct Playwright execution failed before tests with `Error: spawn EPERM`; browser results remain unverified and P6.S7 is VERIFY_E2E for the host. No existing acceptance criteria or tests were disabled or weakened.
- **Manual checks:** The phase-level keyboard-only manual walkthrough was not performed; it remains for host verification.
- **Decided by:** agent Codex during P6.S7.
- **Affects:** P6.S7.

### #57 - Guidance tolerant to human imprecision, Finish button and HUD clarity
- **Date:** 2026-12-09
- **Context:** A browser play-test showed that 0.1 m marker radii froze the hints after a 0.17 s late brake, that the back wall was reached before any "stop" hint, that no UI called `Session.finish()` (FR-15), that warnings covered the target spot and that the steering indicator did not name a side.
- **Decision:** Markers are completed by crossing their line (`reachedPoint`, with a reaction-time lead) instead of passing within 0.1 m. Turning points use `stoppedAt` (0.3 m) with "stopped short" and "overshoot" corrections, replacing the 1.5 m overshoot limit for those steps (FR-12). The final entry step no longer requires alignment; a stopped crooked car gets its own correction. Add a HUD "Finish" button, move warnings to the HUD title row, show a centred steering bar with left/right text and rename the replay button.
- **Validation:** Lint, 513 unit tests and 35 Chromium E2E tests pass. New tests drive every variant 0.15 m off the reference. Scripted browser play of `perp-rev-right` only; no real-time manual play.
- **Decided by:** user (requested the fixes); details by agent Claude Code.
- **Affects:** P3.S4, P5.S4, P5.S5, P6.S3, P6.S4.

### #58 - First-person scene, view toggle and lazy Three.js loading
- **Date:** 2026-12-09
- **Context:** P7.S1 adds the Three.js scene, driver camera, `V`/HUD view toggle and minimap. The plan leaves open where the minimap rule lives, whether the view survives restarts, obstacle heights, pole shape and how a canvas that already holds a 2D context shows WebGL.
- **Decision:** Pin `three` 0.187.0 (runtime dependency) and `@types/three` 0.187.0. World `(x, y)` maps to Three `(x, h, -y)` and heading θ to a yaw of θ about +y; the driver camera sits 1.1 m ahead of the rear axle, 0.35 m left, 1.2 m high, FOV 70°, level, looking along the heading. Visual heights: cars and player 1.45 m, walls and poles 1.0 m, kerbs 0.15 m. Poles are cylinders inscribed in their collision box so the car never looks embedded. Painted lines and the target outline are thin flat boxes 0.1 m wide, with the target slightly higher to avoid z-fighting. The player body is a box placed with `carObb`, ready for mirrors. `Session.view` is a display preference that survives restart and scenario loads and never touches the simulation. The minimap rule is a separate `MINIMAP_ALLOWED` table (guided/practice yes, exam no) rather than a new `ModeRules` field, so the existing frozen rules-table test stays unchanged. The router applies `toggleView` only while driving. Without a router, `GameLoop` applies it to the session. The HUD gets a "Driver view (V)" toggle button with `aria-pressed`, placed last so the default driving focus stays on Pause. The one existing HUD test that lists every button now also expects it (contract extension; no assertion removed). The test hook reports the live `view`.
- **Rendering:** WebGL uses its own `#game3d` canvas because `#game` already holds a 2D context. `ui/viewSwitch.ts` loads `render3d/renderer3d` with dynamic `import()` on the first switch only. Until the module resolves it keeps drawing the 2D view. It attaches the WebGL canvas and the bottom-left minimap only while they are shown, so the top-down page keeps exactly one `<canvas>` for existing E2E locators. The minimap reuses `renderer2d.render` with the mode-gated guided overlays. Demo and replay screens always use the 2D canvas. If WebGL cannot start, the view reverts to top-down and the HUD button is disabled with a translated explanation.
- **Alternatives:** Add `minimap` to `ModeRules` (requires editing the exact rules-table test); reset the view on every restart; keep the 3D canvas permanently in the DOM (breaks strict `locator('canvas')` E2E queries).
- **Validation:** New tests 8/8 (scene 3, driver camera 2, session 1, view switch 2). Full unit suite 521/521 across 51 files; lint and production build passed. Build output: main chunk `index-*.js` 77 kB with no Three.js code (no `WebGLRenderer`, no modulepreload), Three.js only in the lazily loaded `renderer3d-*.js` chunk (534 kB; Vite prints its >500 kB chunk-size advisory). A Chromium/SwiftShader smoke check confirmed the 3D chunk loads only after `V`, the first-person frame and minimap render without page errors, and `V` returns to top-down. The existing Playwright suite (35 tests) also passed in this run. Phase-level first-person E2E belongs to P7.S5.
- **Manual checks:** None beyond the automated browser smoke check.
- **Decided by:** agent Claude Code (claude-opus-5-5) during P7.S1.
- **Affects:** P7.S1; view/minimap consumers in P7.S2-P7.S5.

### #59 - Interior attached to the driver camera rig
- **Context:** P7.S2 needs a dashboard, pillars and steering wheel that move with the driver camera, plus a `wheelRotation` test hook.
- **Decision:** `src/render3d/interior.ts` builds the interior in camera space and `Renderer3d` adds it as a child of the driver camera, which is itself a child of the current scene (re-parented when the scenario changes). The wheel angle is `delta × steeringRatio` about the wheel axis (positive = counter-clockwise for the driver, matching the HUD wheel). `wheelRotation` is exposed on the `Interior` object and as a `Renderer3d.wheelRotation` getter; no new `window.__parkingAcademy` field was added because the 3D renderer is lazily loaded and P7.S5 can read it through the renderer if needed. A unit test projects the dashboard and wheel and checks they stay below 25 % of the screen height at 16:9.
- **Manual checks:** None; no visual inspection in a browser was done.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P7.S2.
- **Affects:** P7.S2; P7.S3 mirrors and P7.S5 E2E.


### #60 - Mirrors: cameras, flipped panes, cockpit layer and `mirrorsActive`
- **Context:** P7.S3 adds the interior and two side mirrors (FR-23, NFR-2). The plan fixes render-target limits and the `repeat.x = -1` flip but leaves positions, panes, layer use and the shape of the `mirrorsActive` hook open. The existing hook test expects `mirrorsActive: false` outside the first-person view.
- **Decision:** `src/render3d/mirrors.ts` creates three `PerspectiveCamera`s looking back along `theta + pi`. Interior: on the centre line, 1.1 m ahead of the rear axle, 1.3 m high, 22 deg vertical FOV, 512x128 target. Side mirrors: 1.0 m ahead of the rear axle, 0.98 m to each side (half the width plus 0.08 m), 1.0 m high, toed out 0.14 rad, 32 deg FOV, 256x128 targets. Each target texture has `repeat = (-1, 1)` and `offset = (1, 0)`, so the pane shows the mirror image while sampling stays in [0, 1]. The panes (with a dark frame) are children of the driver camera, at the top centre of the windscreen and in its lower corners. Layers: `COCKPIT_LAYER` (1) holds the interior and the panes; the driver camera enables it, the mirror cameras do not, so they never draw the player's cockpit or a mirror inside a mirror. The player body box stays on layer 0, so the side mirrors show the car flank at their inner edge. `Renderer3d` renders the three mirrors into their targets each frame before the main pass. `mirrorsActive` is `false` outside the first-person view and otherwise `[{ name, lastRenderTick }]` for interior, left and right; `lastRenderTick` counts the frames that mirror rendered (the renderer does not get the simulation tick, and `render(scenario, state)` is unchanged). `installTestHooks` takes an optional probe and `main.ts` passes `view.mirrorsActive`.
- **Alternatives:** Pass the simulation tick into `render` (changes an existing `toHaveBeenCalledWith` assertion); keep `mirrorsActive` boolean and add a second hook (adds a field to `getState`, which breaks the exact `toEqual` in the existing hook test).
- **Validation:** New tests 8/8 (mirrors 6 including the acceptance case, view switch 1, hooks 1). Full unit suite 532/532; lint and production build passed. Main chunk still has no Three.js (`index-*.js` 77 kB; Three.js only in the lazy `renderer3d` chunk). A Chromium/SwiftShader smoke check loaded `?testHooks=1`, pressed `V`, and read `mirrorsActive` with three mirrors whose tick advanced (2 to 30 in 0.5 s) and no page errors; the screenshot shows the three panes with the parked car on the correct side (own body on the inner edge of each side mirror). The acceptance case is also a unit test: a parked car 2.7 m to the right and 6 m behind is in the right and interior mirrors' view, not the left's, and lands on the right half of the right pane through the real texture transform.
- **Manual checks:** One Chromium screenshot inspected; no real-time play.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P7.S3.
- **Affects:** P7.S3; the hook consumers in P7.S4 (`rearCameraVisible`) and P7.S5 (E2E, FPS, disposal).

### #61 - Path prediction, rear camera overlay and `rearCameraVisible`
- **Date:** 2026-12-09
- **Context:** P7.S4 adds `predictPath` and the rear camera (FR-24). The plan leaves open the result shape, how samples are spaced, whether the FOV of 120° is horizontal or vertical, how the overlay is composited, whether the image is mirrored, and exactly where "top-right" is given that the interior mirror (P7.S3) already fills the upper right of the windscreen.
- **Decision:** `src/sim/predict.ts` exports `predictPath(pose, delta, distance, gear, config = DEFAULT_VEHICLE_CONFIG, step = 0.1)`. It returns `{ distances, axle, left, right }`: samples every 0.1 m (the last one exactly at `distance`), the rear-axle pose and the rear-left/rear-right bumper corners (`rearCorners`). Each sample is a single `integratePose` call from the start pose over the cumulative distance (signed by gear). Because that arc is exact, the prediction equals the simulated path for constant steering whatever the speed profile; the test checks this against `Simulation` to 1e-9 m at every tick. `src/render3d/rearCamera.ts` puts the camera on the rear bumper centre (rear axle minus the rear overhang), 0.9 m high, looking back along θ + π, pitched down 25°. 120° is the horizontal FOV, as rear cameras are specified; Three's vertical FOV is derived for the 16:9 480×270 target (about 88.5°). The guide lines are `THREE.Line`s on the ground (2 cm high) on their own layer `REAR_GUIDE_LAYER` (2). Only the rear camera enables that layer: the driver and mirror cameras never see the lines, and the rear camera never sees the cockpit layer. All guide geometry comes from `predictPath`. The dynamic lines are the two rear-corner paths over 3 m for the current δ in R. The distance lines join the left and right corners of the straight-back prediction (δ = 0) at 0.5/1/2 m (red/amber/green). The image is mirrored horizontally (`repeat.x = -1`, `offset.x = 1`), like every real rear-view display, so the car's left stays on the screen's left. The overlay is a separate full-screen quad drawn with viewport + scissor after the main pass. It is 16:9, no larger than the target, at most 30 % of the canvas width and 28 % of its height, 16 px from the right edge. Its top edge is at 26 % of the canvas height, just below the interior mirror, so neither mirror is ever covered (a unit test projects every mirror pane at 16:9, 4:3 and 21:9). Visibility is `gear === 'R'`, independent of speed, so it appears while stopped and hides in D. `Renderer3d.rearCameraVisible` exposes it. `viewSwitch.rearCameraVisible` is true only while the first-person view is on screen. `installTestHooks` takes an optional `rearCameraVisible` probe (default `false`, so the existing exact hook test is unchanged) and `main.ts` passes the view switch's value.
- **Alternatives:** Treat 120° as Three's vertical FOV (about 143° across, heavily distorted); show the overlay on a plane in the driver-camera rig (its screen position would depend on the aspect ratio); put it in the very top-right corner (it would cover the right half of the interior mirror, against FR-23); compute distance lines with a separate formula (against the acceptance criterion).
- **Validation:** New tests 11/11: predict 4 (the three listed plus argument validation), rear camera 5 (the two listed plus camera pose/FOV/target, layers and mirroring, overlay layout), view switch 1 and hooks 1. Full unit suite 543/543 across 55 files; lint and production build passed. The main chunk `index-*.js` (77 kB) still has no Three.js; the rear camera is in the lazy `renderer3d` chunk. Chromium/SwiftShader smoke check at 1280×720 with `?testHooks=1`: after `V`, `rearCameraVisible` was false in D. It turned true after injecting a stopped R state with δ = 0.4, then false again in D, with no page errors. The screenshot shows the overlay top-right, between the interior and right mirrors, with the curved yellow trajectory lines and the three distance lines. Another agent's preview server on port 4199 was left untouched; the check used its own server on port 4188, stopped afterwards. No E2E spec added (P7.S5).
- **Manual checks:** One Chromium screenshot inspected; no real-time play.
- **Decided by:** agent Claude Code (claude-opus-5-5) during P7.S4.
- **Affects:** P7.S4; P7.S5 (E2E on `rearCameraVisible`, FPS with the rear camera, disposal).

### #62 - First-person E2E, FPS meter and resource release
- **Date:** 2026-12-09
- **Context:** P7.S5 adds phase-level E2E, an FPS meter, disposal across view toggles and README controls. Until now the lazily loaded `Renderer3d` stayed alive after returning to the top-down view.
- **Decision:** `ViewSwitch` disposes the renderer as soon as `session.view` is not `first-person` (demo/replay screens do not count as leaving) and rebuilds it on the next switch; the `renderer3d` chunk is cached, so only the WebGL resources are recreated. `?fps=1` adds `ui/fpsMeter.ts`, a fixed overlay (`data-testid="fps-meter"`) updated every 0.5 s from the game loop's render callback; its text uses the new i18n key `fps`. Playwright has a second project `first-person` (SwiftShader/ANGLE flags) that only runs `e2e/first-person.spec.ts`; the `chromium` project ignores that file. The leak test runs `Renderer3d` against a headless fake `WebGLRenderer` that keeps geometries and render targets "uploaded" until their `dispose` event fires, and checks 10 create/render/dispose cycles give identical counts and zero after each dispose (real `renderer.info.memory` is not available without WebGL).
- **Validation:** New unit tests 3/3 (renderer3d leak test, view-switch release, FPS meter); full unit suite 546/546; lint and build pass; Playwright 40/40 (35 existing + 5 first-person) against the production build, run with `--bypass-lock` on port 4173 because another agent's preview server held the Vite lock on port 4199 (left untouched).
- **Manual checks:** NOT done: the acceptance criterion "≥ 50 FPS at 1920×1080 with mirrors and rear camera on a desktop" needs a real GPU and a person. Measured value: pending; run `?fps=1`, press V, reverse, and record the value here. SwiftShader in the E2E project is only functional, not a performance measurement.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P7.S5.
- **Affects:** P7.S5; view switch, main entry, Playwright config.

### #63 - Playwright web server bypasses Vite's command lock
- **Date:** 2026-12-09
- **Context:** The P7 phase check (`npm run test:e2e`) failed before any test ran. The Playwright `webServer` could not start: Vite 8's `vite:command-lock` plugin found another `vite preview` of this project (PID 42096, port 4199, started outside the suite) and refused to start a second one on 4173. P7.S5 had got past this by passing `--bypass-lock` by hand (#62), but the flag never went into the config. No code or test was at fault.
- **Decision:** `playwright.config.ts` adds `--bypass-lock` to the web-server preview command. The lock only stops two previews of the same project running at once. The E2E server already has a fixed port with `--strictPort` and `reuseExistingServer: false`, so a real port clash still fails loudly. The other process was not killed: it was not started by this run and may be the user's.
- **Alternatives:** Kill the lock holder (it is someone else's process, and the failure would come back whenever a preview is open); change the npm `preview` script (that would also drop the lock for manual use).
- **Validation:** `npm run test:e2e` 40/40 while PID 42096 kept running; `npm test` 546/546; `npm run lint` and `npm run build` pass.
- **Decided by:** agent Claude Code (claude-opus-5-5) during the P7 phase check.
- **Affects:** Playwright config only.

### #64 - Collision diagnoses name the obstacle kind
- **Date:** 2026-12-10
- **Context:** The results screen showed internal obstacle ids ("You hit neighbour-before while reversing").
- **Decision:** `diagnose` keeps returning the obstacle id. `ui/results.ts` replaces it with the translated name of its kind (`obstacle.car|kerb|wall|pole`) using the attempt's scenario; an unknown id is shown unchanged.
- **Alternatives:** Return the kind from `diagnose` (would change an existing test and lose which obstacle was hit).
- **Validation:** New tests for the results text in both languages and for the four names.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested fix.
- **Affects:** results screen and i18n.

### #65 - Parking sensors
- **Date:** 2026-12-10
- **Context:** User request: light the zone of the car next to a nearby obstacle, like a real parking sensor display.
- **Decision:** `src/sim/sensors.ts` is a pure function of obstacles and pose. Four zones at each end, in the car frame: inner zones run 1.5 m out of the bumper across half the width each; outer zones also start 0.3 m back along the side and reach 0.5 m beyond it. Each zone clips every obstacle box to its rectangle and measures the distance from the clipped part to the car body. Levels: 3 at 0.3 m or less, 2 at 0.7 m or less, 1 at 1.5 m or less. Sensors never affect physics, scoring or guidance. Top-down: lit bands drawn around the car. Driver view: a 120x190 panel at the bottom right with all zones. Sound: Web Audio sine beep, every 0.6 s (level 1) or 0.3 s (level 2), steady at level 3, for the end that faces the gear's direction; silent when paused or after the attempt. Exam mode hides the sensors (`SENSORS_ALLOWED`, like the minimap). Settings has switches for sensors and sound, stored under their own key `parkingAcademy.preferences.v1` so the progress format and its tests are unchanged and a progress reset keeps them. Test hook `getParkingSensors()` returns the readings or null; `getState()` keeps its exact shape.
- **Alternatives:** Ray-cast sensors (noisier, harder to test); add the flags to `ModeRules` or `ProgressData` (would change exact-shape tests); beep for both ends (keeps beeping at the far wall while driving away).
- **Validation:** 26 new unit tests (sensors geometry, session, preferences, drawing, settings, sound, hook) and 4 new E2E specs; full unit suite 574/574, Playwright 44/44.
- **Decided by:** agent Claude Code (claude-opus-5-5), user-requested feature.
- **Affects:** sim, session, test hooks, persistence, settings, top-down overlay, driver view, i18n.

### #66 - Larger, higher mirrors; rear camera in the corner
- **Date:** 2026-12-10
- **Context:** User request: the bottom-left minimap covered the left mirror in the driver view; make the mirrors bigger and higher.
- **Decision:** Panes are a third larger (interior 0.48x0.12, sides 0.32x0.16). Side panes are raised (y 0.08) and their sideways position follows the view aspect (`Mirrors.layout`), so they stay on screen in narrow windows. The interior pane is centred. The rear camera overlay moves to the top-right corner (width share 0.25), above the right mirror and beside the interior one. Replaces the pane placement of #60 and the overlay placement of #61.
- **Validation:** New layout test; the existing overlay-versus-mirrors test passes unchanged. Browser check at 1357x663 and 1024x700.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view layout.

### #67 - Large centred rear camera
- **Date:** 2026-12-10
- **Context:** User request: while reversing the driver should be watching the rear camera, so it must be large and in the middle.
- **Decision:** In R the overlay is centred, below the interior mirror, as wide as the gap between the side mirrors allows (narrowed when it would cover the minimap). The render target stays 480x270 and is upscaled. FR-24 now says "large, centred"; the overlay test checks that instead of the top-right position and the target-size cap. Replaces the overlay placement of #66.
- **Validation:** Full unit suite; browser check at 1357x663.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view layout, FR-24.

### #68 - Procedural scenery in the driver view
- **Date:** 2026-12-11
- **Context:** User request: start with the cheap ways of making the 3D backgrounds more realistic.
- **Decision:** `src/render3d/environment.ts` generates everything in code, so no image files or requests are added (NFR-1): a sky dome with vertex colours (radius 150 m, inside the 200 m far plane of the mirror and rear cameras), a deterministic 256x256 asphalt grain texture repeated every 3 m (a little lighter than the 2D asphalt, so shadows read), and soft contact shadows (shared 64x64 alpha map, 0.3 m beyond the footprint) under parked cars and the player. No real-time shadow maps. The top-down view is unchanged. `World3d.dispose` releases the two textures.
- **Alternatives:** Image textures (assets and licences to manage); shadow maps (extra render passes in a view already drawn up to five times per frame).
- **Validation:** Two new scene tests; full unit and E2E suites; screenshots in Chromium. Frame rate on a real GPU is still unmeasured (#62).
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view, mirrors and rear camera.

### #69 - Contrasting colours and taller walls
- **Date:** 2026-12-11
- **Context:** User request: asphalt and walls looked alike, and in some car parks the sky showed where a wall stood.
- **Decision:** In the shared palette parked cars are green, walls orange, kerbs near-white and poles orange, so the top-down view, minimap and driver view match. Walls are 1.8 m high (was 1.0 m in #58), above the 1.2 m eye height, with a light cap. In parallel scenarios a visual-only pavement lies behind the kerb. Collision geometry and scoring are unchanged.
- **Validation:** Three new scene tests; full unit and E2E suites; Chromium screenshots of perpendicular and parallel scenarios.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** palette, 3D scene.

### #70 - Street scenery in parallel scenarios
- **Date:** 2026-12-11
- **Context:** User request: something cheap behind the parallel parking lane instead of open sky, looking like a street.
- **Decision:** `src/render3d/street.ts` adds buildings on both sides, trees on the near pavement, the far pavement and a dashed centre line, in the driver view of the parallel scenarios only. Five instanced meshes (one draw call each per view) and one 64x64 facade texture generated in code. Purely visual: no collision, no sensor reading. Buildings stand outside the scenario bounds; a car driven far off the road would pass through the far side.
- **Validation:** New scene test (instancing and clearance from the bounds); full unit and E2E suites; Chromium screenshot.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view, mirrors and rear camera.

### #71 - Street scenery in angled scenarios too
- **Date:** 2026-12-11
- **Context:** User request: apply the street of #70 to angled parking.
- **Decision:** The street starts at the back of the angled bays. Angled bays have no kerb, so the near pavement is flat (no raised edge that would suggest something to collide with) and the dashed line runs along the far side of the aisle. Still purely visual; perpendicular car parks keep their walls and no street.
- **Validation:** Street test covers all parallel and angled scenarios; full unit and E2E suites; Chromium screenshot.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view of angled scenarios.

### #72 - Colliding kerb behind angled bays
- **Date:** 2026-12-11
- **Context:** User request, after #71 left the angled bays with nothing to collide with at the back.
- **Decision:** Angled scenarios get an `outer-kerb` obstacle (0.2 m wide) just behind the deepest bay corner. A correctly parked car and the reference manoeuvres stay at least 0.5 m from it. It collides, is read by the sensors and named in diagnoses like the parallel kerb; the parking rules are unchanged. In the driver view angled streets now use the same raised pavement as parallel ones, replacing the flat pavement of #71.
- **Validation:** New template test; reference runs of the four angled scenarios park with 0 collisions (minimum kerb gap 0.53 m); full unit and E2E suites; Chromium check of a deliberate overshoot.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** angled scenarios (simulation), driver view, SPEC geometry.

### #73 - Car-shaped models in the driver view
- **Date:** 2026-12-11
- **Context:** User request: cars shaped like cars instead of boxes.
- **Decision:** `src/render3d/carModel.ts` builds a low-poly car in code (body with wheel arches, windows, roof, wheels, headlights and tail lights) that fills the collision footprint and height exactly. Parts are merged into one vertex-coloured geometry, so each car is still one draw call. A parked car's obstacle mesh stays as its collision box, no longer drawn, with the model as its child. The player's own body is on a layer that only the side mirrors render, which keeps the driver view, interior mirror and rear camera free of it, as with the former box seen from inside. Collisions and scoring are unchanged.
- **Validation:** New `carModel.test.ts` (footprint, lamps, one mesh per car, layers); full unit and E2E suites; Chromium screenshots of the driver view, mirrors and rear camera.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** driver view.

### #74 - View button label and collision sound
- **Date:** 2026-12-11
- **Context:** User request: the view button should not say "Driver view" while in it, and collisions should be audible.
- **Decision:** The button names the view it switches to (`view.topDown` in the driver view) and drops `aria-pressed`, which would contradict a changing label. `src/ui/collisionSound.ts` synthesises a 0.25 s thud (filtered noise plus a falling low tone) with Web Audio, once per new collision, in every mode, silent during demo and replay. A `collisionSound` preference (default on) mutes it; the preference test expects the new key.
- **Validation:** New HUD and sound tests; full unit and E2E suites; offline render in Chromium (peak 0.49, silent after 0.3 s).
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change; the mute setting is the agent's addition.
- **Affects:** HUD, settings, preferences.

### #75 - Deeper, louder thud; bottom panels clear of the mirrors
- **Date:** 2026-12-11
- **Context:** User request after trying #74; in narrow or short windows the minimap and sensor panel covered the side mirrors.
- **Decision:** The thud drops from 150-55 Hz to 105-42 Hz with a 750 Hz noise cut-off, 0.3 s long, and more gain (offline peak 0.74, was 0.49; no clipping). Both bottom panels are scaled by `--panel-scale`, computed from the height of the driver view so their top stays below the side mirrors (minimum 0.4).
- **Validation:** New tests for the scale and for the assumed mirror position; full unit and E2E suites; Chromium at 560x560 and 1100x460.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-requested change.
- **Affects:** collision sound, driver view overlays.

### #76 - Bonnet in the driver view
- **Date:** 2026-12-12
- **Context:** User report: in parallel parking the collision with the car ahead seemed to happen with a gap left. The footprint and the parked car model match; the driver view showed no own bonnet, with the front bumper 2.35 m ahead of the eye.
- **Decision:** The interior draws the bonnet (same side profile as the car model, ending at the collision footprint) and a dark cowl between it and the dashboard. Collision geometry, field of view and top-down view are unchanged.
- **Validation:** New interior tests (bonnet tip on the footprint; at contact it hides the lower part of the car ahead); screenshots at 1 m and 0.02 m.
- **Decided by:** agent Claude Code (claude-sonnet-5-5), user-approved change.
- **Affects:** driver view, FR-22.

### #77 - Visible kerbs and pavements
- **Date:** 2026-12-20
- **Context:** P8.S1 (FR-26).
- **Decision:** The back wall of the perpendicular spot row is now a kerb (`outer-kerb`, same 0.2 m footprint, so reference start poses and scripts are unchanged), with three walls left. Both views draw a 2.5 m pavement behind every kerb from one helper (`src/render2d/pavement.ts`). The top-down camera framing is unchanged, so at least its 24 px margin of pavement shows. The pavement colour is darker (`#958d7d`, was `#b7ae9b`) so the near-white kerb stands out from it under the 3D lighting; the far pavement of the street uses the same colour. Perpendicular car parks keep their walls and get no street scenery. The wall count expected by `perpRev.test.ts` changes from four to three walls plus one kerb, as FR-26 requires.
- **Screenshots:** perpendicular [top-down](screenshots/p8s1-perp-top-down.png), [first-person](screenshots/p8s1-perp-first-person.png); parallel [top-down](screenshots/p8s1-par-top-down.png), [first-person](screenshots/p8s1-par-first-person.png). Perpendicular first-person uses the forward variant, facing the kerb.
- **Host notes:** the installed Node 20.9.0 cannot run Vite 8, so checks ran with Node 24.24.0. With 16 Vitest workers, `guided has no time limit` and `replay final state equals the attempt final state` exceed the 5 s timeout, also on an untouched copy of HEAD; the full suite passes with `--maxWorkers=8`. `prettier --check` fails on the CRLF checkout (`core.autocrlf=true`) and passes with `--end-of-line auto`.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P8.S1.
- **Affects:** perpendicular scenarios (collision kind, sensors and diagnoses name a kerb), top-down view, minimap, driver view.

### #78 - Unit suite and lint on the orchestrator host
- **Date:** 2026-12-20
- **Context:** The orchestrator rejected P8.S1: `prettier --check` flagged every file of the CRLF checkout (`core.autocrlf=true`). Behind that, two older tests exceeded 5 s with 16 Vitest workers.
- **Decision:** `.prettierrc` sets `endOfLine: "auto"` (supersedes the `--end-of-line auto` note in #77). Vitest uses half the logical CPUs (`maxWorkers: '50%'`). The guidance off-path check stops at the first reference segment within 1.5 m instead of measuring the whole path every tick (same result, `guided has no time limit` went from 3.3 s to 1.0 s alone). No test, timeout or tolerance changed.
- **Open:** the host's Node 20.9.0 cannot start Vitest 5 / Vite 8 (they need 22.12 or later; CI uses 24). This needs a change on the host, see STOP.md.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P8.S1.
- **Affects:** lint, unit test runner, guided mode performance, orchestrated runs.

### #79 - Larger side mirrors pitched down
- **Date:** 2026-12-20
- **Context:** P8.S2 (FR-27).
- **Decision:** Side panes are 0.364x0.182 (was 0.32x0.16, about +29 % area), still 2:1 with 256x128 targets. The side cameras are pitched -10 deg (`SIDE_MIRROR_DEFAULT_PITCH`); the interior mirror stays level and the side `fov` stays 32 deg, as the kerb is already in frame. To keep the rear camera overlay at least 35 % of the width at 4:3, the pane edge gap drops from 0.03 to 0.012 and the overlay gap from 24 to 12 px. The panes move up from y 0.08 to 0.09, so their lower edge stays where it was and `--panel-scale` (#75) is unchanged. In square views the overlay is narrower than before (about 15 % of the width, was 21 %).
- **Test integrity:** The older test "three mirror cameras look backwards" required every mirror to be level, which FR-27 changes. It now checks the heading on the ground plane with the same limit and the exact vertical component (0 for the interior, the default pitch for the sides). The #75 position test reads the pane bottom from its geometry instead of the old literal half height.
- **Screenshot:** [right mirror, parked along the kerb in `par-rev-right`](screenshots/p8s2-par-right-mirror.png).
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P8.S2.
- **Affects:** driver view mirrors and rear camera overlay; P8.S3 starts from the default pitch.

### #80 - Mirror tilt control
- **Date:** 2026-12-20
- **Context:** P8.S3 (FR-28).
- **Decision:** Page Up raises the side mirrors, Page Down lowers them, Home restores -10 deg; steps of 3 deg, clamped to 0..-20, so the ends are reached with a shorter last step. The keys act only while driving in the first-person view. The on-screen control (up, current value doubling as reset, down) sits below the inner corner of the right mirror, clear of the rear camera overlay and the bottom panels; its labels and tooltip carry the key help. The tilt is stored under its own key (`parkingAcademy.mirrorTilt.v1`), so progress reset and the boolean preferences are untouched; a stored value outside the range falls back to the default. The game loop now restarts its clock only for pause and restart actions.
- **Test integrity:** the exact-state assertion in `testHooks.test.ts` gains `mirrorTilt: -10`, the new FR-25 field.
- **Screenshot:** [lowest tilt, parked in `par-rev-right`](screenshots/p8s3-tilt-lowest.png).
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P8.S3.
- **Affects:** driver view, keyboard controls, test hooks; P8.S4 adds the E2E checks and README controls.

### #81 - P8 E2E and visual check
- **Date:** 2026-12-20
- **Context:** P8.S4, the phase-level tests and the manual desktop check.
- **Decision:** The kerb colour and tilt specs are in `e2e/first-person.spec.ts`. The mirror layout spec is in `e2e/layout.spec.ts`, which now starts Chromium with the same SwiftShader flags as the first-person project so WebGL works without a GPU. It computes the mirror rectangles from `createMirrors` and the driver camera FOV, so no new test hook is needed, and compares them with the real minimap and sensor panel boxes. The kerb spec samples canvas pixels in exam mode, which draws no overlays. The tilt keys are also listed in `USAGE.md`.
- **Visual and frame-rate check:** headed Chromium at a 1920x1080 viewport with the GPU (ANGLE D3D11, NVIDIA GeForce GT 730), practice mode, `?fps=1`. `par-rev-right`, `perp-rev-right` and `ang-rev-left`, idle and reversing with the rear camera: 56-57 FPS, with one 49 FPS sample as reversing began in `par-rev-right`. It did not recur in 24 further samples of that case (all 56-57), so the 50 FPS criterion is met. Mirrors are readable (each about a fifth of the width) and clear of the panels ([screenshot](screenshots/p8s4-1080p.png)). This also covers the desktop check left open in #62. The check was run by the agent from screenshots and the FPS meter, not by a person.
- **Validation:** `npm run lint`; `npm test` 603/603; `npm run test:e2e` 49/49 (includes the build).
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P8.S4.
- **Affects:** E2E tests, README, USAGE.

### #82 - Challenge geometry
- **Date:** 2026-12-20
- **Context:** P9.S1 (FR-29): a narrower manoeuvring space for each template, target spot unchanged.
- **Decision:** Each geometry interface gains two optional parameters whose defaults keep the normal scenarios byte-identical: `sideMargin` (free length from the end of the spot row to the bounds ends; defaults 3.75 / 4 / 3 m) and, for parallel and angled, `carsOpposite`. `getScenario(id, { challenge: true })` and `listScenarios({ challenge: true })` build the ten variants from `CHALLENGE_GEOMETRY` (in `catalog.ts`), mirror transform included. Final values, with the normal bounds area for comparison:

  | Template | Aisle | Side margin | Far side | Bounds area |
  |---|---|---|---|---|
  | Perpendicular | 6 → 4.5 m | 3.75 → 2.75 m | the car park wall, which follows `aisleWidth` | 220 → 171 m² (−22 %) |
  | Parallel | 6 → 3.8 m | 4 → 3 m | 4 cars parked along it, 0.8 m apart | 184 → 122 m² (−33 %) |
  | Angled | 6 → 4 m | 3 → 2 m | 5 cars parked along it, 0.8 m apart | 288 → 218 m² (−24 %) |

  The opposite cars (`opposite-<n>`, kind `car`, 5 m pitch, centred) have their near side exactly on the far bound, so the bounds are the free aisle. Every gap along the far side, ends included, is narrower than the car. No opposite kerb is added: in the driver view a second kerb would build a second street, and the far pavement already sits beyond the cars because the scene bounds include obstacles. Challenge scenarios keep the id, name and target of their normal variant (the mode tells them apart). Their `referenceScriptId` is `<template>-challenge-<side>` (for example `perp-rev-challenge-right`, which the mirror maps to `-left`). P9.S2 registers scripts under these ids. Start poses come from the same formulas (perp-fwd y = aisle − 1.05, angled y = aisle / 2, others unchanged). `config.ts` is untouched.
- **Solvability:** a throwaway lattice planner (not committed) used `integratePose`, `carObb` and `obbIntersects` with ideal steering (5 steering levels, 0.25 m steps). It kept every corner strictly inside the bounds and finished fully inside the target within 2°. It solved all five right challenge templates from their start poses, with the same number of direction changes as the normal ones (perp-rev 1, perp-fwd 0, par-rev 1, ang-fwd 0, ang-rev 1). With the real steering rate, P9.S2 may need extra shunts, which its rules allow.
- **Validation:** 42 new tests in `catalog.test.ts` and `mirror.test.ts`; full unit suite 645/645; lint and build.
- **Decided by:** agent Claude Code (claude-opus-5-5) during P9.S1.
- **Affects:** scenario catalogue API; P9.S2 (script ids, geometry), P9.S3 (Session loads `{ challenge: true }`; the camera frames the smaller bounds).

### #83 - Challenge reference scripts
- **Date:** 2026-12-20
- **Context:** P9.S2 (FR-11, FR-29): a validated reference for each challenge scenario, used by the evaluation, the diagnosis and the demo.
- **Decision:** Five right-hand scripts in `src/sim/reference/scripts/challenge.ts` (`CHALLENGE_REFERENCE_SCRIPTS`), registered with the normal ones under `<template>-challenge-right`; the registry mirrors them to `-left`, so `getReferenceScript(scenario.referenceScriptId)` returns the challenge reference for every scenario from `getScenario(id, { challenge: true })`. No P9.S1 geometry needed widening. Timings were found with a throwaway search harness (not committed) that ran the real simulation.

  | Template | Challenge manoeuvre | Direction changes (normal → challenge) | Smallest clearance |
  |---|---|---|---|
  | Perpendicular reverse | the normal pattern with 84 % lock (38 of 45 steering ticks) and a later stop; full lock passes 0.04 m from the far wall | 1 → 1 | 0.15 m, far wall |
  | Perpendicular forward | three-point entry: full lock forward, stop, full opposite lock in reverse, stop, half lock forward, stop, straighten, creep in | 0 → 2 | 0.09 m, far wall |
  | Parallel reverse | the normal script unchanged; the cars opposite stay more than 0.5 m away | 2 → 2 | 0.04 m, rear car (as normal) |
  | Angled forward | the normal single arc, retimed | 0 → 0 | 0.37 m, kerb |
  | Angled reverse | the normal pattern with two-thirds lock; full lock swings the bonnet into the cars opposite | 1 → 1 | 0.21 m, car opposite |

  All finish within 0.08 m lateral offset and 0.3° of the required heading. Partial lock is held by releasing the key early. The perpendicular forward entry was the only one that needed shunts; a single arc from the 3.45 m start line clips the neighbour cars, and two-shunt variants that ended in a rolling straighten touched the wall.
- **Labels and diagnosis:** every steering change the key-event detector sees inside a gear segment is labelled, so a reference attempt diagnoses cleanly. A wheel swing while stopped just before a gear change is left unlabelled. The labelled `START_TURN` then sits on the first driving segment of the new gear, where the detector reports the turn. A player who keeps the lock through the gear change is therefore not told that a straighten is missing. New captions live in the `ref.perpRevChallenge.`, `ref.perpFwdChallenge.` and `ref.angRevChallenge.` namespaces; steps that match the normal manoeuvre reuse its caption.
- **Not in scope:** the demo and the session still load the normal scenario; P9.S3 passes `{ challenge: true }`.
- **Validation:** 51 new tests (`scripts.test.ts` 26, `recorder.test.ts` 10, `diagnosis.test.ts` 10, `i18n/reference.test.ts` 5); full unit suite 696/696; lint and build on Node 26.15.1.
- **Decided by:** agent Claude Code (claude-opus-5-5) during P9.S2.
- **Affects:** reference registry, i18n captions; P9.S3 (Session and demo with challenge references), P9.S4 (demo E2E parks with the challenge script).

### #84 - Challenge mode selector and demo
- **Date:** 2026-12-20
- **Context:** P9.S3 (FR-29). The demo is opened from the scenario list, before a mode is chosen, so the spec does not say when it plays the challenge manoeuvre.
- **Decision:** The demo follows the saved last mode: it plays the challenge geometry and reference when that mode is `challenge`, and the normal ones otherwise. The one-line description sits under the Challenge button on the mode screen. The results screen shows the attempt mode. Existing tests that list every mode (`modes.test.ts` rules table, `persistence.test.ts` saved results) gained a `challenge` entry. The Settings sensors label still names only guided and practice modes, although sensors also work in challenge: an existing E2E test matches that text.
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P9.S3.
- **Affects:** P9.S4 (choose Challenge in the UI before opening the demo; `loadScenario` in the test hook does not change the saved mode).

### #85 - Challenge E2E, test hook geometry and the manual check
- **Date:** 2026-12-20
- **Context:** P9.S4 (FR-29). The phase-level test compares hook bounds and target between Practice and Challenge, but `getState()` (FR-25) exposed neither. The acceptance criterion asks for a manual check, and this autonomous run has no human player.
- **Decision:** `getState()` also returns `bounds` and `target` (copies of the loaded scenario bounds and target polygon); the expected object in `testHooks.test.ts` gained the two fields. The Challenge specs are in `e2e/modes.spec.ts`, which now starts Chromium with the SwiftShader flags so the minimap can be checked. "No ghost" is checked by counting canvas strokes in the guide colour, with Guided as the control. The README and the user manual describe the mode.
- **Manual check (done by the agent, not by a human):** (1) All ten challenge scenarios were completed in a Challenge session using only the arrow and brake inputs of the reference scripts (the centring aid replaced by opposite-arrow presses): each ended parked, CORRECT, with 0 collisions. This is a scripted replay, so it shows the manoeuvre is possible with keyboard controls, not how forgiving it is for a person. (2) Practice and Challenge screenshots of the five right-hand templates were compared: parallel and angled are clearly tighter (cars parked opposite); perpendicular is less striking, because the camera zooms to the smaller bounds, although the aisle is 1.5 m narrower. The smallest reference clearances are 0.04 to 0.37 m (#83). **A play session by a person is still recommended** to judge the difficulty, mainly perpendicular forward (three-point entry, 0.09 m from the wall).
- **Decided by:** agent Claude Code (claude-sonnet-5-5) during P9.S4.
- **Affects:** FR-25 test hook shape.

### #86 - Touch driving pad and minimap setting
- **Date:** 2026-12-26
- **Context:** User request: hide the driver view minimap from Settings, and a direction keypad like the TankForge one on phones and tablets only. Touch input was listed as out of scope in SPEC 1.3.
- **Decision:** A device with `(pointer: coarse)` gets the pad. Unlike TankForge (one direction at a time) it has diagonals, because a car is driven and steered at once, and a brake in the middle, because coasting is the only other way to stop. The pad feeds `KeyboardInput`, so the loop and the modes treat it as keys. On touch devices the minimap moves beside the pad (above it, narrower, when upright) and short screens get a compact header.
- **Known limit:** upright phones are not a supported layout for the driver view: the mirrors overlap and the rear camera has no room.
- **Decided by:** agent Claude Code (claude-sonnet-5-6), user-requested change.
- **Affects:** FR-30, FR-31, preferences (`minimap`).

### #87 - More room to the kerb in parallel parking
- **Date:** 2026-12-28
- **Context:** User report: parallel parking was too tight sideways. The parked cars were 0.2 m from the kerb and the player had to finish 0 to 0.3 m from it; the reference ended at 0.25 m. The user asked to keep the length of the space.
- **Decision:** The kerb and pavement move back 0.2 m (`kerbSetback`), so the parked cars are 0.4 m from it; cars, start pose and 6 m length are unchanged, so the reference scripts are too. `kerbDistance` goes from 0.3 to 0.55 m. Both apply to Challenge. The spot centre line, used for the lateral penalty, is now 0.3 m from the kerb.
- **Tests changed:** expectations of the old 0.3 m limit and 2.2 m depth (config, parking, templates, reference scripts) now state the new values.
- **Decided by:** agent Claude Code (claude-sonnet-5-6), user-requested change.
- **Affects:** FR-9, FR-10.
