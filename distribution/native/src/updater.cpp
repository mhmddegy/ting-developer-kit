#include "ting_updater.h"
#include <array>
#include <atomic>
#include <cstring>
#include <filesystem>
#include <memory>
#include <mutex>
#include <string>
#include <string_view>
#include <vector>
#include <nlohmann/json.hpp>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#else
#include <cerrno>
#include <fcntl.h>
#include <spawn.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>
#endif

namespace {
using args = std::array<const char *, 8>;
using json = nlohmann::json;
constexpr size_t max_line = 8 * 1024 * 1024;

struct endpoint {
#ifdef _WIN32
    HANDLE value = nullptr;
    void close() {
        if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value);
        value = nullptr;
    }
#else
    int value = -1;
    void close() {
        if (value >= 0) ::close(value);
        value = -1;
    }
#endif
    endpoint() = default;
    endpoint(const endpoint &) = delete;
    endpoint &operator=(const endpoint &) = delete;
    ~endpoint() { close(); }
};

#ifdef _WIN32
std::wstring wide(const char *s) {
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s, -1, nullptr, 0);
    if (n <= 0) throw std::invalid_argument("Invalid UTF-8");
    std::wstring result(n, L'\0');
    if (!MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s, -1, result.data(), n))
        throw std::invalid_argument("Invalid UTF-8");
    result.pop_back();
    return result;
}

// Quote every argument, doubling backslashes before quotes and at its end.
std::wstring quote(const std::wstring &input) {
    std::wstring text = L"\"";
    size_t slashes = 0;
    for (wchar_t c : input) {
        if (c == L'\\') { ++slashes; continue; }
        text.append(c == L'"' ? 2 * slashes + 1 : slashes, L'\\');
        slashes = 0;
        text += c;
    }
    return text.append(2 * slashes, L'\\') + L"\"";
}
#else
bool pair_for_child(endpoint &parent, endpoint &child) {
    int pair[2];
    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, pair) != 0) return false;
    parent.value = pair[0];
    child.value = pair[1];
    // Standard streams may be closed in a headless or engine host.
    for (auto *fd : {&parent, &child}) {
        if (fd->value > STDERR_FILENO) continue;
        int copy = fcntl(fd->value, F_DUPFD_CLOEXEC, STDERR_FILENO + 1);
        if (copy < 0) return false;
        fd->close();
        fd->value = copy;
    }
    return true;
}
#endif

const char *field(const json &obj, const char *key) {
    auto it = obj.find(key);
    return it == obj.end() ? "" : it->get_ref<const std::string &>().c_str();
}

bool emit(const std::string &line, const std::string &action, std::string &terminal,
          ting_callback callback, void *context) {
    if (!terminal.empty() || line.find('\0') != std::string::npos) return false;
    const auto obj = json::parse(line);
    if (!obj.is_object() || obj.at("action") != action) return false;
    const auto type = obj.at("type").get<std::string>();
    if (type == "result" || type == "error") terminal = type;
    else if (type != "progress") return false;
    const auto news = obj.value("news", json::object());
    if (!news.is_object()) return false;
    ting_event event{
        type.c_str(), action.c_str(), field(obj,"code"), field(obj,"message"),
        field(obj,"projectId"), field(obj,"releaseId"), field(obj,"path"),
        obj.value("updateAvailable", false),
        obj.value("bytesDone", int64_t{}), obj.value("bytesTotal", int64_t{}),
        obj.value("bytesPerSecond", int64_t{}), obj.value("etaSeconds", int64_t{}),
        obj.value("downloadedFiles", int64_t{}), obj.value("reusedFiles", int64_t{}),
        obj.value("pid", int64_t{}), field(news,"news"), field(news,"notice"), line.c_str()
    };
    if (callback) callback(&event, context);
    return true;
}
}

struct ting_session {
    std::string action;
    std::atomic<bool> waiting{false};
    std::mutex control;
    endpoint input, output;
#ifdef _WIN32
    endpoint process;

