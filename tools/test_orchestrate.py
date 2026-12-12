"""Unit tests for orchestrate.py. Run: python -m unittest discover -s tools"""

import os
import sys
import tempfile
import textwrap
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import orchestrate as o  # noqa: E402

P = o.DEFAULT_CONFIG["providers"]


class UsageLimitTest(unittest.TestCase):
    def test_codex_message(self):
        out = "working...\nERROR: You've hit your usage limit. Try again later."
        self.assertTrue(o.is_usage_limit(out, P["codex"]["usage_limit_patterns"]))

    def test_claude_messages(self):
        pats = P["claude"]["usage_limit_patterns"]
        self.assertTrue(o.is_usage_limit("Claude AI usage limit reached|1765555200", pats))
        self.assertTrue(o.is_usage_limit("You’ve hit your limit · resets 3pm", pats))
        self.assertTrue(o.is_usage_limit("Weekly limit reached", pats))

    def test_gemini_messages(self):
        pats = P["gemini"]["usage_limit_patterns"]
        self.assertTrue(o.is_usage_limit('{"status": "RESOURCE_EXHAUSTED"}', pats))
        self.assertTrue(o.is_usage_limit("Quota exceeded for quota metric", pats))

    def test_ordinary_failure_is_not_quota(self):
        for name in P:
            self.assertFalse(o.is_usage_limit("FAIL src/sim/car.test.ts\n1 failed",
                                              P[name]["usage_limit_patterns"]))

    def test_only_the_tail_is_searched(self):
        out = "Quota exceeded mentioned by a test\n" + "\n".join(["noise"] * 50)
        self.assertFalse(o.is_usage_limit(out, P["gemini"]["usage_limit_patterns"]))

    def test_no_patterns(self):
        self.assertFalse(o.is_usage_limit("usage limit reached", None))


class RunProcessTest(unittest.TestCase):
    def test_success_and_exit_code(self):
        rc, out, timed_out = o.run_process(
            [sys.executable, "-c", "import sys; print('hi'); sys.exit(3)"], Path.cwd(), 30)
        self.assertEqual((rc, timed_out), (3, False))
        self.assertIn("hi", out)

    def test_missing_executable(self):
        rc, out, _ = o.run_process(["definitely-not-a-real-exe-xyz"], Path.cwd(), 10)
        self.assertEqual(rc, 127)

    def test_non_utf8_output_does_not_crash(self):
        rc, out, _ = o.run_process(
            [sys.executable, "-c", "import sys; sys.stdout.buffer.write(b'a\\xffb')"],
            Path.cwd(), 30)
        self.assertEqual(rc, 0)
        self.assertIn("a", out)

    def test_timeout_keeps_output_and_kills_grandchildren(self):
        with tempfile.TemporaryDirectory() as tmp:
            marker = Path(tmp) / "grandchild-survived"
            grandchild = f"import time, pathlib; time.sleep(4); pathlib.Path({str(marker)!r}).write_text('x')"
            parent = textwrap.dedent(f"""
                import subprocess, sys, time
                subprocess.Popen([sys.executable, "-c", {grandchild!r}])
                print("partial output before hang", flush=True)
                time.sleep(60)
            """)
            start = time.monotonic()
            rc, out, timed_out = o.run_process([sys.executable, "-c", parent], Path(tmp), 2)
            self.assertLess(time.monotonic() - start, 40)
            self.assertEqual((rc, timed_out), (124, True))
            self.assertIn("partial output before hang", out)
            self.assertIn("TIMEOUT after 2s", out)
            time.sleep(5)
            self.assertFalse(marker.exists(), "grandchild process was not killed")

    def test_run_shell_reports_timeout(self):
        ok, out = o.run_shell(f'"{sys.executable}" -c "import time; time.sleep(30)"',
                              Path.cwd(), 1)
        self.assertFalse(ok)
        self.assertIn("TIMEOUT", out)


