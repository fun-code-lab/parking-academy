# Parking Academy

Parking Academy is an offline browser game for learning perpendicular, parallel and angled parking from a top-down view. Choose a scenario and practice forward or reverse manoeuvres on either side. Spanish is the default; English is available in Settings. Your language, last mode and best results are stored locally in your browser.

See the [user manual](USAGE.md) for how to play and the [deployment guide](DEPLOY.md) to publish it.

## Controls

| Key                 | Action                                            |
| ------------------- | ------------------------------------------------- |
| Up arrow            | Drive forward (D)                                 |
| Down arrow          | Reverse (R)                                       |
| Left / Right arrows | Steer left / right                                |
| Space               | Brake                                             |
| C                   | Centre the wheel progressively (guided mode only) |
| Escape              | Pause / resume; return from menus                 |
| R                   | Restart the attempt                               |
| V                   | Toggle top-down / first-person view               |
| Page Up / Page Down | Raise / lower the side mirrors (first-person)     |
| Home                | Reset the mirror tilt (first-person)              |

Controls can be combined. Steering stays where it is when released. The opposite direction arrow brakes first, then changes gear once stopped; pressing both direction arrows brakes. Navigate screens with Tab, Enter and Escape.

On phones and tablets an on-screen pad drives the car: arrows, diagonals to steer while moving, and a brake in the middle. Hold the device sideways.

## First-person view

Press V (or the "Driver view" button) to drive from the driver's seat. The dashboard and steering wheel follow the car, the interior and side mirrors show what is behind, and the rear camera overlay with distance and trajectory lines appears in reverse (R). Guided, practice and challenge modes also show a top-down minimap; the exam hides it. The side mirrors can be tilted in 3 degree steps between level and 20 degrees down, with Page Up / Page Down (Home restores the default) or the on-screen control below the right mirror; the choice is remembered. Press V again to return to the top-down view; the 3D resources are released. Add `?fps=1` to the URL for an on-screen FPS meter.

## Parking sensors

In guided, practice and challenge modes, four sensors at each end light yellow, orange or red as the car nears an obstacle, around the car in the top-down view and on a panel in the driver view. A beep speeds up as you get closer (front sensors in D, rear in R). Both can be switched off in Settings; the exam has no sensors.

## Modes

- **Guided:** hints, reference path and ghost, with wheel centring assistance.
- **Practice:** drive independently with collision and neighbouring-space warnings.
- **Exam:** drive without guidance or invasion warnings, within a time limit.
- **Challenge:** Practice rules with much less room to manoeuvre, like a tight car park or street. The target space keeps its size, but the aisle is narrower and closed on the far side by a wall or parked cars. Expect more shunting, especially in forward perpendicular parking. **Watch the manoeuvre** shows the challenge version when Challenge was the last mode you played.

From scenario selection, watch a reference manoeuvre before driving. Results show the outcome, metrics and feedback; replay compares your attempt with the reference. Settings can hide the minimap of the driver view and reset saved progress while retaining the language.

## Run and test

Install Node.js and run `npm ci`, then `npm run dev`. Open the local URL printed by Vite. For a production build, run `npm run build` and `npm run preview`; the built game makes no external requests.

Run `npm run lint` and `npm test` for static checks and the full unit suite. Install Chromium once with `npx playwright install chromium`, then run `npm run test:e2e` for the production-build browser suite.

## Orchestrator

Run `python tools/orchestrate.py --provider codex` from an independent terminal. Use `--provider claude` or `--provider gemini` for another configured agent. `--phase P1` or `--only P1.S2` limits the run; `--dry-run` previews the order and `--status` shows progress. Logs are written to `.orchestrator/logs`. See [AGENTS.md](AGENTS.md) for the execution protocol and stop conditions. Use a disposable VM or devcontainer for unattended runs.
