import os
import sys
import unittest
import uuid

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from worker import config, loop
from worker.db import DBError


class FakeSupabase:
    """In-memory PostgREST stand-in: eq/lt/gte filters, or(), limit."""

    def __init__(self):
        self.tables = {}
        self.storage = {}
        self.seq = 0

    def _match(self, row, params):
        for key, cond in (params or {}).items():
            if key in ("order", "limit", "select"):
                continue
            if key == "or":
                options = cond.strip("()").split(",")
                if not any(self._match(row, {o.split(".")[0]:
                                             ".".join(o.split(".")[1:])})
                           for o in options):
                    return False
                continue
            op, _, value = cond.partition(".")
            actual = row.get(key)
            if op == "eq" and str(actual) != value:
                return False
            if op == "lt" and not (actual and str(actual) < value):
                return False
            if op == "gte" and not (actual and str(actual) >= value):
                return False
        return True

    def select(self, table, params=None):
        rows = [dict(r) for r in self.tables.get(table, [])
                if self._match(r, params)]
        if params and params.get("limit"):
            rows = rows[:int(params["limit"])]
        return rows

    def insert(self, table, row):
        self.seq += 1
        row = {"id": str(uuid.uuid4()),
               "created_at": "2026-12-14T00:00:%02d+00:00" % self.seq, **row}
        self.tables.setdefault(table, []).append(row)
        return dict(row)

    def update(self, table, params, patch):
        out = []
        for row in self.tables.get(table, []):
            if self._match(row, params):
                row.update(patch)
                out.append(dict(row))
        return out

    def delete(self, table, params):
        rows = self.tables.get(table, [])
        gone = [r for r in rows if self._match(r, params)]
        self.tables[table] = [r for r in rows if r not in gone]
        return gone

    def rpc(self, name, args):
        raise DBError("no rpc", status=404)

    def storage_upload(self, bucket, path, text):
        self.storage[(bucket, path)] = text
        return "%s/%s" % (bucket, path)

    def storage_download(self, bucket, path):
        return self.storage[(bucket, path)]


class TestTickFlow(unittest.TestCase):
    def test_run_then_iteration_then_replay(self):
        db = FakeSupabase()
        cfg = config.from_env({"LLM_STUB": "1"})
        cfg.attempt_step_cap = 2
        playbook = db.insert("playbooks", {
            "version": 1, "full_text": "- read the task\n",
            "content_hash": "x", "parent_id": None})
        for split, name in (("train", "add"), ("train", "mystery"),
                            ("val", "add")):
            db.insert("tasks", {
                "task_set_id": "set1", "split": split, "title": name,
                "prompt": "def %s(a, b):\n    pass" % name,
                "entry_point": name, "canary": "CANARY-" + name,
                "test_code": "def check(candidate):\n"
                             "    assert candidate(2, 3) == 5\n"})
        run = db.insert("runs", {
            "playbook_id": playbook["id"], "task_set_id": "set1",
            "split": "train", "status": "queued", "tokens_used": 0})

        first = loop.tick(db, cfg)
        self.assertEqual(first["kind"], "run")
        self.assertEqual(first["status"], "done")
        self.assertEqual((first["passes"], first["graded"]), (1, 2))

        db.insert("iterations", {"based_on_run_id": run["id"],
                                 "status": "queued", "tokens_used": 0})
        second = loop.tick(db, cfg)
        self.assertEqual(second["kind"], "iteration")
        self.assertEqual(second["status"], "done")
        self.assertTrue(second["leak_check_passed"])
        self.assertEqual(len(second["enqueued_runs"]), 2)
        revision = db.tables["revisions"][0]
        self.assertEqual(revision["status"], "pending")
        self.assertIn("empty input", db.tables["playbooks"][1]["full_text"])

        third = loop.tick(db, cfg)
        fourth = loop.tick(db, cfg)
        self.assertEqual(third["split"], "train")
        self.assertEqual(fourth["split"], "val")
        self.assertEqual(loop.tick(db, cfg)["status"], "idle")
        # No baseline runs yet, so no promotion decision was faked.
        self.assertEqual(db.tables["revisions"][0]["status"], "pending")


if __name__ == "__main__":
    unittest.main()