    bool start(const args &argv) {
        std::wstring line;
        for (auto arg : argv) {
            if (!line.empty()) line += L' ';
            line += quote(wide(arg));
        }
        auto executable = wide(argv[0]);
        SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
        endpoint in, out, err, thread;
        if (!CreatePipe(&in.value, &input.value, &sa, 0) ||
            !CreatePipe(&output.value, &out.value, &sa, 0) ||
            !SetHandleInformation(input.value, HANDLE_FLAG_INHERIT, 0) ||
            !SetHandleInformation(output.value, HANDLE_FLAG_INHERIT, 0)) return false;
        err.value = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE,
                                &sa, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
        if (err.value == INVALID_HANDLE_VALUE) return false;
        STARTUPINFOEXW info{};
        info.StartupInfo.cb = sizeof(info);
        info.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
        info.StartupInfo.hStdInput = in.value;
        info.StartupInfo.hStdOutput = out.value;
        info.StartupInfo.hStdError = err.value;
        HANDLE allowed[] = {in.value, out.value, err.value};
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
        std::vector<unsigned char> storage(size);
        info.lpAttributeList = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(storage.data());
        if (!InitializeProcThreadAttributeList(info.lpAttributeList, 1, 0, &size)) return false;
        PROCESS_INFORMATION child{};
        bool ok = UpdateProcThreadAttribute(info.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST,
                                            allowed, sizeof(allowed), nullptr, nullptr) &&
                  CreateProcessW(executable.c_str(), line.data(), nullptr, nullptr, TRUE,
                                 CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT, nullptr,
                                 nullptr, &info.StartupInfo, &child);
        DeleteProcThreadAttributeList(info.lpAttributeList);
        process.value = child.hProcess;
        thread.value = child.hThread;
        return ok;
    }

    int read(char *buffer, int capacity) {
        DWORD n = 0;
        if (ReadFile(output.value, buffer, capacity, &n, nullptr)) return static_cast<int>(n);
        return GetLastError() == ERROR_BROKEN_PIPE ? 0 : -1;
    }
    bool write(const char *line, int length) {
        DWORD n = 0;
        return input.value && WriteFile(input.value, line, length, &n, nullptr) &&
               n == static_cast<DWORD>(length);
    }
    int join() {
        DWORD status = 0;
        if (WaitForSingleObject(process.value, INFINITE) != WAIT_OBJECT_0 ||
            !GetExitCodeProcess(process.value, &status)) return -1;
        return status == 0 ? 0 : 1;
    }
#else
    pid_t process = -1;

    bool start(const args &argv) {
        endpoint in, out;
        if (!pair_for_child(input, in) || !pair_for_child(output, out)) return false;
        std::array<char *, 9> values{};
        for (size_t i = 0; i < argv.size(); ++i) values[i] = const_cast<char *>(argv[i]);
        posix_spawn_file_actions_t files;
        if (posix_spawn_file_actions_init(&files) != 0) return false;
        bool ok = posix_spawn_file_actions_adddup2(&files, in.value, STDIN_FILENO) == 0 &&
                  posix_spawn_file_actions_adddup2(&files, out.value, STDOUT_FILENO) == 0 &&
                  posix_spawn_file_actions_addopen(&files, STDERR_FILENO, "/dev/null", O_WRONLY, 0) == 0 &&
#ifdef __GLIBC__
#if __GLIBC_PREREQ(2, 34)
                  posix_spawn_file_actions_addclosefrom_np(&files, STDERR_FILENO + 1) == 0 &&
#endif
#endif
                  posix_spawn(&process, argv[0], &files, nullptr, values.data(), environ) == 0;
        posix_spawn_file_actions_destroy(&files);
        return ok;
    }
    int read(char *buffer, int capacity) {
        ssize_t n;
        do { n = ::read(output.value, buffer, capacity); } while (n < 0 && errno == EINTR);
        return static_cast<int>(n);
    }
    bool write(const char *line, int length) {
        int offset = 0;
        while (offset < length) {
            const auto n = send(input.value, line + offset, length - offset, MSG_NOSIGNAL);
            if (n < 0 && errno == EINTR) continue;
            if (n <= 0) return false;
            offset += static_cast<int>(n);
        }
        return true;
    }
    int join() {
        int status;
        pid_t pid;
        do { pid = waitpid(process, &status, 0); } while (pid < 0 && errno == EINTR);
        return pid == process && WIFEXITED(status) ? WEXITSTATUS(status) : -1;
    }
#endif
};

