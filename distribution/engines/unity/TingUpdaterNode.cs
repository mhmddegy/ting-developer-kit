using UnityEngine;
using Ting.Distribution;

public sealed class TingUpdaterNode : MonoBehaviour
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

    void Update()
    {
        var session = current;
        if (session == null) return;
        bool done = session.Completion.IsCompleted;
        while (session.TryRead(out string json)) OnEvent?.Invoke(json);
        if (!done) return;
        current = null;
        OnFinished?.Invoke(session.Completion.GetAwaiter().GetResult());
    }

    void OnDestroy() { current?.Dispose(); current = null; }
}
