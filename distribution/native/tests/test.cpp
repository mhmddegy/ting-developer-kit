#include "ting_updater.hpp"
#include <filesystem>
#include <iostream>
#include <string>
#define VERIFY(x) do { if (!(x)) throw std::runtime_error(#x); } while (false)

int main(int argc, char **argv) {
    VERIFY(argc == 2);
    const auto base = std::filesystem::absolute(argv[1]).parent_path();
    const auto cfg = (base / "test & config.json").string();
    const auto dir = (base / "game dir" / "").string();
    auto start = [&](const char *action) {
        return ting::session(argv[1], action, cfg.c_str(), dir.c_str(), "fr");
    };
    ting_session *p = nullptr;
    VERIFY(ting_start(&p, "relative", "check", cfg.c_str(), dir.c_str(), "fr") == TING_INVALID_ARGUMENT);
    VERIFY(ting_start(&p, argv[1], "publish", cfg.c_str(), dir.c_str(), "fr") == TING_INVALID_ARGUMENT);
    VERIFY(ting_start(&p, argv[1], "news", "file.json", dir.c_str(), "fr") == TING_INVALID_ARGUMENT);
    VERIFY(ting_start(&p, argv[1], "news", cfg.c_str(), "game", "fr") == TING_INVALID_ARGUMENT);
    auto run = start("update");
    int count = 0;
    auto status = run.wait([&](const ting_event &e) {
        if (++count == 1) {
            VERIFY(e.bytes_done == 123 && e.bytes_total == 456);
            VERIFY(run.pause() == TING_OK && run.resume() == TING_OK);
        } else {
            VERIFY(std::string(e.release_id) == "ok" && e.downloaded_files == 3);
        }
    });
    VERIFY(status == TING_OK && count == 2);
    auto ignore = [](const ting_event &){};
    VERIFY(run.wait(ignore) == TING_INVALID_ARGUMENT);
    auto cancel = start("update");
    VERIFY(cancel.cancel() == TING_OK);
    VERIFY(cancel.wait(ignore) == TING_UPDATER_ERROR);
    VERIFY(start("news").wait([](const ting_event &e) {
        VERIFY(std::string(e.news) == "hi" && std::string(e.notice) == "beta");
    }) == TING_OK);
    for (auto action : {"check", "repair", "launch"})
        VERIFY(start(action).wait(ignore) == TING_PROTOCOL_ERROR);
    std::cout << "Ting native checks passed\n";
}