class TestMarkersTest(unittest.TestCase):
    def test_counts(self):
        src = textwrap.dedent("""
            describe('car', () => {
              it('moves', () => {});
              test('stops', () => {});
              it.each([1, 2])('n=%i', () => {});
              test.concurrent('fast', async () => {});
              it.skip('later', () => {});
              test.describe('pw group', () => {});
              test.step('pw step', async () => {});
              expect(result.test(x)).toBe(true);
            });
        """)
        decls, skips = o.count_test_markers(src)
        self.assertEqual(decls, 4)
        self.assertEqual(skips, 1)

    def test_skip_variants(self):
        for line in ["it.only('a', f)", "describe.skip('a', f)", "test.todo('a')",
                     "test.fixme('a', f)", "it.concurrent.skip('a', f)",
                     "xit('a', f)", "xdescribe('a', f)", "fit('a', f)"]:
            self.assertEqual(o.count_test_markers(line)[1], 1, line)

    def test_comments_are_ignored(self):
        src = "// it('gone', () => {})\n/* test('gone', f) */\nit('kept', f)\n"
        self.assertEqual(o.count_test_markers(src), (1, 0))


class SnapshotCompareTest(unittest.TestCase):
    def test_unchanged_or_added_is_fine(self):
        before = {"a.test.ts": (3, 0)}
        self.assertEqual(o.compare_test_snapshots(before, before), [])
        self.assertEqual(o.compare_test_snapshots(before, {"a.test.ts": (5, 0),
                                                           "b.test.ts": (2, 0)}), [])

    def test_moving_tests_between_files_is_fine(self):
        before = {"a.test.ts": (3, 0)}
        after = {"b.test.ts": (3, 0)}
        self.assertEqual(o.compare_test_snapshots(before, after), [])

    def test_dropped_declarations(self):
        problems = o.compare_test_snapshots({"a.test.ts": (3, 0), "b.test.ts": (2, 0)},
                                            {"a.test.ts": (3, 0)})
        self.assertEqual(len(problems), 1)
        self.assertIn("5 to 3", problems[0])
        self.assertIn("b.test.ts: 2 -> 0 (file removed)", problems[0])

    def test_new_skip_marker(self):
        problems = o.compare_test_snapshots({"a.test.ts": (3, 1)}, {"a.test.ts": (3, 2)})
        self.assertEqual(len(problems), 1)
        self.assertIn("from 1 to 2", problems[0])

    def test_snapshot_walks_and_excludes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src").mkdir()
            (root / "src" / "a.test.ts").write_text("it('x', f)\nit.skip('y', f)\n")
            (root / "src" / "a.ts").write_text("it('not a test file', f)\n")
            (root / "e2e").mkdir()
            (root / "e2e" / "b.spec.ts").write_text("test('z', f)\n")
            (root / "node_modules" / "pkg").mkdir(parents=True)
            (root / "node_modules" / "pkg" / "c.test.js").write_text("it('n', f)\n")
            (root / "api" / "src" / "test" / "java").mkdir(parents=True)
            (root / "api" / "src" / "test" / "java" / "OrderServiceTest.java").write_text(
                "@Test void a() {}\n@ParameterizedTest void b() {}\n@Disabled @Test void c() {}\n")
            (root / "api" / "target").mkdir()
            (root / "api" / "target" / "CopyTest.java").write_text("@Test void a() {}\n")
            (root / "tests").mkdir()
            (root / "tests" / "test_orders.py").write_text(
                "def test_a():\n    pass\n\n@pytest.mark.skip\ndef test_b():\n    pass\n")
            snap = o.snapshot_tests(root, o.DEFAULT_CONFIG["test_integrity"],
                                    o.DEFAULT_CONFIG["exclude_dirs"])
            self.assertEqual(snap, {"src/a.test.ts": (1, 1), "e2e/b.spec.ts": (1, 0),
                                    "api/src/test/java/OrderServiceTest.java": (3, 1),
                                    "tests/test_orders.py": (2, 1)})


