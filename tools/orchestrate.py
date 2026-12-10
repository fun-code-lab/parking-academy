#!/usr/bin/env python3
"""
orchestrate.py - Run the subtasks of an agentic-app-spec plan unattended.

Reads docs/specs/PLAN.md (subtask YAML blocks) and docs/specs/PROGRESS.md
(status table), then, one subtask at a time:

  1. picks the next TODO/IN_PROGRESS subtask whose dependencies are all DONE,
  2. launches the chosen agent CLI (Claude Code, Codex or Gemini CLI) with the
     model and effort declared for that subtask,
  3. verifies the result independently (full unit test suite + status DONE),
  4. retries with the failure output, or marks the subtask BLOCKED,
  5. runs the phase-level tests when a phase is complete.

Standard library only (uses PyYAML if installed). Python 3.9+.

Usage examples:
  python tools/orchestrate.py --provider claude
  python tools/orchestrate.py --provider codex --phase P1
  python tools/orchestrate.py --provider gemini --only P2.S3
  python tools/orchestrate.py --provider claude --dry-run
  python tools/orchestrate.py --status

Exit codes:
  0  all selected subtasks DONE
  1  configuration or plan error
  2  finished with BLOCKED or unreachable subtasks
  3  an agent requested a stop (stop file present) or phase tests kept failing
"""

from __future__ import annotations

import argparse
import copy
import datetime as _dt
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

# --------------------------------------------------------------------------
# Default configuration (override in orchestrator.json at the project root)
# --------------------------------------------------------------------------

DEFAULT_CONFIG = {
    "plan": "docs/specs/PLAN.md",
    "progress": "docs/specs/PROGRESS.md",
    "stop_file": "docs/specs/STOP.md",
    "log_dir": ".orchestrator/logs",
    # Shell command(s) running the FULL unit test suite of the whole project.
    # String or list of strings; all must exit 0. Null disables verification.
    "unit_test_command": None,
    # Shell command(s) for phase-level integration/E2E tests. Null to skip.
    "phase_test_command": None,
    "max_attempts": 3,
    "timeout_minutes": 60,
    "test_timeout_minutes": 30,
    "default_provider": "claude",
    # Command templates. Placeholders: {prompt} {model}; the element
    # "{effort_args}" expands to the list in effort_args[<effort>].
    "providers": {
        "claude": {
            "command": [
                "claude", "-p", "{prompt}",
                "--model", "{model}",
                "{effort_args}",
                "--permission-mode", "acceptEdits",
                "--allowedTools", "Bash,Read,Edit,Write,Glob,Grep",
            ],
            "effort_args": {
                "low": ["--effort", "low"],
                "medium": ["--effort", "medium"],
                "high": ["--effort", "high"],
                "max": ["--effort", "max"],
            },
        },
        "codex": {
            "command": [
                "codex", "exec",
                "--model", "{model}",
                "{effort_args}",
                "--sandbox", "workspace-write",
                "-c", "sandbox_workspace_write.network_access=true",
                "{prompt}",
            ],
            "effort_args": {
                "low": ["-c", "model_reasoning_effort=low"],
                "medium": ["-c", "model_reasoning_effort=medium"],
                "high": ["-c", "model_reasoning_effort=high"],
                # Use "xhigh" here if your Codex model supports it.
                "max": ["-c", "model_reasoning_effort=high"],
            },
        },
        "gemini": {
            "command": [
                "gemini", "-p", "{prompt}",
                "--model", "{model}",
                "{effort_args}",
                "--approval-mode", "yolo",
            ],
            # Gemini CLI sets thinking through its settings, not per run.
            "effort_args": {"low": [], "medium": [], "high": [], "max": []},
        },
    },
}

PROVIDER_KEYS = {
    "claude": ("claude-code", "claude", "claude_code"),
    "codex": ("codex", "openai-codex"),
    "gemini": ("gemini", "gemini-cli", "gemini_cli"),
}

STATUSES = ("TODO", "IN_PROGRESS", "VERIFY_E2E", "DONE", "BLOCKED")
TIER_RANK = {"T1": 1, "T2": 2, "T3": 3}


class PlanError(Exception):
    pass


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

