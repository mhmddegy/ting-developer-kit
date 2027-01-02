# ting-updater for Python 3.10+

Download [ting_updater-1.0.0-py3-none-any.whl](https://github.com/mhmddegy/ting-developer-kit/releases/download/distribution-v1.0.0/ting_updater-1.0.0-py3-none-any.whl) and the [Ting updater 1.0.0 executable](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for Windows or Linux. Verify both downloads against the release checksums. Activate your launcher's virtual environment and run this command in the folder containing the wheel.

```sh
python -m pip install ./ting_updater-1.0.0-py3-none-any.whl
```

Bundle the verified executable with your launcher. Supply absolute paths to the trusted executable, player-facing Ting.Config.json and a dedicated writable game directory. Keep both the binary and config outside the game directory. Never ship a publisher credential.

```python
from ting_updater import TingUpdater, UpdaterError

updater = TingUpdater(engine_path, config_path, game_dir, "en")
try:
    if updater.check()["updateAvailable"]:
        updater.install_or_update(lambda e: print(e["bytesDone"], e["bytesTotal"]))
    updater.launch()
except UpdaterError as exc:
    print(exc.code, str(exc))
```

Run one operation at a time on a worker thread. Progress callbacks run on the calling thread. Use `pause()`, `resume()` and `cancel()` from the UI thread to control transfers. They return whether a command was sent. `repair()` verifies and restores the installation. `news()` retrieves news and notices, which should be rendered as untrusted text. Updates follow the current stable release, including publisher rollbacks. Player APIs cannot publish or roll back releases.

From [this folder](https://github.com/mhmddegy/ting-developer-kit/tree/main/distribution/python), run `python example.py <updater> <config> <game-dir> [check|update|repair|launch|news] [locale]`. Use `python -m unittest` for protocol tests or `python -m build` to create a wheel and source archive.