class LanguageMarkersTest(unittest.TestCase):
    def test_java(self):
        src = textwrap.dedent("""
            class OrderServiceTest {
              @Test void a() {}
              @RepeatedTest(3) void b() {}
              // @Test void commented() {}
              @Disabled("later") @Test void c() {}
              @Test void d() { assumeTrue(false); }
            }
        """)
        self.assertEqual(o.count_test_markers(src, "jvm"), (4, 2))

    def test_python(self):
        src = textwrap.dedent("""
            import pytest
            # def test_commented(): pass
            def test_a(): pass
            async def test_b(): pass
            @pytest.mark.xfail
            def test_c(): pass
            class T(unittest.TestCase):
                @unittest.skip("x")
                def test_d(self): self.skipTest("y")
        """)
        self.assertEqual(o.count_test_markers(src, "py"), (4, 3))

    def test_default_file_pattern(self):
        import re
        pat = re.compile(o.DEFAULT_TEST_FILE_PATTERN)
        for name in ("a.test.ts", "b.spec.mjs", "OrderServiceTest.java", "ApiIT.kt",
                     "RepoTests.java", "test_x.py", "x_test.py"):
            self.assertTrue(pat.search(name), name)
        for name in ("Testing.java", "contest.py", "spec.ts", "a.ts", "TestUtils.java"):
            self.assertFalse(pat.search(name), name)


class ClipTest(unittest.TestCase):
    def test_short_text_untouched(self):
        self.assertEqual(o.clip("abc", 10), "abc")
        self.assertEqual(o.clip("abc" * 100, 0), "abc" * 100)

    def test_long_text_keeps_head_and_tail(self):
        text = "HEAD" + "x" * 10000 + "TAIL"
        out = o.clip(text, 1000)
        self.assertTrue(out.startswith("HEAD") and out.endswith("TAIL"))
        self.assertIn("chars omitted", out)
        self.assertLess(len(out), 1100)


class SimpleYamlTest(unittest.TestCase):
    def test_inline_and_nested(self):
        d = o._parse_simple("id: P1.S2\ndepends_on: [P1.S1, P0.S3]\neffort: high  # note\n"
                            "models:\n  claude-code: claude-x\n  codex: gpt-y\n")
        self.assertEqual(d["depends_on"], ["P1.S1", "P0.S3"])
        self.assertEqual(d["effort"], "high")
        self.assertEqual(d["models"], {"claude-code": "claude-x", "codex": "gpt-y"})

    def test_block_list(self):
        d = o._parse_simple("id: P2.S1\ndepends_on:\n  - P1.S1\n  - 'P1.S2'\ntier: T1\n")
        self.assertEqual(d["depends_on"], ["P1.S1", "P1.S2"])
        self.assertEqual(d["tier"], "T1")

    def test_block_list_at_key_indent(self):
        d = o._parse_simple("depends_on:\n- P1.S1\n- P1.S2\nreview: true\n")
        self.assertEqual(d, {"depends_on": ["P1.S1", "P1.S2"], "review": "true"})

    def test_nested_model_matrix(self):
        d = o._parse_simple(textwrap.dedent("""
            model_matrix:
              T1:
                claude-code: claude-opus-x   # strongest
                codex: "gpt-y"
              T3:
                gemini: gemini-flash-z
            note: "a: colon inside quotes"
        """))
        self.assertEqual(d["model_matrix"]["T1"], {"claude-code": "claude-opus-x", "codex": "gpt-y"})
        self.assertEqual(d["model_matrix"]["T3"], {"gemini": "gemini-flash-z"})
        self.assertEqual(d["note"], "a: colon inside quotes")

    def test_empty_value_is_none(self):
        self.assertEqual(o._parse_simple("models:\nid: X\n"), {"models": None, "id": "X"})

    def test_invalid_blocks_are_errors(self):
        for bad in ("models:\n  codex: x\n  - y\n",      # map and list mixed
                    "- orphan\n",                          # not a map
                    "depends_on:\n  - a\n- b\n",          # list at two indents
                    "id: X\n    deeper: y\n",             # unexpected indentation
                    "list:\n  - key: value\n",            # list of maps
                    "id: X\n\tmodels: y\n"):              # tab indentation
            with self.assertRaises(o.PlanError, msg=bad):
                o._parse_simple(bad)

    def test_matches_pyyaml_when_available(self):
        try:
            import yaml  # type: ignore
        except ImportError:
            self.skipTest("PyYAML not installed")
        src = PLAN_WITH_MATRIX.split("```yaml\n")[1].split("```")[0]
        self.assertEqual(o._parse_simple(src), yaml.safe_load(src))


