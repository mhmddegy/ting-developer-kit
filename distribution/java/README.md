# Ting Updater for Java 17+

Build from this directory with `mvn clean install` to install the library and POM into your local Maven repository. Alternatively, download `updater-1.0.0.jar` and `updater-1.0.0.pom` from the [distribution release](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0), verify the checksums and install both from the download directory.

```sh
mvn install:install-file -Dfile=updater-1.0.0.jar -DpomFile=updater-1.0.0.pom
```

Then add `gg.ting:updater:1.0.0` to your project using your local Maven repository. The library uses Gson 2.13.2.

Bundle the verified [Ting updater 1.0.0 executable](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for Windows or Linux separately. Use absolute paths for the trusted binary, player-facing Ting.Config.json and a dedicated writable game directory. Keep both the binary and config outside the game directory. Never ship a publisher key.

```java
import gg.ting.updater.TingUpdater;

// enginePath, configPath and gameDir are java.nio.file.Path values.
var updater = new TingUpdater(enginePath, configPath, gameDir, "en");
try {
    if (updater.check().updateAvailable()) {
        updater.installOrUpdate(e -> System.out.println(e.bytesDone() + "/" + e.bytesTotal()));
    }
    updater.launch();
} catch (TingUpdater.UpdaterException e) {
    System.err.println(e.code() + ": " + e.getMessage());
}
```

Run one blocking operation at a time on a worker thread. Handle I/O failures and interruption in the calling task. Progress runs on that thread. Bind `pause()`, `resume()` and `cancel()` to UI buttons. They report whether the command was sent. `repair(listener)` verifies and restores the current files. `news()` fetches notices and news, which should be rendered as untrusted plain text. Updates follow the stable release including publisher rollbacks. Player APIs cannot publish or roll back releases.

Run `mvn verify` for tests and packaging. Run the console sample with `java -cp "<updater-jar>:<gson-jar>" Launcher.java <updater> <config> <game-dir> [check|update|repair|launch|news] [locale]` from this folder. Windows uses a semicolon between the two JAR paths.
