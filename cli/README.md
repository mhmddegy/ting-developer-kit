# Ting Publisher CLI

Clone the [Ting Developer Kit](https://github.com/mhmddegy/ting-developer-kit) and build locally with Go 1.24 or newer. From the repository root, run `cd cli`, `go test -count=1 ./...` and `go install .`. Add the directory printed by `go env GOBIN` to PATH, or use the bin directory under `go env GOPATH` when GOBIN is empty. Check the installation with `ting-publisher --version`. You can also upload builds directly in [Ting Studio](https://ting.gg/studio).

## Language and output

Use `ting-publisher --locale ja publish --help` or set `TING_LOCALE`. The CLI also reads LC_ALL, LC_MESSAGES and LANG, in that order. English is the fallback. Help, progress and diagnostics support all ten languages (`en`, `de`, `es`, `it`, `ar`, `zh`, `ja`, `ko`, `fr`, `pl`). Command names, JSON keys and state identifiers are stable across locales.

| Language | Help | Guide | Before publishing |
| --- | --- | --- | --- |
| English | `ting-publisher -locale en --help` | [Guide](https://ting.gg/en/docs#cli) | Publish a dedicated Windows or Linux x64 build only. macOS is coming soon. Check every file, including hidden files. Remove source, `.git`, `.env` files and keys. Use unique printable ASCII paths of up to 240 characters, without links. |
| Deutsch | `ting-publisher -locale de --help` | [Anleitung](https://ting.gg/de/docs#cli) | Nur einen eigenen Ausgabeordner für Windows oder Linux x64 veröffentlichen. macOS folgt später. Auch versteckte Dateien prüfen. Quellcode, `.git`, `.env`-Dateien und Schlüssel entfernen. Eindeutige Pfade mit bis zu 240 druckbaren ASCII-Zeichen ohne Verknüpfungen verwenden. |
| Español | `ting-publisher -locale es --help` | [Guía](https://ting.gg/es/docs#cli) | Publica únicamente desde una carpeta exclusiva para Windows o Linux x64. macOS llegará más adelante. Revisa también los archivos ocultos. Retira el código fuente, `.git`, archivos `.env` y claves. Usa rutas únicas de hasta 240 caracteres ASCII imprimibles, sin enlaces. |
| Italiano | `ting-publisher -locale it --help` | [Guida](https://ting.gg/it/docs#cli) | Pubblica solo da una cartella dedicata a Windows o Linux x64. Il supporto per macOS arriverà in seguito. Controlla anche i file nascosti. Rimuovi sorgenti, `.git`, file `.env` e chiavi. Usa percorsi univoci fino a 240 caratteri ASCII stampabili, senza collegamenti. |
| العربية | `ting-publisher -locale ar --help` | [الدليل](https://ting.gg/ar/docs#cli) | انشر من مجلد مخصص لإصدار Windows أو Linux بمعمارية x64 فقط. يتوفر دعم macOS لاحقًا. راجع الملفات المخفية أيضًا وأزل الشفرة المصدرية و‎`.git` وملفات ‎`.env` والمفاتيح. استخدم مسارات فريدة من 240 حرف ASCII قابلًا للطباعة كحد أقصى، دون روابط. |
| 中文 | `ting-publisher -locale zh --help` | [指南](https://ting.gg/zh/docs#cli) | 仅从专用目录发布 Windows 或 Linux x64 版本。macOS 支持即将推出。检查所有文件，包括隐藏文件。移除源代码、`.git`、`.env` 文件和密钥。路径必须唯一，最多 240 个可打印 ASCII 字符，不得包含链接。 |
| 日本語 | `ting-publisher -locale ja --help` | [ガイド](https://ting.gg/ja/docs#cli) | Windows または Linux の x64 ビルド専用フォルダーから公開します。macOS は今後対応予定です。隠しファイルも確認し、ソース、`.git`、`.env` ファイル、鍵を除いてください。重複しない 240 文字以内の印字可能な ASCII パスを使い、リンクは含めません。 |
| 한국어 | `ting-publisher -locale ko --help` | [가이드](https://ting.gg/ko/docs#cli) | Windows 또는 Linux x64 전용 빌드 폴더에서만 게시하세요. macOS는 추후 지원 예정입니다. 숨김 파일까지 확인해 소스 코드, `.git`, `.env` 파일과 키를 제외하세요. 중복되지 않는 인쇄 가능한 ASCII 경로를 최대 240자로 지정하고 링크는 제외하세요. |
| Français | `ting-publisher -locale fr --help` | [Guide](https://ting.gg/fr/docs#cli) | Publiez uniquement depuis un dossier dédié Windows ou Linux x64. macOS arrivera prochainement. Vérifiez les fichiers cachés et supprimez les sources, `.git`, `.env` et clés. Utilisez des chemins ASCII imprimables uniques jusqu’à 240 caractères, sans liens. |
| Polski | `ting-publisher -locale pl --help` | [Przewodnik](https://ting.gg/pl/docs#cli) | Publikuj wyłącznie z dedykowanego katalogu dla Windows lub Linux x64. Wsparcie dla macOS pojawi się wkrótce. Sprawdź ukryte pliki i usuń źródła, `.git`, `.env` oraz klucze. Używaj unikalnych ścieżek ASCII do 240 znaków, bez dowiązań. |

Successful operations write JSON to stdout. Help and version write plain text and exit 0. Progress and errors go to stderr. Check the exit code before consuming stdout. A nonzero result means the command did not complete successfully. After a network interruption, inspect status before deciding whether to retry.

## Publish to test

Issue a token scoped to one game and channel in [Studio](https://ting.gg/studio?tab=developers). Supply it privately as TING_PUBLISHER_TOKEN from a credential manager or CI secret. Turn off shell tracing. The CLI reads one token line from stdin. Keep the value out of arguments, shared files, build folders and source control.

Set TING_GAME_ID to the game UUID. Generate one TING_REQUEST_ID UUID **per release** and persist it in the job for retries. Check the folder, target and executable before running one example. The default channel is test. Publishing to stable changes the player-facing release and requires a separate, explicitly authorized stable-channel operation.

### PowerShell on Windows

```powershell
$env:TING_PUBLISHER_TOKEN | ting-publisher publish -game $env:TING_GAME_ID -channel test -platform windows-x64 -request-id $env:TING_REQUEST_ID -release-name "v1.0.0" -dir ./build -executable Game.exe
if ($LASTEXITCODE -ne 0) { throw "Check the draft before retrying." }
```

### Bash on Linux

```bash
printf '%s\n' "$TING_PUBLISHER_TOKEN" | ting-publisher publish \
  -game "$TING_GAME_ID" -channel test -platform linux-x64 \
  -request-id "$TING_REQUEST_ID" -release-name "v1.0.0" \
  -dir ./build -executable Game.x86_64
```

### Bash or zsh on macOS

```bash
printf '%s\n' "$TING_PUBLISHER_TOKEN" | ting-publisher publish \
  -game "$TING_GAME_ID" -channel test -platform linux-x64 \
  -request-id "$TING_REQUEST_ID" -release-name "v1.0.0" \
  -dir ./build -executable Game.x86_64
```

macOS game publishing is coming soon. The CLI can run on a Mac to publish Windows and Linux builds. The platform default is `windows-x64`. The selected executable must have an x64 Windows PE or x64 Linux ELF header. Linux launch scripts need an absolute interpreter path on the first line. Check the architecture of the program started by a script yourself. The CLI inspects headers without executing the build. Set the target at creation. Use relative executable and working-directory paths within the build folder. The working directory defaults to `.`. Release names and notes allow 120 and 2,000 UTF-16 units respectively. The server checks the original platform, inventory, channel and metadata on reuse.

## Commands

Append `--help` to any command or action, for example `ting-publisher upload stage --help`. The default API origin is https://ting.gg. Use `-allow-loopback` only with local HTTP test fixtures.

| Command | Actions or purpose |
| --- | --- |
| publish | Scan, reuse verified content, upload missing files, seal and publish |
| draft | create, status, attach, seal, cancel, publish |
| upload | create, status, start, part, transfer, complete, reconcile, measure, cancel, finish, stage |
| promotion | create, status, start, copy, copy-all, complete, reconcile, measure, finalize, cancel, finish |
| prepare | Inspect paths and compute a SHA-256 inventory locally |
| unpack-zip | Extract a ZIP into a new directory. Inspect before publishing. Never publish an incomplete extraction. |
| multipart-plan | Calculate part boundaries from `-size` in bytes, optionally selecting a one-based `-part` |
| studio | Manage Ting Studio projects, `.tingstudio` packages, transactional `/operations`, scoped CSS, components, sandboxed widgets, previews, release preflight, and MCP config (`auth`, `projects`, `pull`, `push`, `ops`, `css`, `components`, `assets`, `widget`/`widgets`, `export`, `import`, `preview`, `release`, `mcp`) |

### Ting Studio CLI (`studio *`)

Authenticate using `TING_AGENT_TOKEN` (`ting_stu_...`) in the environment or via `-token-stdin` (1 line from stdin). Passing tokens as CLI flags (`-token`, `--token`) is explicitly rejected. `studio auth status` tests project-read access. There is no local login store or logout command. Remove the secret from the job environment after use and revoke it in Studio when access must end. `studio push` and `studio import` write draft revisions only.

```bash
# Supply TING_AGENT_TOKEN from a secret manager.
ting-publisher studio auth status
ting-publisher studio projects create -name "Aether Chronicles" -template mmorpg -default-locale en
ting-publisher studio projects get -project "$PROJECT_ID" -view summary
ting-publisher studio pull -project "$PROJECT_ID" -out ./launcher-design
ting-publisher studio push -project "$PROJECT_ID" -dir ./launcher-design -base-revision "$TING_REVISION" -dry-run
ting-publisher studio widget init -dir ./my-widget -slug server-ping -name "Server Ping"
ting-publisher studio widget validate -dir ./my-widget
ting-publisher studio mcp -print-config antigravity
```

Set `PROJECT_ID` to the created project ID and `TING_REVISION` to the summary's `currentRevision`. The optional push revision check runs before import. For a server-enforced revision check, use `studio ops apply` with `-base-revision`. Use `-template blank` for an empty design, or choose `rpg`, `mmorpg`, `fps`, `minecraft` or `scifi`. The global `-locale` selects CLI text. The create command's `-default-locale` selects the initial design language.

The Antigravity configuration uses the [official MCP archive](https://ting.gg/ting-gg-mcp-2.0.0.tgz) over stdio. Its `TING_API_ORIGIN` points to the selected API origin. Configure `TING_AGENT_TOKEN` through your client's secret storage and keep the printed placeholder out of requests.

## Recover an interrupted upload

Promotion retains a verified object. Only publication updates a release channel. Keep the build unchanged while it is being read. If interrupted, use the reported operation ID with `draft status`, `upload status` or `promotion status`, including the original game, channel and scoped token. Retry `publish` or `upload stage` with the same request ID, metadata and unchanged input. For a manual `upload transfer`, reuse the upload ID and original file.

The CLI checks storage before sending parts and checks again if a grant is busy or an acknowledgment is lost. A grant alone does not confirm receipt. An explicit part rejection stops the transfer even when storage lists the part. Inspect the upload status and resolve the mismatch before retrying. For a rate limit, wait for the reported delay. A `sent` result still requires server-side completion and measurement before promotion. Avoid concurrent jobs sharing one token.

`upload create` and `upload stage` accept `-estimated-mbps` or `-part-size-mib` (5–64). For slow links try `-concurrency 1` with `upload transfer` or `upload stage` (default 2, maximum 4). Progress, estimated speed and time remaining go to stderr.

## Limits

- The maximum build size depends on the plan. Indie allows 50 GB per build, Pro 100 GB and Studio 150 GB. Local inventory checks allow up to 10,000 entries including directories. Long paths can reach the signed manifest size limit earlier. The service enforces the plan and final manifest limits.
- Build paths use printable ASCII, up to 240 bytes per relative path. Avoid links, case collisions, Windows reserved names and trailing dots or spaces. Rename assets deliberately and update references before re-exporting.
- `prepare` defaults to 100 MiB, 1,000 files and 2,000 entries. Set `-max-bytes`, `-max-files` and `-max-entries` explicitly for larger inventories. ZIP defaults are 1 GiB each for the archive and extracted content, and 10,000 entries.
- Where offered, `-max-seconds` accepts 1–86,400. Defaults are 86,400 for publish, 21,600 for stage, transfer, part, copy-all and unpack-zip, and 900 for finish.