def log(msg: str) -> None:
    ts = _dt.datetime.now().strftime("%H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def deep_merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def tail(text: str, lines: int = 80) -> str:
    parts = text.splitlines()
    return "\n".join(parts[-lines:])


def _strip_comment(value: str) -> str:
    # Remove " # comment" outside quotes.
    in_s = in_d = False
    for i, ch in enumerate(value):
        if ch == "'" and not in_d:
            in_s = not in_s
        elif ch == '"' and not in_s:
            in_d = not in_d
        elif ch == "#" and not in_s and not in_d and (i == 0 or value[i - 1].isspace()):
            return value[:i].rstrip()
    return value.strip()


def _scalar(value: str):
    value = value.strip()
    if value.startswith("[") and value.endswith("]"):
        inner = value[1:-1].strip()
        if not inner:
            return []
        return [_scalar(x) for x in inner.split(",")]
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
        return value[1:-1]
    if value in ("null", "~", ""):
        return None
    return value


def parse_simple_yaml(text: str) -> dict:
    """Parse the restricted YAML used in subtask blocks (PyYAML if present)."""
    try:
        import yaml  # type: ignore
        data = yaml.safe_load(text)
        if isinstance(data, dict):
            return data
    except ImportError:
        pass
    except Exception as exc:  # malformed: fall back to the simple parser
        log(f"warning: PyYAML could not parse a block ({exc}); using simple parser")

    result: dict = {}
    current_map_key = None
    for raw in text.splitlines():
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        indent = len(raw) - len(raw.lstrip())
        line = _strip_comment(raw.strip())
        if not line or ":" not in line:
            continue
        key, _, value = line.partition(":")
        key, value = key.strip(), value.strip()
        if indent > 0 and current_map_key is not None:
            result[current_map_key][key] = _scalar(value)
            continue
        if value == "":
            result[key] = {}
            current_map_key = key
        else:
            result[key] = _scalar(value)
            current_map_key = None
    return result


def as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    return [s.strip() for s in str(value).split(",") if s.strip()]


# --------------------------------------------------------------------------
# Plan
# --------------------------------------------------------------------------

YAML_BLOCK_RE = re.compile(r"^```ya?ml[^\n]*\n(.*?)^```", re.M | re.S)
HEADING_RE = re.compile(r"^#{2,6}\s+(.*)$", re.M)


class Subtask:
    def __init__(self, data: dict, title: str, order: int):
        self.id = str(data["id"]).strip()
        self.title = title
        self.order = order
        self.depends_on = as_list(data.get("depends_on"))
        self.tier = str(data.get("tier") or "T2").strip()
        self.effort = str(data.get("effort") or "medium").strip().lower()
        models = data.get("models") or {}
        self.models = {str(k).strip(): (str(v).strip() if v else "") for k, v in models.items()}
        m = re.match(r"^(P\d+)", self.id)
        self.phase = m.group(1) if m else self.id.split(".")[0]

    def model_for(self, provider: str) -> str | None:
        for key in PROVIDER_KEYS.get(provider, (provider,)):
            if self.models.get(key):
                return self.models[key]
        return None


def load_plan(path: Path) -> list[Subtask]:
    if not path.exists():
        raise PlanError(f"plan not found: {path}")
    text = path.read_text(encoding="utf-8")
    headings = [(m.start(), m.group(1).strip()) for m in HEADING_RE.finditer(text)]
    subtasks: list[Subtask] = []
    for order, m in enumerate(YAML_BLOCK_RE.finditer(text)):
        data = parse_simple_yaml(m.group(1))
        if not isinstance(data, dict) or "id" not in data:
            continue
        sid = str(data["id"]).strip()
        title = sid
        for pos, h in reversed(headings):
            if pos < m.start():
                if sid in h:
                    title = re.sub(rf"^.*?{re.escape(sid)}\s*[—\-:]*\s*", "", h) or sid
                break
        subtasks.append(Subtask(data, title, order))
    if not subtasks:
        raise PlanError(f"no subtask YAML blocks with an 'id' found in {path}")
    return subtasks


def validate_plan(subtasks: list[Subtask], provider: str | None) -> list[str]:
    errors: list[str] = []
    ids = [s.id for s in subtasks]
    dupes = {i for i in ids if ids.count(i) > 1}
    if dupes:
        errors.append(f"duplicate subtask ids: {', '.join(sorted(dupes))}")
    known = set(ids)
    for s in subtasks:
        for d in s.depends_on:
            if d not in known:
                errors.append(f"{s.id}: unknown dependency {d}")
        if s.effort not in ("low", "medium", "high", "max"):
            errors.append(f"{s.id}: effort must be low|medium|high|max (got {s.effort})")
        if provider and not s.model_for(provider):
            errors.append(f"{s.id}: no model declared for provider '{provider}'")
    # cycle detection
    graph = {s.id: s.depends_on for s in subtasks}
    state: dict[str, int] = {}

    def visit(n: str, stack: list[str]) -> None:
        if state.get(n) == 1:
            cyc = stack[stack.index(n):] + [n]
            errors.append("dependency cycle: " + " -> ".join(cyc))
            return
        if state.get(n) == 2:
            return
        state[n] = 1
        for d in graph.get(n, []):
            if d in graph:
                visit(d, stack + [n])
        state[n] = 2

    for n in graph:
        visit(n, [])
    return errors


# --------------------------------------------------------------------------
# Progress table
# --------------------------------------------------------------------------

def _split_row(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def _find_subtask_table(lines: list[str]):
    """Return (id_col, status_col, notes_col, header_index) for the subtask table."""
    for i, line in enumerate(lines):
        if not line.strip().startswith("|"):
            continue
        cells = [c.lower() for c in _split_row(line)]
        if "id" in cells and "status" in cells:
            notes = cells.index("notes") if "notes" in cells else None
            return cells.index("id"), cells.index("status"), notes, i
    return None


def read_statuses(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    lines = path.read_text(encoding="utf-8").splitlines()
    found = _find_subtask_table(lines)
    if not found:
        return {}
    id_col, st_col, _, hdr = found
    statuses: dict[str, str] = {}
    for line in lines[hdr + 2:]:
        if not line.strip().startswith("|"):
            break
        cells = _split_row(line)
        if len(cells) <= max(id_col, st_col):
            continue
        status = cells[st_col].upper().replace(" ", "_").strip("*` ")
        statuses[cells[id_col].strip("*` ")] = status
    return statuses


def write_status(path: Path, sid: str, status: str, note: str | None = None) -> bool:
    if not path.exists():
        return False
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    found = _find_subtask_table(lines)
    if not found:
        return False
    id_col, st_col, notes_col, hdr = found
    for i in range(hdr + 2, len(lines)):
        line = lines[i]
        if not line.strip().startswith("|"):
            break
        cells = _split_row(line)
        if len(cells) > id_col and cells[id_col].strip("*` ") == sid:
            cells[st_col] = status
            if note is not None and notes_col is not None and len(cells) > notes_col:
                cells[notes_col] = note.replace("|", "/")
            lines[i] = "| " + " | ".join(cells) + " |"
            phase = sid.split(".")[0]
            phase_statuses = [
                row[st_col] for item in lines[hdr + 2:] if item.lstrip().startswith("|")
                for row in [_split_row(item)]
                if len(row) > st_col and row[id_col].startswith(phase + ".")
            ]
            if phase_statuses:
                done = phase_statuses.count("DONE")
                total = len(phase_statuses)
                phase_status = "DONE" if done == total else "IN_PROGRESS"
                for j, item in enumerate(lines[:hdr]):
                    if item.startswith(f"| {phase} "):
                        label = _split_row(item)[0]
                        lines[j] = f"| {label} | {phase_status} | {done}/{total} |"
                        break
            newline = "\n" if text.endswith("\n") else ""
            path.write_text("\n".join(lines) + newline, encoding="utf-8")
            return True
    return False


# --------------------------------------------------------------------------
# Running things
# --------------------------------------------------------------------------

def run_shell(commands, cwd: Path, timeout_s: int) -> tuple[bool, str]:
    if not commands:
        return True, "(no test command configured)"
    if isinstance(commands, str):
        commands = [commands]
    output = []
    for cmd in commands:
        output.append(f"$ {cmd}")
        try:
            p = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True,
                               text=True, timeout=timeout_s)
        except subprocess.TimeoutExpired:
            output.append(f"TIMEOUT after {timeout_s}s")
            return False, "\n".join(output)
        output.append(p.stdout + p.stderr)
        if p.returncode != 0:
            output.append(f"exit code {p.returncode}")
            return False, "\n".join(output)
    return True, "\n".join(output)


def build_command(provider_cfg: dict, prompt: str, model: str, effort: str) -> list[str]:
    effort_args = provider_cfg.get("effort_args", {}).get(effort, [])
    cmd: list[str] = []
    for part in provider_cfg["command"]:
        if part == "{effort_args}":
            cmd.extend(effort_args)
        else:
            cmd.append(part.replace("{prompt}", prompt).replace("{model}", model))
    exe = shutil.which(cmd[0])  # resolves .cmd/.exe on Windows
    if exe:
        cmd[0] = exe
    return cmd


def run_agent(cmd: list[str], cwd: Path, timeout_s: int, log_file: Path) -> tuple[int, str]:
    log_file.parent.mkdir(parents=True, exist_ok=True)
    try:
        p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True,
                           timeout=timeout_s, stdin=subprocess.DEVNULL)
        out, rc = p.stdout + p.stderr, p.returncode
    except subprocess.TimeoutExpired as exc:
        out = (exc.stdout or "") if isinstance(exc.stdout, str) else ""
        out += f"\nTIMEOUT after {timeout_s}s"
        rc = 124
    except FileNotFoundError:
        out, rc = f"executable not found: {cmd[0]}", 127
    shown = [c if len(c) < 200 else c[:200] + "...(prompt truncated in log header)" for c in cmd]
    log_file.write_text("COMMAND: " + json.dumps(shown) + f"\nEXIT: {rc}\n\n" + out,
                        encoding="utf-8")
    return rc, out


def is_usage_limit(output: str) -> bool:
    return any(re.match(r"ERROR: You(?:'|\u2019)ve hit your usage limit\b", line)
               for line in output.splitlines())


# --------------------------------------------------------------------------
# Prompts
# --------------------------------------------------------------------------

def subtask_prompt(s: Subtask, cfg: dict, retry_context: str = "") -> str:
    p = f"""You are executing subtask {s.id} ("{s.title}") of this project in autonomous mode, launched by an orchestrator. Do not ask the user anything.

Follow AGENTS.md. Read the section for {s.id} in {cfg['plan']}, the requirements it references in docs/specs/SPEC.md, and docs/specs/DECISIONS.md.

Rules for this run:
- Execute ONLY subtask {s.id}. Do not start any other subtask.
- Mark {s.id} as IN_PROGRESS in {cfg['progress']} when you start.
- Implement it and write every test listed for it.
- Run the subtask's tests and the FULL unit test suite of the whole project. Never delete, skip, disable or weaken existing tests or acceptance criteria.
- When everything is green and the acceptance criteria are met: mark {s.id} as DONE in {cfg['progress']} (update the test counts too). Leave validated changes in the working tree and do not stage or commit.
- If the only outstanding checks are Playwright E2E tests and they cannot start due to sandbox process permissions (such as spawn EPERM), mark this subtask VERIFY_E2E instead. Implement all required tests first, record the checks actually run, and leave verification to the host orchestrator. Report any manual checks separately.
- If you cannot finish after reasonable attempts, mark {s.id} as BLOCKED with a short note and log the reason in docs/specs/DECISIONS.md.
- If a stop condition from AGENTS.md occurs, write the reason to {cfg['stop_file']} and exit without further changes.
"""
    if retry_context:
        p += "\nA previous attempt at this subtask failed the orchestrator's verification:\n" + retry_context + "\nFix the cause, without weakening any test.\n"
    return p


def phase_fix_prompt(phase: str, cfg: dict, failure: str) -> str:
    return f"""You are working in autonomous mode, launched by an orchestrator. Do not ask the user anything.

All subtasks of phase {phase} are DONE, but the phase-level tests fail. Follow AGENTS.md.
Find and fix the cause so that the phase tests and the full unit test suite pass. Never delete, skip, disable or weaken tests or acceptance criteria. Leave the verified fix in the working tree and do not stage or commit. Log any non-trivial decision in docs/specs/DECISIONS.md.
If a stop condition from AGENTS.md occurs, write the reason to {cfg['stop_file']} and exit.

Phase test output (tail):
{failure}
"""


# --------------------------------------------------------------------------
# Orchestration
# --------------------------------------------------------------------------

class Orchestrator:
    def __init__(self, root: Path, cfg: dict, provider: str, dry_run: bool):
        self.root = root
        self.cfg = cfg
        self.provider = provider
        self.dry_run = dry_run
        self.plan_path = root / cfg["plan"]
        self.progress_path = root / cfg["progress"]
        self.stop_path = root / cfg["stop_file"]
        self.log_dir = root / cfg["log_dir"]
        self.pcfg = cfg["providers"][provider]
        self.timeout = int(cfg["timeout_minutes"]) * 60
        self.test_timeout = int(cfg["test_timeout_minutes"]) * 60
        self.phases_verified: set[str] = set()

    # -- state -------------------------------------------------------------
    def statuses(self, subtasks: list[Subtask]) -> dict[str, str]:
        st = read_statuses(self.progress_path)
        return {s.id: st.get(s.id, "TODO") for s in subtasks}

    def stop_requested(self) -> bool:
        return self.stop_path.exists() and self.stop_path.read_text(encoding="utf-8").strip() != ""

    # -- one subtask -------------------------------------------------------
    def run_subtask(self, s: Subtask, all_subtasks: list[Subtask]) -> str:
        model = s.model_for(self.provider)
        retry_context = ""
        max_attempts = int(self.cfg["max_attempts"])
        for attempt in range(1, max_attempts + 1):
            log(f"{s.id} attempt {attempt}/{max_attempts} | {self.provider} | model={model} effort={s.effort}")
            prompt = subtask_prompt(s, self.cfg, retry_context)
            cmd = build_command(self.pcfg, prompt, model, s.effort)
            log_file = self.log_dir / f"{s.id}-attempt{attempt}.log"
            rc, out = run_agent(cmd, self.root, self.timeout, log_file)
            log(f"{s.id} agent exited with {rc} (log: {log_file.relative_to(self.root)})")

            if self.stop_requested():
                return "STOP"

            status = self.statuses(all_subtasks)[s.id]
            if rc != 0 and is_usage_limit(out):
                if status != "TODO":
                    write_status(self.progress_path, s.id, "IN_PROGRESS",
                                 "Paused by provider usage limit; rerun when available")
                log(f"{s.id}: provider usage limit reached; resume by rerunning the command")
                return "QUOTA"

            if status == "BLOCKED":
                log(f"{s.id} marked BLOCKED by the agent")
                return "BLOCKED"

            tests_ok, test_out = run_shell(self.cfg.get("unit_test_command"),
                                           self.root, self.test_timeout)
            reasons = []
            if rc != 0:
                reasons.append(f"agent exited with code {rc}; output tail:\n{tail(out, 40)}")
            if status not in ("DONE", "VERIFY_E2E"):
                reasons.append(f"{s.id} is '{status}' in {self.cfg['progress']}, expected DONE or VERIFY_E2E")
            if not tests_ok:
                reasons.append("full unit test suite failed:\n" + tail(test_out))

            if not reasons and status == "VERIFY_E2E":
                commands = self.cfg.get("phase_test_command")
                log(f"{s.id}: verifying deferred Playwright tests on the host")
                passed, output = run_shell(commands, self.root, self.test_timeout)
                self.log_dir.mkdir(parents=True, exist_ok=True)
                (self.log_dir / f"{s.id}-host-e2e.log").write_text(output, encoding="utf-8")
                if not commands or not passed:
                    reasons.append("host E2E verification failed:\n" + tail(output))
                elif not write_status(self.progress_path, s.id, "DONE",
                                      "Host build and Playwright suite passed; see host-e2e log"):
                    reasons.append("could not update progress after host verification")

            if not reasons:
                log(f"{s.id} verified: DONE")
                return "DONE"

            retry_context = "\n\n".join(reasons)
            log(f"{s.id} verification failed: " + "; ".join(r.splitlines()[0] for r in reasons))
            if status in ("DONE", "VERIFY_E2E"):
                write_status(self.progress_path, s.id, "IN_PROGRESS")

        note = f"orchestrator: failed verification after {max_attempts} attempts, see {self.cfg['log_dir']}"
        write_status(self.progress_path, s.id, "BLOCKED", note)
        log(f"{s.id} -> BLOCKED")
        return "BLOCKED"

    # -- phase gate --------------------------------------------------------
    def verify_phase(self, phase: str, subtasks: list[Subtask]) -> bool:
        cmd = self.cfg.get("phase_test_command")
        if not cmd:
            return True
        log(f"phase {phase} complete: running phase tests")
        ok, out = run_shell(cmd, self.root, self.test_timeout)
        if ok:
            log(f"phase {phase} tests passed")
            return True
        # Cross-subtask regressions are hard: use the strongest tier in the plan.
        lead = min(subtasks, key=lambda s: (TIER_RANK.get(s.tier, 9), s.phase != phase))
        model = lead.model_for(self.provider)
        for attempt in range(1, int(self.cfg["max_attempts"]) + 1):
            log(f"phase {phase} tests failed: fix attempt {attempt} with model={model}")
            prompt = phase_fix_prompt(phase, self.cfg, tail(out))
            cmd_list = build_command(self.pcfg, prompt, model, "high")
            run_agent(cmd_list, self.root, self.timeout,
                      self.log_dir / f"{phase}-phasefix-attempt{attempt}.log")
            if self.stop_requested():
                return False
            ok, out = run_shell(cmd, self.root, self.test_timeout)
            unit_ok, unit_out = run_shell(self.cfg.get("unit_test_command"),
                                          self.root, self.test_timeout)
            if ok and unit_ok:
                log(f"phase {phase} tests passed after fix")
                return True
            if not unit_ok:
                out = out + "\n\nUnit suite:\n" + unit_out
        return False

    # -- main loop ---------------------------------------------------------
    def run(self, subtasks: list[Subtask], selected: set[str]) -> int:
        if self.dry_run:
            return self.dry(subtasks, selected)
        if self.stop_requested():
            log(f"stop file present ({self.cfg['stop_file']}); resolve it and delete it first")
            return 3
        attempted: set[str] = set()
        while True:
            st = self.statuses(subtasks)
            ready = [s for s in subtasks
                     if s.id in selected and s.id not in attempted
                     and st[s.id] in ("TODO", "IN_PROGRESS", "VERIFY_E2E")
                     and all(st.get(d) == "DONE" for d in s.depends_on)]
            if not ready:
                break
            s = min(ready, key=lambda x: (int(re.sub(r"\D", "", x.phase) or 0), x.order))
            attempted.add(s.id)
            result = self.run_subtask(s, subtasks)
            if result == "QUOTA":
                return 3
            if result == "STOP":
                log(f"stop requested by the agent: see {self.cfg['stop_file']}")
                return 3
            st = self.statuses(subtasks)
            phase_ids = [x.id for x in subtasks if x.phase == s.phase]
            if (s.phase not in self.phases_verified
                    and all(st[i] == "DONE" for i in phase_ids)):
                if not self.verify_phase(s.phase, subtasks):
                    if self.stop_requested():
                        return 3
                    log(f"phase {s.phase} tests still failing: stopping before the next phase")
                    return 3
                self.phases_verified.add(s.phase)
        return self.report(subtasks, selected)

    def report(self, subtasks: list[Subtask], selected: set[str]) -> int:
        st = self.statuses(subtasks)
        sel = [s for s in subtasks if s.id in selected]
        done = [s.id for s in sel if st[s.id] == "DONE"]
        blocked = [s.id for s in sel if st[s.id] == "BLOCKED"]
        pending = [s.id for s in sel if st[s.id] not in ("DONE", "BLOCKED")]
        log(f"summary: {len(done)}/{len(sel)} DONE")
        if blocked:
            log("BLOCKED: " + ", ".join(blocked))
        if pending:
            log("not reachable (dependencies not DONE): " + ", ".join(pending))
        return 0 if len(done) == len(sel) else 2

    def dry(self, subtasks: list[Subtask], selected: set[str]) -> int:
        st = self.statuses(subtasks)
        sim = dict(st)
        order = []
        while True:
            ready = [s for s in subtasks
                     if s.id in selected and sim[s.id] in ("TODO", "IN_PROGRESS", "VERIFY_E2E")
                     and all(sim.get(d) == "DONE" for d in s.depends_on)]
            if not ready:
                break
            s = min(ready, key=lambda x: (int(re.sub(r"\D", "", x.phase) or 0), x.order))
            sim[s.id] = "DONE"
            order.append(s)
        if not order:
            log("nothing to run")
        for s in order:
            cmd = build_command(self.pcfg, "<prompt>", s.model_for(self.provider), s.effort)
            cmd[0] = os.path.basename(cmd[0])
            print(f"{s.id:<8} {s.title[:40]:<40} {s.tier} {s.effort:<6} -> {' '.join(cmd)}")
        unreachable = [s.id for s in subtasks if s.id in selected and sim[s.id] in ("TODO", "IN_PROGRESS", "VERIFY_E2E")]
        if unreachable:
            print("unreachable (blocked dependencies): " + ", ".join(unreachable))
        return 0


def print_status(root: Path, cfg: dict, subtasks: list[Subtask]) -> None:
    st = read_statuses(root / cfg["progress"])
    phases: dict[str, list[Subtask]] = {}
    for s in subtasks:
        phases.setdefault(s.phase, []).append(s)
    for ph, items in phases.items():
        done = sum(1 for s in items if st.get(s.id, "TODO") == "DONE")
        print(f"{ph}: {done}/{len(items)} DONE")
        for s in items:
            print(f"  {s.id:<8} {st.get(s.id, 'TODO'):<12} {s.title}")


# --------------------------------------------------------------------------
# Entry point
# --------------------------------------------------------------------------

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Run agentic-app-spec subtasks unattended.")
    ap.add_argument("--provider", choices=sorted(DEFAULT_CONFIG["providers"].keys()),
                    help="agent CLI to use (default from config)")
    ap.add_argument("--root", default=".", help="project root (default: current directory)")
    ap.add_argument("--config", default="orchestrator.json", help="config file relative to root")
    ap.add_argument("--phase", action="append", help="only run subtasks of this phase (repeatable)")
    ap.add_argument("--only", action="append", help="only run this subtask id (repeatable)")
    ap.add_argument("--max-attempts", type=int)
    ap.add_argument("--timeout-minutes", type=int)
    ap.add_argument("--dry-run", action="store_true", help="show the execution order and commands")
    ap.add_argument("--status", action="store_true", help="print progress and exit")
    args = ap.parse_args(argv)

    root = Path(args.root).resolve()
    cfg = copy.deepcopy(DEFAULT_CONFIG)
    cfg_path = root / args.config
    if cfg_path.exists():
        try:
            cfg = deep_merge(cfg, json.loads(cfg_path.read_text(encoding="utf-8")))
        except json.JSONDecodeError as exc:
            print(f"error: invalid {cfg_path}: {exc}", file=sys.stderr)
            return 1
    if args.max_attempts:
        cfg["max_attempts"] = args.max_attempts
    if args.timeout_minutes:
        cfg["timeout_minutes"] = args.timeout_minutes
    provider = args.provider or cfg.get("default_provider", "claude")
    if provider not in cfg["providers"]:
        print(f"error: provider '{provider}' not configured", file=sys.stderr)
        return 1

    try:
        subtasks = load_plan(root / cfg["plan"])
    except PlanError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if args.status:
        print_status(root, cfg, subtasks)
        return 0

    errors = validate_plan(subtasks, provider)
    if errors:
        print("plan errors:\n  " + "\n  ".join(errors), file=sys.stderr)
        return 1

    selected = {s.id for s in subtasks}
    if args.phase:
        selected = {s.id for s in subtasks if s.phase in args.phase}
    if args.only:
        unknown = set(args.only) - {s.id for s in subtasks}
        if unknown:
            print(f"error: unknown subtask id(s): {', '.join(sorted(unknown))}", file=sys.stderr)
            return 1
        selected = selected & set(args.only) if args.phase else set(args.only)

    if not args.dry_run:
        if not cfg.get("unit_test_command"):
            log("warning: unit_test_command not configured; relying on the agent's own report")
        if not shutil.which(cfg["providers"][provider]["command"][0]):
            print(f"error: '{cfg['providers'][provider]['command'][0]}' not found in PATH",
                  file=sys.stderr)
            return 1

    if not args.dry_run:
        os.environ.setdefault("npm_config_cache", str((root / cfg["log_dir"]).parent / "npm-cache"))

    orch = Orchestrator(root, cfg, provider, args.dry_run)
    return orch.run(subtasks, selected)


if __name__ == "__main__":
    sys.exit(main())
