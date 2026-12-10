# AGENTS.md — Execution protocol for Parking Academy

This file is the single source of truth for every coding agent (Claude Code,
Codex, Gemini CLI). `CLAUDE.md` and `GEMINI.md` only import it.

## Project in one paragraph

Parking Academy is an offline browser game that teaches parking manoeuvres
(perpendicular, parallel, angled; forward and reverse; left and right) with a
kinematic bicycle model, a top-down Canvas 2D view and, in the last phase, a
first-person Three.js view. Stack: Vite + TypeScript (strict) + Vitest +
Playwright. No backend.

## Documents

| File | Purpose |
|---|---|
| `docs/specs/SPEC.md` | Requirements (`FR-n`, `NFR-n`), architecture, stack, commands |
| `docs/specs/PLAN.md` | Model matrix, phases, subtasks (YAML blocks), dependencies |
| `docs/specs/PROGRESS.md` | Status of every subtask (`TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`) |
| `docs/specs/DECISIONS.md` | Append-only decision log; add your assumptions here |
| `docs/specs/STOP.md` | Exists only when an agent needs the user (see Stop conditions) |

## Mode

Work **autonomously**. Do not ask the user anything except under the stop
conditions below. Code, identifiers, comments, commit messages and docs are in
English. User-visible game text lives only in `src/i18n/es.json` and
`src/i18n/en.json` (same keys, real Spanish and English text).

## Orchestrated mode

When launched by `tools/orchestrate.py` with a specific subtask ID, execute
**only that subtask** (steps 3–6 of the loop below) and exit. The orchestrator
re-runs the full unit suite itself and decides whether to retry. If Playwright
cannot start because of sandbox process permissions and the only outstanding
checks are implemented E2E tests, record `VERIFY_E2E`. The host runs the
configured build and E2E suite and marks the subtask done only after they pass.
Run the orchestrator from an independent terminal with Chromium installed.

## Manual mode loop (no orchestrator)

1. Read `docs/specs/PROGRESS.md`; pick the next `TODO` subtask whose
   dependencies are all `DONE` (lowest phase first, then ID order). Resume an
   `IN_PROGRESS` subtask first if there is one.
2. Mark it `IN_PROGRESS`.
3. Read its section in `PLAN.md`, the referenced requirements in `SPEC.md` and
   `DECISIONS.md`.
4. Implement it and write **all** the tests listed for it.
5. Run the subtask's tests, then `npm run lint` and `npm test` (the full unit
   suite of the whole project). When this subtask completes its phase, also run
   `npm run build` and `npm run test:e2e`.
6. If everything is green and the acceptance criteria are met: mark it `DONE`,
   fill in `Tests (pass/total)` and update the phase row in `PROGRESS.md`
   (and "Last updated"). Leave validated changes in the working tree for review.
   A commit is optional and is never required to advance.
7. Repeat.

## Rules

- **Test integrity:** never delete, skip, disable (`.skip`, `.todo`, `xit`,
  `test.fixme`) or weaken existing tests or acceptance criteria to get a green
  build. Never loosen tolerances in `src/sim/config.ts` to make a test pass. If
  an existing test looks wrong, mark the subtask `BLOCKED` and explain why in
  `DECISIONS.md`.
- **Retry limit:** at most 3 fix attempts per failure. Then mark the subtask
  `BLOCKED`, log the reason in `DECISIONS.md`, and continue with another
  subtask that does not depend on it.
- **Ambiguity:** pick the option most consistent with `SPEC.md` and
  `DECISIONS.md`, append it to `DECISIONS.md` as an assumption (next number,
  "Decided by: agent <name/model> during <subtask>"), and continue.
- **Scope:** implement only what the subtask asks; no features from later
  subtasks, no refactors outside it. Small changes to earlier code that the
  subtask genuinely needs are allowed and must keep their tests green.
- **Architecture boundary:** `src/sim/**` must not use the DOM, Canvas,
  Three.js, browser globals, `Date`, `performance` or `Math.random` (NFR-3,
  NFR-4). ESLint enforces it; never disable the rule.
- **Determinism:** the simulation is a pure function of scenario + InputFrames.
- **Dependencies:** exact versions in `package.json` (no `^`/`~`). Maintain
  `package-lock.json` alongside it. Add a dependency only if the subtask names it. No CDN,
  remote fonts or network calls at runtime (NFR-1).
- **Git:** never push, force-push, rebase published history, change Git config
  or delete branches. Leave Git metadata untouched during orchestrated runs.
- **Windows:** the user's machine is Windows. npm scripts must work in
  `cmd.exe`, PowerShell and bash (no `rm -rf`, `&&`-chains inside scripts are
  fine; use Node-based tools for file operations).

## Stop conditions

These are the only reasons to interrupt the user. Write the reason, what you
tried and what you need into `docs/specs/STOP.md` and exit:

- credentials, secrets or paid/external accounts are needed;
- an irreversible or destructive operation is required (data deletion, force
  push, deployment);
- a contradiction in the spec affects more than one subtask;
- every remaining subtask is `BLOCKED`.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install dependencies (after P0.S1) |
| `npx playwright install chromium` | Install the E2E browser once (after P0.S2) |
| `npm run dev` | Dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run lint` | `tsc --noEmit` + ESLint + Prettier check |
| `npm test` | Full unit suite (Vitest, run once) |
| `npx vitest run <path>` | Run one test file |
| `npm run test:e2e` | Playwright E2E against the production build |

Open the game with `?testHooks=1` to get `window.__parkingAcademy` (FR-25) for
E2E tests and debugging.

## How to run the orchestrator

- `python tools/orchestrate.py --provider codex` (or `claude`, `gemini`) runs
  everything pending, one subtask at a time, with the model and effort declared
  in `PLAN.md`.
- `--phase P1` or `--only P1.S2` limits the run; `--dry-run` shows the order and
  the commands; `--status` prints progress.
- Logs go to `.orchestrator/logs` (git-ignored).
- After a stop, resolve the issue, delete `docs/specs/STOP.md` and run it again.
  It resumes from `PROGRESS.md`.
- Unattended runs give the agent broad permissions: prefer running inside a
  devcontainer or disposable VM.
