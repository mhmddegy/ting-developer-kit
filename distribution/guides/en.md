# Ting Distribution SDK · Game updates for your own launcher

[README](../README.md) · [Ting.gg](https://ting.gg/en/distribution-sdk) · [Download SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Keep your interface and connect it to Ting Cloud. The updater verifies signed releases and downloads only missing or changed files, as whole files. The SDK source is free. Hosting builds, publishing, promotion and rollback require a paid plan.

## Export a trusted configuration

In Ting Studio, open Launcher Designer → Export. Select Windows x64 or Linux x64 and export raw JSON as `Ting.Config.json`. Linux also offers a direct config download. Bundle the matching file and updater in your trusted launcher package.

Use absolute paths. On first install, the parent folder must exist and the game subfolder must not exist yet. Keep the updater and configuration outside the game folder. Start the updater as a process with separate arguments.

Start with an active Stable release for your platform. Put the matching updater download and configuration in a new `launcher` folder under `Orbit`. Verify the downloaded binary’s signature before renaming or running it. Stop if verification fails. Adapt the paths below, then run the commands for your platform. Never ship publisher keys or Studio tokens to players.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale en
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale en
```

## Connect your controls

- `check` — Check the signed Stable release against the local installation.
- `update` — Install the active release or download changed files. Show progress in your UI.
- `repair` — Verify local file hashes and restore missing or damaged files.
- `launch` — Start the verified game. If an update is needed, run update first.
- `news` — Load localized launcher news. Display it as plain text.

Use `keyId` and `publicKeyPem` from the trusted `Ting.Config.json`. Decode payload and signature from `base64url` and verify `RSA-SHA256` over the original payload bytes before parsing. Match `projectId`, channel and platform. Windows x64 omits platform. Linux x64 includes "platform": "linux-x64".

## Publish from your build server

Keep publisher keys on your server or in CI for CLI uploads. For promotion and rollback use a Studio token with `releases:activate`. On `202 approval_required`, get approval in Ting Studio and retry with the single-use `approvalId`.

- Stable manifests and files are public even if the game page is private. The updater uses Stable.
- Test requires a Studio session. Owners and admins can read the manifest. Only the owner can download files.
- Each platform and channel keeps the active release and up to two previous releases. Rollback changes the active release. Players get it on their next update.
