# Updater process protocol 1.0

Pass the following as separate process arguments. Never interpolate game metadata into a shell command.

```text
ting-updater <action> --config <absolute-config-path> --dir <absolute-game-path> --locale en
```

The executable name on Windows ends in `.exe`. Use an absolute path to the trusted executable. Use `--version` alone to print its version. On a first installation the game directory must be absent and its parent must exist. Use a separate installation per project, platform and key. Do not share writable folders across users.

| Action | Contract |
| --- | --- |
| check | Fetch the signed Stable inventory and compare all local managed files by size, path and SHA-256. Does not download game files. Can finish recovery after an interrupted swap. |
| update | Install, patch, or synchronize after rollback. Reuse intact content. Download whole changed files, resume partial data when supported and verify before activation. |
| repair | Run the same synchronization with a fresh integrity check. Restores missing or corrupted files to the currently active release. |
| launch | Recheck the current signed inventory. On success start the signed entry point with its configured working directory and return the PID. No arbitrary arguments. |
| news | Read localized public launcher content. Availability depends on published launcher metadata. The nested news object holds plain text news and notice fields. |

Read stdout as UTF-8 newline-delimited JSON. Expect zero or more `progress` events and exactly one terminal `result` or `error`. Require a matching action, a result and exit code zero before recording success. Unknown fields are allowed. Treat missing terminal events, malformed JSON or nonzero exits as failures. Drain redirected streams while the process runs. A PID means startup succeeded, not that the game completed.

```json
{"type":"progress","action":"update","bytesDone":524288,"bytesTotal":1048576,"bytesPerSecond":262144,"etaSeconds":2,"path":"data/map.dat"}
{"type":"result","action":"update","updateAvailable":false,"downloadedFiles":1,"reusedFiles":3,"bytesDone":1048576,"bytesTotal":1048576}
```

Examples omit optional fields. Use `projectId` and `releaseId` for display. `bytesDone` includes reused and resumed file bytes. Throughput is measured from received bytes and elapsed transfer time. Zero speed or ETA can mean unknown. File counts describe processed download jobs and reuse, not billing. On `check`, use `updateAvailable` to decide whether to offer an update. Two releases with identical inventories need no transfer.

While transferring files, send `pause`, `resume` or `cancel` on stdin with a trailing newline and flush. A pause takes effect between transfer reads. Cancel is cooperative. Closing stdin alone lets the operation continue. An interrupted transfer can leave verified or partial content for retry. Pause does not freeze the game or interrupt an atomic swap.

## Errors

Use the stable `code` field for logic and the localized `message` for display. Locales are en, de, es, it, ar, zh, ja, ko, fr and pl. Unknown locales fall back to English.

| Code | Next step |
| --- | --- |
| invalid_config | Check absolute paths, platform and the exported settings. |
| unavailable / delivery_paused | Ask the publisher about the channel, news or subscription. |
| verification_failed | Stop. Check the trusted project, key and release with the publisher. |
| busy | Close the running game or updater and try again. |
| unmanaged_files | Choose a new empty location with an absent game subfolder. Preserve existing files. |
| insufficient_space | Free disk space for the staged installation and retry. |
| update_required | Run update or repair, then launch again. |
| cancelled / network_error | Retry update when ready. |
| update_failed / launch_failed | Check access and disk space. Repair first. Do not disable verification. |

## Trust and limits

The signed envelope fields are `version`, `algorithm`, `keyId`, `payload` and `signature`. Use the bundled public key and key ID. Verify RSA-SHA256 over the exact bytes decoded from the unpadded base64url payload before inspecting JSON. Windows x64 is the default when platform is omitted. Linux requires linux-x64. File URLs must belong to the signed release and trusted origin. An object can redirect once to a scoped short-lived download grant. Do not log that URL or forward credentials.

The CLI and SDK run on Windows and Linux x64. They check file hashes and installation ownership and protect unmanaged files during staging. They cannot make an untrusted game safe. Close all tools that modify game files before updating. A game launched separately or one that closes inherited handles may be undetectable. Keep publisher secrets, signing keys and session credentials out of player installations and processes.
