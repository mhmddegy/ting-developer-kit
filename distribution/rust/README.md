# Ting updater for Rust

Bundle the [verified Ting updater 1.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for your target. Pass absolute paths for the trusted binary, player-facing `Ting.Config.json` and a dedicated writable game directory. Keep the updater, launcher and configuration outside that directory. Keep publisher credentials on a trusted build machine. Never use downloaded game files as the updater or configuration.

Start a new session per action. Use `check` to compare versions, `update` to install or sync the active stable release (including after a publisher rollback), `repair` to verify and restore files, `news` for announcements and `launch` to start the game. Publishing and rollback are separate publisher operations. Render returned text as untrusted plain text. Supported locales are `en`, `de`, `es`, `it`, `ar`, `zh`, `ja`, `ko`, `fr` and `pl`.

For a first install, create the parent directory and let the updater create the game directory. Windows requires the trusted .exe. Linux requires an executable file.

Use a local path dependency. From the directory containing your launcher's Cargo.toml, point Cargo at this directory in the [developer kit](https://github.com/mhmddegy/ting-developer-kit/tree/main/distribution/rust).

```sh
cargo add --path ../ting-developer-kit/distribution/rust
```

Alternatively, download `ting-updater-1.0.0.crate` from the [GitHub release](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0), verify its checksum and unpack the source locally.

```sh
tar -xzf ting-updater-1.0.0.crate
cargo add --path ./ting-updater-1.0.0
```

```rust
use std::path::Path;
use ting_updater::{Action, Error, Session};

fn install(binary: &Path, config: &Path, game: &Path) -> Result<(), Error> {
    let update = Session::start(binary, Action::Update, config, game, "en")?;
    let result = update.wait(|event| {
        println!("{:?} / {:?}", event.bytes_done, event.bytes_total);
    })?;
    println!("Installed {:?}", result.release_id);
    Ok(())
}
```

Call `session.control()` before moving the session to a worker thread. Keep the returned handle to call `pause()`, `resume()` and `cancel()`. These request cooperative controls and report delivery. `wait` returns a result only after a successful exit. Handle `Error::Updater(event)` for localized updater failures. Dropping an unfinished session requests cancellation and waits for exit.

Run `cargo run --example check -- <updater> <config> <game-dir>` with absolute paths to check a project. Run `cargo test` for unit tests. For process tests, build the [native fixture](https://github.com/mhmddegy/ting-developer-kit/tree/main/distribution/native), set `TING_TEST_MOCK` to the absolute path of `ting_mock` or `ting_mock.exe` and run `cargo test --test process -- --ignored`.
