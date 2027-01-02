package gg.ting.updater;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;
import com.google.gson.Strictness;
import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Objects;
import java.util.function.Consumer;

/**
 * Controls a separate Ting updater process. Execute one blocking operation at a time
 * on a worker thread. Transfer controls can be called from another thread.
 */
public final class TingUpdater {
    /** Player-facing content. Render as untrusted plain text. */
    public record News(String news, String notice) {}

    /** Progress or completion information supplied by the updater. */
    public record Event(
        String type, String action, String code, String message,
        String projectId, String releaseId, boolean updateAvailable,
        long bytesDone, long bytesTotal, long bytesPerSecond, long etaSeconds,
        String path, int downloadedFiles, int reusedFiles, Integer pid, News news
    ) {}

    /** A localized failure from the updater. */
    public static final class UpdaterException extends IOException {
        private final String code;
        private UpdaterException(Event event) {
            super(Objects.requireNonNullElse(event.message(), "Update failed"));
            code = Objects.requireNonNullElse(event.code(), "unknown");
        }

        /** @return the stable, language-independent error code */
        public String code() { return code; }
    }

    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private final Path engine, config, directory;
    private final String locale;
    private final Object gate = new Object();
    private Process active;

    /**
     * @param engine absolute path to the trusted updater executable
     * @param config absolute path to the public Ting.Config.json
     * @param directory absolute path to a dedicated game installation
     * @param locale Ting locale such as en, fr or ja
     */
    public TingUpdater(Path engine, Path config, Path directory, String locale) {
        if (!engine.isAbsolute() || !config.isAbsolute() || !directory.isAbsolute()) {
            throw new IllegalArgumentException("Absolute paths are required.");
        }
        if (File.separatorChar == '\\' && !engine.toString().toLowerCase(Locale.ROOT).endsWith(".exe")) {
            throw new IllegalArgumentException("Use a trusted updater .exe.");
        }
        this.engine = engine;
        this.config = config;
        this.directory = directory;
        this.locale = Objects.requireNonNull(locale);
    }

    /** @return the active release and update status */
    public Event check() throws IOException, InterruptedException { return run("check", null); }
    /**
     * @param progress optional listener called on the current thread
     * @return the synchronized stable release
     */
    public Event installOrUpdate(Consumer<Event> progress) throws IOException, InterruptedException {
        return run("update", progress);
    }
    /**
     * @param progress optional listener called on the current thread
     * @return verification and repair results
     */
    public Event repair(Consumer<Event> progress) throws IOException, InterruptedException {
        return run("repair", progress);
    }
    /** @return the started game's process information */
    public Event launch() throws IOException, InterruptedException { return run("launch", null); }
    /** @return news and notices */
    public Event news() throws IOException, InterruptedException { return run("news", null); }
    /** @return whether a pause request was sent */
    public boolean pause() { return send("pause"); }
    /** @return whether a resume request was sent */
    public boolean resume() { return send("resume"); }
    /** @return whether a cooperative cancellation request was sent */
    public boolean cancel() { return send("cancel"); }

    private boolean send(String control) {
        synchronized (gate) {
            if (active == null || !active.isAlive()) return false;
            try {
                var input = active.getOutputStream();
                input.write((control + "\n").getBytes(StandardCharsets.UTF_8));
                input.flush();
                return true;
            } catch (IOException closed) {
                return false;
            }
        }
    }

    private Event run(String action, Consumer<Event> progress) throws IOException, InterruptedException {
        var builder = new ProcessBuilder(engine.toString(), action, "--config", config.toString(),
                "--dir", directory.toString(), "--locale", locale);
        return execute(builder, action, progress);
    }

    Event execute(ProcessBuilder builder, String action, Consumer<Event> progress)
            throws IOException, InterruptedException {
        Process child;
        synchronized (gate) {
            if (active != null) throw new IllegalStateException("An updater operation is in progress.");
            active = child = builder.redirectError(ProcessBuilder.Redirect.DISCARD).start();
        }
        try (var input = child.getOutputStream();
             var output = new BufferedReader(new InputStreamReader(
                     child.getInputStream(), StandardCharsets.UTF_8.newDecoder()))) {
            Event terminal = null;
            for (String line; (line = output.readLine()) != null; ) {
                Event event;
                try {
                    event = JSON.fromJson(line, Event.class);
                } catch (JsonParseException e) {
                    throw new IOException("Invalid updater message.", e);
                }
                if (terminal != null || event == null || !action.equals(event.action()) || event.type() == null) {
                    throw new IOException("Unexpected updater message.");
                }
                switch (event.type()) {
                    case "progress" -> { if (progress != null) progress.accept(event); }
                    case "result", "error" -> terminal = event;
                    default -> throw new IOException("Unknown updater message.");
                }
            }
            int status = child.waitFor();
            if (terminal != null && terminal.type().equals("error")) throw new UpdaterException(terminal);
            if (status != 0 || terminal == null) throw new IOException("Updater exited without a successful result.");
            return terminal;
        } finally {
            synchronized (gate) {
                try {
                    if (child.isAlive()) child.destroyForcibly().waitFor();
                } finally {
                    active = null;
                }
            }
        }
    }
}
