import os
from pathlib import Path
import sys
import tempfile
import unittest

from ting_updater import TingUpdater, UpdaterError


# The Python interpreter runs the action as a script, including on Windows.
SCRIPT = """
import json
import sys
from pathlib import Path

action, _, config, _, game, _, locale = sys.argv
assert sys.argv[1:] == ['--config', config, '--dir', str(Path.cwd() / 'game & files'), '--locale', 'fr']
mode = Path(config).name

def emit(kind, **data):
    print(json.dumps(dict(type=kind, action=action, **data)), flush=True)

if mode == 'empty':
    sys.exit(0)
if mode in ('control', 'cancel'):
    emit('progress', bytesDone=7)
    if mode == 'cancel':
        assert input() == 'cancel'
        emit('error', code='cancelled', message='Annulé')
        sys.exit(1)
    assert input() == 'pause' and input() == 'resume'
if mode == 'wrong':
    action = 'bad'
emit('result', releaseId='ok')
if mode == 'duplicate':
    emit('result')
if mode == 'fail':
    sys.exit(1)
"""


class UpdaterTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(temp.name)
        self.root = Path.cwd()
        for action in ("check", "update", "repair", "launch", "news"):
            Path(action).write_text(SCRIPT, encoding="utf-8")

    def create(self, mode="ok"):
        return TingUpdater(sys.executable, self.root / mode, self.root / "game & files", "fr")

    def test_actions(self):
        with self.assertRaises(ValueError):
            TingUpdater("relative", self.root, self.root)
        for action in ("check", "repair", "launch", "news"):
            self.assertEqual(getattr(self.create(), action)()["action"], action)

    def test_controls(self):
        updater = self.create("control")

        def control(event):
            self.assertEqual(event["bytesDone"], 7)
            with self.assertRaises(RuntimeError):
                updater.check()
            self.assertTrue(updater.pause() and updater.resume())

        self.assertEqual(updater.install_or_update(control)["releaseId"], "ok")
        self.assertFalse(updater.cancel())

    def test_cancel_and_callback_errors(self):
        updater = self.create("cancel")
        with self.assertRaises(UpdaterError) as ctx:
            updater.repair(lambda event: updater.cancel())
        self.assertEqual(ctx.exception.code, "cancelled")
        self.assertEqual(str(ctx.exception), "Annulé")
        with self.assertRaises(ZeroDivisionError):
            updater.repair(lambda event: 1 / 0)
        self.assertFalse(updater.cancel())

    def test_reject_invalid_results(self):
        for mode in ("empty", "wrong", "duplicate", "fail"):
            with self.assertRaises(ValueError):
                self.create(mode).check()
