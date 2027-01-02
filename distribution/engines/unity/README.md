# Unity desktop (Mono) launcher example

Copy this node and [TingSession.cs](../managed/TingSession.cs) into a dedicated launcher project. Build the [C binding](../../native/) as a shared library for x64. Put ting_updater.dll or libting_updater.so in Assets/Plugins/x86_64, enable it for the correct desktop target and add the script to a GameObject. Use a .NET Standard 2.1 profile with Mono. IL2CPP is unverified.

```cs
node.OnEvent += json => { /* Read the UTF-8 event as JSON on the main thread. */ };
node.OnFinished += status => { /* Require zero and a result event before proceeding. */ };
node.Begin(updaterPath, "update", configPath, gameDirectory, "en");
```

All paths must be absolute. Use a new game directory under an existing parent. Provide Pause, Resume and Cancel buttons that call the corresponding methods on the node. Use `Begin` again with `launch` for Play, or `check`, `repair` and `news` as needed. Run one operation at a time. Handle local startup exceptions and never display news as rich text. Validate the preview with your target editor and exported build before shipping.
