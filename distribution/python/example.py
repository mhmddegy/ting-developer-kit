"""Run an updater operation without embedding publisher credentials."""
import argparse
import json
import sys

from ting_updater import TingUpdater, UpdaterError


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("engine")
    parser.add_argument("config")
    parser.add_argument("directory")
    parser.add_argument("action", nargs="?", default="check",
                        choices=["check", "update", "repair", "launch", "news"])
    parser.add_argument("locale", nargs="?", default="en")
    args = parser.parse_args()
    updater = TingUpdater(args.engine, args.config, args.directory, args.locale)

    def progress(event):
        print(event["bytesDone"], "/", event["bytesTotal"], "bytes", file=sys.stderr)

    operations = {
        "check": updater.check,
        "update": lambda: updater.install_or_update(progress),
        "repair": lambda: updater.repair(progress),
        "launch": updater.launch,
        "news": updater.news,
    }
    try:
        print(json.dumps(operations[args.action]()))
        return 0
    except UpdaterError as exc:
        print(exc.code, str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
