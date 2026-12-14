import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from worker import config, grader, leak, llm, loop, sandbox, stats


class TestStats(unittest.TestCase):
    def test_wilson_known_values(self):
        low, high = stats.wilson(5, 10)
        self.assertAlmostEqual(low, 0.2366, places=3)
        self.assertAlmostEqual(high, 0.7634, places=3)
        self.assertEqual(stats.wilson(0, 10)[0], 0.0)
        self.assertAlmostEqual(stats.wilson(0, 10)[1], 0.2775, places=3)
        self.assertEqual(stats.wilson(10, 10)[1], 1.0)
        self.assertEqual(stats.wilson(0, 0), (0.0, 0.0))

    def test_promotion_kept(self):
        d = stats.promotion([0.40, 0.44, 0.42], 0.56, 25,
                            [100, 110, 105], 108, [50000, 52000, 51000], 51500)
        self.assertTrue(d["kept"], d)

    def test_promotion_dropped_gain_inside_noise(self):
        d = stats.promotion([0.40, 0.48, 0.44], 0.50, 25,
                            [100, 100, 100], 100, [1000, 1000, 1000], 1000)
        self.assertFalse(d["kept"])
        self.assertIn("does not beat", d["drop_reason"])

    def test_promotion_one_task_floor(self):
        # Zero spread promotes nothing on its own: exactly one task of
        # gain does not beat the floor, two tasks does.
        base = ([0.40, 0.40, 0.40], 25, [100, 100, 100], 100,
                [1000, 1000, 1000], 1000)
        one = stats.promotion(base[0], 0.44, *base[1:])
        two = stats.promotion(base[0], 0.48, *base[1:])
        self.assertFalse(one["kept"])
        self.assertTrue(two["kept"], two)

    def test_promotion_time_and_cost_bands(self):
        slow = stats.promotion([0.4, 0.4, 0.4], 0.56, 25,
                               [100, 100, 100], 115,
                               [1000, 1000, 1000], 1000)
        self.assertFalse(slow["kept"])
        self.assertIn("time", slow["drop_reason"])
        # Wider measured spread widens the band past 10%.
        noisy = stats.promotion([0.4, 0.4, 0.4], 0.56, 25,
                                [100, 140, 120], 150,
                                [1000, 1000, 1000], 1000)
        self.assertTrue(noisy["kept"], noisy)
        pricey = stats.promotion([0.4, 0.4, 0.4], 0.56, 25,
                                 [100, 100, 100], 100,
                                 [1000, 1000, 1000], 1200)
        self.assertFalse(pricey["kept"])
        self.assertIn("cost", pricey["drop_reason"])

    def test_paired_gain(self):
        gain = stats.paired_gain([[True, False], [False, False]],
                                 [True, True])
        self.assertAlmostEqual(gain, 0.75)


class TestLeak(unittest.TestCase):
    def test_hit_and_miss(self):
        canary = "CANARY-xyz-123"
        hit = leak.leak_check({"playbook": "- rule " + canary}, [canary])
        self.assertFalse(hit["passed"])
        self.assertEqual(hit["hits"], ["playbook"])
        self.assertNotIn(canary, str(hit))  # report never spreads it
        miss = leak.leak_check({"playbook": "- check edge cases"}, [canary])
        self.assertTrue(miss["passed"])
        self.assertEqual(miss["checked"], 1)


class TestCaps(unittest.TestCase):
    def test_check_caps(self):
        caps = {"attempt": 8000, "run": 60000, "day": 200000}
        self.assertIsNone(loop.check_caps(
            {"attempt": 100, "run": 1000, "day": 5000}, caps, 2000))
        self.assertEqual(loop.check_caps(
            {"attempt": 7000, "run": 1000, "day": 5000}, caps, 2000), "attempt")
        self.assertEqual(loop.check_caps(
            {"attempt": 0, "run": 59000, "day": 5000}, caps, 2000), "run")
        self.assertEqual(loop.check_caps(
            {"attempt": 0, "run": 0, "day": 199000}, caps, 2000), "day")


class TestConfig(unittest.TestCase):
    def test_defaults_and_role_overrides(self):
        cfg = config.from_env({})
        self.assertEqual(cfg.solver.model, "openai/gpt-oss-120b")
        self.assertEqual(cfg.reflector.base_url,
                         "https://api.groq.com/openai/v1")
        self.assertTrue(cfg.use_stub("solver"))  # no key, stub answers
        self.assertEqual(cfg.sandbox_backend(), "local")
        cfg = config.from_env({"GROQ_API_KEY": "k",
                               "REFLECTOR_MODEL": "other-model",
                               "E2B_API_KEY": "e"})
        self.assertFalse(cfg.use_stub("solver"))
        self.assertEqual(cfg.reflector.model, "other-model")
        self.assertEqual(cfg.solver.model, "openai/gpt-oss-120b")
        self.assertEqual(cfg.sandbox_backend(), "e2b")


