using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Ting.Updater;

public sealed record LauncherNews(string News, string Notice);

public sealed record UpdaterEvent
{
    public required string Type { get; init; }
    public required string Action { get; init; }
    public string? Code { get; init; }
    public string? Message { get; init; }
    public string? ProjectId { get; init; }
    public string? ReleaseId { get; init; }
    public bool UpdateAvailable { get; init; }
    public long BytesDone { get; init; }
    public long BytesTotal { get; init; }
    public long BytesPerSecond { get; init; }
    public long EtaSeconds { get; init; }
    public string? Path { get; init; }
    public int DownloadedFiles { get; init; }
    public int ReusedFiles { get; init; }
    public int? Pid { get; init; }
    public LauncherNews? News { get; init; }
}

public sealed class UpdaterException(UpdaterEvent error) : Exception(error.Message ?? "Update failed")
{
    public string Code { get; } = error.Code ?? "unknown";
}

/// <summary>Controls one updater process at a time. Callbacks run on a worker thread.</summary>
public sealed class TingUpdater
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly string _engine, _config, _directory, _locale;
    private readonly object _gate = new();
    private Process? _active;

    public event Action<UpdaterEvent>? ProgressChanged;

    public TingUpdater(string engine, string config, string installDirectory, string locale = "en")
    {
        foreach (string path in new[] { engine, config, installDirectory })
            if (string.IsNullOrEmpty(path) || !Path.IsPathFullyQualified(path) || path.Contains('\0'))
                throw new ArgumentException("Absolute paths are required.");
        if (OperatingSystem.IsWindows() && !engine.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Use a trusted updater .exe.", nameof(engine));
        (_engine, _config, _directory, _locale) = (engine, config, installDirectory, locale);
    }

    public Task<UpdaterEvent> CheckAsync(CancellationToken token = default) => RunAsync("check", token);
    public Task<UpdaterEvent> InstallOrUpdateAsync(CancellationToken token = default) => RunAsync("update", token);
    public Task<UpdaterEvent> RepairAsync(CancellationToken token = default) => RunAsync("repair", token);
    public Task<UpdaterEvent> LaunchAsync(CancellationToken token = default) => RunAsync("launch", token);
    public Task<UpdaterEvent> NewsAsync(CancellationToken token = default) => RunAsync("news", token);
    public bool Pause() => Send("pause");
    public bool Resume() => Send("resume");
    public bool Cancel() => Send("cancel");

    private bool Send(string command)
    {
        lock (_gate)
        {
            if (_active is null || _active.HasExited) return false;
            try
            {
                _active.StandardInput.WriteLine(command);
                _active.StandardInput.Flush();
                return true;
            }
            catch (IOException) { return false; }
        }
    }

    private async Task<UpdaterEvent> RunAsync(string action, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var start = new ProcessStartInfo(_engine)
        {
            ArgumentList = { action, "--config", _config, "--dir", _directory, "--locale", _locale },
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = new UTF8Encoding(false, true)
        };
        using var child = new Process { StartInfo = start };
        lock (_gate)
        {
            if (_active is not null) throw new InvalidOperationException("An updater operation is in progress.");
            child.Start();
            _active = child;
        }
        try
        {
            using var registration = token.Register(() => Cancel());
            var drain = child.StandardError.BaseStream.CopyToAsync(Stream.Null);
            UpdaterEvent? last = null;
            while (await child.StandardOutput.ReadLineAsync().ConfigureAwait(false) is { } line)
            {
                var e = JsonSerializer.Deserialize<UpdaterEvent>(line, Json);
                if (last is not null || e is null || e.Action != action || e.Type is not ("progress" or "result" or "error"))
                    throw new InvalidDataException("Unexpected updater message.");
                if (e.Type == "progress") ProgressChanged?.Invoke(e);
                else last = e;
            }
            await child.WaitForExitAsync().ConfigureAwait(false);
            await drain.ConfigureAwait(false);
            if (last?.Type == "error")
            {
                token.ThrowIfCancellationRequested();
                throw new UpdaterException(last);
            }
            if (child.ExitCode != 0 || last is null)
                throw new InvalidDataException("Updater exited without a successful result.");
            return last;
        }
        finally
        {
            lock (_gate) _active = null;
            if (!child.HasExited)
            {
                child.Kill();
                await child.WaitForExitAsync().ConfigureAwait(false);
            }
        }
    }
}
