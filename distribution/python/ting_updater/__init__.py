"""Ting Cloud game updater for Windows and Linux desktop launchers."""

from __future__ import annotations

import json
import os
import subprocess
import threading
from typing import Callable, TypedDict

__all__ = ["TingUpdater", "UpdaterError", "UpdaterEvent"]


class News(TypedDict):
    news: str
    notice: str


class UpdaterEvent(TypedDict, total=False):
    type: str
    action: str
    projectId: str
    releaseId: str
    updateAvailable: bool
    bytesDone: int
    bytesTotal: int
    bytesPerSecond: int
    etaSeconds: int
    path: str
    downloadedFiles: int
    reusedFiles: int
    pid: int
    news: News
    code: str
    message: str


class UpdaterError(RuntimeError):
    """An updater error with a stable code and a localized message."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


PathLike = str | os.PathLike[str]
Progress = Callable[[UpdaterEvent], None]


class TingUpdater:
    """Run one operation at a time. Use a worker thread for GUI applications."""

    def __init__(self, engine: PathLike, config: PathLike, install_directory: PathLike,
                 locale: str = "en") -> None:
        paths = [os.fspath(p) for p in (engine, config, install_directory)]
        if not all(os.path.isabs(p) and "\0" not in p and
                   (os.name != "nt" or os.path.splitdrive(p)[0]) for p in paths):
            raise ValueError("Absolute paths are required.")
        if os.name == "nt" and not paths[0].lower().endswith(".exe"):
            raise ValueError("Use a trusted updater .exe.")
        self._engine = paths[0]
        self._args = ["--config", paths[1], "--dir", paths[2], "--locale", locale]
        self._lock = threading.Lock()
        self._active: subprocess.Popen[bytes] | None = None

    def check(self) -> UpdaterEvent:
        return self._run("check")

    def install_or_update(self, on_progress: Progress | None = None) -> UpdaterEvent:
        return self._run("update", on_progress)

    def repair(self, on_progress: Progress | None = None) -> UpdaterEvent:
        return self._run("repair", on_progress)

    def launch(self) -> UpdaterEvent:
        return self._run("launch")

    def news(self) -> UpdaterEvent:
        return self._run("news")

    def pause(self) -> bool:
        return self._send(b"pause\n")

    def resume(self) -> bool:
        return self._send(b"resume\n")

    def cancel(self) -> bool:
        return self._send(b"cancel\n")

    def _send(self, command: bytes) -> bool:
        with self._lock:
            child = self._active
            if child is None or child.stdin is None or child.poll() is not None:
                return False
            try:
                child.stdin.write(command)
                child.stdin.flush()
                return True
            except OSError:
                return False

    def _run(self, action: str, on_progress: Progress | None = None) -> UpdaterEvent:
        with self._lock:
            if self._active is not None:
                raise RuntimeError("An updater operation is in progress.")
            child = subprocess.Popen(
                [self._engine, action, *self._args],
                shell=False, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            self._active = child
        with child:
            try:
                assert child.stdout is not None
                terminal: UpdaterEvent | None = None
                for line in child.stdout:
                    event: UpdaterEvent = json.loads(line.decode("utf-8"))
                    if (terminal is not None or not isinstance(event, dict)
                            or event.get("action") != action
                            or event.get("type") not in ("progress", "result", "error")):
                        raise ValueError("Unexpected updater message.")
                    if event["type"] == "progress":
                        if on_progress is not None:
                            on_progress(event)
                    else:
                        terminal = event
                status = child.wait()
                if terminal and terminal["type"] == "error":
                    raise UpdaterError(terminal.get("code", "unknown"),
                                       terminal.get("message", "Update failed"))
                if status != 0 or not terminal:
                    raise ValueError("Updater exited without a successful result.")
                return terminal
            finally:
                with self._lock:
                    if child.poll() is None:
                        child.kill()
                        child.wait()
                    self._active = None