class TestSandboxAndStub(unittest.TestCase):
    def setUp(self):
        self.cfg = config.from_env({"LLM_STUB": "1"})

    def test_stub_end_to_end_pass(self):
        task = {"prompt": "Write add.\n\ndef add(a, b):\n    pass",
                "entry_point": "add"}
        tests = "def check(candidate):\n    assert candidate(2, 3) == 5\n"
        used = {"attempt": 0, "run": 0, "day": 0}
        caps = {"attempt": 8000, "run": 60000, "day": 200000}
        result = loop.solve_task(self.cfg, "- be careful", task, tests,
                                 used, caps)
        self.assertEqual(result["status"], "pass", result)
        self.assertEqual(result["steps"], 1)
        self.assertGreater(result["tokens_used"], 0)

    def test_stub_end_to_end_fail_step_limit(self):
        self.cfg.attempt_step_cap = 3
        task = {"prompt": "def mystery(x):\n    pass",
                "entry_point": "mystery"}
        tests = "def check(candidate):\n    assert candidate(1) == 42\n"
        used = {"attempt": 0, "run": 0, "day": 0}
        caps = {"attempt": 8000, "run": 60000, "day": 200000}
        result = loop.solve_task(self.cfg, "", task, tests, used, caps)
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["grade_reason"], "step limit (10 steps)")
        self.assertEqual(result["first_wrong_step"], 1)
        # Test source never reaches the transcript excerpt.
        self.assertNotIn("candidate(1) == 42", result["failure_excerpt"] or "")

    def test_pytest_style_and_timeout(self):
        ok = sandbox.execute_local(
            "def add(a, b):\n    return a + b\n",
            "def test_add():\n    assert add(1, 2) == 3\n"
            "def test_bad():\n    assert add(1, 2) == 4\n")
        self.assertFalse(ok["passed"])
        self.assertEqual(ok["failing_tests"], ["test_bad"])
        slow = sandbox.execute_local(
            "import time\ndef f():\n    time.sleep(5)\n",
            "def check(candidate):\n    candidate()\n",
            timeout_s=1, entry_point="f")
        self.assertTrue(slow["timed_out"])

    def test_e2b_stub_raises_typed(self):
        cfg = config.from_env({"E2B_API_KEY": "e"})
        with self.assertRaises(sandbox.E2BNotReady):
            sandbox.execute(cfg, "x = 1\n", "def check(c):\n    pass\n")

    def test_stub_roles_deterministic(self):
        stub = llm.StubLLM()
        a = stub.complete("curator", [{"role": "user", "content": "x"}])
        b = stub.complete("curator", [{"role": "user", "content": "x"}])
        self.assertEqual(a.text, b.text)
        self.assertTrue(a.text.startswith("+ "))


class TestGraderLabels(unittest.TestCase):
    def test_terminal_labels(self):
        self.assertEqual(
            grader.grade({"timed_out": True})["grade_reason"],
            "timeout (5-minute cap)")
        self.assertEqual(
            grader.grade({"passed": False}, tokens_used=8000)["grade_reason"],
            "token limit (8,000 tokens)")
        self.assertEqual(
            grader.grade({"passed": False}, steps=10)["grade_reason"],
            "step limit (10 steps)")
        passed = grader.grade({"passed": True}, steps=10, tokens_used=10)
        self.assertEqual(passed["status"], "pass")


class TestDelta(unittest.TestCase):
    def test_apply_delta(self):
        playbook = "- read the task twice\n- check edge cases\n"
        delta = "+ write the signature first\n- read the task twice\n" \
                "+ check edge cases\nnoise line"
        self.assertEqual(
            loop.apply_delta(playbook, delta),
            "- check edge cases\n- write the signature first\n")

    def test_parse_lessons_and_extract_code(self):
        lessons = loop.parse_lessons(
            '[{"failure_cluster": "edges", "lesson_text": "check zero"}]')
        self.assertEqual(lessons[0]["lesson_text"], "check zero")
        self.assertEqual(loop.extract_code("```python\nx = 1\n```"), "x = 1\n")


class FakeDB:
    def select(self, table, params=None):
        if table == "attempts":
            return [{"task_id": "t1", "status": "fail",
                     "failing_tests": ["check"],
                     "failure_excerpt": "AssertionError",
                     "transcript_ref": None}]
        return [{"id": "t1", "title": "Add", "prompt": "def add(a, b):",
                 "test_code": "SECRET TEST BODY"}]


class TestAllowList(unittest.TestCase):
    def test_reflector_input_has_no_test_body(self):
        failures = loop._allow_listed_failures(
            FakeDB(), {"id": "r1", "task_set_id": "s1", "split": "train"})
        self.assertEqual(set(failures[0]),
                         {"task_title", "task_text", "transcript",
                          "failing_tests", "error_output"})
        self.assertNotIn("SECRET TEST BODY", str(failures))


if __name__ == "__main__":
    unittest.main()
