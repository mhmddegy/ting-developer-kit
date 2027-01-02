package gg.ting.updater;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Scanner;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import static org.junit.jupiter.api.Assertions.*;

@Timeout(15)
public class TingUpdaterTest {
    private static final Path JAVA = Path.of(System.getProperty("java.home"), "bin",
            java.io.File.separatorChar == '\\' ? "java.exe" : "java");
    private final TingUpdater updater = new TingUpdater(JAVA, JAVA, JAVA.getParent(), "fr");

    // Start a separate JVM as a mock updater so the tests cover actual pipes and cleanup.
    private ProcessBuilder mock(String mode) {
        return new ProcessBuilder(JAVA.toString(), "-cp", System.getProperty("java.class.path"),
                TingUpdaterTest.class.getName(), mode);
    }

    public static void main(String[] args) {
        String mode = args[0];
        if (mode.equals("empty")) return;
        if (mode.equals("control") || mode.equals("cancel")) {
            var input = new Scanner(System.in);
            System.out.println("{\"type\":\"progress\",\"action\":\"update\",\"bytesDone\":7}");
            if (mode.equals("cancel")) {
                if (!input.nextLine().equals("cancel")) System.exit(3);
                System.out.println("{\"type\":\"error\",\"action\":\"update\",\"code\":\"cancelled\"}");
                System.exit(1);
            }
            if (!input.nextLine().equals("pause") || !input.nextLine().equals("resume")) System.exit(4);
        }
        String action = mode.equals("wrong") ? "news" : "update";
        String result = "{\"type\":\"result\",\"action\":\"" + action + "\",\"releaseId\":\"ok\"}";
        System.out.println(result);
        if (mode.equals("duplicate")) System.out.println(result);
        if (mode.equals("fail")) System.exit(1);
    }

    @Test void rejectsRelativePaths() {
        assertThrows(IllegalArgumentException.class, () -> new TingUpdater(JAVA, Path.of("relative"), JAVA, "en"));
    }

    @Test void sendsControls() throws Exception {
        var result = updater.execute(mock("control"), "update", event -> {
            assertEquals(7, event.bytesDone());
            assertThrows(IllegalStateException.class, updater::check);
            assertTrue(updater.pause() && updater.resume());
        });
        assertEquals("ok", result.releaseId());
        assertFalse(updater.cancel());
    }

    @Test void cancelsAndCleansUp() {
        var error = assertThrows(TingUpdater.UpdaterException.class,
                () -> updater.execute(mock("cancel"), "update", e -> updater.cancel()));
        assertEquals("cancelled", error.code());
        assertThrows(IllegalStateException.class, () ->
                updater.execute(mock("control"), "update", e -> { throw new IllegalStateException(); }));
        assertFalse(updater.pause());
    }

    @Test void rejectsInvalidResults() {
        for (String mode : new String[] { "empty", "wrong", "fail", "duplicate" }) {
            assertThrows(IOException.class, () -> updater.execute(mock(mode), "update", null));
        }
    }
}
