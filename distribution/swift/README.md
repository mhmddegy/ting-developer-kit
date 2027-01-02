# TingUpdater 1.0.0 for Swift

This Swift 5.9+ package uses Foundation and a separate updater process. Target a supported Linux desktop host. The Windows branch needs verification with the Swift Windows toolchain. This package does not add macOS launcher support.

Bundle the [verified Ting updater 1.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for your target. Pass absolute paths for the trusted binary, player-facing `Ting.Config.json` and a dedicated writable game directory. Keep the updater, launcher and configuration outside that directory. Keep publisher credentials on a trusted build machine. Never use downloaded game files as the updater or configuration.

Start a new session per action. Use `check` to compare versions, `update` to install or sync the active stable release (including after a publisher rollback), `repair` to verify and restore files, `news` for announcements and `launch` to start the game. Publishing and rollback are separate publisher operations. Render returned text as untrusted plain text. Supported locales are `en`, `de`, `es`, `it`, `ar`, `zh`, `ja`, `ko`, `fr` and `pl`.

For a first install, create the parent directory and let the updater create the game directory.

Add `.package(path: "../distribution/swift")` to your Swift package and `.product(name: "TingUpdater", package: "swift")` to the target dependencies. Adjust the path for your project.

```swift
import TingUpdater

func install(updater: String, config: String, game: String) throws {
    let session = try Session(updater: updater, action: .update,
                              config: config, directory: game, locale: "en")
    let result = try session.wait { event in
        print(event.bytesDone ?? 0, "/", event.bytesTotal ?? 0)
    }
    print(result.releaseId ?? "")
}
```

Call `wait` once on a worker thread. Keep the session to call `pause()`, `resume()` or `cancel()` during a transfer. Commands report delivery and take effect cooperatively. Handle `UpdaterError.updater(let event)` for localized updater failures. Dropping a session before wait requests cancellation and waits for exit.

Run `swift run ting-check <updater> <config> <game-dir>` with absolute paths to check a project. Run `swift test` for unit tests. Set `TING_TEST_MOCK` to the absolute path of the [native fixture](../native) binary `ting_mock` to include process tests.