ting_status ting_start(ting_session **out, const char *updater, const char *action,
                       const char *config, const char *directory, const char *locale) {
    if (!out) return TING_INVALID_ARGUMENT;
    *out = nullptr;
    if (!updater || !config || !directory || !action || !locale || !*locale)
        return TING_INVALID_ARGUMENT;
    std::string_view a(action);
    if (a != "check" && a != "update" && a != "repair" && a != "launch" && a != "news")
        return TING_INVALID_ARGUMENT;
    try {
        for (auto path : {updater, config, directory})
            if (!std::filesystem::u8path(path).is_absolute()) return TING_INVALID_ARGUMENT;
        auto child = std::make_unique<ting_session>();
        child->action = action;
        if (!child->start({updater, action, "--config", config, "--dir", directory, "--locale", locale}))
            return TING_START_FAILED;
        *out = child.release();
        return TING_OK;
    } catch (const std::invalid_argument &) { return TING_INVALID_ARGUMENT; }
      catch (...) { return TING_START_FAILED; }
}

ting_status ting_control(ting_session *session, const char *command) {
    if (!session || !command) return TING_INVALID_ARGUMENT;
    try {
        std::lock_guard<std::mutex> lock(session->control);
        std::string_view cmd(command);
        if (cmd == "pause") return session->write("pause\n", 6) ? TING_OK : TING_IO_FAILED;
        if (cmd == "resume") return session->write("resume\n", 7) ? TING_OK : TING_IO_FAILED;
        if (cmd == "cancel") return session->write("cancel\n", 7) ? TING_OK : TING_IO_FAILED;
        return TING_INVALID_ARGUMENT;
    } catch (...) { return TING_IO_FAILED; }
}

ting_status ting_wait(ting_session *session, ting_callback callback, void *context) {
    if (!session || session->waiting.exchange(true)) return TING_INVALID_ARGUMENT;
    ting_status result = TING_OK;
    std::string line, terminal;
    char buffer[16384];
    for (;;) {
        int n = session->read(buffer, sizeof(buffer));
        if (n <= 0) {
            if (n < 0) result = TING_IO_FAILED;
            break;
        }
        if (result != TING_OK) continue; // Drain output during cooperative cancellation.
        try {
            for (int i = 0; i < n; ++i) {
                if (buffer[i] == '\n') {
                    if (!emit(line, session->action, terminal, callback, context)) {
                        result = TING_PROTOCOL_ERROR;
                        break;
                    }
                    line.clear();
                } else if (line.size() == max_line) {
                    result = TING_PROTOCOL_ERROR;
                    break;
                } else line += buffer[i];
            }
        } catch (...) { result = TING_PROTOCOL_ERROR; }
        if (result != TING_OK) ting_control(session, "cancel");
    }
    session->output.close();
    {
        std::lock_guard<std::mutex> lock(session->control);
        session->input.close();
    }
    int code = session->join();
    if (code < 0 || result == TING_IO_FAILED) return TING_IO_FAILED;
    if (result != TING_OK || !line.empty()) return TING_PROTOCOL_ERROR;
    if (terminal == "error" && code != 0) return TING_UPDATER_ERROR;
    return terminal == "result" && code == 0 ? TING_OK : TING_PROTOCOL_ERROR;
}

void ting_close(ting_session *session) {
    if (session && !session->waiting.load()) {
        ting_control(session, "cancel");
        ting_wait(session, nullptr, nullptr);
    }
    delete session;
}
