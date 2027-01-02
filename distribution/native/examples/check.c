#include "ting_updater.h"
#include <stdio.h>

static void show(const ting_event *event, void *unused) {
    (void)unused;
    puts(event->json);
}

int main(int argc, char **argv) {
    ting_session *session = NULL;
    if (argc < 4 || argc > 6) {
        fputs("usage: ting_example UPDATER CONFIG INSTALL_DIR [ACTION] [LOCALE]\n", stderr);
        return 2;
    }
    ting_status status = ting_start(&session, argv[1], argc > 4 ? argv[4] : "check",
                                    argv[2], argv[3], argc > 5 ? argv[5] : "en");
    if (status == TING_OK) status = ting_wait(session, show, NULL);
    ting_close(session);
    return status == TING_OK ? 0 : 1;
}
