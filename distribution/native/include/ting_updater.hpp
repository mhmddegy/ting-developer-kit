#pragma once
#include "ting_updater.h"
#include <exception>
#include <stdexcept>
#include <type_traits>

namespace ting {
class session final {
    ting_session *handle_ = nullptr;
public:
    session(const char *updater, const char *action, const char *config,
            const char *directory, const char *locale = "en") {
        const auto rc = ting_start(&handle_, updater, action, config, directory, locale);
        if (rc == TING_INVALID_ARGUMENT) throw std::invalid_argument("Invalid Ting updater arguments");
        if (rc != TING_OK) throw std::runtime_error("Could not start Ting updater");
    }
    session(const session &) = delete;
    session &operator=(const session &) = delete;
    ~session() { ting_close(handle_); }
    ting_status pause() { return ting_control(handle_, "pause"); }
    ting_status resume() { return ting_control(handle_, "resume"); }
    ting_status cancel() { return ting_control(handle_, "cancel"); }
    template<class F>
    ting_status wait(F &&callback) {
        struct state {
            F &fn;
            session *owner;
            std::exception_ptr error;
        } ctx{callback, this, {}};
        auto result = ting_wait(handle_, [](const ting_event *event, void *data) {
            auto &s = *static_cast<state *>(data);
            if (s.error) return;
            try { s.fn(*event); }
            catch (...) {
                s.error = std::current_exception();
                s.owner->cancel();
            }
        }, &ctx);
        if (ctx.error) std::rethrow_exception(ctx.error);
        return result;
    }
};
}