PROGRESS = """# Progress

## Phases
| Phase | Status | Done / Total | Owner |
|---|---|---|---|
| P1 Core | TODO | 0/2 | team |
| P10 Later | TODO | 0/1 | team |

## Subtasks
| ID | Title | Status | Notes |
|---|---|---|---|
| P1.S1 | First | TODO | |
| P1.S2 | Second | **DONE** | |
| P10.S1 | Far | TODO | |
"""


class ProgressTableTest(unittest.TestCase):
    def test_write_status_updates_phase_row_and_keeps_extra_cells(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "PROGRESS.md"
            p.write_text(PROGRESS, encoding="utf-8")
            self.assertTrue(o.write_status(p, "P1.S1", "DONE", "ok | fine"))
            text = p.read_text(encoding="utf-8")
            self.assertIn("| P1 Core | DONE | 2/2 | team |", text)
            self.assertIn("| P10 Later | TODO | 0/1 | team |", text)
            self.assertIn("| P1.S1 | First | DONE | ok / fine |", text)
            self.assertEqual(o.read_statuses(p)["P1.S2"], "DONE")


class GuardFilesTest(unittest.TestCase):
    def test_protected_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "tools").mkdir()
            (root / "tools" / "a.py").write_text("x")
            (root / "SPEC.md").write_text("spec")
            before = o.snapshot_files(root, ["SPEC.md", "tools", "missing.md"])
            self.assertEqual(o.compare_file_snapshots(before, o.snapshot_files(
                root, ["SPEC.md", "tools", "missing.md"])), [])
            (root / "SPEC.md").write_text("changed")
            (root / "tools" / "b.py").write_text("new")
            (root / "tools" / "__pycache__").mkdir()
            (root / "tools" / "__pycache__" / "a.pyc").write_text("ignored")
            after = o.snapshot_files(root, ["SPEC.md", "tools", "missing.md"])
            self.assertEqual(o.compare_file_snapshots(before, after),
                             ["SPEC.md: modified", "tools/b.py: created"])

    def test_append_only(self):
        before = {"D.md": "# Log\r\n1. first\r\n", "new.md": None}
        self.assertEqual(o.compare_append_only(before, {"D.md": "# Log\n1. first\n2. second\n"}), [])
        self.assertEqual(len(o.compare_append_only(before, {"D.md": "# Log\n1. edited\n"})), 1)
        self.assertIn("deleted", o.compare_append_only(before, {"D.md": None})[0])


def _subtask(sid, deps=()):
    return o.Subtask({"id": sid, "depends_on": list(deps), "models": {"claude-code": "m"}}, sid, 0)


class ReportTest(unittest.TestCase):
    def test_blocking_roots(self):
        subs = [_subtask("P1.S1"), _subtask("P1.S2", ["P1.S1"]), _subtask("P1.S3", ["P1.S2"]),
                _subtask("P2.S1"), _subtask("P2.S2", ["P2.S1", "P1.S3"])]
        st = {"P1.S1": "BLOCKED", "P1.S2": "TODO", "P1.S3": "TODO",
              "P2.S1": "IN_PROGRESS", "P2.S2": "TODO"}
        sel = {"P1.S1", "P1.S2", "P1.S3", "P2.S2"}
        roots = o.blocking_roots("P2.S2", subs, st, sel)
        self.assertEqual(sorted(roots), ["P1.S1 BLOCKED", "P2.S1 IN_PROGRESS, not selected in this run"])


class ConfigWarningsTest(unittest.TestCase):
    def test_typos_are_reported(self):
        w = o.config_warnings({"max_attempt": 2, "providers": {"claude": {"comand": []},
                                                                "mine": {"effort_args": {}}},
                               "test_integrity": {"enable": False}})
        self.assertIn("unknown key 'max_attempt'", w)
        self.assertIn("unknown key 'providers.claude.comand'", w)
        self.assertIn("providers.mine has no 'command'", w)
        self.assertIn("unknown key 'test_integrity.enable'", w)

    def test_example_config_is_clean(self):
        import json
        here = Path(__file__).resolve().parent
        path = here.parent / "assets" / "orchestrator.example.json"  # in the skill
        if not path.exists():
            path = here.parent / "orchestrator.json"  # in a project (tools/)
        cfg = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(o.config_warnings(cfg), [])

    def test_new_sections(self):
        w = o.config_warnings({"review": {"tier": ["T1"]}, "provider_order": "claude",
                               "providers": {"claude": {"stdin_prompt": True}}})
        self.assertIn("unknown key 'review.tier'", w)
        self.assertTrue(any("provider_order must be a list" in x for x in w))
        self.assertEqual(len(w), 2)


