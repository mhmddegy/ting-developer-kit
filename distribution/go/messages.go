package updater

import (
	"context"
	"errors"
	"github.com/mhmddegy/ting-developer-kit/distribution/go/internal/shared"
)

var conditions = [...]struct {
	code  string
	match error
}{
	{"invalid_config", errConfig},
	{"unavailable", errNoRelease},
	{"delivery_paused", ErrPaused},
	{"verification_failed", nil},
	{"busy", ErrBusy},
	{"insufficient_space", errSpace},
	{"update_required", errUpdateRequired},
	{"launch_failed", errLaunch},
	{"cancelled", context.Canceled},
	{"network_error", errNetwork},
	{"update_failed", nil},
	{"unmanaged_files", shared.ErrUnmanaged},
}
var messages = map[string][len(conditions)]string{
	"en": {"Check the configuration, platform and paths.", "No release or news is available.", "The publisher paused delivery.", "Release verification failed.", "Close the game or other updater first.", "Free disk space and retry.", "Update or repair before launching.", "Could not start the game.", "Transfer cancelled.", "Check your connection and retry.", "Update failed. Check the installation folder and retry.", "Choose a dedicated installation folder to protect existing files."},
	"de": {"Konfiguration, Plattform und Pfade prüfen.", "Keine Version oder Nachrichten verfügbar.", "Der Anbieter hat die Auslieferung pausiert.", "Versionsprüfung fehlgeschlagen.", "Spiel oder anderen Updater schließen.", "Speicherplatz freigeben und erneut versuchen.", "Vor dem Start aktualisieren oder reparieren.", "Spielstart fehlgeschlagen.", "Übertragung abgebrochen.", "Verbindung prüfen und erneut versuchen.", "Update fehlgeschlagen. Installationsordner prüfen.", "Zum Schutz vorhandener Dateien einen eigenen Installationsordner wählen."},
	"es": {"Revisa la configuración, plataforma y rutas.", "No hay versiones o noticias disponibles.", "El editor pausó la distribución.", "No se pudo verificar la versión.", "Cierra el juego u otro actualizador.", "Libera espacio y vuelve a intentarlo.", "Actualiza o repara antes de iniciar.", "No se pudo iniciar el juego.", "Transferencia cancelada.", "Revisa la conexión y vuelve a intentarlo.", "Error al actualizar. Revisa la carpeta de instalación.", "Elige una carpeta exclusiva para proteger tus archivos."},
	"it": {"Controlla configurazione, piattaforma e percorsi.", "Nessuna versione o notizia disponibile.", "Il produttore ha sospeso la distribuzione.", "Verifica della versione non riuscita.", "Chiudi il gioco o un altro aggiornamento.", "Libera spazio e riprova.", "Aggiorna o ripara prima di avviare.", "Impossibile avviare il gioco.", "Trasferimento annullato.", "Controlla la connessione e riprova.", "Aggiornamento non riuscito. Controlla la cartella di installazione.", "Scegli una cartella dedicata per proteggere i file esistenti."},
	"ar": {"تحقق من الإعدادات والمنصة والمسارات.", "لا يوجد إصدار أو أخبار متاحة.", "أوقف الناشر التوزيع مؤقتًا.", "تعذر التحقق من الإصدار.", "أغلق اللعبة أو أداة التحديث الأخرى أولًا.", "حرر مساحة على القرص وأعد المحاولة.", "حدّث اللعبة أو أصلحها قبل التشغيل.", "تعذر تشغيل اللعبة.", "أُلغي النقل.", "تحقق من الاتصال وأعد المحاولة.", "فشل التحديث. تحقق من مجلد التثبيت.", "اختر مجلد تثبيت مخصصًا لحماية الملفات الموجودة."},
	"zh": {"请检查配置、平台和路径。", "暂无版本或新闻。", "发行商已暂停分发。", "版本验证失败。", "请先关闭游戏或其他更新程序。", "请释放磁盘空间后重试。", "请先更新或修复再启动。", "无法启动游戏。", "传输已取消。", "请检查网络连接后重试。", "更新失败。请检查安装目录。", "请选择专用安装目录以保护现有文件。"},
	"ja": {"設定、プラットフォーム、パスを確認してください。", "リリースまたはニュースがありません。", "配信元が配信を一時停止しました。", "リリースの検証に失敗しました。", "ゲームまたは他の更新ツールを閉じてください。", "ディスクの空き容量を増やして再試行してください。", "起動前に更新または修復してください。", "ゲームを起動できません。", "転送をキャンセルしました。", "接続を確認して再試行してください。", "更新失敗。インストール先を確認してください。", "既存のファイルを保護するため専用のフォルダーを選んでください。"},
	"ko": {"설정, 플랫폼 및 경로를 확인하세요.", "사용 가능한 릴리스 또는 소식이 없습니다.", "배급사가 배포를 일시 중지했습니다.", "릴리스 검증에 실패했습니다.", "게임이나 다른 업데이트 프로그램을 종료하세요.", "디스크 공간을 확보한 후 다시 시도하세요.", "시작하기 전에 업데이트하거나 복구하세요.", "게임을 시작할 수 없습니다.", "전송이 취소되었습니다.", "연결을 확인하고 다시 시도하세요.", "업데이트에 실패했습니다. 설치 폴더를 확인하세요.", "기존 파일 보호를 위해 전용 설치 폴더를 선택하세요."},
	"fr": {"Vérifiez la configuration, la plateforme et les chemins.", "Aucune version ou actualité disponible.", "La distribution est suspendue par l’éditeur.", "La vérification de la version a échoué.", "Fermez le jeu ou l’autre outil de mise à jour.", "Libérez de l’espace disque et réessayez.", "Mettez à jour ou réparez avant de lancer le jeu.", "Impossible de démarrer le jeu.", "Transfert annulé.", "Vérifiez la connexion et réessayez.", "Échec de la mise à jour. Vérifiez le dossier d’installation.", "Choisissez un dossier dédié pour protéger les fichiers existants."},
	"pl": {"Sprawdź konfigurację, platformę i ścieżki.", "Brak wersji lub aktualności.", "Wydawca wstrzymał dystrybucję.", "Weryfikacja wersji nie powiodła się.", "Zamknij grę lub inny aktualizator.", "Zwolnij miejsce na dysku i spróbuj ponownie.", "Przed uruchomieniem zaktualizuj lub napraw grę.", "Nie można uruchomić gry.", "Anulowano transfer.", "Sprawdź połączenie i spróbuj ponownie.", "Aktualizacja nie powiodła się. Sprawdź folder instalacji.", "Wybierz osobny folder instalacji, aby chronić istniejące pliki."},
}

func failure(err error, locale string) (string, string) {
	idx := 10
	var storage *StorageError
	switch {
	case IsManifestError(err):
		idx = 3
	case errors.As(err, &storage), errors.Is(err, context.DeadlineExceeded):
		idx = 9
	default:
		for i, c := range conditions {
			if c.match != nil && errors.Is(err, c.match) {
				idx = i
				break
			}
		}
	}
	return conditions[idx].code, messages[locale][idx]
}
