using System;
using System.IO;
using System.Collections.Generic;
using UnityEditor;

namespace Ting.Publisher.Editor
{
    internal static class TingLanguage
    {
        private const string Key = "gg.ting.publisher.language";
        private static readonly string[] Languages = { "English", "Deutsch", "Español", "Italiano", "العربية", "中文", "日本語", "한국어", "Français", "Polski" };
        private static readonly Dictionary<string,string[]> Strings = new Dictionary<string,string[]>
        {
            { "PrivateFiles", new[] {"Remove private files and project data from the build folder.", "Private Dateien und Projektdaten aus dem Build-Ordner entfernen.", "Retira los archivos privados y los datos del proyecto de la carpeta de compilación.", "Rimuovi i file privati e i dati del progetto dalla cartella di build.", "أزل الملفات الخاصة وبيانات المشروع من مجلد البناء.", "请从构建目录移除私密文件和项目数据。", "機密ファイルとプロジェクトデータをビルドフォルダーから除いてください。", "빌드 폴더에서 비공개 파일과 프로젝트 데이터를 제외하세요.", "Supprimez les fichiers privés et les données du projet du dossier de compilation.", "Usuń prywatne pliki i dane projektu z folderu kompilacji."} },
            { "Automatic", new[] {"Use a release build, an approved empty folder, the correct token and debug filtering. PDBs are excluded.", "Release-Build, freigegebenen leeren Ordner, gültiges Token und Debugfilter verwenden. PDBs werden übersprungen.", "Usa una versión de distribución, una carpeta vacía aprobada, el token correcto y el filtro de depuración. Se excluyen los PDB.", "Usa una build di rilascio, una cartella vuota autorizzata, il token corretto e il filtro di debug. I PDB sono esclusi.", "استخدم إصدارًا نهائيًا ومجلدًا فارغًا معتمدًا والرمز الصحيح ومرشح التصحيح. تُستبعد ملفات PDB.", "请使用正式版、已授权的空目录、正确的令牌和调试过滤。将排除 PDB 文件。", "リリースビルド、承認済みの空フォルダー、正しいトークン、デバッグ除外設定が必要です。PDB は除外されます。", "릴리스 빌드, 승인된 빈 폴더, 올바른 토큰과 디버그 필터를 사용하세요. PDB 파일은 제외됩니다.", "Utilisez une compilation release, un dossier vide approuvé, le bon jeton et le filtre de débogage. Les fichiers PDB sont exclus.", "Użyj kompilacji release, zatwierdzonego pustego folderu, właściwego tokenu i filtrowania debugowania. Pliki PDB są pomijane."} },
            { "Batch", new[] {"For automatic publishing in batch mode, call", "Für automatische Batch-Veröffentlichungen aufrufen", "Para publicar automáticamente en lotes, llama a", "Per la pubblicazione automatica in batch, chiama", "للنشر التلقائي في وضع الدفعات استخدم", "批处理自动发布请调用", "バッチで自動公開する場合の呼び出し先", "배치 모드 자동 게시에 사용할 메서드", "Pour la publication automatique en mode batch, appelez", "Aby automatycznie publikować w trybie wsadowym, wywołaj"} },
            { "Draft", new[] {"Draft","Entwurf","Borrador","Bozza","مسودة","草稿","下書き","초안","Brouillon","Szkic"} },
            { "Game", new[] {"Game UUID", "Spiel-UUID", "UUID del juego", "UUID del gioco", "معرّف اللعبة", "游戏 UUID", "ゲーム UUID", "게임 UUID", "UUID du jeu", "UUID gry"} },
            { "Channel", new[] {"Channel", "Kanal", "Canal", "Canale", "القناة", "渠道", "チャンネル", "채널", "Canal", "Kanał"} },
            { "MacSoon", new[] {"macOS · Coming soon", "macOS · Demnächst", "macOS · Próximamente", "macOS · In arrivo", "macOS · قريبًا", "macOS · 即将推出", "macOS · 近日公開", "macOS · 출시 예정", "macOS · Bientôt disponible", "macOS · Wkrótce"} },
            { "Platform", new[] {"Platform", "Plattform", "Plataforma", "Piattaforma", "المنصة", "平台", "プラットフォーム", "플랫폼", "Plateforme", "Platforma"} },
            { "Private", new[] {"Token saved locally in EditorPrefs for this target.", "Token in EditorPrefs lokal für dieses Ziel gespeichert.", "Token local en EditorPrefs para este destino.", "Token locale in EditorPrefs per questa destinazione.", "يُحفظ الرمز محليًا لهذا الهدف في EditorPrefs.", "令牌仅保存在此目标的本地 EditorPrefs 中。", "この対象のトークンはローカルの EditorPrefs に保存されます。", "이 대상의 토큰은 로컬 EditorPrefs에 저장됩니다.", "Jeton enregistré localement dans EditorPrefs pour cette cible.", "Token zapisany lokalnie w EditorPrefs dla tego celu."} },
            { "Token", new[] {"Publisher token", "Publisher-Token", "Token de publicación", "Token di pubblicazione", "رمز النشر", "发布令牌", "公開トークン", "게시 토큰", "Jeton de publication", "Token publikacji"} },
            { "Release Name Template", new[] {"Name template", "Namensvorlage", "Plantilla de nombre", "Modello del nome", "قالب الاسم", "名称模板", "名前のテンプレート", "이름 템플릿", "Modèle de nom", "Szablon nazwy"} },
            { "Version (M.m.p)", new[] {"Version", "Version", "Versión", "Versione", "الإصدار", "版本", "バージョン", "버전", "Version", "Wersja"} },
            { "Preview Release Name", new[] {"Release name", "Releasename", "Nombre de versión", "Nome versione", "اسم الإصدار", "版本名称", "リリース名", "릴리스 이름", "Nom de version", "Nazwa wydania"} },
            { "Release Notes (0-2000 chars)", new[] {"Notes", "Hinweise", "Notas", "Note", "ملاحظات", "说明", "リリースノート", "릴리스 노트", "Notes", "Opis zmian"} },
            { "Build & Automation", new[] {"Build and automation", "Build und Automatisierung", "Compilación y automatización", "Build e automazione", "البناء والأتمتة", "构建与自动化", "ビルドと自動化", "빌드 및 자동화", "Compilation et automatisation", "Kompilacja i automatyzacja"} },
            { "Build Folder", new[] {"Build folder", "Build-Ordner", "Carpeta del juego", "Cartella build", "مجلد البناء", "构建目录", "ビルドフォルダー", "빌드 폴더", "Dossier de compilation", "Folder kompilacji"} },
            { "Browse", new[] {"Browse", "Auswählen", "Explorar", "Sfoglia", "استعراض", "浏览", "参照", "찾아보기", "Parcourir", "Przeglądaj"} },
            { "Executable (Relative)", new[] {"Executable", "Startdatei", "Ejecutable", "Eseguibile", "الملف التنفيذي", "可执行文件", "実行ファイル", "실행 파일", "Exécutable", "Plik wykonywalny"} },
            { "Working Directory", new[] {"Working directory", "Arbeitsordner", "Directorio de trabajo", "Cartella di lavoro", "مجلد العمل", "工作目录", "作業フォルダー", "작업 폴더", "Dossier de travail", "Katalog roboczy"} },
            { "Auto-Upload on Build", new[] {"Auto-upload on build", "Automatisch hochladen", "Subir al compilar", "Carica dopo la build", "رفع تلقائي بعد البناء", "构建后自动上传", "ビルド後に自動送信", "빌드 후 자동 업로드", "Envoi automatique après compilation", "Automatyczne przesyłanie po kompilacji"} },
            { "Auto-Increment Patch", new[] {"Bump after success", "Nach Erfolg erhöhen", "Incrementar tras éxito", "Aumenta dopo il successo", "زيادة بعد النجاح", "成功后递增", "成功後に番号を更新", "성공 시 버전 증가", "Incrémenter après succès", "Zwiększ po sukcesie"} },
            { "Skip Unity Debug Folders", new[] {"Skip debug folders", "Debug-Ordner auslassen", "Omitir depuración", "Escludi debug", "تجاهل مجلدات التصحيح", "跳过调试目录", "デバッグを除外", "디버그 폴더 제외", "Ignorer les dossiers de débogage", "Pomiń foldery debugowania"} },
            { "Build & Upload (1-Click)", new[] {"Build and upload", "Bauen und hochladen", "Compilar y subir", "Crea e carica", "بناء ورفع", "构建并上传", "ビルドして送信", "빌드 및 업로드", "Compiler et envoyer", "Skompiluj i prześlij"} },
            { "Upload Existing Folder", new[] {"Upload folder", "Ordner hochladen", "Subir carpeta", "Carica cartella", "رفع المجلد", "上传目录", "フォルダーを送信", "폴더 업로드", "Envoyer le dossier", "Prześlij folder"} },
            { "Cancel Upload", new[] {"Cancel", "Abbrechen", "Cancelar", "Annulla", "إلغاء", "取消", "キャンセル", "취소", "Annuler", "Anuluj"} },
            { "Status", new[] {"Status", "Status", "Estado", "Stato", "الحالة", "状态", "状態", "상태", "Statut", "Status"} },
            { "Publish Log", new[] {"Publish log", "Protokoll", "Registro", "Registro", "سجل النشر", "发布日志", "公開ログ", "게시 기록", "Journal de publication", "Dziennik publikacji"} },
            { "Clear", new[] {"Clear", "Leeren", "Limpiar", "Pulisci", "مسح", "清空", "クリア", "지우기", "Effacer", "Wyczyść"} },
            { "Starting", new[] {"Starting", "Start", "Inicio", "Avvio", "بدء", "启动", "開始", "시작", "Démarrage", "Uruchamianie"} },
            { "Published", new[] {"Published", "Veröffentlicht", "Publicado", "Pubblicato", "تم النشر", "已发布", "公開済み", "게시 완료", "Publié", "Opublikowano"} },
            { "Error", new[] {"Publish failed", "Veröffentlichung fehlgeschlagen", "Error de publicación", "Pubblicazione non riuscita", "فشل النشر", "发布失败", "公開失敗", "게시 실패", "Échec de la publication", "Publikacja nie powiodła się"} },
            { "Scanning", new[] {"Scanning", "Prüfung", "Analizando", "Analisi", "جارٍ الفحص", "正在扫描", "スキャン中", "검사 중", "Analyse", "Skanowanie"} },
            { "Creating draft", new[] {"Creating draft", "Entwurf anlegen", "Creando borrador", "Creazione bozza", "إنشاء مسودة", "创建草稿", "下書きを作成中", "초안 생성 중", "Création du brouillon", "Tworzenie szkicu"} },
            { "Syncing files", new[] {"Checking files", "Dateien prüfen", "Verificando archivos", "Verifica file", "فحص الملفات", "检查文件", "ファイル確認中", "파일 확인 중", "Vérification des fichiers", "Sprawdzanie plików"} },
            { "Uploading", new[] {"Uploading", "Hochladen", "Subiendo", "Caricamento", "جارٍ الرفع", "正在上传", "送信中", "업로드 중", "Envoi en cours", "Przesyłanie"} },
            { "Sealing draft", new[] {"Sealing draft", "Entwurf abschließen", "Cerrando borrador", "Chiusura bozza", "تثبيت المسودة", "封存草稿", "下書きを確定中", "초안 확정 중", "Validation du brouillon", "Zamykanie szkicu"} },
            { "Publishing", new[] {"Publish", "Veröffentlichen", "Publicar", "Pubblica", "نشر", "发布", "公開", "게시", "Publier", "Publikuj"} },
            { "Check", new[] {"Check target, empty output folder, token and approval.", "Ziel, leeren Ordner, Token und Freigabe prüfen.", "Revisa destino, carpeta vacía, token y permisos.", "Verifica destinazione, cartella vuota, token e consenso.", "تحقق من الهدف والمجلد الفارغ والرمز والموافقة.", "请检查目标、空目录、令牌及授权。", "対象、空の出力先、トークンと許可を確認。", "대상, 빈 폴더, 토큰과 승인을 확인하세요.", "Vérifiez la cible, le dossier vide, le jeton et l'approbation.", "Sprawdź cel, pusty folder wyjściowy, token i zgodę."} },
            { "Confirm", new[] {"Publish this folder and its contents?", "Ordner mit Inhalt veröffentlichen?", "¿Publicar la carpeta y su contenido?", "Pubblicare la cartella e i contenuti?", "هل تريد نشر المجلد ومحتوياته؟", "发布此目录及其内容？", "フォルダー内の全ファイルを公開しますか？", "이 폴더와 내용을 게시할까요?", "Publier ce dossier et son contenu ?", "Opublikować ten folder i jego zawartość?"} },
            { "Live", new[] {"Stable updates the live player release.", "Stable aktualisiert die Live-Version.", "Stable actualiza la versión pública.", "Stable aggiorna la versione pubblica.", "تغيّر القناة المستقرة الإصدار المتاح للاعبين.", "stable 会更新玩家使用的正式版本。", "stable はプレイヤー向けの製品版を更新します。", "stable은 실제 플레이어 버전을 갱신합니다.", "Stable met à jour la version publique des joueurs.", "Stable aktualizuje publiczną wersję dla graczy."} },
            { "Approve", new[] {"Allow automatic publishing from this folder", "Automatische Veröffentlichung aus diesem Ordner zulassen", "Permitir publicación automática desde esta carpeta", "Consenti pubblicazione automatica da questa cartella", "السماح بالنشر التلقائي من هذا المجلد", "允许从此目录自动发布", "このフォルダーからの自動公開を許可", "이 폴더에서 자동 게시 허용", "Autoriser la publication automatique depuis ce dossier", "Zezwól na automatyczną publikację z tego folderu"} },
            { "Scenes", new[] {"Enable a scene first.", "Zuerst Szene aktivieren.", "Activa una escena.", "Attiva una scena.", "فعّل مشهدًا أولاً.", "请先启用场景。", "シーンを有効にしてください。", "씬을 먼저 활성화하세요.", "Activez d'abord une scène.", "Najpierw włącz scenę."} },
            { "Files", new[] {"Check ASCII paths, file limits and executable.", "ASCII-Pfade, Grenzen und Startdatei prüfen.", "Revisa rutas ASCII, límites y ejecutable.", "Verifica percorsi ASCII, limiti ed eseguibile.", "تحقق من مسارات ASCII والحدود والملف التنفيذي.", "检查 ASCII 路径、文件限制及可执行文件。", "ASCII パス、制限、実行ファイルを確認。", "ASCII 경로, 파일 제한과 실행 파일을 확인하세요.", "Vérifiez les chemins ASCII, les limites de fichiers et l'exécutable.", "Sprawdź ścieżki ASCII, limity plików i plik wykonywalny."} },
            { "Metadata", new[] {"Name ≤120, notes ≤2000 UTF-16 units", "Name ≤120, Hinweise ≤2000 UTF-16-Einheiten", "Nombre ≤120, notas ≤2000 unidades UTF-16", "Nome ≤120, note ≤2000 unità UTF-16", "الاسم حتى 120 والملاحظات حتى 2000 وحدة UTF-16", "名称最多 120，说明最多 2000 个 UTF-16 单元", "名前120、説明2000 UTF-16単位まで", "UTF-16 단위로 이름 120, 노트 2000 이하", "Nom ≤120, notes ≤2000 unités UTF-16", "Nazwa ≤120, opis ≤2000 jednostek UTF-16"} },
            { "Retry", new[] {"Check status before retrying unchanged files.", "Vor erneutem Versuch mit gleichen Dateien Status prüfen.", "Comprueba el estado antes de reintentar sin cambios.", "Controlla lo stato prima di riprovare senza modifiche.", "تحقق من الحالة قبل إعادة المحاولة بنفس الملفات.", "重试前请检查状态并保持文件不变。", "状態を確認し同じファイルで再試行。", "상태를 확인한 후 동일한 파일로 다시 시도하세요.", "Vérifiez le statut avant de réessayer avec les mêmes fichiers.", "Sprawdź status przed ponowieniem z niezmienionymi plikami."} },
        };

