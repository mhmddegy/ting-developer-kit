using System;
using System.IO;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Ting.Publisher.Editor;
using Ting.Publisher.Tests;

PublisherChecks.Run();
var origin = Environment.GetEnvironmentVariable("TEST_ORIGIN");
var token = "ting_pub_" + new string('x', 43);
var game = "11111111-1111-4111-8111-111111111111";
using var cases = JsonDocument.Parse(File.ReadAllText("cases.json"));
foreach (var test in cases.RootElement.EnumerateArray())
{
    var target = test.GetProperty("platform").GetString();
    var name = test.GetProperty("name").GetString();
    var folder = test.GetProperty("folder").GetString();
    var exe = test.GetProperty("exe").GetString();
    var client = new TingApiClient(origin, token, true);
    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
    var result = await client.PublishBuildAsync(game, "test", folder, exe, ".", name,
        name + " 🚀", false, null, null, timeout.Token, target);
    if (result.ReleaseId != "33333333-3333-4333-8333-333333333333") throw new Exception("Invalid receipt");
}
Console.WriteLine("PROTOCOL_OK");
