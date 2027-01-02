# TingUpdater 1.0.0 for C and C++17

Bundle the [verified Ting updater 1.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for your target. Pass absolute paths for the trusted binary, player-facing `Ting.Config.json` and a dedicated writable game directory. Keep the updater, launcher and configuration outside that directory. Keep publisher credentials on a trusted build machine. Never use downloaded game files as the updater or configuration.

Start a new session per action. Use `check` to compare versions, `update` to install or sync the active stable release (including after a publisher rollback), `repair` to verify and restore files, `news` for announcements and `launch` to start the game. Publishing and rollback are separate publisher operations. Render returned text as untrusted plain text. Supported locales are `en`, `de`, `es`, `it`, `ar`, `zh`, `ja`, `ko`, `fr` and `pl`.

For a first install, create the parent directory and let the updater create the game directory.

## Build for Windows or Linux

From this directory, use CMake 3.20 or newer and a C++17 compiler. The build searches for `nlohmann/json.hpp`. If missing it downloads the 3.12.0 header and verifies its SHA-256 hash. For offline builds use `-DTING_FETCH_JSON=OFF -DTING_JSON_INCLUDE_DIR=/path/to/include`. Retain [the JSON library's MIT notice](https://github.com/nlohmann/json/blob/v3.12.0/LICENSE.MIT) when redistributing.

```sh
cmake -S . -B build -DBUILD_SHARED_LIBS=ON
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
```

Use `add_subdirectory(path/to/distribution/native)` and `target_link_libraries(my_launcher PRIVATE Ting::Updater)` to build in your project. A static library is the default. For native interop, distribute the shared library next to the launcher. The shared library and updater executable are separate files.

Run the [C example](examples/check.c) with `ting_example <updater> <config> <game-dir> [action] [locale]`. Supply three absolute UTF-8 paths. The example defaults to `check` and `en`.

## C++ example

```cpp
#include "ting_updater.hpp"
#include <iostream>

bool install(const char *updater, const char *config, const char *game) {
    ting::session update(updater, "update", config, game, "en");
    auto status = update.wait([](const ting_event &e) {
        std::cout << e.type << ' ' << e.bytes_done << '/' << e.bytes_total << '\n';
        if (*e.code) std::cerr << e.code << ' ' << e.message << '\n';
    });
    return status == TING_OK;
}
```

Run on a worker thread and handle constructor exceptions. The C equivalent uses `ting_start`, `ting_wait` once and `ting_close`. Event strings belong to the callback, so copy any needed values before returning. The raw NDJSON object is available in `json`. Only `TING_OK` from the wait confirms a valid terminal result and successful exit. An updater failure delivers an error event and returns `TING_UPDATER_ERROR`.

Use `pause()`, `resume()` and `cancel()` from another thread, or `ting_control` in C. These send cooperative commands and report delivery. Join all callers before destroying the session. Closing a session without waiting requests cancellation and blocks until exit.