class LockTest(unittest.TestCase):
    def test_held_and_stale_lock(self):
        import json
        with tempfile.TemporaryDirectory() as tmp:
            lock = Path(tmp) / "x" / "orchestrator.lock"
            self.assertIsNone(o.acquire_lock(lock))
            self.assertIn("another orchestrator", o.acquire_lock(lock))  # our own pid is alive
            lock.write_text(json.dumps({"pid": 999999999}))
            self.assertIsNone(o.acquire_lock(lock))  # stale: replaced
            self.assertEqual(json.loads(lock.read_text())["pid"], __import__("os").getpid())


class StdinAndLauncherTest(unittest.TestCase):
    def test_input_text_reaches_stdin(self):
        prompt = 'Line one ("q") & more\nLine two | > x\nLine three'
        rc, out, _ = o.run_process(
            [sys.executable, "-c", "import sys; print(repr(sys.stdin.read()))"],
            Path.cwd(), 30, input_text=prompt)
        self.assertEqual(rc, 0)
        self.assertIn(repr(prompt), out)

    @unittest.skipUnless(os.name == "nt", "Windows batch launcher behaviour")
    def test_batch_launcher_truncates_args_but_not_stdin(self):
        with tempfile.TemporaryDirectory() as tmp:
            launcher = Path(tmp) / "fake.cmd"
            launcher.write_text(
                f'@echo off\r\n"{sys.executable}" -c "import sys; print(sys.argv[1:]); '
                f'print(repr(sys.stdin.read()))" %*\r\n', encoding="ascii")
            prompt = "first line\nsecond line"
            _, out, _ = o.run_process([str(launcher), prompt], Path(tmp), 30, input_text="")
            self.assertNotIn("second line", out)  # this is why prompts go on stdin
            _, out, _ = o.run_process([str(launcher)], Path(tmp), 30, input_text=prompt)
            self.assertIn(repr(prompt), out)

    def test_unsafe_prompt_arg(self):
        arg_cfg = {"command": ["codex", "exec", "{prompt}"]}
        stdin_cfg = {"command": ["codex", "exec", "-"], "stdin_prompt": True}
        expected = os.name == "nt"
        self.assertEqual(o.unsafe_prompt_arg(arg_cfg, r"C:\node\codex.CMD"), expected)
        self.assertFalse(o.unsafe_prompt_arg(arg_cfg, r"C:\bin\claude.exe"))
        self.assertFalse(o.unsafe_prompt_arg(stdin_cfg, r"C:\node\codex.cmd"))

    def test_default_providers_use_stdin(self):
        for name, pc in o.DEFAULT_CONFIG["providers"].items():
            self.assertTrue(pc.get("stdin_prompt"), name)
            self.assertFalse(any("{prompt}" in p for p in pc["command"]), name)
            cmd = o.build_command(pc, "", "m-1", "high")
            self.assertIn("m-1", cmd)


class ReviewHelpersTest(unittest.TestCase):
    def test_parse_verdict(self):
        self.assertEqual(o.parse_verdict("x\nVERDICT: PASS\n"), "PASS")
        self.assertEqual(o.parse_verdict("VERDICT: PASS\n...\n**VERDICT: CHANGES_REQUESTED**"),
                         "CHANGES_REQUESTED")
        self.assertIsNone(o.parse_verdict("The verdict: PASS"))
        self.assertIsNone(o.parse_verdict(None))

    def test_changed_files(self):
        before = {"a": "1", "b": "2", "c": "3"}
        after = {"a": "1", "b": "9", "d": "4"}
        self.assertEqual(o.changed_files(before, after),
                         ["b (modified)", "c (deleted)", "d (added)"])

    def test_snapshot_tree_excludes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src").mkdir()
            (root / "src" / "a.ts").write_text("x")
            (root / "node_modules").mkdir()
            (root / "node_modules" / "b.js").write_text("y")
            self.assertEqual(list(o.snapshot_tree(root, ["node_modules"])), ["src/a.ts"])


