using Ting.Updater;
using System.Text.Json;

// Reuse this apphost as a fake updater. No shell or network required.
if (args.Length > 0)
{
    var action = args[0];
    if (args.Length != 7 || args[1] != "--config" || args[3] != "--dir" ||
        !args[4].EndsWith("game & files") || args[5] != "--locale" || args[6] != "fr") return 3;
    var mode = Path.GetFileName(args[2]);
    if (mode == "empty") return 0;
    if (mode == "wrong") action = "wrong";
    if (mode is "control" or "cancel")
    {
        Console.WriteLine(JsonSerializer.Serialize(new { type = "progress", action, bytesDone = 7 }));
        if (mode == "cancel")
        {
            if (Console.ReadLine() != "cancel") return 4;
            Console.WriteLine(JsonSerializer.Serialize(new { type = "error", action, code = "cancelled", message = "Annulé" }));
            return 1;
        }
        if (Console.ReadLine() != "pause" || Console.ReadLine() != "resume") return 5;
    }
    Console.WriteLine(JsonSerializer.Serialize(new { type = "result", action, releaseId = "ok", updateAvailable = true }));
    if (mode == "duplicate") Console.WriteLine("{}");
    return mode == "fail" ? 1 : 0;
}

static void Assert(bool pass)
{
    if (!pass) throw new Exception("Assertion failed.");
}

static async Task Expect<T>(Func<Task> operation) where T : Exception
{
    try { await operation(); }
    catch (T) { return; }
    throw new Exception($"Expected {typeof(T)}");
}

var root = Path.GetTempPath();
TingUpdater Create(string mode) => new(Environment.ProcessPath!, Path.Combine(root, mode), Path.Combine(root, "game & files"), "fr");
await Expect<ArgumentException>(() => new TingUpdater("relative", root, root).CheckAsync());
var updater = Create("control");
Assert(!updater.Pause());
var progress = 0;
updater.ProgressChanged += e =>
{
    Assert(e.BytesDone == 7);
    progress++;
    Assert(updater.Pause() && updater.Resume());
};
Assert((await updater.InstallOrUpdateAsync()).ReleaseId == "ok" && progress == 1);
Assert(!updater.Cancel());
Assert((await Create("ok").CheckAsync()).UpdateAvailable);
Assert((await Create("ok").LaunchAsync()).Action == "launch");
Assert((await Create("ok").NewsAsync()).Action == "news");
using var cts = new CancellationTokenSource();
var cancelled = Create("cancel");
cancelled.ProgressChanged += _ => cts.Cancel();
await Expect<OperationCanceledException>(() => cancelled.RepairAsync(cts.Token));
foreach (var mode in new[] { "fail", "empty", "wrong" })
    await Expect<InvalidDataException>(() => Create(mode).CheckAsync());
await Expect<JsonException>(() => Create("duplicate").CheckAsync());
var failed = Create("control");
failed.ProgressChanged += _ => throw new ApplicationException();
await Expect<ApplicationException>(() => failed.InstallOrUpdateAsync());
Assert(!failed.Cancel());
Console.WriteLine("Updater checks passed");
return 0;
