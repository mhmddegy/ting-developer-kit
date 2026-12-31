package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"strconv"
	"strings"
)

// Order of language columns in publisherMessages.
var cliLocales = [...]string{"en", "de", "es", "it", "ar", "zh", "ja", "ko", "fr", "pl"}

type cliLanguage int

func (l cliLanguage) text(key string) string { return publisherMessages[key][l] }

func parseCLILanguage(s string) (cliLanguage, bool) {
	s = strings.ToLower(strings.TrimSpace(s))
	if cut := strings.IndexAny(s, "-_.@"); cut >= 0 {
		s = s[:cut]
	}
	for i, lang := range cliLocales {
		if s == lang {
			return cliLanguage(i), true
		}
	}
	return 0, false
}

func systemCLILanguage() cliLanguage {
	for _, name := range []string{"TING_LOCALE", "LC_ALL", "LC_MESSAGES", "LANG"} {
		if raw := os.Getenv(name); raw != "" {
			lang, _ := parseCLILanguage(raw)
			return lang
		}
	}
	return 0
}

var cliCommands = []string{"publish", "draft", "upload", "promotion", "prepare", "unpack-zip", "multipart-plan", "studio"}
var cliActions = map[string][]string{
	"draft":     {"create", "status", "attach", "seal", "cancel", "publish"},
	"upload":    {"create", "status", "start", "part", "transfer", "complete", "reconcile", "measure", "cancel", "finish", "stage"},
	"promotion": {"create", "status", "start", "copy", "copy-all", "complete", "reconcile", "measure", "finalize", "cancel", "finish"},
	"studio":    {"auth", "projects", "pull", "push", "ops", "css", "components", "assets", "widget", "widgets", "export", "import", "preview", "release", "mcp"},
}

const cliTarget = " -request-id UUID -dir DIR -executable PATH [-working-directory DIR] [-platform windows-x64|linux-x64] [-release-name TEXT] [-release-notes TEXT]"
const cliCommon = " -game UUID [-channel test|stable] [-base https://ting.gg] [-allow-loopback]"
const cliStudioCommon = " [-base https://ting.gg] [-token-stdin] [-allow-loopback]"

func cliOptions(command, action string) string {
	switch command {
	case "prepare":
		return " -dir DIR [-max-bytes 104857600] [-max-files 1000] [-max-entries 2000] [-progress]"
	case "unpack-zip":
		return " -archive ZIP -dest DIR [-max-archive-bytes 1073741824] [-max-extracted-bytes 1073741824] [-max-entries 10000] [-max-seconds 21600] [-progress]"
	case "multipart-plan":
		return " -size 1..150000000000 [-part N]"
	case "publish":
		return cliCommon + cliTarget + " [-max-seconds 86400]"
	case "draft":
		switch action {
		case "create":
			return cliCommon + cliTarget
		case "attach":
			return cliCommon + " -draft UUID -path PATH"
		}
	case "upload":
		switch action {
		case "stage":
			return cliCommon + " -request-id UUID -file PATH [-part-size-mib 5..64] [-estimated-mbps N] [-concurrency 1..4] [-max-seconds 21600]"
		case "create":
			return cliCommon + " -request-id UUID (-file PATH | -bytes N -sha256 HEX) [-part-size-mib 5..64] [-estimated-mbps N]"
		case "part":
			return cliCommon + " -upload UUID -file PATH -part N [-max-seconds 21600]"
		case "transfer":
			return cliCommon + " -upload UUID -file PATH [-concurrency 1..4] [-max-seconds 21600]"
		}
	case "promotion":
		switch action {
		case "create":
			return cliCommon + " -source UUID -request-id UUID"
		case "copy":
			return cliCommon + " -promotion UUID -part N"
		case "copy-all":
			return cliCommon + " -promotion UUID [-max-seconds 21600]"
		}
	case "studio":
		switch action {
		case "auth":
			return " status" + cliStudioCommon
		case "projects":
			return " <list|create|get|validate>" + cliStudioCommon + " [-project UUID] [-name TEXT] [-template rpg|mmorpg|fps|minecraft|scifi|blank] [-default-locale " + strings.Join(cliLocales[:], "|") + "] [-view summary|full|page] [-file PATH]"
		case "pull":
			return " -project UUID -out DIR [-revision UUID]" + cliStudioCommon
		case "push":
			return " -project UUID -dir DIR [-base-revision N] [-dry-run] [-summary TEXT]" + cliStudioCommon
		case "ops":
			return " apply -project UUID -file OPS.json [-base-revision N] [-idempotency-key KEY] [-dry-run]" + cliStudioCommon
		case "css":
			return " <compile|validate> (-file FILE | -project UUID) [-scope ID] [-offline]" + cliStudioCommon
		case "components":
			return " <list|validate> [-scope all|workspace|builtin] [-file COMPONENT.json]" + cliStudioCommon
		case "assets":
			return " list -project UUID" + cliStudioCommon
		case "widget", "widgets":
			return " <init|create|list|validate|package|push> [-dir DIR] [-slug SLUG] [-name TEXT] [-out ZIP] [-project UUID] [-widget ID] [-remote]" + cliStudioCommon
		case "export":
			return " -project UUID -out FILE [-format tingstudio|tingdesign|json] [-revision UUID]" + cliStudioCommon
		case "import":
			return " -file ARCHIVE [-project UUID | -new-project NAME] [-inspect-only]" + cliStudioCommon
		case "preview":
			return " -project UUID [-revision UUID] [-locale en|de|es|it|ar|zh|ja|ko|fr|pl] [-ttl-minutes 30]" + cliStudioCommon
		case "release":
			return " preflight -project UUID" + cliStudioCommon
		case "mcp":
			return " [-print-config antigravity|claude|chatgpt|grok] [-origin https://ting.gg]"
		}
	}
	opts := cliCommon + " -" + command + " UUID"
	if action == "finish" {
		opts += " [-max-seconds 900]"
	}
	return opts
}

func (l cliLanguage) help(out io.Writer, command, action string) {
	fmt.Fprintln(out, l.text("usage"))
	if command == "" {
		fmt.Fprintf(out, "  ting-publisher [-locale %s] [--help | --version]\n", strings.Join(cliLocales[:], "|"))
		for _, name := range cliCommands {
			fmt.Fprintf(out, "  %-18s %s\n", name, l.text(name))
		}
		fmt.Fprintln(out, "  ting-publisher publish --help")
		fmt.Fprintln(out, "  ting-publisher studio --help")
		return
	}
	fmt.Fprintln(out, l.text(command))
	if actions := cliActions[command]; len(actions) > 0 && action == "" {
		for _, name := range actions {
			fmt.Fprintf(out, "  %-12s %s\n", name, l.text(name))
		}
		fmt.Fprintf(out, "  ting-publisher %s %s --help\n", command, actions[0])
		return
	}
	path := command
	if action != "" {
		path += " " + action
		fmt.Fprintln(out, l.text(action))
	}
	fmt.Fprintln(out, "  ting-publisher "+path+cliOptions(command, action))
	if command == "studio" {
		if action != "mcp" {
			fmt.Fprintln(out, l.text("studioAuth"))
		}
		if action == "push" || action == "import" {
			fmt.Fprintln(out, l.text("studioDraftOnly"))
		}
		return
	}
	if command == "publish" || action != "" {
		fmt.Fprintln(out, l.text("auth"))
	}
	if command == "publish" || action == "publish" {
		fmt.Fprintln(out, l.text("live"))
	}
	if action == "transfer" {
		fmt.Fprintln(out, l.text("transferRetry"))
	} else if command == "publish" || action == "create" || action == "stage" {
		fmt.Fprintln(out, l.text("resume"))
	}
	if command == "publish" || command == "draft" && action == "create" {
		fmt.Fprintln(out, l.text("name"), "· -release-name 1–120 · -release-notes 0–2000 · UTF-16")
	}
	if command == "publish" || command == "prepare" || command == "unpack-zip" || command == "draft" {
		fmt.Fprintln(out, l.text("path"))
	}
	if command == "prepare" || command == "publish" || command == "draft" && action == "create" {
		fmt.Fprintln(out, l.text("limit"), "150 GB · 10000 ·", l.text("budget"))
	}
}

func cliHelpFlag(arg string) bool { return arg == "--help" || arg == "-h" || arg == "-help" }
func cliContains(items []string, value string) bool {
	for _, item := range items {
		if item == value {
			return true
		}
	}
	return false
}