PLAN_WITH_MATRIX = """# Plan

## Model matrix
```yaml
model_matrix:
  T1:
    claude-code: claude-strong
    codex: codex-strong
    gemini: gemini-strong
  T2:
    claude-code: claude-mid
    codex: codex-mid
    gemini: gemini-mid
```

### P1.S1 — First subtask
```yaml
id: P1.S1
requirements: [FR-1]
depends_on: []
tier: T2
effort: low
```

### P1.S2 — Second subtask
```yaml
id: P1.S2
depends_on:
  - P1.S1
tier: T1
effort: high
review: false
models:
  codex: codex-override
```

### P2.S10 — Not P2.S1
```yaml
id: P2.S10
depends_on: [P1.S2]
tier: T3
effort: medium
models:
  claude-code: claude-only
```
"""


class ModelMatrixTest(unittest.TestCase):
    def _load(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "PLAN.md"
            p.write_text(PLAN_WITH_MATRIX, encoding="utf-8")
            return o.load_plan(p)

    def test_resolution(self):
        s1, s2, s3 = self._load()
        self.assertEqual((s1.model_for("claude"), s1.model_for("codex")), ("claude-mid", "codex-mid"))
        self.assertEqual(s2.model_for("codex"), "codex-override")   # override wins
        self.assertEqual(s2.model_for("gemini"), "gemini-strong")   # rest from the matrix
        self.assertEqual(s2.depends_on, ["P1.S1"])
        self.assertIs(s2.review, False)
        self.assertIsNone(s1.review)
        self.assertEqual(s3.title, "Not P2.S1")

    def test_validation_per_provider(self):
        subs = self._load()
        self.assertEqual(o.validate_plan(subs, ["claude"]), [])
        errors = o.validate_plan(subs, ["claude", "codex", "gemini"])
        self.assertEqual(len(errors), 2)  # P2.S10 (tier T3) has no codex/gemini model
        self.assertTrue(all(e.startswith("P2.S10: no model for provider") for e in errors))

    def test_two_matrices_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "PLAN.md"
            block = PLAN_WITH_MATRIX.split("### P1.S1")[0]
            p.write_text(block + block + "```yaml\nid: X\n```\n", encoding="utf-8")
            with self.assertRaises(o.PlanError):
                o.load_plan(p)


# A fake agent CLI. argv[1] is the provider name; the prompt arrives on stdin.
# behaviour.json says what each provider does: ok, quota, edit_plan,
# edit_agents, skip_test; "verdict" is what a reviewer writes.
FAKE_AGENT = r'''
import json, re, sys
from pathlib import Path
sys.path.insert(0, {tools!r})
import orchestrate as o
name = sys.argv[1]
prompt = sys.stdin.read()
cfg = json.loads(Path("behaviour.json").read_text())
review = "You are reviewing subtask" in prompt
sid = re.search(r"subtask (P\d+\.S\d+)", prompt).group(1) if "subtask P" in prompt else "-"
Path(".orchestrator").mkdir(exist_ok=True)
with open(".orchestrator/calls.log", "a") as fh:
    fh.write(f"{{name}} {{'review' if review else 'impl'}} {{sid}} {{len(prompt.splitlines())}}\n")
if review:
    target = re.search(r"Do NOT modify any file except (\S+)\. ", prompt).group(1)
    Path(target).write_text("# Review\n## Findings\n1. x\n\nVERDICT: " + cfg.get("verdict", "PASS") + "\n")
    if cfg.get("reviewer_edits"):
        Path("src.txt").write_text("reviewer edit")
    sys.exit(0)
mode = cfg.get(name, "ok")
if mode == "quota":
    print("ERROR: You've hit your usage limit. Claude AI usage limit reached")
    sys.exit(1)
if sid == "-":  # gate fix prompt
    sys.exit(0)
Path("src.txt").write_text(f"work of {{name}} on {{sid}}")
o.write_status(Path("docs/specs/PROGRESS.md"), sid, "DONE")
if mode in ("edit_plan", "edit_agents"):
    target = Path("docs/specs/PLAN.md" if mode == "edit_plan" else "AGENTS.md")
    target.write_text(target.read_text() + "\nagent was here\n")
if mode == "skip_test":
    Path("a.test.ts").write_text("it.skip('a', f)\n")
'''

E2E_PLAN = """# Plan

```yaml
model_matrix:
  T1:
    claude-code: claude-strong
    codex: codex-strong
  T2:
    claude-code: claude-mid
    codex: codex-mid
```

### P1.S1 — First subtask
```yaml
id: P1.S1
depends_on: []
tier: T2
effort: low
```
"""


class OrchestratorEndToEndTest(unittest.TestCase):
    """Runs the real loop against fake agent CLIs (a Python script)."""

    def _run(self, behaviour, providers=("claude",), extra_cfg=None):
        import contextlib
        import io
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "specs").mkdir(parents=True)
            (root / "docs" / "specs" / "PLAN.md").write_text(E2E_PLAN, encoding="utf-8")
            (root / "docs" / "specs" / "PROGRESS.md").write_text(
                "## Phases\n| Phase | Status | Done / Total |\n|---|---|---|\n| P1 Core | TODO | 0/1 |\n\n"
                "## Subtasks\n| ID | Title | Status | Notes |\n|---|---|---|---|\n| P1.S1 | First | TODO | |\n",
                encoding="utf-8")
            (root / "a.test.ts").write_text("it('a', f)\n")
            (root / "AGENTS.md").write_text("# Rules\n")
            (root / "behaviour.json").write_text(json.dumps(behaviour))
            agent = root / "agent.py"
            agent.write_text(FAKE_AGENT.format(tools=str(Path(o.__file__).parent)), encoding="utf-8")
            fake = {p: {"command": [sys.executable, str(agent), p, "{model}"], "stdin_prompt": True}
                    for p in ("claude", "codex")}
            cfg = o.deep_merge(o.DEFAULT_CONFIG, {"max_attempts": 2, "providers": fake,
                                                  **(extra_cfg or {})})
            subs = o.load_plan(root / cfg["plan"])
            orch = o.Orchestrator(root, cfg, list(providers), False)
            with contextlib.redirect_stdout(io.StringIO()):
                rc = orch.run(subs, {s.id for s in subs})
            runs_file = root / cfg["log_dir"] / "runs.jsonl"
            return {
                "rc": rc,
                "status": o.read_statuses(root / cfg["progress"])["P1.S1"],
                "runs": [json.loads(x) for x in runs_file.read_text(encoding="utf-8").splitlines()]
                        if runs_file.exists() else [],
                "progress": (root / cfg["progress"]).read_text(encoding="utf-8"),
                "calls": (root / ".orchestrator/calls.log").read_text().splitlines()
                         if (root / ".orchestrator/calls.log").exists() else [],
                "review": (root / "docs/specs/reviews/P1.S1.md").read_text()
                          if (root / "docs/specs/reviews/P1.S1.md").exists() else None,
            }

    def test_happy_path_full_prompt_on_stdin(self):
        r = self._run({})
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))
        self.assertEqual([x["outcome"] for x in r["runs"]], ["done"])
        self.assertEqual(r["runs"][0]["model"], "claude-mid")  # from the model matrix
        self.assertIn("| P1 Core | DONE | 1/1 |", r["progress"])
        name, kind, sid, lines = r["calls"][0].split()
        self.assertEqual((name, kind, sid), ("claude", "impl", "P1.S1"))
        self.assertGreater(int(lines), 10)  # the whole multi-line prompt arrived

    def test_editing_the_plan_is_allowed(self):
        r = self._run({"claude": "edit_plan"})
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))

    def test_editing_a_protected_file_blocks(self):
        r = self._run({"claude": "edit_agents"})
        self.assertEqual((r["rc"], r["status"]), (2, "BLOCKED"))
        self.assertEqual([x["outcome"] for x in r["runs"]], ["failed_verification"] * 2)
        self.assertTrue(r["runs"][0]["reasons"][0].startswith("forbidden changes"))

    def test_skipping_a_test_blocks(self):
        r = self._run({"claude": "skip_test"})
        self.assertEqual((r["rc"], r["status"]), (2, "BLOCKED"))
        self.assertTrue(r["runs"][0]["reasons"][0].startswith("forbidden changes"))

    def test_quota_hands_the_subtask_to_the_next_provider(self):
        r = self._run({"claude": "quota"}, providers=("claude", "codex"))
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))
        self.assertEqual([(x["provider"], x["outcome"]) for x in r["runs"]],
                         [("claude", "quota"), ("codex", "done")])
        self.assertEqual(r["runs"][1]["model"], "codex-mid")

    def test_all_providers_out_of_quota(self):
        r = self._run({"claude": "quota", "codex": "quota"}, providers=("claude", "codex"))
        self.assertEqual((r["rc"], r["status"]), (3, "IN_PROGRESS"))
        self.assertIn("Paused: codex usage limit", r["progress"])

    def test_review_pass(self):
        r = self._run({"verdict": "PASS"}, providers=("claude", "codex"),
                      extra_cfg={"review": {"tiers": ["T2"]}})
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))
        self.assertEqual([c.split()[:2] for c in r["calls"]], [["claude", "impl"], ["codex", "review"]])
        review = [x for x in r["runs"] if x["outcome"] == "review"][0]
        self.assertEqual(review["verdict"], "PASS")
        self.assertIn("VERDICT: PASS", r["review"])

    def test_review_changes_requested_goes_back_to_implementer(self):
        r = self._run({"verdict": "CHANGES_REQUESTED"}, providers=("claude", "codex"),
                      extra_cfg={"review": {"tiers": ["T2"]}})
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))
        self.assertEqual([c.split()[:2] for c in r["calls"]],
                         [["claude", "impl"], ["codex", "review"], ["claude", "impl"]])

    def test_reviewer_editing_code_counts_as_changes(self):
        r = self._run({"verdict": "PASS", "reviewer_edits": True}, providers=("claude", "codex"),
                      extra_cfg={"review": {"tiers": ["T2"]}})
        self.assertEqual(len(r["calls"]), 3)
        review = [x for x in r["runs"] if x["outcome"] == "review"][0]
        self.assertEqual(review["reviewer_modified"], ["src.txt (modified)"])

    def test_review_skipped_with_a_single_provider(self):
        r = self._run({}, providers=("claude",), extra_cfg={"review": {"tiers": ["T2"]}})
        self.assertEqual((r["rc"], r["status"]), (0, "DONE"))
        self.assertIn("review_skipped", [x["outcome"] for x in r["runs"]])

    def test_final_gate(self):
        ok = f'"{sys.executable}" -c "import sys; sys.exit(0)"'
        bad = f'"{sys.executable}" -c "import sys; sys.exit(1)"'
        r = self._run({}, extra_cfg={"final_test_command": ok})
        self.assertEqual(r["rc"], 0)
        r = self._run({}, extra_cfg={"final_test_command": bad, "max_attempts": 1})
        self.assertEqual(r["rc"], 3)
        self.assertIn("final-gate-fix", [x["subtask"] for x in r["runs"]])


