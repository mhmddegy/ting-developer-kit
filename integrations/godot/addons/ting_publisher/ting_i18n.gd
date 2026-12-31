@tool
extends RefCounted

const LOCALES = ["en", "de", "es", "it", "ar", "zh", "ja", "ko", "fr", "pl"]
const LABELS = {
	"private_files": "Remove private files and project data from the export.|Private Dateien und Projektdaten aus dem Export entfernen.|Retira los archivos privados y los datos del proyecto de la exportación.|Rimuovi i file privati e i dati del progetto dall’esportazione.|أزل الملفات الخاصة وبيانات المشروع من مجلد التصدير.|请从导出目录移除私密文件和项目数据。|機密ファイルとプロジェクトデータを出力先から除いてください。|내보내기 폴더에서 비공개 파일과 프로젝트 데이터를 제외하세요.|Supprimez les fichiers privés et les données du projet de l’export.|Usuń prywatne pliki i dane projektu z eksportu.",
	"macsoon": "macOS · Coming soon|macOS · Demnächst|macOS · Próximamente|macOS · In arrivo|macOS · قريبًا|macOS · 即将推出|macOS · 近日公開|macOS · 출시 예정|macOS · Bientôt disponible|macOS · Wkrótce",
	"confirm": "Confirm release|Veröffentlichung bestätigen|Confirmar publicación|Conferma pubblicazione|تأكيد النشر|确认发布|公開を確認|게시 확인|Confirmer la publication|Potwierdź publikację",
	"stable": "This updates the live release for players.|Dies aktualisiert die Live-Version für Spieler.|Se actualizará la versión pública para los jugadores.|La versione pubblica per i giocatori verrà aggiornata.|سيؤدي هذا إلى تحديث الإصدار المتاح للاعبين.|这会更新玩家使用的正式版本。|プレイヤー向けの公開版が更新されます。|플레이어에게 제공되는 정식 버전이 업데이트됩니다.|Ceci met à jour la version publique pour les joueurs.|To zaktualizuje publiczne wydanie dla graczy.",
	"help": "Use a dedicated export folder. Tokens stay in EditorSettings.|Separaten Exportordner verwenden. Tokens bleiben in EditorSettings.|Usa una carpeta exclusiva. Los tokens se guardan en EditorSettings.|Usa una cartella dedicata. I token restano in EditorSettings.|استخدم مجلد تصدير مخصصًا. تبقى الرموز في EditorSettings.|使用专用导出文件夹。令牌保存在 EditorSettings。|専用の出力フォルダーを使用してください。トークンは EditorSettings に保存されます。|전용 내보내기 폴더를 사용하세요. 토큰은 EditorSettings에 저장됩니다.|Utilisez un dossier d’export dédié. Les jetons restent dans EditorSettings.|Użyj dedykowanego folderu eksportu. Tokeny pozostają w EditorSettings.",
	"token": "Publisher token|Veröffentlichungstoken|Token de publicación|Token di pubblicazione|رمز النشر|发布令牌|公開トークン|게시 토큰|Jeton de publication|Token publikacji",
	"game": "Game UUID|Spiel-UUID|UUID del juego|UUID del gioco|معرّف اللعبة UUID|游戏 UUID|ゲーム UUID|게임 UUID|UUID du jeu|UUID gry",
	"channel": "Channel|Kanal|Canal|Canale|القناة|渠道|チャンネル|채널|Canal|Kanał",
	"target": "Target|Zielplattform|Plataforma|Piattaforma|المنصة|目标平台|対象環境|대상 플랫폼|Cible|Cel",
	"dir": "Export folder|Exportordner|Carpeta de exportación|Cartella di esportazione|مجلد التصدير|导出文件夹|出力フォルダー|내보내기 폴더|Dossier d’export|Folder eksportu",
	"browse": "Browse|Auswählen|Examinar|Sfoglia|تصفح|浏览|参照|찾아보기|Parcourir|Przeglądaj",
	"exe": "Executable (relative path)|Programm (relativer Pfad)|Ejecutable (ruta relativa)|Eseguibile (percorso relativo)|الملف التنفيذي (مسار نسبي)|可执行文件（相对路径）|実行ファイル（相対パス）|실행 파일 (상대 경로)|Exécutable (chemin relatif)|Plik wykonywalny (ścieżka względna)",
	"work": "Working directory|Arbeitsverzeichnis|Directorio de trabajo|Directory di lavoro|مجلد العمل|工作目录|作業ディレクトリ|작업 디렉터리|Dossier de travail|Katalog roboczy",
	"name": "Release template|Namensvorlage|Plantilla de versión|Modello di versione|قالب الإصدار|版本名称模板|リリース名の形式|릴리스 이름 서식|Modèle de version|Szablon wydania",
	"version": "Version|Version|Versión|Versione|الإصدار|版本|バージョン|버전|Version|Wersja",
	"notes": "Release notes|Versionshinweise|Notas de versión|Note di rilascio|ملاحظات الإصدار|版本说明|リリースノート|릴리스 노트|Notes de version|Opis zmian",
	"auto": "Publish after export|Nach Export veröffentlichen|Publicar al exportar|Pubblica dopo l’esportazione|النشر بعد التصدير|导出后发布|出力後に公開|내보내기 후 게시|Publier après export|Publikuj po eksporcie",
	"live": "Allow automatic stable publishing to players|Automatisch für Spieler auf stable veröffentlichen|Permitir publicación automática en stable para jugadores|Consenti pubblicazione automatica su stable per i giocatori|السماح بالنشر التلقائي للاعبين على stable|允许自动发布到玩家使用的 stable 渠道|プレイヤー向け stable への自動公開を許可|플레이어용 stable 자동 게시 허용|Autoriser la publication automatique sur stable pour les joueurs|Zezwól na automatyczną publikację na stable dla graczy",
	"bump": "Increment patch after success|Patch nach Erfolg erhöhen|Incrementar parche tras publicar|Incrementa patch dopo il successo|زيادة رقم التصحيح بعد النجاح|成功后递增补丁版本|成功後にパッチ番号を増やす|성공 후 패치 번호 증가|Incrémenter le correctif après succès|Zwiększ numer poprawki po sukcesie",
	"upload": "Publish|Veröffentlichen|Publicar|Pubblica|نشر|发布|公開|게시|Publier|Publikuj",
	"cancel": "Cancel|Abbrechen|Cancelar|Annulla|إلغاء|取消|キャンセル|취소|Annuler|Anuluj",
	"idle": "Ready|Bereit|Listo|Pronto|جاهز|就绪|準備完了|준비됨|Prêt|Gotowe",
	"log": "Publish log|Protokoll|Registro|Registro|سجل النشر|发布日志|公開ログ|게시 기록|Journal de publication|Dziennik publikacji",
	"scan": "Checking files|Dateien prüfen|Comprobando archivos|Verifica dei file|فحص الملفات|正在检查文件|ファイルを確認中|파일 확인 중|Vérification des fichiers|Sprawdzanie plików",
	"draft": "Draft|Entwurf|Borrador|Bozza|مسودة|草稿|下書き|초안|Brouillon|Szkic",
	"transfer": "Uploading|Hochladen|Subiendo|Caricamento|جارٍ الرفع|正在上传|アップロード中|업로드 중|Envoi en cours|Przesyłanie",
	"seal": "Verifying release|Version prüfen|Verificando versión|Verifica versione|التحقق من الإصدار|正在验证版本|リリースを検証中|릴리스 확인 중|Vérification de la version|Weryfikacja wydania",
	"done": "Published|Veröffentlicht|Publicado|Pubblicato|تم النشر|已发布|公開完了|게시됨|Publié|Opublikowano",
	"cancelled": "Cancelled. Check draft status.|Abgebrochen. Entwurfsstatus prüfen.|Cancelado. Revisa el borrador.|Annullato. Verifica la bozza.|أُلغي النشر. تحقق من المسودة.|已取消。请检查草稿状态。|中止しました。下書きを確認してください。|취소됨. 초안 상태를 확인하세요.|Annulé. Vérifiez l’état du brouillon.|Anulowano. Sprawdź status szkicu.",
	"bad": "Check game, token and target.|Spiel, Token und Ziel prüfen.|Revisa juego, token y plataforma.|Verifica gioco, token e destinazione.|تحقق من اللعبة والرمز والمنصة.|请检查游戏、令牌和平台。|ゲーム、トークン、対象環境を確認してください。|게임, 토큰 및 대상을 확인하세요.|Vérifiez le jeu, le jeton et la cible.|Sprawdź grę, token i cel.",
	"files": "Check paths (ASCII), limits and executable.|Pfade (ASCII), Limits und Programm prüfen.|Revisa rutas (ASCII), límites y ejecutable.|Verifica percorsi (ASCII), limiti ed eseguibile.|تحقق من المسارات (ASCII) والحدود والملف التنفيذي.|请检查路径（ASCII）、限制和可执行文件。|パス（ASCII）、上限と実行ファイルを確認してください。|경로(ASCII), 제한 및 실행 파일을 확인하세요.|Vérifiez les chemins (ASCII), les limites et l’exécutable.|Sprawdź ścieżki (ASCII), limity i plik wykonywalny.",
	"metadata": "Name and notes limits|Grenzen für Name und Hinweise|Límites de nombre y notas|Limiti per nome e note|حدود الاسم والملاحظات|名称和说明上限|名前と説明の上限|이름 및 설명 제한|Limites de nom et de notes|Limity nazwy i opisu",
	"failed": "Check draft status before retrying with unchanged files and settings.|Entwurf prüfen und mit unveränderten Dateien und Einstellungen erneut versuchen.|Revisa el borrador y reintenta sin cambiar archivos ni ajustes.|Verifica la bozza e riprova senza modificare file o impostazioni.|تحقق من المسودة قبل المحاولة مجددًا بنفس الملفات والإعدادات.|请先检查草稿状态，保持文件和设置不变再重试。|下書きを確認し、ファイルと設定を変えずに再試行してください。|초안 확인 후 파일 및 설정을 유지한 채 다시 시도하세요.|Vérifiez l’état du brouillon avant de réessayer avec les mêmes fichiers et réglages.|Sprawdź status szkicu przed ponowieniem z niezmienionymi plikami i ustawieniami.",
}

static func language(raw: String) -> String:
	var locale := raw.left(2).to_lower()
	return locale if locale in LOCALES else "en"


static func label(key: String, locale: String) -> String:
	return String(LABELS[key]).split("|")[LOCALES.find(language(locale))]
