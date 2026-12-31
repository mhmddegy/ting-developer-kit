#pragma once

#include "Internationalization/Internationalization.h"
#include "Internationalization/Culture.h"

namespace TingText
{
    inline FString NormalizeLocale(FString Value)
    {
        Value = Value.TrimStartAndEnd().ToLower();
        if (Value.Len() > 2 && FCString::Strchr(TEXT("-_.@"), Value[2])) Value = Value.Left(2);
        return Value;
    }

    enum class ELabel { TokenNote, TokenLabel, GameIdLabel, ChannelLabel, PlatformLabel, FolderLabel, BrowseBtn, ExeLabel, ReleaseNameLabel, ReleaseNotesLabel, Patch, AutoBumpLabel, UploadBtn, CancelBtn, LogLabel, Confirm, Idle, Scanning, Draft, Transfer, Seal, Publish, Done, Failed, Scope, Inventory, MacSoon, Metadata, Cancelled, Work, Version };

    inline FString Get(ELabel Label)
    {
        static const TCHAR* const Languages[] = { TEXT("en"), TEXT("de"), TEXT("es"), TEXT("it"), TEXT("ar"), TEXT("zh"), TEXT("ja"), TEXT("ko"), TEXT("fr"), TEXT("pl") };
        static const TCHAR* const Rows[][10] = {
            { TEXT("Set game and channel first. Store the token locally and keep Saved out of version control."), TEXT("Zuerst Spiel und Kanal wählen. Token lokal speichern und Saved nicht einchecken."), TEXT("Elige juego y canal antes de guardar el token local. Excluye Saved del repositorio."), TEXT("Scegli gioco e canale prima di salvare il token locale. Escludi Saved dal repository."), TEXT("اختر اللعبة والقناة أولاً. احفظ الرمز محليًا واستبعد Saved من التحكم بالإصدارات."), TEXT("先设置游戏和频道。令牌保存在本机，请勿提交 Saved 目录。"), TEXT("ゲームとチャンネルを先に設定。トークンは端末に保存されます。Saved はコミットしないでください。"), TEXT("게임과 채널을 먼저 선택하세요. 토큰은 로컬에 저장됩니다. Saved는 버전 관리에서 제외하세요."), TEXT("Choisissez d’abord le jeu et le canal. Stockez le jeton localement et excluez Saved du contrôle de version."), TEXT("Najpierw ustaw grę i kanał. Zapisz token lokalnie i wyklucz katalog Saved z kontroli wersji.") }, // TokenNote
            { TEXT("Publisher token"), TEXT("Publisher-Token"), TEXT("Token de publicación"), TEXT("Token di pubblicazione"), TEXT("رمز الناشر"), TEXT("发布令牌"), TEXT("公開トークン"), TEXT("게시 토큰"), TEXT("Jeton de publication"), TEXT("Token publikacji") }, // TokenLabel
            { TEXT("Game UUID"), TEXT("Spiel-UUID"), TEXT("UUID del juego"), TEXT("UUID del gioco"), TEXT("معرّف اللعبة UUID"), TEXT("游戏 UUID"), TEXT("ゲーム UUID"), TEXT("게임 UUID"), TEXT("UUID du jeu"), TEXT("UUID gry") }, // GameIdLabel
            { TEXT("Channel"), TEXT("Kanal"), TEXT("Canal"), TEXT("Canale"), TEXT("القناة"), TEXT("频道"), TEXT("チャンネル"), TEXT("채널"), TEXT("Canal"), TEXT("Kanał") }, // ChannelLabel
            { TEXT("Target"), TEXT("Zielplattform"), TEXT("Destino"), TEXT("Destinazione"), TEXT("المنصة"), TEXT("目标平台"), TEXT("対象環境"), TEXT("대상 플랫폼"), TEXT("Cible"), TEXT("Cel") }, // PlatformLabel
            { TEXT("Dedicated packaged folder"), TEXT("Separater Paketordner"), TEXT("Carpeta exclusiva del paquete"), TEXT("Cartella dedicata del pacchetto"), TEXT("مجلد مخصص للحزمة"), TEXT("打包专用目录"), TEXT("パッケージ専用フォルダー"), TEXT("패키지 전용 폴더"), TEXT("Dossier dédié au paquet"), TEXT("Dedykowany folder pakietu") }, // FolderLabel
            { TEXT("Browse"), TEXT("Durchsuchen"), TEXT("Examinar"), TEXT("Sfoglia"), TEXT("استعراض"), TEXT("浏览"), TEXT("参照"), TEXT("찾아보기"), TEXT("Parcourir"), TEXT("Przeglądaj") }, // BrowseBtn
            { TEXT("Executable path relative to folder"), TEXT("Relativer Programmpfad"), TEXT("Ruta relativa del ejecutable"), TEXT("Percorso relativo dell’eseguibile"), TEXT("المسار النسبي للملف التنفيذي"), TEXT("可执行文件相对路径"), TEXT("実行ファイルの相対パス"), TEXT("실행 파일 상대 경로"), TEXT("Chemin relatif de l’exécutable"), TEXT("Względna ścieżka pliku wykonywalnego") }, // ExeLabel
            { TEXT("Release name"), TEXT("Versionsname"), TEXT("Nombre de versión"), TEXT("Nome versione"), TEXT("اسم الإصدار"), TEXT("版本名称"), TEXT("リリース名"), TEXT("릴리스 이름"), TEXT("Nom de version"), TEXT("Nazwa wydania") }, // ReleaseNameLabel
            { TEXT("Release notes"), TEXT("Versionshinweise"), TEXT("Notas de versión"), TEXT("Note di rilascio"), TEXT("ملاحظات الإصدار"), TEXT("版本说明"), TEXT("リリースノート"), TEXT("릴리스 노트"), TEXT("Notes de version"), TEXT("Opis zmian") }, // ReleaseNotesLabel
            { TEXT("Next patch"), TEXT("Nächster Patch"), TEXT("Siguiente parche"), TEXT("Patch successiva"), TEXT("التحديث التالي"), TEXT("下一补丁"), TEXT("次のパッチ"), TEXT("다음 패치"), TEXT("Correctif suivant"), TEXT("Następna poprawka") }, // Patch
            { TEXT("Increment patch after publication"), TEXT("Patch nach Veröffentlichung erhöhen"), TEXT("Incrementar parche tras publicar"), TEXT("Incrementa patch dopo la pubblicazione"), TEXT("زيادة رقم التحديث بعد النشر"), TEXT("发布成功后递增补丁号"), TEXT("公開後にパッチ番号を増やす"), TEXT("게시 후 패치 번호 증가"), TEXT("Incrémenter le correctif après publication"), TEXT("Zwiększ numer poprawki po publikacji") }, // AutoBumpLabel
            { TEXT("Upload packaged build"), TEXT("Paket hochladen"), TEXT("Subir paquete"), TEXT("Carica pacchetto"), TEXT("رفع الحزمة"), TEXT("上传已打包版本"), TEXT("パッケージをアップロード"), TEXT("패키지 업로드"), TEXT("Envoyer le paquet"), TEXT("Prześlij pakiet") }, // UploadBtn
            { TEXT("Cancel"), TEXT("Abbrechen"), TEXT("Cancelar"), TEXT("Annulla"), TEXT("إلغاء"), TEXT("取消"), TEXT("キャンセル"), TEXT("취소"), TEXT("Annuler"), TEXT("Anuluj") }, // CancelBtn
            { TEXT("Activity"), TEXT("Aktivität"), TEXT("Actividad"), TEXT("Attività"), TEXT("النشاط"), TEXT("活动"), TEXT("履歴"), TEXT("활동"), TEXT("Activité"), TEXT("Aktywność") }, // LogLabel
            { TEXT("Publish all files in this folder? Stable updates the live release."), TEXT("Alle Dateien veröffentlichen? Stable aktualisiert die Live-Version."), TEXT("¿Publicar todos los archivos? Stable actualiza la versión pública."), TEXT("Pubblicare tutti i file? Stable aggiorna la versione pubblica."), TEXT("هل تنشر كل الملفات؟ تُحدّث stable الإصدار المتاح للاعبين."), TEXT("发布整个目录？stable 会更新正式版本。"), TEXT("全ファイルを公開しますか？stable は本番を更新します。"), TEXT("모든 파일을 게시할까요? stable은 라이브 버전을 갱신합니다."), TEXT("Publier tous les fichiers de ce dossier ? Stable met à jour la version publique."), TEXT("Opublikować wszystkie pliki w tym folderze? Stable aktualizuje publiczne wydanie.") }, // Confirm
            { TEXT("Ready"), TEXT("Bereit"), TEXT("Listo"), TEXT("Pronto"), TEXT("جاهز"), TEXT("就绪"), TEXT("準備完了"), TEXT("준비됨"), TEXT("Prêt"), TEXT("Gotowe") }, // Idle
            { TEXT("Checking files"), TEXT("Dateien prüfen"), TEXT("Verificando archivos"), TEXT("Verifica file"), TEXT("فحص الملفات"), TEXT("检查文件"), TEXT("ファイル確認中"), TEXT("파일 확인 중"), TEXT("Vérification des fichiers"), TEXT("Sprawdzanie plików") }, // Scanning
            { TEXT("Draft"), TEXT("Entwurf"), TEXT("Borrador"), TEXT("Bozza"), TEXT("مسودة"), TEXT("草稿"), TEXT("下書き"), TEXT("초안"), TEXT("Brouillon"), TEXT("Szkic") }, // Draft
            { TEXT("Synchronizing"), TEXT("Synchronisierung"), TEXT("Sincronizando"), TEXT("Sincronizzazione"), TEXT("جارٍ التزامن"), TEXT("正在同步"), TEXT("同期中"), TEXT("동기화 중"), TEXT("Synchronisation"), TEXT("Synchronizowanie") }, // Transfer
            { TEXT("Finalizing"), TEXT("Abschluss"), TEXT("Finalizando"), TEXT("Completamento"), TEXT("جارٍ الإنهاء"), TEXT("正在完成"), TEXT("最終処理中"), TEXT("마무리 중"), TEXT("Finalisation"), TEXT("Finalizowanie") }, // Seal
            { TEXT("Publishing"), TEXT("Veröffentlichung"), TEXT("Publicando"), TEXT("Pubblicazione"), TEXT("جارٍ النشر"), TEXT("正在发布"), TEXT("公開中"), TEXT("게시 중"), TEXT("Publication"), TEXT("Publikowanie") }, // Publish
            { TEXT("Published"), TEXT("Veröffentlicht"), TEXT("Publicado"), TEXT("Pubblicato"), TEXT("تم النشر"), TEXT("已发布"), TEXT("公開完了"), TEXT("게시됨"), TEXT("Publié"), TEXT("Opublikowano") }, // Done
            { TEXT("Check draft status before retrying with identical inputs."), TEXT("Vor erneutem Versuch mit denselben Daten Entwurf prüfen."), TEXT("Comprueba el borrador antes de repetir con los mismos datos."), TEXT("Verifica la bozza prima di riprovare con gli stessi dati."), TEXT("تحقق من حالة المسودة قبل المحاولة بنفس البيانات."), TEXT("请检查草稿状态后使用相同输入重试。"), TEXT("下書きの状態を確認して同じ内容で再試行してください。"), TEXT("초안 상태 확인 후 같은 입력으로 다시 시도하세요."), TEXT("Vérifiez l’état du brouillon avant de réessayer avec des données identiques."), TEXT("Sprawdź status szkicu przed ponowieniem z identycznymi danymi.") }, // Failed
            { TEXT("Verify game, channel and token."), TEXT("Spiel, Kanal und Token prüfen."), TEXT("Comprueba juego, canal y token."), TEXT("Verifica gioco, canale e token."), TEXT("تحقق من اللعبة والقناة والرمز."), TEXT("检查游戏、频道和令牌。"), TEXT("ゲーム、チャンネル、トークンを確認。"), TEXT("게임, 채널 및 토큰을 확인하세요."), TEXT("Vérifiez le jeu, le canal et le jeton."), TEXT("Sprawdź grę, kanał i token.") }, // Scope
            { TEXT("Check the x64 build, paths and size. Remove project files, keys, .env and .git."), TEXT("x64-Build, Pfade und Größe prüfen. Projektdateien, Schlüssel, .env und .git entfernen."), TEXT("Revisa la compilación x64, las rutas y el tamaño. Quita archivos del proyecto, claves, .env y .git."), TEXT("Controlla build x64, percorsi e dimensioni. Rimuovi file di progetto, chiavi, .env e .git."), TEXT("تحقق من إصدار x64 والمسارات والحجم. أزل ملفات المشروع والمفاتيح وملفات ‎.env و‎.git."), TEXT("检查 x64 版本、路径和大小。移除项目文件、密钥、.env 和 .git。"), TEXT("x64 ビルド、パス、サイズを確認し、プロジェクトファイル、鍵、.env、.git を除いてください。"), TEXT("x64 빌드, 경로와 크기를 확인하고 프로젝트 파일, 키, .env 및 .git을 제외하세요."), TEXT("Vérifiez la compilation x64, les chemins et la taille. Supprimez les fichiers du projet, les clés, .env et .git."), TEXT("Sprawdź kompilację x64, ścieżki i rozmiar. Usuń pliki projektu, klucze, .env i .git.") }, // Inventory
            { TEXT("macOS · Coming soon"), TEXT("macOS · Demnächst"), TEXT("macOS · Próximamente"), TEXT("macOS · In arrivo"), TEXT("macOS · قريبًا"), TEXT("macOS · 即将推出"), TEXT("macOS · 近日公開"), TEXT("macOS · 출시 예정"), TEXT("macOS · Bientôt disponible"), TEXT("macOS · Wkrótce") }, // MacSoon
            { TEXT("Name ≤120, notes ≤2000 UTF-16 units"), TEXT("Name ≤120, Hinweise ≤2000 UTF-16-Einheiten"), TEXT("Nombre ≤120, notas ≤2000 unidades UTF-16"), TEXT("Nome ≤120, note ≤2000 unità UTF-16"), TEXT("الاسم حتى 120 والملاحظات حتى 2000 وحدة UTF-16"), TEXT("名称 ≤120，说明 ≤2000 个 UTF-16 单元"), TEXT("名前 ≤120、ノート ≤2000 UTF-16 単位"), TEXT("이름 ≤120, 노트 ≤2000 UTF-16 단위"), TEXT("Nom ≤120, notes ≤2000 unités UTF-16"), TEXT("Nazwa ≤120, opis ≤2000 jednostek UTF-16") }, // Metadata
            { TEXT("Cancelled. Check status."), TEXT("Abgebrochen. Status prüfen."), TEXT("Cancelado. Comprueba el estado."), TEXT("Annullato. Verifica lo stato."), TEXT("أُلغي. تحقق من الحالة."), TEXT("已取消，请检查状态。"), TEXT("キャンセルしました。状態を確認。"), TEXT("취소됨. 상태를 확인하세요."), TEXT("Annulé. Vérifiez le statut."), TEXT("Anulowano. Sprawdź status.") }, // Cancelled
            { TEXT("Working directory"), TEXT("Arbeitsverzeichnis"), TEXT("Directorio de trabajo"), TEXT("Cartella di lavoro"), TEXT("مجلد العمل"), TEXT("工作目录"), TEXT("作業ディレクトリ"), TEXT("작업 폴더"), TEXT("Dossier de travail"), TEXT("Katalog roboczy") }, // Work
            { TEXT("Version"), TEXT("Version"), TEXT("Versión"), TEXT("Versione"), TEXT("الإصدار"), TEXT("版本"), TEXT("バージョン"), TEXT("버전"), TEXT("Version"), TEXT("Wersja") }, // Version
        };
        FString Language = NormalizeLocale(FPlatformMisc::GetEnvironmentVariable(TEXT("TING_LOCALE")));
        if (Language.IsEmpty()) Language = FInternationalization::Get().GetCurrentLanguage()->GetTwoLetterISOLanguageName();
        int32 Column = 0;
        for (int32 i = 1; i < 10; ++i)
        {
            if (Language == Languages[i]) Column = i;
        }
        return Rows[static_cast<int32>(Label)][Column];
    }
}