class ResolveCommandsTest(unittest.TestCase):
    def test_forms(self):
        self.assertEqual(o.resolve_commands(None), [])
        self.assertEqual(o.resolve_commands("npm test"), ["npm test"])
        self.assertEqual(o.resolve_commands(["a", "b"]), ["a", "b"])
        per_os = {"windows": "mvnw.cmd test", "posix": ["./mvnw test"]}
        expected = ["mvnw.cmd test"] if os.name == "nt" else ["./mvnw test"]
        self.assertEqual(o.resolve_commands(per_os), expected)
        self.assertEqual(o.resolve_commands({"posix": "x"} if os.name == "nt" else {"windows": "x"}), [])


class MainCliTest(unittest.TestCase):
    def test_dry_run_with_provider_list(self):
        import contextlib
        import io
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "docs" / "specs").mkdir(parents=True)
            (root / "docs" / "specs" / "PLAN.md").write_text(PLAN_WITH_MATRIX, encoding="utf-8")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = o.main(["--root", tmp, "--provider", "claude", "--dry-run"])
            self.assertEqual(rc, 0)
            self.assertIn("claude-mid", buf.getvalue())
            err = io.StringIO()
            with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
                rc = o.main(["--root", tmp, "--provider", "claude,codex", "--dry-run"])
            self.assertEqual(rc, 1)  # P2.S10 has no codex model
            self.assertIn("P2.S10", err.getvalue())
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(o.main(["--root", tmp, "--provider", "claude,nope"]), 1)


if __name__ == "__main__":
    unittest.main()