func runCLI(args []string, in io.Reader, out, diagnostic io.Writer) int {
	l := systemCLILanguage()
	if len(args) > 0 {
		name, value, inline := strings.Cut(args[0], "=")
		if name == "--locale" || name == "-locale" {
			args = args[1:]
			if !inline && len(args) > 0 {
				value = args[0]
				args = args[1:]
			}
			language, ok := parseCLILanguage(value)
			if !ok {
				fmt.Fprintln(diagnostic, "[LOCALE]", l.text("usage"), "-locale", strings.Join(cliLocales[:], "|"))
				return 2
			}
			l = language
		}
	}
	if len(args) == 1 && (args[0] == "--version" || args[0] == "-version") {
		fmt.Fprintln(out, "ting-publisher 1.0.0")
		return 0
	}
	if len(args) > 0 && (args[0] == "help" || cliHelpFlag(args[0])) {
		args = append(append([]string{}, args[1:]...), "--help")
	}
	if len(args) == 1 && cliHelpFlag(args[0]) {
		l.help(out, "", "")
		return 0
	}
	if len(args) == 0 || !cliContains(cliCommands, args[0]) {
		l.help(diagnostic, "", "")
		return 2
	}
	command, action, n := args[0], "", 1
	if actions := cliActions[command]; len(actions) > 0 {
		if len(args) == 2 && cliHelpFlag(args[1]) {
			l.help(out, command, "")
			return 0
		}
		if len(args) < 2 || !cliContains(actions, args[1]) {
			l.help(diagnostic, command, "")
			return 2
		}
		action, n = args[1], 2
	}
	if len(args) == n+1 && cliHelpFlag(args[n]) {
		l.help(out, command, action)
		return 0
	}
	if command == "studio" && len(args) > n && cliHelpFlag(args[len(args)-1]) {
		l.help(out, command, action)
		return 0
	}
	err := runWithDiagnostics(args, in, out, cliProgress{l, diagnostic})
	if err == nil {
		return 0
	}
	l.diagnose(err, command, action, diagnostic)
	return 1
}

// Only controlled labels, counters and validated identifiers cross the CLI
// boundary. Parser diagnostics may include user input and are never replayed.
type cliProgress struct {
	l   cliLanguage
	out io.Writer
}

var cliProgressID = regexp.MustCompile("^(Draft|Upload|Promotion): ([0-9a-fA-F-]{36})(;|$)")
var cliProgressState = regexp.MustCompile("^(Upload|Promotion) state: ([a-z_-]{1,40})$")
var cliProgressBytes = regexp.MustCompile("^(Hashed|Extracting|Read for transfer) (?:.*: )?([0-9]+) / ([0-9]+) bytes")
var cliProgressPart = regexp.MustCompile("^(Storage accepted|Copy) part ([0-9]+/[0-9]+)")
var cliProgressVerified = regexp.MustCompile(`^Verified part ([0-9]+/[0-9]+) \(([0-9]+\.[0-9]% · [0-9]+\.[0-9]{2} MiB/s) · ETA ([0-9]+s)\)$`)
var cliProgressReconciled = regexp.MustCompile(`^Reconciled ([0-9]+/[0-9]+) already-uploaded`)

func (p cliProgress) Write(data []byte) (int, error) {
	line := strings.TrimSpace(string(data))
	var msg string
	if m := cliProgressID.FindStringSubmatch(line); m != nil && uploadID.MatchString(m[2]) {
		msg = p.l.text("opID") + " (" + strings.ToLower(m[1]) + ") " + m[2]
		if m[1] != "Promotion" {
			msg += " · " + p.l.text("resume")
		}
	} else if m := cliProgressState.FindStringSubmatch(line); m != nil {
		msg = p.l.text("state") + " (" + strings.ToLower(m[1]) + ") " + m[2]
	} else if m := cliProgressBytes.FindStringSubmatch(line); m != nil {
		key := "reading"
		if m[1] == "Hashed" {
			key = "hashed"
		} else if m[1] == "Extracting" {
			key = "extract"
		}
		msg = p.l.text(key) + " " + m[2] + " / " + m[3] + " B"
	} else if m := cliProgressVerified.FindStringSubmatch(line); m != nil {
		msg = p.l.text("accepted") + " " + m[1] + " · " + m[2] + " · ~" + m[3]
	} else if m := cliProgressReconciled.FindStringSubmatch(line); m != nil {
		msg = p.l.text("accepted") + " " + m[1]
	} else if m := cliProgressPart.FindStringSubmatch(line); m != nil {
		key := "accepted"
		if m[1] == "Copy" {
			key = "copied"
		}
		msg = p.l.text(key) + " " + m[2]
	}
	if msg != "" {
		if _, err := fmt.Fprintln(p.out, redactStudioSecrets(msg)); err != nil {
			return 0, err
		}
	}
	return len(data), nil
}

var cliHTTP = regexp.MustCompile("(?:publisher request returned HTTP |storage rejected part \\(HTTP )([1-5][0-9]{2})")
var cliWait = regexp.MustCompile("retry after ([0-9]{1,3}) seconds")
var cliCount = regexp.MustCompile("manifest size limit at file ([0-9]+)")

func (l cliLanguage) diagnose(err error, command, action string, out io.Writer) {
	value := redactStudioSecrets(err.Error())
	var blocked privatePath
	var apiErr *studioAPIError
	code, key, detail := "FAILED", "failed", ""
	switch {
	case errors.Is(err, errStudioTokenFlag):
		code, key = "TOKEN_FLAG", "studioTokenFlag"
	case errors.Is(err, errStudioToken):
		code, key = "TOKEN", "studioToken"
	case errors.As(err, &apiErr):
		status := strconv.Itoa(apiErr.Status)
		switch apiErr.Status {
		case 202:
			code, key = "APPROVAL_REQUIRED", "approvalRequired"
		case 401:
			code, key = "HTTP 401", "studioToken"
		case 402:
			code, key = "HTTP 402", "subscription"
		case 403, 404:
			code, key = "HTTP "+status, "access"
		case 409:
			code, key = "HTTP 409", "conflict"
		case 422:
			code, key = "HTTP 422", "validationFailed"
		case 429:
			code, key = "HTTP 429", "rate"
		default:
			code, key = "HTTP "+status, "inspect"
		}
	case errors.As(err, &blocked):
		code, key, detail = "PRIVATE_FILE", "privateFile", string(blocked)
	case errors.Is(err, errTarget):
		code, key = "PLATFORM", "targetMismatch"
	case strings.HasPrefix(value, "partial extraction"):
		code, key = "PARTIAL", "partial"
	case strings.Contains(value, "interrupted") || strings.Contains(value, "timed out") || strings.Contains(value, "deadline exceeded") || strings.Contains(value, "context canceled"):
		code, key, detail = "TIMEOUT", "timeout", l.text("inspect")
	case strings.Contains(value, "publisher rate limited"):
		code, key, detail = "RATE_LIMIT", "rate", l.text("inspect")
		if m := cliWait.FindStringSubmatch(value); m != nil {
			detail += " " + m[1] + " s"
		}
	case cliHTTP.MatchString(value):
		status := cliHTTP.FindStringSubmatch(value)[1]
		code, key = "HTTP "+status, "inspect"
		switch status {
		case "401", "403", "404":
			key = "access"
		case "402":
			key = "subscription"
		case "409":
			key = "conflict"
		case "400":
			key = "input"
		case "429":
			key = "rate"
		}
	case strings.Contains(value, "publisher token"):
		code, key = "TOKEN", "token"
	case strings.Contains(value, "validation failed"):
		code, key = "VALIDATION", "validationFailed"
	case strings.HasPrefix(value, "inventory exceeds signed manifest"):
		code, key = "MANIFEST", "manifest"
		if m := cliCount.FindStringSubmatch(value); m != nil {
			detail = "#" + m[1]
		}
	case strings.HasPrefix(value, "release-name"), strings.HasPrefix(value, "release-notes"):
		code, key, detail = "METADATA", "name", "-release-name 1–120 · -release-notes 0–2000 · UTF-16"
	case strings.Contains(value, "macOS support is coming soon"):
		code, key, detail = "PLATFORM_COMING_SOON", "input", [...]string{"macOS · Coming soon", "macOS · Demnächst", "macOS · Próximamente", "macOS · In arrivo", "macOS · قريبًا", "macOS · 即将推出", "macOS · 近日公開", "macOS · 출시 예정", "macOS · Bientôt disponible", "macOS · Wkrótce"}[l]
	case strings.HasPrefix(value, "platform must"):
		code, key, detail = "PLATFORM", "input", "-platform windows-x64|linux-x64"
	case strings.HasPrefix(value, "max-seconds"):
		code, key, detail = "DEADLINE", "input", "-max-seconds 1..86400"
	case strings.Contains(value, "multipart size"):
		code, key, detail = "SIZE", "limit", "1..150000000000 B (150 GB)"
	case strings.Contains(value, "part number outside"):
		code, key = "PART", "plan"
	case strings.Contains(value, "entry limit") || strings.Contains(value, "count limit") || strings.Contains(value, "byte limit") || strings.Contains(value, "metadata limit") || strings.Contains(value, "limits exceed"):
		code, key = "LIMIT", "limit"
	case strings.HasPrefix(value, "unsupported filename"):
		code, key = "PATH", "path"
	case strings.Contains(value, "collision") || strings.HasPrefix(value, "unsafe Windows path") || strings.HasPrefix(value, "link or reparse"):
		code, key, detail = "PATH", "unsafe", l.text("path")
	case strings.HasPrefix(value, "root must") || strings.HasPrefix(value, "folder contains"):
		code, key = "FOLDER", "folder"
	case strings.HasPrefix(value, "executable must") || strings.HasPrefix(value, "working directory must"):
		code, key = "EXECUTABLE", "exe"
	case strings.Contains(value, "ZIP") || strings.HasPrefix(value, "destination must") || strings.HasPrefix(value, "archive "):
		code, key = "ZIP", "zip"
	case strings.Contains(value, "outcome") || strings.Contains(value, "response") || strings.Contains(value, "inspect") || strings.Contains(value, "measurement") || strings.Contains(value, "state "):
		code, key, detail = "STATE", "unknown", l.text("inspect")
	case strings.Contains(value, "source") || strings.Contains(value, "file changed") || strings.HasPrefix(value, "non-regular") || errors.Is(err, os.ErrNotExist):
		code, key = "SOURCE", "source"
	case strings.HasPrefix(value, "provide") || strings.Contains(value, "flag") || strings.Contains(value, "requires") || strings.Contains(value, "only accepted") || strings.Contains(value, "origin") || strings.HasPrefix(value, "create accepts") || strings.HasPrefix(value, "unexpected positional"):
		code, key = "INPUT", "input"
	}
	msg := "[" + code + "] " + l.text(key)
	if detail != "" {
		msg += " " + redactStudioSecrets(detail)
	}
	fmt.Fprintln(out, redactStudioSecrets(msg))
	if key == "input" || key == "limit" || key == "failed" {
		hint := "ting-publisher " + command
		if action != "" {
			hint += " " + action
		}
		fmt.Fprintln(out, hint+" --help")
	}
}

