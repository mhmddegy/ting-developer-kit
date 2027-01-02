# Godot 4 C# launcher example

Copy this node and [TingSession.cs](../managed/TingSession.cs) into a dedicated launcher project. Build the [C binding](../../native/) as a shared library for x64. Deploy ting_updater.dll or libting_updater.so alongside the desktop application in the trusted native library search path. Attach the script to a Node in the C# edition.

```cs
node.OnEvent += json => { /* Read the UTF-8 event as JSON on the main thread. */ };
node.OnFinished += status => { /* Require zero and a result event before proceeding. */ };
node.Begin(updaterPath, "update", configPath, gameDirectory, "en");
```

All paths must be absolute. Use a new game directory under an existing parent. Provide Pause, Resume and Cancel buttons that call the corresponding methods on the node. Use `Begin` again with `launch` for Play, or `check`, `repair` and `news` as needed. Run one operation at a time. Handle local startup exceptions and never display news as rich text. Validate the preview with your target editor and exported build before shipping.
