# Ting Distribution SDK

Connect a custom Windows x64 or Linux x64 launcher to Ting Cloud. Keep your own interface. The updater verifies and installs game releases, while your build server controls what goes live.

[English](guides/en.md) · [Deutsch](guides/de.md) · [Español](guides/es.md) · [Italiano](guides/it.md) · [العربية](guides/ar.md) · [中文](guides/zh.md) · [日本語](guides/ja.md) · [한국어](guides/ko.md) · [Français](guides/fr.md) · [Polski](guides/pl.md)

## Pick a starting point

| Goal | Use |
| --- | --- |
| Design a complete launcher | [Ting Studio](https://ting.gg/studio?tab=designer) or the [Studio SDK](https://github.com/mhmddegy/ting-developer-kit/tree/main/sdk) |
| Publish builds, review release history and manage retention | [Publisher CLI](https://github.com/mhmddegy/ting-developer-kit/tree/main/cli), Studio and [API reference](https://ting.gg/docs/api) on a trusted machine |
| Install and update games inside an existing launcher | [Distribution SDK 1.0.0](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) |

The SDK source is MIT licensed. Hosting builds, publishing, promotion and rollback require a paid production plan. Players need no publisher key. Stable files are publicly downloadable even for a private game page. Do not use Stable to gate paid content.

## Connect your app

1. Publish a Windows or Linux Stable build. In Launcher Designer, choose the matching platform under Export and download the raw `Ting.Config.json`. This is plain JSON containing a **public verification key**, project and delivery settings. Ship it inside your trusted application package. Protect it against replacement just like your updater.
2. Build the [Go executable](go/) from source or use a verified matching release asset. Check its digest against the release checksums. For Windows verify Authenticode, certificate identity and timestamp. For Linux verify the detached signature against the pinned release key fingerprint `4693E3D17F1C48FB9E26A51E3040CBF68742A6A7`. Never accept a different key based solely on a matching display name.
3. Put the updater and configuration beside your launcher, outside the game folder. Give the updater a **new** game subdirectory under an existing, writable parent owned by the player. The updater refuses to adopt existing directories. Keep the adjacent hidden `.ting-sdk-*` workspace for resumption and recovery. Run without elevation.
4. Use one of the bindings below. The Go package is the implementation. Each other binding starts the matching updater as a separate process. No launcher UI or in-game plugin is required.
5. Call `check` on startup. Use `update` to install or patch and `launch` after success. Offer `repair` as a player action. Display `news` as untrusted plain text. Do not render returned strings as markup or execute them.

| Launcher language | Example |
| --- | --- |
| C# / .NET 8+ | [Ting.Updater](dotnet/) |
| Node.js, TypeScript, Electron main process | [@ting-gg/updater](typescript/) |
| C or C++17 | [Native library and C ABI](native/) |
| Rust | [ting-updater](rust/) |
| Go | [In-process Go SDK](go/) |
| Java | [Java client](java/) |
| Python | [ting_updater](python/) |
| Swift | [Swift package preview](swift/). No macOS delivery support in this release. |
| Unity, Godot C# and Unreal Engine | [Desktop launcher adapter examples](engines/), provided for preview. |

### A .NET launcher

```csharp
using Ting.Updater;

var updater = new TingUpdater(enginePath, configPath, gameDirectory, "en");
updater.ProgressChanged += e => Console.WriteLine($"{e.BytesDone}/{e.BytesTotal}");
var check = await updater.CheckAsync();
if (check.UpdateAvailable) await updater.InstallOrUpdateAsync();
// Run this from the player's Play button.
await updater.LaunchAsync();
```

Catch `UpdaterException` and display its localized message. Handle a release changing between check and launch by offering to update again. See [the full example](dotnet/Launcher/Program.cs).

### Publishing and rolling back

Publish from your build system with the Publisher CLI or the existing authenticated upload API. Test channel access requires a Studio session. The owner and admins can fetch its manifest, and only the owner can download its files. The player updater consumes Stable.

Use `POST /api/v1/studio/projects/{project}/releases/promote` or `POST /api/v1/studio/projects/{project}/releases/rollback` from a trusted backend with the `releases:activate` scope. Supply `releaseId` and the target `platform`, and for rollback also supply `channel`. HTTP 202 with `approval_required` means the channel has **not changed**. Get human approval in Studio and retry the same operation with its `approvalId`. Confirm success in release history.

Retention keeps the active release and up to two other recent eligible releases per platform and channel. An older release may become unavailable. Rolling back changes the active release. The next player update synchronizes to that inventory, including removing obsolete managed files. Store user saves outside managed paths and design data migrations for backward compatibility. A rollback cannot reverse a game’s changes to player saves.

See the [process protocol and failure handling](PROTOCOL.md), [interactive setup](https://ting.gg/en/distribution-sdk) and [release walkthrough](https://ting.gg/en/academy/patch-and-rollback).
