using Ting.Updater;
using System.Text.Json;

if (args.Length is < 3 or > 5)
{
    Console.Error.WriteLine("Launcher <updater> <Ting.Config.json> <game-dir> [check|update|repair|launch|news] [locale]");
    return 2;
}
var updater = new TingUpdater(args[0], args[1], args[2], args.ElementAtOrDefault(4) ?? "en");
updater.ProgressChanged += e => Console.Error.WriteLine($"{e.BytesDone}/{e.BytesTotal} bytes");
using var cancel = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) => { e.Cancel = true; cancel.Cancel(); };
try
{
    var result = await ((args.ElementAtOrDefault(3) ?? "check") switch
    {
        "check" => updater.CheckAsync(cancel.Token),
        "update" => updater.InstallOrUpdateAsync(cancel.Token),
        "repair" => updater.RepairAsync(cancel.Token),
        "launch" => updater.LaunchAsync(cancel.Token),
        "news" => updater.NewsAsync(cancel.Token),
        _ => throw new ArgumentException("Unknown operation.")
    });
    Console.WriteLine(JsonSerializer.Serialize(result, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    return 0;
}
catch (UpdaterException ex) { Console.Error.WriteLine($"{ex.Code}: {ex.Message}"); return 1; }
catch (OperationCanceledException) { return 130; }