// Columns: en, de, es, it, ar, zh, ja, ko, fr, pl
var publisherMessages = map[string][10]string{
	"transferRetry": {
		"Retry with the same -upload ID and unchanged file. Confirmed parts are skipped.",
		"Dieselbe -upload-ID und unveränderte Datei verwenden. Bestätigte Teile werden übersprungen.",
		"Reintenta con el mismo ID de -upload y el archivo original. Se omiten las partes confirmadas.",
		"Riusa lo stesso ID di -upload e il file invariato. Le parti confermate vengono saltate.",
		"أعد المحاولة بمعرّف -upload نفسه والملف الأصلي. سيتم تخطي الأجزاء المؤكدة.",
		"使用相同的 -upload ID 和原文件重试。已确认的分片将被跳过。",
		"同じ -upload ID と元のファイルで再試行します。確認済みのパートはスキップします。",
		"같은 -upload ID와 원본 파일로 다시 시도하세요. 확인된 파트는 건너뜁니다.",
		"Réessayez avec le même identifiant -upload et le fichier inchangé. Les parties confirmées sont ignorées.",
		"Ponów z tym samym identyfikatorem -upload i niezmienionym plikiem. Potwierdzone części zostaną pominięte.",
	},
	"privateFile": {
		"Use a separate build folder. Remove private or project files matching",
		"Separaten Build-Ordner verwenden und private oder Projektdateien entfernen.",
		"Usa una carpeta de compilación exclusiva. Retira los archivos privados o del proyecto.",
		"Usa una cartella di build dedicata. Rimuovi i file privati o di progetto.",
		"استخدم مجلد بناء منفصلًا وأزل الملفات الخاصة وملفات المشروع المطابقة للنمط",
		"请使用单独的构建目录，并移除匹配的私密文件或项目文件。",
		"専用のビルドフォルダーを使用し、該当する機密ファイルやプロジェクトファイルを除いてください。",
		"별도 빌드 폴더에서 해당 비공개 파일이나 프로젝트 파일을 제외하세요.",
		"Utilisez un dossier de build dédié. Supprimez les fichiers privés ou de projet correspondants",
		"Użyj osobnego katalogu kompilacji. Usuń pliki prywatne lub projektowe pasujące do",
	},
	"targetMismatch": {
		"Choose a Windows x64 executable or a Linux x64 binary or launcher script for this target.",
		"Für das Ziel eine Windows-x64- oder Linux-x64-Datei bzw. ein Linux-Startskript wählen.",
		"Elige un ejecutable de Windows x64 o un binario o script de inicio de Linux x64 según el destino.",
		"Scegli un eseguibile Windows x64 o un binario o script di avvio Linux x64 per la destinazione.",
		"اختر ملفًا تنفيذيًا لنظام Windows x64 أو ملفًا ثنائيًا أو برنامج تشغيل نصي لنظام Linux x64 حسب المنصة.",
		"请为目标平台选择 Windows x64 可执行文件或 Linux x64 二进制文件或启动脚本。",
		"対象に合う Windows x64 実行ファイルか、Linux x64 バイナリまたは起動スクリプトを選択してください。",
		"대상에 맞는 Windows x64 실행 파일 또는 Linux x64 바이너리나 실행 스크립트를 선택하세요.",
		"Choisissez un exécutable Windows x64 ou un binaire/script de lancement Linux x64 pour cette cible.",
		"Wybierz plik wykonywalny Windows x64 albo binarny plik lub skrypt startowy Linux x64 dla tego celu.",
	},
	"usage": {
		"Usage", "Aufruf", "Uso", "Uso", "الاستخدام", "用法", "使い方", "사용법", "Utilisation", "Użycie",
	},
	"publish": {
		"Publish a build to the selected channel",
		"Build im gewählten Kanal veröffentlichen",
		"Publicar una compilación en el canal elegido",
		"Pubblica una build sul canale scelto",
		"نشر إصدار في القناة المختارة",
		"发布构建到所选渠道",
		"選択したチャンネルにビルドを公開",
		"선택한 채널에 빌드 게시",
		"Publier une version sur le canal sélectionné",
		"Opublikuj kompilację na wybranym kanale",
	},
	"draft": {
		"Manage release drafts",
		"Release-Entwürfe verwalten",
		"Gestionar borradores de versiones",
		"Gestisci bozze di rilascio",
		"إدارة مسودات الإصدارات",
		"管理发布草稿",
		"リリースの下書きを管理",
		"릴리스 초안 관리",
		"Gérer les brouillons de version",
		"Zarządzaj wersjami roboczymi wydań",
	},
	"upload": {
		"Stage a single file",
		"Eine Datei bereitstellen",
		"Preparar un archivo",
		"Prepara un file",
		"تجهيز ملف واحد",
		"暂存单个文件",
		"ファイルを一時保存",
		"파일 하나 임시 업로드",
		"Préparer un fichier unique",
		"Prześlij pojedynczy plik",
	},
	"promotion": {
		"Retain verified content without publishing",
		"Geprüfte Inhalte ohne Veröffentlichung übernehmen",
		"Conservar contenido verificado sin publicarlo",
		"Conserva i contenuti verificati senza pubblicarli",
		"الاحتفاظ بالمحتوى المتحقق منه دون نشره",
		"保存已验证内容，不发布版本",
		"検証済みの内容を公開せずに保存",
		"게시하지 않고 검증된 콘텐츠 보관",
		"Conserver du contenu vérifié sans le publier",
		"Zachowaj zweryfikowaną zawartość bez publikowania",
	},
	"prepare": {
		"Check and hash files locally",
		"Dateien lokal prüfen und Hashwerte berechnen",
		"Verificar archivos y calcular hashes locales",
		"Verifica i file e calcola gli hash locali",
		"فحص الملفات وحساب البصمات محليًا",
		"在本地检查文件并计算哈希值",
		"ローカルでファイルを検査しハッシュを計算",
		"로컬에서 파일 검사 및 해시 계산",
		"Vérifier et hacher les fichiers localement",
		"Sprawdź pliki i oblicz sumy kontrolne lokalnie",
	},
	"unpack-zip": {
		"Extract a ZIP to a new directory",
		"ZIP in neues Verzeichnis entpacken",
		"Extraer un ZIP en una carpeta nueva",
		"Estrai uno ZIP in una nuova cartella",
		"فك أرشيف ZIP في مجلد جديد",
		"将 ZIP 解压到新目录",
		"新規フォルダーに ZIP を展開",
		"새 폴더에 ZIP 압축 해제",
		"Extraire une archive ZIP dans un nouveau dossier",
		"Rozpakuj archiwum ZIP do nowego katalogu",
	},
	"multipart-plan": {
		"Calculate parts by byte size",
		"Teile anhand der Bytezahl berechnen",
		"Calcular partes por tamaño en bytes",
		"Calcola le parti in base ai byte",
		"حساب الأجزاء حسب الحجم بالبايت",
		"按字节数计算分片",
		"バイト数から分割方法を計算",
		"바이트 크기로 파트 계산",
		"Calculer les parties selon la taille en octets",
		"Oblicz części na podstawie rozmiaru w bajtach",
	},
	"studio": {
		"Manage Ting Studio projects, packages, CSS, widgets, and AI tooling",
		"Ting Studio-Projekte, Pakete, CSS, Widgets und KI-Werkzeuge verwalten",
		"Gestionar proyectos, paquetes, CSS, widgets y herramientas de IA de Ting Studio",
		"Gestisci progetti, pacchetti, CSS, widget e strumenti IA di Ting Studio",
		"إدارة مشاريع Ting Studio والحزم وCSS والودجات وأدوات الذكاء الاصطناعي",
		"管理 Ting Studio 项目、包、CSS、微件和 AI 工具",
		"Ting Studio のプロジェクト、パッケージ、CSS、ウィジェット、AI ツールを管理",
		"Ting Studio 프로젝트, 패키지, CSS, 위젯 및 AI 도구 관리",
		"Gérer les projets, paquets, CSS, widgets et outils IA de Ting Studio",
		"Zarządzaj projektami, pakietami, CSS, widżetami i narzędziami AI Ting Studio",
	},
	"create": {
		"Create or reuse", "Erstellen oder wiederverwenden", "Crear o reutilizar", "Crea o riutilizza", "إنشاء أو إعادة استخدام", "创建或复用", "作成または再利用", "생성 또는 재사용", "Créer ou réutiliser", "Utwórz lub użyj ponownie",
	},
	"status": {
		"Inspect state", "Status prüfen", "Consultar estado", "Controlla lo stato", "فحص الحالة", "查看状态", "状態を確認", "상태 확인", "Vérifier l’état", "Sprawdź stan",
	},
	"attach": {
		"Attach a verified file", "Geprüfte Datei zuordnen", "Adjuntar archivo verificado", "Allega file verificato", "إرفاق ملف متحقق منه", "关联已验证文件", "検証済みファイルを関連付け", "검증된 파일 연결", "Joindre un fichier vérifié", "Dołącz zweryfikowany plik",
	},
	"seal": {
		"Seal the draft", "Entwurf abschließen", "Cerrar el borrador", "Chiudi la bozza", "إقفال المسودة", "封存草稿", "下書きを確定", "초안 확정", "Sceller le brouillon", "Zamknij wersję roboczą",
	},
	"cancel": {
		"Cancel", "Abbrechen", "Cancelar", "Annulla", "إلغاء", "取消", "キャンセル", "취소", "Annuler", "Anuluj",
	},
	"start": {
		"Start", "Starten", "Iniciar", "Avvia", "بدء", "开始", "開始", "시작", "Démarrer", "Rozpocznij",
	},
	"part": {
		"Send one part", "Einen Teil senden", "Enviar una parte", "Invia una parte", "إرسال جزء", "发送一个分片", "一つのパートを送信", "한 파트 전송", "Envoyer une partie", "Wyślij jedną część",
	},
	"transfer": {
		"Send missing parts", "Fehlende Teile senden", "Enviar las partes pendientes", "Invia le parti mancanti", "إرسال الأجزاء الناقصة", "发送缺失分片", "未送信のパートを送信", "누락된 파트 전송", "Envoyer les parties manquantes", "Wyślij brakujące części",
	},
	"complete": {
		"Complete transfer", "Übertragung abschließen", "Completar transferencia", "Completa trasferimento", "إكمال النقل", "完成传输", "転送を完了", "전송 완료", "Terminer le transfert", "Zakończ transfer",
	},
	"reconcile": {
		"Recheck completion", "Abschluss erneut prüfen", "Verificar finalización", "Ricontrolla il completamento", "إعادة التحقق من الاكتمال", "重新核对完成状态", "完了状態を再確認", "완료 상태 재확인", "Revérifier la finalisation", "Ponownie sprawdź ukończenie",
	},
	"measure": {
		"Request integrity verification", "Integritätsprüfung anfordern", "Solicitar verificación de integridad", "Richiedi verifica integrità", "طلب التحقق من سلامة البيانات", "请求完整性验证", "整合性検証を依頼", "무결성 검증 요청", "Demander une vérification d’intégrité", "Zleć weryfikację integralności",
	},
	"finish": {
		"Wait for verified completion", "Auf bestätigten Abschluss warten", "Esperar la verificación final", "Attendi la verifica finale", "انتظار اكتمال التحقق", "等待验证完成", "検証完了まで待機", "검증 완료까지 대기", "Attendre la vérification finale", "Poczekaj na zweryfikowane ukończenie",
	},
	"stage": {
		"Upload and verify", "Hochladen und prüfen", "Subir y verificar", "Carica e verifica", "رفع وتحقق", "上传并验证", "アップロードして検証", "업로드 및 검증", "Téléverser et vérifier", "Prześlij i zweryfikuj",
	},
	"copy": {
		"Copy one part", "Einen Teil kopieren", "Copiar una parte", "Copia una parte", "نسخ جزء", "复制一个分片", "一つのパートをコピー", "한 파트 복사", "Copier une partie", "Skopiuj jedną część",
	},
	"copy-all": {
		"Copy remaining parts", "Übrige Teile kopieren", "Copiar partes restantes", "Copia le parti rimanenti", "نسخ الأجزاء المتبقية", "复制剩余分片", "残りのパートをコピー", "남은 파트 복사", "Copier les parties restantes", "Skopiuj pozostałe części",
	},
	"finalize": {
		"Finalize verified content", "Geprüfte Inhalte übernehmen", "Confirmar contenido verificado", "Conferma contenuto verificato", "اعتماد المحتوى المتحقق منه", "确认已验证内容", "検証済みコンテンツを確定", "검증된 콘텐츠 확정", "Finaliser le contenu vérifié", "Zatwierdź zweryfikowaną zawartość",
	},
	"auth": {
		"Read a scoped token from stdin. Check game and channel.",
		"Token über stdin einlesen. Spiel und Kanal prüfen.",
		"Leer el token por stdin. Comprueba el juego y el canal.",
		"Leggi il token da stdin. Verifica gioco e canale.",
		"اقرأ رمزًا مقيّدًا من stdin وتحقق من اللعبة والقناة.",
		"从 stdin 读取限定令牌，请核对游戏和渠道。",
		"対象を限定したトークンを stdin から読み込みます。ゲームとチャンネルを確認してください。",
		"stdin에서 범위가 지정된 토큰을 읽습니다. 게임과 채널을 확인하세요.",
		"Lisez un jeton ciblé depuis stdin. Vérifiez le jeu et le canal.",
		"Odczytaj token z ograniczonym zakresem ze standardowego wejścia. Sprawdź grę i kanał.",
	},
	"projects": {
		"List, create, inspect, and validate Ting Studio projects",
		"Ting Studio-Projekte auflisten, erstellen, prüfen und validieren",
		"Listar, crear, inspeccionar y validar proyectos de Ting Studio",
		"Elenca, crea, ispeziona e convalida i progetti Ting Studio",
		"عرض وإنشاء وفحص والتحقق من مشاريع Ting Studio",
		"列出、创建、查看和验证 Ting Studio 项目",
		"Ting Studio プロジェクトの一覧・作成・取得・検証",
		"Ting Studio 프로젝트 조회, 생성, 확인 및 검증",
		"Lister, créer, consulter et valider des projets Ting Studio",
		"Wyświetlaj, twórz, przeglądaj i waliduj projekty Ting Studio",
	},
	"pull": {
		"Download and unpack a .tingstudio project package into a local folder",
		"Ein .tingstudio-Paket herunterladen und lokal entpacken",
		"Descargar y descomprimir un paquete .tingstudio en una carpeta local",
		"Scarica ed estrai un pacchetto .tingstudio in una cartella locale",
		"تنزيل حزمة .tingstudio وفكها في مجلد محلي",
		"下载并将 .tingstudio 项目包解压到本地目录",
		".tingstudio パッケージをダウンロードしてローカルフォルダーに展開",
		".tingstudio 패키지를 다운로드하여 로컬 폴더에 압축 해제",
		"Télécharger et extraire un paquet .tingstudio dans un dossier local",
		"Pobierz i rozpakuj pakiet .tingstudio do lokalnego katalogu",
	},
	"push": {
		"Push local project edits as a draft revision (never auto-activates live)",
		"Lokale Projektänderungen als Entwurf senden (aktiviert nie automatisch live)",
		"Enviar cambios locales como borrador (nunca activa en producción automáticamente)",
		"Invia modifiche locali come bozza (non attiva mai in produzione automaticamente)",
		"دفع التعديلات المحلية كمسودة مراجعة (لا يتم التفعيل المباشر تلقائيًا أبدًا)",
		"将本地修改推送为草稿版本（永不自动上线激活）",
		"ローカル変更を下書きリビジョンとして送信（本番へ自動公開しません）",
		"로컬 변경 사항을 초안 리비전으로 푸시 (라이브 자동 활성화 없음)",
		"Envoyer les modifications locales en tant que brouillon (sans activation en direct)",
		"Wyślij lokalne zmiany jako wersję roboczą (nigdy nie aktywuje automatycznie na żywo)",
	},
	"ops": {
		"Apply transactional design operation batches",
		"Transaktionale Design-Operationspakete anwenden",
		"Aplicar lotes transaccionales de operaciones de diseño",
		"Applica batch transazionali di operazioni di design",
		"تطبيق دفعات عمليات التصميم المعاملاتية",
		"应用事务性设计操作批次",
		"トランザクション設計操作バッチを適用",
		"트랜잭션 디자인 작업 배치 적용",
		"Appliquer des lots transactionnels d’opérations de design",
		"Zastosuj transakcyjne partie operacji projektowych",
	},
	"css": {
		"Compile and validate scoped Ting Studio CSS",
		"Geltungsbereichs-CSS für Ting Studio kompilieren und prüfen",
		"Compilar y validar CSS con ámbito de Ting Studio",
		"Compila e convalida CSS con ambito di Ting Studio",
		"ترجمة والتحقق من CSS المقيّد لـ Ting Studio",
		"编译并验证 Ting Studio 作用域 CSS",
		"Ting Studio のスコープ付き CSS をコンパイルおよび検証",
		"Ting Studio 범위 지정 CSS 컴파일 및 검증",
		"Compiler et valider le CSS isolé de Ting Studio",
		"Kompiluj i waliduj izolowany CSS Ting Studio",
	},
	"components": {
		"List workspace components and validate local component definitions",
		"Arbeitsbereichskomponenten auflisten und lokale Definitionen prüfen",
		"Listar componentes del espacio de trabajo y validar definiciones locales",
		"Elenca i componenti dello spazio di lavoro e convalida le definizioni locali",
		"عرض مكونات مساحة العمل والتحقق من التعريفات المحلية",
		"列出工作区组件并验证本地组件定义",
		"ワークスペースコンポーネント一覧表示とローカル定義検証",
		"워크스페이스 컴포넌트 목록 조회 및 로컬 정의 검증",
		"Lister les composants de l’espace et valider les définitions locales",
		"Wyświetl komponenty przestrzeni roboczej i waliduj lokalne definicje",
	},
	"assets": {
		"List verified project assets",
		"Verifizierte Projekt-Assets auflisten",
		"Listar activos verificados del proyecto",
		"Elenca le risorse verificate del progetto",
		"عرض الأصول المتحقق منها للمشروع",
		"列出已验证的项目资源",
		"検証済みプロジェクトアセットを一覧表示",
		"검증된 프로젝트 에셋 목록 조회",
		"Lister les ressources vérifiées du projet",
		"Wyświetl zweryfikowane zasoby projektu",
	},
	"widget": {
		"Scaffold, validate, package, and push sandboxed custom widgets",
		"Benutzerdefinierte Sandbox-Widgets erstellen, prüfen, packen und senden",
		"Crear, validar, empaquetar y enviar widgets personalizados en entorno aislado",
		"Crea, convalida, impacchetta e invia widget personalizzati in sandbox",
		"إنشاء والتحقق من وحزم ودفع الودجات المخصصة المعزولة",
		"脚手架创建、验证、打包并推送沙盒自定义微件",
		"サンドボックス化されたカスタムウィジェットの作成・検証・パッケージ・送信",
		"샌드박스 사용자 지정 위젯 생성, 검증, 패키징 및 푸시",
		"Créer, valider, empaqueter et envoyer des widgets personnalisés isolés",
		"Twórz, waliduj, pakuj i wysyłaj izolowane widżety niestandardowe",
	},
	"widgets": {
		"List, scaffold, validate, package, and push sandboxed custom widgets",
		"Sandbox-Widgets auflisten, erstellen, prüfen, packen und senden",
		"Listar, crear, validar, empaquetar y enviar widgets personalizados aislados",
		"Elenca, crea, convalida, impacchetta e invia widget personalizzati in sandbox",
		"عرض وإنشاء والتحقق من وحزم ودفع الودجات المخصصة المعزولة",
		"列出、创建、验证、打包并推送沙盒自定义微件",
		"サンドボックスウィジェットの一覧・作成・検証・パッケージ・送信",
		"샌드박스 위젯 조회, 생성, 검증, 패키징 및 푸시",
		"Lister, créer, valider, empaqueter et envoyer des widgets personnalisés isolés",
		"Wyświetlaj, twórz, waliduj, pakuj i wysyłaj izolowane widżety niestandardowe",
	},
	"export": {
		"Export a project as .tingstudio, .tingdesign, or JSON",
		"Projekt als .tingstudio, .tingdesign oder JSON exportieren",
		"Exportar un proyecto como .tingstudio, .tingdesign o JSON",
		"Esporta un progetto come .tingstudio, .tingdesign o JSON",
		"تصدير المشروع بصيغة .tingstudio أو .tingdesign أو JSON",
		"将项目导出为 .tingstudio、.tingdesign 或 JSON",
		"プロジェクトを .tingstudio、.tingdesign、または JSON としてエクスポート",
		"프로젝트를 .tingstudio, .tingdesign 또는 JSON으로 내보내기",
		"Exporter un projet au format .tingstudio, .tingdesign ou JSON",
		"Eksportuj projekt jako .tingstudio, .tingdesign lub JSON",
	},
	"import": {
		"Inspect or import a .tingstudio, .tingdesign, or JSON package as a draft",
		"Ein .tingstudio-, .tingdesign- oder JSON-Paket prüfen oder als Entwurf importieren",
		"Inspeccionar o importar un paquete .tingstudio, .tingdesign o JSON como borrador",
		"Ispeziona o importa un pacchetto .tingstudio, .tingdesign o JSON come bozza",
		"فحص أو استيراد حزمة .tingstudio أو .tingdesign أو JSON كمسودة",
		"检查或将 .tingstudio、.tingdesign 或 JSON 包导入为草稿",
		".tingstudio・.tingdesign・JSON パッケージを検査または下書きとしてインポート",
		".tingstudio, .tingdesign 또는 JSON 패키지를 검사하거나 초안으로 가져오기",
		"Inspecter ou importer un paquet .tingstudio, .tingdesign ou JSON en tant que brouillon",
		"Sprawdź lub zaimportuj pakiet .tingstudio, .tingdesign albo JSON jako wersję roboczą",
	},
	"preview": {
		"Create a signed Ting Studio draft preview URL",
		"Eine signierte Ting Studio-Entwurfsvorschau-URL erstellen",
		"Crear una URL firmada de vista previa del borrador de Ting Studio",
		"Crea un URL firmato di anteprima bozza di Ting Studio",
		"إنشاء رابط معاينة موقّع لمسودة Ting Studio",
		"创建已签名的 Ting Studio 草稿预览链接",
		"署名付きの Ting Studio 下書きプレビュー URL を作成",
		"서명된 Ting Studio 초안 미리보기 URL 생성",
		"Créer une URL d’aperçu signée pour un brouillon Ting Studio",
		"Utwórz podpisany adres URL podglądu wersji roboczej Ting Studio",
	},
	"release": {
		"Run read-only release readiness preflight checks",
		"Schreibgeschützte Release-Preflight-Prüfungen ausführen",
		"Ejecutar comprobaciones previas de preparación de lanzamiento de solo lectura",
		"Esegui controlli preliminari di prontezza al rilascio in sola lettura",
		"تشغيل فحوصات الجاهزية للقراءة فقط قبل الإصدار",
		"运行只读发布前就绪检查",
		"読み取り専用のリリース事前チェックを実行",
		"읽기 전용 릴리스 사전 점검 실행",
		"Exécuter des vérifications préalables de publication en lecture seule",
		"Uruchom kontrolę gotowości wydania (tylko do odczytu)",
	},
	"mcp": {
		"Print ready-to-paste @ting-gg/mcp v2.0.0 configuration snippets",
		"Fertige Konfigurationsschnipsel für @ting-gg/mcp v2.0.0 ausgeben",
		"Mostrar fragmentos de configuración listos para @ting-gg/mcp v2.0.0",
		"Stampa snippet di configurazione pronti per @ting-gg/mcp v2.0.0",
		"طباعة مقاطع إعداد جاهزة لـ @ting-gg/mcp v2.0.0",
		"输出可直接粘贴的 @ting-gg/mcp v2.0.0 配置片段",
		"@ting-gg/mcp v2.0.0 用の設定スニペットを出力",
		"바로 붙여넣을 수 있는 @ting-gg/mcp v2.0.0 구성 스니펫 출력",
		"Afficher des extraits de configuration prêts pour @ting-gg/mcp v2.0.0",
		"Wypisz gotowe fragmenty konfiguracji dla @ting-gg/mcp v2.0.0",
	},
	"studioAuth": {
		"Authenticate via TING_AGENT_TOKEN or -token-stdin (never pass tokens as CLI flags).",
		"Authentifizierung per TING_AGENT_TOKEN oder -token-stdin (niemals Tokens als CLI-Flags übergeben).",
		"Autentícate con TING_AGENT_TOKEN o -token-stdin (nunca pases tokens como opciones CLI).",
		"Autenticati tramite TING_AGENT_TOKEN o -token-stdin (non passare mai token come flag CLI).",
		"قم بالمصادقة عبر TING_AGENT_TOKEN أو -token-stdin (لا تمرر الرموز كخيارات سطر أوامر أبدًا).",
		"通过 TING_AGENT_TOKEN 或 -token-stdin 进行身份验证（切勿将令牌作为命令行参数传递）。",
		"TING_AGENT_TOKEN または -token-stdin で認証します（トークンを CLI フラグで渡さないでください）。",
		"TING_AGENT_TOKEN 또는 -token-stdin으로 인증하세요(토큰을 CLI 플래그로 전달 금지).",
		"Authentifiez-vous via TING_AGENT_TOKEN ou -token-stdin (ne passez jamais de jeton en option CLI).",
		"Uwierzytelnij się przez TING_AGENT_TOKEN lub -token-stdin (nigdy nie podawaj tokenów jako flag CLI).",
	},
	"studioDraftOnly": {
		"Saves a draft revision only and never activates a live launcher design.",
		"Speichert nur eine Entwurfsversion und aktiviert niemals automatisch ein Live-Design.",
		"Guarda solo una revisión de borrador y nunca activa un diseño en vivo.",
		"Salva solo una revisione bozza e non attiva mai un design live.",
		"يحفظ مسودة مراجعة فقط ولا يفعّل تصميم المشغّل المباشر أبدًا.",
		"仅保存草稿版本，绝不自动激活线上启动器设计。",
		"下書きリビジョンのみを保存し、本番ランチャーデザインは自動有効化しません。",
		"초안 리비전만 저장하며 라이브 런처 디자인을 자동 활성화하지 않습니다.",
		"Enregistre uniquement une révision brouillon et n’active jamais un design en direct.",
		"Zapisuje wyłącznie wersję roboczą i nigdy nie aktywuje projektu produkcyjnego.",
	},
	"studioToken": {
		"Provide a valid scoped Ting Studio token via TING_AGENT_TOKEN or -token-stdin.",
		"Gültiges Ting Studio-Token über TING_AGENT_TOKEN oder -token-stdin bereitstellen.",
		"Proporciona un token válido de Ting Studio mediante TING_AGENT_TOKEN o -token-stdin.",
		"Fornisci un token Ting Studio valido tramite TING_AGENT_TOKEN o -token-stdin.",
		"قدّم رمز Ting Studio صالحًا عبر TING_AGENT_TOKEN أو -token-stdin.",
		"请通过 TING_AGENT_TOKEN 或 -token-stdin 提供有效的 Ting Studio 令牌。",
		"TING_AGENT_TOKEN または -token-stdin で有効な Ting Studio トークンを指定してください。",
		"TING_AGENT_TOKEN 또는 -token-stdin으로 유효한 Ting Studio 토큰을 제공하세요.",
		"Fournissez un jeton Ting Studio valide via TING_AGENT_TOKEN ou -token-stdin.",
		"Podaj prawidłowy token Ting Studio przez TING_AGENT_TOKEN lub -token-stdin.",
	},
	"studioTokenFlag": {
		"Passing tokens as CLI flags is forbidden. Use TING_AGENT_TOKEN or -token-stdin.",
		"Tokens als CLI-Flags sind verboten. TING_AGENT_TOKEN oder -token-stdin verwenden.",
		"Está prohibido pasar tokens como opciones CLI. Usa TING_AGENT_TOKEN o -token-stdin.",
		"È vietato passare token come flag CLI. Usa TING_AGENT_TOKEN o -token-stdin.",
		"يُحظر تمرير الرموز كخيارات سطر أوامر. استخدم TING_AGENT_TOKEN أو -token-stdin.",
		"禁止通过命令行参数传递令牌。请使用 TING_AGENT_TOKEN 或 -token-stdin。",
		"トークンを CLI フラグとして渡すことは禁止されています。TING_AGENT_TOKEN または -token-stdin を使用してください。",
		"토큰을 CLI 플래그로 전달하는 것은 금지되어 있습니다. TING_AGENT_TOKEN 또는 -token-stdin을 사용하세요.",
		"Il est interdit de passer des jetons en option CLI. Utilisez TING_AGENT_TOKEN ou -token-stdin.",
		"Przekazywanie tokenów jako flag CLI jest zabronione. Użyj TING_AGENT_TOKEN lub -token-stdin.",
	},
	"approvalRequired": {
		"Human workspace owner/admin approval is required in Ting Studio.",
		"Manuelle Freigabe durch Arbeitsbereichseigentümer/-admin in Ting Studio erforderlich.",
		"Se requiere la aprobación manual de un propietario o administrador en Ting Studio.",
		"È richiesta l’approvazione manuale di un proprietario o amministratore in Ting Studio.",
		"مطلوب موافقة يدوية من مالك أو مسؤول مساحة العمل في Ting Studio.",
		"需要在 Ting Studio 中由工作区所有者或管理员手动批准。",
		"Ting Studio でワークスペース所有者または管理者による手動承認が必要です。",
		"Ting Studio에서 워크스페이스 소유자 또는 관리자의 수동 승인이 필요합니다.",
		"Une approbation humaine du propriétaire ou administrateur dans Ting Studio est requise.",
		"Wymagane jest ręczne zatwierdzenie przez właściciela lub administratora w Ting Studio.",
	},
	"validationFailed": {
		"Validation failed. Fix reported diagnostics and retry.",
		"Validierung fehlgeschlagen. Gemeldete Diagnosen beheben und erneut versuchen.",
		"Error de validación. Corrige los diagnósticos indicados y vuelve a intentarlo.",
		"Convalida non riuscita. Correggi la diagnostica segnalata e riprova.",
		"فشل التحقق. أصلح التشخيصات المبلغ عنها وأعد المحاولة.",
		"验证失败。请修复报告的诊断问题后重试。",
		"検証に失敗しました。診断エラーを修正して再試行してください。",
		"검증에 실패했습니다. 보고된 진단 오류를 수정하고 다시 시도하세요.",
		"Échec de la validation. Corrigez les diagnostics signalés et réessayez.",
		"Walidacja nie powiodła się. Popraw zgłoszone błędy diagnostyczne i spróbuj ponownie.",
	},
	"live": {
		"Publishing to stable updates players. Confirm the target first.",
		"Eine Veröffentlichung auf stable erreicht Spieler. Ziel vorher prüfen.",
		"Publicar en stable actualiza a los jugadores. Confirma el destino.",
		"La pubblicazione su stable aggiorna i giocatori. Verifica prima la destinazione.",
		"النشر على stable يحدّث نسخ اللاعبين. أكّد الوجهة أولًا.",
		"发布到 stable 会更新玩家版本，请先确认目标。",
		"stable への公開はプレイヤーに反映されます。先に対象を確認してください。",
		"stable 게시는 플레이어에게 적용됩니다. 대상을 먼저 확인하세요.",
		"La publication sur stable met à jour les joueurs. Confirmez d’abord la cible.",
		"Publikacja na kanale stable aktualizuje wersję u graczy. Najpierw potwierdź cel.",
	},
	"resume": {
		"Retry with the same request ID and unchanged input.",
		"Bei Wiederholung dieselbe Anfrage-ID und unveränderte Daten verwenden.",
		"Reutiliza el ID de solicitud y los datos originales.",
		"Riusa lo stesso ID richiesta e dati invariati.",
		"أعد المحاولة بنفس معرّف الطلب والمدخلات دون تغيير.",
		"重试时保持请求 ID 和输入不变。",
		"再試行時は要求 ID と入力を変えないでください。",
		"재시도 시 요청 ID와 입력을 유지하세요.",
		"Réessayez avec le même identifiant de requête et des données inchangées.",
		"Ponów z tym samym identyfikatorem żądania i niezmienionymi danymi.",
	},
	"name": {
		"Release name and notes", "Versionsname und Hinweise", "Nombre y notas de versión", "Nome e note di rilascio", "اسم الإصدار وملاحظاته", "版本名称和说明", "リリース名と説明", "릴리스 이름 및 노트", "Nom et notes de version", "Nazwa i uwagi do wydania",
	},
	"path": {
		"Use safe relative paths in printable ASCII, at most 240 bytes.",
		"Sichere relative Pfade aus druckbaren ASCII-Zeichen bis 240 Byte verwenden.",
		"Usa rutas relativas seguras en ASCII imprimible de hasta 240 bytes.",
		"Usa percorsi relativi sicuri in ASCII stampabile fino a 240 byte.",
		"استخدم مسارات نسبية آمنة بأحرف ASCII القابلة للطباعة بحد أقصى 240 بايت.",
		"请使用安全的相对路径，仅限可打印 ASCII，最多 240 字节。",
		"安全な相対パスを使用してください。印字可能な ASCII で最大 240 バイトです。",
		"안전한 상대 경로를 사용하세요. 인쇄 가능한 ASCII만 허용되며 최대 240바이트입니다.",
		"Utilisez des chemins relatifs sûrs en ASCII imprimable, de 240 octets maximum.",
		"Używaj bezpiecznych ścieżek względnych z drukowalnych znaków ASCII, maks. 240 bajtów.",
	},
	"limit": {
		"Check byte, file and entry limits.",
		"Größen-, Datei- und Eintragsgrenzen prüfen.",
		"Comprueba los límites de bytes, archivos y entradas.",
		"Controlla i limiti di byte, file e voci.",
		"تحقق من حدود الحجم والملفات والمدخلات.",
		"请检查字节、文件及条目数量限制。",
		"バイト数、ファイル数、項目数の制限を確認してください。",
		"바이트, 파일 및 항목 제한을 확인하세요.",
		"Vérifiez les limites d’octets, de fichiers et d’entrées.",
		"Sprawdź limity bajtów, plików i wpisów.",
	},
	"manifest": {
		"Manifest too large. Reduce file count or shorten paths.",
		"Manifest zu groß. Weniger Dateien oder kürzere Pfade verwenden.",
		"Manifiesto demasiado grande. Reduce archivos o acorta rutas.",
		"Manifesto troppo grande. Riduci i file o abbrevia i percorsi.",
		"ملف البيان كبير جدًا. قلّل عدد الملفات أو قصّر المسارات.",
		"清单过大。请减少文件数或缩短路径。",
		"マニフェストが大きすぎます。ファイル数を減らすかパスを短くしてください。",
		"매니페스트가 너무 큽니다. 파일 수를 줄이거나 경로를 짧게 하세요.",
		"Manifeste trop volumineux. Réduisez le nombre de fichiers ou raccourcissez les chemins.",
		"Manifest jest zbyt duży. Zmniejsz liczbę plików lub skróć ścieżki.",
	},
	"failed": {
		"Operation failed. Check input and permissions.",
		"Vorgang fehlgeschlagen. Eingaben und Rechte prüfen.",
		"Operación fallida. Revisa datos y permisos.",
		"Operazione non riuscita. Verifica dati e permessi.",
		"فشلت العملية. تحقق من المدخلات والأذونات.",
		"操作失败。请检查输入和权限。",
		"処理に失敗しました。入力と権限を確認してください。",
		"작업에 실패했습니다. 입력과 권한을 확인하세요.",
		"Échec de l’opération. Vérifiez les entrées et les permissions.",
		"Operacja nie powiodła się. Sprawdź dane wejściowe i uprawnienia.",
	},
	"input": {
		"Missing or invalid options.",
		"Fehlende oder ungültige Optionen.",
		"Faltan opciones o no son válidas.",
		"Opzioni mancanti o non valide.",
		"خيارات مفقودة أو غير صالحة.",
		"选项缺失或无效。",
		"オプションが不足しているか無効です。",
		"옵션이 없거나 올바르지 않습니다.",
		"Options manquantes ou invalides.",
		"Brakujące lub nieprawidłowe opcje.",
	},
	"token": {
		"Provide a valid scoped publisher token on stdin.",
		"Gültiges Publisher-Token über stdin übergeben.",
		"Proporciona un token válido por stdin.",
		"Fornisci un token di pubblicazione valido tramite stdin.",
		"قدّم رمز نشر صالحًا عبر stdin.",
		"请通过 stdin 提供有效的发布令牌。",
		"有効な発行用トークンを stdin に渡してください。",
		"유효한 게시 토큰을 stdin으로 제공하세요.",
		"Fournissez un jeton de publication valide via stdin.",
		"Podaj prawidłowy token publikacji na standardowym wejściu.",
	},
	"inspect": {
		"Check server state before retrying.",
		"Vor erneutem Versuch Serverstatus prüfen.",
		"Comprueba el estado del servidor antes de reintentar.",
		"Verifica lo stato del server prima di riprovare.",
		"تحقق من حالة الخادم قبل إعادة المحاولة.",
		"重试前请检查服务器状态。",
		"再試行前にサーバーの状態を確認してください。",
		"재시도하기 전에 서버 상태를 확인하세요.",
		"Vérifiez l’état du serveur avant de réessayer.",
		"Sprawdź stan serwera przed ponowieniem próby.",
	},
	"timeout": {
		"Interrupted or timed out.",
		"Unterbrochen oder Zeitlimit erreicht.",
		"Interrupción o tiempo agotado.",
		"Interruzione o tempo scaduto.",
		"توقفت العملية أو انتهت المهلة.",
		"操作中断或超时。",
		"中断またはタイムアウトしました。",
		"중단되었거나 시간이 초과되었습니다.",
		"Opération interrompue ou délai dépassé.",
		"Przerwano lub przekroczono limit czasu.",
	},
	"rate": {
		"Request limit reached.",
		"Anfragelimit erreicht.",
		"Límite de solicitudes alcanzado.",
		"Limite richieste raggiunto.",
		"تم بلوغ حد الطلبات.",
		"已达到请求上限。",
		"リクエスト上限に達しました。",
		"요청 한도에 도달했습니다.",
		"Limite de requêtes atteinte.",
		"Osiągnięto limit żądań.",
	},
	"unknown": {
		"Invalid response or uncertain outcome.",
		"Ungültige Antwort oder unklarer Ausgang.",
		"Respuesta inválida o resultado incierto.",
		"Risposta non valida o esito incerto.",
		"استجابة غير صالحة أو نتيجة غير مؤكدة.",
		"响应无效或结果不确定。",
		"応答が無効か結果が不明です。",
		"응답이 잘못되었거나 결과가 불확실합니다.",
		"Réponse invalide ou résultat incertain.",
		"Nieprawidłowa odpowiedź lub niepewny wynik.",
	},
	"source": {
		"Check source files and keep them unchanged during publishing.",
		"Quelldateien prüfen und beim Veröffentlichen nicht ändern.",
		"Revisa los archivos y no los cambies durante la publicación.",
		"Verifica i file e non modificarli durante la pubblicazione.",
		"تحقق من ملفات المصدر ولا تغيّرها أثناء النشر.",
		"请检查源文件并在发布期间保持不变。",
		"ソースを確認し、公開中は変更しないでください。",
		"원본 파일을 확인하고 게시 중 변경하지 마세요.",
		"Vérifiez les fichiers sources et ne les modifiez pas pendant la publication.",
		"Sprawdź pliki źródłowe i nie zmieniaj ich podczas publikacji.",
	},
	"folder": {
		"Choose a nonempty build directory without links.",
		"Nicht leeres Build-Verzeichnis ohne Links wählen.",
		"Elige una carpeta de compilación no vacía y sin enlaces.",
		"Scegli una cartella di build non vuota e senza collegamenti.",
		"اختر مجلد بناء غير فارغ دون روابط.",
		"请选择非空且不含链接的构建目录。",
		"リンクを含まない空でないビルドフォルダーを指定してください。",
		"링크가 없고 비어 있지 않은 빌드 폴더를 선택하세요.",
		"Choisissez un dossier de build non vide et sans liens symboliques.",
		"Wybierz niepusty katalog kompilacji bez dowiązań symbolicznych.",
	},
	"exe": {
		"Check the relative executable and working directory. Windows requires .exe.",
		"Relativen Programmpfad und Arbeitsverzeichnis prüfen. Windows erfordert .exe.",
		"Revisa las rutas relativas del ejecutable y la carpeta de trabajo. Windows requiere .exe.",
		"Controlla i percorsi relativi di eseguibile e cartella di lavoro. Windows richiede .exe.",
		"تحقق من المسار النسبي للملف التنفيذي ومجلد العمل. يتطلب Windows ملف .exe.",
		"请检查可执行文件和工作目录的相对路径。Windows 要求 .exe。",
		"実行ファイルの相対パスと作業ディレクトリを確認してください。Windows には .exe が必要です。",
		"실행 파일의 상대 경로와 작업 폴더를 확인하세요. Windows는 .exe가 필요합니다.",
		"Vérifiez les chemins relatifs de l’exécutable et du dossier de travail. Windows exige .exe.",
		"Sprawdź względną ścieżkę pliku wykonywalnego i katalog roboczy. Windows wymaga rozszerzenia .exe.",
	},
	"zip": {
		"Check the ZIP and use a new destination directory.",
		"ZIP prüfen und neues Zielverzeichnis verwenden.",
		"Comprueba el ZIP y usa una carpeta de destino nueva.",
		"Verifica lo ZIP e usa una nuova cartella di destinazione.",
		"افحص أرشيف ZIP واستخدم مجلد وجهة جديدًا.",
		"检查 ZIP 并使用新的目标目录。",
		"ZIP を確認し、新しい展開先を指定してください。",
		"ZIP을 확인하고 새 대상 폴더를 사용하세요.",
		"Vérifiez l’archive ZIP et utilisez un nouveau dossier de destination.",
		"Sprawdź archiwum ZIP i użyj nowego katalogu docelowego.",
	},
	"partial": {
		"Extraction incomplete. Do not publish this folder.",
		"Entpacken unvollständig. Ordner nicht veröffentlichen.",
		"Extracción incompleta. No publiques esta carpeta.",
		"Estrazione incompleta. Non pubblicare questa cartella.",
		"الاستخراج غير مكتمل. لا تنشر هذا المجلد.",
		"解压未完成。请勿发布此目录。",
		"展開が未完了です。このフォルダーを公開しないでください。",
		"압축 해제가 완료되지 않았습니다. 이 폴더를 게시하지 마세요.",
		"Extraction incomplète. Ne publiez pas ce dossier.",
		"Rozpakowywanie niepełne. Nie publikuj tego katalogu.",
	},
	"subscription": {
		"Check the workspace subscription.",
		"Arbeitsbereichsabo prüfen.",
		"Revisa la suscripción del espacio de trabajo.",
		"Verifica l’abbonamento dello spazio di lavoro.",
		"تحقق من اشتراك مساحة العمل.",
		"请检查工作区订阅。",
		"ワークスペースの契約を確認してください。",
		"워크스페이스 구독을 확인하세요.",
		"Vérifiez l’abonnement de l’espace de travail.",
		"Sprawdź subskrypcję przestrzeni roboczej.",
	},
	"conflict": {
		"Check state, quota and request ID.",
		"Status, Kontingent und Anfrage-ID prüfen.",
		"Revisa estado, cuota e ID de solicitud.",
		"Verifica stato, quota e ID richiesta.",
		"تحقق من الحالة والحصة ومعرّف الطلب.",
		"请检查状态、配额和请求 ID。",
		"状態、使用枠、要求 ID を確認してください。",
		"상태, 할당량 및 요청 ID를 확인하세요.",
		"Vérifiez l’état, le quota et l’identifiant de requête.",
		"Sprawdź stan, limit i identyfikator żądania.",
	},
	"hashed": {
		"Hashed", "Gehasht", "Hash calculado", "Hash calcolato", "تم حساب البصمة", "已计算哈希", "ハッシュ計算済み", "해시 계산 완료", "Haché", "Obliczono skrót",
	},
	"reading": {
		"Read for transfer", "Zur Übertragung gelesen", "Leído para transferir", "Letto per il trasferimento", "تمت القراءة للنقل", "已读取待传输", "転送用に読み取り済み", "전송을 위해 읽음", "Lu pour le transfert", "Odczytano do transferu",
	},
	"extract": {
		"Extracting", "Entpacken", "Extrayendo", "Estrazione", "جارٍ الاستخراج", "解压中", "展開中", "압축 해제 중", "Extraction en cours", "Rozpakowywanie",
	},
	"accepted": {
		"Part received, verification pending",
		"Teil erhalten, Prüfung ausstehend",
		"Parte recibida, pendiente de verificación",
		"Parte ricevuta, in attesa di verifica",
		"تم استلام الجزء بانتظار التحقق",
		"分片已接收，等待验证",
		"パート受信済み、検証待ち",
		"파트 수신 완료, 검증 대기 중",
		"Partie reçue, vérification en attente",
		"Część odebrana, trwa weryfikacja",
	},
	"copied": {
		"Part copied", "Teil kopiert", "Parte copiada", "Parte copiata", "تم نسخ الجزء", "分片已复制", "パートをコピー済み", "파트 복사 완료", "Partie copiée", "Część skopiowana",
	},
	"state": {
		"State", "Status", "Estado", "Stato", "الحالة", "状态", "状態", "상태", "État", "Stan",
	},
	"plan": {
		"Part number starts at 1.",
		"Teilnummer beginnt bei 1.",
		"Las partes se numeran desde 1.",
		"Le parti partono da 1.",
		"يبدأ ترقيم الأجزاء من 1.",
		"分片编号从 1 开始。",
		"パート番号は 1 から始まります。",
		"파트 번호는 1부터 시작합니다.",
		"La numérotation des parties commence à 1.",
		"Numeracja części zaczyna się od 1.",
	},
	"opID": {
		"Operation ID", "Vorgangs-ID", "ID de operación", "ID operazione", "معرّف العملية", "操作 ID", "操作 ID", "작업 ID", "ID d’opération", "ID operacji",
	},
	"budget": {
		"A signed manifest must also fit.",
		"Auch die signierte Manifestgröße ist begrenzt.",
		"El manifiesto firmado también tiene un límite.",
		"Anche il manifesto firmato ha un limite.",
		"ينطبق حد إضافي على حجم البيان الموقّع.",
		"签名清单另有大小限制。",
		"署名付きマニフェストにもサイズ制限があります。",
		"서명된 매니페스트에도 크기 제한이 있습니다.",
		"Un manifeste signé doit également respecter la limite.",
		"Podpisany manifest również musi mieścić się w limicie.",
	},
	"access": {
		"Check permissions and game/channel scope.",
		"Rechte und Spiel-/Kanalzuordnung prüfen.",
		"Revisa permisos, juego y canal.",
		"Verifica permessi, gioco e canale.",
		"تحقق من الأذونات واللعبة والقناة.",
		"检查权限、游戏和渠道。",
		"権限、ゲーム、チャンネルを確認してください。",
		"권한, 게임 및 채널을 확인하세요.",
		"Vérifiez les permissions et le périmètre du projet/canal.",
		"Sprawdź uprawnienia oraz zakres projektu i kanału.",
	},
	"unsafe": {
		"Check reserved names, letter case and links.",
		"Reservierte Namen, Großschreibung und Links prüfen.",
		"Comprueba nombres reservados, mayúsculas y enlaces.",
		"Controlla nomi riservati, maiuscole e collegamenti.",
		"تحقق من الأسماء المحجوزة وحالة الأحرف والروابط.",
		"检查保留名称、大小写及链接。",
		"予約名、大文字と小文字、リンクを確認してください。",
		"예약 이름, 대소문자 및 링크를 확인하세요.",
		"Vérifiez les noms réservés, la casse et les liens symboliques.",
		"Sprawdź nazwy zastrzeżone, wielkość liter i dowiązania.",
	},
}
