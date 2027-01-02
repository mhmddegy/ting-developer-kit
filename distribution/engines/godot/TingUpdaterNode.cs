using Godot;
using Ting.Distribution;

public partial class TingUpdaterNode : Node
{
    public event System.Action<string> OnEvent;
    public event System.Action<int> OnFinished;
    TingSession current;

    // Call from the launcher main thread using trusted application paths.
    public void Begin(string updater, string action, string config, string directory, string locale = "en")
    {
        if (current != null) throw new System.InvalidOperationException("Updater busy");
        current = new TingSession(updater, action, config, directory, locale);
    }
    public void Pause() => current?.Pause();
    public void Resume() => current?.Resume();
    public void Cancel() => current?.Cancel();

    public override void _Process(double delta)
    {
        var session = current;
        if (session == null) return;
        bool done = session.Completion.IsCompleted;
        while (session.TryRead(out string json)) OnEvent?.Invoke(json);
        if (!done) return;
        current = null;
        OnFinished?.Invoke(session.Completion.GetAwaiter().GetResult());
    }

    public override void _ExitTree() { current?.Dispose(); current = null; }
}
