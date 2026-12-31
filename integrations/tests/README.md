# Engine Integration Verification

Run standalone contract, manifest, translation (10 locales), and secret-isolation checks from the repository root:

```bash
node integrations/validate-integrations.mjs
```

Additional engine-side tests included in this folder:

- `check-unity.ps1` — Unity C# contract check (runs on Windows with .NET SDK or Unity batchmode).
- `Program.cs` — .NET harness for Unity publisher client checks.
- `protocol.gd`, `editor_dock.gd`, `../godot/tests/engine_test.gd` — Godot 4 GDScript protocol and dock checks.

Full ZIP byte-for-byte parity tests against the hosted `/api/v1/integrations/[engine]` endpoint run inside the private Ting platform release pipeline.
