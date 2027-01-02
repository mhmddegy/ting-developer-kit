# Ting.Updater for .NET 8+

Download [Ting.Updater.1.0.0.nupkg](https://github.com/mhmddegy/ting-developer-kit/releases/download/distribution-v1.0.0/Ting.Updater.1.0.0.nupkg) and the [Ting updater 1.0.0 executable](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for Windows or Linux. Verify both downloads against the release checksums. Save the NuGet package in a local `packages` directory next to your launcher project, then run this command from that project directory.

```sh
dotnet add package Ting.Updater --version 1.0.0 --source ./packages
```

Keep that local package source available for restores on other machines. Bundle the verified executable alongside your desktop launcher. Supply absolute paths to that trusted executable, your player-facing Ting.Config.json and a dedicated writable game directory. Keep both the updater and config outside that directory. Publisher keys belong only on a trusted build machine.

```csharp
using Ting.Updater;

var updater = new TingUpdater(enginePath, configPath, gameDir, "en");
var progress = new Progress<UpdaterEvent>(e => Console.WriteLine($"{e.BytesDone}/{e.BytesTotal}"));
updater.ProgressChanged += ((IProgress<UpdaterEvent>)progress).Report;
try
{
    var status = await updater.CheckAsync();
    if (status.UpdateAvailable) await updater.InstallOrUpdateAsync();
    await updater.LaunchAsync();
}
catch (UpdaterException e) { Console.Error.WriteLine($"{e.Code}: {e.Message}"); }
```

Use one operation at a time. Create `Progress<T>` on the UI thread to marshal notifications. Bind `Pause()`, `Resume()` and `Cancel()` to transfer controls. They report whether the command was sent. Async methods also accept a CancellationToken for cooperative cancellation. Use `RepairAsync()` to verify and restore the installation, or `NewsAsync()` to read news and notices. Render returned text as untrusted plain text. An update follows the current stable release, including a publisher rollback. These player APIs cannot publish or roll back a release.

Run the [console example](https://github.com/mhmddegy/ting-developer-kit/tree/main/distribution/dotnet/Launcher) from this folder with `dotnet run --project Launcher -- <updater> <config> <game-dir> [check|update|repair|launch|news] [locale]`. Run `dotnet run --project Tests` for protocol checks and `dotnet pack Ting.Updater -c Release` to package the library.
