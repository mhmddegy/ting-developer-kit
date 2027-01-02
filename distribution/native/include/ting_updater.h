#ifndef TING_UPDATER_H
#define TING_UPDATER_H
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif

typedef struct ting_session ting_session;
typedef enum {
    TING_OK, TING_INVALID_ARGUMENT, TING_START_FAILED, TING_IO_FAILED,
    TING_PROTOCOL_ERROR, TING_UPDATER_ERROR
} ting_status;

/* UTF-8 strings are borrowed for the callback only. Missing strings are empty.
   json preserves the original line, including future fields. */
typedef struct {
    const char *type, *action, *code, *message, *project_id, *release_id, *path;
    int update_available;
    int64_t bytes_done, bytes_total, bytes_per_second, eta_seconds;
    int64_t downloaded_files, reused_files, pid;
    const char *news, *notice, *json;
} ting_event;
typedef void (*ting_callback)(const ting_event *event, void *context);

/* All paths must be absolute UTF-8. Use a trusted updater and configuration. */
ting_status ting_start(ting_session **out, const char *updater, const char *action,
                       const char *config, const char *directory, const char *locale);
/* Call once on a worker thread. Callbacks must return promptly. */
ting_status ting_wait(ting_session *session, ting_callback callback, void *context);
/* May run concurrently with ting_wait. Accepts pause, resume and cancel. */
ting_status ting_control(ting_session *session, const char *command);
/* Call after joining all callers. Cancels and waits if ting_wait was skipped. */
void ting_close(ting_session *session);
#ifdef __cplusplus
}
#endif
#endif