        private static int Index => Math.Max(0, Math.Min(9, EditorPrefs.GetInt(Key, 0)));
        internal static string T(string key)
        {
            int index = Index;
            return (index == 4 ? "\u200F" : "") + Strings[key][index];
        }

        internal static void LanguagePicker()
        {
            int choice = EditorGUILayout.Popup(Index, Languages);
            if (choice != Index) EditorPrefs.SetInt(Key, choice);
            EditorGUIUtility.labelWidth = 185;
        }

        internal static string Error(Exception ex)
        {
            if (ex.Message == "PRIVATE_FILE") return T("PrivateFiles") + " (.env.*, .git, .ssh, .npmrc, *.key, *.pfx, *.p12)";
            if (ex.Message == "PLATFORM_COMING_SOON") return T("MacSoon");
            if (ex is ArgumentOutOfRangeException) return "[METADATA] " + T("Metadata");
            if (ex is ArgumentException) return "[CONFIG] " + T("Check");
            if (ex is IOException || ex is InvalidDataException) return "[FILES] " + T("Files");
            if (ex is OperationCanceledException || ex is TimeoutException) return "[STOP] " + T("Retry");
            string code = System.Text.RegularExpressions.Regex.IsMatch(ex.Message, @"\AHTTP [0-9]{3}\z") ? ex.Message : "PUBLISH";
            return "[" + code + "] " + T("Retry");
        }
    }
}
