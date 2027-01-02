import com.google.gson.Gson;
import gg.ting.updater.TingUpdater;
import java.nio.file.Path;
import java.util.function.Consumer;

public class Launcher {
    public static void main(String[] args) throws Exception {
        if (args.length < 3 || args.length > 5) {
            throw new IllegalArgumentException("Launcher <updater> <config> <game-dir> [action] [locale]");
        }
        var updater = new TingUpdater(Path.of(args[0]), Path.of(args[1]), Path.of(args[2]),
                args.length > 4 ? args[4] : "en");
        Consumer<TingUpdater.Event> progress = e ->
                System.err.println(e.bytesDone() + "/" + e.bytesTotal() + " bytes");
        try {
            var result = switch (args.length > 3 ? args[3] : "check") {
                case "check" -> updater.check();
                case "update" -> updater.installOrUpdate(progress);
                case "repair" -> updater.repair(progress);
                case "launch" -> updater.launch();
                case "news" -> updater.news();
                default -> throw new IllegalArgumentException("Unknown operation.");
            };
            System.out.println(new Gson().toJson(result));
        } catch (TingUpdater.UpdaterException e) {
            System.err.println(e.code() + ": " + e.getMessage());
            System.exit(1);
        }
    }
}
